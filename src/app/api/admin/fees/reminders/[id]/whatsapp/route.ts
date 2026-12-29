import { NextRequest, NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { fail } from "@/lib/api";
import { logAudit } from "@/lib/audit";
import { requireApiRole } from "@/lib/auth";
import { prisma } from "@/lib/db";

/** Notes that the admin opened WhatsApp for this reminder. It does not mean it was sent. */
export async function POST(_req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await requireApiRole([Role.ADMIN]);
  if (auth.error || !auth.user) return fail(auth.error ?? "Unauthorized", auth.status);
  const { id } = await context.params;
  const reminder = await prisma.feeReminder.findUnique({ where: { id } });
  if (!reminder) return fail("Reminder not found.", 404);
  await prisma.feeReminder.update({ where: { id }, data: { whatsappAt: new Date() } });
  await logAudit({
    action: "OPEN_WHATSAPP_REMINDER",
    actorId: auth.user.id,
    targetId: reminder.studentId,
    metadata: { month: reminder.month },
  });
  return NextResponse.json({ ok: true });
}
