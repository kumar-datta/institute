import { NextRequest, NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { fail, readBody } from "@/lib/api";
import { logAudit } from "@/lib/audit";
import { requireApiRole } from "@/lib/auth";
import { isUniqueError, readTextbook } from "@/lib/content-admin";
import { prisma } from "@/lib/db";
import { canManageContent } from "@/lib/teacher-scope";

type Context = { params: Promise<{ id: string }> };

async function authorise(context: Context) {
  const auth = await requireApiRole([Role.ADMIN, Role.TEACHER]);
  if (auth.error || !auth.user) {
    return { response: fail(auth.error ?? "Unauthorized", auth.status) };
  }
  const { id } = await context.params;
  const book = await prisma.textbook.findUnique({ where: { id } });
  if (!book) return { response: fail("Book not found.", 404) };
  if (!(await canManageContent(auth.user, book))) {
    return { response: fail("You cannot change books for this class and subject.", 403) };
  }
  return { user: auth.user, book };
}

export async function PATCH(req: NextRequest, context: Context) {
  const found = await authorise(context);
  if (found.response) return found.response;
  const body = await readBody(req);
  if (!body) return fail("Invalid request.");
  const input = readTextbook(body);
  if (!input.ok) return fail(input.error);

  try {
    await prisma.textbook.update({ where: { id: found.book.id }, data: input.data });
  } catch (err) {
    if (isUniqueError(err)) return fail("This book is already in this subject.", 409);
    throw err;
  }
  await logAudit({
    action: "EDIT_TEXTBOOK",
    actorId: found.user.id,
    metadata: { textbookId: found.book.id, title: input.data.title },
  });
  return NextResponse.json({ ok: true });
}

/** Removes the book from the app. Its lessons and their questions stay. */
export async function DELETE(_req: NextRequest, context: Context) {
  const found = await authorise(context);
  if (found.response) return found.response;
  await prisma.textbook.delete({ where: { id: found.book.id } });
  await logAudit({
    action: "REMOVE_TEXTBOOK",
    actorId: found.user.id,
    metadata: { title: found.book.title, source: found.book.source, location: found.book.location },
  });
  return NextResponse.json({ ok: true });
}
