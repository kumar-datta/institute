import { Role } from "@prisma/client";
import { ResultsPage } from "@/components/ResultsPage";
import { requireRole } from "@/lib/auth";

export default async function Page() {
  const user = await requireRole([Role.TEACHER]);
  return <ResultsPage viewer={user} basePath="/teacher/results" />;
}
