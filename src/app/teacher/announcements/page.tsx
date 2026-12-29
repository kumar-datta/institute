import { Role } from "@prisma/client";
import { AnnouncementsPage } from "@/components/AnnouncementsPage";
import { requireRole } from "@/lib/auth";

export default async function Page() {
  const user = await requireRole([Role.TEACHER]);
  return <AnnouncementsPage user={user} />;
}
