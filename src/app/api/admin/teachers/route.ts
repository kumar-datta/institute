import { NextRequest, NextResponse } from "next/server";
import { Role, UserStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import {
  generateTempPassword,
  hashPassword,
  requireApiRole,
} from "@/lib/auth";
import { generateEmployeeId, normalizeLoginId } from "@/lib/id-generator";
import { logAudit } from "@/lib/audit";
import { checkTeacherRole } from "@/lib/teacher-form";

export async function GET(req: NextRequest) {
  const auth = await requireApiRole([Role.ADMIN]);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q")?.trim().toLowerCase() ?? "";
  const statusParam = searchParams.get("status") ?? "ALL";

  const teachers = await prisma.user.findMany({
    where: {
      role: Role.TEACHER,
      ...(statusParam === "ACTIVE" || statusParam === "INACTIVE"
        ? { status: statusParam as UserStatus }
        : {}),
    },
    include: {
      teacherProfile: {
        include: {
          assignments: {
            include: {
              grade: true,
              section: true,
              subject: true,
            },
          },
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  const filtered = q
    ? teachers.filter((t) => {
        const empId = t.teacherProfile?.employeeId?.toLowerCase() ?? "";
        const phone = t.teacherProfile?.phone?.toLowerCase() ?? "";
        const email = t.email?.toLowerCase() ?? "";
        return (
          t.name.toLowerCase().includes(q) ||
          empId.includes(q) ||
          email.includes(q) ||
          phone.includes(q)
        );
      })
    : teachers;

  return NextResponse.json({
    teachers: filtered.map((t) => ({
      id: t.id,
      loginId: t.loginId,
      name: t.name,
      email: t.email,
      status: t.status,
      lastLoginAt: t.lastLoginAt,
      createdAt: t.createdAt,
      employeeId: t.teacherProfile?.employeeId ?? t.loginId,
      phone: t.teacherProfile?.phone ?? "",
      designation: t.teacherProfile?.designation ?? "",
      type: t.teacherProfile?.type ?? "OTHER",
      inChargeGradeId: t.teacherProfile?.inChargeGradeId ?? "",
      inChargeSectionId: t.teacherProfile?.inChargeSectionId ?? "",
      assignments:
        t.teacherProfile?.assignments.map((a) => ({
          id: a.id,
          gradeId: a.gradeId,
          gradeName: a.grade.name,
          sectionId: a.sectionId,
          sectionName: a.section.name,
          subjectId: a.subjectId,
          subjectName: a.subject.name,
        })) ?? [],
    })),
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireApiRole([Role.ADMIN]);
  if (auth.error || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  let body: {
    name?: string;
    employeeId?: string;
    email?: string;
    phone?: string;
    designation?: string;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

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

  const employeeId = body.employeeId?.trim()
    ? normalizeLoginId(body.employeeId)
    : await generateEmployeeId();

  const existing = await prisma.user.findUnique({
    where: { loginId: employeeId },
    select: { id: true },
  });
  if (existing) {
    return NextResponse.json(
      { error: `Employee ID ${employeeId} already exists.` },
      { status: 409 }
    );
  }

  const tempPassword = generateTempPassword();
  const passwordHash = await hashPassword(tempPassword);

  const created = await prisma.user.create({
    data: {
      loginId: employeeId,
      name,
      email: body.email?.trim() || null,
      role: Role.TEACHER,
      passwordHash,
      status: UserStatus.ACTIVE,
      mustChangePassword: true,
      teacherProfile: {
        create: {
          employeeId,
          phone: body.phone?.trim() || null,
          designation: body.designation?.trim() || null,
          ...checked.role,
          assignments: { create: checked.assignments },
        },
      },
    },
  });

  await logAudit({
    action: "CREATE_TEACHER",
    actorId: auth.user.id,
    targetId: created.id,
    metadata: { employeeId, name, type: checked.role.type },
  });

  return NextResponse.json({
    ok: true,
    teacher: {
      id: created.id,
      loginId: created.loginId,
      name: created.name,
    },
    tempPassword,
  });
}
