import { NextRequest, NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { fail, readBody } from "@/lib/api";
import { logAudit } from "@/lib/audit";
import { requireApiRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { deviceListProblem, spendCode } from "@/lib/identity-check";

/** Removes a device. Needs a setup code or a device that is already set up. */
export async function DELETE(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await requireApiRole([Role.ADMIN]);
  if (auth.error || !auth.user) return fail(auth.error ?? "Unauthorized", auth.status);
  const { id } = await context.params;
  const passkey = await prisma.passkey.findFirst({ where: { id, userId: auth.user.id } });
  if (!passkey) return fail("Device not found.", 404);
  const allowed = await deviceListProblem(
    auth.user,
    {
      action: "remove-device",
      key: id,
      title: "Remove a device",
      lines: [`${passkey.name} will no longer be able to approve fee changes.`],
    },
    (await readBody(req)) ?? {}
  );
  if (allowed.problem) return allowed.problem;
  if (allowed.codeId && !(await spendCode(allowed.codeId))) {
    return fail("This code was already used.", 403);
  }
  await prisma.passkey.deleteMany({ where: { id } });
  await logAudit({
    action: "REMOVE_PASSKEY",
    actorId: auth.user.id,
    metadata: { device: passkey.name, allowedBy: allowed.codeId ? "setup code" : "a device" },
  });
  return NextResponse.json({ ok: true });
}
