import { after, NextRequest, NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { fail } from "@/lib/api";
import { markWrittenTest } from "@/lib/assessments";
import { requireApiRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { hasGrokKey } from "@/lib/grok";

/** Tries again to mark written answers that are still pending. */
export async function POST(_req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await requireApiRole([Role.STUDENT]);
  if (auth.error || !auth.user) return fail(auth.error ?? "Unauthorized", auth.status);
  const { id } = await context.params;
  const test = await prisma.assessment.findFirst({
    where: { id, studentId: auth.user.id, category: "DESCRIPTIVE" },
    select: { markingStatus: true },
  });
  if (!test) return fail("Test not found.", 404);
  if (test.markingStatus === "NOT_SUBMITTED") return fail("Submit the test first.", 409);
  if (test.markingStatus === "DONE") return NextResponse.json({ ok: true });
  if (!hasGrokKey()) {
    return fail("Marking is not switched on yet. Your answers are saved, so please try later.", 503);
  }
  after(() => markWrittenTest(id));
  return NextResponse.json({ ok: true });
}
