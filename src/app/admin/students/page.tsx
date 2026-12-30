import { Role } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { hasPasskey } from "@/lib/identity-check";
import { listMentors } from "@/lib/mentors";
import { classFees } from "@/lib/class-fees";
import { dayKey } from "@/lib/time";
import { studentRows } from "@/lib/student-rows";
import { AdminStudentsClient } from "@/components/AdminStudentsClient";

export default async function AdminStudentsPage({
  searchParams,
}: {
  searchParams: Promise<{ action?: string }>;
}) {
  const user = await requireRole([Role.ADMIN]);
  const params = await searchParams;

  const [students, fees, sections, mentors, unlocked] = await Promise.all([
    studentRows(),
    classFees(),
    prisma.section.findMany({ orderBy: { name: "asc" } }),
    listMentors(),
    hasPasskey(user.id),
  ]);

  return (
    <AdminStudentsClient
      initialStudents={students}
      grades={fees}
      today={dayKey(new Date())}
      sections={sections.map((s) => ({ id: s.id, name: s.name }))}
      mentors={mentors}
      locked={!unlocked}
      openAddInitially={params.action === "add"}
    />
  );
}
