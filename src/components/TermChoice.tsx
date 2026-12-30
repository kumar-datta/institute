import { formatPaise } from "@/lib/money";
import type { TermState } from "@/lib/terms";
import { inputClass, labelClass } from "./ui/styles";

/** Fills in the amount for one or more unpaid terms. Any other amount can still be typed. */
export function TermChoice({
  terms,
  otherDuePaise,
  amount,
  onChoose,
}: {
  terms: TermState[];
  /** Tuition still owed from before, which is always paid first. */
  otherDuePaise: number;
  /** In rupees, as in the amount box. */
  amount: string;
  onChoose: (amount: string) => void;
}) {
  const open = terms.filter((t) => t.paise > t.paidPaise);
  if (open.length === 0) return null;
  const options = open.map((t, i) => {
    const paise =
      otherDuePaise + open.slice(0, i + 1).reduce((sum, o) => sum + o.paise - o.paidPaise, 0);
    const first = open[0].number;
    return {
      value: String(paise / 100),
      label: `${otherDuePaise ? "Unpaid tuition and " : ""}${
        i === 0 ? `term ${first}` : `terms ${first} to ${t.number}`
      }: ${formatPaise(paise)}`,
    };
  });
  return (
    <label className={labelClass}>
      Terms to pay
      <select
        value={options.some((o) => o.value === amount) ? amount : ""}
        onChange={(e) => e.target.value && onChoose(e.target.value)}
        className={inputClass}
      >
        <option value="">Another amount</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label.charAt(0).toUpperCase() + o.label.slice(1)}
          </option>
        ))}
      </select>
    </label>
  );
}
