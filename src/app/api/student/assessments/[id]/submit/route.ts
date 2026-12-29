import { after, NextRequest, NextResponse } from "next/server";
import { Role, SubmitReason } from "@prisma/client";
import { fail, readBody } from "@/lib/api";
import { cleanAnswer, markWrittenTest, MAX_QUESTIONS, submitTest } from "@/lib/assessments";
import { requireApiRole } from "@/lib/auth";

export async function POST(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await requireApiRole([Role.STUDENT]);
  if (auth.error || !auth.user) return fail(auth.error ?? "Unauthorized", auth.status);
  const { id } = await context.params;
  const body = (await readBody(req)) ?? {};

  const reason =
    body.reason === "TAB_SWITCH" || body.reason === "EXIT_FULLSCREEN" || body.reason === "TIME"
      ? (body.reason as SubmitReason)
      : SubmitReason.STUDENT;
  const answers = (Array.isArray(body.answers) ? body.answers : [])
    .slice(0, MAX_QUESTIONS.MCQ)
    .map(cleanAnswer)
    .filter((a) => a !== null);

  const result = await submitTest(id, auth.user.id, reason, answers);
  if (result === "NOT_FOUND") return fail("Test not found.", 404);
  if (result === "NOT_STARTED") return fail("This test has not been started.", 409);
  // Written answers are marked after the reply, so closing the page is safe.
  if (result === "SUBMITTED") after(() => markWrittenTest(id));
  return NextResponse.json({ ok: true, alreadySubmitted: result === "ALREADY" });
}
