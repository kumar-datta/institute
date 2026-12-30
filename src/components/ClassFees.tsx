"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { ClassFee } from "@/lib/class-fees";
import { formatPaise } from "@/lib/money";
import { FeesLocked, useIdentityCheck } from "./IdentityCheck";

/** The admin sets the yearly and monthly fee of each class here. */
export function ClassFees({
  fees,
  year,
  locked,
}: {
  fees: ClassFee[];
  year: string;
  /** True until the admin has set up the identity check. */
  locked: boolean;
}) {
  return (
    <section className="rounded-panel border border-slate-300 bg-white p-6">
      <h2 className="text-lg font-semibold text-navy-800">Class fees</h2>
      <p className="mt-1 text-xs text-slate-600">
        A new yearly fee applies to every full-time student of the class for {year}. A new monthly
        fee applies from the next month that has not been charged yet. Each change is confirmed with
        your face, fingerprint or PIN.
      </p>
      {locked && (
        <div className="mt-4">
          <FeesLocked />
        </div>
      )}
      <div className="mt-4 overflow-x-auto">
        <table className="min-w-full text-left text-sm">
          <thead className="text-xs text-slate-600">
            <tr>
              <th className="py-2 pr-4 font-semibold">Class</th>
              <th className="py-2 pr-4 font-semibold">Full-time, for the year</th>
              <th className="py-2 font-semibold">Tuition, for each month</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {fees.map((f) => (
              <tr key={f.id}>
                <th className="whitespace-nowrap py-2.5 pr-4 font-semibold text-slate-900">
                  {f.name}
                </th>
                <td className="py-2.5 pr-4">
                  <FeeInput
                    key={f.yearlyPaise}
                    label={`Yearly fee for ${f.name}`}
                    url="/api/admin/fees/plans"
                    gradeId={f.id}
                    paise={f.yearlyPaise}
                    locked={locked}
                  />
                </td>
                <td className="py-2.5">
                  <FeeInput
                    key={f.monthlyPaise}
                    label={`Monthly tuition fee for ${f.name}`}
                    url="/api/admin/fees/tuition"
                    gradeId={f.id}
                    paise={f.monthlyPaise}
                    locked={locked}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function FeeInput({
  label,
  url,
  gradeId,
  paise,
  locked,
}: {
  label: string;
  url: string;
  gradeId: string;
  paise: number | null;
  locked: boolean;
}) {
  const router = useRouter();
  const { send, dialog } = useIdentityCheck();
  const saved = paise === null ? "" : String(paise / 100);
  const [value, setValue] = useState(saved);
  const [sending, setSending] = useState(false);
  // The new amount replaces this box, so nothing can be typed until it is here.
  const [refreshing, refresh] = useTransition();
  const saving = sending || refreshing;
  const [error, setError] = useState<string | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSending(true);
    setError(null);
    const { ok, data } = await send(url, "PUT", { gradeId, amount: value });
    setSending(false);
    if (!ok) setError(String(data.error));
    // The amount may have been changed elsewhere since the page was opened.
    refresh(() => router.refresh());
  }

  if (locked) {
    return (
      <span className="tabular-nums text-slate-900">
        {paise === null ? "Fee not set" : formatPaise(paise)}
      </span>
    );
  }

  return (
    <>
      {dialog}
      <form onSubmit={save}>
        <div className="flex items-center gap-2">
          <span className="text-slate-600">₹</span>
          <input
            aria-label={label}
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              setError(null);
            }}
            inputMode="decimal"
            placeholder="Fee not set"
            readOnly={saving}
            title={paise === null ? undefined : formatPaise(paise)}
            className="w-28 rounded-control border border-slate-300 px-2.5 py-1.5 tabular-nums"
          />
          {value.trim() !== saved && (
            <button
              type="submit"
              disabled={saving}
              className="rounded-control bg-navy-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-navy-700 disabled:opacity-60"
            >
              {saving ? "Saving..." : "Save"}
            </button>
          )}
        </div>
        {error && (
          <p role="alert" className="mt-1 text-xs text-red-700">
            {error}
          </p>
        )}
      </form>
    </>
  );
}
