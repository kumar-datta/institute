import { Prisma } from "@prisma/client";
import { FeeChangeError, feesIn } from "./fees";
import { formatPaise } from "./money";
import { planTerms, refitTerms, Term, termLines, TermRequest } from "./terms";
import { academicYear } from "./time";

type Tx = Prisma.TransactionClient;

export interface TermsInput extends TermRequest {
  /** The amounts the admin saw, so nothing else is ever saved. */
  expected: number[];
}

/** Reads the terms part of a form. Null means it was not sent, "INVALID" that it makes no sense. */
export function readTerms(raw: unknown): TermsInput | null | "INVALID" {
  if (raw === undefined || raw === null) return null;
  if (typeof raw !== "object") return "INVALID";
  const { count, months, dates, expected } = raw as Record<string, unknown>;
  const isList = (v: unknown, type: string): boolean =>
    Array.isArray(v) && v.length <= 12 && v.every((x) => typeof x === type);
  if (typeof count !== "number" || typeof months !== "number") return "INVALID";
  if (dates !== null && !isList(dates, "string")) return "INVALID";
  if (!isList(expected, "number")) return "INVALID";
  return { count, months, dates: dates as string[] | null, expected: expected as number[] };
}

/** Saves how one full-time student pays the yearly fee. Returns the change, or null if none. */
export async function saveTerms(
  tx: Tx,
  studentId: string,
  input: TermsInput
): Promise<{ from: string[]; to: string[] } | null> {
  const [fees] = await feesIn(tx, { id: studentId });
  if (!fees) throw new FeeChangeError("Student not found.");
  if (fees.courseType !== "FULL_TIME") {
    throw new FeeChangeError("Terms are for the yearly fee of full-time students.");
  }
  const year = academicYear();
  const plan = planTerms({
    request: input,
    feePaise: fees.planPaise === null ? null : Math.max(fees.planPaise - fees.discountPaise, 0),
    paidPaise: fees.yearlyPaidPaise,
    existing: fees.termPlan,
    year,
    joinedDay: fees.joinedDay,
  });
  if (plan.error !== null) throw new FeeChangeError(plan.error);
  if (plan.terms.map((t) => t.paise).join() !== input.expected.join()) {
    throw new FeeChangeError("The fee or the payments have changed. Check the terms and save again.");
  }
  const before = fees.termPlan;
  const terms = JSON.stringify(plan.terms);
  if (plan.terms.length === 0) {
    if (!before) return null;
    await tx.termPlan.deleteMany({ where: { studentId, academicYear: year } });
  } else {
    if (before && before.months === input.months && JSON.stringify(before.terms) === terms) {
      return null;
    }
    await tx.termPlan.upsert({
      where: { studentId_academicYear: { studentId, academicYear: year } },
      update: { months: input.months, terms },
      create: { studentId, academicYear: year, months: input.months, terms },
    });
  }
  const words = (list: Term[]) => (list.length ? termLines(list) : ["All at once"]);
  return { from: words(before?.terms ?? []), to: words(plan.terms) };
}

/** Saves the unpaid terms again after the yearly fee or a discount changed. */
export async function saveRefittedTerms(tx: Tx, who: Prisma.UserWhereInput) {
  const year = academicYear();
  // Reading the fees already fits the terms to the new amount.
  for (const f of await feesIn(tx, { ...who, termPlans: { some: { academicYear: year } } })) {
    if (!f.termPlan || f.planPaise === null) continue;
    await tx.termPlan.update({
      where: { studentId_academicYear: { studentId: f.id, academicYear: year } },
      data: { terms: JSON.stringify(f.termPlan.terms) },
    });
  }
}

const STUDENTS_LISTED = 6;

/** Says what a new yearly fee or discount does to the terms and to money already paid. */
export async function describeTermChanges(
  db: Tx,
  who: Prisma.UserWhereInput,
  change: { planPaise?: number; discountPaise?: number }
): Promise<string[]> {
  const lines: string[] = [];
  const students = await feesIn(db, who);
  const wholeClass = change.planPaise !== undefined;
  for (const f of students) {
    if (f.courseType !== "FULL_TIME") continue;
    const plan = change.planPaise ?? f.planPaise ?? 0;
    const fee = Math.max(plan - (change.discountPaise ?? f.discountPaise), 0);
    const name = wholeClass ? `${f.name}: ` : "";
    if (f.termPlan) {
      const terms = refitTerms(f.termPlan.terms, fee, f.yearlyPaidPaise);
      if (terms !== f.termPlan.terms) {
        lines.push(
          name
            ? `${name}${terms.map((t) => formatPaise(t.paise)).join(", ")}`
            : `The terms become ${terms.map((t) => formatPaise(t.paise)).join(", ")}. Paid terms do not change.`
        );
      }
    }
    if (f.yearlyPaidPaise > fee) {
      lines.push(`${name}${formatPaise(f.yearlyPaidPaise - fee)} was paid beyond this and is shown as credit.`);
    }
  }
  if (wholeClass && lines.length > 0) {
    const more = lines.length - STUDENTS_LISTED;
    return [
      "This also changes, for terms not paid yet:",
      ...lines.slice(0, STUDENTS_LISTED),
      ...(more > 0 ? [`and ${more} more`] : []),
    ];
  }
  return lines;
}
