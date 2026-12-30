import Link from "next/link";
import { Role, UserStatus } from "@prisma/client";
import {
  UserPlus,
  KeyRound,
  Activity,
} from "lucide-react";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { closeExpiredTests } from "@/lib/assessments";
import { ClassFees } from "@/components/ClassFees";
import { classFees } from "@/lib/class-fees";
import { ColumnChart } from "@/components/ui/Charts";
import {
  averageScores,
  collections,
  CourseFilter,
  PaidFilter,
  parseCourseFilter,
  parsePaidFilter,
  parseRange,
  pendingDues,
  Range,
  studentsNeedingHelp,
} from "@/lib/dashboard";
import { formatPaise } from "@/lib/money";
import { academicYear, formatDateTime } from "@/lib/time";

const RANGES: [Range, string][] = [
  ["today", "Today"],
  ["month", "This month"],
  ["overall", "Overall"],
];

const COURSES: [CourseFilter, string][] = [
  ["all", "All courses"],
  ["full", "Full-time"],
  ["tuition", "Tuition"],
];

const WAYS_PAID: [PaidFilter, string][] = [
  ["all", "Together"],
  ["offline", "Offline"],
  ["online", "Online"],
];

const CHART_TITLE: Record<Range, string> = {
  today: "Collected each day, last 14 days",
  month: "Collected each day this month",
  overall: "Collected each month",
};

