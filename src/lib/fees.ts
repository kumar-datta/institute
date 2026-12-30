import { PaymentMethod, Prisma } from "@prisma/client";
import { prisma } from "./db";
import { formatPaise } from "./money";
import { academicYear, dayKey, monthKey, parseDay } from "./time";
import { dropUnpaidMonthsAhead, ensureCharges } from "./tuition";
import {
  addMonths,
  AdvanceOption,
  advanceOptions,
  chargeFor,
  Course,
  discountIn,
  MonthAmount,
  MonthlyDiscount,
  monthName,
  monthRange,
  monthsPaidBy,
  sumPaise,
  unpaidParts,
} from "./tuition-math";
import {
  dayName,
  monthEnd,
  owedBy,
  refitTerms,
  Term,
  TermPart,
  TermPlanDetails,
  TermState,
  termsPaidBy,
  termStates,
} from "./terms";

export const METHOD_LABEL: Record<PaymentMethod, string> = {
  CASH: "Cash",
  UPI: "UPI",
  BANK: "Bank transfer",
  CHEQUE: "Cheque",
  ONLINE: "Online",
  ONLINE_DEMO: "Online (demo)",
};

export const ONLINE_METHODS: PaymentMethod[] = ["ONLINE", "ONLINE_DEMO"];

/** The ways the office can record a payment. Online ones come only from the gateway. */
export function parseOfflineMethod(raw: unknown): PaymentMethod | null {
  return raw === "CASH" || raw === "UPI" || raw === "BANK" || raw === "CHEQUE" ? raw : null;
}

export interface StudentFees {
  id: string;
  name: string;
  loginId: string;
  gradeId: string;
  gradeName: string;
  gradeLevel: number;
  sectionName: string;
  courseType: Course;
  /** Full-time: the class's yearly fee, or null when it is not set. */
  planPaise: number | null;
  discountPaise: number;
  yearlyPaidPaise: number;
  /** The part of the yearly fee whose date has come. Without terms, all of it. */
  yearlyDuePaise: number;
  /** What is left of the whole yearly fee. */
  yearlyBalancePaise: number;
  /** Paid beyond the yearly fee, such as after a later discount. */
  yearlyCreditPaise: number;
  /** The saved terms, or null when the yearly fee is due at once. */
  termPlan: TermPlanDetails | null;
  terms: TermState[];
  /** "2026-12-05", or "" when it is not known. */
  joinedDay: string;
  /** Tuition: this student's monthly fee, or null when it is not set. */
  monthlyPaise: number | null;
  hasOwnMonthlyFee: boolean;
  tuitionDiscount: (MonthlyDiscount & { reason: string }) | null;
  /** The first month that has no charge yet, which a new discount can start from. */
  nextUncharged: string | null;
  /** Tuition charges up to this month and payments, of all years. Unpaid months carry over. */
  chargedPaise: number;
  tuitionPaidPaise: number;
  tuitionDuePaise: number;
  /** What is left to pay for each month up to this one, oldest first. */
  unpaid: MonthAmount[];
  /** Tuition money paid beyond this month, and the last later month it fully pays. */
  creditPaise: number;
  paidThrough: string | null;
  /** The ways to pay ahead. Empty for full-time and inactive students. */
  advance: AdvanceOption[];
  paidPaise: number;
  /** To pay now. */
  duePaise: number;
  /** To pay now or later this school year. */
  balancePaise: number;
  /** To pay by the end of this month. Reminders ask for this. */
  monthPaise: number;
}

type Db = Prisma.TransactionClient | typeof prisma;

