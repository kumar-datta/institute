import { NextRequest, NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { fail, readBody, text } from "@/lib/api";
import { logAudit } from "@/lib/audit";
import { requireApiRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { StudentFees, studentFees } from "@/lib/fees";
import { Admin, amountChange, identityProblem } from "@/lib/identity-check";
import { formatPaise, parseRupees } from "@/lib/money";
import { describeTermChanges, saveRefittedTerms } from "@/lib/term-plans";
import { academicYear } from "@/lib/time";
import { addMissingCharges, takeTurn } from "@/lib/tuition";
import { describeDiscount, discountIn, MonthlyDiscount } from "@/lib/tuition-math";

const CHANGED = "This discount was changed in the meantime, so nothing was saved. Check it and try again.";

/**
 * Sets one student's discount after an identity check. Zero removes it. For
 * full-time it comes off this year's fee, and for tuition off each month that
 * has not been charged yet.
 */
export async function PUT(req: NextRequest) {
  const auth = await requireApiRole([Role.ADMIN]);
  if (auth.error || !auth.user) return fail(auth.error ?? "Unauthorized", auth.status);
  const body = await readBody(req);
  const student = await prisma.user.findFirst({
    where: { id: text(body?.studentId), role: Role.STUDENT },
  });
  if (!student) return fail("Student not found.", 404);

  const fees = await studentFees(student.id);
  if (!fees) return fail("Student not found.", 404);
  if (fees.courseType === "TUITION") return setMonthlyDiscount(auth.user, fees, body ?? {});
  const amountPaise = parseRupees(body?.amount);
  if (amountPaise === null) return fail("Enter the discount in rupees, or 0 for none.");
  if (fees.planPaise === null) return fail("Set the fee for this class first.");
  if (amountPaise > fees.planPaise) return fail("The discount cannot be more than the fee.");

  const key = { studentId: student.id, academicYear: academicYear() };
  const reason = text(body?.reason) || null;
  if (amountPaise > 0 && !reason) return fail("Say why the discount is given.");
  const effects = await describeTermChanges(
    prisma,
    { id: student.id },
    { discountPaise: amountPaise }
  );
  const problem = await identityProblem(
    auth.user,
    {
      action: "discount",
      key: `${student.id} ${key.academicYear}`,
      title: `Discount for ${student.name} (${student.loginId}), ${key.academicYear}`,
      lines: [
        amountChange(fees.discountPaise, amountPaise),
        `Fee after discount: ${formatPaise(fees.planPaise - amountPaise)}`,
        ...effects,
        ...(reason ? [`Reason: ${reason}`] : []),
      ],
    },
    body?.proof
  );
  if (problem) return problem;

  const where = { studentId_academicYear: key };
  const saved = await prisma.$transaction(async (tx) => {
    await takeTurn(tx);
    const now = await tx.feeDiscount.findUnique({ where });
    if ((now?.amountPaise ?? 0) !== fees.discountPaise) return false;
    await tx.feeDiscount.upsert({
      where,
      update: { amountPaise, reason },
      create: { ...key, amountPaise, reason },
    });
    await saveRefittedTerms(tx, { id: student.id });
    return true;
  });
  if (!saved) return fail(CHANGED, 409);
  await logAudit({
    action: "SET_FEE_DISCOUNT",
    actorId: auth.user.id,
    targetId: student.id,
    metadata: { from: fees.discountPaise, to: amountPaise, reason },
  });
  return NextResponse.json({ ok: true });
}

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

async function setMonthlyDiscount(admin: Admin, fees: StudentFees, body: Record<string, unknown>) {
  const byPercent = body.kind === "PERCENT";
  const value = byPercent ? Number(body.amount) : parseRupees(body.amount);
  if (byPercent && !(Number.isInteger(value) && value! >= 0 && value! <= 100)) {
    return fail("Enter a whole percentage from 0 to 100.");
  }
  if (value === null) return fail("Enter the discount in rupees, or 0 for none.");
  const fee = fees.monthlyPaise;
  if (fee === null) return fail("Set the monthly fee first.");
  if (!byPercent && value > fee) return fail("The discount cannot be more than the monthly fee.");

  const from = text(body.from, 7);
  const until = text(body.until, 7) || null;
  const reason = text(body.reason);
  const first = fees.nextUncharged!;
  let next: MonthlyDiscount | null = null;
  if (value > 0) {
    if (!MONTH.test(from) || (until && !MONTH.test(until))) return fail("Choose the months.");
    if (from < first) return fail("Months already charged or paid cannot get a discount.");
    if (until && until < from) return fail("The last month is before the first one.");
    if (!reason) return fail("Say why the discount is given.");
    next = {
      amountPaise: byPercent ? null : value,
      percent: byPercent ? value : null,
      fromMonth: from,
      untilMonth: until,
    };
  }
  const before = fees.tuitionDiscount;
  const words = (d: MonthlyDiscount | null) => (d ? describeDiscount(d) : "No discount");
  const off = next ? discountIn(from, fee, next) : 0;
  const problem = await identityProblem(
    admin,
    {
      action: "tuition-discount",
      key: `${fees.id} ${first}`,
      title: `Tuition discount for ${fees.name} (${fees.loginId})`,
      lines: [
        ...(before ? [`Now: ${words(before)}`] : []),
        `New: ${words(next)}`,
        next
          ? `Monthly fee ${formatPaise(fee)} - ${formatPaise(off)} discount = ${formatPaise(fee - off)}`
          : `Monthly fee ${formatPaise(fee)}`,
        "Months already charged or paid do not change.",
        ...(reason ? [`Reason: ${reason}`] : []),
      ],
    },
    body.proof
  );
  if (problem) return problem;

  const where = { studentId: fees.id };
  const saved = await prisma.$transaction(async (tx) => {
    await takeTurn(tx);
    await addMissingCharges(tx, where);
    const [now, last] = await Promise.all([
      tx.tuitionDiscount.findUnique({ where }),
      tx.tuitionCharge.findFirst({ where, orderBy: { month: "desc" } }),
    ]);
    if (words(now) !== words(before) || (next && last && last.month >= from)) return false;
    await tx.tuitionDiscount.deleteMany({ where });
    if (next) await tx.tuitionDiscount.create({ data: { ...where, ...next, reason } });
    return true;
  });
  if (!saved) return fail(CHANGED, 409);
  await logAudit({
    action: "SET_TUITION_DISCOUNT",
    actorId: admin.id,
    targetId: fees.id,
    metadata: { from: words(before), to: words(next), reason: reason || null },
  });
  return NextResponse.json({ ok: true });
}
