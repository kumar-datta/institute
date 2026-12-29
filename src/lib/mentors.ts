import { prisma } from "./db";

export async function isActiveMentor(teacherProfileId: string): Promise<boolean> {
  const count = await prisma.teacherProfile.count({
    where: { id: teacherProfileId, type: "MENTOR", user: { status: "ACTIVE" } },
  });
  return count > 0;
}

export async function listMentors(): Promise<{ id: string; name: string }[]> {
  const rows = await prisma.teacherProfile.findMany({
    where: { type: "MENTOR", user: { status: "ACTIVE" } },
    select: { id: true, user: { select: { name: true } } },
    orderBy: { user: { name: "asc" } },
  });
  return rows.map((r) => ({ id: r.id, name: r.user.name }));
}
