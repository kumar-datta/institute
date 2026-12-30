import type { SubmitReason } from "@prisma/client";
import { prisma } from "./db";
import { visibleResults, visibleStudents, Viewer } from "./teacher-scope";

/** How a test ended, in the office's words. */
export const SUBMIT_REASON: Record<SubmitReason, string> = {
  STUDENT: "Submitted",
  TIME: "Time ran out",
  TAB_SWITCH: "Left the page",
  EXIT_FULLSCREEN: "Left full screen",
};

const MARKED = { markingStatus: "DONE" as const };

export interface StudentSummary {
  id: string;
  name: string;
  loginId: string;
  gradeId: string;
  gradeName: string;
  gradeLevel: number;
  sectionName: string;
  tests: number;
  average: number | null;
}

/** Every student the viewer may see, with averages over the tests they may see. */
export async function studentSummaries(viewer: Viewer): Promise<StudentSummary[]> {
  const students = visibleStudents(viewer);
  const results = visibleResults(viewer);
  if (!students || !results) return [];

  const [rows, scores] = await Promise.all([
    prisma.user.findMany({
      where: { AND: [students, { status: "ACTIVE", studentProfile: { isNot: null } }] },
      select: {
        id: true,
        name: true,
        loginId: true,
        studentProfile: { select: { grade: true, section: true } },
      },
      orderBy: { name: "asc" },
    }),
    prisma.assessment.groupBy({
      by: ["studentId"],
      where: { AND: [results, MARKED] },
      _avg: { percentage: true },
      _count: { _all: true },
    }),
  ]);
  const scoreOf = new Map(scores.map((s) => [s.studentId, s]));

  return rows
    .map((r) => {
      const sp = r.studentProfile!;
      const score = scoreOf.get(r.id);
      return {
        id: r.id,
        name: r.name,
        loginId: r.loginId,
        gradeId: sp.grade.id,
        gradeName: sp.grade.name,
        gradeLevel: sp.grade.level,
        sectionName: sp.section.name,
        tests: score?._count._all ?? 0,
        average: score?._avg.percentage == null ? null : Math.round(score._avg.percentage),
      };
    })
    .sort((a, b) => a.gradeLevel - b.gradeLevel || a.name.localeCompare(b.name));
}

/** One student's tests, or null if the viewer may not see this student. */
export async function studentProgress(viewer: Viewer, studentId: string) {
  const students = visibleStudents(viewer);
  const results = visibleResults(viewer);
  if (!students || !results) return null;
  const student = await prisma.user.findFirst({
    where: { AND: [students, { id: studentId }] },
    select: {
      id: true,
      name: true,
      loginId: true,
      studentProfile: {
        select: {
          grade: true,
          section: true,
          mentor: { select: { user: { select: { name: true } } } },
        },
      },
    },
  });
  if (!student?.studentProfile) return null;
  const tests = await prisma.assessment.findMany({
    where: { AND: [results, { studentId, status: { in: ["SUBMITTED", "EXPIRED"] } }] },
    include: { subject: { select: { name: true } } },
    orderBy: { submittedAt: "desc" },
    take: 100,
  });
  return { student, profile: student.studentProfile, tests };
}
