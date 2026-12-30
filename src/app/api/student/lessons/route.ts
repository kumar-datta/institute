import { NextRequest, NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { fail } from "@/lib/api";
import { requireApiRole } from "@/lib/auth";
import { parseBoard } from "@/lib/boards";
import { prisma } from "@/lib/db";
import { studentContentWhere } from "@/lib/student-content";

export async function GET(req: NextRequest) {
  const auth = await requireApiRole([Role.STUDENT]);
  if (auth.error || !auth.user) return fail(auth.error ?? "Unauthorized", auth.status);
  const { searchParams } = new URL(req.url);
  const board = parseBoard(searchParams.get("board"));
  const subjectId = searchParams.get("subjectId");
  if (!board || !subjectId) return fail("Choose a board and a subject.");
  const own = studentContentWhere(auth.user, board);
  if (!own) return fail("Your student profile is not complete.", 403);

  const lessons = await prisma.lesson.findMany({
    where: { ...own, subjectId },
    orderBy: { lessonNumber: "asc" },
    select: { id: true, lessonNumber: true, title: true },
  });
  return NextResponse.json({ lessons });
}
