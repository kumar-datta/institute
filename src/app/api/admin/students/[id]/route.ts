import { NextRequest, NextResponse } from "next/server";
import { Role, UserStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireApiRole, revokeUserSessions } from "@/lib/auth";
import { normalizeLoginId } from "@/lib/id-generator";
import { logAudit } from "@/lib/audit";
import { parseBoard } from "@/lib/boards";
import { isActiveMentor } from "@/lib/mentors";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiRole([Role.ADMIN]);
  if (auth.error || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id } = await context.params;
  const existing = await prisma.user.findUnique({
    where: { id },
    include: { studentProfile: true },
  });

  if (!existing || existing.role !== Role.STUDENT || !existing.studentProfile) {
    return NextResponse.json({ error: "Student not found." }, { status: 404 });
  }

  let body: {
    name?: string;
    admissionNumber?: string;
    gradeId?: string;
    sectionId?: string;
    rollNumber?: string;
    guardianName?: string;
    guardianPhone?: string;
    board?: string;
    mentorId?: string;
    status?: UserStatus;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  if (body.status && body.status !== existing.status) {
    await prisma.user.update({
      where: { id },
      data: { status: body.status },
    });

    if (body.status === UserStatus.INACTIVE) {
      await revokeUserSessions(id);
      await logAudit({
        action: "DEACTIVATE_STUDENT",
        actorId: auth.user.id,
        targetId: id,
        metadata: { studentId: existing.studentProfile.studentId },
      });
    } else {
      await logAudit({
        action: "REACTIVATE_STUDENT",
        actorId: auth.user.id,
        targetId: id,
        metadata: { studentId: existing.studentProfile.studentId },
      });
    }

    return NextResponse.json({ ok: true });
  }

  const name = body.name?.trim();
  if (!name || !body.gradeId || !body.sectionId) {
    return NextResponse.json(
      { error: "Full name, class, and section are required." },
      { status: 400 }
    );
  }

  const board = parseBoard(body.board ?? existing.studentProfile.board);
  if (!board) {
    return NextResponse.json({ error: "Choose CBSE or State Board." }, { status: 400 });
  }

  const mentorId =
    body.mentorId === undefined ? existing.studentProfile.mentorId : body.mentorId || null;
  if (
    mentorId &&
    mentorId !== existing.studentProfile.mentorId &&
    !(await isActiveMentor(mentorId))
  ) {
    return NextResponse.json({ error: "Choose a mentor from the list." }, { status: 400 });
  }

  const admissionNumber = body.admissionNumber?.trim()
    ? normalizeLoginId(body.admissionNumber)
    : null;

  if (
    admissionNumber &&
    admissionNumber !== existing.studentProfile.admissionNumber
  ) {
    const dup = await prisma.studentProfile.findUnique({
      where: { admissionNumber },
      select: { id: true },
    });
    if (dup) {
      return NextResponse.json(
        { error: `Admission Number ${admissionNumber} already exists.` },
        { status: 409 }
      );
    }
  }

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id },
      data: { name },
    });

    await tx.studentProfile.update({
      where: { id: existing.studentProfile!.id },
      data: {
        admissionNumber,
        gradeId: body.gradeId,
        sectionId: body.sectionId,
        rollNumber: body.rollNumber?.trim() || null,
        guardianName: body.guardianName?.trim() || null,
        guardianPhone: body.guardianPhone?.trim() || null,
        board,
        mentorId,
      },
    });
  });

  await logAudit({
    action: "EDIT_STUDENT",
    actorId: auth.user.id,
    targetId: id,
    metadata: { studentId: existing.studentProfile.studentId, name },
  });

  return NextResponse.json({ ok: true });
}
