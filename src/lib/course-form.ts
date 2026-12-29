import { prisma } from "./db";
import { parseRupees } from "./money";
import { addDays, dayKey, parseDay } from "./time";
import { CourseDetails, parseCourse } from "./tuition-math";

const EARLIEST_JOINING_DAY = "2000-01-01";

/** Checks the course fields of the student form. */
export async function readCourseDetails(
  body: { courseType?: unknown; joinedOn?: unknown; monthlyFee?: unknown },
  gradeId: string
): Promise<{ details: CourseDetails; error: null } | { details: null; error: string }> {
  const no = (error: string) => ({ details: null, error });
  const courseType = parseCourse(body.courseType);
  if (!courseType) return no("Choose Full-time or Tuition.");

  const joined = typeof body.joinedOn === "string" ? body.joinedOn.trim() : "";
  if (joined && !parseDay(joined)) return no("Enter a valid joining date.");
  if (joined && (joined < EARLIEST_JOINING_DAY || joined > dayKey(addDays(new Date(), 366)))) {
    return no("Check the year of the joining date.");
  }
  if (courseType === "FULL_TIME") {
    return {
      details: { courseType, joined: joined || null, gradeId, monthlyFeePaise: null },
      error: null,
    };
  }

  if (!joined) return no("Enter the joining date.");
  const rawFee = String(body.monthlyFee ?? "").trim();
  const monthlyFeePaise = rawFee ? parseRupees(rawFee) : null;
  if (rawFee && !monthlyFeePaise) return no("Enter this student's monthly fee in rupees.");
  if (!rawFee && !(await prisma.tuitionPlan.findUnique({ where: { gradeId } }))) {
    return no("Set the monthly tuition fee for this class first, or enter one for this student.");
  }
  return { details: { courseType, joined, gradeId, monthlyFeePaise }, error: null };
}
