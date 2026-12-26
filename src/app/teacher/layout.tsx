import { Role } from "@prisma/client";
import { requireRole } from "@/lib/auth";
import { PortalShell } from "@/components/PortalShell";

const TEACHER_NAV = [
  { label: "Dashboard", href: "/teacher" },
  { label: "Textbooks & Resources", href: "#textbooks", badge: "Phase 2" },
  { label: "Question Bank", href: "#question-bank", badge: "Phase 2" },
  { label: "Assessments", href: "#assessments", badge: "Phase 2" },
  { label: "Announcements", href: "#announcements", badge: "Phase 2" },
  { label: "Change Password", href: "/change-password" },
];

export default async function TeacherLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireRole([Role.TEACHER]);

  return (
    <PortalShell
      instituteName="Bala Edu Center"
      userName={user.name}
      roleLabel="Teacher"
      navItems={TEACHER_NAV}
    >
      {children}
    </PortalShell>
  );
}
