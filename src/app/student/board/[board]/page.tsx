import Link from "next/link";
import { notFound } from "next/navigation";
import { Role } from "@prisma/client";
import { BookOpen, Lock } from "lucide-react";
import { PageHeader } from "@/components/ui/PageHeader";
import { requireRole } from "@/lib/auth";
import { BOARD_LABEL, parseBoard } from "@/lib/boards";
import { prisma } from "@/lib/db";
import { studentContentWhere, studentSubjects } from "@/lib/student-content";

export default async function StudentBoardPage({
  params,
}: {
  params: Promise<{ board: string }>;
}) {
  const user = await requireRole([Role.STUDENT]);
  const board = parseBoard((await params).board);
  if (!board) notFound();

  const sp = user.studentProfile;
  const where = studentContentWhere(user);
  const back = { href: "/student", label: "Back to Dashboard" };

  if (!sp || !where || sp.board !== board) {
    return (
      <div className="space-y-6">
        <PageHeader title={BOARD_LABEL[board]} back={back} />
        <div className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-700">
          <Lock className="mt-0.5 h-5 w-5 shrink-0 text-slate-400" />
          <p>
            This section is for {BOARD_LABEL[board]} students. If your board is wrong, please ask
            the school office to change it.
          </p>
        </div>
      </div>
    );
  }

  const subjects = studentSubjects(user);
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
        back={back}
      />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {subjects.map((s) => {
          const n = bookCount.get(s.id) ?? 0;
          return (
            <Link
              key={s.id}
              href={`/student/subjects/${s.id}`}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-indigo-400"
            >
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-100 text-indigo-700">
                <BookOpen className="h-5 w-5" />
              </div>
              <h2 className="mt-4 font-bold text-slate-900">{s.name}</h2>
              <p className="mt-1 text-xs text-slate-500">
                {n === 0 ? "Textbook coming soon" : `${n} textbook${n > 1 ? "s" : ""}`}
              </p>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
