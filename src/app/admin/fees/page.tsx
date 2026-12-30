import { EmailStatus, Prisma, Role } from "@prisma/client";
import { FeesClient } from "@/components/FeesClient";
import type { ReminderRow } from "@/components/ReminderPanel";
import { PageHeader } from "@/components/ui/PageHeader";
import { requireRole } from "@/lib/auth";
import { hasPasskey } from "@/lib/identity-check";
import { classFees } from "@/lib/class-fees";
import { paymentWhere, parseCourseFilter, parsePaidFilter } from "@/lib/dashboard";
import { prisma } from "@/lib/db";
import { allStudentFees, creditsOfInactiveStudents, METHOD_LABEL, whatIsDue } from "@/lib/fees";
import { reminderText, whatsAppLink } from "@/lib/notifications";
import { reminderEmailSetup } from "@/lib/reminder-email";
import { academicYear, dayKey, formatDate, formatDateTime, monthKey } from "@/lib/time";
import { monthName } from "@/lib/tuition-math";

const RECENT_PAYMENTS = 100;

const EMAIL_LABEL: Record<EmailStatus, string> = {
  QUEUED: "Waiting",
  SENDING: "Sending",
  SENT: "Sent",
  FAILED: "Failed",
  SKIPPED: "Skipped",
};

export default async function AdminFeesPage({
  searchParams,
}: {
  searchParams: Promise<{ course?: string; paid?: string }>;
}) {
  const user = await requireRole([Role.ADMIN]);
  const params = await searchParams;
  const course = parseCourseFilter(params.course);
  const paid = parsePaidFilter(params.paid);
  const month = monthKey(new Date());
  const where: Prisma.PaymentWhereInput = paymentWhere(course, paid);
  const students = await allStudentFees();
  const [grades, payments, total, reminders, email, inactiveCredits, unlocked] = await Promise.all([
    classFees(),
    prisma.payment.findMany({
      where,
      include: {
        student: { select: { name: true, loginId: true } },
        reversedBy: { select: { receiptNo: true } },
        reverses: { select: { receiptNo: true } },
      },
      orderBy: [{ paidOn: "desc" }, { createdAt: "desc" }],
      take: RECENT_PAYMENTS,
    }),
    prisma.payment.aggregate({
      where,
      _sum: { amountPaise: true, tuitionPaise: true },
      _count: { _all: true },
    }),
    prisma.feeReminder.findMany({
      where: { month },
      include: { student: {
          select: {
            id: true,
            name: true,
            loginId: true,
            studentProfile: { select: { guardianPhone: true } },
          },
        },
      },
      orderBy: { student: { name: "asc" } },
    }),
    reminderEmailSetup(),
    creditsOfInactiveStudents(),
    hasPasskey(user.id),
  ]);
  const share = (p: { amountPaise: number | null; tuitionPaise: number | null }) =>
    course === "tuition"
      ? p.tuitionPaise ?? 0
      : (p.amountPaise ?? 0) - (course === "full" ? p.tuitionPaise ?? 0 : 0);
  const feesOf = new Map(students.map((s) => [s.id, s]));
  const sampleClasses = new Set(grades.filter((g) => g.isSample).map((g) => g.id));
  const reminderRow = (r: (typeof reminders)[number]): ReminderRow => {
    const { id, name, loginId, studentProfile } = r.student;
    const fees = feesOf.get(id);
    const nowDuePaise = fees?.monthPaise ?? 0;
    const message = {
      studentName: name,
      amountPaise: nowDuePaise,
      details: fees ? whatIsDue(fees) : "",
      month: monthName(month),
    };
    const phone = studentProfile?.guardianPhone ?? "";
    // A real family must never be asked for a made-up amount.
    const blocked =
      nowDuePaise === 0
        ? "Nothing is due."
        : loginId.startsWith("DEMO-")
        ? "Sample students have no phone number."
        : fees && sampleClasses.has(fees.gradeId)
        ? "This class still has a sample fee."
        : null;
    const url = blocked ? null : whatsAppLink(phone, message);
    const problem = blocked
      ? blocked
        : !phone
        ? "No guardian phone number."
        : "The guardian phone number is not valid.";
    const waiting = r.emailStatus === "QUEUED" || r.emailStatus === "SENDING";
    return {
      id: r.id,
      studentId: id,
      studentName: name,
      loginId,
      amountPaise: r.amountPaise,
      details: r.details,
      sentAt: formatDateTime(r.createdAt),
      read: r.readAt !== null,
      nowDuePaise,
      text: reminderText(message),
      email: {
        waiting: waiting && !email.problem && !r.emailNote,
        status: r.emailStatus
          ? `${EMAIL_LABEL[r.emailStatus]}${r.emailTest && !waiting ? " (test)" : ""}`
          : "Not sent",
        note:
          r.emailNote ??
          (r.emailAt && r.emailStatus === "SENT" ? formatDateTime(r.emailAt) : null),
      },
      whatsApp: {
        url,
        problem: url ? null : problem,
        openedAt: r.whatsappAt && formatDateTime(r.whatsappAt),
      },
    };
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Fees" description={`School year ${academicYear()}`} />
      <FeesClient
        today={dayKey(new Date())}
        year={academicYear()}
        students={students}
        inactiveCredits={inactiveCredits}
        classFees={grades}
        course={course}
        paid={paid}
        paymentCount={total._count._all}
        paymentTotalPaise={share(total._sum)}
        payments={payments.map((p) => ({
          id: p.id,
          receiptNo: p.receiptNo,
          studentName: p.student.name,
          loginId: p.student.loginId,
          amountPaise: share(p),
          fullAmountPaise: p.amountPaise,
          paidFor:
            p.tuitionPaise === 0
              ? "Full-time"
              : p.tuitionPaise === p.amountPaise
              ? "Tuition"
              : "Tuition and yearly fee",
          method: METHOD_LABEL[p.method],
          date: formatDate(p.paidOn),
          status: p.reverses
            ? `Reverses ${p.reverses.receiptNo}`
            : p.reversedBy
            ? `Reversed by ${p.reversedBy.receiptNo}`
            : null,
        }))}
        locked={!unlocked}
        month={monthName(month)}
        reminders={reminders.map(reminderRow)}
        email={{ mode: email.mode, testTo: email.testTo, problem: email.problem }}
      />
    </div>
  );
}
