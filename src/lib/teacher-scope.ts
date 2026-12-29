import type { Board, Prisma, TeacherType } from "@prisma/client";
import { prisma } from "./db";

/** The parts of a signed-in user that decide what they may see. */
export interface Viewer {
  id: string;
  role: "ADMIN" | "TEACHER" | "STUDENT";
  teacherProfile?: {
    id: string;
    type: TeacherType;
    inChargeGradeId: string | null;
    inChargeSectionId: string | null;
    assignments: { gradeId: string; sectionId: string; subjectId: string }[];
  } | null;
}

export const TEACHER_TYPE_LABEL: Record<TeacherType, string> = {
  HEADMASTER: "Headmaster",
  IN_CHARGE: "Class In-charge",
  SUBJECT_TEACHER: "Subject Teacher",
  MENTOR: "Mentor",
  OTHER: "Other Staff",
};

export function parseTeacherType(raw: unknown): TeacherType | null {
  return typeof raw === "string" && Object.hasOwn(TEACHER_TYPE_LABEL, raw)
    ? (raw as TeacherType)
    : null;
}

/** Which students the viewer may look up. Null means none. */
export function visibleStudents(viewer: Viewer): Prisma.UserWhereInput | null {
  const base = { role: "STUDENT" as const };
  if (viewer.role === "ADMIN") return base;
  const tp = viewer.teacherProfile;
  if (viewer.role !== "TEACHER" || !tp) return null;

  switch (tp.type) {
    case "HEADMASTER":
      return base;
    case "IN_CHARGE":
      return tp.inChargeGradeId && tp.inChargeSectionId
        ? {
            ...base,
            studentProfile: {
              gradeId: tp.inChargeGradeId,
              sectionId: tp.inChargeSectionId,
            },
          }
        : null;
    case "SUBJECT_TEACHER":
      return tp.assignments.length > 0
        ? {
            ...base,
            studentProfile: {
              OR: tp.assignments.map(({ gradeId, sectionId }) => ({ gradeId, sectionId })),
            },
          }
        : null;
    case "MENTOR":
      return { ...base, studentProfile: { mentorId: tp.id } };
    default:
      return null;
  }
}

/**
 * Which test results the viewer may see. A subject teacher sees only their own
 * subject in each class and section they teach. Null means none.
 */
export function visibleResults(viewer: Viewer): Prisma.AssessmentWhereInput | null {
  const students = visibleStudents(viewer);
  if (!students) return null;
  const tp = viewer.teacherProfile;
  if (viewer.role === "TEACHER" && tp?.type === "SUBJECT_TEACHER") {
    return {
      OR: tp.assignments.map(({ gradeId, sectionId, subjectId }) => ({
        subjectId,
        student: { studentProfile: { gradeId, sectionId } },
      })),
    };
  }
  return { student: students };
}

export function canSeeResults(viewer: Viewer): boolean {
  return visibleStudents(viewer) !== null;
}

/** Class and subject pairs whose books and lessons the viewer may change. */
export async function manageableSubjects(viewer: Viewer) {
  const tp = viewer.teacherProfile;
  if (
    viewer.role !== "ADMIN" &&
    !(viewer.role === "TEACHER" && tp?.type === "SUBJECT_TEACHER" && tp.assignments.length > 0)
  ) {
    return [];
  }
  return prisma.gradeSubject.findMany({
    where: {
      grade: { isOffered: true },
      ...(viewer.role === "ADMIN"
        ? {}
        : { OR: tp!.assignments.map(({ gradeId, subjectId }) => ({ gradeId, subjectId })) }),
    },
    include: { grade: true, subject: true },
    orderBy: [{ grade: { level: "asc" } }, { subject: { name: "asc" } }],
  });
}

export async function canManageContent(
  viewer: Viewer,
  scope: { board: Board; gradeId: string; subjectId: string }
): Promise<boolean> {
  const rows = await manageableSubjects(viewer);
  return rows.some(
    (r) =>
      r.board === scope.board &&
      r.gradeId === scope.gradeId &&
      r.subjectId === scope.subjectId
  );
}

export function canWriteNotes(viewer: Viewer): boolean {
  return viewer.role === "TEACHER" && viewer.teacherProfile?.type === "MENTOR";
}

/**
 * Where the viewer may post announcements: everywhere, one class, or nowhere.
 */
export function announcementScope(
  viewer: Viewer
): "ALL" | { gradeId: string; sectionId: string } | null {
  if (viewer.role === "ADMIN") return "ALL";
  const tp = viewer.teacherProfile;
  if (viewer.role !== "TEACHER" || !tp) return null;
  if (tp.type === "HEADMASTER") return "ALL";
  if (tp.type === "IN_CHARGE" && tp.inChargeGradeId && tp.inChargeSectionId) {
    return { gradeId: tp.inChargeGradeId, sectionId: tp.inChargeSectionId };
  }
  return null;
}
