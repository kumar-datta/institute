import { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { parseBoard } from "./boards";
import { text } from "./api";
import { parseTextbookSource, validateTextbookLocation } from "./textbook-source";

type Body = Record<string, unknown>;

export function readScope(body: Body) {
  const board = parseBoard(body.board);
  const gradeId = text(body.gradeId);
  const subjectId = text(body.subjectId);
  return board && gradeId && subjectId ? { board, gradeId, subjectId } : null;
}

export function readTextbook(
  body: Body
):
  | { ok: true; data: { title: string; source: "DRIVE" | "LOCAL" | "S3"; location: string } }
  | { ok: false; error: string } {
  const title = text(body.title);
  if (!title) return { ok: false, error: "Enter the book's title." };
  const source = parseTextbookSource(body.source);
  if (!source) return { ok: false, error: "Choose where the book is kept." };
  const checked = validateTextbookLocation(source, text(body.location, 1000));
  if (!checked.ok) return checked;
  return { ok: true, data: { title, source, location: checked.location } };
}

export async function readLesson(
  body: Body,
  scope: { board: "CBSE" | "STATE"; gradeId: string; subjectId: string },
  currentId?: string
): Promise<
  | {
      ok: true;
      data: { title: string; lessonNumber: number; summary: string | null; textbookId: string | null };
    }
  | { ok: false; error: string }
> {
  const title = text(body.title);
  const lessonNumber = Number(body.lessonNumber);
  const textbookId = text(body.textbookId) || null;
  if (!title) return { ok: false, error: "Enter the lesson's title." };
  if (!Number.isInteger(lessonNumber) || lessonNumber < 1 || lessonNumber > 99) {
    return { ok: false, error: "Enter a lesson number from 1 to 99." };
  }
  if (textbookId) {
    const book = await prisma.textbook.findFirst({ where: { id: textbookId, ...scope } });
    if (!book) return { ok: false, error: "Choose a book from this subject." };
  }
  // The database cannot check this for lessons without a book, so check it here.
  const clash = await prisma.lesson.findFirst({
    where: { ...scope, textbookId, lessonNumber, NOT: { id: currentId ?? "" } },
  });
  if (clash) return { ok: false, error: `Lesson ${lessonNumber} already exists in this book.` };

  return {
    ok: true,
    data: { title, lessonNumber, summary: text(body.summary, 2000) || null, textbookId },
  };
}

export function isUniqueError(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002";
}
