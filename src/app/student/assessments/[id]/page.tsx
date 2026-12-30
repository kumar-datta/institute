import { notFound } from "next/navigation";
import { Role } from "@prisma/client";
import { TestResult } from "@/components/test/TestResult";
import { TestRules } from "@/components/test/TestRules";
import { TestRunner } from "@/components/test/TestRunner";
import { recordView } from "@/lib/activity";
import { closeExpiredTests } from "@/lib/assessments";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { parseJson } from "@/lib/marking";

export default async function StudentTestPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requireRole([Role.STUDENT]);
  const { id } = await params;
  await closeExpiredTests(user.id);

  const test = await prisma.assessment.findFirst({
    where: { id, studentId: user.id },
    include: {
      subject: { select: { name: true } },
      questions: { orderBy: { orderIndex: "asc" } },
    },
  });
  if (!test) notFound();

  const heading = {
    subject: test.subject.name,
    category: test.category,
    lessonLabel: test.lessonLabel,
    topicFilter: test.topicFilter,
    board: test.board,
    usesSample: test.usesSample,
    generalLevel: test.generalLevel,
  };

  if (test.status === "READY") {
    return (
      <TestRules
        testId={test.id}
        heading={heading}
        questionCount={test.questionCount}
        minutes={Math.round(test.timeLimitSeconds / 60)}
      />
    );
  }

  if (test.status === "IN_PROGRESS" && test.expiresAt) {
    // Answer keys and explanations are left out on purpose.
    return (
      <TestRunner
        testId={test.id}
        heading={heading}
        msLeft={test.expiresAt.getTime() - new Date().getTime()}
        questions={test.questions.map((q) => ({
          id: q.id,
          prompt: q.prompt,
          topic: q.topic,
          maxMarks: q.maxMarks,
          options: parseJson(q.optionsJson),
          answer: parseJson(q.studentAnswerJson),
          timeSpentSeconds: q.timeSpentSeconds,
        }))}
      />
    );
  }

  if (test.markingStatus === "DONE") {
    await recordView("VIEW_RESULT", user.id, {
      id: test.id,
      title: `${test.subject.name}, ${test.lessonLabel}`,
    });
  }
  return <TestResult test={test} heading={heading} />;
}
