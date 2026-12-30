/**
 * Every way of reaching a family outside the app goes through this file. To add
 * a paid SMS or WhatsApp service, write its send function here and call it from
 * src/lib/reminder-email.ts, next to sendEmail().
 */
import nodemailer from "nodemailer";
import { parseEmail, parsePhone } from "./contact";
import { formatPaise } from "./money";

const SCHOOL = "Bala Edu Center";
const setting = (name: string) => process.env[name]?.trim() ?? "";

export interface ReminderMessage {
  studentName: string;
  amountPaise: number;
  /** "Term 2 of 4: ₹6,000 due 10 June 2026" */
  details: string;
  /** "December 2026" */
  month: string;
}

/** The same words on every channel. No login details and no links. */
export function reminderText(m: ReminderMessage): string {
  return `${SCHOOL}: fee reminder for ${m.month}. ${m.studentName} has ${formatPaise(
    m.amountPaise
  )} to pay (${m.details}). Please pay at the school office or in the student's account.`;
}

// Email

export interface EmailSetup {
  mode: "test" | "live";
  /** Where every email goes in test mode. */
  testTo: string | null;
  /** Why nothing can be sent, or null when email is ready. */
  problem: string | null;
}

export function emailSetup(): EmailSetup {
  // Anything other than exactly "live" is treated as a test.
  const mode = setting("EMAIL_MODE").toLowerCase() === "live" ? "live" : "test";
  const testTo = parseEmail(setting("EMAIL_TEST_TO"));
  const problem =
    !setting("SMTP_USER") || !setting("SMTP_PASS")
      ? "Email not set up. Fill in SMTP_USER and SMTP_PASS in .env, then restart the site."
      : mode === "test" && !testTo
      ? "Fill in EMAIL_TEST_TO in .env, then restart the site. Until then nothing is sent."
      : null;
  return { mode, testTo, problem };
}

/** A failure explained in plain words. `fatal` means the next email would fail too. */
export class EmailError extends Error {
  constructor(message: string, readonly fatal: boolean) {
    super(message);
  }
}

export function openMailer() {
  const host = setting("SMTP_HOST") || "smtp.gmail.com";
  const port = Number(setting("SMTP_PORT")) || 465;
  const local = host === "localhost" || host === "127.0.0.1";
  return nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    // The password is never sent over an open connection.
    requireTLS: !local,
    // Google shows app passwords with spaces in them.
    auth: { user: setting("SMTP_USER"), pass: setting("SMTP_PASS").replace(/\s/g, "") },
    connectionTimeout: 15_000,
    greetingTimeout: 15_000,
    socketTimeout: 30_000,
  });
}

export async function sendEmail(
  mailer: ReturnType<typeof openMailer>,
  email: { to: string; subject: string; text: string }
) {
  const setup = emailSetup();
  if (setup.problem) throw new EmailError(setup.problem, true);
  try {
    await mailer.sendMail({
      from: { name: SCHOOL, address: parseEmail(setting("EMAIL_FROM")) ?? setting("SMTP_USER") },
      // The last check: in test mode no address but the tester's is ever used.
      to: setup.mode === "live" ? email.to : setup.testTo!,
      subject: email.subject,
      text: email.text,
      disableFileAccess: true,
      disableUrlAccess: true,
    });
  } catch (err) {
    const { code, responseCode, response } = err as {
      code?: string;
      responseCode?: number;
      response?: string;
    };
    if (response?.includes("5.4.5")) {
      throw new EmailError("The mail account has reached its daily limit.", true);
    }
    if (code === "EAUTH") {
      throw new EmailError("The mail service refused the user name or app password.", true);
    }
    if (code === "EENVELOPE") throw new EmailError("The email address was refused.", false);
    if (responseCode === 421 || responseCode === 454 || responseCode === 550) {
      throw new EmailError("The mail service refused this email or its limit is reached.", true);
    }
    throw new EmailError("Could not reach the mail service.", true);
  }
}

export function reminderEmail(m: ReminderMessage, to: string | null, test: boolean) {
  const subject = `${SCHOOL}: fee reminder for ${m.month}`;
  const text = `Hello,\n\n${reminderText(m)}\n\nIf you have already paid, please ignore this email.\n\n${SCHOOL}`;
  return test
    ? {
        subject: `[Test, for ${m.studentName}] ${subject}`,
        text: `This is a test. In live use it would go to ${
          to ?? "nobody, as no email address is saved"
        }, for ${m.studentName}.\n\n${text}`,
      }
    : { subject, text };
}

// WhatsApp

/** A link that opens WhatsApp with the message typed in. The admin presses Send there. */
export function whatsAppLink(phone: string, m: ReminderMessage): string | null {
  const number = parsePhone(phone);
  return number && `https://wa.me/${number}?text=${encodeURIComponent(reminderText(m))}`;
}
