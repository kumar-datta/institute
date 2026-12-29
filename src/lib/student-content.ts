import type { getCurrentUser } from "./auth";
import { sortSubjects } from "./boards";

type SignedInUser = NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>;

/** The subjects for the student's own class and board. */
export function studentSubjects(user: SignedInUser) {
  const sp = user.studentProfile;
  if (!sp) return [];
  return sortSubjects(
    sp.grade.subjects.filter((gs) => gs.board === sp.board).map((gs) => gs.subject)
  );
}

/** The only books and lessons a student may open: own class, own board. */
export function studentContentWhere(user: SignedInUser) {
  const sp = user.studentProfile;
  return sp ? { gradeId: sp.gradeId, board: sp.board } : null;
}
