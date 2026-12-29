import { PaymentMethod, Prisma } from "@prisma/client";
import { prisma } from "./db";
import { formatPaise } from "./money";
import { academicYear, dayKey, parseDay } from "./time";
import { ensureCharges } from "./tuition";
import { Course, monthName } from "./tuition-math";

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
  yearlyDuePaise: number;
  /** Tuition: this student's monthly fee, or null when it is not set. */
  monthlyPaise: number | null;
  hasOwnMonthlyFee: boolean;
  /** Tuition charges and payments of all years, so unpaid months carry over. */
  chargedPaise: number;
  tuitionPaidPaise: number;
  tuitionDuePaise: number;
  /** Tuition months that are not fully paid, oldest first. */
  unpaidMonths: string[];
  paidPaise: number;
  duePaise: number;
}

type Db = Prisma.TransactionClient | typeof prisma;

/** Fee details of the matching students, in a fixed number of queries. */
async function loadFees(where: Prisma.UserWhereInput, year: string, db: Db): Promise<StudentFees[]> {
  const students = { role: "STUDENT" as const, studentProfile: { isNot: null }, ...where };
  const [users, plans, tuitionPlans, discounts, yearly, tuition, charges] = await Promise.all([
    db.user.findMany({
      where: students,
      select: {
        id: true,
        name: true,
        loginId: true,
        studentProfile: {
          select: { courseType: true, monthlyFeePaise: true, grade: true, section: true },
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
  ]);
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
      const { grade, section, courseType, monthlyFeePaise } = u.studentProfile!;
      const fullTime = courseType === "FULL_TIME";
      const planPaise = fullTime ? planOf.get(grade.id) ?? null : null;
      const discountPaise = fullTime ? discountOf.get(u.id) ?? 0 : 0;
      const yearlyPaidPaise = yearlyPaidOf.get(u.id) ?? 0;
      const yearlyDuePaise = Math.max((planPaise ?? 0) - discountPaise - yearlyPaidPaise, 0);

      const tuitionPaidPaise = tuitionPaidOf.get(u.id) ?? 0;
      let chargedPaise = 0;
      const unpaidMonths: string[] = [];
      for (const c of chargesOf.get(u.id) ?? []) {
        chargedPaise += c.amountPaise;
        if (c.amountPaise > 0 && chargedPaise > tuitionPaidPaise) unpaidMonths.push(c.month);
      }
      const tuitionDuePaise = Math.max(chargedPaise - tuitionPaidPaise, 0);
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
        monthlyPaise: fullTime ? null : monthlyFeePaise ?? tuitionPlanOf.get(grade.id) ?? null,
        hasOwnMonthlyFee: !fullTime && monthlyFeePaise !== null,
        chargedPaise,
        tuitionPaidPaise,
        tuitionDuePaise,
        unpaidMonths,
        paidPaise: (fullTime ? yearlyPaidPaise : 0) + tuitionPaidPaise,
        duePaise: yearlyDuePaise + tuitionDuePaise,
      };
    })
    .sort((a, b) => a.gradeLevel - b.gradeLevel || a.name.localeCompare(b.name));
}

/** Fees of every active student for the current school year. */
export async function allStudentFees(): Promise<StudentFees[]> {
  await ensureCharges();
  return loadFees({ status: "ACTIVE" }, academicYear(), prisma);
}

/** Fees of one student, or null when there is no such student. */
export async function studentFees(
  studentId: string,
  year = academicYear()
): Promise<StudentFees | null> {
  await ensureCharges({ studentId });
  return (await loadFees({ id: studentId }, year, prisma))[0] ?? null;
}

/** "Yearly fee 2026-27" or "Tuition for November and December 2026" */
export function whatIsDue(fees: StudentFees, year = academicYear()): string {
  const parts: string[] = [];
  if (fees.yearlyDuePaise > 0) parts.push(`Yearly fee ${year}`);
  if (fees.unpaidMonths.length > 0) {
    const names = fees.unpaidMonths.map(monthName);
    parts.push(
      names.length > 3
        ? `Tuition for ${names.length} months, ${names[0]} to ${names[names.length - 1]}`
        : `Tuition for ${names.join(", ")}`
    );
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

type Result = { ok: true; id: string } | { ok: false; error: string; status?: number };

export async function recordPayment(input: {
  studentId: string;
  amountPaise: number;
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
      const [status] = await loadFees({ id: input.studentId }, year, tx);
      if (!status) throw new RejectedPayment("Student not found.");
      if (status.duePaise === 0 && status.planPaise === null && status.monthlyPaise === null) {
        throw new RejectedPayment("Set the fee for this class before recording a payment.");
      }
      if (input.amountPaise > status.duePaise) {
        throw new RejectedPayment(
          `This is more than the balance of ${formatPaise(status.duePaise)}.`
        );
      }
      const payment = await tx.payment.create({
        data: {
          receiptNo,
          studentId: input.studentId,
          academicYear: year,
          amountPaise: input.amountPaise,
          // Unpaid tuition months are paid first.
          tuitionPaise: Math.min(input.amountPaise, status.tuitionDuePaise),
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
    const entry = await prisma.$transaction(async (tx) =>
      tx.payment.create({
        data: {
          receiptNo: await nextReceiptNumber(tx, original.academicYear),
          studentId: original.studentId,
          academicYear: original.academicYear,
          amountPaise: -original.amountPaise,
          tuitionPaise: -original.tuitionPaise,
          method: original.method,
          paidOn: new Date(),
          note: input.reason,
          recordedById: input.recordedById,
          reversesId: original.id,
        },
      })
    );
    return { ok: true, id: entry.id };
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return { ok: false, error: "This payment was already reversed.", status: 409 };
    }
    throw err;
  }
}
