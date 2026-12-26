import { NextRequest, NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { prisma } from "@/lib/db";
import {
  generateTempPassword,
  hashPassword,
  requireApiRole,
  revokeUserSessions,
} from "@/lib/auth";
import { logAudit } from "@/lib/audit";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiRole([Role.ADMIN]);
  if (auth.error || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id } = await context.params;
  const user = await prisma.user.findUnique({ where: { id } });

  if (!user || user.role !== Role.TEACHER) {
    return NextResponse.json({ error: "Teacher not found." }, { status: 404 });
  }

  const tempPassword = generateTempPassword();
  const passwordHash = await hashPassword(tempPassword);

  await prisma.user.update({
    where: { id },
    data: {
      passwordHash,
      mustChangePassword: true,
      failedLoginAttempts: 0,
      lockedUntil: null,
    },
  });

  await revokeUserSessions(id);

  await logAudit({
    action: "RESET_TEACHER_PASSWORD",
    actorId: auth.user.id,
    targetId: id,
    metadata: { loginId: user.loginId },
  });

  return NextResponse.json({
    ok: true,
    loginId: user.loginId,
    name: user.name,
    tempPassword,
  });
}
