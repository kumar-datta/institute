"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { StudentFees } from "@/lib/fees";
import { formatPaise } from "@/lib/money";
import { planTerms } from "@/lib/terms";
import { addMonths, describeDiscount, discountIn, monthName, monthRange } from "@/lib/tuition-math";
import { FeesLocked, useIdentityCheck } from "./IdentityCheck";
import { TermsFields, termRequestOf, termsBody } from "./TermsFields";
import { FormError, Modal, Reply, requestJson } from "./ui/Modal";
import { inputClass, labelClass, primaryButton, secondaryButton } from "./ui/styles";

const MONTHS_LISTED = 24;

type Tool = "terms" | "discount";

/** The admin's buttons for one student's terms and discount, with their dialogs. */
export function StudentFeeTools({
  student,
  year,
  locked,
  buttonClass,
}: {
  student: StudentFees;
  year: string;
  /** True until the admin has set up the identity check. */
  locked: boolean;
  buttonClass: string;
}) {
  const [open, setOpen] = useState<Tool | null>(null);
  const hasDiscount = student.discountPaise > 0 || student.tuitionDiscount !== null;
  const close = () => setOpen(null);
  return (
    <>
      {student.courseType === "FULL_TIME" && (
        <button type="button" onClick={() => setOpen("terms")} className={buttonClass}>
          Terms
        </button>
      )}
      <button type="button" onClick={() => setOpen("discount")} className={buttonClass}>
        {hasDiscount ? "Change discount" : "Add discount"}
      </button>
      {open === "terms" && <TermsDialog student={student} year={year} onClose={close} />}
      {open === "discount" && (
        <DiscountDialog student={student} year={year} locked={locked} onClose={close} />
      )}
    </>
  );
}

function useSaving(onClose: () => void) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function save(request: Promise<Reply>) {
    setSaving(true);
    setError(null);
    const { ok, data } = await request;
    setSaving(false);
    // The amounts may have changed since the page was opened.
    router.refresh();
    if (ok) onClose();
    else setError(String(data.error));
  }
  return { saving, error, save };
}

function Buttons({ saving, off, onClose }: { saving: boolean; off?: boolean; onClose: () => void }) {
  return (
    <div className="flex justify-end gap-2">
      <button type="button" onClick={onClose} className={secondaryButton}>
        Cancel
      </button>
      <button type="submit" disabled={saving || off} className={primaryButton}>
        {saving ? "Saving..." : "Save"}
      </button>
    </div>
  );
}

function TermsDialog({
  student,
  year,
  onClose,
}: {
  student: StudentFees;
  year: string;
  onClose: () => void;
}) {
  const { saving, error, save } = useSaving(onClose);
  const [request, setRequest] = useState(() => termRequestOf(student.termPlan));
  const feePaise =
    student.planPaise === null ? null : Math.max(student.planPaise - student.discountPaise, 0);
  const plan = planTerms({
    request,
    feePaise,
    paidPaise: student.yearlyPaidPaise,
    existing: student.termPlan,
    year,
    joinedDay: student.joinedDay,
  });
  return (
    <Modal title={`Terms for ${student.name}`} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save(
            requestJson("/api/admin/fees/terms", "PUT", {
              studentId: student.id,
              terms: termsBody(request, plan),
            })
          );
        }}
        className="mt-4 space-y-4 whitespace-normal text-left"
      >
        <FormError message={error} />
        <p className="text-sm text-slate-600">
          {feePaise === null
            ? "The class has no yearly fee yet. The amounts are filled in when you set it."
            : `Yearly fee ${formatPaise(feePaise)}${
                student.discountPaise ? " after the discount" : ""
              }, ${formatPaise(student.yearlyPaidPaise)} paid. Terms already paid do not change.`}
        </p>
        <TermsFields request={request} plan={plan} onChange={setRequest} />
        <Buttons saving={saving} off={plan.error !== null} onClose={onClose} />
      </form>
    </Modal>
  );
}

