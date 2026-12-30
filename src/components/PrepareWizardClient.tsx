"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BOARD_LABEL, BOARDS } from "@/lib/boards";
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

type Board = "CBSE" | "STATE";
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
  subjects: subjectsOf,
  gradeName,
  initialBoard,
  initialSubjectId,
  initialLessonId,
  testsLeft,
}: {
  subjects: Record<Board, SubjectOption[]>;
  gradeName: string;
  initialBoard: Board;
  initialSubjectId: string;
  initialLessonId: string;
  testsLeft: number;
}) {
  const router = useRouter();
  const [category, setCategory] = useState<Category>("MCQ");
  const [board, setBoard] = useState<Board>(initialBoard);
  const subjects = subjectsOf[board];
  const [subjectId, setSubjectId] = useState(initialSubjectId);
  // Lessons are kept with the board and subject they belong to, so a slow reply for an
  // earlier choice is never shown for the current one.
  const [loaded, setLoaded] = useState<{ key: string; lessons: LessonOption[] } | null>(null);
  const [lessonId, setLessonId] = useState(initialLessonId);
  const lessonsKey = `board=${board}&subjectId=${encodeURIComponent(subjectId)}`;
  const loadingLessons = loaded?.key !== lessonsKey;
  const lessons = loaded && !loadingLessons ? loaded.lessons : [];
  const [topicMode, setTopicMode] = useState<"ALL" | "SPECIFIC">("ALL");
  const [specificTopic, setSpecificTopic] = useState("");
  const [questionCount, setQuestionCount] = useState<number>(5);
  const [customCount, setCustomCount] = useState("");
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!subjectId) return;
    let current = true;
    const show = (list: LessonOption[]) => {
      if (current) setLoaded({ key: lessonsKey, lessons: list });
    };
    fetch(`/api/student/lessons?${lessonsKey}`)
      .then((r) => r.json())
      .then((data) => show(data.lessons ?? []))
      .catch(() => show([]));
    return () => {
      current = false;
    };
  }, [subjectId, lessonsKey]);

  // Written answers take longer to write and to mark, so those tests are shorter.
  const maxCount = category === "DESCRIPTIVE" ? 10 : 30;
  const finalCount = Math.min(
    Math.max(customCount.trim() !== "" ? Number(customCount) || 5 : questionCount, 1),
    maxCount
  );

  function chooseBoard(next: Board) {
    if (next === board) return;
    setBoard(next);
    if (!subjectsOf[next].some((s) => s.id === subjectId)) {
      setSubjectId(subjectsOf[next][0]?.id ?? "");
    }
    setLessonId("ALL");
  }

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
          board,
          subjectId,
          lessonId,
          topicFilter: topicMode === "SPECIFIC" ? specificTopic.trim() : null,
          questionCount: finalCount,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "We could not make this test. Please try again.");
        return;
      }
      router.push(`/student/assessments/${data.id}`);
    } catch {
      setError("No connection to the server. Please try again.");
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
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-navy-600 hover:text-navy-700"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Dashboard
          </Link>
          <h1 className="mt-2 text-2xl font-semibold text-navy-800 sm:text-3xl">
            Practice tests
          </h1>
          <p className="text-sm text-slate-600">
            Choose what to practise for {gradeName}. You can make {testsLeft} more test{testsLeft === 1 ? "" : "s"} today.
          </p>
        </div>
        <Link
          href="/student/history"
          className="inline-flex items-center justify-center rounded-control border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
        >
          My results
        </Link>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-panel border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      {/* Step 1: Question Category */}
      <section className="rounded-panel border border-slate-300 bg-white p-6">
        <h2 className="text-lg font-semibold text-navy-800">
          Step 1: Question type
        </h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          {[
            {
              id: "MCQ" as Category,
              title: "Multiple Choice (MCQs)",
              time: "10 minutes",
              desc: "Pick one of four answers. See why it is right after you submit.",
              icon: ListChecks,
            },
            {
              id: "MATCH" as Category,
              title: "Match the Following",
              time: "10 minutes",
              desc: "Pair each item in Column A with one in Column B.",
              icon: ClipboardList,
            },
            {
              id: "DESCRIPTIVE" as Category,
              title: "Descriptive Questions",
              time: "30 minutes",
              desc: "Write in your own words and get feedback on each answer.",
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
                className={`flex flex-col items-start rounded-panel border p-4 text-left ${
                  selected
                    ? "border-navy-600 bg-navy-50/60 ring-2 ring-navy-500/20"
                    : "border-slate-300 hover:border-navy-300"
                }`}
              >
                <div className="flex w-full items-center justify-between">
                  <Icon
                    className={`h-5 w-5 ${
                      selected ? "text-navy-600" : "text-slate-600"
                    }`}
                  />
                  {selected && (
                    <CheckCircle2 className="h-5 w-5 text-navy-600" />
                  )}
                </div>
                <div className="mt-3 font-bold text-slate-900">{item.title}</div>
                <div className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-navy-600">
                  <Clock className="h-3 w-3" />
                  {item.time}
                </div>
                <p className="mt-1.5 text-xs text-slate-600">{item.desc}</p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Step 2: Subject & Lesson */}
      <section className="rounded-panel border border-slate-300 bg-white p-6">
        <h2 className="text-lg font-semibold text-navy-800">
          Step 2: Board, subject and lesson
        </h2>
        <div role="group" aria-label="Board" className="mt-4 flex flex-wrap gap-3">
          {BOARDS.map((b) => (
            <button
              key={b}
              type="button"
              aria-pressed={board === b}
              onClick={() => chooseBoard(b)}
              className={`rounded-control border px-4 py-2 text-sm font-semibold ${
                board === b
                  ? "border-navy-600 bg-navy-50 text-navy-700"
                  : "border-slate-300 text-slate-700 hover:bg-slate-50"
              }`}
            >
              {BOARD_LABEL[b]}
            </button>
          ))}
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="test-subject" className="block text-xs font-semibold text-slate-700">
              Subject
            </label>
            <select
              id="test-subject"
              value={subjectId}
              onChange={(e) => {
                setSubjectId(e.target.value);
                setLessonId("ALL");
              }}
              className="mt-1.5 w-full rounded-control border border-slate-300 bg-white px-3.5 py-2.5 text-sm"
            >
              {subjects.map((sub) => (
                <option key={sub.id} value={sub.id}>
                  {sub.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="test-lesson-loadinglessons" className="block text-xs font-semibold text-slate-700">
              Lesson {loadingLessons && "(loading...)"}
            </label>
            <select
              id="test-lesson-loadinglessons"
              value={lessonId}
              onChange={(e) => setLessonId(e.target.value)}
              disabled={loadingLessons}
              className="mt-1.5 w-full rounded-control border border-slate-300 bg-white px-3.5 py-2.5 text-sm"
            >
              <option value="ALL">All lessons</option>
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
      <section className="rounded-panel border border-slate-300 bg-white p-6">
        <h2 className="text-lg font-semibold text-navy-800">
          Step 3: Topic
        </h2>
        <div className="mt-4 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => setTopicMode("ALL")}
            className={`rounded-control border px-4 py-2 text-sm font-semibold ${
              topicMode === "ALL"
                ? "border-navy-600 bg-navy-50 text-navy-700"
                : "border-slate-300 text-slate-700 hover:bg-slate-50"
            }`}
          >
            All Topics
          </button>
          <button
            type="button"
            onClick={() => setTopicMode("SPECIFIC")}
            className={`rounded-control border px-4 py-2 text-sm font-semibold ${
              topicMode === "SPECIFIC"
                ? "border-navy-600 bg-navy-50 text-navy-700"
                : "border-slate-300 text-slate-700 hover:bg-slate-50"
            }`}
          >
            Specific Topic
          </button>
        </div>

        {topicMode === "SPECIFIC" && (
          <div className="mt-4 max-w-md">
            <label htmlFor="test-topic-name" className="block text-xs font-semibold text-slate-700">
              Topic Name
            </label>
            <input
              id="test-topic-name"
              type="text"
              value={specificTopic}
              onChange={(e) => setSpecificTopic(e.target.value)}
              placeholder="e.g. Plant Cell vs Animal Cell, Mitochondria"
              className="mt-1.5 w-full rounded-control border border-slate-400 bg-white px-3.5 py-2.5 text-sm"
            />
          </div>
        )}
      </section>

      {/* Step 4: Number of questions */}
      <section className="rounded-panel border border-slate-300 bg-white p-6">
        <h2 className="text-lg font-semibold text-navy-800">
          Step 4: Number of questions
        </h2>
        <div className="mt-4 flex flex-wrap items-center gap-2.5">
          {[5, 10, 15, 20].filter((num) => num <= maxCount).map((num) => (
            <button
              key={num}
              type="button"
              onClick={() => {
                setQuestionCount(num);
                setCustomCount("");
              }}
              className={`rounded-control border px-4 py-2 text-sm font-semibold ${
                customCount === "" && finalCount === num
                  ? "border-navy-600 bg-navy-600 text-white"
                  : "border-slate-300 text-slate-700 hover:bg-slate-50"
              }`}
            >
              {num}
            </button>
          ))}
          <input
            type="number"
            aria-label="Number of questions"
            min={1}
            max={maxCount}
            value={customCount}
            onChange={(e) => setCustomCount(e.target.value)}
            placeholder={`Custom (1–${maxCount})`}
            className="w-36 rounded-control border border-slate-400 bg-white px-3 py-2 text-sm"
          />
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-end gap-4">
        {generating && (
          <p role="status" className="text-sm text-slate-600">
            New questions may be written for you. This can take up to a minute.
          </p>
        )}
        <button
          type="button"
          onClick={handleStart}
          disabled={generating || testsLeft === 0}
          className="inline-flex items-center gap-2 rounded-control bg-navy-600 px-6 py-3 text-sm font-semibold text-white hover:bg-navy-700 disabled:opacity-60"
        >
          {generating ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Preparing your test...
            </>
          ) : (
            <>
              <Sparkles className="h-4 w-4" />
              Prepare test ({finalCount} question{finalCount === 1 ? "" : "s"})
            </>
          )}
        </button>
      </div>
    </div>
  );
}
