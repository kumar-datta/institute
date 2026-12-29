import { NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { fail } from "@/lib/api";
import { logAudit } from "@/lib/audit";
import { requireApiRole } from "@/lib/auth";
import { sendMonthlyReminders } from "@/lib/reminders";

/** Sends this month's reminders to students who owe money and have none yet. */
export async function POST() {
  const auth = await requireApiRole([Role.ADMIN]);
  if (auth.error || !auth.user) return fail(auth.error ?? "Unauthorized", auth.status);
  const sent = await sendMonthlyReminders();
  await logAudit({ action: "SEND_FEE_REMINDERS", actorId: auth.user.id, metadata: { sent } });
  return NextResponse.json({ sent });
}
