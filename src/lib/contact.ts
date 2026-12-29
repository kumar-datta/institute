/** Checks for contact details. No server code here, so forms can use it too. */

export function parseEmail(raw: unknown): string | null {
  const value = typeof raw === "string" ? raw.trim() : "";
  return value.length <= 254 && /^[^\s@<>",;:]+@[^\s@<>",;:]+\.[^\s@<>",;:.]{2,}$/.test(value)
    ? value
    : null;
}

/** Digits with the country code, or null. Ten digits are read as an Indian mobile number. */
export function parsePhone(raw: string): string | null {
  const value = raw.trim().replace(/[\s().-]/g, "");
  const indian = /^(?:\+?91|0)?([6-9]\d{9})$/.exec(value);
  if (indian) return `91${indian[1]}`;
  return /^\+(?!91)[1-9]\d{7,14}$/.test(value) ? value.slice(1) : null;
}
