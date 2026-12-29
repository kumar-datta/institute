/** Dates follow the clock in India, whatever time zone the server uses. */
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const TIME_ZONE = "Asia/Kolkata";

const pad = (n: number) => String(n).padStart(2, "0");

function istParts(date: Date) {
  const shifted = new Date(date.getTime() + IST_OFFSET_MS);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
  };
}

/** Midnight in India on the given calendar day. Out-of-range days roll over. */
export function istMidnight(year: number, month: number, day: number): Date {
  return new Date(Date.UTC(year, month - 1, day) - IST_OFFSET_MS);
}

export function startOfDay(date = new Date()): Date {
  const { year, month, day } = istParts(date);
  return istMidnight(year, month, day);
}

export function startOfMonth(date = new Date(), offset = 0): Date {
  const { year, month } = istParts(date);
  return istMidnight(year, month + offset, 1);
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 24 * 60 * 60 * 1000);
}

/** "2026-12-29", the format date inputs use. */
export function dayKey(date: Date): string {
  const { year, month, day } = istParts(date);
  return `${year}-${pad(month)}-${pad(day)}`;
}

/** "2026-12" */
export function monthKey(date: Date): string {
  return dayKey(date).slice(0, 7);
}

/** Reads "2026-12-29" as midnight in India. Returns null for a date that does not exist. */
export function parseDay(raw: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (!m) return null;
  const date = istMidnight(Number(m[1]), Number(m[2]), Number(m[3]));
  return dayKey(date) === raw ? date : null;
}

/** School years run April to March, so December 2026 is in "2026-27". */
export function academicYear(date = new Date()): string {
  const { year, month } = istParts(date);
  const start = month >= 4 ? year : year - 1;
  return `${start}-${pad((start + 1) % 100)}`;
}

export function formatDate(date: Date | string): string {
  return new Date(date).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: TIME_ZONE,
  });
}

export function formatDateTime(date: Date | string): string {
  return new Date(date).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: TIME_ZONE,
  });
}
