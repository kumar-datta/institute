import { Role } from "@prisma/client";
import { requireRole } from "@/lib/auth";
import { PortalShell } from "@/components/PortalShell";

const ADMIN_NAV = [
  { label: "Dashboard", href: "/admin" },
  { label: "Teachers", href: "/admin/teachers" },
  { label: "Students", href: "/admin/students" },
  { label: "Books and Lessons", href: "/admin/content" },
  { label: "Change Password", href: "/change-password" },
];

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireRole([Role.ADMIN]);

  return (
    <PortalShell
      instituteName="Bala Edu Center"
      userName={user.name}
      roleLabel="Admin"
      navItems={ADMIN_NAV}
    >
      {children}
    </PortalShell>
  );
}
