"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Modal } from "@/components/ui/Modal";
import { primaryButton, secondaryButton } from "@/components/ui/styles";
import { hasFullScreen, leaveFullScreen } from "./full-screen";
import { Heading, TestHeading } from "./TestHeading";
import { languageFor, useVoice, VoiceControls } from "./voice";

type Answer = { selectedOption?: string; mapping?: Record<string, string>; text?: string };
type Reason = "STUDENT" | "TIME" | "TAB_SWITCH" | "EXIT_FULLSCREEN";

interface Question {
  id: string;
  prompt: string;
  topic: string;
  maxMarks: number;
  options: Record<string, unknown> | null;
  answer: Answer | null;
  timeSpentSeconds: number;
}

/** Browsers drop a request sent while the page closes if it is over 64 KB. */
const KEEPALIVE_LIMIT_BYTES = 60_000;
const FOCUS_LOST_MS = 1000;
/** Switching tabs also ends full screen. The wait lets the tab switch be recorded instead. */
const FULL_SCREEN_LOST_MS = 150;
const TYPING_PAUSE_MS = 800;
const MAX_ANSWER_LENGTH = 5000;
const BLOCKED_KEYS = new Set(["c", "x", "a", "p", "s"]);

const isAnswered = (a?: Answer) =>
  Boolean(a?.selectedOption || a?.text?.trim() || Object.values(a?.mapping ?? {}).some(Boolean));

