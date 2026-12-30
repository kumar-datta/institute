import { NextRequest, NextResponse } from "next/server";
import { Role } from "@prisma/client";
import type { RegistrationResponseJSON } from "@simplewebauthn/server";
import { fail, readBody, text } from "@/lib/api";
import { requireApiRole } from "@/lib/auth";
import { finishRegistration } from "@/lib/identity-check";

/** Saves the device that was just set up. */
export async function POST(req: NextRequest) {
  const auth = await requireApiRole([Role.ADMIN]);
  if (auth.error || !auth.user) return fail(auth.error ?? "Unauthorized", auth.status);
  const body = await readBody(req);
  if (!body?.response || typeof body.response !== "object") return fail("Invalid request.");
  const result = await finishRegistration(
    auth.user,
    body.id,
    body.response as RegistrationResponseJSON,
    text(body.name, 60) || "This computer"
  );
  return result.ok ? NextResponse.json({ ok: true }) : fail(result.error, 403);
}
