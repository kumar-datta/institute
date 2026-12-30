import { prisma } from "@/lib/db";
import { METHOD_LABEL, monthsOf, ONLINE_METHODS, studentFees } from "@/lib/fees";
import { formatPaise } from "@/lib/money";
import { formatDate } from "@/lib/time";
import { monthName } from "@/lib/tuition-math";

/** Pass studentId to show the receipt only if it belongs to that student. */
export function findReceipt(id: string, studentId?: string) {
  return prisma.payment.findFirst({
    where: { id, studentId },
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
}

export async function Receipt({
  payment,
}: {
  payment: NonNullable<Awaited<ReturnType<typeof findReceipt>>>;
}) {
  const fees = await studentFees(payment.studentId, payment.academicYear);
  const sp = payment.student.studentProfile;
  const online = ONLINE_METHODS.includes(payment.method);
  const yearlyPart = payment.amountPaise - payment.tuitionPaise;
  const paidFor = [
    ...(payment.tuitionPaise ? [["Tuition", payment.tuitionPaise] as const] : []),
    ...(yearlyPart ? [["Yearly fee", yearlyPart] as const] : []),
  ];

  const rows: [string, string][] = [
    ["Receipt number", payment.receiptNo],
    ["Date", formatDate(payment.paidOn)],
    ["Student", `${payment.student.name} (${payment.student.loginId})`],
    ["Class", sp ? `${sp.grade.name}, Section ${sp.section.name}` : "—"],
    ["School year", payment.academicYear],
    [
      "Paid for",
      paidFor.length === 1
        ? paidFor[0][0]
        : paidFor.map(([what, paise]) => `${what} ${formatPaise(paise)}`).join(", "),
    ],
    ...monthsOf(payment).map((m): [string, string] => [
      `Tuition for ${monthName(m.month)}`,
      formatPaise(m.paise),
    ]),
    ["Paid by", METHOD_LABEL[payment.method]],
    ...(online && !payment.reverses
      ? []
      : ([["Recorded by", payment.recordedBy.name]] as [string, string][])),
    ...(payment.note ? ([["Note", payment.note]] as [string, string][]) : []),
  ];

  return (
    <article className="rounded-2xl border border-slate-300 bg-white p-8 text-slate-900">
      <header className="border-b border-slate-200 pb-4 text-center">
        <h2 className="text-xl font-bold">Bala Edu Center</h2>
        <p className="text-sm text-slate-600">
          {payment.reverses ? "Fee reversal" : "Fee receipt"}
        </p>
      </header>
      {payment.method === "ONLINE_DEMO" && (
        <p className="mt-4 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-center text-sm font-semibold text-amber-900">
          Demo payment. No real money was paid.
        </p>
      )}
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
        Balance today: {formatPaise(fees?.duePaise ?? 0)}
        {fees && fees.creditPaise > 0 && `. Paid in advance: ${formatPaise(fees.creditPaise)}`}
      </p>
      {!online && <p className="mt-12 text-right text-sm text-slate-600">Signature</p>}
    </article>
  );
}
