"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { IndianRupee } from "lucide-react";
import type { ClassFee } from "@/lib/class-fees";
import type { CourseFilter, PaidFilter } from "@/lib/dashboard";
import type { StudentFees } from "@/lib/fees";
import { formatPaise } from "@/lib/money";
import { ClassFees } from "./ClassFees";
import { EmailInfo, ReminderPanel, ReminderRow } from "./ReminderPanel";
import {
  FormError,
  inputClass,
  labelClass,
  Modal,
  primaryButton,
  secondaryButton,
  sendJson,
} from "./ui/Modal";

interface PaymentRow {
  id: string;
  receiptNo: string;
  studentName: string;
  loginId: string;
  /** The part for the chosen course. */
  amountPaise: number;
  fullAmountPaise: number;
  paidFor: string;
  method: string;
  date: string;
  status: string | null;
}

type Dialog =
  | { kind: "pay"; student: StudentFees | null; requestId: string }
  | { kind: "discount"; student: StudentFees }
  | { kind: "reverse"; payment: PaymentRow };

const TABS = { dues: "Dues", payments: "Payments", reminders: "Reminders", plans: "Class fees" } as const;
const COURSE_CHOICES: [CourseFilter, string][] = [
  ["all", "All courses"],
  ["full", "Full-time"],
  ["tuition", "Tuition"],
];
const selectClass = "rounded-xl border border-slate-300 bg-white px-3 py-2";
const th = "px-4 py-3 font-semibold";
const td = "px-4 py-3";
const linkButton = "text-xs font-semibold text-indigo-600 hover:text-indigo-700";

