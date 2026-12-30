import { Role } from "@prisma/client";
import { Portal } from "@/components/Portal";
import { requireRole } from "@/lib/auth";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  return <Portal user={await requireRole([Role.ADMIN])}>{children}</Portal>;
}
