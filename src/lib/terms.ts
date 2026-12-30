/** A yearly fee paid in terms. No database here, so forms can use it too. */
import { formatPaise } from "./money";
import { addMonths, monthRange } from "./tuition-math";

export const MAX_TERMS = 10;
export const SPREADS = [10, 12] as const;
const DUE_DAY = 10;

/** One term as it is saved: when it is due, as "2026-06-10", and its amount. */
export interface Term {
  date: string;
  paise: number;
}

export interface TermPlanDetails {
  /** The months the terms are spread over, 10 or 12. */
  months: number;
  terms: Term[];
}

export type TermStatus = "PAID" | "PART" | "DUE" | "UPCOMING";

export interface TermState extends Term {
  /** 1 for the first term. */
  number: number;
  paidPaise: number;
  status: TermStatus;
}

export const TERM_STATUS: Record<TermStatus, string> = {
  PAID: "Paid",
  PART: "Part paid",
  DUE: "Due",
  UPCOMING: "Upcoming",
};

const total = (terms: Term[]) => terms.reduce((sum, t) => sum + t.paise, 0);

/** Whole rupees for each term. What does not divide goes on the first one. */
function split(paise: number, count: number): number[] {
  const each = Math.floor(paise / count / 100) * 100;
  return Array.from({ length: count }, (_, i) => (i === 0 ? paise - each * (count - 1) : each));
}

/** How many of the first terms are fully paid. Those never change. */
function paidTerms(terms: Term[], paidPaise: number): number {
  let left = paidPaise;
  let n = 0;
  while (n < terms.length && terms[n].paise > 0 && terms[n].paise <= left) left -= terms[n++].paise;
  return n;
}

/** Keeps the paid terms and shares the rest of the fee over the others. */
function amounts(paid: Term[], count: number, feePaise: number): number[] {
  const kept: number[] = [];
  let left = feePaise;
  for (const t of paid) {
    // A fee that is now lower than what was paid leaves credit, not a larger total.
    kept.push(Math.min(t.paise, left));
    left -= kept[kept.length - 1];
  }
  if (count > kept.length) return [...kept, ...split(left, count - kept.length)];
  kept[kept.length - 1] += left;
  return kept;
}

/** The same terms after the fee or discount changed. Dates and paid terms stay. */
export function refitTerms(terms: Term[], feePaise: number, paidPaise: number): Term[] {
  if (terms.length === 0 || total(terms) === feePaise) return terms;
  const paid = terms.slice(0, paidTerms(terms, paidPaise));
  const next = amounts(paid, terms.length, feePaise);
  return terms.map((t, i) => ({ date: t.date, paise: next[i] }));
}

export interface TermRequest {
  count: number;
  months: number;
  /** Due dates chosen by the admin, or null for the usual ones. */
  dates: string[] | null;
}

/** "2026-27" */
type SchoolYear = string;
const yearStart = (year: SchoolYear) => `${year.slice(0, 4)}-04`;

/**
 * Works out the terms of one school year. Terms already paid keep their date
 * and amount, and the rest are spread over the months that follow them.
 */
