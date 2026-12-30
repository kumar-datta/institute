import Link from "next/link";
import { notFound } from "next/navigation";
import { Role } from "@prisma/client";
import { LinkCard } from "@/components/ui/LinkCard";
import { PageHeader } from "@/components/ui/PageHeader";
import { requireRole } from "@/lib/auth";
import { BOARD_LABEL, parseBoard } from "@/lib/boards";
import { prisma } from "@/lib/db";
import { studentContentWhere, studentSubjects } from "@/lib/student-content";
import { primaryButton } from "@/components/ui/styles";

export default async function StudentBoardPage({
  params,
}: {
  params: Promise<{ board: string }>;
}) {
  const user = await requireRole([Role.STUDENT]);
  const board = parseBoard((await params).board);
  if (!board) notFound();

  const sp = user.studentProfile;
  const where = studentContentWhere(user, board);

  if (!sp || !where) notFound();

  const subjects = studentSubjects(user, board);
  const counts = await prisma.textbook.groupBy({
    by: ["subjectId"],
    where,
    _count: { _all: true },
  });
  const bookCount = new Map(counts.map((c) => [c.subjectId, c._count._all]));

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${BOARD_LABEL[board]} subjects`}
        description={`${sp.grade.name}. Choose a subject to open its textbooks and lessons.`}
        back={{ href: "/student", label: "Back to Dashboard" }}
      >
        <Link
          href={`/student/prepare?board=${board.toLowerCase()}`}
          className={primaryButton}
        >
          Take a test
        </Link>
      </PageHeader>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {subjects.map((s) => {
          const n = bookCount.get(s.id) ?? 0;
          return (
            <LinkCard
              key={s.id}
              href={`/student/subjects/${s.id}?board=${board.toLowerCase()}`}
              title={s.name}
              description={n === 0 ? "Textbook coming soon" : `${n} textbook${n > 1 ? "s" : ""}`}
            />
          );
        })}
      </div>
    </div>
  );
}
