import { NextRequest, NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { fail, readBody, text } from "@/lib/api";
import { requireApiRole } from "@/lib/auth";
import { parseRupees } from "@/lib/money";
import { startOnlinePayment } from "@/lib/online-payments";

/** Starts an online payment. The student always comes from the session. */
export async function POST(req: NextRequest) {
  const auth = await requireApiRole([Role.STUDENT]);
  if (auth.error || !auth.user) return fail(auth.error ?? "Unauthorized", auth.status);
  const body = await readBody(req);
  const amountPaise = parseRupees(body?.amount);
  const requestId = text(body?.requestId, 100);
  if (!amountPaise) return fail("Enter an amount in rupees.");
  if (requestId.length < 8) return fail("Invalid request.");
  const result = await startOnlinePayment({
    studentId: auth.user.id,
    amountPaise,
    paidThrough: text(body?.through, 7) || null,
    requestId,
  });
  return result.ok ? NextResponse.json({ url: result.url }) : fail(result.error, result.status);
}
