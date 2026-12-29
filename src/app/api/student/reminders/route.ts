import { NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { fail } from "@/lib/api";
import { requireApiRole } from "@/lib/auth";
import { markRemindersRead } from "@/lib/reminders";

/** Marks the student's own fee reminders as read. */
export async function POST() {
  const auth = await requireApiRole([Role.STUDENT]);
  if (auth.error || !auth.user) return fail(auth.error ?? "Unauthorized", auth.status);
  await markRemindersRead(auth.user.id);
  return NextResponse.json({ ok: true });
}
