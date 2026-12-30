import { NextRequest, NextResponse } from "next/server";
import { Prisma, Role, UserStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import {
  generateTempPassword,
  hashPassword,
  requireApiRole,
} from "@/lib/auth";
import { generateStudentId, normalizeLoginId } from "@/lib/id-generator";
import { logAudit } from "@/lib/audit";
import { isActiveMentor } from "@/lib/mentors";
import { parseEmail } from "@/lib/contact";
import { readCourseDetails } from "@/lib/course-form";
import { dayKey, monthKey, parseDay } from "@/lib/time";
import { FeeChangeError } from "@/lib/fees";
import { studentRows } from "@/lib/student-rows";
import { readTerms, saveTerms } from "@/lib/term-plans";
import { ensureCharges } from "@/lib/tuition";
import { amountChange, identityProblem } from "@/lib/identity-check";
import { firstChargeMonth } from "@/lib/tuition-math";

export async function GET() {
  const auth = await requireApiRole([Role.ADMIN]);
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  return NextResponse.json({ students: await studentRows() });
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
    email?: string;
    mentorId?: string;
    courseType?: string;
    joinedOn?: string;
    monthlyFee?: string;
    /** How a full-time student pays the yearly fee. */
    terms?: unknown;
    /** The answer to the identity check, needed with a monthly fee. */
    proof?: unknown;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const name = body.name?.trim();
  const { gradeId, sectionId } = body;
  if (!name || !gradeId || !sectionId) {
    return NextResponse.json(
      { error: "Full name, class, and section are required." },
      { status: 400 }
    );
  }

  const email = parseEmail(body.email);
  if (body.email?.trim() && !email) {
    return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  }

  const mentorId = body.mentorId || null;
  if (mentorId && !(await isActiveMentor(mentorId))) {
    return NextResponse.json({ error: "Choose a mentor from the list." }, { status: 400 });
  }

  const course = await readCourseDetails(
    { courseType: "FULL_TIME", ...body, joinedOn: body.joinedOn || dayKey(new Date()) },
    gradeId
  );
  if (course.error !== null) return NextResponse.json({ error: course.error }, { status: 400 });
  const { courseType, joined, monthlyFeePaise } = course.details;

  const terms = courseType === "FULL_TIME" ? readTerms(body.terms) : null;
  if (terms === "INVALID") {
    return NextResponse.json({ error: "Choose the number of terms." }, { status: 400 });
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

  if (monthlyFeePaise !== null) {
    const problem = await identityProblem(
      auth.user,
      {
        action: "new-student-fee",
        key: `${studentId} ${gradeId}`,
        title: `Monthly fee for the new student ${name} (${studentId})`,
        lines: [amountChange(null, monthlyFeePaise, "class fee")],
      },
      body.proof
    );
    if (problem) return problem;
  }

  const tempPassword = generateTempPassword();
  const passwordHash = await hashPassword(tempPassword);

  let termChange: Awaited<ReturnType<typeof saveTerms>> = null;
  const createStudent = async (tx: Prisma.TransactionClient) => {
    const user = await tx.user.create({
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
            gradeId,
            sectionId,
            rollNumber: body.rollNumber?.trim() || null,
            guardianName: body.guardianName?.trim() || null,
            guardianPhone: body.guardianPhone?.trim() || null,
            email,
            mentorId,
            courseType,
            joinedOn: parseDay(joined!),
            monthlyFeePaise,
            tuitionFrom:
              courseType === "TUITION" ? firstChargeMonth(joined!, monthKey(new Date())) : null,
          },
        },
      },
    });

    if (terms) termChange = await saveTerms(tx, user.id, terms);
    return user;
  };
  let created: Awaited<ReturnType<typeof createStudent>>;
  try {
    created = await prisma.$transaction(createStudent);
  } catch (err) {
    if (err instanceof FeeChangeError) {
      return NextResponse.json({ error: err.message }, { status: 409 });
    }
    throw err;
  }

  await ensureCharges({ studentId: created.id });

  await logAudit({
    action: "CREATE_STUDENT",
    actorId: auth.user.id,
    targetId: created.id,
    metadata: { studentId, admissionNumber, name, courseType, joined, monthlyFeePaise },
  });
  if (termChange) {
    await logAudit({
      action: "SET_FEE_TERMS",
      actorId: auth.user.id,
      targetId: created.id,
      metadata: termChange,
    });
  }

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
