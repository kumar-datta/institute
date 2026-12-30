import { NextRequest, NextResponse } from "next/server";
import { AssessmentCategory, Role } from "@prisma/client";
import { fail, readBody, text } from "@/lib/api";
import {
  createTest,
  dailyTestLimit,
  MAX_QUESTIONS,
  testsCreatedToday,
} from "@/lib/assessments";
import { requireApiRole } from "@/lib/auth";
import { parseBoard } from "@/lib/boards";
import { studentSubjects } from "@/lib/student-content";

const CATEGORIES: string[] = Object.values(AssessmentCategory);

/** Students with a test being made right now, so a double click makes only one. */
const inProgress = new Set<string>();

export async function POST(req: NextRequest) {
  const auth = await requireApiRole([Role.STUDENT]);
  if (auth.error || !auth.user) return fail(auth.error ?? "Unauthorized", auth.status);
  const user = auth.user;
  const sp = user.studentProfile;
  if (!sp) return fail("Your student profile is not complete.", 403);

  const body = await readBody(req);
  if (!body) return fail("Invalid request.");
  const category = text(body.category);
  if (!CATEGORIES.includes(category)) return fail("Choose a question type.");
  const board = parseBoard(body.board);
  if (!board) return fail("Choose CBSE or State Board.");
  const subject = studentSubjects(user, board).find((s) => s.id === body.subjectId);
  if (!subject) return fail("This subject is not part of your class.", 403);

  const lessonId = text(body.lessonId);
  const max = MAX_QUESTIONS[category as AssessmentCategory];
  const count = Math.min(Math.max(Math.round(Number(body.questionCount)) || 5, 1), max);

  if (inProgress.has(user.id)) return fail("Your test is already being prepared.", 409);
  inProgress.add(user.id);
  try {
    const limit = dailyTestLimit();
    if ((await testsCreatedToday(user.id)) >= limit) {
      return fail(`You have reached today's limit of ${limit} tests. Please come back tomorrow.`, 429);
    }
    const result = await createTest({
      studentId: user.id,
      board,
      gradeId: sp.gradeId,
      gradeName: sp.grade.name,
      subjectId: subject.id,
      subjectName: subject.name,
      lessonId: lessonId && lessonId !== "ALL" ? lessonId : null,
      topicFilter: text(body.topicFilter, 100) || null,
      category: category as AssessmentCategory,
      count,
    });
    if (!result.ok) return fail(result.error, result.status);
    return NextResponse.json(result);
  } catch (err) {
    console.error("Test creation failed:", err);
    return fail("We could not make this test right now. Please try again.", 500);
  } finally {
    inProgress.delete(user.id);
  }
}
