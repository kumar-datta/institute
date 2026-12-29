import type { getCurrentUser } from "@/lib/auth";
import { listAnnouncements } from "@/lib/announcements";
import { prisma } from "@/lib/db";
import { announcementScope } from "@/lib/teacher-scope";
import { AnnouncementForm } from "./AnnouncementForm";
import { AnnouncementList } from "./AnnouncementList";
import { PageHeader } from "./ui/PageHeader";

type SignedInUser = NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>;

export async function AnnouncementsPage({
  user,
  back,
}: {
  user: SignedInUser;
  back?: { href: string; label: string };
}) {
  const scope = announcementScope(user);
  const [items, grades, sections] = await Promise.all([
    listAnnouncements(user),
    prisma.grade.findMany({ where: { isOffered: true }, orderBy: { level: "asc" } }),
    prisma.section.findMany({ orderBy: { name: "asc" } }),
  ]);
  const fixedClass =
    scope && scope !== "ALL"
      ? `${grades.find((g) => g.id === scope.gradeId)?.name ?? "your class"} ${
          sections.find((s) => s.id === scope.sectionId)?.name ?? ""
        }`.trim()
      : null;

  return (
    <div className="space-y-6">
      <PageHeader title="Announcements" back={back} />
      {scope && (
        <AnnouncementForm
          grades={grades.map(({ id, name }) => ({ id, name }))}
          sections={sections.map(({ id, name }) => ({ id, name }))}
          fixedClass={fixedClass}
        />
      )}
      <AnnouncementList
        items={items}
        canRemove={(a) => user.role === "ADMIN" || a.authorId === user.id}
      />
    </div>
  );
}
