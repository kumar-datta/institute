import { Role } from "@prisma/client";
import { requireRole } from "@/lib/auth";
import { AssessmentRunnerClient } from "@/components/AssessmentRunnerClient";

export default async function StudentAssessmentPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireRole([Role.STUDENT]);
  const { id } = await params;

  return <AssessmentRunnerClient assessmentId={id} />;
}
