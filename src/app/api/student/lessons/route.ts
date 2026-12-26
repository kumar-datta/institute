import { NextRequest, NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireApiRole } from "@/lib/auth";

export async function GET(req: NextRequest) {
  const auth = await requireApiRole([Role.STUDENT]);
  if (auth.error || !auth.user?.studentProfile) {
    return NextResponse.json({ error: auth.error || "Unauthorized" }, { status: auth.status || 401 });
  }

  const { searchParams } = new URL(req.url);
  const subjectId = searchParams.get("subjectId");
  if (!subjectId) {
    return NextResponse.json({ error: "subjectId is required." }, { status: 400 });
  }

  const gradeId = auth.user.studentProfile.gradeId;

  const lessons = await prisma.lesson.findMany({
    where: { gradeId, subjectId },
    orderBy: { lessonNumber: "asc" },
    select: { id: true, lessonNumber: true, title: true },
  });

  if (lessons.length > 0) {
    return NextResponse.json({ lessons });
  }

  // Fallback placeholders (1–12) for subjects whose lessons haven't been seeded yet
  return NextResponse.json({
    lessons: Array.from({ length: 12 }, (_, i) => ({
      id: `placeholder-${i + 1}`,
      lessonNumber: i + 1,
      title: `Lesson ${i + 1}`,
    })),
  });
}
