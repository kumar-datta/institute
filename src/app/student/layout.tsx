import { Role } from "@prisma/client";
import { PortalShell } from "@/components/PortalShell";
import { requireRole } from "@/lib/auth";

const STUDENT_NAV = [
  { label: "Home", href: "/student" },
  { label: "CBSE", href: "/student/board/cbse" },
  { label: "State Board", href: "/student/board/state" },
  { label: "Take a Test", href: "/student/prepare" },
  { label: "My Results", href: "/student/history", also: ["/student/assessments/"] },
  { label: "My Fees", href: "/student/fees" },
  { label: "Announcements", href: "/student/announcements" },
  { label: "Change Password", href: "/change-password" },
];

export default async function StudentLayout({ children }: { children: React.ReactNode }) {
  const user = await requireRole([Role.STUDENT]);
  const sp = user.studentProfile;
  return (
    <PortalShell
      userName={user.name}
      roleLabel="Student"
      detail={sp ? `${sp.grade.name}, Section ${sp.section.name}` : "Student"}
      navItems={STUDENT_NAV}
    >
      {children}
    </PortalShell>
  );
}
