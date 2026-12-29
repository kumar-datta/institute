import { NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { fail } from "@/lib/api";
import { logAudit } from "@/lib/audit";
import { requireApiRole } from "@/lib/auth";
import { queueReminderEmails, reminderEmailSetup, sendQueuedEmails } from "@/lib/reminder-email";

/** Emails this month's reminders that have not been sent, and tries failed ones again. */
export async function POST() {
  const auth = await requireApiRole([Role.ADMIN]);
  if (auth.error || !auth.user) return fail(auth.error ?? "Unauthorized", auth.status);
  const { problem, mode } = await reminderEmailSetup();
  if (problem) return fail(problem, 409);
  const queued = await queueReminderEmails({ retry: true });
  // Sending is slow on purpose, so it carries on after this reply.
  void sendQueuedEmails();
  await logAudit({
    action: "EMAIL_FEE_REMINDERS",
    actorId: auth.user.id,
    metadata: { queued, mode },
  });
  return NextResponse.json({ queued });
}
