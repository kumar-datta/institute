import { prisma } from "./db";
import { allStudentFees, StudentFees, studentFees, whatIsDue } from "./fees";
import { monthKey } from "./time";

async function remind(students: StudentFees[], month: string): Promise<number> {
  const owing = students.filter((s) => s.duePaise > 0);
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
        create: { studentId: s.id, month, amountPaise: s.duePaise, details: whatIsDue(s) },
      })
    )
  );
  return Math.max((await count()) - before, 0);
}

/** Reminds every active student who owes money and has no reminder this month. */
export async function sendMonthlyReminders(now = new Date()): Promise<number> {
  return remind(await allStudentFees(now), monthKey(now));
}

/** This month's reminder for one student, or null once nothing is due. */
export async function reminderFor(studentId: string, now = new Date()) {
  const fees = await studentFees(studentId, undefined, now);
  if (!fees || fees.duePaise === 0) return null;
  const month = monthKey(now);
  await remind([fees], month);
  const reminder = await prisma.feeReminder.findUnique({
    where: { studentId_month: { studentId, month } },
  });
  // The balance can change after the reminder was made, so today's is shown.
  return reminder && { unread: !reminder.readAt, amountPaise: fees.duePaise, details: whatIsDue(fees) };
}

export async function markRemindersRead(studentId: string) {
  await prisma.feeReminder.updateMany({
    where: { studentId, readAt: null },
    data: { readAt: new Date() },
  });
}
