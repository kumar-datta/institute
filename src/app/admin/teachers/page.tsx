import { Role } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import {
  AdminTeachersClient,
  TeacherRow,
} from "@/components/AdminTeachersClient";

export default async function AdminTeachersPage({
  searchParams,
}: {
  searchParams: Promise<{ action?: string }>;
}) {
  await requireRole([Role.ADMIN]);
  const params = await searchParams;

  const [teachers, grades, sections, subjects] = await Promise.all([
    prisma.user.findMany({
      where: { role: Role.TEACHER },
      include: {
        teacherProfile: {
          include: {
            assignments: {
              include: {
                grade: true,
                section: true,
                subject: true,
              },
            },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.grade.findMany({ orderBy: { level: "asc" } }),
    prisma.section.findMany({ orderBy: { name: "asc" } }),
    prisma.subject.findMany({ orderBy: { name: "asc" } }),
  ]);

  const initialTeachers: TeacherRow[] = teachers.map((t) => ({
    id: t.id,
    loginId: t.loginId,
    name: t.name,
    email: t.email,
    status: t.status,
    employeeId: t.teacherProfile?.employeeId ?? t.loginId,
    phone: t.teacherProfile?.phone ?? "",
    designation: t.teacherProfile?.designation ?? "",
    assignments:
      t.teacherProfile?.assignments.map((a) => ({
        id: a.id,
        gradeId: a.gradeId,
        gradeName: a.grade.name,
        sectionId: a.sectionId,
        sectionName: a.section.name,
        subjectId: a.subjectId,
        subjectName: a.subject.name,
      })) ?? [],
  }));

  return (
    <AdminTeachersClient
      initialTeachers={initialTeachers}
      grades={grades.map((g) => ({ id: g.id, name: g.name }))}
      sections={sections.map((s) => ({ id: s.id, name: s.name }))}
      subjects={subjects.map((sub) => ({ id: sub.id, name: sub.name }))}
      openAddInitially={params.action === "add"}
    />
  );
}
