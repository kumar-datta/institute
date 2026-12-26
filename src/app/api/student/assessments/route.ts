import { NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireApiRole } from "@/lib/auth";

export async function GET() {
  const auth = await requireApiRole([Role.STUDENT]);
  if (auth.error || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const assessments = await prisma.assessment.findMany({
    where: { studentId: auth.user.id },
    include: {
      subject: { select: { name: true } },
      grade: { select: { name: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({
    assessments: assessments.map((a) => ({
      id: a.id,
      subjectName: a.subject.name,
      gradeName: a.grade.name,
      lessonLabel: a.lessonLabel,
      topicFilter: a.topicFilter,
      category: a.category,
      questionCount: a.questionCount,
      status: a.status,
      totalScore: a.totalScore,
      maxScore: a.maxScore,
      percentage: a.percentage,
      performanceLevel: a.performanceLevel,
      createdAt: a.createdAt,
      submittedAt: a.submittedAt,
    })),
  });
}
