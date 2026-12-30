import { prisma } from "./db";
import { everyStudentsFees, StudentFees } from "./fees";
import { dayKey } from "./time";
import type { Course } from "./tuition-math";

/** A student as the admin's list and form use them. */
export interface StudentRow {
  id: string;
  loginId: string;
  name: string;
  status: "ACTIVE" | "INACTIVE";
  studentId: string;
  admissionNumber: string;
  gradeId: string;
  gradeName: string;
  sectionId: string;
  sectionName: string;
  rollNumber: string;
  guardianName: string;
  guardianPhone: string;
  email: string;
  mentorId: string;
  courseType: Course;
  joinedOn: string;
  monthlyFeePaise: number | null;
  /** What the yearly fee form needs. */
  yearly: Pick<StudentFees, "discountPaise" | "yearlyPaidPaise" | "termPlan"> | null;
}

/** Every student, the newest first. */
export async function studentRows(): Promise<StudentRow[]> {
  const [students, fees] = await Promise.all([
    prisma.user.findMany({
      where: { role: "STUDENT" },
      include: { studentProfile: { include: { grade: true, section: true } } },
      orderBy: { createdAt: "desc" },
    }),
    everyStudentsFees(),
  ]);
  return students.map((s) => {
    const sp = s.studentProfile;
    const f = fees.get(s.id);
    return {
      id: s.id,
      loginId: s.loginId,
      name: s.name,
      status: s.status,
      studentId: sp?.studentId ?? s.loginId,
      admissionNumber: sp?.admissionNumber ?? "",
      gradeId: sp?.gradeId ?? "",
      gradeName: sp?.grade.name ?? "",
      sectionId: sp?.sectionId ?? "",
      sectionName: sp?.section.name ?? "",
      rollNumber: sp?.rollNumber ?? "",
      guardianName: sp?.guardianName ?? "",
      guardianPhone: sp?.guardianPhone ?? "",
      email: sp?.email ?? "",
      mentorId: sp?.mentorId ?? "",
      courseType: sp?.courseType ?? "FULL_TIME",
      joinedOn: sp?.joinedOn ? dayKey(sp.joinedOn) : "",
      monthlyFeePaise: sp?.monthlyFeePaise ?? null,
      yearly: f
        ? {
            discountPaise: f.discountPaise,
            yearlyPaidPaise: f.yearlyPaidPaise,
            termPlan: f.termPlan,
          }
        : null,
    };
  });
}
