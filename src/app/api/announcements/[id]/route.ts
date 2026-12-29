import { NextRequest, NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { fail } from "@/lib/api";
import { logAudit } from "@/lib/audit";
import { requireApiRole } from "@/lib/auth";
import { prisma } from "@/lib/db";

/** The Admin can remove any announcement. Teachers can remove their own. */
export async function DELETE(_req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await requireApiRole([Role.ADMIN, Role.TEACHER]);
  if (auth.error || !auth.user) return fail(auth.error ?? "Unauthorized", auth.status);
  const { id } = await context.params;
  const item = await prisma.announcement.findFirst({
    where: { id, ...(auth.user.role === Role.ADMIN ? {} : { authorId: auth.user.id }) },
  });
  if (!item) return fail("Announcement not found.", 404);
  await prisma.announcement.delete({ where: { id } });
  await logAudit({
    action: "REMOVE_ANNOUNCEMENT",
    actorId: auth.user.id,
    metadata: { title: item.title, body: item.body },
  });
  return NextResponse.json({ ok: true });
}
