import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Role } from "@prisma/client";
import { MonthList } from "@/components/AdvanceChoice";
import { DemoPayment } from "@/components/DemoPayment";
import { secondaryButton } from "@/components/ui/styles";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { studentFees } from "@/lib/fees";
import { formatPaise } from "@/lib/money";
import { paymentGateway } from "@/lib/payment-gateway";

export default async function DemoPaymentPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireRole([Role.STUDENT]);
  const { id } = await params;
  const order = await prisma.onlinePayment.findFirst({
    where: { id, studentId: user.id, gateway: "DEMO" },
  });
  if (!order || paymentGateway()?.name !== "DEMO") notFound();
  if (order.paymentId) redirect(`/student/fees/receipt/${order.paymentId}`);

  const ahead = order.paidThrough
    ? (await studentFees(user.id))?.advance.find((o) => o.through === order.paidThrough)
    : undefined;

  return (
    <div className="mx-auto max-w-md space-y-5 rounded-panel border border-slate-300 bg-white p-6">
      <h1 className="rounded-control border border-amber-300 bg-amber-50 px-4 py-3 text-center text-lg font-bold text-amber-900">
        Demo payment, no real money
      </h1>
      <dl className="space-y-2 text-sm">
        <div className="flex justify-between">
          <dt className="text-slate-600">Student</dt>
          <dd className="font-medium">
            {user.name} ({user.loginId})
          </dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-slate-600">Amount</dt>
          <dd className="text-xl font-bold">{formatPaise(order.amountPaise)}</dd>
        </div>
      </dl>
      {order.status === "PENDING" && ahead?.totalPaise === order.amountPaise && (
        <MonthList months={ahead.months} totalPaise={ahead.totalPaise} />
      )}
      {order.status === "PENDING" ? (
        <DemoPayment orderId={order.id} />
      ) : (
        <div className="space-y-4">
          <p role="status" className="rounded-control bg-red-50 px-4 py-3 text-sm text-red-700">
            This payment failed. Nothing was paid and your balance has not changed.
          </p>
          <Link href="/student/fees" className={secondaryButton}>
            Back to my fees
          </Link>
        </div>
      )}
    </div>
  );
}
