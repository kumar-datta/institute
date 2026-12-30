import type { Board } from "@prisma/client";

export const BOARDS: Board[] = ["CBSE", "STATE"];

export const BOARD_LABEL: Record<Board, string> = {
  CBSE: "CBSE",
  STATE: "State Board",
};

export function parseBoard(raw: unknown): Board | null {
  const value = typeof raw === "string" ? raw.trim().toUpperCase() : "";
  return value === "CBSE" || value === "STATE" ? value : null;
}

const SUBJECT_ORDER = ["TEL", "ENG", "HIN", "MATH", "SCI", "PHY", "BIO", "SOC"];

/** Puts subjects in the order schools list them, with any others at the end. */
export function sortSubjects<T extends { code: string | null; name: string }>(subjects: T[]): T[] {
  const rank = (s: T) => {
    const i = SUBJECT_ORDER.indexOf(s.code ?? "");
    return i < 0 ? SUBJECT_ORDER.length : i;
  };
  return [...subjects].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
}
