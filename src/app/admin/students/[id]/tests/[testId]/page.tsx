import { notFound } from "next/navigation";
import { Role } from "@prisma/client";
import { TestResult } from "@/components/test/TestResult";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";

/** One finished test of a student, with the questions, answers and feedback. */
export default async function StudentTestPage({
  params,
}: {
  params: Promise<{ id: string; testId: string }>;
}) {
  await requireRole([Role.ADMIN]);
  const { id, testId } = await params;
  const test = await prisma.assessment.findFirst({
    where: { id: testId, studentId: id, status: { in: ["SUBMITTED", "EXPIRED"] } },
    include: {
      subject: { select: { name: true } },
      student: { select: { name: true } },
      questions: { orderBy: { orderIndex: "asc" } },
    },
  });
  if (!test) notFound();
  return (
    <TestResult
      test={test}
      heading={{ ...test, subject: test.subject.name }}
      viewedBy={{ studentName: test.student.name, back: `/admin/students/${id}#tests` }}
    />
  );
}
