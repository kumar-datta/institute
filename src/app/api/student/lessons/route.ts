import { NextRequest, NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { fail } from "@/lib/api";
import { requireApiRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { studentContentWhere } from "@/lib/student-content";

export async function GET(req: NextRequest) {
  const auth = await requireApiRole([Role.STUDENT]);
  if (auth.error || !auth.user) return fail(auth.error ?? "Unauthorized", auth.status);
  const own = studentContentWhere(auth.user);
  const subjectId = new URL(req.url).searchParams.get("subjectId");
  if (!own || !subjectId) return fail("Choose a subject.");

  const lessons = await prisma.lesson.findMany({
    where: { ...own, subjectId },
    orderBy: { lessonNumber: "asc" },
    select: { id: true, lessonNumber: true, title: true },
  });
  return NextResponse.json({ lessons });
}
