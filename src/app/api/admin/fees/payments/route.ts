import { NextRequest, NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { fail, readBody, text } from "@/lib/api";
import { logAudit } from "@/lib/audit";
import { requireApiRole } from "@/lib/auth";
import { parseOfflineMethod, recordPayment } from "@/lib/fees";
import { parseRupees } from "@/lib/money";

export async function POST(req: NextRequest) {
  const auth = await requireApiRole([Role.ADMIN]);
  if (auth.error || !auth.user) return fail(auth.error ?? "Unauthorized", auth.status);
  const body = await readBody(req);
  if (!body) return fail("Invalid request.");

  const studentId = text(body.studentId);
  const amountPaise = parseRupees(body.amount);
  const through = text(body.through, 7) || null;
  const method = parseOfflineMethod(body.method);
  const requestId = text(body.requestId, 100);
  if (!studentId) return fail("Choose a student.");
  if (!amountPaise) return fail("Enter an amount in rupees.");
  if (!method) return fail("Choose how the fee was paid.");
  if (requestId.length < 8) return fail("Invalid request.");

  const result = await recordPayment({
    studentId,
    amountPaise,
    through,
    day: text(body.date),
    method,
    note: text(body.note, 300) || null,
    requestId,
    recordedById: auth.user.id,
  });
  if (!result.ok) return fail(result.error, result.status);
  await logAudit({
    action: "RECORD_PAYMENT",
    actorId: auth.user.id,
    targetId: studentId,
    metadata: { paymentId: result.id, amountPaise, method, ...(through ? { paidThrough: through } : {}) },
  });
  return NextResponse.json(result);
}
