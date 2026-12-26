import { NextRequest, NextResponse } from "next/server";
import { Role, UserStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import {
  createSession,
  getDashboardPathForRole,
  verifyPassword,
} from "@/lib/auth";
import { normalizeLoginId } from "@/lib/id-generator";
import { logAudit } from "@/lib/audit";
import { checkIpRateLimit } from "@/lib/rate-limit";

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MINUTES = 15;
const GENERIC_ERROR = "Invalid login details for this portal.";

function parseRole(raw: unknown): Role | null {
  if (raw === "ADMIN" || raw === "admin") return Role.ADMIN;
  if (raw === "TEACHER" || raw === "teacher") return Role.TEACHER;
  if (raw === "STUDENT" || raw === "student") return Role.STUDENT;
  return null;
}

export async function POST(req: NextRequest) {
  const ipAddress =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "unknown";

  const rate = checkIpRateLimit(ipAddress);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Too many login attempts. Please try again shortly." },
      { status: 429 }
    );
  }

  let body: {
    loginId?: string;
    password?: string;
    role?: string;
    standard?: number | string;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const role = parseRole(body.role);
  const rawLoginId = typeof body.loginId === "string" ? body.loginId : "";
  const password = typeof body.password === "string" ? body.password : "";

  if (!role || !rawLoginId.trim() || !password) {
    return NextResponse.json({ error: GENERIC_ERROR }, { status: 401 });
  }

  const loginId = normalizeLoginId(rawLoginId);
  const user = await prisma.user.findUnique({
    where: { loginId },
    include: {
      studentProfile: {
        include: { grade: true },
      },
    },
  });

  if (!user || user.role !== role || user.status !== UserStatus.ACTIVE) {
    await logAudit({
      action: "LOGIN_FAILED",
      targetId: user?.id ?? null,
      metadata: { loginId, portalRole: role, reason: "invalid_or_inactive" },
      ipAddress,
    });
    return NextResponse.json({ error: GENERIC_ERROR }, { status: 401 });
  }

  if (user.lockedUntil && user.lockedUntil > new Date()) {
    await logAudit({
      action: "LOGIN_FAILED",
      targetId: user.id,
      metadata: { loginId, portalRole: role, reason: "account_locked" },
      ipAddress,
    });
    return NextResponse.json(
      {
        error:
          "Account temporarily locked due to repeated failed attempts. Please try again in 15 minutes or contact the Admin.",
      },
      { status: 429 }
    );
  }

  const valid = await verifyPassword(password, user.passwordHash);
  if (!valid) {
    const nextAttempts = user.failedLoginAttempts + 1;
    const shouldLock = nextAttempts >= MAX_FAILED_ATTEMPTS;

    // Verify student's entered Class / Standard matches their registered standard
  if (role === Role.STUDENT) {
    const enteredStandard = Number(body.standard);
    const registeredLevel = user.studentProfile?.grade?.level;
    if (
      !Number.isInteger(enteredStandard) ||
      enteredStandard < 1 ||
      enteredStandard > 12 ||
      enteredStandard !== registeredLevel
    ) {
      await logAudit({
        action: "LOGIN_FAILED",
        targetId: user.id,
        metadata: {
          loginId,
          portalRole: role,
          reason: "standard_mismatch",
          enteredStandard,
          registeredLevel,
        },
        ipAddress,
      });
      return NextResponse.json(
        {
          error:
            "Entered Class / Standard does not match your registered student details.",
        },
        { status: 401 }
      );
    }
  }

  await prisma.user.update({
      where: { id: user.id },
      data: {
        failedLoginAttempts: shouldLock ? 0 : nextAttempts,
        lockedUntil: shouldLock
          ? new Date(Date.now() + LOCKOUT_MINUTES * 60 * 1000)
          : null,
      },
    });

    await logAudit({
      action: shouldLock ? "ACCOUNT_LOCKED" : "LOGIN_FAILED",
      targetId: user.id,
      metadata: { loginId, portalRole: role, attempts: nextAttempts },
      ipAddress,
    });

    if (shouldLock) {
      return NextResponse.json(
        {
          error:
            "Account temporarily locked due to repeated failed attempts. Please try again in 15 minutes or contact the Admin.",
        },
        { status: 429 }
      );
    }

    return NextResponse.json({ error: GENERIC_ERROR }, { status: 401 });
  }

  // Verify student's entered Class / Standard matches their registered standard
  if (role === Role.STUDENT) {
    const enteredStandard = Number(body.standard);
    const registeredLevel = user.studentProfile?.grade?.level;
    if (
      !Number.isInteger(enteredStandard) ||
      enteredStandard < 1 ||
      enteredStandard > 12 ||
      enteredStandard !== registeredLevel
    ) {
      await logAudit({
        action: "LOGIN_FAILED",
        targetId: user.id,
        metadata: {
          loginId,
          portalRole: role,
          reason: "standard_mismatch",
          enteredStandard,
          registeredLevel,
        },
        ipAddress,
      });
      return NextResponse.json(
        {
          error:
            "Entered Class / Standard does not match your registered student details.",
        },
        { status: 401 }
      );
    }
  }

  await prisma.user.update({
    where: { id: user.id },
    data: {
      failedLoginAttempts: 0,
      lockedUntil: null,
      lastLoginAt: new Date(),
    },
  });

  await createSession(user.id);
  await logAudit({
    action: "LOGIN_SUCCESS",
    actorId: user.id,
    targetId: user.id,
    metadata: { role: user.role },
    ipAddress,
  });

  const redirectTo = user.mustChangePassword
    ? "/change-password"
    : getDashboardPathForRole(user.role);

  return NextResponse.json({
    ok: true,
    redirectTo,
    mustChangePassword: user.mustChangePassword,
  });
}