/** Fee details of the matching students, in a fixed number of queries. */
async function loadFees(
  where: Prisma.UserWhereInput,
  year: string,
  db: Db,
  now = new Date()
): Promise<StudentFees[]> {
  const current = monthKey(now);
  const students = { role: "STUDENT" as const, studentProfile: { isNot: null }, ...where };
  const [users, plans, tuitionPlans, discounts, yearly, tuition, charges, termPlans] = await Promise.all([
    db.user.findMany({
      where: students,
      select: {
        id: true,
        name: true,
        loginId: true,
        status: true,
        tuitionDiscount: true,
        studentProfile: {
          select: {
            courseType: true,
            monthlyFeePaise: true,
            joinedOn: true,
            tuitionFrom: true,
            grade: true,
            section: true,
          },
        },
      },
      orderBy: { name: "asc" },
    }),
    db.feePlan.findMany({ where: { academicYear: year } }),
    db.tuitionPlan.findMany(),
    db.feeDiscount.findMany({ where: { academicYear: year, student: students } }),
    db.payment.groupBy({
      by: ["studentId"],
      where: { academicYear: year, student: students },
      _sum: { amountPaise: true, tuitionPaise: true },
    }),
    db.payment.groupBy({
      by: ["studentId"],
      where: { student: students },
      _sum: { tuitionPaise: true },
    }),
    db.tuitionCharge.findMany({ where: { student: students }, orderBy: { month: "asc" } }),
    db.termPlan.findMany({ where: { academicYear: year, student: students } }),
  ]);
  const today = dayKey(now);
  const termPlanOf = new Map(termPlans.map((p) => [p.studentId, p]));
  const planOf = new Map(plans.map((p) => [p.gradeId, p.amountPaise]));
  const tuitionPlanOf = new Map(tuitionPlans.map((p) => [p.gradeId, p.amountPaise]));
  const discountOf = new Map(discounts.map((d) => [d.studentId, d.amountPaise]));
  const yearlyPaidOf = new Map(
    yearly.map((p) => [p.studentId, (p._sum.amountPaise ?? 0) - (p._sum.tuitionPaise ?? 0)])
  );
  const tuitionPaidOf = new Map(tuition.map((p) => [p.studentId, p._sum.tuitionPaise ?? 0]));
  const chargesOf = Map.groupBy(charges, (c) => c.studentId);

  return users
    .map((u): StudentFees => {
      const { grade, section, courseType, monthlyFeePaise, joinedOn, tuitionFrom } =
        u.studentProfile!;
      const fullTime = courseType === "FULL_TIME";
      const planPaise = fullTime ? planOf.get(grade.id) ?? null : null;
      const discountPaise = fullTime ? discountOf.get(u.id) ?? 0 : 0;
      const yearlyPaidPaise = yearlyPaidOf.get(u.id) ?? 0;
      const yearlyFee = Math.max((planPaise ?? 0) - discountPaise, 0);
      const yearlyBalancePaise = Math.max(yearlyFee - yearlyPaidPaise, 0);
      const saved = fullTime ? termPlanOf.get(u.id) : undefined;
      const termPlan = saved
        ? {
            months: saved.months,
            terms: refitTerms(JSON.parse(saved.terms) as Term[], yearlyFee, yearlyPaidPaise),
          }
        : null;
      const terms = termPlan ? termStates(termPlan.terms, yearlyPaidPaise, today) : [];
      const yearlyDuePaise = terms.length > 0 ? owedBy(terms, today) : yearlyBalancePaise;

      const tuitionPaidPaise = tuitionPaidOf.get(u.id) ?? 0;
      const charges = chargesOf.get(u.id) ?? [];
      const soFar = charges.filter((c) => c.month <= current);
      const chargedPaise = soFar.reduce((sum, c) => sum + c.amountPaise, 0);
      const stillUnpaid = new Set(unpaidParts(charges, tuitionPaidPaise).map((m) => m.month));
      const paidAhead = charges.filter((c) => c.month > current && !stillUnpaid.has(c.month));
      const monthlyPaise = fullTime ? null : monthlyFeePaise ?? tuitionPlanOf.get(grade.id) ?? null;
      const tuitionDuePaise = Math.max(chargedPaise - tuitionPaidPaise, 0);
      const lastCharged = charges.at(-1)?.month;
      const afterCharges = lastCharged ? addMonths(lastCharged, 1) : "";
      const startsIn = tuitionFrom ?? current;
      const nextUncharged = afterCharges > startsIn ? afterCharges : startsIn;
      return {
        id: u.id,
        name: u.name,
        loginId: u.loginId,
        gradeId: grade.id,
        gradeName: grade.name,
        gradeLevel: grade.level,
        sectionName: section.name,
        courseType,
        planPaise,
        discountPaise,
        yearlyPaidPaise,
        yearlyDuePaise,
        yearlyBalancePaise,
        yearlyCreditPaise: fullTime ? Math.max(yearlyPaidPaise - yearlyFee, 0) : 0,
        termPlan,
        terms,
        joinedDay: joinedOn ? dayKey(joinedOn) : "",
        monthlyPaise,
        hasOwnMonthlyFee: !fullTime && monthlyFeePaise !== null,
        tuitionDiscount: fullTime ? null : u.tuitionDiscount,
        nextUncharged: fullTime ? null : nextUncharged,
        chargedPaise,
        tuitionPaidPaise,
        tuitionDuePaise,
        unpaid: unpaidParts(soFar, tuitionPaidPaise),
        creditPaise: Math.max(tuitionPaidPaise - chargedPaise, 0),
        paidThrough: paidAhead.at(-1)?.month ?? null,
        advance:
          monthlyPaise !== null && tuitionFrom && u.status === "ACTIVE"
            ? advanceOptions({
                charges,
                paidPaise: tuitionPaidPaise,
                tuitionFrom,
                joinedDay: joinedOn ? dayKey(joinedOn) : "",
                feePaise: monthlyPaise,
                discount: u.tuitionDiscount,
                current,
              })
            : [],
        paidPaise: (fullTime ? yearlyPaidPaise : 0) + tuitionPaidPaise,
        duePaise: yearlyDuePaise + tuitionDuePaise,
        balancePaise: yearlyBalancePaise + tuitionDuePaise,
        monthPaise:
          (terms.length ? owedBy(terms, monthEnd(today)) : yearlyBalancePaise) + tuitionDuePaise,
      };
    })
    .sort((a, b) => a.gradeLevel - b.gradeLevel || a.name.localeCompare(b.name));
}

