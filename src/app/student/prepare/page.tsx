import { Role } from "@prisma/client";
import { PrepareWizardClient } from "@/components/PrepareWizardClient";
import { dailyTestLimit, testsCreatedToday } from "@/lib/assessments";
import { requireRole } from "@/lib/auth";
import { studentSubjects } from "@/lib/student-content";

export default async function StudentPreparePage({
  searchParams,
}: {
  searchParams: Promise<{ subject?: string; lesson?: string }>;
}) {
  const user = await requireRole([Role.STUDENT]);
  const { subject, lesson } = await searchParams;
  const subjects = studentSubjects(user).map((s) => ({ id: s.id, name: s.name }));
  const left = Math.max(0, dailyTestLimit() - (await testsCreatedToday(user.id)));

  return (
    <PrepareWizardClient
      subjects={subjects}
      gradeName={user.studentProfile?.grade.name ?? "your class"}
      initialSubjectId={subjects.find((s) => s.id === subject)?.id ?? subjects[0]?.id ?? ""}
      initialLessonId={lesson ?? "ALL"}
      testsLeft={left}
    />
  );
}
