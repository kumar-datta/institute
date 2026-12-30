import Link from "next/link";
import { Role } from "@prisma/client";
import { CATEGORY_LABEL } from "@/components/test/TestHeading";
import { ScoreTrend } from "@/components/ui/Charts";
import { PageHeader } from "@/components/ui/PageHeader";
import { closeExpiredTests } from "@/lib/assessments";
import { requireRole } from "@/lib/auth";
import { BOARD_LABEL } from "@/lib/boards";
import { prisma } from "@/lib/db";
import { formatDate, formatDateTime } from "@/lib/time";

const TREND_TESTS = 20;

export default async function StudentHistoryPage() {
  const user = await requireRole([Role.STUDENT]);
  await closeExpiredTests(user.id);

  const tests = await prisma.assessment.findMany({
    where: { studentId: user.id },
    include: { subject: { select: { name: true } } },
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  const marked = tests
    .filter((t) => t.markingStatus === "DONE")
    .slice(0, TREND_TESTS)
    .reverse();

  return (
    <div className="space-y-6">
      <PageHeader title="My results" back={{ href: "/student", label: "Back to Dashboard" }}>
        <Link
          href="/student/prepare"
          className="inline-flex items-center justify-center rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          Take a new test
        </Link>
      </PageHeader>

      {marked.length >= 2 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <h2 className="mb-5 text-base font-bold text-slate-900">
            Scores in your last {marked.length} tests
          </h2>
          <ScoreTrend
            title="Your test scores over time"
            points={marked.map((t) => ({
              label: formatDate(t.submittedAt ?? t.createdAt).replace(/ \d{4}$/, ""),
              detail: `${t.subject.name}, ${formatDate(t.submittedAt ?? t.createdAt)}`,
              value: t.percentage,
              display: `${t.percentage}%`,
            }))}
          />
        </section>
      )}

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50 text-left text-xs font-semibold text-slate-500">
            <tr>
              <th className="px-4 py-3">Date</th>
              <th className="px-4 py-3">Board</th>
              <th className="px-4 py-3">Subject</th>
              <th className="px-4 py-3">Lesson</th>
              <th className="px-4 py-3">Type</th>
              <th className="px-4 py-3">Score</th>
              <th className="px-4 py-3">
                <span className="sr-only">Open</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {tests.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                  You have not taken a test yet.
                </td>
              </tr>
            )}
            {tests.map((t) => (
              <tr key={t.id}>
                <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-500">
                  {formatDateTime(t.submittedAt ?? t.createdAt)}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-slate-600">{BOARD_LABEL[t.board]}</td>
                <td className="px-4 py-3 font-semibold text-slate-900">{t.subject.name}</td>
                <td className="px-4 py-3 text-slate-600">
                  {t.lessonLabel}
                  {t.topicFilter && ` (${t.topicFilter})`}
                </td>
                <td className="px-4 py-3 text-slate-600">{CATEGORY_LABEL[t.category]}</td>
                <td className="whitespace-nowrap px-4 py-3 font-semibold text-slate-900">
                  {t.markingStatus === "DONE"
                    ? `${t.percentage}%`
                    : t.status === "READY"
                    ? "Not started"
                    : t.status === "IN_PROGRESS"
                    ? "In progress"
                    : "Marking pending"}
                </td>
                <td className="px-4 py-3 text-right">
                  <Link
                    href={`/student/assessments/${t.id}`}
                    className="whitespace-nowrap text-xs font-semibold text-indigo-600 hover:text-indigo-700"
                  >
                    {t.status === "READY"
                      ? "Start"
                      : t.status === "IN_PROGRESS"
                      ? "Continue"
                      : "See result"}
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
