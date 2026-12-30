import type { ClassFee } from "@/lib/class-fees";
import { formatPaise, parseRupees } from "@/lib/money";
import {
  addMonths,
  amountForDays,
  Course,
  COURSE_LABEL,
  daysCharged,
  explainAmount,
  firstChargeMonth,
  monthName,
  monthRange,
} from "@/lib/tuition-math";
import { FeesLocked } from "./IdentityCheck";

export interface CourseForm {
  courseType: Course;
  joinedOn: string;
  monthlyFee: string;
}

const input = "mt-1 w-full rounded-control border border-slate-300 bg-white px-3 py-2 text-sm font-normal";
const label = "block text-xs font-semibold text-slate-700";

/** Course, joining date and what the student will be charged. */
export function CourseFields({
  value,
  onChange,
  fees,
  today,
  isNew,
  locked,
}: {
  value: CourseForm;
  onChange: (value: CourseForm) => void;
  fees: ClassFee | undefined;
  today: string;
  isNew: boolean;
  /** True until the admin has set up the identity check. */
  locked: boolean;
}) {
  const tuition = value.courseType === "TUITION";
  return (
    <div className="grid gap-4 rounded-control border border-slate-300 bg-slate-50 p-4 sm:grid-cols-2">
      <label className={label}>
        Course *
        <select
          value={value.courseType}
          onChange={(e) => onChange({ ...value, courseType: e.target.value as Course })}
          className={input}
        >
          {(Object.keys(COURSE_LABEL) as Course[]).map((key) => (
            <option key={key} value={key}>
              {COURSE_LABEL[key]}
            </option>
          ))}
        </select>
      </label>
      <label className={label}>
        Joining date {isNew || tuition ? "*" : ""}
        <input
          type="date"
          required={isNew || tuition}
          value={value.joinedOn}
          onChange={(e) => onChange({ ...value, joinedOn: e.target.value })}
          className={input}
        />
      </label>
      {tuition && (
        <label className={`${label} sm:col-span-2`}>
          Different monthly fee for this student (₹, optional)
          <input
            inputMode="decimal"
            readOnly={locked}
            value={value.monthlyFee}
            onChange={(e) => onChange({ ...value, monthlyFee: e.target.value })}
            placeholder={
              fees?.monthlyPaise == null
                ? "The class has no monthly fee yet"
                : `Blank uses the class fee, ${formatPaise(fees.monthlyPaise)}`
            }
            className={`${input} read-only:bg-slate-100`}
          />
        </label>
      )}
      {tuition && locked && (
        <div className="sm:col-span-2">
          <FeesLocked />
        </div>
      )}
      <div aria-live="polite" className="text-xs text-slate-600 sm:col-span-2">
        {tuition ? (
          <TuitionPreview value={value} fees={fees} today={today} isNew={isNew} />
        ) : fees?.yearlyPaise == null ? (
          <p className="rounded-control border border-amber-300 bg-amber-50 px-3 py-2 text-amber-950">
            Fee not set: this class has no yearly fee yet. The student can be added, but nothing is due
            until you set it on the dashboard.
          </p>
        ) : (
          `Yearly fee ${formatPaise(fees.yearlyPaise)}, the same whatever the joining date.`
        )}
      </div>
    </div>
  );
}

function TuitionPreview({
  value,
  fees,
  today,
  isNew,
}: {
  value: CourseForm;
  fees: ClassFee | undefined;
  today: string;
  isNew: boolean;
}) {
  const feePaise = value.monthlyFee.trim()
    ? parseRupees(value.monthlyFee)
    : fees?.monthlyPaise ?? null;
  if (!feePaise && value.monthlyFee.trim()) return "Enter the monthly fee in rupees.";
  if (!feePaise) {
    return (
      <p className="rounded-control border border-amber-300 bg-amber-50 px-3 py-2 text-amber-950">
        Fee not set: this class has no monthly fee yet. The student can be added, but nothing is
        charged until you set it on the dashboard or enter one here. Then every month since joining
        is charged.
      </p>
    );
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value.joinedOn)) return "Choose the joining date.";

  const joinedMonth = value.joinedOn.slice(0, 7);
  const currentMonth = today.slice(0, 7);
  const days = daysCharged(Number(value.joinedOn.slice(8)));
  const from = firstChargeMonth(value.joinedOn, currentMonth);
  const months = monthRange(from, currentMonth);
  const total = months.reduce(
    (sum, month) => sum + (month === joinedMonth ? amountForDays(feePaise, days) : feePaise),
    0
  );
  return (
    <>
      {from === joinedMonth && (
        <p>
          First month, {monthName(joinedMonth)}: <strong>{explainAmount(feePaise, days)}</strong>.
          Then {formatPaise(feePaise)} every month from {monthName(addMonths(joinedMonth, 1))}.
        </p>
      )}
      {isNew && months.length > 1 && (
        <p className="mt-1">
          {months.length} months from {monthName(from)} are charged now:{" "}
          <strong>{formatPaise(total)}</strong>. Earlier school years are not charged.
        </p>
      )}
    </>
  );
}