export function FeesClient({
  today,
  year,
  students,
  classFees,
  course,
  paid,
  payments,
  paymentCount,
  paymentTotalPaise,
  month,
  reminders,
  email,
}: {
  today: string;
  year: string;
  students: StudentFees[];
  classFees: ClassFee[];
  course: CourseFilter;
  paid: PaidFilter;
  payments: PaymentRow[];
  paymentCount: number;
  paymentTotalPaise: number;
  month: string;
  reminders: ReminderRow[];
  email: EmailInfo;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<keyof typeof TABS>("dues");
  const [gradeId, setGradeId] = useState("");
  const [onlyDue, setOnlyDue] = useState(true);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function open(next: Dialog) {
    setError(null);
    setDialog(next);
  }
  const openPayment = (student: StudentFees | null) =>
    open({ kind: "pay", student, requestId: crypto.randomUUID() });

  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!dialog) return;
    const form = Object.fromEntries(new FormData(e.currentTarget));
    setSaving(true);
    setError(null);
    const result =
      dialog.kind === "pay"
        ? await sendJson<{ id: string }>("/api/admin/fees/payments", "POST", {
            ...form,
            requestId: dialog.requestId,
          })
        : dialog.kind === "discount"
        ? await sendJson<{ id?: string }>("/api/admin/fees/discounts", "PUT", {
            ...form,
            studentId: dialog.student.id,
          })
        : await sendJson<{ id?: string }>(
            `/api/admin/fees/payments/${dialog.payment.id}/reverse`,
            "POST",
            form
          );
    setSaving(false);
    if (result.error !== null) return setError(result.error);
    setDialog(null);
    if (dialog.kind === "pay") router.push(`/admin/fees/receipt/${result.data.id}`);
    else router.refresh();
  }

  const filter = (change: { course?: string; paid?: string }) =>
    router.replace(`/admin/fees?${new URLSearchParams({ course, paid, ...change })}`, {
      scroll: false,
    });

  const dueFor = (s: StudentFees) =>
    course === "tuition" ? s.tuitionDuePaise : course === "full" ? s.yearlyDuePaise : s.duePaise;
  const inCourse = (s: StudentFees) =>
    course === "all" || dueFor(s) > 0 || (s.courseType === "TUITION") === (course === "tuition");
  const shown = students.filter(
    (s) => (!gradeId || s.gradeId === gradeId) && inCourse(s) && (!onlyDue || dueFor(s) > 0)
  );
  const totalDue = shown.reduce((sum, s) => sum + dueFor(s), 0);
  const withoutPlan = [
    ...new Set(
      students
        .filter((s) => s.planPaise === null && s.monthlyPaise === null)
        .map((s) => `${s.gradeName} (${s.courseType === "TUITION" ? "tuition" : "full-time"})`)
    ),
  ];
  const reminded = new Set(reminders.map((r) => r.studentId));
  const notReminded = students.filter((s) => s.duePaise > 0 && !reminded.has(s.id)).length;

  const courseSelect = (
    <select
      aria-label="Course"
      value={course}
      onChange={(e) => filter({ course: e.target.value })}
      className={selectClass}
    >
      {COURSE_CHOICES.map(([key, label]) => (
        <option key={key} value={key}>
          {label}
        </option>
      ))}
    </select>
  );

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" className="flex gap-1 rounded-xl bg-slate-100 p-1">
          {(Object.keys(TABS) as (keyof typeof TABS)[]).map((key) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              onClick={() => setTab(key)}
              className={`rounded-lg px-4 py-1.5 text-sm font-semibold ${
                tab === key ? "bg-white text-indigo-700 shadow-xs" : "text-slate-600"
              }`}
            >
              {TABS[key]}
            </button>
          ))}
        </div>
        <button type="button" onClick={() => openPayment(null)} className={primaryButton}>
          <IndianRupee className="h-4 w-4" />
          Record payment
        </button>
      </div>

      {withoutPlan.length > 0 && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          No fee is set for {withoutPlan.join(", ")}, so its students show no dues. Set it under
          Class fees.
        </p>
      )}

      {tab === "dues" && (
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <div className="flex flex-wrap items-center gap-4 border-b border-slate-200 p-4 text-sm">
            <select
              aria-label="Class"
              value={gradeId}
              onChange={(e) => setGradeId(e.target.value)}
              className={selectClass}
            >
              <option value="">All classes</option>
              {classFees.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            {courseSelect}
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={onlyDue}
                onChange={(e) => setOnlyDue(e.target.checked)}
              />
              Only students with dues
            </label>
            <span className="ml-auto text-slate-600">
              Total due: <strong className="text-slate-900">{formatPaise(totalDue)}</strong>
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500">
                <tr>
                  <th className={th}>Student</th>
                  <th className={th}>Class</th>
                  <th className={th}>Course</th>
                  <th className={`${th} text-right`}>Fee</th>
                  <th className={`${th} text-right`}>Discount</th>
                  <th className={`${th} text-right`}>Paid</th>
                  <th className={`${th} text-right`}>Due</th>
                  <th className={th}>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {shown.length === 0 && (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                      No students to show.
                    </td>
                  </tr>
                )}
                {shown.map((s) => (
                  <tr key={s.id}>
                    <td className={td}>
                      <div className="font-semibold text-slate-900">{s.name}</div>
                      <div className="font-mono text-xs text-slate-500">{s.loginId}</div>
                    </td>
                    <td className={`${td} whitespace-nowrap`}>
                      {s.gradeName} {s.sectionName}
                    </td>
                    <td className={td}>{s.courseType === "TUITION" ? "Tuition" : "Full-time"}</td>
                    <td className={`${td} text-right`}>
                      {s.planPaise !== null
                        ? formatPaise(s.planPaise)
                        : s.monthlyPaise !== null
                        ? `${formatPaise(s.monthlyPaise)} a month`
                        : "Not set"}
                      {s.chargedPaise > 0 && (
                        <div className="text-xs text-slate-500">
                          {formatPaise(s.chargedPaise)} tuition charged so far
                        </div>
                      )}
                    </td>
                    <td className={`${td} text-right`}>
                      {s.discountPaise ? formatPaise(s.discountPaise) : "—"}
                    </td>
                    <td className={`${td} text-right`}>{formatPaise(s.paidPaise)}</td>
                    <td className={`${td} text-right font-semibold text-slate-900`}>
                      {formatPaise(dueFor(s))}
                    </td>
                    <td className={`${td} whitespace-nowrap text-right`}>
                      {s.courseType === "FULL_TIME" && (
                        <button
                          type="button"
                          onClick={() => open({ kind: "discount", student: s })}
                          className={`${linkButton} mr-4`}
                        >
                          Discount
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openPayment(s)}
                        disabled={s.duePaise === 0}
                        className={`${linkButton} disabled:text-slate-400`}
                      >
                        Record payment
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === "payments" && (
        <section className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
          <div className="flex flex-wrap items-center gap-4 border-b border-slate-200 p-4 text-sm">
            <select
              aria-label="How it was paid"
              value={paid}
              onChange={(e) => filter({ paid: e.target.value })}
              className={selectClass}
            >
              <option value="all">Offline and online</option>
              <option value="offline">Offline only</option>
              <option value="online">Online only</option>
            </select>
            {courseSelect}
            <span className="ml-auto text-slate-600">
              Total: <strong className="text-slate-900">{formatPaise(paymentTotalPaise)}</strong>{" "}
              from {paymentCount} entries
            </span>
          </div>
          <table className="min-w-full text-left text-sm">
            <caption className="px-4 py-3 text-left text-xs text-slate-500">
              Showing the latest {payments.length}. Mistakes are corrected by a reversing entry, so
              nothing is ever deleted.
            </caption>
            <thead className="bg-slate-50 text-xs text-slate-500">
              <tr>
                <th className={th}>Date</th>
                <th className={th}>Receipt</th>
                <th className={th}>Student</th>
                <th className={th}>Paid for</th>
                <th className={th}>Method</th>
                <th className={`${th} text-right`}>Amount</th>
                <th className={th}>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {payments.map((p) => (
                <tr key={p.id}>
                  <td className={`${td} whitespace-nowrap`}>{p.date}</td>
                  <td className={td}>
                    <Link href={`/admin/fees/receipt/${p.id}`} className={linkButton}>
                      {p.receiptNo}
                    </Link>
                    {p.status && <div className="text-xs text-slate-500">{p.status}</div>}
                  </td>
                  <td className={td}>
                    <div className="font-semibold text-slate-900">{p.studentName}</div>
                    <div className="font-mono text-xs text-slate-500">{p.loginId}</div>
                  </td>
                  <td className={td}>{p.paidFor}</td>
                  <td className={td}>{p.method}</td>
                  <td className={`${td} text-right font-semibold`}>
                    {formatPaise(p.amountPaise)}
                    {p.amountPaise !== p.fullAmountPaise && (
                      <div className="text-xs font-normal text-slate-500">
                        of {formatPaise(p.fullAmountPaise)}
                      </div>
                    )}
                  </td>
                  <td className={`${td} text-right`}>
                    {!p.status && (
                      <button
                        type="button"
                        onClick={() => open({ kind: "reverse", payment: p })}
                        className="text-xs font-semibold text-red-700"
                      >
                        Reverse
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {tab === "reminders" && (
        <ReminderPanel
          month={month}
          reminders={reminders}
          notReminded={notReminded}
          email={email}
        />
      )}

      {tab === "plans" && <ClassFees fees={classFees} year={year} />}

      {dialog && (
        <Modal
          title={
            dialog.kind === "pay"
              ? "Record payment"
              : dialog.kind === "discount"
              ? `Discount for ${dialog.student.name}`
              : `Reverse receipt ${dialog.payment.receiptNo}?`
          }
          onClose={() => setDialog(null)}
        >
          <form onSubmit={save} className="mt-4 space-y-4">
            <FormError message={error} />
            {dialog.kind === "pay" && (
              <>
                <label className={labelClass}>
                  Student
                  <select
                    name="studentId"
                    required
                    defaultValue={dialog.student?.id ?? ""}
                    className={inputClass}
                  >
                    <option value="">Choose a student</option>
                    {students
                      .filter((s) => s.duePaise > 0)
                      .map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({s.gradeName}, {s.loginId}), due {formatPaise(s.duePaise)}
                        </option>
                      ))}
                  </select>
                </label>
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className={labelClass}>
                    Amount (₹)
                    <input name="amount" required inputMode="decimal" className={inputClass} />
                  </label>
                  <label className={labelClass}>
                    Date
                    <input
                      name="date"
                      type="date"
                      required
                      max={today}
                      defaultValue={today}
                      className={inputClass}
                    />
                  </label>
                </div>
                <label className={labelClass}>
                  Paid by
                  <select name="method" defaultValue="CASH" className={inputClass}>
                    <option value="CASH">Cash</option>
                    <option value="UPI">UPI</option>
                    <option value="BANK">Bank transfer</option>
                    <option value="CHEQUE">Cheque</option>
                  </select>
                </label>
                <label className={labelClass}>
                  Note (optional)
                  <input
                    name="note"
                    maxLength={300}
                    placeholder="Such as a cheque number"
                    className={inputClass}
                  />
                </label>
              </>
            )}
            {dialog.kind === "discount" && (
              <>
                <label className={labelClass}>
                  Discount for this school year (₹)
                  <input
                    name="amount"
                    required
                    inputMode="decimal"
                    defaultValue={dialog.student.discountPaise / 100}
                    className={inputClass}
                  />
                </label>
                <label className={labelClass}>
                  Reason (optional)
                  <input name="reason" maxLength={200} className={inputClass} />
                </label>
              </>
            )}
            {dialog.kind === "reverse" && (
              <>
                <p className="text-sm text-slate-600">
                  This adds an entry of {formatPaise(-dialog.payment.fullAmountPaise)} for{" "}
                  {dialog.payment.studentName}, dated today. Both entries stay in the records.
                </p>
                <label className={labelClass}>
                  Reason
                  <input name="reason" required maxLength={300} className={inputClass} />
                </label>
              </>
            )}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setDialog(null)} className={secondaryButton}>
                Cancel
              </button>
              <button type="submit" disabled={saving} className={primaryButton}>
                {saving ? "Saving..." : dialog.kind === "reverse" ? "Reverse payment" : "Save"}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