function DiscountDialog({
  student,
  year,
  locked,
  onClose,
}: {
  student: StudentFees;
  year: string;
  locked: boolean;
  onClose: () => void;
}) {
  const { send, dialog } = useIdentityCheck();
  const { saving, error, save } = useSaving(onClose);
  const tuition = student.courseType === "TUITION";
  const now = student.tuitionDiscount;
  const first = student.nextUncharged ?? "";
  const [kind, setKind] = useState(now?.percent ? "PERCENT" : "AMOUNT");
  const [amount, setAmount] = useState(
    String(tuition ? now?.percent ?? (now?.amountPaise ?? 0) / 100 : student.discountPaise / 100)
  );
  const [from, setFrom] = useState(now && now.fromMonth > first ? now.fromMonth : first);
  const [until, setUntil] = useState(now?.untilMonth && now.untilMonth >= first ? now.untilMonth : "");
  const months = tuition ? monthRange(first, addMonths(first, MONTHS_LISTED - 1)) : [];
  const fee = tuition ? student.monthlyPaise : student.planPaise;
  const value = Number(amount.replace(/,/g, "")) || 0;
  const off = !tuition
    ? value * 100
    : discountIn(
        from,
        fee ?? 0,
        value > 0
          ? {
              amountPaise: kind === "AMOUNT" ? Math.round(value * 100) : null,
              percent: kind === "PERCENT" ? value : null,
              fromMonth: from,
              untilMonth: null,
            }
          : null
      );

  return (
    <>
      <Modal title={`Discount for ${student.name}`} onClose={onClose}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const form = Object.fromEntries(new FormData(e.currentTarget));
            save(send("/api/admin/fees/discounts", "PUT", { ...form, studentId: student.id }));
          }}
          className="mt-4 space-y-4 whitespace-normal text-left"
        >
          <FormError message={error} />
          {locked ? (
            <FeesLocked />
          ) : fee === null ? (
            <p className="text-sm text-slate-600">Set the fee for this class first.</p>
          ) : (
            <>
              {now && <p className="text-sm text-slate-600">Now: {describeDiscount(now)}.</p>}
              <div className="grid gap-4 sm:grid-cols-2">
                {tuition && (
                  <label className={labelClass}>
                    Type
                    <select
                      name="kind"
                      value={kind}
                      onChange={(e) => setKind(e.target.value)}
                      className={inputClass}
                    >
                      <option value="AMOUNT">Rupees off each month</option>
                      <option value="PERCENT">Percent off each month</option>
                    </select>
                  </label>
                )}
                <label className={labelClass}>
                  {tuition
                    ? kind === "PERCENT"
                      ? "Discount (%)"
                      : "Discount (₹)"
                    : `Discount for ${year} (₹)`}
                  <input
                    name="amount"
                    required
                    inputMode="decimal"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className={inputClass}
                  />
                </label>
                {tuition && (
                  <>
                    <label className={labelClass}>
                      First month
                      <select
                        name="from"
                        value={from}
                        onChange={(e) => {
                          setFrom(e.target.value);
                          if (until && until < e.target.value) setUntil("");
                        }}
                        className={inputClass}
                      >
                        {months.map((m) => (
                          <option key={m} value={m}>
                            {monthName(m)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className={labelClass}>
                      Last month
                      <select
                        name="until"
                        value={until}
                        onChange={(e) => setUntil(e.target.value)}
                        className={inputClass}
                      >
                        <option value="">No end</option>
                        {months
                          .filter((m) => m >= from)
                          .map((m) => (
                            <option key={m} value={m}>
                              {monthName(m)}
                            </option>
                          ))}
                      </select>
                    </label>
                  </>
                )}
              </div>
              <label className={labelClass}>
                Reason
                <input
                  name="reason"
                  required={value > 0}
                  maxLength={200}
                  defaultValue={now?.reason ?? ""}
                  className={inputClass}
                />
              </label>
              <p aria-live="polite" className="text-sm text-slate-700">
                {formatPaise(fee)}
                {tuition ? " a month" : ""} - {formatPaise(off)} ={" "}
                <strong>{off > fee ? "more than the fee" : formatPaise(fee - off)}</strong>.{" "}
                {tuition
                  ? "Months already charged or paid do not change. "
                  : "Terms already paid do not change. "}
                Enter 0 to remove the discount.
              </p>
            </>
          )}
          <Buttons saving={saving} off={locked || fee === null} onClose={onClose} />
        </form>
      </Modal>
      {dialog}
    </>
  );
}
