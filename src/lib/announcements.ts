import { Prisma } from "@prisma/client";
import { prisma } from "./db";
import type { getCurrentUser } from "./auth";

type SignedInUser = NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>;

export function visibleAnnouncements(user: SignedInUser): Prisma.AnnouncementWhereInput {
  if (user.role === "ADMIN") return {};
  const everyone = { gradeId: null };

  if (user.role === "STUDENT") {
    const sp = user.studentProfile;
    return {
      audience: { in: ["EVERYONE", "STUDENTS"] },
      OR: sp
        ? [
            everyone,
            { gradeId: sp.gradeId, OR: [{ sectionId: null }, { sectionId: sp.sectionId }] },
          ]
        : [everyone],
    };
  }

  const tp = user.teacherProfile;
  if (tp?.type === "HEADMASTER") return {};
  const classes = [
    ...(tp?.assignments ?? []).map(({ gradeId, sectionId }) => ({ gradeId, sectionId })),
    ...(tp?.inChargeGradeId && tp.inChargeSectionId
      ? [{ gradeId: tp.inChargeGradeId, sectionId: tp.inChargeSectionId }]
      : []),
  ];
  return {
    OR: [
      { authorId: user.id },
      {
        audience: { in: ["EVERYONE", "TEACHERS"] },
        OR: [
          everyone,
          ...classes.map((c) => ({
            gradeId: c.gradeId,
            OR: [{ sectionId: null }, { sectionId: c.sectionId }],
          })),
        ],
      },
    ],
  };
}

export function listAnnouncements(user: SignedInUser, take = 50) {
  return prisma.announcement.findMany({
    where: visibleAnnouncements(user),
    include: {
      author: { select: { name: true } },
      grade: { select: { name: true } },
      section: { select: { name: true } },
    },
    orderBy: { createdAt: "desc" },
    take,
  });
}

export type AnnouncementItem = Awaited<ReturnType<typeof listAnnouncements>>[number];
