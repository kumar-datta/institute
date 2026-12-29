import { PaymentMethod, Prisma } from "@prisma/client";
import { prisma } from "./db";
import { formatPaise } from "./money";
import { academicYear, dayKey, parseDay } from "./time";

export const METHOD_LABEL: Record<PaymentMethod, string> = {
  CASH: "Cash",
  UPI: "UPI",
  BANK: "Bank transfer",
  CHEQUE: "Cheque",
};

export function parseMethod(raw: unknown): PaymentMethod | null {
  return typeof raw === "string" && Object.hasOwn(METHOD_LABEL, raw)
    ? (raw as PaymentMethod)
    : null;
}

export interface FeeStatus {
  /** Null when the class has no fee plan for the year. */
  planPaise: number | null;
  discountPaise: number;
  /** What the student has to pay: the plan less the discount. */
  payablePaise: number;
  paidPaise: number;
  duePaise: number;
}

export function feeStatus(
  planPaise: number | null,
  discountPaise: number,
  paidPaise: number
): FeeStatus {
  const payablePaise = Math.max((planPaise ?? 0) - discountPaise, 0);
  return {
    planPaise,
    discountPaise,
    payablePaise,
    paidPaise,
    duePaise: Math.max(payablePaise - paidPaise, 0),
  };
}

type Db = Prisma.TransactionClient | typeof prisma;

export async function studentFeeStatus(
  studentId: string,
  year = academicYear(),
  db: Db = prisma
): Promise<FeeStatus> {
  const profile = await db.studentProfile.findUnique({
    where: { userId: studentId },
    select: { gradeId: true },
  });
  const [plan, discount, paid] = await Promise.all([
    db.feePlan.findUnique({
      where: { gradeId_academicYear: { gradeId: profile?.gradeId ?? "", academicYear: year } },
    }),
    db.feeDiscount.findUnique({
      where: { studentId_academicYear: { studentId, academicYear: year } },
    }),
    db.payment.aggregate({
      where: { studentId, academicYear: year },
      _sum: { amountPaise: true },
    }),
  ]);
  return feeStatus(
    plan?.amountPaise ?? null,
    discount?.amountPaise ?? 0,
    paid._sum.amountPaise ?? 0
  );
}

export interface StudentFees extends FeeStatus {
  id: string;
  name: string;
  loginId: string;
  gradeId: string;
  gradeName: string;
  gradeLevel: number;
  sectionName: string;
}

/** Fee status of every active student, in a fixed number of queries. */
export async function allStudentFees(year = academicYear()): Promise<StudentFees[]> {
  const [students, plans, discounts, paid] = await Promise.all([
    prisma.user.findMany({
      where: { role: "STUDENT", status: "ACTIVE", studentProfile: { isNot: null } },
      select: {
        id: true,
        name: true,
        loginId: true,
        studentProfile: { select: { grade: true, section: true } },
      },
      orderBy: { name: "asc" },
    }),
    prisma.feePlan.findMany({ where: { academicYear: year } }),
    prisma.feeDiscount.findMany({ where: { academicYear: year } }),
    prisma.payment.groupBy({
      by: ["studentId"],
      where: { academicYear: year },
      _sum: { amountPaise: true },
    }),
  ]);
  const planOf = new Map(plans.map((p) => [p.gradeId, p.amountPaise]));
  const discountOf = new Map(discounts.map((d) => [d.studentId, d.amountPaise]));
  const paidOf = new Map(paid.map((p) => [p.studentId, p._sum.amountPaise ?? 0]));

  return students
    .map((s) => {
      const { grade, section } = s.studentProfile!;
      return {
        id: s.id,
        name: s.name,
        loginId: s.loginId,
        gradeId: grade.id,
        gradeName: grade.name,
        gradeLevel: grade.level,
        sectionName: section.name,
        ...feeStatus(planOf.get(grade.id) ?? null, discountOf.get(s.id) ?? 0, paidOf.get(s.id) ?? 0),
      };
    })
    .sort((a, b) => a.gradeLevel - b.gradeLevel || a.name.localeCompare(b.name));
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

  try {
    return await prisma.$transaction(async (tx): Promise<Result> => {
      // Taking the number first makes payments wait their turn, so two people
      // cannot both collect the same remaining balance.
      const receiptNo = await nextReceiptNumber(tx, year);
      const student = await tx.user.findFirst({
        where: { id: input.studentId, role: "STUDENT" },
        select: { id: true },
      });
      if (!student) throw new RejectedPayment("Student not found.");
      const status = await studentFeeStatus(input.studentId, year, tx);
      if (status.planPaise === null) {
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
          method: input.method,
          // Today's payments keep the time. Older ones only have a date.
          paidOn: input.day === dayKey(now) ? now : day,
          note: input.note,
          recordedById: input.recordedById,
          requestId: input.requestId,
        },
      });
      return { ok: true, id: payment.id };
    });
  } catch (err) {
    if (err instanceof RejectedPayment) return { ok: false, error: err.message };
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      const winner = await findExisting();
      if (winner) return { ok: true, id: winner.id };
    }
    throw err;
  }
}

/** Thrown inside the transaction so the receipt number is given back. */
class RejectedPayment extends Error {}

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
