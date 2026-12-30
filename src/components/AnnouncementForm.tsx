"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { FormError, Modal, sendJson } from "./ui/Modal";
import { inputClass, labelClass, primaryButton, secondaryButton } from "./ui/styles";

interface Option {
  id: string;
  name: string;
}

export function AnnouncementForm({
  grades,
  sections,
  fixedClass,
}: {
  grades: Option[];
  sections: Option[];
  /** Set for an in-charge teacher, who can only post to one class. */
  fixedClass: string | null;
}) {
  const router = useRouter();
  const [gradeId, setGradeId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function post(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    setSaving(true);
    setError(null);
    const result = await sendJson(
      "/api/announcements",
      "POST",
      Object.fromEntries(new FormData(form))
    );
    setSaving(false);
    if (result.error) return setError(result.error);
    form.reset();
    setGradeId("");
    router.refresh();
  }

  return (
    <form onSubmit={post} className="space-y-4 rounded-panel border border-slate-300 bg-white p-6">
      <h2 className="text-lg font-semibold text-navy-800">New announcement</h2>
      <FormError message={error} />
      <label className={labelClass}>
        Title
        <input name="title" required maxLength={150} className={inputClass} />
      </label>
      <label className={labelClass}>
        Message
        <textarea name="body" required rows={3} maxLength={3000} className={inputClass} />
      </label>
      <div className="grid gap-4 sm:grid-cols-3">
        <label className={labelClass}>
          Who sees it
          <select name="audience" className={inputClass}>
            <option value="EVERYONE">Students and teachers</option>
            <option value="STUDENTS">Students only</option>
            <option value="TEACHERS">Teachers only</option>
          </select>
        </label>
        {fixedClass ? (
          <p className="self-end pb-2 text-sm text-slate-600">Posts to {fixedClass}</p>
        ) : (
          <>
            <label className={labelClass}>
              Class
              <select
                name="gradeId"
                value={gradeId}
                onChange={(e) => setGradeId(e.target.value)}
                className={inputClass}
              >
                <option value="">All classes</option>
                {grades.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </label>
            <label className={labelClass}>
              Section
              <select name="sectionId" disabled={!gradeId} className={inputClass}>
                <option value="">All sections</option>
                {sections.map((s) => (
                  <option key={s.id} value={s.id}>
                    Section {s.name}
                  </option>
                ))}
              </select>
            </label>
          </>
        )}
      </div>
      <div className="flex justify-end">
        <button type="submit" disabled={saving} className={primaryButton}>
          {saving ? "Posting..." : "Post"}
        </button>
      </div>
    </form>
  );
}

export function RemoveAnnouncement({ id, title }: { id: string; title: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    const result = await sendJson(`/api/announcements/${id}`, "DELETE");
    if (result.error) return setError(result.error);
    setOpen(false);
    router.refresh();
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Remove ${title}`}
        className="text-xs font-semibold text-red-700"
      >
        Remove
      </button>
      {open && (
        <Modal title="Remove this announcement?" onClose={() => setOpen(false)}>
          <div className="mt-3 space-y-4">
            <FormError message={error} />
            <p className="text-sm text-slate-600">“{title}” will no longer be shown to anyone.</p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setOpen(false)} className={secondaryButton}>
                Cancel
              </button>
              <button type="button" onClick={remove} className={primaryButton}>
                Remove
              </button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
