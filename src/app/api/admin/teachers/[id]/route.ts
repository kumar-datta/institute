import { NextRequest, NextResponse } from "next/server";
import { Role, UserStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireApiRole, revokeUserSessions } from "@/lib/auth";
import { logAudit } from "@/lib/audit";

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
    include: { teacherProfile: true },
  });

  if (!existing || existing.role !== Role.TEACHER || !existing.teacherProfile) {
    return NextResponse.json({ error: "Teacher not found." }, { status: 404 });
  }

  let body: {
    name?: string;
    email?: string;
    phone?: string;
    designation?: string;
    status?: UserStatus;
    assignments?: { gradeId: string; sectionId: string; subjectId: string }[];
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  // Handle status toggle (deactivate / reactivate)
  if (body.status && body.status !== existing.status) {
    await prisma.user.update({
      where: { id },
      data: { status: body.status },
    });

    if (body.status === UserStatus.INACTIVE) {
      await revokeUserSessions(id);
      await logAudit({
        action: "DEACTIVATE_TEACHER",
        actorId: auth.user.id,
        targetId: id,
        metadata: { employeeId: existing.teacherProfile.employeeId },
      });
    } else {
      await logAudit({
        action: "REACTIVATE_TEACHER",
        actorId: auth.user.id,
        targetId: id,
        metadata: { employeeId: existing.teacherProfile.employeeId },
      });
    }

    return NextResponse.json({ ok: true });
  }

  // Update details & assignments
  const name = body.name?.trim();
  if (!name) {
    return NextResponse.json(
      { error: "Full name is required." },
      { status: 400 }
    );
  }

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id },
      data: {
        name,
        email: body.email?.trim() || null,
      },
    });

    await tx.teacherProfile.update({
      where: { id: existing.teacherProfile!.id },
      data: {
        phone: body.phone?.trim() || null,
        designation: body.designation?.trim() || null,
      },
    });

    if (Array.isArray(body.assignments)) {
      await tx.teacherAssignment.deleteMany({
        where: { teacherId: existing.teacherProfile!.id },
      });

      if (body.assignments.length > 0) {
        await tx.teacherAssignment.createMany({
          data: body.assignments.map((a) => ({
            teacherId: existing.teacherProfile!.id,
            gradeId: a.gradeId,
            sectionId: a.sectionId,
            subjectId: a.subjectId,
          })),
        });
      }
    }
  });

  await logAudit({
    action: "EDIT_TEACHER",
    actorId: auth.user.id,
    targetId: id,
    metadata: { employeeId: existing.teacherProfile.employeeId, name },
  });

  return NextResponse.json({ ok: true });
}
