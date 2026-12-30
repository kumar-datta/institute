import { NextRequest, NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { fail, readBody, text } from "@/lib/api";
import { logAudit } from "@/lib/audit";
import { requireApiRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { amountChange, identityProblem } from "@/lib/identity-check";
import { parseRupees } from "@/lib/money";
import { addMissingCharges, takeTurn } from "@/lib/tuition";

const CHANGED = "This fee was changed in the meantime, so nothing was saved. Check it and try again.";

/**
 * Sets the monthly tuition fee for one class, after an identity check. Months
 * already charged stay as they are.
 */
export async function PUT(req: NextRequest) {
  const auth = await requireApiRole([Role.ADMIN]);
  if (auth.error || !auth.user) return fail(auth.error ?? "Unauthorized", auth.status);
  const body = await readBody(req);
  const amountPaise = parseRupees(body?.amount);
  if (!amountPaise) return fail("Enter the monthly fee in rupees.");
  const grade = await prisma.grade.findFirst({
    where: { id: text(body?.gradeId), isOffered: true },
  });
  if (!grade) return fail("Choose a class.");

  const where = { gradeId: grade.id };
  const from = (await prisma.tuitionPlan.findUnique({ where }))?.amountPaise ?? null;
  const problem = await identityProblem(
    auth.user,
    {
      action: "monthly-fee",
      key: grade.id,
      title: `Monthly tuition fee for ${grade.name}`,
      lines: [amountChange(from, amountPaise)],
    },
    body?.proof
  );
  if (problem) return problem;

  const saved = await prisma.$transaction(async (tx) => {
    await takeTurn(tx);
    const now = await tx.tuitionPlan.findUnique({ where });
    if ((now?.amountPaise ?? null) !== from) return false;
    // Months up to now are charged at the old fee first.
    await addMissingCharges(tx, { gradeId: grade.id });
    await tx.tuitionPlan.upsert({
      where,
      update: { amountPaise, isDemo: false },
      create: { gradeId: grade.id, amountPaise },
    });
    return true;
  });
  if (!saved) return fail(CHANGED, 409);
  await logAudit({
    action: "SET_TUITION_FEE",
    actorId: auth.user.id,
    metadata: { class: grade.name, from, to: amountPaise },
  });
  return NextResponse.json({ ok: true });
}
