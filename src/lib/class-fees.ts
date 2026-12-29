import { prisma } from "./db";
import { academicYear } from "./time";

export interface ClassFee {
  id: string;
  name: string;
  yearlyPaise: number | null;
  monthlyPaise: number | null;
  /** True while either fee is part of the sample data. */
  isSample: boolean;
}

/** Each class with its yearly fee for this school year and its monthly tuition fee. */
export async function classFees(): Promise<ClassFee[]> {
  const grades = await prisma.grade.findMany({
    where: { isOffered: true },
    include: { feePlans: { where: { academicYear: academicYear() } }, tuitionPlan: true },
    orderBy: { level: "asc" },
  });
  return grades.map((g) => ({
    id: g.id,
    name: g.name,
    yearlyPaise: g.feePlans[0]?.amountPaise ?? null,
    monthlyPaise: g.tuitionPlan?.amountPaise ?? null,
    isSample: Boolean(g.feePlans[0]?.isDemo || g.tuitionPlan?.isDemo),
  }));
}
