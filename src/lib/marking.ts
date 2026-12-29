import type { AssessmentQuestion } from "@prisma/client";

/** Marking rules and the report. No database or network access here. */

export interface MarkedQuestion {
  topic: string;
  lessonTitle: string;
  marksAwarded: number;
  maxMarks: number;
  timeSpentSeconds: number;
}

export interface Report {
  averageTimePerQuestion: number;
  strongTopics: string[];
  averageTopics: string[];
  weakTopics: string[];
  recommendations: string[];
}

export function parseJson<T>(raw: string | null): T | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

/** Marks a multiple choice or matching question. */
export function markObjective(
  category: "MCQ" | "MATCH",
  q: Pick<AssessmentQuestion, "answerKeyJson" | "studentAnswerJson" | "maxMarks">
): { marks: number; correct: boolean } {
  if (category === "MCQ") {
    const key = parseJson<{ correctOption: string }>(q.answerKeyJson);
    const answer = parseJson<{ selectedOption?: string }>(q.studentAnswerJson);
    const correct = Boolean(key && answer?.selectedOption === key.correctOption);
    return { marks: correct ? q.maxMarks : 0, correct };
  }
  const expected = Object.entries(
    parseJson<{ mapping: Record<string, string> }>(q.answerKeyJson)?.mapping ?? {}
  );
  const given = parseJson<{ mapping?: Record<string, string> }>(q.studentAnswerJson)?.mapping ?? {};
  const right = expected.filter(([left, value]) => given[left] === value).length;
  return {
    marks: expected.length > 0 ? (right / expected.length) * q.maxMarks : 0,
    correct: expected.length > 0 && right === expected.length,
  };
}

export function writtenAnswer(q: Pick<AssessmentQuestion, "studentAnswerJson">): string {
  const text = parseJson<{ text?: unknown }>(q.studentAnswerJson)?.text;
  return typeof text === "string" ? text.trim() : "";
}

export function performanceLevel(percentage: number): string {
  if (percentage >= 85) return "Excellent";
  if (percentage >= 70) return "Good";
  if (percentage >= 50) return "Average";
  return "Needs Improvement";
}

export function percentageOf(score: number, max: number): number {
  return max > 0 ? Math.round((score / max) * 100) : 0;
}

export function buildReport(questions: MarkedQuestion[]): Report {
  const topics = new Map<string, { got: number; max: number; lessons: Set<string> }>();
  for (const q of questions) {
    const t = topics.get(q.topic) ?? { got: 0, max: 0, lessons: new Set<string>() };
    t.got += q.marksAwarded;
    t.max += q.maxMarks;
    t.lessons.add(q.lessonTitle);
    topics.set(q.topic, t);
  }

  const strongTopics: string[] = [];
  const averageTopics: string[] = [];
  const weak: { topic: string; ratio: number; lessons: string[] }[] = [];
  for (const [topic, t] of topics) {
    const ratio = t.max > 0 ? t.got / t.max : 0;
    if (ratio >= 0.8) strongTopics.push(topic);
    else if (ratio >= 0.5) averageTopics.push(topic);
    else weak.push({ topic, ratio, lessons: [...t.lessons] });
  }
  weak.sort((a, b) => a.ratio - b.ratio);

  const recommendations = weak
    .slice(0, 3)
    .map((w) => `Read “${w.topic}” again in ${w.lessons.join(" and ")}, then take another test on it.`);
  if (averageTopics.length > 0) {
    recommendations.push(`Practise a little more on: ${averageTopics.join(", ")}.`);
  }
  if (recommendations.length === 0) {
    recommendations.push("Well done. Move on to the next lesson, or try written questions.");
  }

  const totalTime = questions.reduce((sum, q) => sum + q.timeSpentSeconds, 0);
  return {
    averageTimePerQuestion: Math.round(totalTime / Math.max(questions.length, 1)),
    strongTopics,
    averageTopics,
    weakTopics: weak.map((w) => w.topic),
    recommendations,
  };
}
