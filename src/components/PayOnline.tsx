"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { AdvanceOption } from "@/lib/tuition-math";
import type { TermState } from "@/lib/terms";
import { AdvanceChoice } from "./AdvanceChoice";
import { TermChoice } from "./TermChoice";
import { FormError, sendJson } from "./ui/Modal";
import { inputClass, labelClass, primaryButton } from "./ui/styles";

export function PayOnline({
  duePaise,
  tuitionDuePaise,
  balancePaise,
  terms,
  advance,
}: {
  duePaise: number;
  tuitionDuePaise: number;
  /** Everything left this school year, with terms that are not due yet. */
  balancePaise: number;
  terms: TermState[];
  advance: AdvanceOption[];
}) {
  const router = useRouter();
  // With nothing due now, the next term is suggested.
  const next = terms.find((t) => t.paise > t.paidPaise);
  const [amount, setAmount] = useState(
    String((duePaise || (next ? next.paise - next.paidPaise : 0)) / 100)
  );
  const [through, setThrough] = useState("");
  const chosen = advance.find((o) => o.through === through);
  // The same ID goes with a repeat press, so only one payment starts.
  const [requestId, setRequestId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function pay(e: React.FormEvent) {
    e.preventDefault();
    const id = requestId ?? crypto.randomUUID();
    setRequestId(id);
    setBusy(true);
    setError(null);
    const result = await sendJson<{ url: string }>("/api/student/payments", "POST", {
      amount: chosen ? chosen.totalPaise / 100 : amount,
      through,
      requestId: id,
    });
    if (result.error === null) return router.push(result.data.url);
    setBusy(false);
    setError(result.error);
    // The amounts may have changed since the page was opened.
    setRequestId(null);
    router.refresh();
  }

  return (
    <form onSubmit={pay} className="flex flex-wrap items-end gap-3">
      {advance.length > 0 && (
        <AdvanceChoice
          options={advance}
          duePaise={duePaise}
          through={through}
          onChange={(next) => {
            setThrough(next);
            setRequestId(null);
          }}
        />
      )}
      {terms.length > 0 && (
        <TermChoice
          terms={terms}
          otherDuePaise={tuitionDuePaise}
          amount={amount}
          onChoose={(value) => {
            setAmount(value);
            setRequestId(null);
          }}
        />
      )}
      {!chosen && balancePaise > 0 && (
        <label className={labelClass}>
          Amount to pay (₹)
          <input
            value={amount}
            onChange={(e) => {
              setAmount(e.target.value);
              setRequestId(null);
            }}
            required
            inputMode="decimal"
            className={`${inputClass} w-40`}
          />
        </label>
      )}
      <button type="submit" disabled={busy} className={primaryButton}>
        {busy ? "Opening..." : "Pay online"}
      </button>
      {error && (
        <div className="w-full">
          <FormError message={error} />
        </div>
      )}
    </form>
  );
}

/** Marks fee reminders as read once the student has opened the fees page. */
export function MarkRemindersRead() {
  useEffect(() => {
    sendJson("/api/student/reminders", "POST");
  }, []);
  return null;
}
