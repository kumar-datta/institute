import Link from "next/link";
import type { Assessment, AssessmentQuestion } from "@prisma/client";
import { ArrowLeft, CheckCircle2, CircleDot, XCircle } from "lucide-react";
import { parseJson, Report, writtenAnswer } from "@/lib/marking";
import { SUBMIT_REASON } from "@/lib/results";
import { formatDateTime } from "@/lib/time";
import { MarkingStatus } from "./MarkingStatus";
import { Heading, TestHeading } from "./TestHeading";

const REASON_TEXT = {
  STUDENT: "You submitted this test.",
  TIME: "Submitted automatically because time ran out.",
  TAB_SWITCH: "Submitted automatically because you left the test page.",
  EXIT_FULLSCREEN: "Submitted automatically because you left full screen.",
} as const;

const formatMarks = (n: number) => String(Math.round(n * 10) / 10);

export function TestResult({
  test,
  heading,
  viewedBy,
}: {
  test: Assessment & { questions: AssessmentQuestion[] };
  heading: Heading;
  /** Set when the admin looks at a student's test. */
  viewedBy?: { studentName: string; back: string };
}) {
  const marked = test.markingStatus === "DONE";
  const report = parseJson<Report>(test.aiReportJson);

  return (
    <div className="space-y-6">
      <Link
        href={viewedBy?.back ?? "/student/history"}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-navy-600 hover:text-navy-700"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        {viewedBy ? viewedBy.studentName : "My results"}
      </Link>

      <div className="flex flex-wrap items-center justify-between gap-4 rounded-panel border border-slate-300 bg-white p-6">
        <div>
          <TestHeading heading={heading} />
          <p className="mt-2 text-sm text-slate-600">
            {test.submitReason &&
              (viewedBy ? `${SUBMIT_REASON[test.submitReason]}.` : REASON_TEXT[test.submitReason])}
            {test.submittedAt && ` ${formatDateTime(test.submittedAt)}`}
          </p>
        </div>
        {marked && (
          <div className="sm:text-right">
            <div className="text-3xl font-semibold text-navy-700">{test.percentage}%</div>
            <div className="text-sm text-slate-600">
              {formatMarks(test.totalScore)} of {formatMarks(test.maxScore)} marks
            </div>
            <div className="text-xs font-semibold text-slate-700">{test.performanceLevel}</div>
          </div>
        )}
      </div>

      {!marked && viewedBy && (
        <p className="rounded-panel border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
          The answers are saved but not marked yet.
        </p>
      )}
      {!marked && !viewedBy && (
        <MarkingStatus testId={test.id} marking={test.markingStatus === "MARKING"} />
      )}

      {marked && report && (
        <section className="space-y-4 rounded-panel border border-navy-200 bg-navy-50 p-6">
          <div className="grid gap-4 text-sm sm:grid-cols-3">
            <TopicList title="Strong topics" topics={report.strongTopics} empty="None yet" />
            <TopicList title="Nearly there" topics={report.averageTopics} empty="None" />
            <TopicList title="Weak topics" topics={report.weakTopics} empty="None" />
          </div>
          <div className="rounded-control border border-slate-300 bg-white p-4 text-sm">
            <h2 className="font-semibold text-slate-900">What to do next</h2>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-slate-700">
              {report.recommendations.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {test.questions.map((q, i) => (
        <QuestionResult key={q.id} number={i + 1} q={q} category={test.category} marked={marked} whose={viewedBy ? "Student's" : "Your"} />
      ))}
    </div>
  );
}

function TopicList({ title, topics, empty }: { title: string; topics: string[]; empty: string }) {
  return (
    <div className="rounded-control border border-slate-300 bg-white p-4">
      <h2 className="text-xs font-semibold text-slate-600">{title}</h2>
      <p className="mt-1 text-slate-900">{topics.length > 0 ? topics.join(", ") : empty}</p>
    </div>
  );
}

function QuestionResult({
  number,
  q,
  category,
  marked,
  whose,
}: {
  number: number;
  q: AssessmentQuestion;
  category: Assessment["category"];
  marked: boolean;
  whose: string;
}) {
  const partly = marked && !q.isCorrect && q.marksAwarded > 0;
  const feedback = parseJson<{ mistakes?: string; missingConcepts?: string[]; suggestions?: string }>(
    q.aiFeedbackJson
  );
  return (
    <section className="rounded-panel border border-slate-300 bg-white p-6">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
        <span>
          Question {number} · {q.topic}
        </span>
        {marked && (
          <span
            className={`inline-flex items-center gap-1 font-semibold ${
              q.isCorrect ? "text-emerald-700" : partly ? "text-amber-700" : "text-red-700"
            }`}
          >
            {q.isCorrect ? (
              <CheckCircle2 className="h-4 w-4" />
            ) : partly ? (
              <CircleDot className="h-4 w-4" />
            ) : (
              <XCircle className="h-4 w-4" />
            )}
            {q.isCorrect ? "Correct" : partly ? "Partly correct" : "Not correct"},{" "}
            {formatMarks(q.marksAwarded)} of {formatMarks(q.maxMarks)}
          </span>
        )}
      </div>
      <h2 className="mt-2 font-sans text-base font-semibold text-slate-900">{q.prompt}</h2>
      <AnswerComparison q={q} category={category} whose={whose} />
      {category !== "DESCRIPTIVE" && q.explanation && (
        <p className="mt-3 text-sm text-slate-700">
          <strong>Why:</strong> {q.explanation}
        </p>
      )}
      {feedback && (
        <div className="mt-3 space-y-1 text-sm text-slate-700">
          {feedback.mistakes && (
            <p>
              <strong>What went wrong:</strong> {feedback.mistakes}
            </p>
          )}
          {feedback.missingConcepts && feedback.missingConcepts.length > 0 && (
            <p>
              <strong>Ideas you missed:</strong> {feedback.missingConcepts.join(", ")}
            </p>
          )}
          {feedback.suggestions && (
            <p>
              <strong>How to improve:</strong> {feedback.suggestions}
            </p>
          )}
        </div>
      )}
    </section>
  );
}

function AnswerComparison({
  q,
  category,
  whose,
}: {
  q: AssessmentQuestion;
  category: Assessment["category"];
  whose: string;
}) {
  if (category === "MATCH") {
    const expected =
      parseJson<{ mapping: Record<string, string> }>(q.answerKeyJson)?.mapping ?? {};
    const given =
      parseJson<{ mapping?: Record<string, string> }>(q.studentAnswerJson)?.mapping ?? {};
    return (
      <div className="mt-4 overflow-x-auto">
        <table className="wrap-first min-w-full text-left text-sm">
          <thead className="text-xs text-slate-600">
            <tr>
              <th className="py-1.5 pr-4 font-semibold">Item</th>
              <th className="py-1.5 pr-4 font-semibold">{whose} answer</th>
              <th className="py-1.5 font-semibold">Right answer</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {Object.entries(expected).map(([left, right]) => (
              <tr key={left}>
                <td className="py-2 pr-4 font-medium text-slate-900">{left}</td>
                <td
                  className={`py-2 pr-4 ${
                    given[left] === right ? "text-emerald-700" : "text-red-700"
                  }`}
                >
                  {given[left] === right ? "✓ " : "✗ "}
                  {given[left] || "Not answered"}
                </td>
                <td className="py-2 text-slate-700">{right}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  let yours = "";
  let right = "";
  if (category === "MCQ") {
    const options = parseJson<Record<string, string>>(q.optionsJson) ?? {};
    const chosen =
      parseJson<{ selectedOption?: string }>(q.studentAnswerJson)?.selectedOption ?? "";
    const correct = parseJson<{ correctOption: string }>(q.answerKeyJson)?.correctOption ?? "";
    yours = chosen ? `${chosen}. ${options[chosen]}` : "";
    right = `${correct}. ${options[correct]}`;
  } else {
    yours = writtenAnswer(q);
    right = parseJson<{ referenceAnswer?: string }>(q.answerKeyJson)?.referenceAnswer ?? "";
  }
  return (
    <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
      <div className="rounded-control bg-slate-50 p-3">
        <dt className="text-xs font-semibold text-slate-600">{whose} answer</dt>
        <dd className="mt-1 whitespace-pre-wrap break-words text-slate-900">
          {yours || "Not answered"}
        </dd>
      </div>
      <div className="rounded-control bg-emerald-50 p-3">
        <dt className="text-xs font-semibold text-emerald-800">
          {category === "MCQ" ? "Right answer" : "Model answer"}
        </dt>
        <dd className="mt-1 whitespace-pre-wrap break-words text-slate-900">{right}</dd>
      </div>
    </dl>
  );
}
