import Link from "next/link";
import { Role } from "@prisma/client";
import { ArrowLeft, History } from "lucide-react";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/auth";

export default async function StudentHistoryPage() {
  const user = await requireRole([Role.STUDENT]);

  const assessments = await prisma.assessment.findMany({
    where: { studentId: user.id },
    include: {
      subject: { select: { name: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link
            href="/student"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Dashboard
          </Link>
          <div className="mt-2 flex items-center gap-2">
            <History className="h-6 w-6 text-indigo-600" />
            <h1 className="text-2xl font-bold text-slate-900">
              Assessment History
            </h1>
          </div>
          <p className="text-sm text-slate-600">
            Review past attempts, scores, and AI performance reports.
          </p>
        </div>
        <Link
          href="/student/prepare"
          className="inline-flex items-center justify-center rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          Start New Assessment
        </Link>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
            <tr>
              <th className="px-4 py-3">Date</th>
              <th className="px-4 py-3">Subject</th>
              <th className="px-4 py-3">Lesson / Topic</th>
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3">Score</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {assessments.length === 0 ? (
              <tr>
                <td
                  colSpan={7}
                  className="px-4 py-8 text-center text-sm text-slate-500"
                >
                  No assessments completed yet. Start your first practice test!
                </td>
              </tr>
            ) : (
              assessments.map((a) => (
                <tr key={a.id} className="hover:bg-slate-50/60">
                  <td className="px-4 py-3 text-xs text-slate-500">
                    {new Date(a.createdAt).toLocaleString()}
                  </td>
                  <td className="px-4 py-3 font-semibold text-slate-900">
                    {a.subject.name}
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    <div>{a.lessonLabel}</div>
                    {a.topicFilter && (
                      <div className="text-xs text-indigo-600">
                        Topic: {a.topicFilter}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
                      {a.category}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-semibold text-slate-900">
                    {a.status === "IN_PROGRESS"
                      ? "—"
                      : `${a.totalScore}/${a.maxScore} (${a.percentage}%)`}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        a.status === "IN_PROGRESS"
                          ? "bg-amber-50 text-amber-700"
                          : "bg-emerald-50 text-emerald-700"
                      }`}
                    >
                      {a.status.replace("_", " ")}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Link
                      href={`/student/assessments/${a.id}`}
                      className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
                    >
                      {a.status === "IN_PROGRESS" ? "Resume →" : "View Report →"}
                    </Link>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