export function planTerms(input: {
  request: TermRequest;
  /** The yearly fee after any discount, or null while the class has no fee. */
  feePaise: number | null;
  paidPaise: number;
  existing: TermPlanDetails | null;
  year: SchoolYear;
  /** "2026-12-05", or "" when it is not known. */
  joinedDay: string;
}): { terms: Term[]; error: null } | { terms: null; error: string } {
  const { request, existing, year, joinedDay } = input;
  const { count, months } = request;
  const no = (error: string) => ({ terms: null, error });
  if (!Number.isInteger(count) || count < 1 || count > MAX_TERMS) {
    return no(`Choose from 1 to ${MAX_TERMS} terms.`);
  }
  if (!SPREADS.some((m) => m === months)) return no("Choose 10 or 12 months.");
  if (count === 1) return { terms: [], error: null };

  const old = existing?.terms ?? [];
  const paid = old.slice(0, paidTerms(old, input.paidPaise));
  if (paid.length > count || (paid.length === count && total(paid) !== input.feePaise)) {
    return no(`${paid.length} terms are already paid. Choose more terms than that.`);
  }

  if (paid.length > 0 && count > paid.length && input.paidPaise >= (input.feePaise ?? 0)) {
    return no("The yearly fee is already paid, so there is nothing left to split.");
  }

  const first = yearStart(year);
  const lastMonth = addMonths(first, 11);
  const joinedMonth = joinedDay.slice(0, 7);
  const start = joinedMonth > first ? joinedMonth : first;
  if (start > lastMonth) return no("The joining date is after this school year.");
  const end = [addMonths(start, months - 1), lastMonth].sort()[0];

  let dates = request.dates;
  if (!dates && existing && old.length === count && existing.months === months) {
    dates = old.map((t) => t.date);
  }
  if (!dates) {
    const from = paid.length ? addMonths(paid[paid.length - 1].date.slice(0, 7), 1) : start;
    const left = count - paid.length;
    const open = monthRange(from, end);
    if (left > open.length) {
      return no(
        `Only ${open.length} month${open.length === 1 ? " is" : "s are"} left in the school year for this student. Choose ${
          paid.length + open.length
        } terms or fewer${months === 10 ? ", or 12 months" : ""}.`
      );
    }
    dates = [
      ...paid.map((t) => t.date),
      ...Array.from({ length: left }, (_, k) => {
        const usual = `${open[Math.floor((k * open.length) / left)]}-${DUE_DAY}`;
        // Nothing is due before the student joins.
        return usual < joinedDay && usual.slice(0, 7) === joinedMonth ? joinedDay : usual;
      }),
    ];
  }

  if (dates.length !== count || dates.some((d) => !isDay(d))) {
    return no("Enter a due date for every term.");
  }
  if (paid.some((t, i) => t.date !== dates[i])) return no("The date of a paid term cannot change.");
  if (dates.some((d, i) => i > 0 && d <= dates[i - 1])) {
    return no("Each term must be due after the one before it.");
  }
  if (dates[0] < `${first}-01` || dates[count - 1] > `${lastMonth}-31`) {
    return no("Every due date must be inside this school year, 1 April to 31 March.");
  }
  const paise =
    old.length === count && total(old) === input.feePaise
      ? old.map((t) => t.paise)
      : amounts(paid, count, input.feePaise ?? 0);
  return { terms: dates.map((date, i) => ({ date, paise: paise[i] })), error: null };
}

function isDay(raw: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return false;
  const date = new Date(`${raw}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(raw);
}

/** Pays the oldest term first and says where each term stands today. */
export function termStates(terms: Term[], paidPaise: number, today: string): TermState[] {
  let left = Math.max(paidPaise, 0);
  return terms.map((t, i) => {
    const covered = Math.min(left, t.paise);
    left -= covered;
    const status: TermStatus =
      covered === t.paise ? "PAID" : covered > 0 ? "PART" : t.date <= today ? "DUE" : "UPCOMING";
    return { ...t, number: i + 1, paidPaise: covered, status };
  });
}

/** What is left of the terms that are due on or before the day. */
export function owedBy(terms: TermState[], day: string): number {
  return terms.reduce((sum, t) => sum + (t.date <= day ? t.paise - t.paidPaise : 0), 0);
}

/** A part of a payment, as kept with its receipt. */
export interface TermPart {
  term: number;
  of: number;
  paise: number;
}

/** The terms that the money pays, the last one maybe in part. */
export function termsPaidBy(terms: TermState[], paise: number): TermPart[] {
  let left = paise;
  return terms.flatMap((t) => {
    const part = Math.min(left, t.paise - t.paidPaise);
    left -= part;
    return part > 0 ? [{ term: t.number, of: terms.length, paise: part }] : [];
  });
}

/** "10 June 2026" */
export function dayName(day: string): string {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** "Term 1: ₹6,000, due 10 April 2026" for every term. */
export function termLines(terms: Term[]): string[] {
  return terms.map((t, i) => `Term ${i + 1}: ${formatPaise(t.paise)}, due ${dayName(t.date)}`);
}

/** The last day of the month that the day is in. */
export const monthEnd = (day: string) => `${day.slice(0, 7)}-31`;

