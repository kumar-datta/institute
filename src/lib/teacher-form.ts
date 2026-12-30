import type { TeacherType } from "@prisma/client";
import { prisma } from "./db";
import { text } from "./api";
import { parseTeacherType } from "./teacher-types";

interface Assignment {
  gradeId: string;
  sectionId: string;
  subjectId: string;
}

type Checked =
  | { ok: false; error: string }
  | {
      ok: true;
      role: {
        type: TeacherType;
        inChargeGradeId: string | null;
        inChargeSectionId: string | null;
      };
      assignments: Assignment[];
    };

/** Checks the parts of the teacher form that decide what the teacher may see. */
export async function checkTeacherRole(body: object): Promise<Checked> {
  const form = body as Record<string, unknown>;
  const type = parseTeacherType(form.type);
  if (!type) return { ok: false, error: "Choose what kind of teacher this is." };

  const rows = Array.isArray(form.assignments) ? form.assignments : [];
  const assignments = [
    ...new Map(
      rows.map((r) => {
        const a = {
          gradeId: text(r?.gradeId),
          sectionId: text(r?.sectionId),
          subjectId: text(r?.subjectId),
        };
        return [Object.values(a).join("|"), a] as const;
      })
    ).values(),
  ];
  const inChargeGradeId = type === "IN_CHARGE" ? text(form.inChargeGradeId) : "";
  const inChargeSectionId = type === "IN_CHARGE" ? text(form.inChargeSectionId) : "";
  if (type === "IN_CHARGE" && (!inChargeGradeId || !inChargeSectionId)) {
    return { ok: false, error: "Choose the class and section this teacher is in charge of." };
  }

  const gradeIds = new Set([...assignments.map((a) => a.gradeId), inChargeGradeId].filter(Boolean));
  const sectionIds = new Set(
    [...assignments.map((a) => a.sectionId), inChargeSectionId].filter(Boolean)
  );
  const [grades, sections, taught] = await Promise.all([
    prisma.grade.count({ where: { id: { in: [...gradeIds] }, isOffered: true } }),
    prisma.section.count({ where: { id: { in: [...sectionIds] } } }),
    prisma.gradeSubject.findMany({
      where: { gradeId: { in: [...gradeIds] }, grade: { isOffered: true } },
      select: { gradeId: true, subjectId: true },
    }),
  ]);
  if (
    assignments.some(
      (a) =>
        !a.sectionId ||
        !taught.some((t) => t.gradeId === a.gradeId && t.subjectId === a.subjectId)
    ) ||
    grades !== gradeIds.size ||
    sections !== sectionIds.size
  ) {
    return { ok: false, error: "Choose each class, section and subject from the lists." };
  }

  return {
    ok: true,
    role: {
      type,
      inChargeGradeId: inChargeGradeId || null,
      inChargeSectionId: inChargeSectionId || null,
    },
    assignments,
  };
}
