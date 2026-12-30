import Link from "next/link";
import { Role } from "@prisma/client";
import { MarkRemindersRead, PayOnline } from "@/components/PayOnline";
import { TermTable } from "@/components/TermTable";
import { PageHeader } from "@/components/ui/PageHeader";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { METHOD_LABEL, studentFees } from "@/lib/fees";
import { formatPaise } from "@/lib/money";
import { paymentGateway } from "@/lib/payment-gateway";
import { academicYear, formatDate, monthKey } from "@/lib/time";
import { COURSE_LABEL, describeDiscount, discountIn, explainAmount, monthName } from "@/lib/tuition-math";
import { Badge } from "@/components/ui/Badge";

const MONTHS_SHOWN = 24;
const th = "px-4 py-3 font-semibold";

export default async function StudentFeesPage() {
  const user = await requireRole([Role.STUDENT]);
  const year = academicYear();
  const fees = await studentFees(user.id);
  const [payments, charges] = await Promise.all([
    prisma.payment.findMany({
      where: {
        studentId: user.id,
        OR: [{ academicYear: year }, { tuitionPaise: { not: 0 } }],
      },
      include: {
        reverses: { select: { receiptNo: true } },
        reversedBy: { select: { receiptNo: true } },
      },
      orderBy: { paidOn: "desc" },
    }),
    prisma.tuitionCharge.findMany({
      where: { studentId: user.id },
      orderBy: { month: "desc" },
      take: MONTHS_SHOWN,
    }),
  ]);

  const tuition = fees?.courseType === "TUITION";
  const joinedOn = user.studentProfile?.joinedOn;
  const notSet = !fees || (fees.planPaise === null && fees.monthlyPaise === null);
  const thisMonth = monthKey(new Date());
  const canPay = fees !== null && (fees.balancePaise > 0 || fees.advance.length > 0);
  const monthlyOff = fees?.monthlyPaise ? discountIn(thisMonth, fees.monthlyPaise, fees.tuitionDiscount) : 0;
  const figures: [string, string][] = !fees
    ? []
    : tuition
    ? [
        ["Monthly fee", fees.monthlyPaise === null ? "Fee not set" : formatPaise(fees.monthlyPaise)],
        ...(monthlyOff > 0
          ? ([
              ["Discount", formatPaise(monthlyOff)],
              ["Fee after discount", formatPaise(fees.monthlyPaise! - monthlyOff)],
            ] as [string, string][])
          : []),
        ["Charged so far", formatPaise(fees.chargedPaise)],
        ["Paid", formatPaise(fees.tuitionPaidPaise)],
        ["Left to pay", formatPaise(fees.duePaise)],
      ]
    : [
        ["Yearly fee", fees.planPaise === null ? "Fee not set" : formatPaise(fees.planPaise)],
        ["Discount", formatPaise(fees.discountPaise)],
        ...(fees.planPaise !== null && fees.discountPaise > 0
          ? ([["Fee after discount", formatPaise(fees.planPaise - fees.discountPaise)]] as [
              string,
              string,
            ][])
          : []),
        ["Paid", formatPaise(fees.yearlyPaidPaise)],
        ...(fees.tuitionDuePaise > 0
          ? ([["Unpaid tuition", formatPaise(fees.tuitionDuePaise)]] as [string, string][])
          : []),
        ...(fees.terms.length > 0
          ? ([
              ["Due now", formatPaise(fees.duePaise)],
              ["Left for the year", formatPaise(fees.balancePaise)],
            ] as [string, string][])
          : ([["Left to pay", formatPaise(fees.duePaise)]] as [string, string][])),
      ];

  return (
    <div className="space-y-6">
      <MarkRemindersRead />
      <PageHeader
        title="My fees"
        description={`${fees ? `${COURSE_LABEL[fees.courseType]}, school` : "School"} year ${year}${
          joinedOn ? `, joined ${formatDate(joinedOn)}` : ""
        }`}
        back={{ href: "/student", label: "Back to Dashboard" }}
      />
      {notSet && (
        <p className="rounded-panel border border-slate-300 bg-white p-6 text-sm text-slate-600">
          The fee for your class has not been set yet.
        </p>
      )}
      {fees && (!notSet || fees.duePaise > 0) && (
        <section className="rounded-panel border border-slate-300 bg-white p-6">
          <dl className="grid grid-cols-2 gap-4 text-sm sm:flex sm:flex-wrap sm:justify-between">
            {figures.map(([label, value]) => (
              <div key={label}>
                <dt className="text-slate-600">{label}</dt>
                <dd className="mt-1 text-xl font-bold text-slate-900">{value}</dd>
              </div>
            ))}
          </dl>
          {fees.tuitionDiscount && (
            <p className="mt-4 text-sm text-slate-600">
              Discount: {describeDiscount(fees.tuitionDiscount)}.
            </p>
          )}
          {fees.yearlyCreditPaise > 0 && (
            <p className="mt-4 text-sm text-slate-600">
              <strong className="text-slate-900">{formatPaise(fees.yearlyCreditPaise)}</strong> more
              than the yearly fee was paid. Please ask the school office about it.
            </p>
          )}
          {fees.terms.length > 0 && (
            <div className="mt-5 border-t border-slate-200 pt-4">
              <h2 className="text-lg font-semibold text-navy-800">Terms</h2>
              <TermTable terms={fees.terms} />
            </div>
          )}
          {fees.creditPaise > 0 && (
            <p className="mt-4 text-sm text-slate-600">
              <strong className="text-slate-900">{formatPaise(fees.creditPaise)}</strong> is paid in
              advance for tuition
              {fees.paidThrough ? `, which covers every month up to ${monthName(fees.paidThrough)}` : ""}.
            </p>
          )}
          {canPay && (
            <div className="mt-5 space-y-3 border-t border-slate-200 pt-5 text-sm text-slate-600">
              {paymentGateway() && (
                <PayOnline
                  key={`${fees.balancePaise}-${fees.creditPaise}`}
                  duePaise={fees.duePaise}
                  tuitionDuePaise={fees.tuitionDuePaise}
                  balancePaise={fees.balancePaise}
                  terms={fees.terms}
                  advance={fees.advance}
                />
              )}
              <p>You can {paymentGateway() ? "also " : ""}pay at the school office.</p>
            </div>
          )}
        </section>
      )}

      {charges.length > 0 && (
        <section className="overflow-x-auto rounded-panel border border-slate-300 bg-white">
          <h2 className="px-4 pt-4 text-lg font-semibold text-navy-800">Monthly tuition</h2>
          <p className="px-4 pb-3 text-xs text-slate-600">
            The joining month is charged for the days left, counting 30 days in a month.
          </p>
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-slate-300 bg-navy-50 text-xs text-navy-800">
              <tr>
                <th className={th}>Month</th>
                <th className={th}>How it is worked out</th>
                <th className={`${th} text-right`}>Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 tabular-nums">
              {charges.map((c) => (
                <tr key={c.id}>
                  <td className="whitespace-nowrap px-4 py-3">{monthName(c.month)}
                    {c.month > thisMonth && (
                      <span className="mt-1 block">
                        <Badge tone="good">Paid ahead</Badge>
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3">{explainAmount(c.feePaise, c.days, c.discountPaise)}</td>
                  <td className="px-4 py-3 text-right font-semibold">
                    {formatPaise(c.amountPaise)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      <section className="overflow-x-auto rounded-panel border border-slate-300 bg-white">
        <h2 className="px-4 py-4 text-lg font-semibold text-navy-800">Payments</h2>
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-slate-300 bg-navy-50 text-xs text-navy-800">
            <tr>
              <th className={th}>Date</th>
              <th className={th}>Receipt</th>
              <th className={th}>Paid by</th>
              <th className={`${th} text-right`}>Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 tabular-nums">
            {payments.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-8 text-center text-slate-600">
                  No payments yet.
                </td>
              </tr>
            )}
            {payments.map((p) => (
              <tr key={p.id}>
                <td className="px-4 py-3">{formatDate(p.paidOn)}</td>
                <td className="px-4 py-3">
                  <Link
                    href={`/student/fees/receipt/${p.id}`}
                    className="font-semibold text-navy-600 hover:text-navy-700"
                  >
                    {p.receiptNo}
                  </Link>
                  {p.reverses && (
                    <div className="text-xs text-slate-600">Reverses {p.reverses.receiptNo}</div>
                  )}
                  {p.reversedBy && <div className="text-xs text-slate-600">Reversed</div>}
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
