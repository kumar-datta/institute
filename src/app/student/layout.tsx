import Link from "next/link";
import { Role } from "@prisma/client";
import { GraduationCap } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { LogoutButton } from "@/components/LogoutButton";

export default async function StudentLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireRole([Role.STUDENT]);
  const sp = user.studentProfile;
  const classBadge = sp
    ? `${sp.grade.name} · Sec ${sp.section.name}`
    : "Student";

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white">
              <GraduationCap className="h-5 w-5" />
            </div>
            <div className="leading-tight">
              <span className="block text-sm font-bold text-slate-900">
                Bala Edu Center
              </span>
              <span className="block text-xs text-indigo-600 font-medium">
                Student Portal
              </span>
            </div>
          </Link>

          <div className="flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <div className="text-sm font-semibold text-slate-900">
                {user.name}
              </div>
              <div className="text-xs font-medium text-indigo-600">
                {classBadge}
              </div>
            </div>
            <span className="rounded-full bg-indigo-100 px-2.5 py-1 text-xs font-semibold text-indigo-700 sm:hidden">
              {classBadge}
            </span>
            <LogoutButton />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl p-4 sm:p-6 lg:p-8">{children}</main>
    </div>
  );
}
