/**
 * Moves an existing database to the board layout. Run it once after
 * `prisma db push`. Running it again changes nothing.
 */
import { PrismaClient } from "@prisma/client";
import { applyCurriculum } from "./curriculum";
import { loadSampleQuestions } from "./sample-questions";

const prisma = new PrismaClient();

async function main() {
  await applyCurriculum(prisma);
  const added = await loadSampleQuestions(prisma);
  console.log(`Boards and subjects are up to date. Sample questions added: ${added}.`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
