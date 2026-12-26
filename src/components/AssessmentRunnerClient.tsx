"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Loader2,
  Send,
  XCircle,
} from "lucide-react";

interface AssessmentQuestion {
  id: string;
  orderIndex: number;
  lessonTitle: string;
  topic: string;
  prompt: string;
  options: Record<string, unknown> | null;
  studentAnswer: Record<string, unknown> | null;
  timeSpentSeconds: number;
  maxMarks: number;
  answerKey?: Record<string, unknown>;
  explanation?: string;
  isCorrect?: boolean | null;
  marksAwarded?: number;
  aiFeedback?: {
    mistakes?: string;
    missingConcepts?: string[];
    suggestions?: string;
  } | null;
}

interface AssessmentData {
  id: string;
  subjectName: string;
  gradeName: string;
  lessonLabel: string;
  topicFilter: string | null;
  category: "MCQ" | "MATCH" | "DESCRIPTIVE";
  questionCount: number;
  status: "IN_PROGRESS" | "SUBMITTED" | "EXPIRED";
  expiresAt: string;
  totalScore: number;
  maxScore: number;
  percentage: number;
  performanceLevel: string | null;
  aiReport: {
    averageTimePerQuestion?: number;
    strongTopics?: string[];
    averageTopics?: string[];
    weakTopics?: string[];
    speedNotes?: string[];
    recommendations?: string[];
  } | null;
  questions: AssessmentQuestion[];
}

function formatTimer(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(mins).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
}