/** Fees of the matching students, read inside a change that is being saved. */
export const feesIn = (db: Prisma.TransactionClient, who: Prisma.UserWhereInput) =>
  loadFees(who, academicYear(), db);

/** Fees of every student, also inactive ones, without making new charges. */
export async function everyStudentsFees(): Promise<Map<string, StudentFees>> {
  return new Map((await loadFees({}, academicYear(), prisma)).map((s) => [s.id, s]));
}

/** Fees of every active student for the current school year. */
export async function allStudentFees(now = new Date()): Promise<StudentFees[]> {
  await ensureCharges({}, now);
  return loadFees({ status: "ACTIVE" }, academicYear(now), prisma, now);
}

/** Inactive students whose tuition was paid ahead, so the money is not forgotten. */
export async function creditsOfInactiveStudents(): Promise<StudentFees[]> {
  const inactive = await loadFees({ status: "INACTIVE" }, academicYear(), prisma);
  return inactive.filter((s) => s.creditPaise > 0);
}

/** Fees of one student, or null when there is no such student. */
export async function studentFees(
  studentId: string,
  year = academicYear(),
  now = new Date()
): Promise<StudentFees | null> {
  await ensureCharges({ studentId }, now);
  return (await loadFees({ id: studentId }, year, prisma, now))[0] ?? null;
}

/** "Term 2 of 4: ₹6,000 due 10 June 2026" or "Tuition for December 2026: ₹2,700" */
export function whatIsDue(fees: StudentFees, now = new Date()): string {
  const year = academicYear(now);
  const parts: string[] = [];
  if (fees.terms.length === 0 && fees.yearlyBalancePaise > 0) {
    parts.push(`Yearly fee ${year}: ${formatPaise(fees.yearlyBalancePaise)}`);
  }
  const today = dayKey(now);
  for (const t of fees.terms) {
    const left = t.paise - t.paidPaise;
    if (left === 0 || t.date > monthEnd(today)) continue;
    parts.push(
      `Term ${t.number} of ${fees.terms.length}: ${formatPaise(left)} ${
        t.date < today ? "overdue since" : "due"
      } ${dayName(t.date)}`
    );
  }
  if (fees.unpaid.length > 3) {
    const [first, last] = [fees.unpaid[0], fees.unpaid[fees.unpaid.length - 1]];
    parts.push(
      `Tuition for ${fees.unpaid.length} months, ${monthName(first.month)} to ${monthName(
        last.month
      )}: ${formatPaise(fees.tuitionDuePaise)}`
    );
  } else {
    parts.push(...fees.unpaid.map((m) => `Tuition for ${monthName(m.month)}: ${formatPaise(m.paise)}`));
  }
  return parts.join("; ");
}

