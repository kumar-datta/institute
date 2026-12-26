import { NextRequest, NextResponse } from "next/server";
import { AssessmentCategory, Role } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireApiRole } from "@/lib/auth";
import { retrieveSyllabusContext } from "@/lib/rag";
import { callGrokJson, GrokConfigError } from "@/lib/grok";

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

interface GeneratedMcq {
  lessonTitle: string;
  topic: string;
  prompt: string;
  options: { A: string; B: string; C: string; D: string };
  correctOption: "A" | "B" | "C" | "D";
  explanation: string;
}

interface GeneratedMatch {
  lessonTitle: string;
  topic: string;
  prompt: string;
  pairs: { left: string; right: string }[];
  explanation: string;
}

interface GeneratedDescriptive {
  lessonTitle: string;
  topic: string;
  prompt: string;
  keyConcepts: string[];
  referenceAnswer: string;
  evaluationCriteria: string;
  maxMarks?: number;
}

export async function POST(req: NextRequest) {
  const auth = await requireApiRole([Role.STUDENT]);
  if (auth.error || !auth.user?.studentProfile) {
    return NextResponse.json(
      { error: auth.error || "Unauthorized" },
      { status: auth.status || 401 }
    );
  }

  let body: {
    category?: string;
    subjectId?: string;
    lessonId?: string | null;
    topicFilter?: string | null;
    questionCount?: number;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const category = body.category as AssessmentCategory;
  if (!["MCQ", "MATCH", "DESCRIPTIVE"].includes(category)) {
    return NextResponse.json(
      { error: "Invalid question category." },
      { status: 400 }
    );
  }

  const subjectId = body.subjectId;
  const questionCount = Math.min(Math.max(Number(body.questionCount) || 5, 1), 30);
  const sp = auth.user.studentProfile;

  // Verify the subject is assigned to the student's registered standard
  const allowedSubject = await prisma.gradeSubject.findUnique({
    where: {
      gradeId_subjectId: {
        gradeId: sp.gradeId,
        subjectId: subjectId ?? "",
      },
    },
    include: { subject: true, grade: true },
  });

  if (!allowedSubject) {
    return NextResponse.json(
      { error: "Selected subject is not assigned to your registered standard." },
      { status: 403 }
    );
  }

  const realLessonId =
    body.lessonId &&
    body.lessonId !== "ALL" &&
    !body.lessonId.startsWith("placeholder-")
      ? body.lessonId
      : null;

  const lesson = realLessonId
    ? await prisma.lesson.findUnique({ where: { id: realLessonId } })
    : null;

  const lessonLabel = lesson
    ? `Lesson ${lesson.lessonNumber}: ${lesson.title}`
    : body.lessonId && body.lessonId.startsWith("placeholder-")
    ? `Lesson ${body.lessonId.replace("placeholder-", "")}`
    : "All Lessons (1–12)";

  const topicFilter = body.topicFilter?.trim() || null;

  // 1. RAG Retrieval from textbook chunks
  const chunks = await retrieveSyllabusContext({
    gradeId: sp.gradeId,
    subjectId: allowedSubject.subjectId,
    lessonId: realLessonId,
    topicFilter,
    maxChunks: 10,
  });

  const contextText =
    chunks.length > 0
      ? chunks
          .map((c, idx) => `[Source ${idx + 1} - ${c.lessonTitle}]\n${c.content}`)
          .join("\n\n")
      : `Standard: ${allowedSubject.grade.name}, Subject: ${allowedSubject.subject.name}, Scope: ${lessonLabel}${topicFilter ? `, Topic: ${topicFilter}` : ""}.`;

  const timeLimitSeconds = category === "DESCRIPTIVE" ? 30 * 60 : 10 * 60;

  try {
    let questionRecords: {
      orderIndex: number;
      lessonTitle: string;
      topic: string;
      prompt: string;
      optionsJson: string | null;
      answerKeyJson: string;
      explanation: string;
      maxMarks: number;
    }[] = [];

    if (category === "MCQ") {
      const result = await callGrokJson<{ questions: GeneratedMcq[] }>([
        {
          role: "system",
          content:
            "You are an expert school examiner. Generate syllabus-grounded Multiple Choice Questions strictly from the provided textbook context. Respond ONLY with valid JSON.",
        },
        {
          role: "user",
          content: `Standard: ${allowedSubject.grade.name}
Subject: ${allowedSubject.subject.name}
Lesson Scope: ${lessonLabel}
Topic Focus: ${topicFilter || "All Topics"}
Number of Questions: ${questionCount}

Textbook Context:
${contextText}

Return JSON strictly matching this shape:
{
  "questions": [
    {
      "lessonTitle": "Lesson name",
      "topic": "Specific topic name",
      "prompt": "Question text",
      "options": { "A": "...", "B": "...", "C": "...", "D": "..." },
      "correctOption": "A",
      "explanation": "Why the correct answer is right"
    }
  ]
}
Generate exactly ${questionCount} questions appropriate for ${allowedSubject.grade.name}.`,
        },
      ]);

      questionRecords = (result.questions || []).slice(0, questionCount).map((q, idx) => ({
        orderIndex: idx,
        lessonTitle: q.lessonTitle || lessonLabel,
        topic: q.topic || topicFilter || "General",
        prompt: q.prompt,
        optionsJson: JSON.stringify(q.options),
        answerKeyJson: JSON.stringify({ correctOption: q.correctOption }),
        explanation: q.explanation,
        maxMarks: 1,
      }));
    } else if (category === "MATCH") {
      const result = await callGrokJson<{ questions: GeneratedMatch[] }>([
        {
          role: "system",
          content:
            "You are an expert school examiner. Generate syllabus-grounded Match the Following questions strictly from the provided textbook context. Respond ONLY with valid JSON.",
        },
        {
          role: "user",
          content: `Standard: ${allowedSubject.grade.name}
Subject: ${allowedSubject.subject.name}
Lesson Scope: ${lessonLabel}
Topic Focus: ${topicFilter || "All Topics"}
Number of Questions: ${questionCount}

Textbook Context:
${contextText}

Each question must have 4 matching pairs (Column A -> Column B). Return JSON strictly matching:
{
  "questions": [
    {
      "lessonTitle": "Lesson name",
      "topic": "Specific topic name",
      "prompt": "Match the following terms in Column A with Column B",
      "pairs": [
        { "left": "Term 1", "right": "Matching description 1" },
        { "left": "Term 2", "right": "Matching description 2" },
        { "left": "Term 3", "right": "Matching description 3" },
        { "left": "Term 4", "right": "Matching description 4" }
      ],
      "explanation": "Brief explanation of the correct relationships"
    }
  ]
}
Generate exactly ${questionCount} Match the Following questions.`,
        },
      ]);

      questionRecords = (result.questions || []).slice(0, questionCount).map((q, idx) => {
        const leftItems = q.pairs.map((p) => p.left);
        const rightItemsShuffled = shuffle(q.pairs.map((p) => p.right));
        const mapping: Record<string, string> = {};
        for (const p of q.pairs) {
          mapping[p.left] = p.right;
        }
        return {
          orderIndex: idx,
          lessonTitle: q.lessonTitle || lessonLabel,
          topic: q.topic || topicFilter || "General",
          prompt: q.prompt || "Match the items in Column A with Column B.",
          optionsJson: JSON.stringify({
            columnA: leftItems,
            columnB: rightItemsShuffled,
          }),
          answerKeyJson: JSON.stringify({ mapping }),
          explanation: q.explanation,
          maxMarks: q.pairs.length || 4,
        };
      });
    } else {
      const result = await callGrokJson<{ questions: GeneratedDescriptive[] }>([
        {
          role: "system",
          content:
            "You are an expert school examiner. Generate syllabus-grounded Descriptive Questions strictly from the provided textbook context. Respond ONLY with valid JSON.",
        },
        {
          role: "user",
          content: `Standard: ${allowedSubject.grade.name}
Subject: ${allowedSubject.subject.name}
Lesson Scope: ${lessonLabel}
Topic Focus: ${topicFilter || "All Topics"}
Number of Questions: ${questionCount}

Textbook Context:
${contextText}

Return JSON strictly matching:
{
  "questions": [
    {
      "lessonTitle": "Lesson name",
      "topic": "Specific topic name",
      "prompt": "Clear descriptive question",
      "keyConcepts": ["concept 1", "concept 2"],
      "referenceAnswer": "Complete textbook-grounded reference answer",
      "evaluationCriteria": "How to grade conceptually",
      "maxMarks": 5
    }
  ]
}
Generate exactly ${questionCount} descriptive questions.`,
        },
      ]);

      questionRecords = (result.questions || []).slice(0, questionCount).map((q, idx) => ({
        orderIndex: idx,
        lessonTitle: q.lessonTitle || lessonLabel,
        topic: q.topic || topicFilter || "General",
        prompt: q.prompt,
        optionsJson: null,
        answerKeyJson: JSON.stringify({
          keyConcepts: q.keyConcepts || [],
          referenceAnswer: q.referenceAnswer || "",
          evaluationCriteria: q.evaluationCriteria || "",
        }),
        explanation: q.referenceAnswer || "",
        maxMarks: q.maxMarks || 5,
      }));
    }

    if (questionRecords.length === 0) {
      return NextResponse.json(
        { error: "AI did not return any questions. Please try again." },
        { status: 502 }
      );
    }

    const maxScore = questionRecords.reduce((sum, q) => sum + q.maxMarks, 0);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + timeLimitSeconds * 1000);

    const assessment = await prisma.assessment.create({
      data: {
        studentId: auth.user.id,
        gradeId: sp.gradeId,
        subjectId: allowedSubject.subjectId,
        lessonId: realLessonId,
        lessonLabel,
        topicFilter,
        category,
        questionCount: questionRecords.length,
        timeLimitSeconds,
        startedAt: now,
        expiresAt,
        maxScore,
        questions: {
          create: questionRecords,
        },
      },
      select: { id: true },
    });

    return NextResponse.json({ ok: true, id: assessment.id });
  } catch (err) {
    if (err instanceof GrokConfigError) {
      return NextResponse.json(
        {
          error:
            "GROK_API_KEY is not configured yet. Please add it to your .env file to generate AI assessments.",
        },
        { status: 503 }
      );
    }
    console.error("Assessment generation error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to generate assessment. Please try again.",
      },
      { status: 500 }
    );
  }
}
