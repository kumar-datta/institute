import { Role } from "@prisma/client";
import { FeesClient } from "@/components/FeesClient";
import { PageHeader } from "@/components/ui/PageHeader";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { allStudentFees, METHOD_LABEL } from "@/lib/fees";
import { academicYear, dayKey, formatDate } from "@/lib/time";

const RECENT_PAYMENTS = 50;

export default async function AdminFeesPage() {
  await requireRole([Role.ADMIN]);
  const year = academicYear();
  const [students, grades, payments] = await Promise.all([
    allStudentFees(year),
    prisma.grade.findMany({
      where: { isOffered: true },
      include: { feePlans: { where: { academicYear: year } } },
      orderBy: { level: "asc" },
    }),
    prisma.payment.findMany({
      include: {
        student: { select: { name: true, loginId: true } },
        reversedBy: { select: { receiptNo: true } },
        reverses: { select: { receiptNo: true } },
      },
      orderBy: [{ paidOn: "desc" }, { createdAt: "desc" }],
      take: RECENT_PAYMENTS,
    }),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader title="Fees" description={`School year ${year}`} />
      <FeesClient
        today={dayKey(new Date())}
        students={students}
        plans={grades.map((g) => ({
          gradeId: g.id,
          gradeName: g.name,
          amountPaise: g.feePlans[0]?.amountPaise ?? null,
        }))}
        payments={payments.map((p) => ({
          id: p.id,
          receiptNo: p.receiptNo,
          studentName: p.student.name,
          loginId: p.student.loginId,
          amountPaise: p.amountPaise,
          method: METHOD_LABEL[p.method],
          date: formatDate(p.paidOn),
          status: p.reverses
            ? `Reverses ${p.reverses.receiptNo}`
            : p.reversedBy
            ? `Reversed by ${p.reversedBy.receiptNo}`
            : null,
        }))}
      />
    </div>
  );
}
