import { makeSetupCode } from "../src/lib/identity-check";
import { prisma } from "../src/lib/db";

/** npm run admin:passkey-code */
makeSetupCode()
  .then((code) => {
    console.log(`\nSetup code: ${code}\n`);
    console.log("It works once, for 10 minutes. Enter it in the admin area under Identity Check.");
    console.log("Do not share it. Any earlier code has stopped working.\n");
  })
  .finally(() => prisma.$disconnect());
