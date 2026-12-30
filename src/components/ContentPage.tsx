import { ContentManagerClient } from "./ContentManagerClient";
import { PageHeader } from "./ui/PageHeader";
import { sortSubjects } from "@/lib/boards";
import { prisma } from "@/lib/db";
import { manageableSubjects, Viewer } from "@/lib/teacher-scope";

/** Books and lessons, limited to the classes and subjects the viewer may change. */
export async function ContentPage({
  viewer,
  basePath,
  selected,
}: {
  viewer: Viewer;
  basePath: string;
  selected: { board?: string; grade?: string; subject?: string };
}) {
  const rows = await manageableSubjects(viewer);
  if (rows.length === 0) {
    return (
      <div className="space-y-6">
        <PageHeader title="Books and lessons" />
        <p className="rounded-panel border border-slate-300 bg-white p-6 text-sm text-slate-600">
          You have no classes and subjects to manage yet. Please ask the Admin to assign them.
        </p>
      </div>
    );
  }

  const board = selected.board === "CBSE" ? "CBSE" : "STATE";
  const onBoard = rows.filter((r) => r.board === board);
  const grades = [...new Map(onBoard.map((r) => [r.gradeId, r.grade])).values()];
  const grade = grades.find((g) => g.id === selected.grade) ?? grades[0];
  const subjects = sortSubjects(
    onBoard.filter((r) => r.gradeId === grade?.id).map((r) => r.subject)
  );
  const subject = subjects.find((s) => s.id === selected.subject) ?? subjects[0];

  const scope = { board, gradeId: grade?.id ?? "", subjectId: subject?.id ?? "" } as const;
  const [books, lessons] = await Promise.all([
    prisma.textbook.findMany({ where: scope, orderBy: { createdAt: "asc" } }),
    prisma.lesson.findMany({
      where: scope,
      orderBy: [{ textbookId: "asc" }, { lessonNumber: "asc" }],
    }),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Books and lessons"
        description="Add textbooks as public Google Drive links, and list the lessons in each one."
      />
      <ContentManagerClient
        key={`${scope.board}-${scope.gradeId}-${scope.subjectId}`}
        basePath={basePath}
        scope={scope}
        grades={grades.map((g) => ({ id: g.id, name: g.name }))}
        subjects={subjects.map((s) => ({ id: s.id, name: s.name }))}
        books={books.map((b) => ({
          id: b.id,
          title: b.title,
          source: b.source,
          location: b.location,
        }))}
        lessons={lessons.map((l) => ({
          id: l.id,
          title: l.title,
          lessonNumber: l.lessonNumber,
          summary: l.summary ?? "",
          textbookId: l.textbookId ?? "",
        }))}
      />
    </div>
  );
}
