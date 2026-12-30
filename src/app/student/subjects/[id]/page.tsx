import Link from "next/link";
import { notFound } from "next/navigation";
import { Role } from "@prisma/client";
import { BookOpen, ClipboardList } from "lucide-react";
import { PageHeader } from "@/components/ui/PageHeader";
import { requireRole } from "@/lib/auth";
import { BOARD_LABEL, parseBoard } from "@/lib/boards";
import { prisma } from "@/lib/db";
import { studentContentWhere, studentSubjects } from "@/lib/student-content";
import { primaryButton } from "@/components/ui/styles";

export default async function StudentSubjectPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ board?: string }>;
}) {
  const user = await requireRole([Role.STUDENT]);
  const { id } = await params;
  const board = parseBoard((await searchParams).board) ?? "STATE";
  const sp = user.studentProfile;
  const where = studentContentWhere(user, board);
  const subject = studentSubjects(user, board).find((s) => s.id === id);
  if (!sp || !where || !subject) notFound();

  const [books, lessons] = await Promise.all([
    prisma.textbook.findMany({
      where: { ...where, subjectId: id },
      orderBy: { createdAt: "asc" },
    }),
    prisma.lesson.findMany({
      where: { ...where, subjectId: id },
      orderBy: { lessonNumber: "asc" },
    }),
  ]);

  const groups = [
    ...books.map((book) => ({
      key: book.id,
      title: book.title,
      bookId: book.id as string | null,
      lessons: lessons.filter((l) => l.textbookId === book.id),
    })),
    {
      key: "other",
      title: "Lessons",
      bookId: null,
      lessons: lessons.filter((l) => !l.textbookId),
    },
  ].filter((g) => g.bookId || g.lessons.length > 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title={subject.name}
        description={`${sp.grade.name}, ${BOARD_LABEL[board]}`}
        back={{ href: `/student/board/${board.toLowerCase()}`, label: "Back to subjects" }}
      />

      {books.length === 0 && (
        <div className="rounded-panel border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-600">
          Textbook coming soon
        </div>
      )}

      {groups.map((group) => (
        <section key={group.key} className="rounded-panel border border-slate-300 bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold text-navy-800">{group.title}</h2>
            {group.bookId && (
              <Link
                href={`/student/books/${group.bookId}`}
                className={primaryButton}
              >
                <BookOpen className="h-4 w-4" />
                Read textbook
              </Link>
            )}
          </div>
          {group.lessons.length > 0 && (
            <ol className="mt-4 divide-y divide-slate-200">
              {group.lessons.map((l) => (
                <li
                  key={l.id}
                  className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <div className="text-sm font-semibold text-slate-900">
                      {l.lessonNumber}. {l.title}
                    </div>
                    {l.summary && <p className="mt-0.5 text-xs text-slate-600">{l.summary}</p>}
                  </div>
                  <Link
                    href={`/student/prepare?board=${board.toLowerCase()}&subject=${id}&lesson=${l.id}`}
                    className="inline-flex shrink-0 items-center gap-1.5 text-xs font-semibold text-navy-600 hover:text-navy-700"
                  >
                    <ClipboardList className="h-3.5 w-3.5" />
                    Take a test
                  </Link>
                </li>
              ))}
            </ol>
          )}
        </section>
      ))}
    </div>
  );
}
