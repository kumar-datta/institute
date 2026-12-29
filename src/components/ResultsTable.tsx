"use client";

import { useState } from "react";
import Link from "next/link";
import type { StudentSummary } from "@/lib/results";
import { BOARD_LABEL } from "@/lib/boards";

export function ResultsTable({
  students,
  basePath,
}: {
  students: StudentSummary[];
  basePath: string;
}) {
  const [gradeId, setGradeId] = useState("");
  const [search, setSearch] = useState("");
  const grades = [...new Map(students.map((s) => [s.gradeId, s.gradeName])).entries()];
  const q = search.trim().toLowerCase();
  const shown = students.filter(
    (s) =>
      (!gradeId || s.gradeId === gradeId) &&
      (!q || s.name.toLowerCase().includes(q) || s.loginId.toLowerCase().includes(q))
  );

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
      <div className="flex flex-wrap gap-3 border-b border-slate-200 p-4">
        <input
          type="search"
          aria-label="Search students"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search name or ID"
          className="min-w-48 flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm"
        />
        <select
          aria-label="Class"
          value={gradeId}
          onChange={(e) => setGradeId(e.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="">All classes</option>
          {grades.map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </div>
      <div className="overflow-x-auto">
        <table className="min-w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs text-slate-500">
            <tr>
              <th className="px-4 py-3 font-semibold">Student</th>
              <th className="px-4 py-3 font-semibold">Class</th>
              <th className="px-4 py-3 font-semibold">Board</th>
              <th className="px-4 py-3 text-right font-semibold">Tests</th>
              <th className="px-4 py-3 text-right font-semibold">Average</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 tabular-nums">
            {shown.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                  No students to show.
                </td>
              </tr>
            )}
            {shown.map((s) => (
              <tr key={s.id}>
                <td className="px-4 py-3">
                  <Link
                    href={`${basePath}/${s.id}`}
                    className="font-semibold text-indigo-700 hover:text-indigo-800"
                  >
                    {s.name}
                  </Link>
                  <div className="font-mono text-xs text-slate-500">{s.loginId}</div>
                </td>
                <td className="whitespace-nowrap px-4 py-3">
                  {s.gradeName} {s.sectionName}
                </td>
                <td className="whitespace-nowrap px-4 py-3">{BOARD_LABEL[s.board]}</td>
                <td className="px-4 py-3 text-right">{s.tests}</td>
                <td className="px-4 py-3 text-right font-semibold text-slate-900">
                  {s.average === null ? "—" : `${s.average}%`}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
