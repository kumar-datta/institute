import { NextRequest, NextResponse } from "next/server";
import { AssessmentStatus, Role } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireApiRole } from "@/lib/auth";
import { callGrokJson } from "@/lib/grok";

function getPerformanceLevel(pct: number): string {
  if (pct >= 85) return "Excellent";
  if (pct >= 70) return "Good";
  if (pct >= 50) return "Average";
  return "Needs Improvement";
}

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiRole([Role.STUDENT]);
  if (auth.error || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id } = await context.params;
  const assessment = await prisma.assessment.findUnique({
    where: { id },
    include: {
      subject: { select: { name: true } },
      grade: { select: { name: true } },
      questions: { orderBy: { orderIndex: "asc" } },
    },
  });

  if (!assessment || assessment.studentId !== auth.user.id) {
    return NextResponse.json({ error: "Assessment not found." }, { status: 404 });
  }

  // Prevent duplicate submissions
  if (assessment.status !== AssessmentStatus.IN_PROGRESS) {
    return NextResponse.json(
      { error: "Assessment has already been submitted." },
      { status: 409 }
    );
  }

  const isExpired = new Date() > assessment.expiresAt;
  const finalStatus = isExpired
    ? AssessmentStatus.EXPIRED
    : AssessmentStatus.SUBMITTED;

  let totalScore = 0;
  let maxScore = 0;

  if (assessment.category === "MCQ" || assessment.category === "MATCH") {
    const topicStats = new Map<
      string,
      { total: number; correct: number; totalTime: number; slowCount: number }
    >();

    const avgTimePerQ =
      assessment.questions.reduce((s, q) => s + q.timeSpentSeconds, 0) /
      Math.max(assessment.questions.length, 1);
    const slowThreshold = Math.max(45, avgTimePerQ * 1.4);

    for (const q of assessment.questions) {
      maxScore += q.maxMarks;
      const key = JSON.parse(q.answerKeyJson);
      const ans = q.studentAnswerJson ? JSON.parse(q.studentAnswerJson) : null;

      let marks = 0;
      let correct = false;

      if (assessment.category === "MCQ") {
        correct = Boolean(ans?.selectedOption && ans.selectedOption === key.correctOption);
        marks = correct ? q.maxMarks : 0;
      } else {
        const expected: Record<string, string> = key.mapping || {};
        const submitted: Record<string, string> = ans?.mapping || {};
        for (const [left, right] of Object.entries(expected)) {
          if (submitted[left] === right) marks += 1;
        }
        correct = marks === Object.keys(expected).length;
      }

      totalScore += marks;
      await prisma.assessmentQuestion.update({
        where: { id: q.id },
        data: { marksAwarded: marks, isCorrect: correct },
      });

      const ts = topicStats.get(q.topic) ?? {
        total: 0,
        correct: 0,
        totalTime: 0,
        slowCount: 0,
      };
      ts.total += 1;
      if (correct) ts.correct += 1;
      ts.totalTime += q.timeSpentSeconds;
      if (q.timeSpentSeconds > slowThreshold) ts.slowCount += 1;
      topicStats.set(q.topic, ts);
    }

    const strongTopics: string[] = [];
    const averageTopics: string[] = [];
    const weakTopics: string[] = [];
    const speedNotes: string[] = [];

    for (const [topic, stat] of topicStats.entries()) {
      const accuracy = stat.correct / stat.total;
      const consistentlySlow = stat.total >= 2 && stat.slowCount >= Math.ceil(stat.total / 2);

      if (consistentlySlow) {
        averageTopics.push(topic);
        speedNotes.push(
          `${topic}: You are taking more time than expected in this topic. Practise more questions to improve your speed and confidence.`
        );
      } else if (accuracy >= 0.8) {
        strongTopics.push(topic);
      } else if (accuracy >= 0.5) {
        averageTopics.push(topic);
      } else {
        weakTopics.push(topic);
      }
    }

    const percentage = maxScore > 0 ? Math.round((totalScore / maxScore) * 100) : 0;
    const performanceLevel = getPerformanceLevel(percentage);

    const report = {
      averageTimePerQuestion: Math.round(avgTimePerQ),
      strongTopics,
      averageTopics,
      weakTopics,
      speedNotes,
      recommendations: [
        ...(weakTopics.length > 0
          ? [`Revise weak topics: ${weakTopics.join(", ")}.`]
          : []),
        ...speedNotes,
        ...(weakTopics.length === 0 && speedNotes.length === 0
          ? ["Great pacing and accuracy! Try the next lesson or Descriptive questions."]
          : []),
      ],
    };

    await prisma.assessment.update({
      where: { id },
      data: {
        status: finalStatus,
        submittedAt: new Date(),
        totalScore,
        maxScore,
        percentage,
        performanceLevel,
        aiReportJson: JSON.stringify(report),
      },
    });
  } else {
    // Descriptive Answer Evaluation via Grok API
    const payload = assessment.questions.map((q) => {
      const key = JSON.parse(q.answerKeyJson);
      const ans = q.studentAnswerJson ? JSON.parse(q.studentAnswerJson) : null;
      return {
        questionId: q.id,
        topic: q.topic,
        lessonTitle: q.lessonTitle,
        prompt: q.prompt,
        maxMarks: q.maxMarks,
        keyConcepts: key.keyConcepts,
        referenceAnswer: key.referenceAnswer,
        evaluationCriteria: key.evaluationCriteria,
        studentAnswer: ans?.text || "",
      };
    });

    interface EvalResult {
      evaluations: {
        questionId: string;
        marksAwarded: number;
        mistakes: string;
        missingConcepts: string[];
        suggestions: string;
      }[];
      strongTopics: string[];
      averageTopics: string[];
      weakTopics: string[];
      recommendations: string[];
    }

    const evalRes = await callGrokJson<EvalResult>([
      {
        role: "system",
        content:
          "You are a fair, encouraging school examiner. Evaluate descriptive student answers by meaning and conceptual accuracy (do NOT require exact textbook wording). Respond ONLY with valid JSON.",
      },
      {
        role: "user",
        content: `Evaluate these ${assessment.grade.name} ${assessment.subject.name} answers:
${JSON.stringify(payload, null, 2)}

Return JSON strictly matching:
{
  "evaluations": [
    {
      "questionId": "...",
      "marksAwarded": 0,
      "mistakes": "Explanation of mistakes or empty if none",
      "missingConcepts": ["missing concept 1"],
      "suggestions": "How to improve the answer"
    }
  ],
  "strongTopics": ["..."],
  "averageTopics": ["..."],
  "weakTopics": ["..."],
  "recommendations": ["Actionable revision suggestion 1"]
}`,
      },
    ]);

    const evalMap = new Map(
      (evalRes.evaluations || []).map((e) => [e.questionId, e])
    );

    for (const q of assessment.questions) {
      maxScore += q.maxMarks;
      const ev = evalMap.get(q.id);
      const awarded = Math.min(Math.max(ev?.marksAwarded ?? 0, 0), q.maxMarks);
      totalScore += awarded;

      await prisma.assessmentQuestion.update({
        where: { id: q.id },
        data: {
          marksAwarded: awarded,
          isCorrect: awarded >= q.maxMarks * 0.6,
          aiFeedbackJson: ev ? JSON.stringify(ev) : null,
        },
      });
    }

    const percentage = maxScore > 0 ? Math.round((totalScore / maxScore) * 100) : 0;
    const performanceLevel = getPerformanceLevel(percentage);

    await prisma.assessment.update({
      where: { id },
      data: {
        status: finalStatus,
        submittedAt: new Date(),
        totalScore,
        maxScore,
        percentage,
        performanceLevel,
        aiReportJson: JSON.stringify({
          strongTopics: evalRes.strongTopics || [],
          averageTopics: evalRes.averageTopics || [],
          weakTopics: evalRes.weakTopics || [],
          recommendations: evalRes.recommendations || [],
        }),
      },
    });
  }

  return NextResponse.json({ ok: true });
}
