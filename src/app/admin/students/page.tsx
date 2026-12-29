import { Role } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { listMentors } from "@/lib/mentors";
import { classFees } from "@/lib/class-fees";
import { dayKey } from "@/lib/time";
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

  const [students, fees, sections, mentors] = await Promise.all([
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
    classFees(),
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
    email: s.studentProfile?.email ?? "",
    board: s.studentProfile?.board ?? "STATE",
    mentorId: s.studentProfile?.mentorId ?? "",
    courseType: s.studentProfile?.courseType ?? "FULL_TIME",
    joinedOn: s.studentProfile?.joinedOn ? dayKey(s.studentProfile.joinedOn) : "",
    monthlyFeePaise: s.studentProfile?.monthlyFeePaise ?? null,
  }));

  return (
    <AdminStudentsClient
      initialStudents={initialStudents}
      grades={fees}
      today={dayKey(new Date())}
      sections={sections.map((s) => ({ id: s.id, name: s.name }))}
      mentors={mentors}
      openAddInitially={params.action === "add"}
    />
  );
}
