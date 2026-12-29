import { NextRequest, NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { fail, readBody, text } from "@/lib/api";
import { logAudit } from "@/lib/audit";
import { requireApiRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { studentFeeStatus } from "@/lib/fees";
import { parseRupees } from "@/lib/money";
import { academicYear } from "@/lib/time";

/** Sets one student's discount for the current school year. Zero removes it. */
export async function PUT(req: NextRequest) {
  const auth = await requireApiRole([Role.ADMIN]);
  if (auth.error || !auth.user) return fail(auth.error ?? "Unauthorized", auth.status);
  const body = await readBody(req);
  const amountPaise = parseRupees(body?.amount);
  if (amountPaise === null) return fail("Enter the discount in rupees, or 0 for none.");
  const student = await prisma.user.findFirst({
    where: { id: text(body?.studentId), role: Role.STUDENT },
  });
  if (!student) return fail("Student not found.", 404);

  const status = await studentFeeStatus(student.id);
  if (status.planPaise === null) return fail("Set the fee for this class first.");
  if (amountPaise > status.planPaise) return fail("The discount cannot be more than the fee.");

  const key = { studentId: student.id, academicYear: academicYear() };
  const reason = text(body?.reason) || null;
  await prisma.feeDiscount.upsert({
    where: { studentId_academicYear: key },
    update: { amountPaise, reason },
    create: { ...key, amountPaise, reason },
  });
  await logAudit({
    action: "SET_FEE_DISCOUNT",
    actorId: auth.user.id,
    targetId: student.id,
    metadata: { from: status.discountPaise, to: amountPaise, reason },
  });
  return NextResponse.json({ ok: true });
}
