import { Role } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { listMentors } from "@/lib/mentors";
import {
  AdminStudentsClient,
  StudentRow,
} from "@/components/AdminStudentsClient";

export default async function AdminStudentsPage({
  searchParams,
}: {
  searchParams: Promise<{ action?: string }>;
}) {
  await requireRole([Role.ADMIN]);
  const params = await searchParams;

  const [students, grades, sections, mentors] = await Promise.all([
    prisma.user.findMany({
      where: { role: Role.STUDENT },
      include: {
        studentProfile: {
          include: {
            grade: true,
            section: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.grade.findMany({ where: { isOffered: true }, orderBy: { level: "asc" } }),
    prisma.section.findMany({ orderBy: { name: "asc" } }),
    listMentors(),
  ]);

  const initialStudents: StudentRow[] = students.map((s) => ({
    id: s.id,
    loginId: s.loginId,
    name: s.name,
    status: s.status,
    studentId: s.studentProfile?.studentId ?? s.loginId,
    admissionNumber: s.studentProfile?.admissionNumber ?? "",
    gradeId: s.studentProfile?.gradeId ?? "",
    gradeName: s.studentProfile?.grade?.name ?? "",
    sectionId: s.studentProfile?.sectionId ?? "",
    sectionName: s.studentProfile?.section?.name ?? "",
    rollNumber: s.studentProfile?.rollNumber ?? "",
    guardianName: s.studentProfile?.guardianName ?? "",
    guardianPhone: s.studentProfile?.guardianPhone ?? "",
    board: s.studentProfile?.board ?? "STATE",
    mentorId: s.studentProfile?.mentorId ?? "",
  }));

  return (
    <AdminStudentsClient
      initialStudents={initialStudents}
      grades={grades.map((g) => ({ id: g.id, name: g.name }))}
      sections={sections.map((s) => ({ id: s.id, name: s.name }))}
      mentors={mentors}
      openAddInitially={params.action === "add"}
    />
  );
}
