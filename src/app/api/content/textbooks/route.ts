import { NextRequest, NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { fail, readBody } from "@/lib/api";
import { logAudit } from "@/lib/audit";
import { requireApiRole } from "@/lib/auth";
import { isUniqueError, readScope, readTextbook } from "@/lib/content-admin";
import { prisma } from "@/lib/db";
import { canManageContent } from "@/lib/teacher-scope";

export async function POST(req: NextRequest) {
  const auth = await requireApiRole([Role.ADMIN, Role.TEACHER]);
  if (auth.error || !auth.user) return fail(auth.error ?? "Unauthorized", auth.status);
  const body = await readBody(req);
  const scope = body && readScope(body);
  if (!body || !scope) return fail("Choose a board, class and subject.");
  if (!(await canManageContent(auth.user, scope))) {
    return fail("You cannot change books for this class and subject.", 403);
  }
  const input = readTextbook(body);
  if (!input.ok) return fail(input.error);

  try {
    const book = await prisma.textbook.create({ data: { ...scope, ...input.data } });
    await logAudit({
      action: "ADD_TEXTBOOK",
      actorId: auth.user.id,
      metadata: { textbookId: book.id, title: book.title },
    });
    return NextResponse.json({ ok: true, id: book.id });
  } catch (err) {
    if (isUniqueError(err)) return fail("This book is already in this subject.", 409);
    throw err;
  }
}
