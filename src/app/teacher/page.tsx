import { Role } from "@prisma/client";
import { LinkCard } from "@/components/ui/LinkCard";
import { panelClass } from "@/components/ui/styles";
import { AnnouncementList } from "@/components/AnnouncementList";
import { listAnnouncements } from "@/lib/announcements";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { canSeeResults, manageableSubjects } from "@/lib/teacher-scope";
import { TEACHER_TYPE_LABEL } from "@/lib/teacher-types";

export default async function TeacherDashboardPage() {
  const user = await requireRole([Role.TEACHER]);
  const profile = user.teacherProfile;
  const assignments = profile?.assignments ?? [];
  const [subjects, announcements, inCharge, mentees] = await Promise.all([
    manageableSubjects(user),
    listAnnouncements(user, 3),
    profile?.type === "IN_CHARGE"
      ? prisma.teacherProfile.findUnique({
          where: { id: profile.id },
          select: { inChargeGrade: true, inChargeSection: true },
        })
      : null,
    profile?.type === "MENTOR"
      ? prisma.studentProfile.count({
          where: { mentorId: profile.id, user: { status: "ACTIVE" } },
        })
      : 0,
  ]);
  const role = !profile
    ? "Teacher"
    : profile.type === "IN_CHARGE"
    ? `${TEACHER_TYPE_LABEL.IN_CHARGE}, ${inCharge?.inChargeGrade?.name ?? "no class yet"} ${
        inCharge?.inChargeSection?.name ?? ""
      }`.trim()
    : profile.type === "MENTOR"
    ? `${TEACHER_TYPE_LABEL.MENTOR} for ${mentees} student${mentees === 1 ? "" : "s"}`
    : TEACHER_TYPE_LABEL[profile.type];
  const modules = [
    ...(canSeeResults(user)
      ? [
          {
            title: "Student results",
            description: "Scores and progress for the students you look after.",
            href: "/teacher/results",
          },
        ]
      : []),
    ...(subjects.length > 0
      ? [
          {
            title: "Books and lessons",
            description: "Add textbooks and lessons for the subjects you teach.",
            href: "/teacher/content",
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold text-navy-800 sm:text-3xl">
          Welcome, {user.name}
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          {role}
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section aria-labelledby="details-title" className={panelClass}>
          <h2
            id="details-title"
            className="border-b border-slate-300 px-5 py-3 text-lg font-semibold text-navy-800"
          >
            Teacher Details
          </h2>
          <dl className="divide-y divide-slate-200 px-5 py-2 text-sm">
            {[
              ["Employee ID", profile?.employeeId ?? user.loginId],
              ["Designation", profile?.designation || "Not given"],
              ["Email", user.email || "Not given"],
              ["Phone", profile?.phone || "Not given"],
            ].map(([label, value]) => (
              <div key={label} className="flex justify-between gap-4 py-2.5">
                <dt className="text-slate-600">{label}</dt>
                <dd className="break-all text-right font-semibold">{value}</dd>
              </div>
            ))}
          </dl>
        </section>

        {/* Assigned Classes / Subjects */}
        {(assignments.length > 0 || profile?.type === "SUBJECT_TEACHER") && (
          <div className="rounded-panel border border-slate-300 bg-white p-6">
            <h2 className="text-lg font-semibold text-navy-800">
              Assigned Classes and Subjects
            </h2>
            {assignments.length === 0 ? (
              <div className="mt-4 rounded-control border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-sm text-slate-600">
                No classes assigned yet. Contact the Admin.
              </div>
            ) : (
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {assignments.map((a) => (
                  <div
                    key={a.id}
                    className="rounded-control border border-slate-300 bg-slate-50 p-4"
                  >
                    <div className="text-xs font-semibold text-slate-600">
                      {a.grade.name} · Section {a.section.name}
                    </div>
                    <div className="mt-1 font-bold text-slate-900">
                      {a.subject.name}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {modules.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {modules.map((page) => (
            <LinkCard key={page.href} {...page} />
          ))}
        </div>
      )}

      <div className="space-y-4">
        <h2 className="text-lg font-semibold text-navy-800">Latest announcements</h2>
        <AnnouncementList items={announcements} />
      </div>
    </div>
  );
}
