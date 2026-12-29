import { NextRequest, NextResponse } from "next/server";
import { Role, UserStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import {
  generateTempPassword,
  hashPassword,
  requireApiRole,
} from "@/lib/auth";
import { generateStudentId, normalizeLoginId } from "@/lib/id-generator";
import { logAudit } from "@/lib/audit";
import { parseBoard } from "@/lib/boards";
import { isActiveMentor } from "@/lib/mentors";

export async function GET(req: NextRequest) {
  const auth = await requireApiRole([Role.ADMIN]);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q")?.trim().toLowerCase() ?? "";
  const statusParam = searchParams.get("status") ?? "ALL";
  const gradeId = searchParams.get("gradeId") ?? "";
  const sectionId = searchParams.get("sectionId") ?? "";

  const students = await prisma.user.findMany({
    where: {
      role: Role.STUDENT,
      ...(statusParam === "ACTIVE" || statusParam === "INACTIVE"
        ? { status: statusParam as UserStatus }
        : {}),
      studentProfile: {
        ...(gradeId ? { gradeId } : {}),
        ...(sectionId ? { sectionId } : {}),
      },
    },
    include: {
      studentProfile: {
        include: {
          grade: true,
          section: true,
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  const filtered = q
    ? students.filter((s) => {
        const sp = s.studentProfile;
        const studentId = sp?.studentId?.toLowerCase() ?? "";
        const admission = sp?.admissionNumber?.toLowerCase() ?? "";
        const gradeName = sp?.grade?.name?.toLowerCase() ?? "";
        const guardianPhone = sp?.guardianPhone?.toLowerCase() ?? "";
        return (
          s.name.toLowerCase().includes(q) ||
          studentId.includes(q) ||
          admission.includes(q) ||
          gradeName.includes(q) ||
          guardianPhone.includes(q)
        );
      })
    : students;

  return NextResponse.json({
    students: filtered.map((s) => ({
      id: s.id,
      loginId: s.loginId,
      name: s.name,
      status: s.status,
      lastLoginAt: s.lastLoginAt,
      createdAt: s.createdAt,
      studentId: s.studentProfile?.studentId ?? s.loginId,
      admissionNumber: s.studentProfile?.admissionNumber ?? "",
      gradeId: s.studentProfile?.gradeId ?? "",
      gradeName: s.studentProfile?.grade?.name ?? "",
      sectionId: s.studentProfile?.sectionId ?? "",
      sectionName: s.studentProfile?.section?.name ?? "",
      rollNumber: s.studentProfile?.rollNumber ?? "",
      guardianName: s.studentProfile?.guardianName ?? "",
      guardianPhone: s.studentProfile?.guardianPhone ?? "",
      board: s.studentProfile?.board ?? "STATE",
      mentorId: s.studentProfile?.mentorId ?? "",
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
    studentId?: string;
    admissionNumber?: string;
    gradeId?: string;
    sectionId?: string;
    rollNumber?: string;
    guardianName?: string;
    guardianPhone?: string;
    board?: string;
    mentorId?: string;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const name = body.name?.trim();
  if (!name || !body.gradeId || !body.sectionId) {
    return NextResponse.json(
      { error: "Full name, class, and section are required." },
      { status: 400 }
    );
  }

  const board = parseBoard(body.board ?? "STATE");
  if (!board) {
    return NextResponse.json({ error: "Choose CBSE or State Board." }, { status: 400 });
  }

  const mentorId = body.mentorId || null;
  if (mentorId && !(await isActiveMentor(mentorId))) {
    return NextResponse.json({ error: "Choose a mentor from the list." }, { status: 400 });
  }

  const studentId = body.studentId?.trim()
    ? normalizeLoginId(body.studentId)
    : await generateStudentId();

  const existing = await prisma.user.findUnique({
    where: { loginId: studentId },
    select: { id: true },
  });
  if (existing) {
    return NextResponse.json(
      { error: `Student ID ${studentId} already exists.` },
      { status: 409 }
    );
  }

  const admissionNumber = body.admissionNumber?.trim()
    ? normalizeLoginId(body.admissionNumber)
    : null;

  if (admissionNumber) {
    const existingAdm = await prisma.studentProfile.findUnique({
      where: { admissionNumber },
      select: { id: true },
    });
    if (existingAdm) {
      return NextResponse.json(
        { error: `Admission Number ${admissionNumber} already exists.` },
        { status: 409 }
      );
    }
  }

  const tempPassword = generateTempPassword();
  const passwordHash = await hashPassword(tempPassword);

  const created = await prisma.user.create({
    data: {
      loginId: studentId,
      name,
      role: Role.STUDENT,
      passwordHash,
      status: UserStatus.ACTIVE,
      mustChangePassword: true,
      studentProfile: {
        create: {
          studentId,
          admissionNumber,
          gradeId: body.gradeId,
          sectionId: body.sectionId,
          rollNumber: body.rollNumber?.trim() || null,
          guardianName: body.guardianName?.trim() || null,
          guardianPhone: body.guardianPhone?.trim() || null,
          board,
          mentorId,
        },
      },
    },
  });

  await logAudit({
    action: "CREATE_STUDENT",
    actorId: auth.user.id,
    targetId: created.id,
    metadata: { studentId, admissionNumber, name },
  });

  return NextResponse.json({
    ok: true,
    student: {
      id: created.id,
      loginId: created.loginId,
      name: created.name,
    },
    tempPassword,
  });
}
