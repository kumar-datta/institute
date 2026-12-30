"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Edit2, Plus, Trash2 } from "lucide-react";
import { FormError, Modal, sendJson } from "./ui/Modal";
import { inputClass, labelClass, primaryButton, secondaryButton } from "./ui/styles";

type Source = "DRIVE" | "LOCAL" | "S3";

interface Book {
  id: string;
  title: string;
  source: Source;
  location: string;
}

interface Lesson {
  id: string;
  title: string;
  lessonNumber: number;
  summary: string;
  textbookId: string;
}

interface Option {
  id: string;
  name: string;
}

const SOURCE_NAME: Record<Source, string> = {
  DRIVE: "Google Drive link",
  LOCAL: "File on this server",
  S3: "Amazon S3",
};

const LOCATION_HELP: Record<Source, string> = {
  DRIVE: "In Drive, set the file to “Anyone with the link”, then paste its link here.",
  LOCAL: "The name of a PDF in the project's textbooks folder.",
  S3: "Amazon S3 is not configured yet.",
};

type Editing =
  | { kind: "book"; item: Book | null }
  | { kind: "lesson"; item: Lesson | null }
  | { kind: "remove-book"; item: Book }
  | { kind: "remove-lesson"; item: Lesson };

export function ContentManagerClient({
  basePath,
  scope,
  grades,
  subjects,
  books,
  lessons,
}: {
  basePath: string;
  scope: { board: "CBSE" | "STATE"; gradeId: string; subjectId: string };
  grades: Option[];
  subjects: Option[];
  books: Book[];
  lessons: Lesson[];
}) {
  const router = useRouter();
  const [editing, setEditing] = useState<Editing | null>(null);
  const [source, setSource] = useState<Source>("DRIVE");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function go(next: Partial<typeof scope>) {
    const s = { ...scope, ...next };
    const query = new URLSearchParams({
      board: s.board,
      grade: s.gradeId,
      subject: s.subjectId,
    });
    router.push(`${basePath}?${query}`);
  }

  function open(next: Editing) {
    setError(null);
    if (next.kind === "book") setSource(next.item?.source ?? "DRIVE");
    setEditing(next);
  }

  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editing) return;
    const form = Object.fromEntries(new FormData(e.currentTarget));
    const removing = editing.kind === "remove-book" || editing.kind === "remove-lesson";
    const root =
      editing.kind === "book" || editing.kind === "remove-book"
        ? "/api/content/textbooks"
        : "/api/content/lessons";

    setSaving(true);
    setError(null);
    const result = await sendJson(
      editing.item ? `${root}/${editing.item.id}` : root,
      removing ? "DELETE" : editing.item ? "PATCH" : "POST",
      removing ? undefined : { ...scope, ...form }
    );
    setSaving(false);
    if (result.error) return setError(result.error);
    setEditing(null);
    router.refresh();
  }

  const bookTitle = new Map(books.map((b) => [b.id, b.title]));

  return (
    <>
      <div className="grid gap-3 rounded-panel border border-slate-300 bg-white p-4 sm:grid-cols-3">
        <label className={labelClass}>
          Board
          <select
            value={scope.board}
            onChange={(e) => go({ board: e.target.value as "CBSE" | "STATE" })}
            className={inputClass}
          >
            <option value="STATE">State Board</option>
            <option value="CBSE">CBSE</option>
          </select>
        </label>
        <label className={labelClass}>
          Class
          <select
            value={scope.gradeId}
            onChange={(e) => go({ gradeId: e.target.value })}
            className={inputClass}
          >
            {grades.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
        </label>
        <label className={labelClass}>
          Subject
          <select
            value={scope.subjectId}
            onChange={(e) => go({ subjectId: e.target.value })}
            className={inputClass}
          >
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      <section className="rounded-panel border border-slate-300 bg-white p-6">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-navy-800">Textbooks</h2>
          <button
            type="button"
            onClick={() => open({ kind: "book", item: null })}
            className={primaryButton}
          >
            <Plus className="h-4 w-4" />
            Add book
          </button>
        </div>
        {books.length === 0 ? (
          <p className="mt-4 text-sm text-slate-600">
            No books yet. Students see “Textbook coming soon”.
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-slate-200">
            {books.map((b) => (
              <li key={b.id} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-900">{b.title}</div>
                  <div className="truncate text-xs text-slate-600">
                    {SOURCE_NAME[b.source]}: {b.location}
                  </div>
                </div>
                <RowButtons
                  name={b.title}
                  onEdit={() => open({ kind: "book", item: b })}
                  onRemove={() => open({ kind: "remove-book", item: b })}
                />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-panel border border-slate-300 bg-white p-6">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-navy-800">Lessons</h2>
          <button
            type="button"
            onClick={() => open({ kind: "lesson", item: null })}
            className={primaryButton}
          >
            <Plus className="h-4 w-4" />
            Add lesson
          </button>
        </div>
        {lessons.length === 0 ? (
          <p className="mt-4 text-sm text-slate-600">
            No lessons yet. Add them so students can take a test on one lesson.
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-slate-200">
            {lessons.map((l) => (
              <li key={l.id} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-900">
                    {l.lessonNumber}. {l.title}
                  </div>
                  <div className="text-xs text-slate-600">
                    {l.textbookId ? bookTitle.get(l.textbookId) : "No book"}
                    {!l.summary && " · No summary, so AI questions will be general"}
                  </div>
                </div>
                <RowButtons
                  name={l.title}
                  onEdit={() => open({ kind: "lesson", item: l })}
                  onRemove={() => open({ kind: "remove-lesson", item: l })}
                />
              </li>
            ))}
          </ul>
        )}
      </section>

      {editing && (
        <Modal
          title={
            editing.kind === "book"
              ? editing.item
                ? "Edit book"
                : "Add book"
              : editing.kind === "lesson"
              ? editing.item
                ? "Edit lesson"
                : "Add lesson"
              : `Remove “${editing.item.title}”?`
          }
          onClose={() => setEditing(null)}
        >
          <form onSubmit={save} className="mt-4 space-y-4">
            <FormError message={error} />
            {editing.kind === "book" && (
              <>
                <label className={labelClass}>
                  Title
                  <input
                    name="title"
                    required
                    maxLength={200}
                    defaultValue={editing.item?.title}
                    className={inputClass}
                  />
                </label>
                <label className={labelClass}>
                  Where the book is kept
                  <select
                    name="source"
                    value={source}
                    onChange={(e) => setSource(e.target.value as Source)}
                    className={inputClass}
                  >
                    {(Object.keys(SOURCE_NAME) as Source[]).map((s) => (
                      <option key={s} value={s} disabled={s === "S3"}>
                        {SOURCE_NAME[s]}
                        {s === "S3" ? " (not configured)" : ""}
                      </option>
                    ))}
                  </select>
                </label>
                <label className={labelClass}>
                  {source === "DRIVE" ? "Drive link" : "File name"}
                  <input
                    name="location"
                    required
                    maxLength={1000}
                    defaultValue={editing.item?.location}
                    className={inputClass}
                  />
                  <span className="mt-1 block font-normal text-slate-600">
                    {LOCATION_HELP[source]}
                  </span>
                </label>
              </>
            )}
            {editing.kind === "lesson" && (
              <>
                <div className="grid gap-4 sm:grid-cols-[7rem_1fr]">
                  <label className={labelClass}>
                    Number
                    <input
                      name="lessonNumber"
                      type="number"
                      min={1}
                      max={99}
                      required
                      defaultValue={editing.item?.lessonNumber ?? lessons.length + 1}
                      className={inputClass}
                    />
                  </label>
                  <label className={labelClass}>
                    Title
                    <input
                      name="title"
                      required
                      maxLength={200}
                      defaultValue={editing.item?.title}
                      className={inputClass}
                    />
                  </label>
                </div>
                <label className={labelClass}>
                  Book
                  <select
                    name="textbookId"
                    defaultValue={editing.item?.textbookId ?? books[0]?.id ?? ""}
                    className={inputClass}
                  >
                    <option value="">No book</option>
                    {books.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.title}
                      </option>
                    ))}
                  </select>
                </label>
                <label className={labelClass}>
                  Short summary
                  <textarea
                    name="summary"
                    rows={4}
                    maxLength={2000}
                    defaultValue={editing.item?.summary}
                    className={inputClass}
                  />
                  <span className="mt-1 block font-normal text-slate-600">
                    The AI writes test questions from this, so list the main topics.
                  </span>
                </label>
              </>
            )}
            {editing.kind === "remove-book" && (
              <p className="text-sm text-slate-600">
                Students will no longer see this book. Its lessons stay, and the file in Drive is
                not deleted.
              </p>
            )}
            {editing.kind === "remove-lesson" && (
              <p className="text-sm text-slate-600">
                Students will no longer see this lesson. Their past test results stay.
              </p>
            )}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEditing(null)} className={secondaryButton}>
                Cancel
              </button>
              <button type="submit" disabled={saving} className={primaryButton}>
                {saving
                  ? "Saving..."
                  : editing.kind === "remove-book" || editing.kind === "remove-lesson"
                  ? "Remove"
                  : "Save"}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}

function RowButtons({
  name,
  onEdit,
  onRemove,
}: {
  name: string;
  onEdit: () => void;
  onRemove: () => void;
}) {
  return (
    <div className="flex shrink-0 gap-1.5">
      <button
        type="button"
        onClick={onEdit}
        aria-label={`Edit ${name}`}
        className="rounded-control border border-slate-300 p-1.5 text-slate-600 hover:bg-slate-100"
      >
        <Edit2 className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Remove ${name}`}
        className="rounded-control border border-slate-300 p-1.5 text-red-600 hover:bg-red-50"
      >
        <Trash2 className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
