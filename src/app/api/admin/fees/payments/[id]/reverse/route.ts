import { NextRequest, NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { fail, readBody, text } from "@/lib/api";
import { logAudit } from "@/lib/audit";
import { requireApiRole } from "@/lib/auth";
import { reversePayment } from "@/lib/fees";

export async function POST(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await requireApiRole([Role.ADMIN]);
  if (auth.error || !auth.user) return fail(auth.error ?? "Unauthorized", auth.status);
  const { id } = await context.params;
  const body = await readBody(req);
  const reason = text(body?.reason, 300);
  const result = await reversePayment({ paymentId: id, reason, recordedById: auth.user.id });
  if (!result.ok) return fail(result.error, result.status);
  await logAudit({
    action: "REVERSE_PAYMENT",
    actorId: auth.user.id,
    metadata: { paymentId: id, reversalId: result.id, reason },
  });
  return NextResponse.json(result);
}
