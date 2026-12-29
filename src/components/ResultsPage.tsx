import { closeExpiredTests } from "@/lib/assessments";
import { studentSummaries } from "@/lib/results";
import type { Viewer } from "@/lib/teacher-scope";
import { ResultsTable } from "./ResultsTable";
import { PageHeader } from "./ui/PageHeader";

export async function ResultsPage({ viewer, basePath }: { viewer: Viewer; basePath: string }) {
  await closeExpiredTests();
  const students = await studentSummaries(viewer);
  const type = viewer.teacherProfile?.type;
  const description =
    viewer.role === "ADMIN" || type === "HEADMASTER"
      ? "All classes."
      : type === "IN_CHARGE"
      ? "Students in your class."
      : type === "MENTOR"
      ? "Students assigned to you."
      : "Students you teach. Scores are for your subjects only.";
  return (
    <div className="space-y-6">
      <PageHeader title="Student results" description={description} />
      <ResultsTable students={students} basePath={basePath} />
    </div>
  );
}
