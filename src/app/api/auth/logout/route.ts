import { NextRequest, NextResponse } from "next/server";
import { revokeCurrentSession } from "@/lib/auth";
import { logAudit } from "@/lib/audit";

export async function POST(req: NextRequest) {
  const ipAddress =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "unknown";

  const session = await revokeCurrentSession();
  if (session) {
    await logAudit({
      action: "LOGOUT",
      actorId: session.userId,
      targetId: session.userId,
      metadata: { session: session.id },
      ipAddress,
    });
  }

  return NextResponse.json({ ok: true, redirectTo: "/" });
}
