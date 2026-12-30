import Link from "next/link";
import { Role } from "@prisma/client";
import { Badge } from "@/components/ui/Badge";
import { LinkCard } from "@/components/ui/LinkCard";
import { panelClass, primaryButton } from "@/components/ui/styles";
import { requireRole } from "@/lib/auth";
import { formatPaise } from "@/lib/money";
import { paymentGateway } from "@/lib/payment-gateway";
import { reminderFor } from "@/lib/reminders";
import { BOARD_LABEL, BOARDS } from "@/lib/boards";

const PAGES = [
  {
    title: "Practice Tests",
    description: "Multiple choice, matching and written tests for your lessons.",
    href: "/student/prepare",
  },
  {
    title: "My Results",
    description: "Your scores, the right answers and what to revise.",
    href: "/student/history",
  },
  {
    title: "My Fees",
    description: "What you have paid this year and what is due.",
    href: "/student/fees",
  },
  {
    title: "Announcements",
    description: "Class notices and school updates.",
    href: "/student/announcements",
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
        <h1 className="text-2xl font-semibold text-navy-800 sm:text-3xl">
          Welcome, {user.name}
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Your personal learning dashboard and class overview.
        </p>
      </div>

      {reminder && (
        <section
          aria-label="Fee reminder"
          className="flex flex-wrap items-center justify-between gap-4 rounded-panel border border-amber-300 bg-amber-50 p-5"
        >
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-amber-950">
              Fee reminder
              {reminder.unread && (
                <Badge tone="bad">New</Badge>
              )}
            </h2>
            <p className="mt-1 text-sm text-amber-900">
              <strong>{formatPaise(reminder.amountPaise)}</strong> to pay. {reminder.details}.
            </p>
          </div>
          <Link
            href="/student/fees"
            className={primaryButton}
          >
            {paymentGateway() ? "Pay online" : "See my fees"}
          </Link>
        </section>
      )}

      <section aria-labelledby="details-title" className={panelClass}>
        <h2
          id="details-title"
          className="border-b border-slate-300 px-5 py-3 text-lg font-semibold text-navy-800"
        >
          Student Details
        </h2>
        <dl className="grid gap-x-6 gap-y-4 p-5 text-sm sm:grid-cols-3 lg:grid-cols-6">
          {[
            ["Name", user.name],
            ["Student ID", sp?.studentId ?? user.loginId],
            ["Class", sp?.grade.name],
            ["Section", sp?.section.name],
            ["Roll number", sp?.rollNumber],
            ["Admission number", sp?.admissionNumber],
          ].map(([label, value]) => (
            <div key={label} className="flex justify-between gap-4 sm:block">
              <dt className="text-slate-600">{label}</dt>
              <dd className="break-words font-semibold">{value || "—"}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section>
        <h2 className="text-lg font-semibold text-navy-800">Books and Lessons</h2>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          {BOARDS.map((board) => (
            <LinkCard
              key={board}
              href={`/student/board/${board.toLowerCase()}`}
              title={BOARD_LABEL[board]}
              description={`Subjects, books, lessons and tests for ${sp?.grade.name ?? "your class"}.`}
            />
          ))}
        </div>
      </section>

      <section>
        <h2 className="text-lg font-semibold text-navy-800">Tests, Results and Fees</h2>
        <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {PAGES.map((page) => (
            <LinkCard key={page.href} {...page} />
          ))}
        </div>
      </section>
    </div>
  );
}
