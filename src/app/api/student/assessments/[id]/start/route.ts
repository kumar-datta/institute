import { NextRequest, NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { fail } from "@/lib/api";
import { startTest } from "@/lib/assessments";
import { requireApiRole } from "@/lib/auth";

export async function POST(_req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await requireApiRole([Role.STUDENT]);
  if (auth.error || !auth.user) return fail(auth.error ?? "Unauthorized", auth.status);
  const { id } = await context.params;
  return (await startTest(id, auth.user.id))
    ? NextResponse.json({ ok: true })
    : fail("This test cannot be started.", 409);
}
