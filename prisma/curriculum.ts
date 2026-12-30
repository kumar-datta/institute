import type { Board, Prisma, PrismaClient } from "@prisma/client";
import { questionHash } from "../src/lib/question-hash";

export const BOARDS: Board[] = ["STATE", "CBSE"];

/** The school runs Classes 1 to 10. */
export const LAST_CLASS = 10;

/** From this class on, Physical Science and Biology take the place of Science. */
const FIRST_SPLIT_CLASS = 8;

const SUBJECTS = [
  { name: "Telugu", code: "TEL" },
  { name: "English", code: "ENG" },
  { name: "Hindi", code: "HIN" },
  { name: "Maths", code: "MATH" },
  { name: "Science", code: "SCI" },
  { name: "Physical Science", code: "PHY" },
  { name: "Biology", code: "BIO" },
  { name: "Social", code: "SOC" },
];

/** The codes of the subjects a class has, the same on both boards. */
export function subjectCodes(level: number): string[] {
  const science = level < FIRST_SPLIT_CLASS ? ["SCI"] : ["PHY", "BIO"];
  return ["TEL", "ENG", "HIN", "MATH", ...science, "SOC"];
}

/** Which science subject a book belongs to in Classes 8 to 10, from its title. */
function scienceOfBook(title: string): "BIO" | "PHY" | null {
  if (/\bbio/i.test(title)) return "BIO";
  return /\b(phys|chem)/i.test(title) ? "PHY" : null;
}

/**
 * Gives every class its subjects on both boards. Books, lessons, questions,
 * tests and teacher assignments under a science subject the class no longer has
 * move to the right one. Returns notes about anything it could not place.
 * Safe to run more than once.
 */
export async function applyCurriculum(prisma: PrismaClient): Promise<string[]> {
  const idOf = new Map<string, string>();
  for (const subject of SUBJECTS) {
    const row = await prisma.subject.upsert({
      where: { code: subject.code },
      update: { name: subject.name },
      create: subject,
    });
    idOf.set(subject.code, row.id);
  }
  const chemistry = await prisma.subject.findUnique({ where: { code: "CHE" } });
  const [scienceId, physicalId, biologyId] = ["SCI", "PHY", "BIO"].map((c) => idOf.get(c)!);

  const notes: string[] = [];
  const grades = await prisma.grade.findMany({
    where: { level: { lte: LAST_CLASS } },
    orderBy: { level: "asc" },
  });
  for (const grade of grades) {
    if (grade.level < FIRST_SPLIT_CLASS) {
      const from = [physicalId, biologyId, ...(chemistry ? [chemistry.id] : [])];
      await moveSubjects(prisma, grade.id, from, scienceId);
    } else {
      if (chemistry) await moveSubjects(prisma, grade.id, [chemistry.id], physicalId);
      notes.push(...(await splitScience(prisma, grade, { scienceId, physicalId, biologyId })));
    }

    const own = subjectCodes(grade.level).map((code) => idOf.get(code)!);
    for (const board of BOARDS) {
      for (const subjectId of own) {
        await prisma.gradeSubject.upsert({
          where: { board_gradeId_subjectId: { board, gradeId: grade.id, subjectId } },
          update: {},
          create: { board, gradeId: grade.id, subjectId },
        });
      }
    }
    await prisma.gradeSubject.deleteMany({
      where: { gradeId: grade.id, subjectId: { notIn: own } },
    });
  }
  return notes;
}

/** Moves everything a class has under some subjects to another one. */
async function moveSubjects(prisma: PrismaClient, gradeId: string, from: string[], to: string) {
  const where = { gradeId, subjectId: { in: from } };
  // Tie each lesson to its book first, so Biology Lesson 1 and Physics Lesson 1
  // can both live under one subject.
  for (const book of await prisma.textbook.findMany({ where })) {
    await prisma.lesson.updateMany({
      where: { gradeId, subjectId: book.subjectId, board: book.board, textbookId: null },
      data: { textbookId: book.id },
    });
  }
  await prisma.textbook.updateMany({ where, data: { subjectId: to } });
  await prisma.lesson.updateMany({ where, data: { subjectId: to } });
  await prisma.textbookChunk.updateMany({ where, data: { subjectId: to } });
  await prisma.assessment.updateMany({ where, data: { subjectId: to } });
  await moveQuestions(prisma, where, to);
  await moveAssignments(prisma, gradeId, from, [to]);
}

/** Sorts a class's Science into Physical Science and Biology, book by book. */
async function splitScience(
  prisma: PrismaClient,
  grade: { id: string; name: string },
  ids: { scienceId: string; physicalId: string; biologyId: string }
): Promise<string[]> {
  const science = { gradeId: grade.id, subjectId: ids.scienceId };
  for (const book of await prisma.textbook.findMany({
    where: science,
    include: { lessons: { select: { id: true } } },
  })) {
    const kind = scienceOfBook(book.title);
    if (!kind) continue;
    const subjectId = kind === "BIO" ? ids.biologyId : ids.physicalId;
    const lessonId = { in: book.lessons.map((l) => l.id) };
    await prisma.textbook.update({ where: { id: book.id }, data: { subjectId } });
    await prisma.lesson.updateMany({ where: { textbookId: book.id }, data: { subjectId } });
    await prisma.textbookChunk.updateMany({ where: { textbookId: book.id }, data: { subjectId } });
    // Only the subject changes. Answers, scores and reports stay as they are.
    await prisma.assessment.updateMany({ where: { ...science, lessonId }, data: { subjectId } });
    await moveQuestions(prisma, { ...science, lessonId }, subjectId);
  }
  await moveAssignments(prisma, grade.id, [ids.scienceId], [ids.physicalId, ids.biologyId]);

  const left = {
    books: await prisma.textbook.count({ where: science }),
    lessons: await prisma.lesson.count({ where: science }),
    tests: await prisma.assessment.count({ where: science }),
    questions: await prisma.bankQuestion.count({ where: science }),
  };
  return Object.entries(left)
    .filter(([, count]) => count > 0)
    .map(([what, count]) => `${grade.name}: ${count} ${what} could not be sorted and stay under Science.`);
}

/** The hash of a saved question includes its subject, so both change together. */
async function moveQuestions(
  prisma: PrismaClient,
  where: Prisma.BankQuestionWhereInput,
  subjectId: string
) {
  for (const q of await prisma.bankQuestion.findMany({ where })) {
    const contentHash = questionHash({ ...q, subjectId });
    const same = await prisma.bankQuestion.findUnique({ where: { contentHash } });
    if (same) await prisma.bankQuestion.delete({ where: { id: q.id } });
    else await prisma.bankQuestion.update({ where: { id: q.id }, data: { subjectId, contentHash } });
  }
}

async function moveAssignments(prisma: PrismaClient, gradeId: string, from: string[], to: string[]) {
  for (const a of await prisma.teacherAssignment.findMany({
    where: { gradeId, subjectId: { in: from } },
  })) {
    for (const subjectId of to) {
      const key = { teacherId: a.teacherId, gradeId, sectionId: a.sectionId, subjectId };
      await prisma.teacherAssignment.upsert({
        where: { teacherId_gradeId_sectionId_subjectId: key },
        update: {},
        create: key,
      });
    }
    await prisma.teacherAssignment.delete({ where: { id: a.id } });
  }
}
