import { NextRequest, NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { fail, readBody, text } from "@/lib/api";
import { logAudit } from "@/lib/audit";
import { requireApiRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { amountChange, identityProblem } from "@/lib/identity-check";
import { parseRupees } from "@/lib/money";
import { describeTermChanges, saveRefittedTerms } from "@/lib/term-plans";
import { academicYear } from "@/lib/time";
import { takeTurn } from "@/lib/tuition";

const CHANGED = "This fee was changed in the meantime, so nothing was saved. Check it and try again.";

/** Sets the yearly fee for one class in the current school year, after an identity check. */
export async function PUT(req: NextRequest) {
  const auth = await requireApiRole([Role.ADMIN]);
  if (auth.error || !auth.user) return fail(auth.error ?? "Unauthorized", auth.status);
  const body = await readBody(req);
  const amountPaise = parseRupees(body?.amount);
  if (!amountPaise) return fail("Enter the yearly fee in rupees.");
  const grade = await prisma.grade.findFirst({
    where: { id: text(body?.gradeId), isOffered: true },
  });
  if (!grade) return fail("Choose a class.");

  const key = { gradeId: grade.id, academicYear: academicYear() };
  const where = { gradeId_academicYear: key };
  const from = (await prisma.feePlan.findUnique({ where }))?.amountPaise ?? null;
  const pupils = { status: "ACTIVE" as const, studentProfile: { gradeId: grade.id } };
  const effects = await describeTermChanges(prisma, pupils, { planPaise: amountPaise });
  const problem = await identityProblem(
    auth.user,
    {
      action: "yearly-fee",
      key: `${grade.id} ${key.academicYear}`,
      title: `Yearly fee for ${grade.name}, ${key.academicYear}`,
      lines: [amountChange(from, amountPaise), ...effects],
    },
    body?.proof
  );
  if (problem) return problem;

  const saved = await prisma.$transaction(async (tx) => {
    await takeTurn(tx);
    const now = await tx.feePlan.findUnique({ where });
    if ((now?.amountPaise ?? null) !== from) return false;
    await tx.feePlan.upsert({
      where,
      update: { amountPaise, isDemo: false },
      create: { ...key, amountPaise },
    });
    await saveRefittedTerms(tx, { studentProfile: { gradeId: grade.id } });
    return true;
  });
  if (!saved) return fail(CHANGED, 409);
  await logAudit({
    action: "SET_FEE_PLAN",
    actorId: auth.user.id,
    metadata: { ...key, class: grade.name, from, to: amountPaise },
  });
  return NextResponse.json({ ok: true });
}
