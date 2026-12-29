import { Role } from "@prisma/client";
import { PageHeader } from "@/components/ui/PageHeader";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { METHOD_LABEL, studentFeeStatus } from "@/lib/fees";
import { formatPaise } from "@/lib/money";
import { academicYear, formatDate } from "@/lib/time";

export default async function StudentFeesPage() {
  const user = await requireRole([Role.STUDENT]);
  const year = academicYear();
  const [status, payments] = await Promise.all([
    studentFeeStatus(user.id, year),
    prisma.payment.findMany({
      where: { studentId: user.id, academicYear: year },
      include: {
        reverses: { select: { receiptNo: true } },
        reversedBy: { select: { receiptNo: true } },
      },
      orderBy: { paidOn: "desc" },
    }),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="My fees"
        description={`School year ${year}`}
        back={{ href: "/student", label: "Back to Dashboard" }}
      />
      {status.planPaise === null ? (
        <p className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
          The fee for your class has not been set yet.
        </p>
      ) : (
        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <dl className="grid gap-4 text-sm sm:grid-cols-4">
            {(
              [
                ["Yearly fee", status.planPaise],
                ["Discount", status.discountPaise],
                ["Paid", status.paidPaise],
                ["Left to pay", status.duePaise],
              ] as const
            ).map(([label, value]) => (
              <div key={label}>
                <dt className="text-slate-500">{label}</dt>
                <dd className="mt-1 text-xl font-bold text-slate-900">{formatPaise(value)}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-5 text-sm text-slate-600">
            <button
              type="button"
              disabled
              className="cursor-not-allowed rounded-xl border border-slate-200 bg-slate-100 px-4 py-2 font-semibold text-slate-500"
            >
              Online payment: coming later
            </button>
            Please pay at the school office.
          </div>
        </section>
      )}

      <section className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
        <table className="min-w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs text-slate-500">
            <tr>
              <th className="px-4 py-3 font-semibold">Date</th>
              <th className="px-4 py-3 font-semibold">Receipt</th>
              <th className="px-4 py-3 font-semibold">Paid by</th>
              <th className="px-4 py-3 text-right font-semibold">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 tabular-nums">
            {payments.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-8 text-center text-slate-500">
                  No payments yet.
                </td>
              </tr>
            )}
            {payments.map((p) => (
              <tr key={p.id}>
                <td className="px-4 py-3">{formatDate(p.paidOn)}</td>
                <td className="px-4 py-3">
                  {p.receiptNo}
                  {p.reverses && (
                    <div className="text-xs text-slate-500">Reverses {p.reverses.receiptNo}</div>
                  )}
                  {p.reversedBy && <div className="text-xs text-slate-500">Reversed</div>}
                </td>
                <td className="px-4 py-3">{METHOD_LABEL[p.method]}</td>
                <td className="px-4 py-3 text-right font-semibold">{formatPaise(p.amountPaise)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
