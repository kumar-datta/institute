/**
 * Moves an existing database to Classes 1 to 10, with Physical Science and
 * Biology in place of Science from Class 8. Run it once after
 * `prisma db push`. Classes 11 and 12 are hidden, not deleted. Home page text
 * is changed only where it still has its first wording.
 * Running it again changes nothing.
 */
import { PrismaClient } from "@prisma/client";
import { applyCurriculum, LAST_CLASS } from "./curriculum";

const prisma = new PrismaClient();

const NEW_WORDING: [string, string][] = [
  [
    "strong foundations from Class 1 to Class 7, with structured expansion underway through Class 12.",
    "strong foundations from Class 1 to Class 10.",
  ],
  ["Across Classes 1 to 7", "Across Classes 1 to 10"],
  ["Current Academic Programs (Classes 1 – 7)", "Academic Programs (Classes 1 – 10)"],
  ["(Classes 8 – 10): Integrated Science", "(Classes 8 – 10): Physical Science, Biology"],
  ["(Classes 1–7)", "(Classes 1–10)"],
  ["Student & Teacher Portal Phase 1 Live", "Student and Teacher Portals Are Open"],
  [
    "at the top-right portal buttons to sign in.",
    "with the login links at the top of this page.",
  ],
  ["top regional Class 8–12 institutions", "top regional senior secondary institutions"],
];

interface Courses {
  currentClasses?: string[];
  expansionTitle?: string;
  expansionDescription?: string;
  expansionPhases?: string[];
}

async function updateHomePage() {
  for (const row of await prisma.siteContent.findMany()) {
    let data = NEW_WORDING.reduce((text, [from, to]) => text.replaceAll(from, to), row.data);
    if (row.section === "courses") {
      const courses = JSON.parse(data) as Courses;
      if (courses.expansionTitle === "Planned Expansion (Classes 8 – 12)") {
        const nowOffered = (courses.expansionPhases ?? []).filter((p) => p.includes("8 – 10"));
        courses.currentClasses = [...(courses.currentClasses ?? []), ...nowOffered];
        delete courses.expansionTitle;
        delete courses.expansionDescription;
        delete courses.expansionPhases;
        data = JSON.stringify(courses);
      }
    }
    if (data !== row.data) {
      await prisma.siteContent.update({ where: { id: row.id }, data: { data } });
    }
  }
}

async function main() {
  await prisma.grade.updateMany({
    where: { level: { lte: LAST_CLASS } },
    data: { isOffered: true },
  });
  await prisma.grade.updateMany({
    where: { level: { gt: LAST_CLASS } },
    data: { isOffered: false },
  });
  const notes = await applyCurriculum(prisma);
  await updateHomePage();
  console.log(`Classes 1 to ${LAST_CLASS} are offered, each with its subjects on both boards.`);
  for (const note of notes) console.log(note);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
