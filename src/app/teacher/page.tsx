import Link from "next/link";
import { Role } from "@prisma/client";
import {
  BookOpen,
  ClipboardCheck,
  KeyRound,
  UserCheck,
  Mail,
  Phone,
  Briefcase,
} from "lucide-react";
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
            icon: ClipboardCheck,
            href: "/teacher/results",
          },
        ]
      : []),
    ...(subjects.length > 0
      ? [
          {
            title: "Books and lessons",
            description: "Add textbooks and lessons for the subjects you teach.",
            icon: BookOpen,
            href: "/teacher/content",
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">
          Welcome, {user.name}
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          {role}
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Profile Card */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-100 text-indigo-700">
              <UserCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Teacher Profile
              </h2>
              <p className="text-xs font-mono text-indigo-600">
                {profile?.employeeId ?? user.loginId}
              </p>
            </div>
          </div>

          <dl className="mt-5 space-y-3 text-sm">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <dt className="flex items-center gap-2 text-slate-500">
                <Briefcase className="h-4 w-4" />
                Designation
              </dt>
              <dd className="font-medium text-slate-900">
                {profile?.designation || "Faculty Member"}
              </dd>
            </div>
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <dt className="flex items-center gap-2 text-slate-500">
                <Mail className="h-4 w-4" />
                Email
              </dt>
              <dd className="font-medium text-slate-900">
                {user.email || "Not provided"}
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="flex items-center gap-2 text-slate-500">
                <Phone className="h-4 w-4" />
                Phone
              </dt>
              <dd className="font-medium text-slate-900">
                {profile?.phone || "Not provided"}
              </dd>
            </div>
          </dl>

          <div className="mt-5 pt-4 border-t border-slate-100">
            <Link
              href="/change-password"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition"
            >
              <KeyRound className="h-3.5 w-3.5" />
              Change Password
            </Link>
          </div>
        </div>

        {/* Assigned Classes / Subjects */}
        {(assignments.length > 0 || profile?.type === "SUBJECT_TEACHER") && (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <h2 className="text-base font-bold text-slate-900">
              Assigned Classes &amp; Subjects
            </h2>
            {assignments.length === 0 ? (
              <div className="mt-4 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-sm text-slate-600">
                No classes assigned yet. Contact the Admin.
              </div>
            ) : (
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {assignments.map((a) => (
                  <div
                    key={a.id}
                    className="rounded-xl border border-indigo-100 bg-indigo-50/50 p-4"
                  >
                    <div className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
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
          {modules.map(({ title, description, icon: Icon, href }) => (
            <Link
              key={href}
              href={href}
              className="rounded-2xl border border-indigo-200 bg-white p-5 shadow-xs transition hover:border-indigo-400"
            >
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-100 text-indigo-700">
                <Icon className="h-5 w-5" />
              </div>
              <h3 className="mt-4 font-bold text-slate-900">{title}</h3>
              <p className="mt-1 text-xs text-slate-500">{description}</p>
            </Link>
          ))}
        </div>
      )}

      <div className="space-y-4">
        <h2 className="text-base font-bold text-slate-900">Latest announcements</h2>
        <AnnouncementList items={announcements} />
      </div>
    </div>
  );
}