function formatTime(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

export function TestRunner({
  testId,
  heading,
  msLeft,
  questions,
}: {
  testId: string;
  heading: Heading;
  msLeft: number;
  questions: Question[];
}) {
  const router = useRouter();
  const [answers, setAnswers] = useState<Record<string, Answer>>(() =>
    Object.fromEntries(questions.flatMap((q) => (q.answer ? [[q.id, q.answer]] : [])))
  );
  const [remaining, setRemaining] = useState(msLeft);
  const [confirming, setConfirming] = useState(false);
  const [sending, setSending] = useState(false);
  const [failedReason, setFailedReason] = useState<Reason | null>(null);

  // Read by event handlers that outlive a render.
  const latest = useRef(answers);
  const unsaved = useRef(new Set<string>());
  const seconds = useRef<Record<string, number>>(
    Object.fromEntries(questions.map((q) => [q.id, q.timeSpentSeconds]))
  );
  const active = useRef(questions[0]?.id);
  const submitted = useRef(false);
  const mounted = useRef(false);
  const saveTimers = useRef<Record<string, number>>({});
  /** Where spoken words go in each answer. Not set means the end. */
  const carets = useRef<Record<string, number>>({});
  const boxes = useRef<Record<string, HTMLTextAreaElement | null>>({});
  const [language, setLanguage] = useState(() => languageFor(heading.subject));
  const voice = useVoice(addWords);
  const finishVoice = voice.finish;

  const submit = useCallback(
    async (reason: Reason) => {
      if (submitted.current) return;
      // Words still being heard are kept, and the microphone goes off.
      finishVoice();
      submitted.current = true;
      setSending(true);
      setFailedReason(null);
      setConfirming(false);

      const size = (v: unknown) => new Blob([JSON.stringify(v)]).size;
      const payload: object[] = [];
      let used = 100;
      // Answers that are not saved yet go first, in case space runs out.
      const ordered = [...questions].sort(
        (a, b) => Number(unsaved.current.has(b.id)) - Number(unsaved.current.has(a.id))
      );
      for (const q of ordered) {
        const entry = {
          questionId: q.id,
          timeSpentSeconds: seconds.current[q.id],
          ...(unsaved.current.has(q.id) ? { answer: latest.current[q.id] } : {}),
        };
        used += size(entry) + 1;
        if (used > KEEPALIVE_LIMIT_BYTES) break;
        payload.push(entry);
      }

      try {
        const res = await fetch(`/api/student/assessments/${testId}/submit`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reason, answers: payload }),
          keepalive: true,
        });
        if (!res.ok) throw new Error();
        router.refresh();
      } catch {
        submitted.current = false;
        setSending(false);
        setFailedReason(reason);
      }
    },
    [finishVoice, questions, router, testId]
  );

  const save = useCallback(
    async (questionId: string) => {
      const answer = latest.current[questionId];
      try {
        const res = await fetch(`/api/student/assessments/${testId}/answer`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            questionId,
            answer,
            timeSpentSeconds: seconds.current[questionId],
          }),
        });
        if (res.ok && latest.current[questionId] === answer) unsaved.current.delete(questionId);
      } catch {
        // It stays in the unsaved list and is sent again with the submit.
      }
    },
    [testId]
  );

  function change(questionId: string, answer: Answer) {
    if (submitted.current) return;
    active.current = questionId;
    latest.current = { ...latest.current, [questionId]: answer };
    unsaved.current.add(questionId);
    setAnswers(latest.current);
    window.clearTimeout(saveTimers.current[questionId]);
    saveTimers.current[questionId] = window.setTimeout(
      () => save(questionId),
      answer.text === undefined ? 0 : TYPING_PAUSE_MS
    );
  }

  /** Puts spoken words at the cursor, without replacing anything. */
  function addWords(questionId: string, words: string) {
    const text = latest.current[questionId]?.text ?? "";
    const at = Math.min(carets.current[questionId] ?? text.length, text.length);
    const before = text.slice(0, at);
    const after = text.slice(at);
    const added = `${before && !/\s$/.test(before) ? " " : ""}${words}${
      after && !/^[\s.,;:!?]/.test(after) ? " " : ""
    }`.slice(0, MAX_ANSWER_LENGTH - text.length);
    if (!added) return;
    const caret = at + added.length;
    carets.current[questionId] = caret;
    change(questionId, { text: before + added + after });
    const box = boxes.current[questionId];
    // React moves the cursor to the end when it changes the text.
    window.requestAnimationFrame(() => {
      if (box && document.activeElement === box) box.setSelectionRange(caret, caret);
    });
  }

  // Timer. It counts from the server's remaining time, so a wrong clock on the
  // student's device makes no difference.
  useEffect(() => {
    const endsAt = performance.now() + msLeft;
    const timer = window.setInterval(() => {
      const left = endsAt - performance.now();
      setRemaining(left);
      if (active.current) seconds.current[active.current] += 1;
      if (left <= 0) {
        window.clearInterval(timer);
        submit("TIME");
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [msLeft, submit]);

  // Leaving the page ends the test.
  useEffect(() => {
    let focusTimer = 0;
    let screenTimer = 0;
    const leave = () => submit("TAB_SWITCH");
    const onVisibility = () => {
      if (document.visibilityState === "hidden") leave();
    };
    const onBlur = () => {
      window.clearTimeout(focusTimer);
      focusTimer = window.setTimeout(() => {
        if (!document.hasFocus()) leave();
      }, FOCUS_LOST_MS);
    };
    const onFocus = () => window.clearTimeout(focusTimer);

    const checkFullScreen = () => {
      window.clearTimeout(screenTimer);
      if (hasFullScreen() && !document.fullscreenElement) {
        screenTimer = window.setTimeout(() => submit("EXIT_FULLSCREEN"), FULL_SCREEN_LOST_MS);
      }
    };

    mounted.current = true;
    checkFullScreen();
    document.addEventListener("fullscreenchange", checkFullScreen);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", leave);
    window.addEventListener("blur", onBlur);
    window.addEventListener("focus", onFocus);
    return () => {
      window.clearTimeout(focusTimer);
      window.clearTimeout(screenTimer);
      document.removeEventListener("fullscreenchange", checkFullScreen);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", leave);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("focus", onFocus);
      // Following a link inside the app does not fire pagehide. The short wait
      // ignores React's extra unmount during development.
      mounted.current = false;
      window.setTimeout(() => {
        if (mounted.current) return;
        leave();
        leaveFullScreen();
      }, 0);
    };
  }, [submit]);

  // Copying, pasting, printing and saving are switched off.
  useEffect(() => {
    const stop = (e: Event) => e.preventDefault();
    const onSelect = (e: Event) => {
      if (!(e.target instanceof HTMLTextAreaElement)) e.preventDefault();
    };
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && BLOCKED_KEYS.has(e.key.toLowerCase())) e.preventDefault();
    };
    const events = ["copy", "cut", "paste", "contextmenu", "dragstart", "drop"];
    events.forEach((name) => document.addEventListener(name, stop));
    document.addEventListener("selectstart", onSelect);
    document.addEventListener("keydown", onKey, true);
    return () => {
      events.forEach((name) => document.removeEventListener(name, stop));
      document.removeEventListener("selectstart", onSelect);
      document.removeEventListener("keydown", onKey, true);
    };
  }, []);

  const left = questions.filter((q) => !isAnswered(answers[q.id])).length;

  return (
    <>
      <p className="hidden print:block">Test questions cannot be printed.</p>
      <div
        data-running-test
        className="fixed inset-0 z-40 select-none overflow-y-auto bg-slate-50 print:hidden"
      >
        <div className="sticky top-0 z-20 border-b-2 border-navy-700 bg-white">
          <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-3">
            <TestHeading heading={heading} />
            <div className="flex flex-1 items-center justify-end gap-4">
              <div
                role="timer"
                className={`mr-auto rounded-control border px-3 py-1 text-center leading-tight sm:mr-0 ${
                  remaining < 60_000
                    ? "border-red-700 bg-red-50 text-red-800"
                    : "border-navy-200 bg-navy-50 text-navy-800"
                }`}
              >
                <span className="block text-xs">Time left</span>
                <span className="block text-xl font-semibold tabular-nums">
                  {formatTime(remaining)}
                </span>
              </div>
              <span className="hidden text-sm text-slate-700 sm:block">
                {questions.length - left} of {questions.length} answered
              </span>
              <button
                type="button"
                onClick={() => {
                  finishVoice();
                  setConfirming(true);
                }}
                disabled={sending}
                className={primaryButton}
              >
                {sending ? "Submitting..." : "Submit"}
              </button>
            </div>
          </div>
        </div>
        <div className="mx-auto max-w-3xl space-y-5 px-4 py-6">
          {failedReason && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-control border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
            >
              Your test could not be sent. Check your internet connection. Do not close this page.
              <button type="button" onClick={() => submit(failedReason)} className={primaryButton}>
                Try again
              </button>
            </div>
          )}

          <fieldset disabled={sending || failedReason !== null} className="min-w-0 space-y-4">
            {questions.map((q, i) => (
              <section
                key={q.id}
                onPointerDown={() => {
                  active.current = q.id;
                }}
                onFocus={() => {
                  active.current = q.id;
                }}
                className="rounded-panel border border-slate-300 bg-white p-6"
              >
                <div className="flex justify-between gap-2 text-sm text-slate-600">
                  <span>
                    Question {i + 1} of {questions.length}
                  </span>
                  <span className="font-semibold">
                    {q.maxMarks} mark{q.maxMarks === 1 ? "" : "s"}
                  </span>
                </div>
                <h2 className="mt-3 font-sans text-lg font-semibold leading-relaxed text-slate-900 sm:text-xl sm:leading-relaxed">
                  {q.prompt}
                </h2>
                {heading.category === "DESCRIPTIVE" ? (
                  <>
                    <textarea
                      ref={(box) => {
                        boxes.current[q.id] = box;
                      }}
                      rows={6}
                      maxLength={MAX_ANSWER_LENGTH}
                      autoComplete="off"
                      spellCheck={false}
                      aria-label={q.prompt}
                      value={answers[q.id]?.text ?? ""}
                      onChange={(e) => {
                        carets.current[q.id] = e.target.selectionEnd;
                        change(q.id, { text: e.target.value });
                      }}
                      onSelect={(e) => {
                        carets.current[q.id] = e.currentTarget.selectionEnd;
                      }}
                      placeholder="Write your answer in your own words"
                      className="mt-4 w-full select-text rounded-control border border-slate-400 bg-white p-3 text-base leading-relaxed"
                    />
                    <VoiceControls
                      voice={voice}
                      questionId={q.id}
                      language={language}
                      onLanguage={setLanguage}
                    />
                  </>
                ) : (
                  <AnswerInput
                    category={heading.category}
                    question={q}
                    answer={answers[q.id] ?? {}}
                    onChange={(a) => change(q.id, a)}
                  />
                )}
              </section>
            ))}
          </fieldset>
        </div>
      </div>

      {confirming && (
        <Modal title="Submit your test?" onClose={() => setConfirming(false)}>
          <p className="mt-3 text-sm text-slate-600">
            {left === 0
              ? "You have answered every question."
              : `You have not answered ${left} question${left === 1 ? "" : "s"}.`}{" "}
            You cannot change your answers after this.
          </p>
          <div className="mt-5 flex justify-end gap-2">
            <button type="button" onClick={() => setConfirming(false)} className={secondaryButton}>
              Keep working
            </button>
            <button type="button" onClick={() => submit("STUDENT")} className={primaryButton}>
              Submit test
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}

function AnswerInput({
  category,
  question,
  answer,
  onChange,
}: {
  category: "MCQ" | "MATCH";
  question: Question;
  answer: Answer;
  onChange: (answer: Answer) => void;
}) {
  if (category === "MCQ") {
    return (
      <div role="radiogroup" className="mt-4 grid gap-2.5">
        {["A", "B", "C", "D"].map((letter) => {
          const selected = answer.selectedOption === letter;
          return (
            <button
              key={letter}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onChange({ selectedOption: letter })}
              className={`flex items-center gap-3 rounded-control border px-4 py-3 text-left text-base ${
                selected
                  ? "border-navy-600 bg-navy-50 text-navy-900 ring-1 ring-navy-600"
                  : "border-slate-400 bg-white hover:bg-slate-50"
              }`}
            >
              <span className="font-bold">{letter}.</span>
              <span>{String(question.options?.[letter] ?? "")}</span>
            </button>
          );
        })}
      </div>
    );
  }

  const columnA = (question.options?.columnA as string[]) ?? [];
  const columnB = (question.options?.columnB as string[]) ?? [];
  const mapping = answer.mapping ?? {};
  return (
    <div className="mt-4 space-y-2.5">
      {columnA.map((item) => (
        <label
          key={item}
          className="grid gap-2 rounded-control border border-slate-200 bg-slate-50 p-3 sm:grid-cols-2 sm:items-center"
        >
          <span className="text-base font-medium text-slate-900">{item}</span>
          <select
            value={mapping[item] ?? ""}
            onChange={(e) => onChange({ mapping: { ...mapping, [item]: e.target.value } })}
            className="w-full min-w-0 rounded-control border border-slate-400 bg-white px-3 py-2 text-base"
          >
            <option value="">Choose a match</option>
            {columnB.map((right) => (
              <option key={right} value={right}>
                {right}
              </option>
            ))}
          </select>
        </label>
      ))}
    </div>
  );
}
