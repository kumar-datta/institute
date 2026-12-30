import { formatDate } from "@/lib/time";
import { ScoreTrend } from "./ui/Charts";

const TREND_TESTS = 20;

/** The scores of the latest marked tests. Give the tests newest first. */
export function TestTrend({
  studentName,
  marked,
}: {
  studentName: string;
  marked: { submittedAt: Date | null; percentage: number; subject: { name: string } }[];
}) {
  const trend = marked.slice(0, TREND_TESTS).reverse();
  if (trend.length < 2) return null;
  return (
    <section className="rounded-panel border border-slate-300 bg-white p-6">
      <h2 className="mb-5 text-lg font-semibold text-navy-800">
        Scores in the last {trend.length} tests
      </h2>
      <ScoreTrend
        title={`${studentName}'s test scores over time`}
        points={trend.map((t) => ({
          label: formatDate(t.submittedAt!).replace(/ \d{4}$/, ""),
          detail: `${t.subject.name}, ${formatDate(t.submittedAt!)}`,
          value: t.percentage,
          display: `${t.percentage}%`,
        }))}
      />
    </section>
  );
}
