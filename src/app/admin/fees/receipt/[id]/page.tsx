import { notFound } from "next/navigation";
import { Role } from "@prisma/client";
import { PageHeader } from "@/components/ui/PageHeader";
import { PrintButton } from "@/components/ui/PrintButton";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { METHOD_LABEL, studentFeeStatus } from "@/lib/fees";
import { formatPaise } from "@/lib/money";
import { formatDate } from "@/lib/time";

export default async function ReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  await requireRole([Role.ADMIN]);
  const { id } = await params;
  const payment = await prisma.payment.findUnique({
    where: { id },
    include: {
      student: {
        select: {
          name: true,
          loginId: true,
          studentProfile: { include: { grade: true, section: true } },
        },
      },
      recordedBy: { select: { name: true } },
      reversedBy: { select: { receiptNo: true } },
      reverses: { select: { receiptNo: true } },
    },
  });
  if (!payment) notFound();
  const status = await studentFeeStatus(payment.studentId, payment.academicYear);
  const sp = payment.student.studentProfile;

  const rows: [string, string][] = [
    ["Receipt number", payment.receiptNo],
    ["Date", formatDate(payment.paidOn)],
    ["Student", `${payment.student.name} (${payment.student.loginId})`],
    ["Class", sp ? `${sp.grade.name}, Section ${sp.section.name}` : "—"],
    ["School year", payment.academicYear],
    ["Paid by", METHOD_LABEL[payment.method]],
    ["Recorded by", payment.recordedBy.name],
    ...(payment.note ? ([["Note", payment.note]] as [string, string][]) : []),
  ];

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <div className="print:hidden">
        <PageHeader title="Receipt" back={{ href: "/admin/fees", label: "Back to fees" }}>
          <PrintButton />
        </PageHeader>
      </div>
      <article className="rounded-2xl border border-slate-300 bg-white p-8 text-slate-900">
        <header className="border-b border-slate-200 pb-4 text-center">
          <h2 className="text-xl font-bold">Bala Edu Center</h2>
          <p className="text-sm text-slate-600">
            {payment.reverses ? "Fee reversal" : "Fee receipt"}
          </p>
        </header>
        {(payment.reverses || payment.reversedBy) && (
          <p className="mt-4 rounded-lg border border-red-300 px-3 py-2 text-center text-sm font-semibold text-red-700">
            {payment.reverses
              ? `Reverses receipt ${payment.reverses.receiptNo}`
              : `Not valid. Reversed by ${payment.reversedBy!.receiptNo}`}
          </p>
        )}
        <dl className="mt-4 space-y-2 text-sm">
          {rows.map(([label, value]) => (
            <div key={label} className="flex justify-between gap-6">
              <dt className="text-slate-500">{label}</dt>
              <dd className="text-right font-medium">{value}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-6 flex items-center justify-between border-y border-slate-200 py-4">
          <span className="font-semibold">Amount</span>
          <span className="text-2xl font-bold">{formatPaise(payment.amountPaise)}</span>
        </div>
        <p className="mt-3 text-right text-sm text-slate-600">
          Balance today: {formatPaise(status.duePaise)}
        </p>
        <p className="mt-12 text-right text-sm text-slate-600">Signature</p>
      </article>
    </div>
  );
}
