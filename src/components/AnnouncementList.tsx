import type { AnnouncementItem } from "@/lib/announcements";
import { formatDate } from "@/lib/time";
import { RemoveAnnouncement } from "./AnnouncementForm";

const AUDIENCE_LABEL = {
  EVERYONE: "Everyone",
  STUDENTS: "Students",
  TEACHERS: "Teachers",
} as const;

export function AnnouncementList({
  items,
  canRemove,
}: {
  items: AnnouncementItem[];
  canRemove?: (item: AnnouncementItem) => boolean;
}) {
  if (items.length === 0) {
    return (
      <p className="rounded-panel border border-slate-300 bg-white p-6 text-sm text-slate-600">
        No announcements yet.
      </p>
    );
  }
  return (
    <ul className="space-y-3">
      {items.map((a) => (
        <li key={a.id} className="rounded-panel border border-slate-300 bg-white p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="font-bold text-slate-900">{a.title}</h3>
              <p className="text-xs text-slate-600">
                {a.author.name}, {formatDate(a.createdAt)} · {AUDIENCE_LABEL[a.audience]}
                {a.grade && `, ${a.grade.name}${a.section ? ` ${a.section.name}` : ""}`}
              </p>
            </div>
            {canRemove?.(a) && <RemoveAnnouncement id={a.id} title={a.title} />}
          </div>
          <p className="mt-2 whitespace-pre-wrap break-words text-sm text-slate-700">{a.body}</p>
        </li>
      ))}
    </ul>
  );
}
