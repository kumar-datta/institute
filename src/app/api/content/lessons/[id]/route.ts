import { NextRequest, NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { fail, readBody } from "@/lib/api";
import { logAudit } from "@/lib/audit";
import { requireApiRole } from "@/lib/auth";
import { isUniqueError, readLesson } from "@/lib/content-admin";
import { prisma } from "@/lib/db";
import { canManageContent } from "@/lib/teacher-scope";

type Context = { params: Promise<{ id: string }> };

async function authorise(context: Context) {
  const auth = await requireApiRole([Role.ADMIN, Role.TEACHER]);
  if (auth.error || !auth.user) {
    return { response: fail(auth.error ?? "Unauthorized", auth.status) };
  }
  const { id } = await context.params;
  const lesson = await prisma.lesson.findUnique({ where: { id } });
  if (!lesson) return { response: fail("Lesson not found.", 404) };
  if (!(await canManageContent(auth.user, lesson))) {
    return { response: fail("You cannot change lessons for this class and subject.", 403) };
  }
  return { user: auth.user, lesson };
}

export async function PATCH(req: NextRequest, context: Context) {
  const found = await authorise(context);
  if (found.response) return found.response;
  const body = await readBody(req);
  if (!body) return fail("Invalid request.");
  const { board, gradeId, subjectId, id } = found.lesson;
  const input = await readLesson(body, { board, gradeId, subjectId }, id);
  if (!input.ok) return fail(input.error);

  try {
    await prisma.lesson.update({ where: { id }, data: input.data });
  } catch (err) {
    if (isUniqueError(err)) return fail("This lesson number is already used.", 409);
    throw err;
  }
  await logAudit({
    action: "EDIT_LESSON",
    actorId: found.user.id,
    metadata: { lessonId: id, title: input.data.title },
  });
  return NextResponse.json({ ok: true });
}

/** Removes the lesson. Past tests and saved questions stay. */
export async function DELETE(_req: NextRequest, context: Context) {
  const found = await authorise(context);
  if (found.response) return found.response;
  await prisma.lesson.delete({ where: { id: found.lesson.id } });
  await logAudit({
    action: "REMOVE_LESSON",
    actorId: found.user.id,
    metadata: { title: found.lesson.title, summary: found.lesson.summary },
  });
  return NextResponse.json({ ok: true });
}
