"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { ClassFee } from "@/lib/class-fees";
import { formatPaise } from "@/lib/money";
import { sendJson } from "./ui/Modal";

/** The admin sets the yearly and monthly fee of each class here. */
export function ClassFees({ fees, year }: { fees: ClassFee[]; year: string }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6">
      <h2 className="text-base font-bold text-slate-900">Class fees</h2>
      <p className="mt-1 text-xs text-slate-500">
        A new yearly fee applies to every full-time student of the class for {year}. A new monthly
        fee applies from the next month that has not been charged yet.
      </p>
      <div className="mt-4 overflow-x-auto">
        <table className="min-w-full text-left text-sm">
          <thead className="text-xs text-slate-500">
            <tr>
              <th className="py-2 pr-4 font-semibold">Class</th>
              <th className="py-2 pr-4 font-semibold">Full-time, for the year</th>
              <th className="py-2 font-semibold">Tuition, for each month</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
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
                  />
                </td>
                <td className="py-2.5">
                  <FeeInput
                    key={f.monthlyPaise}
                    label={`Monthly tuition fee for ${f.name}`}
                    url="/api/admin/fees/tuition"
                    gradeId={f.id}
                    paise={f.monthlyPaise}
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
}: {
  label: string;
  url: string;
  gradeId: string;
  paise: number | null;
}) {
  const router = useRouter();
  const saved = paise === null ? "" : String(paise / 100);
  const [value, setValue] = useState(saved);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const result = await sendJson(url, "PUT", { gradeId, amount: value });
    setSaving(false);
    setError(result.error);
    if (result.error === null) router.refresh();
  }

  return (
    <form onSubmit={save}>
      <div className="flex items-center gap-2">
        <span className="text-slate-500">₹</span>
        <input
          aria-label={label}
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setError(null);
          }}
          inputMode="decimal"
          placeholder="Fee not set"
          title={paise === null ? undefined : formatPaise(paise)}
          className="w-28 rounded-lg border border-slate-300 px-2.5 py-1.5 tabular-nums focus:border-indigo-500 focus:outline-none"
        />
        {value.trim() !== saved && (
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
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
  );
}
