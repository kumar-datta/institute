import { NextRequest, NextResponse } from "next/server";
import { Role, UserStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireApiRole, revokeUserSessions } from "@/lib/auth";
import { normalizeLoginId } from "@/lib/id-generator";
import { logAudit } from "@/lib/audit";
import { isActiveMentor } from "@/lib/mentors";
import { parseEmail } from "@/lib/contact";
import { readCourseDetails } from "@/lib/course-form";
import { dayKey, monthKey, parseDay } from "@/lib/time";
import {
  addMissingCharges,
  advanceCredit,
  dropMonthsAhead,
  ensureCharges,
  planCourseChange,
  takeTurn,
} from "@/lib/tuition";
import { formatPaise } from "@/lib/money";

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
    email?: string;
    mentorId?: string;
    courseType?: string;
    joinedOn?: string;
    monthlyFee?: string;
    /** The effects on fees that the admin was shown and accepted. */
    confirmed?: string[];
    status?: UserStatus;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  if (body.status && body.status !== existing.status) {
    // The months up to now are charged before leaving. After a break, tuition
    // starts again from the month the student returns.
    await ensureCharges({ studentId: id });
    const { tuitionFrom } = existing.studentProfile;
    const month = monthKey(new Date());
    const status = body.status;
    const toConfirm = await prisma.$transaction(async (tx) => {
      await takeTurn(tx);
      if (status === UserStatus.INACTIVE) {
        const credit = await advanceCredit(tx, id);
        const lines =
          credit > 0
            ? [
                `${formatPaise(credit)} of tuition is paid in advance. It stays as advance credit and is used if the student returns.`,
                "The credit is listed on the Fees page. To give the money back, reverse the payment there.",
              ]
            : [];
        if (lines.length > 0 && body.confirmed?.join("\n") !== lines.join("\n")) return lines;
        await dropMonthsAhead(tx, id);
      }
      await tx.user.update({
        where: { id },
        data: {
          status,
          ...(status === UserStatus.ACTIVE && tuitionFrom && tuitionFrom < month
            ? { studentProfile: { update: { tuitionFrom: month } } }
            : {}),
        },
      });
      return null;
    });
    if (toConfirm) {
      return NextResponse.json(
        { error: "This student has paid in advance. Check and confirm.", confirm: toConfirm },
        { status: 409 }
      );
    }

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

  const email = parseEmail(body.email);
  if (body.email?.trim() && !email) {
    return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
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

  const saved = existing.studentProfile;
  const gradeId = body.gradeId;
  const course = await readCourseDetails(
    {
      courseType: body.courseType ?? saved.courseType,
      joinedOn: body.joinedOn ?? (saved.joinedOn ? dayKey(saved.joinedOn) : ""),
      monthlyFee:
        body.monthlyFee ?? (saved.monthlyFeePaise ? String(saved.monthlyFeePaise / 100) : ""),
    },
    gradeId
  );
  if (course.error !== null) return NextResponse.json({ error: course.error }, { status: 400 });
  const { courseType, joined, monthlyFeePaise } = course.details;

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

  const toConfirm = await prisma.$transaction(async (tx) => {
    await takeTurn(tx);
    // Months up to now are charged on the old terms first.
    await addMissingCharges(tx, { studentId: id });
    const change = await planCourseChange(tx, id, course.details);
    if (change.lines.length > 0 && body.confirmed?.join("\n") !== change.lines.join("\n")) {
      return change.lines;
    }
    await change.apply();

    await tx.user.update({
      where: { id },
      data: { name },
    });

    await tx.studentProfile.update({
      where: { id: existing.studentProfile!.id },
      data: {
        admissionNumber,
        gradeId,
        sectionId: body.sectionId,
        rollNumber: body.rollNumber?.trim() || null,
        guardianName: body.guardianName?.trim() || null,
        guardianPhone: body.guardianPhone?.trim() || null,
        ...(body.email === undefined ? {} : { email }),
        mentorId,
        courseType,
        joinedOn: joined ? parseDay(joined) : null,
        monthlyFeePaise,
        tuitionFrom: change.tuitionFrom,
      },
    });
    await addMissingCharges(tx, { studentId: id });
    return null;
  });
  if (toConfirm) {
    return NextResponse.json(
      { error: "This changes the student's fees. Check and confirm.", confirm: toConfirm },
      { status: 409 }
    );
  }

  await logAudit({
    action: "EDIT_STUDENT",
    actorId: auth.user.id,
    targetId: id,
    metadata: {
      studentId: saved.studentId,
      name,
      ...(saved.courseType !== courseType ? { course: [saved.courseType, courseType] } : {}),
      ...(body.confirmed?.length ? { confirmed: body.confirmed } : {}),
      ...(saved.monthlyFeePaise !== monthlyFeePaise
        ? { monthlyFeePaise: [saved.monthlyFeePaise, monthlyFeePaise] }
        : {}),
    },
  });

  return NextResponse.json({ ok: true });
}
