import { Role } from "@prisma/client";
import { Portal } from "@/components/Portal";
import { requireRole } from "@/lib/auth";

export default async function TeacherLayout({ children }: { children: React.ReactNode }) {
  return <Portal user={await requireRole([Role.TEACHER])}>{children}</Portal>;
}
