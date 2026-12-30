import type { getCurrentUser } from "@/lib/auth";
import { canSeeResults, manageableSubjects } from "@/lib/teacher-scope";
import { TEACHER_TYPE_LABEL } from "@/lib/teacher-types";
import { NavItem, PortalShell } from "./PortalShell";

type User = NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>;

const CHANGE_PASSWORD = { label: "Change Password", href: "/change-password" };

const ADMIN_NAV: NavItem[] = [
  { label: "Dashboard", href: "/admin" },
  { label: "Teachers", href: "/admin/teachers" },
  { label: "Students", href: "/admin/students" },
  { label: "Fees", href: "/admin/fees" },
  { label: "Results", href: "/admin/results" },
  { label: "Announcements", href: "/admin/announcements" },
  { label: "Identity Check", href: "/admin/security" },
  CHANGE_PASSWORD,
];

const STUDENT_NAV: NavItem[] = [
  { label: "Home", href: "/student" },
  { label: "CBSE", href: "/student/board/cbse" },
  { label: "State Board", href: "/student/board/state" },
  { label: "Take a Test", href: "/student/prepare" },
  { label: "My Results", href: "/student/history", also: ["/student/assessments/"] },
  { label: "My Fees", href: "/student/fees" },
  { label: "Announcements", href: "/student/announcements" },
  CHANGE_PASSWORD,
];

async function teacherNav(user: User): Promise<NavItem[]> {
  const subjects = await manageableSubjects(user);
  return [
    { label: "Dashboard", href: "/teacher" },
    ...(canSeeResults(user) ? [{ label: "Results", href: "/teacher/results" }] : []),
    ...(subjects.length > 0 ? [{ label: "Books and Lessons", href: "/teacher/content" }] : []),
    { label: "Announcements", href: "/teacher/announcements" },
    CHANGE_PASSWORD,
  ];
}

/** The header and menu of the signed-in person's own portal. */
export async function Portal({ user, children }: { user: User; children: React.ReactNode }) {
  const sp = user.studentProfile;
  const frame =
    user.role === "ADMIN"
      ? { roleLabel: "Admin", detail: "School office", navItems: ADMIN_NAV }
      : user.role === "TEACHER"
        ? {
            roleLabel: "Teacher",
            detail: TEACHER_TYPE_LABEL[user.teacherProfile?.type ?? "OTHER"],
            navItems: await teacherNav(user),
          }
        : {
            roleLabel: "Student",
            detail: sp ? `${sp.grade.name}, Section ${sp.section.name}` : "Student",
            navItems: STUDENT_NAV,
          };
  return (
    <PortalShell userName={user.name} {...frame}>
      {children}
    </PortalShell>
  );
}
