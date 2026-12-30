import { NextRequest, NextResponse } from "next/server";
import { Audience, Role } from "@prisma/client";
import { fail, readBody, text } from "@/lib/api";
import { logAudit } from "@/lib/audit";
import { requireApiRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { announcementScope } from "@/lib/teacher-scope";

const AUDIENCES: string[] = Object.values(Audience);

export async function POST(req: NextRequest) {
  const auth = await requireApiRole([Role.ADMIN, Role.TEACHER]);
  if (auth.error || !auth.user) return fail(auth.error ?? "Unauthorized", auth.status);
  const scope = announcementScope(auth.user);
  if (!scope) return fail("You cannot post announcements.", 403);

  const body = await readBody(req);
  const title = text(body?.title, 150);
  const message = text(body?.body, 3000);
  const audience = text(body?.audience) || "EVERYONE";
  if (!title || !message) return fail("Enter a title and a message.");
  if (!AUDIENCES.includes(audience)) return fail("Choose who should see this.");

  // An in-charge teacher always posts to their own class, whatever was sent.
  let gradeId = scope === "ALL" ? text(body?.gradeId) || null : scope.gradeId;
  let sectionId = scope === "ALL" ? text(body?.sectionId) || null : scope.sectionId;
  if (!gradeId) sectionId = null;
  if (gradeId && !(await prisma.grade.findFirst({ where: { id: gradeId, isOffered: true } }))) {
    gradeId = "";
  }
  if (sectionId && !(await prisma.section.findUnique({ where: { id: sectionId } }))) gradeId = "";
  if (gradeId === "") return fail("Choose a class from the list.");

  const created = await prisma.announcement.create({
    data: {
      title,
      body: message,
      audience: audience as Audience,
      gradeId,
      sectionId,
      authorId: auth.user.id,
    },
  });
  await logAudit({
    action: "POST_ANNOUNCEMENT",
    actorId: auth.user.id,
    metadata: { announcementId: created.id, title },
  });
  return NextResponse.json({ ok: true, id: created.id });
}
