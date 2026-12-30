import { prisma } from "@/lib/db";
import { METHOD_LABEL, monthsOf, ONLINE_METHODS, studentFees, termsOf } from "@/lib/fees";
import { formatPaise } from "@/lib/money";
import { formatDate } from "@/lib/time";
import { explainAmount, monthName } from "@/lib/tuition-math";
import { SchoolMark } from "./site/SchoolMark";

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
  const months = monthsOf(payment);
  const discounted = months.length
    ? await prisma.tuitionCharge.findMany({
        where: {
          studentId: payment.studentId,
          month: { in: months.map((m) => m.month) },
          discountPaise: { gt: 0 },
        },
        orderBy: { month: "asc" },
      })
    : [];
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
    ...months.map((m): [string, string] => [
      `Tuition for ${monthName(m.month)}`,
      formatPaise(m.paise),
    ]),
    ...discounted.map((c): [string, string] => [
      `Fee for ${monthName(c.month)}`,
      explainAmount(c.feePaise, c.days, c.discountPaise),
    ]),
    ...termsOf(payment).map((t): [string, string] => [
      `Term ${t.term} of ${t.of}`,
      formatPaise(t.paise),
    ]),
    ...(yearlyPart && fees?.planPaise && fees.discountPaise
      ? ([
          [
            "Yearly fee",
            `${formatPaise(fees.planPaise)} - ${formatPaise(
              fees.discountPaise
            )} discount = ${formatPaise(fees.planPaise - fees.discountPaise)}`,
          ],
        ] as [string, string][])
      : []),
    ["Paid by", METHOD_LABEL[payment.method]],
    ...(online && !payment.reverses
      ? []
      : ([["Recorded by", payment.recordedBy.name]] as [string, string][])),
    ...(payment.note ? ([["Note", payment.note]] as [string, string][]) : []),
  ];

  return (
    <article className="border border-slate-400 bg-white p-6 text-slate-900 outline outline-1 outline-offset-4 outline-slate-300 sm:p-10 print:outline-none">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b-2 border-navy-700 pb-5">
        <SchoolMark name="Bala Edu Center" shortName="BEC" />
        <h2 className="text-xl font-semibold text-navy-800">
          {payment.reverses ? "Fee Reversal" : "Fee Receipt"}
        </h2>
      </header>
      {payment.method === "ONLINE_DEMO" && (
        <p className="mt-4 rounded-control border border-amber-300 bg-amber-50 px-3 py-2 text-center text-sm font-semibold text-amber-900">
          Demo payment. No real money was paid.
        </p>
      )}
      {(payment.reverses || payment.reversedBy) && (
        <p className="mt-4 rounded-control border border-red-300 px-3 py-2 text-center text-sm font-semibold text-red-700">
          {payment.reverses
            ? `Reverses receipt ${payment.reverses.receiptNo}`
            : `Not valid. Reversed by ${payment.reversedBy!.receiptNo}`}
        </p>
      )}
      <dl className="mt-5 divide-y divide-slate-200 border-b border-slate-300 text-sm">
        {rows.map(([label, value]) => (
          <div key={label} className="grid grid-cols-2 gap-6 py-2">
            <dt className="text-slate-600">{label}</dt>
            <dd className="break-words text-right font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-5 flex items-center justify-between border border-navy-700 bg-navy-50 px-4 py-3">
        <span className="font-semibold">Amount</span>
        <span className="text-2xl font-semibold tabular-nums">{formatPaise(payment.amountPaise)}</span>
      </div>
      <p className="mt-3 text-right text-sm text-slate-600">
        {fees && fees.terms.length > 0 && `Due now: ${formatPaise(fees.duePaise)}. `}
        Balance today: {formatPaise(fees?.balancePaise ?? 0)}
        {fees && fees.yearlyCreditPaise > 0 && `. Credit: ${formatPaise(fees.yearlyCreditPaise)}`}
        {fees && fees.creditPaise > 0 && `. Paid in advance: ${formatPaise(fees.creditPaise)}`}
      </p>
      {!online && (
        <p className="ml-auto mt-16 w-56 border-t border-slate-500 pt-1 text-center text-sm">
          Signature
        </p>
      )}
    </article>
  );
}