async function nextReceiptNumber(tx: Prisma.TransactionClient, year: string): Promise<string> {
  const { value } = await tx.counter.upsert({
    where: { key: `receipt-${year}` },
    update: { value: { increment: 1 } },
    create: { key: `receipt-${year}`, value: 1 },
  });
  return `BEC/${year}/${String(value).padStart(4, "0")}`;
}

/** Finds the chosen way of paying ahead and checks that its total has not changed. */
export function findAdvance(
  fees: StudentFees,
  through: string,
  amountPaise: number
): { ok: true; option: AdvanceOption } | { ok: false; error: string } {
  const option = fees.advance.find((o) => o.through === through);
  if (!option) {
    return { ok: false, error: "These months are already paid or cannot be paid now. Check the fees again." };
  }
  if (option.totalPaise !== amountPaise) {
    return {
      ok: false,
      error: `The total is now ${formatPaise(option.totalPaise)}. Check the months and try again.`,
    };
  }
  return { ok: true, option };
}

/** Saves the charges of the months paid ahead, so a later fee change leaves them alone. */
async function chargeMonthsAhead(
  tx: Prisma.TransactionClient,
  studentId: string,
  option: AdvanceOption,
  now: Date
) {
  const { joinedOn, tuitionFrom, monthlyFeePaise, grade } =
    await tx.studentProfile.findUniqueOrThrow({
      where: { userId: studentId },
      include: { grade: { include: { tuitionPlan: true } } },
    });
  const discount = await tx.tuitionDiscount.findUnique({ where: { studentId } });
  const feePaise = monthlyFeePaise ?? grade.tuitionPlan!.amountPaise;
  const next = addMonths(monthKey(now), 1);
  for (const month of monthRange(tuitionFrom! > next ? tuitionFrom! : next, option.through)) {
    await tx.tuitionCharge.upsert({
      where: { studentId_month: { studentId, month } },
      update: {},
      create: {
        studentId,
        ...chargeFor(
          month,
          joinedOn ? dayKey(joinedOn) : "",
          feePaise,
          discountIn(month, feePaise, discount)
        ),
      },
    });
  }
}

/** The tuition months that a payment paid, or an empty list for older payments. */
export function monthsOf(payment: { tuitionMonths: string | null }): MonthAmount[] {
  return payment.tuitionMonths ? JSON.parse(payment.tuitionMonths) : [];
}

/** The terms that a payment paid, or an empty list when the fee was not in terms. */
export function termsOf(payment: { terms: string | null }): TermPart[] {
  return payment.terms ? JSON.parse(payment.terms) : [];
}

type Result = { ok: true; id: string } | { ok: false; error: string; status?: number };

