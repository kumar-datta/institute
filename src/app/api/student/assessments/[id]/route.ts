import { NextRequest, NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireApiRole } from "@/lib/auth";

export async function GET(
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

  const isCompleted = assessment.status !== "IN_PROGRESS";

  return NextResponse.json({
    assessment: {
      id: assessment.id,
      subjectName: assessment.subject.name,
      gradeName: assessment.grade.name,
      lessonLabel: assessment.lessonLabel,
      topicFilter: assessment.topicFilter,
      category: assessment.category,
      questionCount: assessment.questionCount,
      timeLimitSeconds: assessment.timeLimitSeconds,
      status: assessment.status,
      startedAt: assessment.startedAt,
      expiresAt: assessment.expiresAt,
      submittedAt: assessment.submittedAt,
      totalScore: assessment.totalScore,
      maxScore: assessment.maxScore,
      percentage: assessment.percentage,
      performanceLevel: assessment.performanceLevel,
      aiReport: isCompleted && assessment.aiReportJson
        ? JSON.parse(assessment.aiReportJson)
        : null,
      questions: assessment.questions.map((q) => ({
        id: q.id,
        orderIndex: q.orderIndex,
        lessonTitle: q.lessonTitle,
        topic: q.topic,
        prompt: q.prompt,
        options: q.optionsJson ? JSON.parse(q.optionsJson) : null,
        studentAnswer: q.studentAnswerJson
          ? JSON.parse(q.studentAnswerJson)
          : null,
        timeSpentSeconds: q.timeSpentSeconds,
        maxMarks: q.maxMarks,
        // Never leak answer keys or explanations while assessment is IN_PROGRESS
        ...(isCompleted
          ? {
              answerKey: JSON.parse(q.answerKeyJson),
              explanation: q.explanation,
              isCorrect: q.isCorrect,
              marksAwarded: q.marksAwarded,
              aiFeedback: q.aiFeedbackJson ? JSON.parse(q.aiFeedbackJson) : null,
            }
          : {}),
      })),
    },
  });
}
