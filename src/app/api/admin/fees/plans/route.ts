import { NextRequest, NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { fail, readBody, text } from "@/lib/api";
import { logAudit } from "@/lib/audit";
import { requireApiRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { parseRupees } from "@/lib/money";
import { academicYear } from "@/lib/time";

/** Sets the yearly fee for one class in the current school year. */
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
  const before = await prisma.feePlan.findUnique({ where: { gradeId_academicYear: key } });
  await prisma.feePlan.upsert({
    where: { gradeId_academicYear: key },
    update: { amountPaise, isDemo: false },
    create: { ...key, amountPaise },
  });
  await logAudit({
    action: "SET_FEE_PLAN",
    actorId: auth.user.id,
    metadata: { ...key, class: grade.name, from: before?.amountPaise ?? null, to: amountPaise },
  });
  return NextResponse.json({ ok: true });
}
