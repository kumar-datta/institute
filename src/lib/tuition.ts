import { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { formatPaise } from "./money";
import { dayKey, monthKey } from "./time";
import {
  amountForDays,
  CourseDetails,
  DAYS_IN_FEE_MONTH,
  daysCharged,
  explainAmount,
  firstChargeMonth,
  monthName,
  monthRange,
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
      user: { select: { tuitionCharges: { select: { month: true } } } },
    },
  });
  return students.flatMap((s) => {
    const feePaise = s.monthlyFeePaise ?? s.grade.tuitionPlan?.amountPaise;
    if (feePaise === undefined || !s.tuitionFrom) return [];
    const have = new Set(s.user.tuitionCharges.map((c) => c.month));
    const joined = s.joinedOn ? dayKey(s.joinedOn) : "";
    return monthRange(s.tuitionFrom, current)
      .filter((month) => !have.has(month))
      .map((month) => ({ studentId: s.userId, ...chargeFor(month, joined, feePaise) }));
  });
}

function chargeFor(month: string, joinedDay: string, feePaise: number) {
  const days =
    month === joinedDay.slice(0, 7) ? daysCharged(Number(joinedDay.slice(8))) : DAYS_IN_FEE_MONTH;
  return { month, feePaise, days, amountPaise: amountForDays(feePaise, days) };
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
  const [profile, charges, plan] = await Promise.all([
    tx.studentProfile.findUniqueOrThrow({ where: { userId: studentId } }),
    tx.tuitionCharge.findMany({ where: { studentId }, orderBy: { month: "asc" } }),
    tx.tuitionPlan.findUnique({ where: { gradeId: next.gradeId } }),
  ]);
  const nothing = async () => {};
  const feePaise = next.monthlyFeePaise ?? plan?.amountPaise ?? 0;
  const charged = charges.reduce((sum, c) => sum + c.amountPaise, 0);

  if (next.courseType === "FULL_TIME") {
    if (profile.courseType === "FULL_TIME") return { lines: [], tuitionFrom: null, apply: nothing };
    return {
      tuitionFrom: null,
      apply: nothing,
      lines: [
        "The full yearly fee for the class applies, whatever the joining date.",
        `Tuition charges made so far (${formatPaise(charged)}) stay, and any unpaid part is still due.`,
        "No more monthly tuition charges are made.",
        "Payments already recorded do not change. Tuition payments do not count towards the yearly fee.",
      ],
    };
  }

  const joined = next.joined!;
  const joinedMonth = joined.slice(0, 7);

  if (profile.courseType === "FULL_TIME") {
    const from = joinedMonth > current ? joinedMonth : current;
    const existing = charges.find((c) => c.month === from);
    const first = chargeFor(from, joined, feePaise);
    return {
      tuitionFrom: from,
      apply: nothing,
      lines: [
        "The yearly fee stops applying to this student, along with any discount or unpaid part of it.",
        existing
          ? `${monthName(from)} already has a tuition charge of ${formatPaise(existing.amountPaise)}, which stays.`
          : `Monthly tuition starts in ${monthName(from)}: ${explainAmount(first.feePaise, first.days)}.`,
        `After that, ${formatPaise(feePaise)} is charged every month.`,
        "Payments already recorded do not change. Payments for the yearly fee do not count towards tuition.",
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
    .map((c) => ({ id: c.id, was: c.amountPaise, ...chargeFor(c.month, joined, c.feePaise) }))
    .filter((c) => c.was !== c.amountPaise);
  const have = new Set(charges.map((c) => c.month));
  const added = monthRange(tuitionFrom, current)
    .filter((month) => !have.has(month))
    .map((month) => chargeFor(month, joined, feePaise));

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
