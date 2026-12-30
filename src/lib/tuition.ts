import { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { formatPaise } from "./money";
import { dayKey, monthKey } from "./time";
import {
  chargeFor,
  CourseDetails,
  discountIn,
  explainAmount,
  firstChargeMonth,
  monthName,
  monthRange,
  unpaidParts,
} from "./tuition-math";

type Tx = Prisma.TransactionClient;
type Who = { studentId?: string; gradeId?: string };

/** Writing first makes the changes wait their turn instead of overlapping. */
export async function takeTurn(tx: Tx) {
  await tx.counter.upsert({
    where: { key: "fee-changes" },
    update: { value: { increment: 1 } },
    create: { key: "fee-changes", value: 1 },
  });
}

/** Charges that active tuition students should have by now but do not. */
async function missingCharges(db: Tx, who: Who, now: Date) {
  const current = monthKey(now);
  const students = await db.studentProfile.findMany({
    where: {
      courseType: "TUITION",
      tuitionFrom: { lte: current },
      userId: who.studentId,
      gradeId: who.gradeId,
      user: { status: "ACTIVE" },
    },
    select: {
      userId: true,
      joinedOn: true,
      tuitionFrom: true,
      monthlyFeePaise: true,
      grade: { select: { tuitionPlan: { select: { amountPaise: true } } } },
      user: { select: { tuitionCharges: { select: { month: true } }, tuitionDiscount: true } },
    },
  });
  return students.flatMap((s) => {
    const feePaise = s.monthlyFeePaise ?? s.grade.tuitionPlan?.amountPaise;
    if (feePaise === undefined || !s.tuitionFrom) return [];
    const have = new Set(s.user.tuitionCharges.map((c) => c.month));
    const joined = s.joinedOn ? dayKey(s.joinedOn) : "";
    return monthRange(s.tuitionFrom, current)
      .filter((month) => !have.has(month))
      .map((month) => ({ studentId: s.userId, ...chargeFor(month, joined, feePaise, discountIn(month, feePaise, s.user.tuitionDiscount)) }));
  });
}

export async function addMissingCharges(tx: Tx, who: Who = {}, now = new Date()) {
  for (const charge of await missingCharges(tx, who, now)) {
    await tx.tuitionCharge.upsert({
      where: { studentId_month: { studentId: charge.studentId, month: charge.month } },
      update: {},
      create: charge,
    });
  }
}

/** Brings tuition charges up to the current month. Safe to call at any time. */
export async function ensureCharges(who: Who = {}, now = new Date()) {
  if ((await missingCharges(prisma, who, now)).length === 0) return;
  await prisma.$transaction(
    async (tx) => {
      await takeTurn(tx);
      await addMissingCharges(tx, who, now);
    },
    { maxWait: 10_000, timeout: 30_000 }
  );
}

/** Tuition money received so far, less reversals. */
async function tuitionPaid(tx: Tx, studentId: string): Promise<number> {
  const { _sum } = await tx.payment.aggregate({
    where: { studentId },
    _sum: { tuitionPaise: true },
  });
  return _sum.tuitionPaise ?? 0;
}

/**
 * Removes the charges of later months, for a student who leaves or changes
 * course. Payments stay, so what was paid ahead becomes advance credit.
 */
export async function dropMonthsAhead(tx: Tx, studentId: string, now = new Date()) {
  await tx.tuitionCharge.deleteMany({ where: { studentId, month: { gt: monthKey(now) } } });
}

/** After a payment is reversed, later months that are no longer paid are removed. */
export async function dropUnpaidMonthsAhead(tx: Tx, studentId: string, now = new Date()) {
  const charges = await tx.tuitionCharge.findMany({ where: { studentId } });
  const unpaid = unpaidParts(charges, await tuitionPaid(tx, studentId)).map((u) => u.month);
  await tx.tuitionCharge.deleteMany({
    where: { studentId, month: { gt: monthKey(now), in: unpaid } },
  });
}

/** Tuition money that is more than the charges up to this month. */
export async function advanceCredit(tx: Tx, studentId: string, now = new Date()): Promise<number> {
  const { _sum } = await tx.tuitionCharge.aggregate({
    where: { studentId, month: { lte: monthKey(now) } },
    _sum: { amountPaise: true },
  });
  return Math.max((await tuitionPaid(tx, studentId)) - (_sum.amountPaise ?? 0), 0);
}

/**
 * Works out what a change of course or joining date does to a student's
 * charges. The lines are shown to the admin, and apply() makes the change.
 * Payments are never touched.
 */
export async function planCourseChange(
  tx: Tx,
  studentId: string,
  next: CourseDetails,
  now = new Date()
): Promise<{ lines: string[]; tuitionFrom: string | null; apply: () => Promise<void> }> {
  const current = monthKey(now);
  const [profile, charges, plan, discount, credit] = await Promise.all([
    tx.studentProfile.findUniqueOrThrow({ where: { userId: studentId } }),
    tx.tuitionCharge.findMany({ where: { studentId }, orderBy: { month: "asc" } }),
    tx.tuitionPlan.findUnique({ where: { gradeId: next.gradeId } }),
    tx.tuitionDiscount.findUnique({ where: { studentId } }),
    advanceCredit(tx, studentId, now),
  ]);
  const nothing = async () => {};
  const newCharge = (month: string, joinedDay: string, fee: number) =>
    chargeFor(month, joinedDay, fee, discountIn(month, fee, discount));
  const feePaise = next.monthlyFeePaise ?? plan?.amountPaise ?? null;
  const charged = charges
    .filter((c) => c.month <= current)
    .reduce((sum, c) => sum + c.amountPaise, 0);

  if (next.courseType === "FULL_TIME") {
    if (profile.courseType === "FULL_TIME") return { lines: [], tuitionFrom: null, apply: nothing };
    return {
      tuitionFrom: null,
      apply: () => dropMonthsAhead(tx, studentId, now),
      lines: [
        "The full yearly fee for the class applies, whatever the joining date.",
        `Tuition charges made so far (${formatPaise(charged)}) stay, and any unpaid part is still due.`,
        "No more monthly tuition charges are made.",
        "Payments already recorded do not change. Tuition payments do not count towards the yearly fee.",
        ...(credit > 0
          ? [
              `${formatPaise(credit)} was paid in advance. It stays as advance credit for tuition. To use it for the yearly fee, reverse that payment and record it again.`,
            ]
          : []),
      ],
    };
  }

  const joined = next.joined!;
  const joinedMonth = joined.slice(0, 7);

  if (profile.courseType === "FULL_TIME") {
    const from = joinedMonth > current ? joinedMonth : current;
    const existing = charges.find((c) => c.month === from);
    return {
      tuitionFrom: from,
      apply: nothing,
      lines: [
        "The yearly fee stops applying to this student, along with any discount or unpaid part of it.",
        existing
          ? `${monthName(from)} already has a tuition charge of ${formatPaise(existing.amountPaise)}, which stays.`
          : feePaise !== null
          ? `Monthly tuition starts in ${monthName(from)}: ${explainAmount(feePaise, newCharge(from, joined, feePaise).days, discountIn(from, feePaise, discount))}.`
          : `Monthly tuition starts in ${monthName(from)}.`,
        feePaise !== null
          ? `After that, ${formatPaise(feePaise)} is charged every month${discount ? ", less any discount" : ""}.`
          : "The class has no monthly fee yet, so nothing is charged until you set it. Then every month since the start is charged.",
        "Payments already recorded do not change. Payments for the yearly fee do not count towards tuition.",
        ...(credit > 0 ? [`The advance credit of ${formatPaise(credit)} is used for tuition.`] : []),
      ],
    };
  }

  // Still on tuition: only the joining date can change charges already made.
  const before = profile.joinedOn ? dayKey(profile.joinedOn) : "";
  const oldFrom = profile.tuitionFrom ?? current;
  if (before === joined) return { lines: [], tuitionFrom: oldFrom, apply: nothing };

  const startedOnJoining = before !== "" && oldFrom === firstChargeMonth(before, oldFrom);
  const tuitionFrom = startedOnJoining
    ? firstChargeMonth(joined, oldFrom)
    : joinedMonth > oldFrom
    ? joinedMonth
    : oldFrom;

  const removed = charges.filter((c) => c.month < joinedMonth);
  const changed = charges
    .filter((c) => c.month >= joinedMonth)
    .map((c) => ({ id: c.id, was: c.amountPaise, ...chargeFor(c.month, joined, c.feePaise, c.discountPaise) }))
    .filter((c) => c.was !== c.amountPaise);
  const have = new Set(charges.map((c) => c.month));
  const added =
    feePaise === null
      ? []
      : monthRange(tuitionFrom, current)
          .filter((month) => !have.has(month))
          .map((month) => newCharge(month, joined, feePaise));

  const lines = [
    ...removed.map((c) => `${monthName(c.month)}: the charge of ${formatPaise(c.amountPaise)} is removed.`),
    ...changed.map(
      (c) =>
        `${monthName(c.month)}: changes from ${formatPaise(c.was)} to ${formatPaise(c.amountPaise)}.`
    ),
    ...added.map((c) => `${monthName(c.month)}: a charge of ${formatPaise(c.amountPaise)} is added.`),
  ];
  if (lines.length > 0) {
    lines.push("Payments already recorded do not change. Anything overpaid counts towards later months.");
  }
  return {
    lines,
    tuitionFrom,
    apply: async () => {
      await tx.tuitionCharge.deleteMany({ where: { id: { in: removed.map((c) => c.id) } } });
      for (const c of changed) {
        await tx.tuitionCharge.update({
          where: { id: c.id },
          data: { days: c.days, amountPaise: c.amountPaise },
        });
      }
    },
  };
}