export default async function AdminDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string; course?: string; paid?: string }>;
}) {
  const user = await requireRole([Role.ADMIN]);
  const params = await searchParams;
  const range = parseRange(params.range);
  const course = parseCourseFilter(params.course);
  const paid = parsePaidFilter(params.paid);
  const link = (change: { range?: Range; course?: CourseFilter; paid?: PaidFilter }) =>
    `/admin?${new URLSearchParams({ range, course, paid, ...change })}`;
  await closeExpiredTests();

  const [
    totalStudents,
    totalTeachers,
    recentUsers,
    recentLogs,
    demoAccounts,
    money,
    dues,
    scores,
    needHelp,
    fees,
  ] = await Promise.all([
    prisma.user.count({
      where: { role: Role.STUDENT, status: UserStatus.ACTIVE },
    }),
    prisma.user.count({
      where: { role: Role.TEACHER, status: UserStatus.ACTIVE },
    }),
    prisma.user.findMany({
      where: { role: { in: [Role.TEACHER, Role.STUDENT] } },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: {
        id: true,
        name: true,
        loginId: true,
        role: true,
        status: true,
        createdAt: true,
      },
    }),
    prisma.auditLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 8,
      include: {
        actor: { select: { name: true, loginId: true } },
        target: { select: { name: true, loginId: true } },
      },
    }),
    prisma.user.count({ where: { loginId: { startsWith: "DEMO-" } } }),
    collections(range, course, paid),
    pendingDues(course),
    averageScores(),
    studentsNeedingHelp(),
    classFees(),
  ]);

  return (
    <div className="space-y-8">
      {/* Welcome */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">
            Welcome back, {user.name}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Fees, results and accounts at a glance.
          </p>
        </div>
      </div>

      {demoAccounts > 0 && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          These figures include sample data: {demoAccounts} accounts whose login IDs start with
          DEMO-.
        </p>
      )}

      {/* Money collected */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-bold text-slate-900">Fees collected</h2>
          <div className="flex flex-wrap gap-3">
            <Toggle
              label="Course"
              options={COURSES.map(([key, text]) => [link({ course: key }), text, key === course])}
            />
            <Toggle
              label="Period"
              options={RANGES.map(([key, text]) => [link({ range: key }), text, key === range])}
            />
          </div>
        </div>
        <nav aria-label="How it was paid" className="mt-4 grid gap-3 sm:grid-cols-3">
          {WAYS_PAID.map(([key, label]) => (
            <Link
              key={key}
              href={link({ paid: key })}
              scroll={false}
              aria-current={paid === key ? "true" : undefined}
              className={`rounded-xl border p-4 ${
                paid === key
                  ? "border-indigo-500 bg-indigo-50"
                  : "border-slate-200 hover:border-indigo-300"
              }`}
            >
              <span className="block text-xs font-semibold text-slate-500">{label}</span>
              <span className="mt-1 block text-2xl font-extrabold text-slate-900">
                {formatPaise(money.totals[key])}
              </span>
            </Link>
          ))}
        </nav>
        <h3 className="mb-5 mt-6 text-xs font-semibold text-slate-500">{CHART_TITLE[range]}
          {course !== "all" && `, ${course === "full" ? "full-time" : "tuition"}`}
          {paid !== "all" && `, ${paid}`}
        </h3>
        <ColumnChart
          title={CHART_TITLE[range]}
          formatTick="rupees"
          points={money.points.map((p) => ({
            label: p.label,
            detail: p.detail,
            value: p.paise / 100,
            display: formatPaise(p.paise),
          }))}
        />
      </section>

      {/* Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-3">
        {[
          {
            label:
              course === "all"
                ? "Fees due"
                : `Fees due, ${course === "full" ? "full-time" : "tuition"}`,
            value: formatPaise(dues.totalPaise),
            note: `${dues.students} student${dues.students === 1 ? "" : "s"}`,
            href: "/admin/fees",
          },
          { label: "Active students", value: totalStudents, note: "", href: "/admin/students" },
          { label: "Active teachers", value: totalTeachers, note: "", href: "/admin/teachers" },
        ].map((card) => (
          <Link
            key={card.label}
            href={card.href}
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-indigo-300"
          >
            <div className="text-sm font-medium text-slate-500">{card.label}</div>
            <div className="mt-2 text-2xl font-extrabold text-slate-900">{card.value}</div>
            {card.note && <div className="text-xs text-slate-500">{card.note}</div>}
          </Link>
        ))}
      </div>

      <ClassFees fees={fees} year={academicYear()} />

      {/* Student performance */}
      <div className="grid gap-6 lg:grid-cols-3">
        <section className="overflow-x-auto rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-2">
          <h2 className="text-base font-bold text-slate-900">Average test scores</h2>
          {scores.classes.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">No marked tests yet.</p>
          ) : (
            <table className="mt-4 min-w-full text-sm tabular-nums">
              <thead className="text-xs text-slate-500">
                <tr>
                  <th className="py-2 pr-4 text-left font-semibold">Class</th>
                  {scores.subjects.map((name) => (
                    <th key={name} className="px-2 py-2 text-right font-semibold">
                      {name}
                    </th>
                  ))}
                  <th className="px-2 py-2 text-right font-semibold">All</th>
                  <th className="py-2 pl-2 text-right font-semibold">Tests</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {scores.classes.map((c) => (
                  <tr key={c.name}>
                    <th className="whitespace-nowrap py-2.5 pr-4 text-left font-semibold text-slate-900">
                      {c.name}
                    </th>
                    {c.bySubject.map((avg, i) => (
                      <td key={scores.subjects[i]} className="px-2 py-2.5 text-right">
                        {avg === null ? "—" : `${avg}%`}
                      </td>
                    ))}
                    <td className="px-2 py-2.5 text-right font-semibold text-slate-900">
                      {c.average}%
                    </td>
                    <td className="py-2.5 pl-2 text-right text-slate-500">{c.tests}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <h2 className="text-base font-bold text-slate-900">Students who need help</h2>
          <p className="text-xs text-slate-500">Average under 50% over two or more tests</p>
          {needHelp.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">None right now.</p>
          ) : (
            <ul className="mt-3 divide-y divide-slate-100 text-sm">
              {needHelp.map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-3 py-2.5">
                  <Link
                    href={`/admin/results/${s.id}`}
                    className="font-semibold text-indigo-700 hover:text-indigo-800"
                  >
                    {s.name}
                    <span className="block text-xs font-normal text-slate-500">{s.gradeName}</span>
                  </Link>
                  <span className="font-semibold text-slate-900">{s.average}%</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Quick Actions */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6">
        <h2 className="text-base font-bold text-slate-900">Quick Actions</h2>
        <div className="mt-4 flex flex-wrap gap-3">
          <Link
            href="/admin/teachers?action=add"
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 transition"
          >
            <UserPlus className="h-4 w-4" />
            Add Teacher
          </Link>
          <Link
            href="/admin/students?action=add"
            className="inline-flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-sm font-semibold text-indigo-700 hover:bg-indigo-100 transition"
          >
            <UserPlus className="h-4 w-4" />
            Add Student
          </Link>
          <Link
            href="/admin/students"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition"
          >
            <KeyRound className="h-4 w-4" />
            Reset User Password
          </Link>
        </div>
      </div>

      {/* Two-Column: Recently Added Users + Recent Admin Activity */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-6">
          <h2 className="text-base font-bold text-slate-900">
            Recently Added Users
          </h2>
          {recentUsers.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">
              No teachers or students added yet.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-slate-100">
              {recentUsers.map((u) => (
                <li
                  key={u.id}
                  className="flex items-center justify-between py-3 text-sm"
                >
                  <div>
                    <div className="font-semibold text-slate-900">{u.name}</div>
                    <div className="text-xs text-slate-500 font-mono">
                      {u.loginId}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                      {u.role}
                    </span>
                    <span
                      className={`rounded-md px-2 py-0.5 text-xs font-medium ${
                        u.status === "ACTIVE"
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-slate-100 text-slate-500"
                      }`}
                    >
                      {u.status}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-indigo-600" />
            <h2 className="text-base font-bold text-slate-900">
              Recent Admin &amp; Security Activity
            </h2>
          </div>
          {recentLogs.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">No activity recorded yet.</p>
          ) : (
            <ul className="mt-4 divide-y divide-slate-100">
              {recentLogs.map((log) => (
                <li key={log.id} className="py-3 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-800">
                      {log.action.replaceAll("_", " ")}
                    </span>
                    <span className="text-xs text-slate-500">
                      {formatDateTime(log.createdAt)}
                    </span>
                  </div>
                  <div className="mt-0.5 text-xs text-slate-500">
                    {log.actor ? `By ${log.actor.loginId}` : "System"}
                    {log.target ? ` → ${log.target.name} (${log.target.loginId})` : ""}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

function Toggle({ label, options }: { label: string; options: [string, string, boolean][] }) {
  return (
    <nav aria-label={label} className="flex gap-1 rounded-xl bg-slate-100 p-1">
      {options.map(([href, text, selected]) => (
        <Link
          key={text}
          href={href}
          scroll={false}
          aria-current={selected ? "true" : undefined}
          className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${
            selected ? "bg-white text-indigo-700 shadow-xs" : "text-slate-600"
          }`}
        >
          {text}
        </Link>
      ))}
    </nav>
  );
}