export function AssessmentRunnerClient({ assessmentId }: { assessmentId: string }) {
  const [assessment, setAssessment] = useState<AssessmentData | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number>(0);

  const [answers, setAnswers] = useState<Record<string, Record<string, unknown>>>({});
  const timeSpentRef = useRef<Record<string, number>>({});
  const activeQRef = useRef<string | null>(null);
  const autoSubmittedRef = useRef(false);

  const loadAssessment = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/student/assessments/${assessmentId}`);
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Unable to load assessment.");
        return;
      }
      const loaded: AssessmentData = data.assessment;
      setAssessment(loaded);

      const initialAnswers: Record<string, Record<string, unknown>> = {};
      const initialTimes: Record<string, number> = {};
      for (const q of loaded.questions) {
        if (q.studentAnswer) initialAnswers[q.id] = q.studentAnswer;
        initialTimes[q.id] = q.timeSpentSeconds || 0;
      }
      setAnswers(initialAnswers);
      timeSpentRef.current = initialTimes;
      if (loaded.questions[0]) activeQRef.current = loaded.questions[0].id;

      const remaining = Math.max(
        0,
        Math.floor((new Date(loaded.expiresAt).getTime() - Date.now()) / 1000)
      );
      setSecondsLeft(remaining);
    } catch {
      setError("Failed to load assessment.");
    } finally {
      setLoading(false);
    }
  }, [assessmentId]);

  useEffect(() => {
    loadAssessment();
  }, [loadAssessment]);

  const handleSubmit = useCallback(async () => {
    if (submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      // Flush current answers & times before grading
      if (assessment) {
        await Promise.all(
          assessment.questions.map((q) =>
            fetch(`/api/student/assessments/${assessmentId}/answer`, {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                questionId: q.id,
                answer: answers[q.id],
                timeSpentSeconds: timeSpentRef.current[q.id] ?? 0,
              }),
            }).catch(() => {})
          )
        );
      }

      const res = await fetch(`/api/student/assessments/${assessmentId}/submit`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to submit assessment.");
        return;
      }
      await loadAssessment();
    } catch {
      setError("Network error while submitting.");
    } finally {
      setSubmitting(false);
    }
  }, [answers, assessment, assessmentId, loadAssessment, submitting]);

  // Countdown timer & per-question elapsed tracker
  useEffect(() => {
    if (!assessment || assessment.status !== "IN_PROGRESS") return;

    const timer = setInterval(() => {
      const remaining = Math.max(
        0,
        Math.floor((new Date(assessment.expiresAt).getTime() - Date.now()) / 1000)
      );
      setSecondsLeft(remaining);

      if (activeQRef.current) {
        timeSpentRef.current[activeQRef.current] =
          (timeSpentRef.current[activeQRef.current] || 0) + 1;
      }

      if (remaining <= 0 && !autoSubmittedRef.current) {
        autoSubmittedRef.current = true;
        handleSubmit();
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [assessment, handleSubmit]);

  async function saveAnswer(qId: string, answer: Record<string, unknown>) {
    activeQRef.current = qId;
    setAnswers((prev) => ({ ...prev, [qId]: answer }));
    await fetch(`/api/student/assessments/${assessmentId}/answer`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        questionId: qId,
        answer,
        timeSpentSeconds: timeSpentRef.current[qId] ?? 0,
      }),
    }).catch(() => {});
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20 text-sm text-slate-500">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-indigo-600" />
        Loading assessment...
      </div>
    );
  }

  if (!assessment) {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">
        {error || "Assessment not found."}
      </div>
    );
  }

  const isCompleted = assessment.status !== "IN_PROGRESS";

  return (
    <div className="space-y-6">
      {/* Sticky Top Bar */}
      <div className="sticky top-16 z-20 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white/95 p-4 shadow-sm backdrop-blur">
        <div>
          <Link
            href="/student/history"
            className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            History
          </Link>
          <h1 className="text-lg font-bold text-slate-900">
            {assessment.subjectName} — {assessment.category} Assessment
          </h1>
          <p className="text-xs text-slate-500">
            {assessment.lessonLabel}
            {assessment.topicFilter ? ` · Topic: ${assessment.topicFilter}` : ""}
          </p>
        </div>

        {!isCompleted ? (
          <div className="flex items-center gap-3">
            <div
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 font-mono text-sm font-bold ${
                secondsLeft < 60
                  ? "bg-red-100 text-red-700"
                  : "bg-indigo-50 text-indigo-700"
              }`}
            >
              <Clock className="h-4 w-4" />
              {formatTimer(secondsLeft)}
            </div>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              {submitting ? "Evaluating..." : "Submit"}
            </button>
          </div>
        ) : (
          <div className="text-right">
            <div className="text-xl font-extrabold text-indigo-700">
              {assessment.totalScore} / {assessment.maxScore} ({assessment.percentage}%)
            </div>
            <div className="text-xs font-semibold text-emerald-700">
              {assessment.performanceLevel}
            </div>
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Performance Report Summary (Only after submission) */}
      {isCompleted && assessment.aiReport && (
        <section className="rounded-2xl border border-indigo-200 bg-indigo-50/40 p-6 space-y-4">
          <h2 className="text-lg font-bold text-slate-900">
            Performance Report
          </h2>
          <div className="grid gap-4 sm:grid-cols-3 text-sm">
            <div className="rounded-xl bg-white p-4 border border-emerald-200">
              <div className="text-xs font-semibold uppercase text-emerald-700">
                Strong Topics
              </div>
              <p className="mt-1 text-slate-700">
                {assessment.aiReport.strongTopics?.length
                  ? assessment.aiReport.strongTopics.join(", ")
                  : "Keep practising to build strong topics."}
              </p>
            </div>
            <div className="rounded-xl bg-white p-4 border border-amber-200">
              <div className="text-xs font-semibold uppercase text-amber-700">
                Average Topics
              </div>
              <p className="mt-1 text-slate-700">
                {assessment.aiReport.averageTopics?.length
                  ? assessment.aiReport.averageTopics.join(", ")
                  : "None flagged."}
              </p>
            </div>
            <div className="rounded-xl bg-white p-4 border border-red-200">
              <div className="text-xs font-semibold uppercase text-red-700">
                Weak Topics
              </div>
              <p className="mt-1 text-slate-700">
                {assessment.aiReport.weakTopics?.length
                  ? assessment.aiReport.weakTopics.join(", ")
                  : "Great job! No weak topics identified."}
              </p>
            </div>
          </div>

          {assessment.aiReport.recommendations &&
            assessment.aiReport.recommendations.length > 0 && (
              <div className="rounded-xl bg-white p-4 border border-slate-200 text-sm">
                <div className="font-semibold text-slate-900">
                  Recommendations &amp; Speed Analysis
                </div>
                <ul className="mt-2 list-disc pl-5 space-y-1 text-slate-700">
                  {assessment.aiReport.recommendations.map((rec, i) => (
                    <li key={i}>{rec}</li>
                  ))}
                </ul>
              </div>
            )}
        </section>
      )}

      {/* Questions */}
      <div className="space-y-4">
        {assessment.questions.map((q, idx) => {
          const currentAns = answers[q.id] || {};
          return (
            <div
              key={q.id}
              onClick={() => {
                activeQRef.current = q.id;
              }}
              className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                <span>
                  Question {idx + 1} · {q.lessonTitle} · <strong>{q.topic}</strong>
                </span>
                <span className="font-semibold">
                  {isCompleted
                    ? `${q.marksAwarded ?? 0} / ${q.maxMarks} marks`
                    : `${q.maxMarks} mark${q.maxMarks > 1 ? "s" : ""}`}
                </span>
              </div>

              <h3 className="mt-2 text-base font-semibold text-slate-900">
                {q.prompt}
              </h3>

              {/* MCQ UI */}
              {assessment.category === "MCQ" && q.options && (
                <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
                  {(["A", "B", "C", "D"] as const).map((letter) => {
                    const text = String(q.options?.[letter] ?? "");
                    const selected = currentAns.selectedOption === letter;
                    const isRight =
                      isCompleted && q.answerKey?.correctOption === letter;
                    return (
                      <button
                        key={letter}
                        type="button"
                        disabled={isCompleted}
                        onClick={() =>
                          saveAnswer(q.id, { selectedOption: letter })
                        }
                        className={`flex items-center gap-2.5 rounded-xl border px-4 py-3 text-left text-sm transition ${
                          isRight
                            ? "border-emerald-500 bg-emerald-50 text-emerald-900"
                            : selected
                            ? "border-indigo-600 bg-indigo-50 text-indigo-900"
                            : "border-slate-200 hover:border-indigo-300"
                        }`}
                      >
                        <span className="font-bold">{letter}.</span>
                        <span>{text}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Match the Following UI */}
              {assessment.category === "MATCH" && q.options && (
                <div className="mt-4 space-y-2.5">
                  {((q.options.columnA as string[]) || []).map((leftItem) => {
                    const colB = (q.options?.columnB as string[]) || [];
                    const mapping =
                      (currentAns.mapping as Record<string, string>) || {};
                    return (
                      <div
                        key={leftItem}
                        className="grid gap-2 sm:grid-cols-2 sm:items-center rounded-xl border border-slate-100 bg-slate-50 p-3"
                      >
                        <div className="text-sm font-medium text-slate-900">
                          {leftItem}
                        </div>
                        <select
                          disabled={isCompleted}
                          value={mapping[leftItem] || ""}
                          onChange={(e) =>
                            saveAnswer(q.id, {
                              mapping: {
                                ...mapping,
                                [leftItem]: e.target.value,
                              },
                            })
                          }
                          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                        >
                          <option value="">Select match...</option>
                          {colB.map((rightItem) => (
                            <option key={rightItem} value={rightItem}>
                              {rightItem}
                            </option>
                          ))}
                        </select>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Descriptive UI */}
              {assessment.category === "DESCRIPTIVE" && (
                <textarea
                  disabled={isCompleted}
                  rows={4}
                  value={String(currentAns.text ?? "")}
                  onChange={(e) => saveAnswer(q.id, { text: e.target.value })}
                  placeholder="Write your answer in your own words..."
                  className="mt-4 w-full rounded-xl border border-slate-300 p-3 text-sm focus:border-indigo-500 focus:outline-none disabled:bg-slate-50"
                />
              )}

              {/* Post-Submission Explanation / Feedback */}
              {isCompleted && (
                <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm space-y-2">
                  <div className="flex items-center gap-1.5 font-semibold">
                    {q.isCorrect ? (
                      <span className="inline-flex items-center gap-1 text-emerald-700">
                        <CheckCircle2 className="h-4 w-4" /> Correct / Good
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-red-700">
                        <XCircle className="h-4 w-4" /> Needs Review
                      </span>
                    )}
                    <span className="ml-auto text-xs font-normal text-slate-500">
                      Time spent: {q.timeSpentSeconds}s
                    </span>
                  </div>

                  {q.explanation && (
                    <p className="text-slate-700">
                      <strong>Reference / Explanation:</strong> {q.explanation}
                    </p>
                  )}

                  {q.aiFeedback?.mistakes && (
                    <p className="text-red-700">
                      <strong>Mistakes:</strong> {q.aiFeedback.mistakes}
                    </p>
                  )}

                  {q.aiFeedback?.suggestions && (
                    <p className="text-indigo-700">
                      <strong>How to improve:</strong> {q.aiFeedback.suggestions}
                    </p>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
