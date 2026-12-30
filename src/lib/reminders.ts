import { prisma } from "./db";
import { allStudentFees, StudentFees, studentFees, whatIsDue } from "./fees";
import { monthKey } from "./time";

async function remind(students: StudentFees[], now: Date): Promise<number> {
  const month = monthKey(now);
  const owing = students.filter((s) => s.monthPaise > 0);
  if (owing.length === 0) return 0;
  const have = await prisma.feeReminder.findMany({
    where: { month, studentId: { in: owing.map((s) => s.id) } },
    select: { studentId: true },
  });
  const done = new Set(have.map((r) => r.studentId));
  const missing = owing.filter((s) => !done.has(s.id));
  if (missing.length === 0) return 0;
  const count = () => prisma.feeReminder.count({ where: { month } });
  const before = await count();
  // One reminder per student and month, even when two runs overlap.
  await prisma.$transaction(
    missing.map((s) =>
      prisma.feeReminder.upsert({
        where: { studentId_month: { studentId: s.id, month } },
        update: {},
        create: { studentId: s.id, month, amountPaise: s.monthPaise, details: whatIsDue(s, now) },
      })
    )
  );
  return Math.max((await count()) - before, 0);
}

/** Reminds every active student with something to pay this month who has no reminder yet. */
export async function sendMonthlyReminders(now = new Date()): Promise<number> {
  return remind(await allStudentFees(now), now);
}

/** This month's reminder for one student, or null once nothing is left to pay this month. */
export async function reminderFor(studentId: string, now = new Date()) {
  const fees = await studentFees(studentId, undefined, now);
  if (!fees || fees.monthPaise === 0) return null;
  await remind([fees], now);
  const reminder = await prisma.feeReminder.findUnique({
    where: { studentId_month: { studentId, month: monthKey(now) } },
  });
  // The balance can change after the reminder was made, so today's is shown.
  return (
    reminder && {
      unread: !reminder.readAt,
      amountPaise: fees.monthPaise,
      details: whatIsDue(fees, now),
    }
  );
}

export async function markRemindersRead(studentId: string) {
  await prisma.feeReminder.updateMany({
    where: { studentId, readAt: null },
    data: { readAt: new Date() },
  });
}
