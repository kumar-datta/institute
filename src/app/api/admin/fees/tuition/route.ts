import { NextRequest, NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { fail, readBody, text } from "@/lib/api";
import { logAudit } from "@/lib/audit";
import { requireApiRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { parseRupees } from "@/lib/money";
import { addMissingCharges, takeTurn } from "@/lib/tuition";

/** Sets the monthly tuition fee for one class. Months already charged stay as they are. */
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

  const before = await prisma.$transaction(async (tx) => {
    await takeTurn(tx);
    // Months up to now are charged at the old fee first.
    await addMissingCharges(tx, { gradeId: grade.id });
    const old = await tx.tuitionPlan.findUnique({ where: { gradeId: grade.id } });
    await tx.tuitionPlan.upsert({
      where: { gradeId: grade.id },
      update: { amountPaise, isDemo: false },
      create: { gradeId: grade.id, amountPaise },
    });
    return old;
  });
  await logAudit({
    action: "SET_TUITION_FEE",
    actorId: auth.user.id,
    metadata: { class: grade.name, from: before?.amountPaise ?? null, to: amountPaise },
  });
  return NextResponse.json({ ok: true });
}
