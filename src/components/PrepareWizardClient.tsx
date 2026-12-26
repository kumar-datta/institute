"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  ClipboardList,
  FileText,
  ListChecks,
  Loader2,
  Sparkles,
  Clock,
} from "lucide-react";

type Category = "MCQ" | "MATCH" | "DESCRIPTIVE";

interface SubjectOption {
  id: string;
  name: string;
}

interface LessonOption {
  id: string;
  lessonNumber: number;
  title: string;
}

export function PrepareWizardClient({
  subjects,
  gradeName,
}: {
  subjects: SubjectOption[];
  gradeName: string;
}) {
  const router = useRouter();
  const [category, setCategory] = useState<Category>("MCQ");
  const [subjectId, setSubjectId] = useState<string>(subjects[0]?.id ?? "");
  const [lessons, setLessons] = useState<LessonOption[]>([]);
  const [loadingLessons, setLoadingLessons] = useState(false);
  const [lessonId, setLessonId] = useState<string>("ALL");
  const [topicMode, setTopicMode] = useState<"ALL" | "SPECIFIC">("ALL");
  const [specificTopic, setSpecificTopic] = useState("");
  const [questionCount, setQuestionCount] = useState<number>(5);
  const [customCount, setCustomCount] = useState("");
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!subjectId) return;
    setLoadingLessons(true);
    setLessonId("ALL");
    fetch(`/api/student/lessons?subjectId=${encodeURIComponent(subjectId)}`)
      .then((r) => r.json())
      .then((data) => {
        setLessons(data.lessons || []);
      })
      .catch(() => setLessons([]))
      .finally(() => setLoadingLessons(false));
  }, [subjectId]);

  const finalCount =
    customCount.trim() !== ""
      ? Math.min(Math.max(Number(customCount) || 5, 1), 30)
      : questionCount;

  async function handleStart() {
    setError(null);
    if (!subjectId) {
      setError("Please select a subject.");
      return;
    }
    if (topicMode === "SPECIFIC" && !specificTopic.trim()) {
      setError("Please enter a specific topic name.");
      return;
    }

    setGenerating(true);
    try {
      const res = await fetch("/api/student/assessments/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category,
          subjectId,
          lessonId,
          topicFilter: topicMode === "SPECIFIC" ? specificTopic.trim() : null,
          questionCount: finalCount,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Unable to generate assessment.");
        return;
      }
      router.push(`/student/assessments/${data.id}`);
    } catch {
      setError("Network error while generating assessment.");
    } finally {
      setGenerating(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link
            href="/student"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Dashboard
          </Link>
          <h1 className="mt-2 text-2xl font-bold text-slate-900 sm:text-3xl">
            AI Exam Preparation &amp; Practice
          </h1>
          <p className="text-sm text-slate-600">
            Configure a syllabus-grounded assessment for {gradeName} powered by RAG &amp; Grok AI.
          </p>
        </div>
        <Link
          href="/student/history"
          className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
        >
          View Assessment History
        </Link>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      {/* Step 1: Question Category */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <h2 className="text-base font-bold text-slate-900">
          Step 1: Select Question Category
        </h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          {[
            {
              id: "MCQ" as Category,
              title: "Multiple Choice (MCQs)",
              time: "10 minutes",
              desc: "4 options (A–D) with instant explanation after submission.",
              icon: ListChecks,
            },
            {
              id: "MATCH" as Category,
              title: "Match the Following",
              time: "10 minutes",
              desc: "Pair Column A with randomized Column B items.",
              icon: ClipboardList,
            },
            {
              id: "DESCRIPTIVE" as Category,
              title: "Descriptive Questions",
              time: "30 minutes",
              desc: "AI evaluates conceptual understanding & generates a report.",
              icon: FileText,
            },
          ].map((item) => {
            const Icon = item.icon;
            const selected = category === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setCategory(item.id)}
                className={`flex flex-col items-start rounded-2xl border p-4 text-left transition ${
                  selected
                    ? "border-indigo-600 bg-indigo-50/60 ring-2 ring-indigo-500/20"
                    : "border-slate-200 hover:border-indigo-300"
                }`}
              >
                <div className="flex w-full items-center justify-between">
                  <Icon
                    className={`h-5 w-5 ${
                      selected ? "text-indigo-600" : "text-slate-500"
                    }`}
                  />
                  {selected && (
                    <CheckCircle2 className="h-5 w-5 text-indigo-600" />
                  )}
                </div>
                <div className="mt-3 font-bold text-slate-900">{item.title}</div>
                <div className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-indigo-600">
                  <Clock className="h-3 w-3" />
                  {item.time}
                </div>
                <p className="mt-1.5 text-xs text-slate-500">{item.desc}</p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Step 2: Subject & Lesson */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <h2 className="text-base font-bold text-slate-900">
          Step 2: Select Subject &amp; Lesson
        </h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Subject
            </label>
            <select
              value={subjectId}
              onChange={(e) => setSubjectId(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm"
            >
              {subjects.map((sub) => (
                <option key={sub.id} value={sub.id}>
                  {sub.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Lesson {loadingLessons ? "(Loading...)" : "(1–12 or All)"}
            </label>
            <select
              value={lessonId}
              onChange={(e) => setLessonId(e.target.value)}
              disabled={loadingLessons}
              className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm"
            >
              <option value="ALL">All Lessons (1–12)</option>
              {lessons.map((l) => (
                <option key={l.id} value={l.id}>
                  Lesson {l.lessonNumber}: {l.title}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {/* Step 3: Topic */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <h2 className="text-base font-bold text-slate-900">
          Step 3: Select Topics
        </h2>
        <div className="mt-4 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => setTopicMode("ALL")}
            className={`rounded-xl border px-4 py-2 text-sm font-semibold transition ${
              topicMode === "ALL"
                ? "border-indigo-600 bg-indigo-50 text-indigo-700"
                : "border-slate-200 text-slate-700 hover:bg-slate-50"
            }`}
          >
            All Topics
          </button>
          <button
            type="button"
            onClick={() => setTopicMode("SPECIFIC")}
            className={`rounded-xl border px-4 py-2 text-sm font-semibold transition ${
              topicMode === "SPECIFIC"
                ? "border-indigo-600 bg-indigo-50 text-indigo-700"
                : "border-slate-200 text-slate-700 hover:bg-slate-50"
            }`}
          >
            Specific Topic
          </button>
        </div>

        {topicMode === "SPECIFIC" && (
          <div className="mt-4 max-w-md">
            <label className="block text-xs font-semibold text-slate-700">
              Topic Name
            </label>
            <input
              type="text"
              value={specificTopic}
              onChange={(e) => setSpecificTopic(e.target.value)}
              placeholder="e.g. Plant Cell vs Animal Cell, Mitochondria"
              className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
          </div>
        )}
      </section>

      {/* Step 4: Number of Questions */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <h2 className="text-base font-bold text-slate-900">
          Step 4: Number of Questions
        </h2>
        <div className="mt-4 flex flex-wrap items-center gap-2.5">
          {[5, 10, 15, 20].map((num) => (
            <button
              key={num}
              type="button"
              onClick={() => {
                setQuestionCount(num);
                setCustomCount("");
              }}
              className={`rounded-xl border px-4 py-2 text-sm font-semibold transition ${
                customCount === "" && questionCount === num
                  ? "border-indigo-600 bg-indigo-600 text-white"
                  : "border-slate-200 text-slate-700 hover:bg-slate-50"
              }`}
            >
              {num}
            </button>
          ))}
          <input
            type="number"
            min={1}
            max={30}
            value={customCount}
            onChange={(e) => setCustomCount(e.target.value)}
            placeholder="Custom (1–30)"
            className="w-36 rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
      </section>

      <div className="flex justify-end">
        <button
          type="button"
          onClick={handleStart}
          disabled={generating}
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-60 transition"
        >
          {generating ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Generating Assessment with AI...
            </>
          ) : (
            <>
              <Sparkles className="h-4 w-4" />
              Generate &amp; Start Assessment ({finalCount} Qs)
            </>
          )}
        </button>
      </div>
    </div>
  );
}
