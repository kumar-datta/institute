import { Role } from "@prisma/client";
import { StudentProgressPage } from "@/components/StudentProgressPage";
import { requireRole } from "@/lib/auth";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireRole([Role.ADMIN]);
  const { id } = await params;
  return <StudentProgressPage viewer={user} studentId={id} basePath="/admin/results" />;
}
