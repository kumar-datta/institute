import { NextRequest, NextResponse } from "next/server";
import { Role, UserStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireApiRole, revokeUserSessions } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { checkTeacherRole } from "@/lib/teacher-form";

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

  const checked = await checkTeacherRole(body);
  if (!checked.ok) {
    return NextResponse.json({ error: checked.error }, { status: 400 });
  }
  const profileId = existing.teacherProfile.id;
  if (existing.teacherProfile.type === "MENTOR" && checked.role.type !== "MENTOR") {
    const mentees = await prisma.studentProfile.count({ where: { mentorId: profileId } });
    if (mentees > 0) {
      return NextResponse.json(
        {
          error: `This mentor still has ${mentees} student${
            mentees === 1 ? "" : "s"
          }. Give them another mentor first.`,
        },
        { status: 409 }
      );
    }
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
      where: { id: profileId },
      data: {
        phone: body.phone?.trim() || null,
        designation: body.designation?.trim() || null,
        ...checked.role,
      },
    });

    await tx.teacherAssignment.deleteMany({ where: { teacherId: profileId } });
    await tx.teacherAssignment.createMany({
      data: checked.assignments.map((a) => ({ ...a, teacherId: profileId })),
    });
  });

  await logAudit({
    action: "EDIT_TEACHER",
    actorId: auth.user.id,
    targetId: id,
    metadata: {
      employeeId: existing.teacherProfile.employeeId,
      name,
      typeFrom: existing.teacherProfile.type,
      typeTo: checked.role.type,
    },
  });

  return NextResponse.json({ ok: true });
}
