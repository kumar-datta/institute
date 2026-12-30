import Link from "next/link";
import { notFound } from "next/navigation";
import { Role } from "@prisma/client";
import { CATEGORY_LABEL } from "@/components/test/TestHeading";
import { StudentFeeTools } from "@/components/StudentFeeTools";
import { TermTable } from "@/components/TermTable";
import { TestTrend } from "@/components/TestTrend";
import { Badge } from "@/components/ui/Badge";
import { PageHeader } from "@/components/ui/PageHeader";
import { Pager } from "@/components/ui/Pager";
import { inputClass, labelClass, panelClass, secondaryButton } from "@/components/ui/styles";
import { parseDates, recordedSince, signInHistory, studentTimeline } from "@/lib/activity";
import { closeExpiredTests } from "@/lib/assessments";
import { requireRole } from "@/lib/auth";
import { BOARD_LABEL } from "@/lib/boards";
import { prisma } from "@/lib/db";
import { METHOD_LABEL, studentFees } from "@/lib/fees";
import { hasPasskey } from "@/lib/identity-check";
import { parseJson, Report } from "@/lib/marking";
import { formatPaise } from "@/lib/money";
import { SUBMIT_REASON } from "@/lib/results";
import { academicYear, formatDate, formatDateTime, monthKey } from "@/lib/time";
import { describeDiscount, discountIn, monthName } from "@/lib/tuition-math";

const SIGN_INS = 10;
const TESTS = 5;
const ENTRIES = 20;

const heading = "text-lg font-semibold text-navy-800";
const textLink = "font-semibold text-navy-700 underline underline-offset-2 hover:text-navy-800";
const th = "py-2 pr-4 font-semibold";
const td = "py-2.5 pr-4";

type Search = { signins?: string; tests?: string; page?: string; from?: string; to?: string };

