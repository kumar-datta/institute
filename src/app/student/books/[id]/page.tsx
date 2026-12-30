import { notFound } from "next/navigation";
import { Role } from "@prisma/client";
import { ExternalLink } from "lucide-react";
import { PageHeader } from "@/components/ui/PageHeader";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { studentContentWhere } from "@/lib/student-content";
import { getTextbookView } from "@/lib/textbook-source";

export default async function StudentBookPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requireRole([Role.STUDENT]);
  const { id } = await params;
  const where = studentContentWhere(user);
  if (!where) notFound();

  const book = await prisma.textbook.findFirst({ where: { ...where, id } });
  if (!book) notFound();
  const view = getTextbookView(book);

  return (
    <div className="space-y-4">
      <PageHeader
        title={book.title}
        back={{
          href: `/student/subjects/${book.subjectId}?board=${book.board.toLowerCase()}`,
          label: "Back to lessons",
        }}
      >
        {view.kind === "embed" && (
          <a
            href={view.openUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2 text-sm font-semibold text-indigo-700 hover:bg-indigo-100"
          >
            {view.openLabel}
            <ExternalLink className="h-4 w-4" />
          </a>
        )}
      </PageHeader>
      {view.kind === "embed" ? (
        <iframe
          src={view.embedUrl}
          title={book.title}
          className="h-[78vh] w-full rounded-2xl border border-slate-200 bg-white"
          allow="fullscreen"
        />
      ) : (
        <p className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-700">
          {view.message}
        </p>
      )}
    </div>
  );
}
