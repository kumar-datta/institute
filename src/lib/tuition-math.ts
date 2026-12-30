/** Tuition sums and month names. No database here, so forms can use it too. */
import { formatPaise } from "./money";

export type Course = "FULL_TIME" | "TUITION";

export const COURSE_LABEL: Record<Course, string> = {
  FULL_TIME: "Full-time",
  TUITION: "Tuition (part-time)",
};

export function parseCourse(raw: unknown): Course | null {
  return raw === "FULL_TIME" || raw === "TUITION" ? raw : null;
}

export interface CourseDetails {
  courseType: Course;
  /** "2026-12-05" */
  joined: string | null;
  gradeId: string;
  monthlyFeePaise: number | null;
}

export const DAYS_IN_FEE_MONTH = 30;

/** Days charged in the joining month. Every month counts as 30 days. */
export function daysCharged(joiningDay: number): number {
  return joiningDay === 1 ? DAYS_IN_FEE_MONTH : Math.max(DAYS_IN_FEE_MONTH - joiningDay, 0);
}

/** The fee for the days charged, to the nearest rupee. */
export function amountForDays(feePaise: number, days: number): number {
  return days === DAYS_IN_FEE_MONTH
    ? feePaise
    : Math.round((feePaise * days) / (DAYS_IN_FEE_MONTH * 100)) * 100;
}

/** "₹3,000 x 25 / 30 = ₹2,500", or "(₹3,000 - ₹300) x 25 / 30 = ₹2,250" */
export function explainAmount(feePaise: number, days: number, discountPaise = 0): string {
  const amount = formatPaise(amountForDays(feePaise - discountPaise, days));
  const less = `${formatPaise(feePaise)} - ${formatPaise(discountPaise)}`;
  if (days === DAYS_IN_FEE_MONTH) {
    return discountPaise ? `${less} discount = ${amount}` : `${amount}, the full month`;
  }
  const fee = discountPaise ? `(${less} discount)` : formatPaise(feePaise);
  return `${fee} x ${days} / ${DAYS_IN_FEE_MONTH} = ${amount}`;
}

export interface MonthlyDiscount {
  amountPaise: number | null;
  percent: number | null;
  fromMonth: string;
  untilMonth: string | null;
}

/** What the discount takes off a full month, to the nearest rupee and never more than the fee. */
export function discountIn(month: string, feePaise: number, d: MonthlyDiscount | null): number {
  if (!d || month < d.fromMonth || (d.untilMonth && month > d.untilMonth)) return 0;
  const off = d.percent
    ? Math.round((feePaise * d.percent) / 10_000) * 100
    : d.amountPaise ?? 0;
  return Math.min(off, feePaise);
}

/** "10% off each month from January 2027 to March 2027" */
export function describeDiscount(d: MonthlyDiscount): string {
  const off = d.percent ? `${d.percent}%` : formatPaise(d.amountPaise ?? 0);
  const until = d.untilMonth ? ` to ${monthName(d.untilMonth)}` : "";
  return `${off} off each month from ${monthName(d.fromMonth)}${until}`;
}

/** One month's tuition charge. The discount comes off first, then the days are counted. */
export function chargeFor(month: string, joinedDay: string, feePaise: number, discountPaise = 0) {
  const days =
    month === joinedDay.slice(0, 7) ? daysCharged(Number(joinedDay.slice(8))) : DAYS_IN_FEE_MONTH;
  return {
    month,
    feePaise,
    discountPaise,
    days,
    amountPaise: amountForDays(feePaise - discountPaise, days),
  };
}