/** Everything the office needs about one student. Only the admin can open it. */
export default async function StudentProfilePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Search>;
}) {
  const admin = await requireRole([Role.ADMIN]);
  const [{ id }, search] = await Promise.all([params, searchParams]);
  const student = await prisma.user.findFirst({
    where: { id, role: Role.STUDENT },
    include: {
      studentProfile: {
        include: { grade: true, section: true, mentor: { include: { user: true } } },
      },
    },
  });
  const profile = student?.studentProfile;
  if (!student || !profile) notFound();
  await closeExpiredTests(id);

  const dates = parseDates(search.from, search.to);
  const entryPage = pageNumber(search.page);
  const [fees, payments, signIns, tests, since, timeline, unlocked] = await Promise.all([
    studentFees(id),
    prisma.payment.findMany({ where: { studentId: id }, orderBy: { paidOn: "desc" } }),
    signInHistory(id),
    prisma.assessment.findMany({
      where: { studentId: id, status: { in: ["SUBMITTED", "EXPIRED"] } },
      include: { subject: { select: { name: true } } },
      orderBy: { submittedAt: "desc" },
    }),
    recordedSince(),
    studentTimeline(id, dates.range, entryPage, ENTRIES),
    hasPasskey(admin.id),
  ]);
  const marked = tests.filter((t) => t.markingStatus === "DONE");
  const average = marked.length
    ? Math.round(marked.reduce((sum, t) => sum + t.percentage, 0) / marked.length)
    : null;
  const signInPage = pageNumber(search.signins);
  const testPage = pageNumber(search.tests);

  const link = (change: Partial<Search>, section: string) => {
    const all = { ...search, from: dates.from, to: dates.to, ...change };
    const query = new URLSearchParams(
      Object.entries(all).filter((e): e is [string, string] => typeof e[1] === "string" && e[1] !== "")
    );
    return `/admin/students/${id}?${query}#${section}`;
  };
  const day = (d: Date | null) => (d ? formatDate(d) : null);

  const details: [string, string | null | undefined][] = [
    ["Student ID", profile.studentId],
    ["Admission number", profile.admissionNumber],
    ["Class", `${profile.grade.name} ${profile.section.name}`],
    ["Roll number", profile.rollNumber],
    ["Course", profile.courseType === "TUITION" ? "Tuition" : "Full-time"],
    ["Joined on", day(profile.joinedOn)],
    ["Mentor", profile.mentor?.user.name],
    ["Guardian", profile.guardianName],
    ["Guardian's phone", profile.guardianPhone],
    ["Parents' email", profile.email],
    ["Account added", formatDate(student.createdAt)],
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={student.name}
        description={`${profile.studentId}, ${profile.grade.name} ${profile.section.name}`}
        back={{ href: "/admin/students", label: "All students" }}
      >
        <Badge tone={student.status === "ACTIVE" ? "good" : "neutral"}>
          {student.status === "ACTIVE" ? "Active" : "Inactive"}
        </Badge>
      </PageHeader>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className={`${panelClass} p-6`}>
          <h2 className={heading}>Details</h2>
          <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
            {details.map(([label, value]) => (
              <div key={label} className="contents">
                <dt className="text-slate-600">{label}</dt>
                <dd className="min-w-0 break-words font-medium text-slate-900">
                  {value || "Not given"}
                </dd>
              </div>
            ))}
          </dl>
        </section>

        <section className={`${panelClass} min-w-0 p-6`}>
          <h2 className={heading}>Fees and payments, {academicYear()}</h2>
          {fees && (
            <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
              {feeRows(fees).map(([label, value]) => (
                <div key={label} className="contents">
                  <dt className="text-slate-600">{label}</dt>
                  <dd className="font-medium text-slate-900">{value}</dd>
                </div>
              ))}
            </dl>
          )}
          {fees && fees.terms.length > 0 && (
            <div className="mt-4 border-t border-slate-200 pt-2">
              <TermTable terms={fees.terms} />
            </div>
          )}
          {fees && (
            <div className="mt-4 flex flex-wrap gap-3">
              <StudentFeeTools
                student={fees}
                year={academicYear()}
                locked={!unlocked}
                buttonClass={secondaryButton}
              />
            </div>
          )}
          {payments.length === 0 ? (
            <p className="mt-4 text-sm text-slate-600">No payments yet.</p>
          ) : (
            <div className="mt-4 max-h-72 overflow-auto">
              <table className="min-w-full text-left text-sm tabular-nums">
                <thead className="text-xs text-slate-600">
                  <tr>
                    <th className={th}>Date</th>
                    <th className={th}>Receipt</th>
                    <th className={th}>Method</th>
                    <th className="py-2 text-right font-semibold">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {payments.map((p) => (
                    <tr key={p.id}>
                      <td className={`${td} whitespace-nowrap`}>{formatDate(p.paidOn)}</td>
                      <td className={td}>
                        <Link href={`/admin/fees/receipt/${p.id}`} className={textLink}>
                          {p.receiptNo}
                        </Link>
                      </td>
                      <td className={td}>{METHOD_LABEL[p.method]}</td>
                      <td className="py-2.5 text-right font-semibold">{formatPaise(p.amountPaise)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      <section id="signins" className={`${panelClass} scroll-mt-4 p-6`}>
        <h2 className={heading}>Sign-in history</h2>
        <p className="mt-1 text-xs text-slate-600">
          Times are in India.{" "}
          {since.signIns && `Recorded from ${formatDate(since.signIns)}. `}
          &quot;No sign-out recorded&quot; means the student is still signed in, or left without
          pressing Sign out.
        </p>
        {signIns.length === 0 ? (
          <p className="mt-4 text-sm text-slate-600">This student has not signed in yet.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="min-w-full text-left text-sm tabular-nums">
              <thead className="text-xs text-slate-600">
                <tr>
                  <th className={th}>Signed in</th>
                  <th className={th}>Signed out</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {pageOf(signIns, signInPage, SIGN_INS).map((s) => (
                  <tr key={s.id}>
                    <td className={td}>
                      {s.in ? formatDateTime(s.in) : "Not known which sign-in this was"}
                    </td>
                    <td className={td}>
                      {s.out ? (
                        formatDateTime(s.out)
                      ) : (
                        <span className="text-slate-600">No sign-out recorded</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pager
          label="Sign-in history pages"
          page={signInPage}
          pages={Math.ceil(signIns.length / SIGN_INS)}
          href={(n) => link({ signins: String(n) }, "signins")}
        />
      </section>

      <section id="tests" className={`${panelClass} scroll-mt-4 p-6`}>
        <h2 className={heading}>Tests</h2>
        <p className="mt-1 text-sm text-slate-600">
          {tests.length} taken
          {average !== null && `, average ${average}% over ${marked.length} marked`}
        </p>
        <ul className="divide-y divide-slate-200">
          {pageOf(tests, testPage, TESTS).map((t) => {
            const report = t.markingStatus === "DONE" ? parseJson<Report>(t.aiReportJson) : null;
            return (
              <li key={t.id} className="space-y-1.5 py-4 text-sm">
                <div className="flex items-start justify-between gap-4">
                  <Link href={`/admin/students/${id}/tests/${t.id}`} className={textLink}>
                    {t.subject.name}: {t.lessonLabel}
                  </Link>
                  <span className="shrink-0 font-semibold text-slate-900">
                    {t.markingStatus === "DONE" ? `${t.percentage}%` : "Marking pending"}
                  </span>
                </div>
                <p className="text-xs text-slate-600">
                  {[
                    formatDateTime(t.submittedAt!),
                    BOARD_LABEL[t.board],
                    CATEGORY_LABEL[t.category],
                    `time taken ${duration(t.startedAt, t.submittedAt)}`,
                    t.submitReason && SUBMIT_REASON[t.submitReason],
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                {report && (
                  <>
                    <p>
                      <strong>Weak topics:</strong> {report.weakTopics.join(", ") || "None"}
                    </p>
                    {report.recommendations.length > 0 && (
                      <p>
                        <strong>Feedback:</strong> {report.recommendations.join(" ")}
                      </p>
                    )}
                  </>
                )}
              </li>
            );
          })}
        </ul>
        <Pager
          label="Test pages"
          page={testPage}
          pages={Math.ceil(tests.length / TESTS)}
          href={(n) => link({ tests: String(n) }, "tests")}
        />
      </section>

      <TestTrend studentName={student.name} marked={marked} />

      <section id="activity" className={`${panelClass} scroll-mt-4 p-6`}>
        <h2 className={heading}>What {student.name} did</h2>
        <ul className="mt-1 list-disc pl-5 text-xs text-slate-600">
          <li>
            Signing in and out, and password changes: recorded from{" "}
            {since.signIns ? formatDate(since.signIns) : "the first sign-in"}.
          </li>
          <li>Tests and payments: every one that is saved in this site.</li>
          <li>
            Opening a book and viewing a result: recorded from{" "}
            {since.views ? formatDate(since.views) : "the next start of the site"}. Earlier ones are
            not known.
          </li>
        </ul>
        <form action={`/admin/students/${id}#activity`} className="mt-4 flex flex-wrap items-end gap-3">
          <label className={labelClass}>
            From
            <input type="date" name="from" defaultValue={dates.from} className={inputClass} />
          </label>
          <label className={labelClass}>
            To
            <input type="date" name="to" defaultValue={dates.to} className={inputClass} />
          </label>
          <button type="submit" className={secondaryButton}>
            Show
          </button>
          {(dates.from || dates.to) && (
            <Link href={`/admin/students/${id}#activity`} className={`${textLink} py-2 text-sm`}>
              Clear dates
            </Link>
          )}
        </form>
        {timeline.entries.length === 0 ? (
          <p className="mt-4 text-sm text-slate-600">Nothing is recorded for these dates.</p>
        ) : (
          <ol className="mt-3 divide-y divide-slate-200 text-sm">
            {timeline.entries.map((e) => (
              <li key={e.id} className="grid gap-x-6 py-2.5 sm:grid-cols-[13rem_1fr]">
                <span className="tabular-nums text-slate-600">{e.when}</span>
                {e.href ? (
                  <Link href={e.href} className={textLink}>
                    {e.text}
                  </Link>
                ) : (
                  <span className="text-slate-900">{e.text}</span>
                )}
              </li>
            ))}
          </ol>
        )}
        <Pager
          label="Activity pages"
          page={entryPage}
          pages={Math.ceil(timeline.total / ENTRIES)}
          href={(n) => link({ page: String(n) }, "activity")}
        />
      </section>
    </div>
  );
}

function pageNumber(raw: string | undefined) {
  const n = Number(raw);
  return Number.isInteger(n) && n >= 1 && n <= 1000 ? n : 1;
}

const pageOf = <T,>(rows: T[], page: number, size: number) =>
  rows.slice((page - 1) * size, page * size);

function duration(start: Date | null, end: Date | null) {
  if (!start || !end) return "not known";
  const seconds = Math.round((end.getTime() - start.getTime()) / 1000);
  const minutes = Math.floor(seconds / 60);
  return minutes > 0 ? `${minutes} min ${seconds % 60} sec` : `${seconds} sec`;
}

function feeRows(fees: NonNullable<Awaited<ReturnType<typeof studentFees>>>): [string, string][] {
  const rows: [string, string][] = [];
  if (fees.courseType === "TUITION") {
    rows.push([
      "Monthly fee",
      fees.monthlyPaise === null
        ? "Fee not set"
        : `${formatPaise(fees.monthlyPaise)}${fees.hasOwnMonthlyFee ? " (this student's own)" : ""}`,
    ]);
    if (fees.tuitionDiscount) {
      const month = [monthKey(new Date()), fees.tuitionDiscount.fromMonth].sort()[1];
      const off = discountIn(month, fees.monthlyPaise ?? 0, fees.tuitionDiscount);
      rows.push(
        ["Discount", `${describeDiscount(fees.tuitionDiscount)} (${fees.tuitionDiscount.reason})`],
        [`Fee for ${monthName(month)}`, formatPaise((fees.monthlyPaise ?? 0) - off)]
      );
    }
  } else {
    rows.push(["Yearly fee", fees.planPaise === null ? "Fee not set" : formatPaise(fees.planPaise)]);
    if (fees.planPaise !== null && fees.discountPaise) {
      rows.push(
        ["Discount", formatPaise(fees.discountPaise)],
        ["Fee after discount", formatPaise(fees.planPaise - fees.discountPaise)]
      );
    }
    if (fees.terms.length === 0) rows.push(["Terms", "1, all at once"]);
  }
  if (fees.chargedPaise > 0) rows.push(["Tuition charged so far", formatPaise(fees.chargedPaise)]);
  rows.push(["Paid", formatPaise(fees.paidPaise)], ["Due now", formatPaise(fees.duePaise)]);
  if (fees.balancePaise !== fees.duePaise) {
    rows.push(["Left for the year", formatPaise(fees.balancePaise)]);
  }
  if (fees.yearlyCreditPaise > 0) rows.push(["Paid beyond the fee", formatPaise(fees.yearlyCreditPaise)]);
  if (fees.unpaid.length > 0) {
    rows.push(["Unpaid months", fees.unpaid.map((m) => monthName(m.month)).join(", ")]);
  }
  if (fees.creditPaise > 0) rows.push(["Paid in advance", formatPaise(fees.creditPaise)]);
  return rows;
}
