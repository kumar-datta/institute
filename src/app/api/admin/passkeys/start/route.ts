import { NextRequest, NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { fail, readBody } from "@/lib/api";
import { requireApiRole } from "@/lib/auth";
import { deviceListProblem, startRegistration } from "@/lib/identity-check";

/** Checks the setup code, or an existing device, and starts adding a device. */
export async function POST(req: NextRequest) {
  const auth = await requireApiRole([Role.ADMIN]);
  if (auth.error || !auth.user) return fail(auth.error ?? "Unauthorized", auth.status);
  const body = (await readBody(req)) ?? {};
  const allowed = await deviceListProblem(
    auth.user,
    {
      action: "add-device",
      key: auth.user.id,
      title: "Add a device",
      lines: ["Another device will be able to approve fee changes."],
    },
    body
  );
  if (allowed.problem) return allowed.problem;
  return NextResponse.json(await startRegistration(auth.user, allowed.codeId));
}
