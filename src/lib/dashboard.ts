import { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { allStudentFees, ONLINE_METHODS } from "./fees";
import { sortSubjects } from "./boards";
import { addDays, dayKey, formatDate, monthKey, startOfDay, startOfMonth } from "./time";

export type Range = "today" | "month" | "overall";

export function parseRange(raw: unknown): Range {
  return raw === "today" || raw === "overall" ? raw : "month";
}

export type CourseFilter = "all" | "full" | "tuition";
export type PaidFilter = "all" | "offline" | "online";

export function parseCourseFilter(raw: unknown): CourseFilter {
  return raw === "full" || raw === "tuition" ? raw : "all";
}

export function parsePaidFilter(raw: unknown): PaidFilter {
  return raw === "offline" || raw === "online" ? raw : "all";
}

/** Payments with a part for the chosen course that came in the chosen way. */
export function paymentWhere(course: CourseFilter, paid: PaidFilter): Prisma.PaymentWhereInput {
  return {
    ...(paid === "online" ? { method: { in: ONLINE_METHODS } } : {}),
    ...(paid === "offline" ? { method: { notIn: ONLINE_METHODS } } : {}),
    ...(course === "tuition" ? { tuitionPaise: { not: 0 } } : {}),
    ...(course === "full"
      ? { NOT: { amountPaise: { equals: prisma.payment.fields.tuitionPaise } } }
      : {}),
  };
}

const DAYS_SHOWN_FOR_TODAY = 14;
const MAX_MONTHS = 24;
const HELP_BELOW_PERCENT = 50;
const HELP_MIN_TESTS = 2;

export interface CollectionPoint {
  label: string;
  detail: string;
  paise: number;
}

/** Money received less reversals, for the chosen period, with chart points. */
export async function collections(
  range: Range,
  course: CourseFilter = "all",
  paid: PaidFilter = "all",
  now = new Date()
) {
  const share = (p: { amountPaise: number; tuitionPaise: number }) =>
    course === "tuition"
      ? p.tuitionPaise
      : p.amountPaise - (course === "full" ? p.tuitionPaise : 0);
  const from =
    range === "today" ? startOfDay(now) : range === "month" ? startOfMonth(now) : undefined;
  const byMethod = await prisma.payment.groupBy({
    by: ["method"],
    where: { paidOn: { gte: from } },
    _sum: { amountPaise: true, tuitionPaise: true },
  });
  const totals = { all: 0, offline: 0, online: 0 };
  for (const { method, _sum } of byMethod) {
    const paise = share({
      amountPaise: _sum.amountPaise ?? 0,
      tuitionPaise: _sum.tuitionPaise ?? 0,
    });
    totals.all += paise;
    totals[ONLINE_METHODS.includes(method) ? "online" : "offline"] += paise;
  }

  const points = new Map<string, CollectionPoint>();
  let chartFrom: Date;
  if (range === "overall") {
    const first = await prisma.payment.findFirst({
      orderBy: { paidOn: "asc" },
      select: { paidOn: true },
    });
    const firstMonth = first ? monthKey(first.paidOn) : monthKey(now);
    let back = 0;
    while (back < MAX_MONTHS - 1 && monthKey(startOfMonth(now, -back)) > firstMonth) back++;
    chartFrom = startOfMonth(now, -back);
    for (let i = back; i >= 0; i--) {
      const [, month, year] = formatDate(startOfMonth(now, -i)).split(" ");
      points.set(monthKey(startOfMonth(now, -i)), {
        label: month,
        detail: `${month} ${year}`,
        paise: 0,
      });
    }
  } else {
    chartFrom =
      range === "today" ? addDays(startOfDay(now), 1 - DAYS_SHOWN_FOR_TODAY) : startOfMonth(now);
    for (let day = chartFrom; day <= now; day = addDays(day, 1)) {
      const detail = formatDate(day);
      points.set(dayKey(day), { label: detail.replace(/ \d{4}$/, ""), detail, paise: 0 });
    }
  }

  const payments = await prisma.payment.findMany({
    where: { paidOn: { gte: chartFrom }, ...paymentWhere(course, paid) },
    select: { paidOn: true, amountPaise: true, tuitionPaise: true },
  });
  for (const p of payments) {
    const point = points.get(range === "overall" ? monthKey(p.paidOn) : dayKey(p.paidOn));
    if (point) point.paise += share(p);
  }
  return { totals, points: [...points.values()] };
}

export async function pendingDues(course: CourseFilter = "all") {
  const dues = (await allStudentFees()).map((s) =>
    course === "tuition" ? s.tuitionDuePaise : course === "full" ? s.yearlyDuePaise : s.duePaise
  );
  const owing = dues.filter((paise) => paise > 0);
  return {
    totalPaise: owing.reduce((sum, paise) => sum + paise, 0),
    students: owing.length,
  };
}

/** Average score for each class and subject, from marked tests. */
export async function averageScores() {
  const rows = await prisma.assessment.groupBy({
    by: ["gradeId", "subjectId"],
    where: { markingStatus: "DONE", student: { status: "ACTIVE" } },
    _avg: { percentage: true },
    _count: { _all: true },
  });
  const [grades, subjects] = await Promise.all([
    prisma.grade.findMany({
      where: { id: { in: rows.map((r) => r.gradeId) } },
      orderBy: { level: "asc" },
    }),
    prisma.subject.findMany({ where: { id: { in: rows.map((r) => r.subjectId) } } }),
  ]);
  const cell = new Map(rows.map((r) => [`${r.gradeId}|${r.subjectId}`, r]));
  const columns = sortSubjects(subjects);
  return {
    subjects: columns.map((s) => s.name),
    classes: grades.map((g) => {
      const own = rows.filter((r) => r.gradeId === g.id);
      const tests = own.reduce((sum, r) => sum + r._count._all, 0);
      const points = own.reduce((sum, r) => sum + (r._avg.percentage ?? 0) * r._count._all, 0);
      return {
        name: g.name,
        tests,
        average: Math.round(points / tests),
        bySubject: columns.map((s) => {
          const avg = cell.get(`${g.id}|${s.id}`)?._avg.percentage;
          return avg == null ? null : Math.round(avg);
        }),
      };
    }),
  };
}

/** Students whose average is under 50% over at least two marked tests. */
export async function studentsNeedingHelp(limit = 8) {
  const rows = await prisma.assessment.groupBy({
    by: ["studentId"],
    where: { markingStatus: "DONE", student: { status: "ACTIVE" } },
    _avg: { percentage: true },
    _count: { _all: true },
    having: { percentage: { _avg: { lt: HELP_BELOW_PERCENT } } },
    orderBy: { _avg: { percentage: "asc" } },
  });
  const picked = rows.filter((r) => r._count._all >= HELP_MIN_TESTS).slice(0, limit);
  const students = await prisma.user.findMany({
    where: { id: { in: picked.map((r) => r.studentId) } },
    select: { id: true, name: true, studentProfile: { select: { grade: true } } },
  });
  const byId = new Map(students.map((s) => [s.id, s]));
  return picked.flatMap((r) => {
    const s = byId.get(r.studentId);
    return s
      ? [
          {
            id: s.id,
            name: s.name,
            gradeName: s.studentProfile?.grade.name ?? "",
            average: Math.round(r._avg.percentage ?? 0),
            tests: r._count._all,
          },
        ]
      : [];
  });
}
