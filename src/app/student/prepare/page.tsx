import { Role } from "@prisma/client";
import { requireRole } from "@/lib/auth";
import { PrepareWizardClient } from "@/components/PrepareWizardClient";

export default async function StudentPreparePage() {
  const user = await requireRole([Role.STUDENT]);
  const sp = user.studentProfile;
  const subjects =
    sp?.grade?.subjects.map((gs) => ({
      id: gs.subject.id,
      name: gs.subject.name,
    })) ?? [];

  return (
    <PrepareWizardClient
      subjects={subjects}
      gradeName={sp?.grade?.name ?? "Your Class"}
    />
  );
}
