import { Prisma } from "@prisma/client";
import { parseEmail } from "./contact";
import { prisma } from "./db";
import { studentFees, whatIsDue } from "./fees";
import { EmailError, emailSetup, openMailer, reminderEmail, sendEmail } from "./notifications";
import { dayKey, monthKey } from "./time";
import { monthName } from "./tuition-math";

/** Gmail stops an account at about 500 emails a day. */
const MAX_PER_DAY = 400;
const GAP_MS = 1500;
const STUCK_AFTER_MS = 10 * 60 * 1000;

/** Email settings, plus the one problem that depends on the data. */
export async function reminderEmailSetup() {
  const setup = emailSetup();
  if (setup.problem || setup.mode === "test") return setup;
  // Real families must never be asked for made-up fees.
  const sample =
    (await prisma.feePlan.count({ where: { isDemo: true } })) +
    (await prisma.tuitionPlan.count({ where: { isDemo: true } }));
  return sample === 0
    ? setup
    : { ...setup, problem: "Sample fees are in use. Run npm run demo:clear before live emails." };
}

/** Takes one of today's emails, or returns false when the day's limit is reached. */
async function takeDailySlot(): Promise<boolean> {
  const key = `emails-${dayKey(new Date())}`;
  const { value } = await prisma.counter.upsert({
    where: { key },
    update: { value: { increment: 1 } },
    create: { key, value: 1 },
  });
  return value <= MAX_PER_DAY;
}

/** Puts this month's unsent reminders in line. With retry, also failed and skipped ones. */
export async function queueReminderEmails({ retry }: { retry: boolean }): Promise<number> {
  const setup = await reminderEmailSetup();
  if (setup.problem) return 0;
  const waiting: Prisma.FeeReminderWhereInput[] = [
    { emailStatus: null },
    // A test email never reached the family, so it does not count once live.
    ...(setup.mode === "live" ? [{ emailStatus: "SENT" as const, emailTest: true }] : []),
    ...(retry ? [{ emailStatus: { in: ["FAILED" as const, "SKIPPED" as const] } }] : []),
  ];
  const { count } = await prisma.feeReminder.updateMany({
    where: { month: monthKey(new Date()), OR: waiting },
    data: { emailStatus: "QUEUED", emailNote: null },
  });
  return count;
}

// One sender at a time, also when development reloads this file.
const shared = globalThis as { reminderSender?: Promise<void> | null };

/** Sends the emails in line, slowly. Returns at once if it is already running. */
export function sendQueuedEmails(): Promise<void> {
  shared.reminderSender ??= run()
    .catch((err) => console.error("Reminder emails stopped:", err instanceof Error ? err.name : ""))
    .finally(() => {
      shared.reminderSender = null;
    });
  return shared.reminderSender;
}

async function run() {
  await prisma.feeReminder.updateMany({
    where: { emailStatus: "SENDING", emailAt: { lt: new Date(Date.now() - STUCK_AFTER_MS) } },
    data: { emailStatus: "FAILED", emailNote: "The site stopped while sending. It may have arrived." },
  });
  if ((await reminderEmailSetup()).problem) return;

  const mailer = openMailer();
  try {
    while (true) {
      const next = await prisma.feeReminder.findFirst({
        where: { emailStatus: "QUEUED", month: monthKey(new Date()) },
        orderBy: { createdAt: "asc" },
      });
      if (!next) return;
      const setup = await reminderEmailSetup();
      if (setup.problem) return;
      const test = setup.mode === "test";
      // Taking the row first means no two senders email the same student.
      const claimed = await prisma.feeReminder.updateMany({
        where: { id: next.id, emailStatus: "QUEUED" },
        data: { emailStatus: "SENDING", emailTest: test, emailAt: new Date() },
      });
      if (claimed.count === 0) continue;
      const finish = (emailStatus: "SENT" | "FAILED" | "SKIPPED" | "QUEUED", note?: string) =>
        prisma.feeReminder.update({
          where: { id: next.id },
          data: { emailStatus, emailNote: note ?? null, emailAt: new Date() },
        });

      const student = await prisma.user.findUniqueOrThrow({
        where: { id: next.studentId },
        include: { studentProfile: { select: { email: true } } },
      });
      const fees = await studentFees(next.studentId);
      const address = parseEmail(student.studentProfile?.email);
      const reason =
        student.status !== "ACTIVE"
          ? "The student is not active."
          : !fees || fees.monthPaise === 0
          ? "Nothing is due any more."
          : test
          ? null
          : student.loginId.startsWith("DEMO-")
          ? "Sample student."
          : !address
          ? "No email address."
          : null;
      if (reason) {
        await finish("SKIPPED", reason);
        continue;
      }
      if (!(await takeDailySlot())) {
        // They stay in line, and the hourly check carries on tomorrow.
        await finish("QUEUED");
        await prisma.feeReminder.updateMany({
          where: { emailStatus: "QUEUED" },
          data: { emailNote: "Today's email limit is reached." },
        });
        return;
      }
      const message = reminderEmail(
        {
          studentName: student.name,
          amountPaise: fees!.monthPaise,
          details: whatIsDue(fees!),
          month: monthName(next.month),
        },
        address,
        test
      );
      try {
        await sendEmail(mailer, { to: address ?? setup.testTo!, ...message });
        await finish("SENT");
      } catch (err) {
        const note = err instanceof EmailError ? err.message : "The email could not be sent.";
        await finish("FAILED", note);
        if (!(err instanceof EmailError) || err.fatal) {
          // Trying the rest would fail too, and repeated wrong passwords get blocked.
          await prisma.feeReminder.updateMany({
            where: { emailStatus: "QUEUED" },
            data: { emailStatus: "FAILED", emailNote: note, emailAt: new Date() },
          });
          return;
        }
      }
      await new Promise((resolve) => setTimeout(resolve, GAP_MS));
    }
  } finally {
    mailer.close();
  }
}

/** Sends one email to the test address. Returns a message when it does not work. */
export async function sendTestEmail(): Promise<string | null> {
  const setup = emailSetup();
  if (setup.problem) return setup.problem;
  if (!setup.testTo) return "Fill in EMAIL_TEST_TO in .env, then restart the site.";
  if (!(await takeDailySlot())) return "Today's email limit is reached.";
  const mailer = openMailer();
  try {
    await sendEmail(mailer, {
      to: setup.testTo,
      subject: "Bala Edu Center: test email",
      text: "This is a test email from the Bala Edu Center site. Email is working.",
    });
    return null;
  } catch (err) {
    return err instanceof EmailError ? err.message : "The email could not be sent.";
  } finally {
    mailer.close();
  }
}
