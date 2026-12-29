/**
 * Online payment, kept behind this one file. To add Razorpay: write a gateway
 * whose start() creates an order with their server API and whose outcome()
 * checks their signature, then return it from paymentGateway() when its keys
 * are set. Nothing else has to change except the page the student is sent to.
 */
import type { PaymentMethod } from "@prisma/client";

export interface PaymentGateway {
  name: string;
  /** How a successful payment is marked on receipts and in totals. */
  method: PaymentMethod;
  /** Where the student goes to pay. */
  start(order: { id: string; amountPaise: number }): Promise<{ url: string }>;
  /** Reads the gateway's answer. Null means the answer cannot be trusted. */
  outcome(answer: Record<string, unknown>): Promise<"SUCCEEDED" | "FAILED" | null>;
}

/** Shows a page with two buttons. No money moves and no card details are asked for. */
const demoGateway: PaymentGateway = {
  name: "DEMO",
  method: "ONLINE_DEMO",
  start: async (order) => ({ url: `/student/fees/pay/${order.id}` }),
  outcome: async (answer) =>
    answer.outcome === "SUCCEEDED" || answer.outcome === "FAILED" ? answer.outcome : null,
};

/** The gateway in use, or null when online payment is off. */
export function paymentGateway(): PaymentGateway | null {
  // Anyone could "pay" with the demo gateway, so a live site must ask for it.
  const allowDemo = process.env.NODE_ENV !== "production" || process.env.DEMO_PAYMENTS === "on";
  return allowDemo ? demoGateway : null;
}
