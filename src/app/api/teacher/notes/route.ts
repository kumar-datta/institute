import { NextRequest, NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { fail, readBody, text } from "@/lib/api";
import { requireApiRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { canWriteNotes, visibleStudents } from "@/lib/teacher-scope";

/** A mentor adds a progress note for one of their own students. */
export async function POST(req: NextRequest) {
  const auth = await requireApiRole([Role.TEACHER]);
  if (auth.error || !auth.user) return fail(auth.error ?? "Unauthorized", auth.status);
  const mine = visibleStudents(auth.user);
  if (!canWriteNotes(auth.user) || !mine) return fail("Only mentors can write notes.", 403);

  const body = await readBody(req);
  const note = text(body?.text, 2000);
  if (!note) return fail("Write a note first.");
  const student = await prisma.user.findFirst({
    where: { AND: [mine, { id: text(body?.studentId) }] },
    select: { id: true },
  });
  if (!student) return fail("This student is not assigned to you.", 403);
  await prisma.progressNote.create({
    data: { studentId: student.id, authorId: auth.user.id, text: note },
  });
  return NextResponse.json({ ok: true });
}
