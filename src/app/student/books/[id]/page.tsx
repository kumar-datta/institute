import { notFound } from "next/navigation";
import { Role } from "@prisma/client";
import { ExternalLink } from "lucide-react";
import { PageHeader } from "@/components/ui/PageHeader";
import { recordView } from "@/lib/activity";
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
  await recordView("OPEN_BOOK", user.id, { id: book.id, title: book.title });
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
            className="inline-flex items-center gap-2 rounded-control border border-navy-200 bg-navy-50 px-4 py-2 text-sm font-semibold text-navy-700 hover:bg-navy-100"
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
          className="h-[78vh] w-full rounded-panel border border-slate-300 bg-white"
          allow="fullscreen"
        />
      ) : (
        <p className="rounded-panel border border-slate-300 bg-white p-6 text-sm text-slate-700">
          {view.message}
        </p>
      )}
    </div>
  );
}