export async function recordPayment(input: {
  studentId: string;
  amountPaise: number;
  /** Set to pay tuition ahead: the last month to pay, "2027-03". */
  through?: string | null;
  day: string;
  method: PaymentMethod;
  note: string | null;
  requestId: string;
  recordedById: string;
  /** Extra work that must succeed or fail together with the payment. */
  alongside?: (tx: Prisma.TransactionClient, paymentId: string) => Promise<void>;
}): Promise<Result> {
  if (input.amountPaise <= 0) return { ok: false, error: "Enter an amount above zero." };
  const now = new Date();
  const day = parseDay(input.day);
  if (!day) return { ok: false, error: "Enter a valid date." };
  if (day > now) return { ok: false, error: "The payment date cannot be in the future." };
  const year = academicYear(day);
  if (year !== academicYear(now)) {
    return { ok: false, error: `Choose a date in the current school year, ${academicYear(now)}.` };
  }

  const findExisting = () => prisma.payment.findUnique({ where: { requestId: input.requestId } });
  const same = await findExisting();
  if (same) return { ok: true, id: same.id };
  await ensureCharges({ studentId: input.studentId }, now);

  try {
    return await prisma.$transaction(async (tx): Promise<Result> => {
      // Taking the number first makes payments wait their turn, so two people
      // cannot both collect the same remaining balance.
      const receiptNo = await nextReceiptNumber(tx, year);
      const [status] = await loadFees({ id: input.studentId }, year, tx, now);
      if (!status) throw new RejectedPayment("Student not found.");
      if (status.balancePaise === 0 && status.planPaise === null && status.monthlyPaise === null) {
        throw new RejectedPayment("Set the fee for this class before recording a payment.");
      }
      const ahead = input.through ? findAdvance(status, input.through, input.amountPaise) : null;
      if (ahead && !ahead.ok) throw new RejectedPayment(ahead.error);
      if (ahead?.ok) await chargeMonthsAhead(tx, input.studentId, ahead.option, now);
      if (!ahead && input.amountPaise > status.balancePaise) {
        throw new RejectedPayment(
          `This is more than the balance of ${formatPaise(status.balancePaise)}.`
        );
      }
      // Unpaid tuition months are paid first.
      const months = ahead?.ok
        ? ahead.option.months
        : monthsPaidBy(status.unpaid, input.amountPaise);
      const terms = termsPaidBy(status.terms, input.amountPaise - sumPaise(months));
      const payment = await tx.payment.create({
        data: {
          receiptNo,
          studentId: input.studentId,
          academicYear: year,
          amountPaise: input.amountPaise,
          tuitionPaise: sumPaise(months),
          tuitionMonths: months.length > 0 ? JSON.stringify(months) : null,
          terms: terms.length > 0 ? JSON.stringify(terms) : null,
          method: input.method,
          // Today's payments keep the time. Older ones only have a date.
          paidOn: input.day === dayKey(now) ? now : day,
          note: input.note,
          recordedById: input.recordedById,
          requestId: input.requestId,
        },
      });
      await input.alongside?.(tx, payment.id);
      return { ok: true, id: payment.id };
    });
  } catch (err) {
    const repeated =
      err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002";
    if (repeated || err instanceof RejectedPayment) {
      const winner = await findExisting();
      if (winner) return { ok: true, id: winner.id };
    }
    if (err instanceof RejectedPayment) return { ok: false, error: err.message };
    throw err;
  }
}

/** Thrown inside a transaction to undo a change that cannot be made. The words are shown. */
export class FeeChangeError extends Error {}

/** Thrown inside the transaction so the receipt number is given back. */
export class RejectedPayment extends Error {}

export async function reversePayment(input: {
  paymentId: string;
  reason: string;
  recordedById: string;
}): Promise<Result> {
  if (!input.reason) return { ok: false, error: "Say why this payment is being reversed." };
  const original = await prisma.payment.findUnique({
    where: { id: input.paymentId },
    include: { reversedBy: true },
  });
  if (!original) return { ok: false, error: "Payment not found.", status: 404 };
  if (original.reversesId) return { ok: false, error: "This entry is already a reversal." };
  if (original.reversedBy) {
    return { ok: false, error: "This payment was already reversed.", status: 409 };
  }
  try {
    const entry = await prisma.$transaction(async (tx) => {
      const reversal = await tx.payment.create({
        data: {
          receiptNo: await nextReceiptNumber(tx, original.academicYear),
          studentId: original.studentId,
          academicYear: original.academicYear,
          amountPaise: -original.amountPaise,
          tuitionPaise: -original.tuitionPaise,
          tuitionMonths: original.tuitionMonths,
          terms: original.terms,
          method: original.method,
          paidOn: new Date(),
          note: input.reason,
          recordedById: input.recordedById,
          reversesId: original.id,
        },
      });
      await dropUnpaidMonthsAhead(tx, original.studentId);
      return reversal;
    });
    return { ok: true, id: entry.id };
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return { ok: false, error: "This payment was already reversed.", status: 409 };
    }
    throw err;
  }
}
