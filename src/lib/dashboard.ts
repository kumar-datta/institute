import { prisma } from "./db";
import { allStudentFees } from "./fees";
import { sortSubjects } from "./boards";
import { addDays, dayKey, formatDate, monthKey, startOfDay, startOfMonth } from "./time";

export type Range = "today" | "month" | "overall";

export function parseRange(raw: unknown): Range {
  return raw === "today" || raw === "overall" ? raw : "month";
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
export async function collections(range: Range, now = new Date()) {
  const from =
    range === "today" ? startOfDay(now) : range === "month" ? startOfMonth(now) : undefined;
  const total = await prisma.payment.aggregate({
    where: { paidOn: { gte: from } },
    _sum: { amountPaise: true },
  });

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
    where: { paidOn: { gte: chartFrom } },
    select: { paidOn: true, amountPaise: true },
  });
  for (const p of payments) {
    const point = points.get(range === "overall" ? monthKey(p.paidOn) : dayKey(p.paidOn));
    if (point) point.paise += p.amountPaise;
  }
  return { totalPaise: total._sum.amountPaise ?? 0, points: [...points.values()] };
}

export async function pendingDues() {
  const students = await allStudentFees();
  const owing = students.filter((s) => s.duePaise > 0);
  return {
    totalPaise: owing.reduce((sum, s) => sum + s.duePaise, 0),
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
