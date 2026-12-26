import Link from "next/link";
import { Role, UserStatus } from "@prisma/client";
import {
  Users,
  UserCheck,
  BookOpen,
  UserPlus,
  KeyRound,
  Activity,
} from "lucide-react";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/auth";

export default async function AdminDashboardPage() {
  const user = await requireRole([Role.ADMIN]);

  const [
    totalStudents,
    totalTeachers,
    activeClasses,
    recentUsers,
    recentLogs,
  ] = await Promise.all([
    prisma.user.count({
      where: { role: Role.STUDENT, status: UserStatus.ACTIVE },
    }),
    prisma.user.count({
      where: { role: Role.TEACHER, status: UserStatus.ACTIVE },
    }),
    prisma.grade.count({ where: { isOffered: true } }),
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
            Manage teacher and student accounts, assignments, and portal security.
          </p>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">
              Active Students
            </span>
            <Users className="h-5 w-5 text-indigo-600" />
          </div>
          <div className="mt-3 text-3xl font-extrabold text-slate-900">
            {totalStudents}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">
              Active Teachers
            </span>
            <UserCheck className="h-5 w-5 text-emerald-600" />
          </div>
          <div className="mt-3 text-3xl font-extrabold text-slate-900">
            {totalTeachers}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">
              Active Classes
            </span>
            <BookOpen className="h-5 w-5 text-amber-600" />
          </div>
          <div className="mt-3 text-3xl font-extrabold text-slate-900">
            {activeClasses}
          </div>
          <div className="mt-1 text-xs text-slate-400">
            Grades 1–12 pre-seeded
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">
              Recently Added
            </span>
            <UserPlus className="h-5 w-5 text-violet-600" />
          </div>
          <div className="mt-3 text-3xl font-extrabold text-slate-900">
            {recentUsers.length}
          </div>
          <div className="mt-1 text-xs text-slate-400">Latest accounts</div>
        </div>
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
                    <span className="text-xs text-slate-400">
                      {new Date(log.createdAt).toLocaleString()}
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
