import { Role } from "@prisma/client";
import { PrepareWizardClient } from "@/components/PrepareWizardClient";
import { dailyTestLimit, testsCreatedToday } from "@/lib/assessments";
import { requireRole } from "@/lib/auth";
import { BOARDS, parseBoard } from "@/lib/boards";
import { studentSubjects } from "@/lib/student-content";

export default async function StudentPreparePage({
  searchParams,
}: {
  searchParams: Promise<{ board?: string; subject?: string; lesson?: string }>;
}) {
  const user = await requireRole([Role.STUDENT]);
  const params = await searchParams;
  const board = parseBoard(params.board) ?? "STATE";
  const subjects = Object.fromEntries(
    BOARDS.map((b) => [b, studentSubjects(user, b).map((s) => ({ id: s.id, name: s.name }))])
  ) as Record<(typeof BOARDS)[number], { id: string; name: string }[]>;
  const own = subjects[board];
  const left = Math.max(0, dailyTestLimit() - (await testsCreatedToday(user.id)));

  return (
    <PrepareWizardClient
      subjects={subjects}
      gradeName={user.studentProfile?.grade.name ?? "your class"}
      initialSubjectId={own.find((s) => s.id === params.subject)?.id ?? own[0]?.id ?? ""}
      initialBoard={board}
      initialLessonId={params.lesson ?? "ALL"}
      testsLeft={left}
    />
  );
}
