import { Role } from "@prisma/client";
import { requireRole } from "@/lib/auth";
import { canSeeResults, manageableSubjects } from "@/lib/teacher-scope";
import { TEACHER_TYPE_LABEL } from "@/lib/teacher-types";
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
      userName={user.name}
      roleLabel="Teacher"
      detail={TEACHER_TYPE_LABEL[user.teacherProfile?.type ?? "OTHER"]}
      navItems={nav}
    >
      {children}
    </PortalShell>
  );
}
