import { prisma } from "./db";

/**
 * Generates the next unique Employee ID in the format TCH-0001, TCH-0002, etc.
 */
export async function generateEmployeeId(): Promise<string> {
  const count = await prisma.teacherProfile.count({
    where: { NOT: { employeeId: { startsWith: "DEMO-" } } },
  });
  let seq = count + 1;
  while (true) {
    const candidate = `TCH-${String(seq).padStart(4, "0")}`;
    const existing = await prisma.user.findUnique({
      where: { loginId: candidate },
      select: { id: true },
    });
    if (!existing) return candidate;
    seq++;
  }
}

/**
 * Generates the next unique Student ID in the format BEC2601, BEC2602, etc.
 * BEC = Bala Edu Center, 26 = Admission year (2-digit), 01 = sequence number.
 */
export async function generateStudentId(): Promise<string> {
  const yearShort = String(new Date().getFullYear()).slice(-2);
  const prefix = `BEC${yearShort}`;
  const count = await prisma.studentProfile.count({
    where: { NOT: { studentId: { startsWith: "DEMO-" } } },
  });
  let seq = count + 1;
  while (true) {
    const candidate = `${prefix}${String(seq).padStart(2, "0")}`;
    const existing = await prisma.user.findUnique({
      where: { loginId: candidate },
      select: { id: true },
    });
    if (!existing) return candidate;
    seq++;
  }
}

/**
 * Normalizes login IDs so lookups and uniqueness are case-insensitive.
 */
export function normalizeLoginId(raw: string): string {
  return raw.trim().toUpperCase();
}
