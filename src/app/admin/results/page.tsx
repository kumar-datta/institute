import { Role } from "@prisma/client";
import { ResultsPage } from "@/components/ResultsPage";
import { requireRole } from "@/lib/auth";

export default async function Page() {
  const user = await requireRole([Role.ADMIN]);
  return <ResultsPage viewer={user} basePath="/admin/results" />;
}
