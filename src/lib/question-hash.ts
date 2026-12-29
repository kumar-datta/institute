import crypto from "crypto";

/** Same question for the same class, subject and lesson gives the same hash. */
export function questionHash(q: {
  board: string;
  gradeId: string;
  subjectId: string;
  lessonId: string | null;
  category: string;
  prompt: string;
  answerKeyJson: string;
}): string {
  const normal = (text: string) => text.toLowerCase().replace(/\s+/g, " ").trim();
  // Matching questions often share one prompt, so their pairs count too.
  const body = q.category === "MATCH" ? `${q.prompt}|${q.answerKeyJson}` : q.prompt;
  return crypto
    .createHash("sha256")
    .update(
      [q.board, q.gradeId, q.subjectId, q.lessonId ?? "", q.category, normal(body)].join("|")
    )
    .digest("hex");
}
