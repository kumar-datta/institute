import { Role } from "@prisma/client";
import { requireRole } from "@/lib/auth";
import { canSeeResults, manageableSubjects } from "@/lib/teacher-scope";
import { PortalShell } from "@/components/PortalShell";

export default async function TeacherLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireRole([Role.TEACHER]);

  const subjects = await manageableSubjects(user);
  const nav = [
    { label: "Dashboard", href: "/teacher" },
    ...(canSeeResults(user) ? [{ label: "Results", href: "/teacher/results" }] : []),
    ...(subjects.length > 0 ? [{ label: "Books and Lessons", href: "/teacher/content" }] : []),
    { label: "Announcements", href: "/teacher/announcements" },
    { label: "Change Password", href: "/change-password" },
  ];

  return (
    <PortalShell
      instituteName="Bala Edu Center"
      userName={user.name}
      roleLabel="Teacher"
      navItems={nav}
    >
      {children}
    </PortalShell>
  );
}
