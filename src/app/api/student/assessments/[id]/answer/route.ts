import { NextRequest, NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireApiRole } from "@/lib/auth";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiRole([Role.STUDENT]);
  if (auth.error || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id } = await context.params;
  const assessment = await prisma.assessment.findUnique({ where: { id } });

  if (!assessment || assessment.studentId !== auth.user.id) {
    return NextResponse.json({ error: "Assessment not found." }, { status: 404 });
  }

  if (assessment.status !== "IN_PROGRESS") {
    return NextResponse.json(
      { error: "Assessment is already submitted." },
      { status: 409 }
    );
  }

  if (new Date() > assessment.expiresAt) {
    return NextResponse.json(
      { error: "Time limit has expired." },
      { status: 409 }
    );
  }

  let body: {
    questionId?: string;
    answer?: unknown;
    timeSpentSeconds?: number;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  if (!body.questionId) {
    return NextResponse.json(
      { error: "questionId is required." },
      { status: 400 }
    );
  }

  const question = await prisma.assessmentQuestion.findFirst({
    where: { id: body.questionId, assessmentId: id },
  });
  if (!question) {
    return NextResponse.json({ error: "Question not found." }, { status: 404 });
  }

  await prisma.assessmentQuestion.update({
    where: { id: question.id },
    data: {
      studentAnswerJson:
        body.answer !== undefined ? JSON.stringify(body.answer) : undefined,
      timeSpentSeconds:
        typeof body.timeSpentSeconds === "number" && body.timeSpentSeconds >= 0
          ? Math.round(body.timeSpentSeconds)
          : undefined,
    },
  });

  return NextResponse.json({ ok: true });
}