/** "2026-12" plus one is "2027-01". */
export function addMonths(month: string, count: number): string {
  const [year, m] = month.split("-").map(Number);
  const index = year * 12 + (m - 1) + count;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`;
}

/** Every month from the first to the last, both included. */
export function monthRange(first: string, last: string): string[] {
  const months: string[] = [];
  for (let m = first; m <= last; m = addMonths(m, 1)) months.push(m);
  return months;
}

/** "2026-12" becomes "December 2026". */
export function monthName(month: string): string {
  const [year, m] = month.split("-").map(Number);
  return new Date(Date.UTC(year, m - 1, 1)).toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** April of the school year that the month is in. */
export function schoolYearStart(month: string): string {
  const [year, m] = month.split("-").map(Number);
  return `${m >= 4 ? year : year - 1}-04`;
}

/** Tuition starts in the joining month, but not before this school year. */
export function firstChargeMonth(joinedDay: string, currentMonth: string): string {
  const joined = joinedDay.slice(0, 7);
  const earliest = schoolYearStart(currentMonth);
  return joined > earliest ? joined : earliest;
}

export const MAX_MONTHS_AHEAD = 4;

export interface MonthAmount {
  month: string;
  paise: number;
}

type Charge = { month: string; amountPaise: number };

/** What is left to pay for each month when money pays the oldest month first. */
export function unpaidParts(charges: Charge[], paidPaise: number): MonthAmount[] {
  let left = paidPaise;
  const unpaid: MonthAmount[] = [];
  for (const c of [...charges].sort((a, b) => a.month.localeCompare(b.month))) {
    const covered = Math.min(Math.max(left, 0), c.amountPaise);
    left -= covered;
    if (c.amountPaise > covered) unpaid.push({ month: c.month, paise: c.amountPaise - covered });
  }
  return unpaid;
}

/** The first months of the list that the money pays, the last one maybe in part. */
export function monthsPaidBy(unpaid: MonthAmount[], paise: number): MonthAmount[] {
  let left = paise;
  return unpaid.flatMap(({ month, paise: owed }) => {
    const part = Math.min(left, owed);
    left -= part;
    return part > 0 ? [{ month, paise: part }] : [];
  });
}

export const sumPaise = (months: MonthAmount[]) => months.reduce((sum, m) => sum + m.paise, 0);

export interface AdvanceOption {
  monthsAhead: number;
  /** The last month that would be paid. */
  through: string;
  /** What is due now and the months ahead, less anything already paid. */
  months: MonthAmount[];
  totalPaise: number;
}

/**
 * The ways a tuition student can pay ahead, up to four months after this one,
 * or from the joining month when that is later. Months already charged keep
 * their fee, and the others use today's.
 */
export function advanceOptions(input: {
  charges: Charge[];
  paidPaise: number;
  tuitionFrom: string;
  joinedDay: string;
  feePaise: number;
  discount: MonthlyDiscount | null;
  current: string;
}): AdvanceOption[] {
  const { charges, tuitionFrom, current } = input;
  const base = tuitionFrom > current ? addMonths(tuitionFrom, -1) : current;
  const have = new Set(charges.map((c) => c.month));
  const sumTo = (through: string) => {
    const added = monthRange(addMonths(base, 1), through)
      .filter((month) => !have.has(month))
      .map((month) =>
        chargeFor(
          month,
          input.joinedDay,
          input.feePaise,
          discountIn(month, input.feePaise, input.discount)
        )
      );
    return unpaidParts([...charges.filter((c) => c.month <= through), ...added], input.paidPaise);
  };
  const options: AdvanceOption[] = [];
  let before = sumPaise(sumTo(base));
  for (let n = 1; n <= MAX_MONTHS_AHEAD; n++) {
    const through = addMonths(base, n);
    const months = sumTo(through);
    const totalPaise = sumPaise(months);
    // A month that is already paid adds nothing to choose.
    if (totalPaise > before) options.push({ monthsAhead: n, through, months, totalPaise });
    before = totalPaise;
  }
  return options;
}

/** "3 months ahead, up to March 2027" */
export function aheadLabel(option: { monthsAhead: number; through: string }): string {
  const n = option.monthsAhead;
  return `${n} month${n === 1 ? "" : "s"} ahead, up to ${monthName(option.through)}`;
}
