import { headers } from "next/headers";
import type { OnlineStatus, Prisma, SubmitReason } from "@prisma/client";
import { logAudit } from "./audit";
import { prisma } from "./db";
import { formatPaise } from "./money";
import { addDays, dayKey, formatDate, formatDateTime, parseDay } from "./time";

/** Opening the same page again within this time is not a new entry. */
const SAME_VISIT_MS = 30 * 60_000;
/** A sign-in lasts this long at most. */
const SESSION_DAYS = 7;

/** Notes that a student opened a book or a result. Only the item's ID and name are kept. */
export async function recordView(
  action: "OPEN_BOOK" | "VIEW_RESULT",
  studentId: string,
  item: { id: string; title: string }
) {
  // The browser may fetch a page before the student opens it.
  const h = await headers();
  if (h.has("next-router-prefetch") || h.get("purpose") === "prefetch") return;
  const recent = await prisma.auditLog.findFirst({
    where: {
      actorId: studentId,
      action,
      createdAt: { gt: new Date(Date.now() - SAME_VISIT_MS) },
      metadata: { contains: JSON.stringify(item.id) },
    },
  });
  if (!recent) await logAudit({ action, actorId: studentId, metadata: item });
}

/** Remembers the day from which opened books and results are recorded. */
export async function markRecordingStarted() {
  const action = "ACTIVITY_RECORDING_STARTED";
  if (!(await prisma.auditLog.findFirst({ where: { action } }))) await logAudit({ action });
}

export async function recordedSince() {
  const first = (action: string) =>
    prisma.auditLog.findFirst({ where: { action }, orderBy: { createdAt: "asc" } });
  const [signIns, views] = await Promise.all([
    first("LOGIN_SUCCESS"),
    first("ACTIVITY_RECORDING_STARTED"),
  ]);
  return { signIns: signIns?.createdAt ?? null, views: views?.createdAt ?? null };
}

export interface SignIn {
  id: string;
  in: Date | null;
  out: Date | null;
}

interface AuthEvent {
  id: string;
  action: string;
  metadata: string | null;
  createdAt: Date;
}

/**
 * Joins sign-ins with their sign-outs, newest first. Entries from before the
 * session was recorded are joined only when a single sign-in could be meant.
 */
export function pairSignIns(events: AuthEvent[]): SignIn[] {
  const rows: SignIn[] = [];
  const bySession = new Map<string, SignIn>();
  let open: SignIn[] = [];
  for (const e of events) {
    const session: string | undefined = e.metadata ? JSON.parse(e.metadata).session : undefined;
    if (e.action === "LOGIN_SUCCESS") {
      const row: SignIn = { id: e.id, in: e.createdAt, out: null };
      rows.push(row);
      if (session) bySession.set(session, row);
      else open.push(row);
    } else if (e.action === "LOGOUT") {
      const known = session && bySession.get(session);
      open = open.filter((r) => addDays(r.in!, SESSION_DAYS) > e.createdAt);
      if (known) {
        known.out = e.createdAt;
      } else if (open.length === 1) {
        open[0].out = e.createdAt;
        open = [];
      } else {
        rows.push({ id: e.id, in: null, out: e.createdAt });
      }
    } else {
      // The office reset the password or stopped the account, which ends every session.
      open = [];
    }
  }
  const at = (r: SignIn) => (r.in ?? r.out)!.getTime();
  return rows.sort((a, b) => at(b) - at(a));
}

export async function signInHistory(studentId: string): Promise<SignIn[]> {
  const events = await prisma.auditLog.findMany({
    where: {
      targetId: studentId,
      action: {
        in: ["LOGIN_SUCCESS", "LOGOUT", "RESET_STUDENT_PASSWORD", "DEACTIVATE_STUDENT"],
      },
    },
    orderBy: { createdAt: "asc" },
  });
  return pairSignIns(events);
}

export interface TimelineEntry {
  id: string;
  at: Date;
  /** The time as shown. Payments entered for an earlier day have only a date. */
  when: string;
  text: string;
  href?: string;
}

const SUBMITTED: Record<SubmitReason, string> = {
  STUDENT: "Submitted a test",
  TIME: "Test submitted because time ran out",
  TAB_SWITCH: "Test submitted because the page was left",
  EXIT_FULLSCREEN: "Test submitted because full screen was left",
};
const ONLINE_ENDED: Partial<Record<OnlineStatus, string>> = {
  FAILED: "Online payment did not go through",
};
const LOGGED: Record<string, string> = {
  LOGIN_SUCCESS: "Signed in",
  LOGOUT: "Signed out",
  LOGIN_FAILED: "Wrong password entered for this account",
  ACCOUNT_LOCKED: "Account locked for 15 minutes after wrong passwords",
  CHANGE_PASSWORD: "Changed the password",
  OPEN_BOOK: "Opened the book",
  VIEW_RESULT: "Viewed the result of",
};

