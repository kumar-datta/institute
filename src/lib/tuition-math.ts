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

/** "₹3,000 x 25 / 30 = ₹2,500" */
export function explainAmount(feePaise: number, days: number): string {
  const amount = formatPaise(amountForDays(feePaise, days));
  return days === DAYS_IN_FEE_MONTH
    ? `${amount}, the full month`
    : `${formatPaise(feePaise)} x ${days} / ${DAYS_IN_FEE_MONTH} = ${amount}`;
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
