import { formatPaise } from "@/lib/money";
import { AdvanceOption, aheadLabel, MonthAmount, monthName } from "@/lib/tuition-math";
import { inputClass, labelClass } from "./ui/styles";

/** Lists the months a tuition payment covers, with the amount for each. */
export function MonthList({ months, totalPaise }: { months: MonthAmount[]; totalPaise: number }) {
  return (
    <dl className="w-full space-y-1.5 rounded-control border border-slate-300 bg-slate-50 p-4 text-sm text-slate-700">
      {months.map((m) => (
        <div key={m.month} className="flex justify-between gap-4 tabular-nums">
          <dt>{monthName(m.month)}</dt>
          <dd>{formatPaise(m.paise)}</dd>
        </div>
      ))}
      <div className="flex justify-between gap-4 border-t border-slate-300 pt-1.5 font-bold text-slate-900 tabular-nums">
        <dt>Total</dt>
        <dd>{formatPaise(totalPaise)}</dd>
      </div>
    </dl>
  );
}

/** Lets a tuition student, or the office for them, choose how many months to pay ahead. */
export function AdvanceChoice({
  options,
  duePaise,
  through,
  onChange,
}: {
  options: AdvanceOption[];
  duePaise: number;
  through: string;
  onChange: (through: string) => void;
}) {
  const chosen = options.find((o) => o.through === through);
  return (
    <div className="w-full space-y-3">
      <label className={labelClass}>
        Months to pay
        <select
          value={through}
          required={duePaise === 0}
          onChange={(e) => onChange(e.target.value)}
          className={inputClass}
        >
          <option value="">
            {duePaise > 0 ? `Only what is due now, ${formatPaise(duePaise)}` : "Choose the months"}
          </option>
          {options.map((o) => (
            <option key={o.through} value={o.through}>
              {duePaise > 0 ? "Due now and " : ""}
              {aheadLabel(o)}: {formatPaise(o.totalPaise)}
            </option>
          ))}
        </select>
      </label>
      {chosen && <MonthList months={chosen.months} totalPaise={chosen.totalPaise} />}
    </div>
  );
}
