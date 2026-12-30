import { NextRequest, NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { fail, readBody, text } from "@/lib/api";
import { logAudit } from "@/lib/audit";
import { requireApiRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { FeeChangeError } from "@/lib/fees";
import { readTerms, saveTerms } from "@/lib/term-plans";
import { takeTurn } from "@/lib/tuition";

/**
 * Sets how one student pays the yearly fee. It does not change what is owed,
 * so it needs no identity check.
 */
export async function PUT(req: NextRequest) {
  const auth = await requireApiRole([Role.ADMIN]);
  if (auth.error || !auth.user) return fail(auth.error ?? "Unauthorized", auth.status);
  const body = await readBody(req);
  const studentId = text(body?.studentId);
  const input = readTerms(body?.terms);
  if (!studentId || !input || input === "INVALID") return fail("Choose the number of terms.");
  try {
    const change = await prisma.$transaction(async (tx) => {
      await takeTurn(tx);
      return saveTerms(tx, studentId, input);
    });
    if (change) {
      await logAudit({
        action: "SET_FEE_TERMS",
        actorId: auth.user.id,
        targetId: studentId,
        metadata: change,
      });
    }
  } catch (err) {
    if (err instanceof FeeChangeError) return fail(err.message, 409);
    throw err;
  }
  return NextResponse.json({ ok: true });
}
