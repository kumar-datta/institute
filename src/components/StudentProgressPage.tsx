import { notFound } from "next/navigation";
import { closeExpiredTests } from "@/lib/assessments";
import { BOARD_LABEL } from "@/lib/boards";
import { prisma } from "@/lib/db";
import { studentProgress } from "@/lib/results";
import { canReadNotes, canWriteNotes, Viewer } from "@/lib/teacher-scope";
import { formatDate } from "@/lib/time";
import { NoteForm } from "./NoteForm";
import { CATEGORY_LABEL } from "./test/TestHeading";
import { ScoreTrend } from "./ui/Charts";
import { PageHeader } from "./ui/PageHeader";

const REASON = { STUDENT: "Submitted", TIME: "Time ran out", TAB_SWITCH: "Left the page", EXIT_FULLSCREEN: "Left full screen" } as const;
const TREND_TESTS = 20;

export async function StudentProgressPage({
  viewer,
  studentId,
  basePath,
}: {
  viewer: Viewer;
  studentId: string;
  basePath: string;
}) {
  await closeExpiredTests(studentId);
  const found = await studentProgress(viewer, studentId);
  if (!found) notFound();
  const { student, profile, tests } = found;
  const notes = canReadNotes(viewer)
    ? await prisma.progressNote.findMany({
        where: { studentId },
        include: { author: { select: { name: true } } },
        orderBy: { createdAt: "desc" },
      })
    : null;

  const marked = tests.filter((t) => t.markingStatus === "DONE");
  const subjects = [...new Set(marked.map((t) => t.subject.name))].sort().map((name) => {
    const own = marked.filter((t) => t.subject.name === name);
    return {
      name,
      tests: own.length,
      average: Math.round(own.reduce((sum, t) => sum + t.percentage, 0) / own.length),
    };
  });
  const trend = marked.slice(0, TREND_TESTS).reverse();

  return (
    <div className="space-y-6">
      <PageHeader
        title={student.name}
        description={`${student.loginId}, ${profile.grade.name} ${profile.section.name}${
          profile.mentor ? `, mentor ${profile.mentor.user.name}` : ""
        }`}
        back={{ href: basePath, label: "All results" }}
      />

      {subjects.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {subjects.map((s) => (
            <div key={s.name} className="rounded-panel border border-slate-300 bg-white p-5">
              <div className="text-sm text-slate-600">{s.name}</div>
              <div className="mt-1 text-2xl font-bold text-slate-900">{s.average}%</div>
              <div className="text-xs text-slate-600">
                {s.tests} test{s.tests === 1 ? "" : "s"}
              </div>
            </div>
          ))}
        </div>
      )}

      {trend.length >= 2 && (
        <section className="rounded-panel border border-slate-300 bg-white p-6">
          <h2 className="mb-5 text-lg font-semibold text-navy-800">
            Scores in the last {trend.length} tests
          </h2>
          <ScoreTrend
            title={`${student.name}'s test scores over time`}
            points={trend.map((t) => ({
              label: formatDate(t.submittedAt!).replace(/ \d{4}$/, ""),
              detail: `${t.subject.name}, ${formatDate(t.submittedAt!)}`,
              value: t.percentage,
              display: `${t.percentage}%`,
            }))}
          />
        </section>
      )}

      <section className="overflow-x-auto rounded-panel border border-slate-300 bg-white">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-slate-300 bg-navy-50 text-xs text-navy-800">
            <tr>
              <th className="px-4 py-3 font-semibold">Date</th>
              <th className="px-4 py-3 font-semibold">Board</th>
              <th className="px-4 py-3 font-semibold">Subject</th>
              <th className="px-4 py-3 font-semibold">Lesson</th>
              <th className="px-4 py-3 font-semibold">Type</th>
              <th className="px-4 py-3 font-semibold">How it ended</th>
              <th className="px-4 py-3 text-right font-semibold">Score</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 tabular-nums">
            {tests.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-slate-600">
                  No tests taken yet.
                </td>
              </tr>
            )}
            {tests.map((t) => (
              <tr key={t.id}>
                <td className="whitespace-nowrap px-4 py-3">{formatDate(t.submittedAt!)}</td>
                <td className="whitespace-nowrap px-4 py-3">{BOARD_LABEL[t.board]}</td>
                <td className="px-4 py-3 font-semibold text-slate-900">{t.subject.name}</td>
                <td className="px-4 py-3">{t.lessonLabel}</td>
                <td className="px-4 py-3">{CATEGORY_LABEL[t.category]}</td>
                <td className="px-4 py-3">{t.submitReason ? REASON[t.submitReason] : "—"}</td>
                <td className="whitespace-nowrap px-4 py-3 text-right font-semibold">
                  {t.markingStatus === "DONE" ? `${t.percentage}%` : "Marking pending"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {notes && (
        <section className="space-y-4 rounded-panel border border-slate-300 bg-white p-6">
          <h2 className="text-lg font-semibold text-navy-800">Progress notes</h2>
          {canWriteNotes(viewer) && <NoteForm studentId={studentId} />}
          {notes.length === 0 ? (
            <p className="text-sm text-slate-600">No notes yet.</p>
          ) : (
            <ul className="divide-y divide-slate-200">
              {notes.map((n) => (
                <li key={n.id} className="py-3 text-sm">
                  <p className="whitespace-pre-wrap break-words text-slate-800">{n.text}</p>
                  <p className="mt-1 text-xs text-slate-600">
                    {n.author.name}, {formatDate(n.createdAt)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
