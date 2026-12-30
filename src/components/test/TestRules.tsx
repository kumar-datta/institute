"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormError, sendJson } from "@/components/ui/Modal";
import { primaryButton, secondaryButton } from "@/components/ui/styles";
import { enterFullScreen, leaveFullScreen } from "./full-screen";
import { Heading, TestHeading } from "./TestHeading";
import { VoicePermission } from "./voice";

export function TestRules({
  testId,
  heading,
  questionCount,
  minutes,
}: {
  testId: string;
  heading: Heading;
  questionCount: number;
  minutes: number;
}) {
  const router = useRouter();
  const [agreed, setAgreed] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function start() {
    setStarting(true);
    setError(null);
    // Full screen comes first, so entering it never uses up test time.
    if (!(await enterFullScreen())) {
      setStarting(false);
      return setError("Your browser did not open full screen. Press Start to try again.");
    }
    const result = await sendJson(`/api/student/assessments/${testId}/start`, "POST");
    if (result.error) {
      await leaveFullScreen();
      setStarting(false);
      return setError(result.error);
    }
    router.refresh();
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5 rounded-panel border border-slate-300 bg-white p-6">
      <TestHeading heading={heading} />
      <div className="flex gap-6 rounded-control bg-navy-50 px-4 py-3 text-sm text-navy-900">
        <span>
          <strong>{questionCount}</strong> question{questionCount === 1 ? "" : "s"}
        </span>
        <span>
          <strong>{minutes}</strong> minutes
        </span>
      </div>
      <div>
        <h2 className="text-lg font-semibold text-navy-800">
          Rules for this test
        </h2>
        <ul className="mt-3 list-disc space-y-1.5 pl-5 text-base text-slate-700">
          <li>
            The test opens in full screen, then the timer starts. It cannot be paused.
          </li>
          <li>
            <strong>Do not leave full screen.</strong> If you press Esc or leave it in any other
            way, your test is submitted at once.
          </li>
          <li>
            Stay on this page. If you switch tabs, open another app, reload or go back, your test is
            submitted at once.
          </li>
          <li>Copying, pasting, right-clicking and printing are switched off.</li>
          <li>Your answers are saved as you go. When time runs out, the test is submitted.</li>
          <li>
            If your device has no full screen, such as an iPhone, the test opens without it. The other
            rules still apply.
          </li>
          <li>You can submit only once. We record how the test ended.</li>
        </ul>
      </div>
      {heading.category === "DESCRIPTIVE" && <VoicePermission />}
      <label className="flex items-start gap-2.5 text-base font-semibold text-slate-900">
        <input
          type="checkbox"
          checked={agreed}
          onChange={(e) => setAgreed(e.target.checked)}
          className="mt-1 h-4 w-4 accent-navy-600"
        />
        I have read the rules and I am ready.
      </label>
      <FormError message={error} />
      <div className="flex justify-end gap-2">
        <Link href="/student/prepare" className={secondaryButton}>
          Not now
        </Link>
        <button
          type="button"
          onClick={start}
          disabled={!agreed || starting}
          className={primaryButton}
        >
          {starting ? "Starting..." : "Start"}
        </button>
      </div>
    </div>
  );
}
