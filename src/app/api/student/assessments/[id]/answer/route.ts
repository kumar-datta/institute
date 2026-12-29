import { NextRequest, NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { fail, readBody } from "@/lib/api";
import { cleanAnswer, saveAnswer } from "@/lib/assessments";
import { requireApiRole } from "@/lib/auth";

export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await requireApiRole([Role.STUDENT]);
  if (auth.error || !auth.user) return fail(auth.error ?? "Unauthorized", auth.status);
  const { id } = await context.params;
  const answer = cleanAnswer(await readBody(req));
  if (!answer) return fail("Invalid request.");
  return (await saveAnswer(id, auth.user.id, answer))
    ? NextResponse.json({ ok: true })
    : fail("This test is no longer open.", 409);
}
