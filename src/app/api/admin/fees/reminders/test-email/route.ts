import { NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { fail } from "@/lib/api";
import { logAudit } from "@/lib/audit";
import { requireApiRole } from "@/lib/auth";
import { sendTestEmail } from "@/lib/reminder-email";

export async function POST() {
  const auth = await requireApiRole([Role.ADMIN]);
  if (auth.error || !auth.user) return fail(auth.error ?? "Unauthorized", auth.status);
  const problem = await sendTestEmail();
  await logAudit({
    action: "SEND_TEST_EMAIL",
    actorId: auth.user.id,
    metadata: { sent: problem === null },
  });
  return problem ? fail(problem, 409) : NextResponse.json({ ok: true });
}
