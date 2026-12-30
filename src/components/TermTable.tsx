import { formatPaise } from "@/lib/money";
import { dayName, TERM_STATUS, TermState, TermStatus } from "@/lib/terms";
import { Badge } from "./ui/Badge";

const TONE = { PAID: "good", PART: "warning", DUE: "bad", UPCOMING: "neutral" } as const satisfies Record<
  TermStatus,
  string
>;

/** Each term of the yearly fee: its date, amount and whether it is paid. */
export function TermTable({ terms }: { terms: TermState[] }) {
  return (
    <ul className="divide-y divide-slate-200 text-sm tabular-nums">
      {terms.map((t) => (
        <li key={t.number} className="flex items-center justify-between gap-4 py-2.5">
          <div>
            <div className="font-semibold text-slate-900">
              Term {t.number} of {terms.length}
            </div>
            <div className="text-xs text-slate-600">Due {dayName(t.date)}</div>
          </div>
          <div className="text-right">
            <div className="font-semibold text-slate-900">{formatPaise(t.paise)}</div>
            {t.status === "PART" && (
              <div className="text-xs text-slate-600">{formatPaise(t.paise - t.paidPaise)} left</div>
            )}
            <Badge tone={TONE[t.status]}>{TERM_STATUS[t.status]}</Badge>
          </div>
        </li>
      ))}
    </ul>
  );
}
