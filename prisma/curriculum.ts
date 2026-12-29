import type { Board, PrismaClient } from "@prisma/client";

export const BOARDS: Board[] = ["STATE", "CBSE"];

/** The six subjects taught in Classes 1 to 8, on both boards. */
export const CORE_SUBJECTS = [
  { name: "Telugu", code: "TEL" },
  { name: "English", code: "ENG" },
  { name: "Hindi", code: "HIN" },
  { name: "Maths", code: "MATH" },
  { name: "Science", code: "SCI" },
  { name: "Social", code: "SOC" },
];

const MERGED_INTO_SCIENCE = ["PHY", "CHE", "BIO"];

/**
 * Gives Classes 1 to 8 the six core subjects on both boards, and moves
 * anything filed under Physics, Chemistry or Biology into Science.
 * Safe to run more than once.
 */
export async function applyCurriculum(prisma: PrismaClient) {
  const subjectIds = new Map<string, string>();
  for (const subject of CORE_SUBJECTS) {
    const row = await prisma.subject.upsert({
      where: { code: subject.code },
      update: { name: subject.name },
      create: subject,
    });
    subjectIds.set(subject.code, row.id);
  }
  const scienceId = subjectIds.get("SCI")!;
  const coreIds = [...subjectIds.values()];

  const grades = await prisma.grade.findMany({ where: { level: { lte: 8 } } });
  const oldSubjects = await prisma.subject.findMany({
    where: { code: { in: MERGED_INTO_SCIENCE } },
  });
  const oldIds = oldSubjects.map((s) => s.id);

  for (const grade of grades) {
    for (const board of BOARDS) {
      for (const subjectId of coreIds) {
        await prisma.gradeSubject.upsert({
          where: { board_gradeId_subjectId: { board, gradeId: grade.id, subjectId } },
          update: {},
          create: { board, gradeId: grade.id, subjectId },
        });
      }
    }
    if (oldIds.length === 0) continue;

    const where = { gradeId: grade.id, subjectId: { in: oldIds } };

    // Tie each lesson to its book first, so Biology Lesson 1 and a future
    // Physics Lesson 1 can both live under Science.
    const books = await prisma.textbook.findMany({ where });
    for (const book of books) {
      await prisma.lesson.updateMany({
        where: {
          gradeId: grade.id,
          subjectId: book.subjectId,
          board: book.board,
          textbookId: null,
        },
        data: { textbookId: book.id },
      });
    }
    await prisma.textbook.updateMany({ where, data: { subjectId: scienceId } });
    await prisma.lesson.updateMany({ where, data: { subjectId: scienceId } });
    await prisma.textbookChunk.updateMany({ where, data: { subjectId: scienceId } });
    await prisma.assessment.updateMany({ where, data: { subjectId: scienceId } });

    for (const a of await prisma.teacherAssignment.findMany({ where })) {
      const { teacherId, gradeId, sectionId } = a;
      const key = { teacherId, gradeId, sectionId, subjectId: scienceId };
      await prisma.teacherAssignment.upsert({
        where: { teacherId_gradeId_sectionId_subjectId: key },
        update: {},
        create: key,
      });
      await prisma.teacherAssignment.delete({ where: { id: a.id } });
    }
    await prisma.gradeSubject.deleteMany({ where });
  }
}
