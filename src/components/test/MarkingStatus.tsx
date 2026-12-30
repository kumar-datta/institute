"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { sendJson } from "@/components/ui/Modal";
import { primaryButton } from "@/components/ui/styles";

const CHECK_EVERY_MS = 4000;

export function MarkingStatus({ testId, marking }: { testId: string; marking: boolean }) {
  const router = useRouter();
  const [message, setMessage] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!marking) return;
    const timer = window.setInterval(() => router.refresh(), CHECK_EVERY_MS);
    return () => window.clearInterval(timer);
  }, [marking, router]);

  async function retry() {
    setSending(true);
    setMessage(null);
    const result = await sendJson(`/api/student/assessments/${testId}/mark`, "POST");
    setSending(false);
    if (result.error) return setMessage(result.error);
    setMessage("Marking has started. This page will update when it is ready.");
    window.setTimeout(() => router.refresh(), 1500);
  }

  if (marking) {
    return (
      <p className="flex items-center gap-2 rounded-panel border border-navy-200 bg-navy-50 p-5 text-sm text-navy-900">
        <Loader2 className="h-4 w-4 animate-spin" />
        Your answers are saved and are being marked. This can take a minute.
      </p>
    );
  }
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-panel border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
      <div>
        <strong>Marking pending.</strong> Your answers are saved.
        {message && <p role="status" className="mt-1">{message}</p>}
      </div>
      <button type="button" onClick={retry} disabled={sending} className={primaryButton}>
        {sending ? "Trying..." : "Try marking again"}
      </button>
    </div>
  );
}
