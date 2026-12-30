import { prisma } from "./db";
import { findAdvance, recordPayment, RejectedPayment, studentFees } from "./fees";
import { formatPaise } from "./money";
import { paymentGateway } from "./payment-gateway";
import { dayKey, startOfDay } from "./time";

const MAX_TRIES_PER_DAY = 20;
const OFF = { ok: false as const, error: "Online payment is not available. Please pay at the office.", status: 503 };

/** Starts one online payment for the student's own balance, part of it, or months ahead. */
export async function startOnlinePayment(input: {
  studentId: string;
  amountPaise: number;
  /** The last month to pay when paying tuition ahead. */
  paidThrough: string | null;
  requestId: string;
}): Promise<{ ok: true; url: string } | { ok: false; error: string; status?: number }> {
  const gateway = paymentGateway();
  if (!gateway) return OFF;
  const fees = await studentFees(input.studentId);
  if (!fees) return { ok: false, error: "You have nothing to pay." };
  if (input.paidThrough) {
    const ahead = findAdvance(fees, input.paidThrough, input.amountPaise);
    if (!ahead.ok) return ahead;
  } else if (fees.balancePaise === 0) {
    return { ok: false, error: "You have nothing to pay." };
  } else if (input.amountPaise > fees.balancePaise) {
    return { ok: false, error: `This is more than your balance of ${formatPaise(fees.balancePaise)}.` };
  }
  const tries = await prisma.onlinePayment.count({
    where: { studentId: input.studentId, createdAt: { gte: startOfDay() } },
  });
  if (tries >= MAX_TRIES_PER_DAY) {
    return { ok: false, error: "Too many tries today. Please pay at the office.", status: 429 };
  }
  // The same request ID gives the same order, so a repeat press starts nothing new.
  const order = await prisma.onlinePayment.upsert({
    where: { requestId: input.requestId },
    update: {},
    create: { ...input, gateway: gateway.name },
  });
  if (order.studentId !== input.studentId) return { ok: false, error: "Invalid request." };
  return { ok: true, url: (await gateway.start(order)).url };
}

type Finished =
  | { ok: true; paid: true; paymentId: string }
  | { ok: true; paid: false }
  | { ok: false; error: string; status?: number };

/** Takes the gateway's answer. Pressing again gives the first result again. */
export async function finishOnlinePayment(
  orderId: string,
  studentId: string,
  answer: Record<string, unknown>
): Promise<Finished> {
  const gateway = paymentGateway();
  if (!gateway) return OFF;
  const find = () => prisma.onlinePayment.findFirst({ where: { id: orderId, studentId } });
  const order = await find();
  if (!order || order.gateway !== gateway.name) {
    return { ok: false, error: "Payment not found.", status: 404 };
  }
  const outcome = await gateway.outcome(answer);
  if (!outcome) return { ok: false, error: "Invalid request." };
  const fail = () =>
    prisma.onlinePayment.updateMany({
      where: { id: orderId, status: "PENDING" },
      data: { status: "FAILED", finishedAt: new Date() },
    });

  let problem: string | null = null;
  if (order.status === "PENDING") {
    if (outcome === "FAILED") {
      await fail();
    } else {
      const result = await recordPayment({
        studentId,
        amountPaise: order.amountPaise,
        through: order.paidThrough,
        day: dayKey(new Date()),
        method: gateway.method,
        note: null,
        requestId: `online-${order.id}`,
        recordedById: studentId,
        alongside: async (tx, paymentId) => {
          const claimed = await tx.onlinePayment.updateMany({
            where: { id: orderId, status: "PENDING" },
            data: { status: "SUCCEEDED", paymentId, finishedAt: new Date() },
          });
          if (claimed.count === 0) throw new RejectedPayment("This payment has already ended.");
        },
      });
      if (!result.ok) {
        problem = result.error;
        await fail();
      }
    }
  }
  const final = await find();
  if (final?.status === "SUCCEEDED" && final.paymentId) {
    return { ok: true, paid: true, paymentId: final.paymentId };
  }
  return problem ? { ok: false, error: problem, status: 409 } : { ok: true, paid: false };
}
