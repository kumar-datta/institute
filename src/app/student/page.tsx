import Link from "next/link";
import { Role } from "@prisma/client";
import {
  Award,
  BookOpen,
  ClipboardList,
  ExternalLink,
  KeyRound,
  Megaphone,
  User,
} from "lucide-react";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/auth";

const STUDENT_MODULES = [
  {
    title: "My Textbooks & Library",
    description: "Read assigned chapters and study guides.",
    icon: BookOpen,
    href: null as string | null,
    badge: "Available in subjects above",
  },
  {
    title: "Practice Tests",
    description: "AI-powered MCQs, Match the Following & Descriptive tests.",
    icon: ClipboardList,
    href: "/student/prepare",
    badge: "Open RAG Practice",
  },
  {
    title: "My Results",
    description: "Track scores, history, and AI performance reports.",
    icon: Award,
    href: "/student/history",
    badge: "View History",
  },
  {
    title: "Announcements",
    description: "Class notices and school updates.",
    icon: Megaphone,
    href: null as string | null,
    badge: "Coming in the next phase",
  },
];

export default async function StudentDashboardPage() {
  const user = await requireRole([Role.STUDENT]);
  const sp = user.studentProfile;
  const subjects = sp?.grade?.subjects.map((gs) => gs.subject) ?? [];

  const textbooks = sp?.gradeId
    ? await prisma.textbook.findMany({
        where: { gradeId: sp.gradeId },
        orderBy: { createdAt: "asc" },
      })
    : [];

  const textbooksBySubject = new Map<string, typeof textbooks>();
  for (const tb of textbooks) {
    const list = textbooksBySubject.get(tb.subjectId) ?? [];
    list.push(tb);
    textbooksBySubject.set(tb.subjectId, list);
  }

  return (
    <div className="space-y-8">
      {/* Welcome */}
      <div>
        <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">
          Welcome, {user.name}
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Your personal learning dashboard and class overview.
        </p>
      </div>

      {/* Student Profile Summary */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-100 text-indigo-700">
              <User className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">{user.name}</h2>
              <p className="text-xs font-mono text-indigo-600">
                Student ID: {sp?.studentId ?? user.loginId}
              </p>
            </div>
          </div>

          <Link
            href="/change-password"
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition"
          >
            <KeyRound className="h-3.5 w-3.5" />
            Change Password
          </Link>
        </div>

        <div className="mt-5 grid gap-4 border-t border-slate-100 pt-5 sm:grid-cols-4 text-sm">
          <div>
            <span className="text-xs text-slate-500">Class</span>
            <div className="font-semibold text-slate-900">
              {sp?.grade.name ?? "—"}
            </div>
          </div>
          <div>
            <span className="text-xs text-slate-500">Section</span>
            <div className="font-semibold text-slate-900">
              {sp?.section.name ?? "—"}
            </div>
          </div>
          <div>
            <span className="text-xs text-slate-500">Admission Number</span>
            <div className="font-semibold text-slate-900">
              {sp?.admissionNumber || "—"}
            </div>
          </div>
          <div>
            <span className="text-xs text-slate-500">Roll Number</span>
            <div className="font-semibold text-slate-900">
              {sp?.rollNumber || "—"}
            </div>
          </div>
        </div>
      </div>

      {/* Subjects Grid with Standard-wise Textbooks */}
      <div>
        <h2 className="text-base font-bold text-slate-900">
          My Subjects ({sp?.grade.name ?? "Class"})
        </h2>
        {subjects.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">
            No subjects configured for your class yet.
          </p>
        ) : (
          <div className="mt-4 grid gap-4 sm:grid-cols-2 md:grid-cols-4">
            {subjects.map((sub) => {
              const subjectBooks = textbooksBySubject.get(sub.id) ?? [];
              return (
                <div
                  key={sub.id}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
                >
                  <div>
                    <div className="text-xs font-mono text-indigo-600">
                      {sub.code || "SUB"}
                    </div>
                    <div className="mt-1 text-base font-bold text-slate-900">
                      {sub.name}
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-100">
                    {subjectBooks.length > 0 ? (
                      <div className="space-y-2">
                        {subjectBooks.map((tb) => (
                          <a
                            key={tb.id}
                            href={`/api/student/textbooks/${tb.id}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex w-full items-center justify-between gap-2 rounded-xl bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 transition"
                          >
                            <span className="truncate">Open Textbook (PDF)</span>
                            <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                          </a>
                        ))}
                      </div>
                    ) : (
                      <span className="text-xs text-slate-400">
                        Textbook coming soon
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Phase 2 Module Cards */}
      <div>
        <h2 className="text-base font-bold text-slate-900">
          Learning Modules
        </h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STUDENT_MODULES.map((mod) => {
            const Icon = mod.icon;
            const cardInner = (
              <>
                <div className="flex items-center justify-between gap-2">
                  <div
                    className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                      mod.href
                        ? "bg-indigo-100 text-indigo-700"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      mod.href
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-amber-50 text-amber-700"
                    }`}
                  >
                    {mod.badge}
                  </span>
                </div>
                <h3 className="mt-4 font-bold text-slate-900">{mod.title}</h3>
                <p className="mt-1 text-xs text-slate-500">{mod.description}</p>
              </>
            );
            return mod.href ? (
              <Link
                key={mod.title}
                href={mod.href}
                className="rounded-2xl border border-indigo-200 bg-white p-5 shadow-xs hover:border-indigo-400 transition"
              >
                {cardInner}
              </Link>
            ) : (
              <div
                key={mod.title}
                className="rounded-2xl border border-slate-200 bg-white p-5 opacity-90"
              >
                {cardInner}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
