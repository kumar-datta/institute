import { NextRequest, NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { fail, readBody } from "@/lib/api";
import { logAudit } from "@/lib/audit";
import { requireApiRole } from "@/lib/auth";
import { finishOnlinePayment } from "@/lib/online-payments";

/** The gateway's answer for one of the student's own payments. */
export async function POST(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await requireApiRole([Role.STUDENT]);
  if (auth.error || !auth.user) return fail(auth.error ?? "Unauthorized", auth.status);
  const { id } = await context.params;
  const result = await finishOnlinePayment(id, auth.user.id, (await readBody(req)) ?? {});
  if (!result.ok) return fail(result.error, result.status);
  await logAudit({
    action: "ONLINE_PAYMENT",
    actorId: auth.user.id,
    metadata: { onlinePaymentId: id, paid: result.paid },
  });
  return NextResponse.json(result);
}
