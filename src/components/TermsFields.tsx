import { formatPaise } from "@/lib/money";
import { dayName, MAX_TERMS, planTerms, SPREADS, TermPlanDetails, TermRequest } from "@/lib/terms";
import { inputClass, labelClass } from "./ui/styles";

export type TermsPlan = ReturnType<typeof planTerms>;

export const termRequestOf = (plan: TermPlanDetails | null | undefined): TermRequest => ({
  count: plan?.terms.length ?? 1,
  months: plan?.months ?? SPREADS[0],
  dates: null,
});

/** The terms as the server wants them, with the amounts that are on the screen. */
export const termsBody = (request: TermRequest, plan: TermsPlan) => ({
  ...request,
  expected: plan.terms?.map((t) => t.paise) ?? [],
});

/** How many terms, over how many months, and the due date and amount of each. */
export function TermsFields({
  request,
  plan,
  onChange,
}: {
  request: TermRequest;
  plan: TermsPlan;
  onChange: (request: TermRequest) => void;
}) {
  const dates = request.dates ?? plan.terms?.map((t) => t.date) ?? [];
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className={labelClass}>
          Pay the yearly fee in
          <select
            value={request.count}
            onChange={(e) => onChange({ ...request, count: Number(e.target.value), dates: null })}
            className={inputClass}
          >
            {Array.from({ length: MAX_TERMS }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>
                {n === 1 ? "1 term, all at once" : `${n} terms`}
              </option>
            ))}
          </select>
        </label>
        {request.count > 1 && (
          <label className={labelClass}>
            Spread over
            <select
              value={request.months}
              onChange={(e) => onChange({ ...request, months: Number(e.target.value), dates: null })}
              className={inputClass}
            >
              {SPREADS.map((n) => (
                <option key={n} value={n}>
                  {n} months
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {plan.error && (
        <p role="alert" className="text-sm text-red-700">
          {plan.error}
        </p>
      )}
      {request.count > 1 && dates.length > 0 && (
        <ul className="divide-y divide-slate-200 rounded-control border border-slate-300 bg-white px-3 text-sm">
          {dates.map((date, i) => (
            <li key={i} className="flex items-center justify-between gap-2 py-2">
              <span className="font-semibold whitespace-nowrap text-slate-900">Term {i + 1}</span>
              <input
                type="date"
                required
                aria-label={`Due date of term ${i + 1}`}
                title={date ? dayName(date) : undefined}
                value={date}
                onChange={(e) =>
                  onChange({
                    ...request,
                    dates: dates.map((d, j) => (j === i ? e.target.value : d)),
                  })
                }
                className="rounded-control border border-slate-400 min-w-0 bg-white px-1.5 py-1 font-normal"
              />
              <span className="min-w-16 text-right font-semibold tabular-nums text-slate-900">
                {plan.terms?.[i].paise ? formatPaise(plan.terms[i].paise) : "—"}
              </span>
            </li>
          ))}
          {plan.terms && (
            <li className="flex justify-between py-2 font-semibold tabular-nums text-slate-900">
              <span>Total</span>
              <span>{formatPaise(plan.terms.reduce((sum, t) => sum + t.paise, 0))}</span>
            </li>
          )}
        </ul>
      )}
      {request.dates && (
        <button
          type="button"
          onClick={() => onChange({ ...request, dates: null })}
          className="text-xs font-semibold text-navy-600 underline"
        >
          Use the usual dates
        </button>
      )}
    </div>
  );
}