/** Reads the two dates of the filter. Dates that do not exist are ignored. */
export function parseDates(from?: string, to?: string) {
  const start = from ? parseDay(from) : null;
  const end = to ? parseDay(to) : null;
  return {
    from: start ? from! : "",
    to: end ? to! : "",
    range: { gte: start ?? undefined, lt: end ? addDays(end, 1) : undefined },
  };
}

/** What the student did, newest first, joined from every place it is recorded. */
export async function studentTimeline(
  studentId: string,
  range: Prisma.DateTimeFilter & { gte?: Date; lt?: Date },
  page: number,
  pageSize: number
): Promise<{ entries: TimelineEntry[]; total: number }> {
  // Each source gives enough rows to fill every page up to this one.
  const take = page * pageSize;
  const testsBy = (field: "createdAt" | "startedAt" | "submittedAt") => {
    const where: Prisma.AssessmentWhereInput = { studentId, [field]: { not: null, ...range } };
    if (field === "createdAt") where.createdAt = range;
    return Promise.all([
      prisma.assessment.findMany({
        where,
        orderBy: { [field]: "desc" },
        take,
        include: { subject: { select: { name: true } } },
      }),
      prisma.assessment.count({ where }),
    ]);
  };
  const logs: Prisma.AuditLogWhereInput = {
    action: { in: Object.keys(LOGGED) },
    OR: [{ actorId: studentId }, { targetId: studentId, actorId: null }],
    createdAt: range,
  };
  const paid: Prisma.PaymentWhereInput = { studentId, paidOn: range };
  const failed: Prisma.OnlinePaymentWhereInput = { studentId, status: "FAILED", finishedAt: range };

  const [made, started, submitted, logRows, logCount, payRows, payCount, failRows, failCount] =
    await Promise.all([
      testsBy("createdAt"),
      testsBy("startedAt"),
      testsBy("submittedAt"),
      prisma.auditLog.findMany({ where: logs, orderBy: { createdAt: "desc" }, take }),
      prisma.auditLog.count({ where: logs }),
      prisma.payment.findMany({ where: paid, orderBy: { paidOn: "desc" }, take }),
      prisma.payment.count({ where: paid }),
      prisma.onlinePayment.findMany({ where: failed, orderBy: { finishedAt: "desc" }, take }),
      prisma.onlinePayment.count({ where: failed }),
    ]);

  const entry = (
    id: string,
    at: Date,
    text: string,
    href?: string,
    when = formatDateTime(at)
  ): TimelineEntry => ({ id, at, when, text, href });
  type Test = (typeof made)[0][number];
  const nameOf = (t: Test) => `${t.subject.name}, ${t.lessonLabel}`;
  const hrefOf = (testId: string) => `/admin/students/${studentId}/tests/${testId}`;

  const entries = [
    ...made[0].map((t) => entry(`m${t.id}`, t.createdAt, `Made a test: ${nameOf(t)}`)),
    ...started[0].map((t) => entry(`s${t.id}`, t.startedAt!, `Started a test: ${nameOf(t)}`)),
    ...submitted[0].map((t) =>
      entry(
        `e${t.id}`,
        t.submittedAt!,
        `${SUBMITTED[t.submitReason ?? "STUDENT"]}: ${nameOf(t)}`,
        hrefOf(t.id)
      )
    ),
    ...logRows.map((l) => {
      const item: { id?: string; title?: string } = l.metadata ? JSON.parse(l.metadata) : {};
      const viewed = l.action === "OPEN_BOOK" || l.action === "VIEW_RESULT";
      return entry(
        l.id,
        l.createdAt,
        viewed ? `${LOGGED[l.action]} ${item.title}` : LOGGED[l.action],
        l.action === "VIEW_RESULT" && item.id ? hrefOf(item.id) : undefined
      );
    }),
    ...payRows.map((p) => {
      const byStudent = p.recordedById === studentId;
      const amount = formatPaise(Math.abs(p.amountPaise));
      return entry(
        p.id,
        p.paidOn,
        p.amountPaise < 0
          ? `The office reversed a payment of ${amount}`
          : byStudent
          ? `Paid ${amount} online`
          : `Paid ${amount} at the office`,
        `/admin/fees/receipt/${p.id}`,
        parseDay(dayKey(p.paidOn))!.getTime() === p.paidOn.getTime()
          ? formatDate(p.paidOn)
          : undefined
      );
    }),
    ...failRows.map((o) =>
      entry(o.id, o.finishedAt!, `${ONLINE_ENDED[o.status]}: ${formatPaise(o.amountPaise)}`)
    ),
  ]
    .sort((a, b) => b.at.getTime() - a.at.getTime())
    .slice((page - 1) * pageSize, page * pageSize);
  return {
    entries,
    total: made[1] + started[1] + submitted[1] + logCount + payCount + failCount,
  };
}
