"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { FormError, sendJson } from "./ui/Modal";
import { inputClass, labelClass, primaryButton } from "./ui/styles";

export function NoteForm({ studentId }: { studentId: string }) {
  const router = useRouter();
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const result = await sendJson("/api/teacher/notes", "POST", { studentId, text: note });
    setSaving(false);
    if (result.error) return setError(result.error);
    setNote("");
    router.refresh();
  }

  return (
    <form onSubmit={save} className="space-y-3">
      <FormError message={error} />
      <label className={labelClass}>
        New note
        <textarea
          rows={3}
          required
          maxLength={2000}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          className={inputClass}
        />
        <span className="mt-1 block font-normal text-slate-600">
          The Admin, headmaster and class in-charge can read this. Students cannot.
        </span>
      </label>
      <button type="submit" disabled={saving} className={primaryButton}>
        {saving ? "Saving..." : "Add note"}
      </button>
    </form>
  );
}
