import type { Board } from "@prisma/client";
import type { getCurrentUser } from "./auth";
import { BOARDS, sortSubjects } from "./boards";

type SignedInUser = NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>;

/** The subjects of the student's own class on one board. Both boards are open to everyone. */
export function studentSubjects(user: SignedInUser, board: Board) {
  const sp = user.studentProfile;
  if (!sp) return [];
  return sortSubjects(
    sp.grade.subjects.filter((gs) => gs.board === board).map((gs) => gs.subject)
  );
}

/** The only books and lessons a student may open: those of their own class. */
export function studentContentWhere(user: SignedInUser, board?: Board) {
  const sp = user.studentProfile;
  return sp ? { gradeId: sp.gradeId, board: board ?? { in: BOARDS } } : null;
}
