import Link from "next/link";
import { Role } from "@prisma/client";
import {
  Award,
  BookOpen,
  ClipboardList,
  IndianRupee,
  KeyRound,
  Lock,
  Megaphone,
  User,
} from "lucide-react";
import { requireRole } from "@/lib/auth";
import { formatPaise } from "@/lib/money";
import { paymentGateway } from "@/lib/payment-gateway";
import { reminderFor } from "@/lib/reminders";
import { BOARD_LABEL, BOARDS } from "@/lib/boards";

const STUDENT_MODULES = [
  {
    title: "Practice Tests",
    description: "Multiple choice, matching and written tests for your lessons.",
    icon: ClipboardList,
    href: "/student/prepare",
    badge: "Take a test",
  },
  {
    title: "My Results",
    description: "See your scores, right answers and what to revise.",
    icon: Award,
    href: "/student/history",
    badge: "View History",
  },
  {
    title: "Announcements",
    description: "Class notices and school updates.",
    icon: Megaphone,
    href: "/student/announcements",
    badge: "Read",
  },
  {
    title: "My Fees",
    description: "What you have paid this year and what is due.",
    icon: IndianRupee,
    href: "/student/fees",
    badge: "View",
  },
];

export default async function StudentDashboardPage() {
  const user = await requireRole([Role.STUDENT]);
  const sp = user.studentProfile;
  const reminder = await reminderFor(user.id);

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

      {reminder && (
        <section
          aria-label="Fee reminder"
          className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-amber-300 bg-amber-50 p-5"
        >
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-amber-950">
              Fee reminder
              {reminder.unread && (
                <span className="rounded-full bg-red-600 px-2 py-0.5 text-xs font-semibold text-white">
                  New
                </span>
              )}
            </h2>
            <p className="mt-1 text-sm text-amber-900">
              <strong>{formatPaise(reminder.amountPaise)}</strong> is due. {reminder.details}.
            </p>
          </div>
          <Link
            href="/student/fees"
            className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            {paymentGateway() ? "Pay online" : "See my fees"}
          </Link>
        </section>
      )}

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

        <div className="mt-5 grid gap-4 border-t border-slate-100 pt-5 sm:grid-cols-5 text-sm">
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
            <span className="text-xs text-slate-500">Board</span>
            <div className="font-semibold text-slate-900">
              {sp ? BOARD_LABEL[sp.board] : "—"}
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

      {/* Boards */}
      <div>
        <h2 className="text-base font-bold text-slate-900">Textbooks and lessons</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {BOARDS.map((board) => {
            const own = sp?.board === board;
            const inner = (
              <>
                <div
                  className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                    own ? "bg-indigo-100 text-indigo-700" : "bg-slate-100 text-slate-400"
                  }`}
                >
                  {own ? <BookOpen className="h-5 w-5" /> : <Lock className="h-5 w-5" />}
                </div>
                <h3 className="mt-4 text-lg font-bold text-slate-900">{BOARD_LABEL[board]}</h3>
                <p className="mt-1 text-sm text-slate-500">
                  {own
                    ? `Open your ${sp?.grade.name} subjects, books and lessons.`
                    : `For ${BOARD_LABEL[board]} students.`}
                </p>
              </>
            );
            return own ? (
              <Link
                key={board}
                href={`/student/board/${board.toLowerCase()}`}
                className="rounded-2xl border border-indigo-200 bg-white p-6 shadow-xs transition hover:border-indigo-400"
              >
                {inner}
              </Link>
            ) : (
              <div
                key={board}
                className="rounded-2xl border border-slate-200 bg-slate-50 p-6"
              >
                {inner}
              </div>
            );
          })}
        </div>
      </div>

      <div>
        <h2 className="text-base font-bold text-slate-900">
          Learning Modules
        </h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STUDENT_MODULES.map((mod) => {
            const Icon = mod.icon;
            return (
              <Link
                key={mod.title}
                href={mod.href}
                className="rounded-2xl border border-indigo-200 bg-white p-5 shadow-xs transition hover:border-indigo-400"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-100 text-indigo-700">
                    <Icon className="h-5 w-5" />
                  </div>
                  <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                    {mod.badge}
                  </span>
                </div>
                <h3 className="mt-4 font-bold text-slate-900">{mod.title}</h3>
                <p className="mt-1 text-xs text-slate-500">{mod.description}</p>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
