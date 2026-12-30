import crypto from "crypto";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Role, UserStatus } from "@prisma/client";
import { prisma } from "./db";

export const SESSION_COOKIE_NAME = "sva_session";
const SESSION_TTL_DAYS = 7;

export function hashToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(
  password: string,
  hash: string
): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

/**
 * Generates a readable, strong 10-character temporary password.
 */
export function generateTempPassword(): string {
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const lower = "abcdefghjkmnpqrstuvwxyz";
  const digits = "23456789";
  const symbols = "@#$%&*";
  const all = upper + lower + digits + symbols;

  const bytes = crypto.randomBytes(10);
  const chars = [
    upper[bytes[0] % upper.length],
    lower[bytes[1] % lower.length],
    digits[bytes[2] % digits.length],
    symbols[bytes[3] % symbols.length],
  ];

  for (let i = 4; i < 10; i++) {
    chars.push(all[bytes[i] % all.length]);
  }

  // Shuffle deterministically with crypto bytes
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.randomBytes(1)[0] % (i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }

  return chars.join("");
}

/** Returns the ID of the new session, which is not secret. */
export async function createSession(userId: string): Promise<string> {
  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(
    Date.now() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000
  );

  const { id } = await prisma.session.create({
    data: {
      tokenHash,
      userId,
      expiresAt,
    },
  });

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
  return id;
}

export async function revokeUserSessions(userId: string): Promise<void> {
  await prisma.session.deleteMany({
    where: { userId },
  });
}

export async function revokeCurrentSession(): Promise<{ id: string; userId: string } | null> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  let ended: { id: string; userId: string } | null = null;

  if (rawToken) {
    const tokenHash = hashToken(rawToken);
    const existing = await prisma.session.findUnique({
      where: { tokenHash },
      select: { id: true, userId: true },
    });
    if (existing) {
      ended = existing;
      await prisma.session.delete({ where: { id: existing.id } });
    }
  }

  cookieStore.delete(SESSION_COOKIE_NAME);
  return ended;
}

export async function getCurrentUser() {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!rawToken) return null;

  const tokenHash = hashToken(rawToken);
  const session = await prisma.session.findUnique({
    where: { tokenHash },
    include: {
      user: {
        include: {
          teacherProfile: {
            include: {
              assignments: {
                include: {
                  grade: true,
                  section: true,
                  subject: true,
                },
              },
            },
          },
          studentProfile: {
            include: {
              grade: {
                include: {
                  subjects: {
                    include: { subject: true },
                    orderBy: { subject: { name: "asc" } },
                  },
                },
              },
              section: true,
            },
          },
        },
      },
    },
  });

  if (!session) return null;

  if (
    session.expiresAt <= new Date() ||
    session.user.status !== UserStatus.ACTIVE
  ) {
    await prisma.session.delete({ where: { id: session.id } }).catch(() => {});
    return null;
  }

  return { ...session.user, sessionId: session.id };
}

export function getDashboardPathForRole(role: Role): string {
  switch (role) {
    case Role.ADMIN:
      return "/admin";
    case Role.TEACHER:
      return "/teacher";
    case Role.STUDENT:
      return "/student";
  }
}

export function getLoginPathForRole(role: Role): string {
  switch (role) {
    case Role.ADMIN:
      return "/login/admin";
    case Role.TEACHER:
      return "/login/teacher";
    case Role.STUDENT:
      return "/login/student";
  }
}

/**
 * Server-component guard for protected pages/layouts.
 * Ensures active session, checks forced password change, and enforces role.
 */
export async function requireRole(
  allowedRoles: Role[],
  options: { allowMustChangePassword?: boolean } = {}
) {
  const user = await getCurrentUser();
  if (!user) {
    redirect(getLoginPathForRole(allowedRoles[0]));
  }

  if (user.mustChangePassword && !options.allowMustChangePassword) {
    redirect("/change-password");
  }

  if (!allowedRoles.includes(user.role)) {
    redirect(getDashboardPathForRole(user.role));
  }

  return user;
}

/**
 * API route guard for authenticated endpoints.
 */
export async function requireApiRole(allowedRoles: Role[]) {
  const user = await getCurrentUser();
  if (!user) {
    return { error: "Unauthorized", status: 401 as const, user: null };
  }
  if (!allowedRoles.includes(user.role)) {
    return { error: "Forbidden", status: 403 as const, user: null };
  }
  if (user.mustChangePassword) {
    return {
      error: "Please change your temporary password first.",
      status: 403 as const,
      user: null,
    };
  }
  return { error: null, status: 200 as const, user };
}
