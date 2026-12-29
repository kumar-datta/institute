import type { TeacherType } from "@prisma/client";

// Kept apart from teacher-scope.ts, which reads the database, so that pages in
// the browser can use these names too.
export const TEACHER_TYPE_LABEL: Record<TeacherType, string> = {
  HEADMASTER: "Headmaster",
  IN_CHARGE: "Class in-charge",
  SUBJECT_TEACHER: "Subject teacher",
  MENTOR: "Mentor",
  OTHER: "Other staff",
};

export const TEACHER_TYPE_HELP: Record<TeacherType, string> = {
  HEADMASTER: "Sees results for every class and can post announcements.",
  IN_CHARGE: "Sees results for one class and section, and can post announcements to it.",
  SUBJECT_TEACHER: "Sees results and manages books and lessons for the subjects assigned below.",
  MENTOR: "Sees only the students assigned to them, and writes progress notes.",
  OTHER: "Sees only their profile and announcements.",
};

export function parseTeacherType(raw: unknown): TeacherType | null {
  return typeof raw === "string" && Object.hasOwn(TEACHER_TYPE_LABEL, raw)
    ? (raw as TeacherType)
    : null;
}
