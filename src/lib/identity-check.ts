import crypto from "crypto";
import { NextResponse } from "next/server";
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type AuthenticationResponseJSON,
  type RegistrationResponseJSON,
} from "@simplewebauthn/server";
import { fail } from "./api";
import { logAudit } from "./audit";
import { prisma } from "./db";
import { formatPaise } from "./money";

/**
 * Asks the admin to confirm with the device's face, fingerprint or PIN before
 * a fee amount is saved, so a stolen password is not enough.
 */

const SCHOOL = "Bala Edu Center";
const CHECK_MS = 2 * 60_000;
/** Setting up a device takes longer, as Windows shows several steps. */
const REGISTER_MS = 5 * 60_000;

// A passkey belongs to one address. After moving the site, set these and add the devices again.
const origin = () => process.env.PASSKEY_ORIGIN || "http://localhost:3000";
const rpID = () => process.env.PASSKEY_RP_ID || new URL(origin()).hostname;

export interface Admin {
  id: string;
  loginId: string;
  name: string;
  sessionId: string;
}

/** What the admin is asked to approve. Every part must be the same when it is saved. */
export interface Approval {
  action: string;
  /** What it applies to, such as a class ID. */
  key: string;
  /** Shown to the admin. */
  title: string;
  lines: string[];
}

export function hasPasskey(userId: string): Promise<boolean> {
  return prisma.passkey.count({ where: { userId } }).then((n) => n > 0);
}

/** "₹24,000 to ₹25,000" */
export function amountChange(from: number | null, to: number | null, none = "not set"): string {
  const words = (paise: number | null) => (paise === null ? none : formatPaise(paise));
  return `${words(from)} to ${words(to)}`;
}

async function open(admin: Admin, challenge: string, subject: string, ms: number) {
  await prisma.identityCheck.deleteMany({ where: { expiresAt: { lt: new Date() } } });
  const { id } = await prisma.identityCheck.create({
    data: { sessionId: admin.sessionId, challenge, subject, expiresAt: new Date(Date.now() + ms) },
  });
  return id;
}

/** Takes a check out of the database, so nobody can answer it twice. */
async function take(admin: Admin, id: unknown) {
  if (typeof id !== "string") return null;
  const check = await prisma.identityCheck.findUnique({ where: { id } });
  if (!check || check.sessionId !== admin.sessionId) return null;
  const { count } = await prisma.identityCheck.deleteMany({ where: { id } });
  return count === 1 && check.expiresAt > new Date() ? check : null;
}

function asProof(raw: unknown): { id: unknown; response: AuthenticationResponseJSON } | null {
  const proof = raw as { id?: unknown; response?: AuthenticationResponseJSON } | null;
  return proof && typeof proof === "object" && proof.response && typeof proof.response === "object"
    ? { id: proof.id, response: proof.response }
    : null;
}

/**
 * Call with the exact change before saving it. Returns null when the admin has
 * just approved this change. Otherwise returns the reply to send: the question
 * for the device, or why the change is refused.
 */
export async function identityProblem(
  admin: Admin,
  approval: Approval,
  rawProof: unknown
): Promise<NextResponse | null> {
  const passkeys = await prisma.passkey.findMany({ where: { userId: admin.id } });
  if (passkeys.length === 0) {
    return fail("Fee amounts are locked. Set up the identity check first.", 403);
  }
  const subject = JSON.stringify(approval);

  if (rawProof === undefined || rawProof === null) {
    const options = await generateAuthenticationOptions({
      rpID: rpID(),
      userVerification: "required",
      timeout: CHECK_MS,
      allowCredentials: passkeys.map((k) => ({ id: k.id, transports: transportsOf(k) })),
    });
    const id = await open(admin, options.challenge, subject, CHECK_MS);
    return NextResponse.json(
      {
        error: "Confirm this change on your device.",
        check: { id, options, title: approval.title, lines: approval.lines },
      },
      { status: 428 }
    );
  }

  const refuse = async (reason: string, message: string) => {
    await logAudit({
      action: "IDENTITY_CHECK_FAILED",
      actorId: admin.id,
      metadata: { for: approval.action, change: approval.lines, reason },
    });
    return fail(message, 403);
  };
  const proof = asProof(rawProof);
  const check = proof && (await take(admin, proof.id));
  if (!proof || !check) {
    return refuse(
      "used, expired or unknown",
      "This identity check has expired or was already used. Press Save again."
    );
  }
  if (check.subject !== subject) {
    return refuse(
      "change is different",
      "The change is not the one you confirmed, so nothing was saved. Press Save again."
    );
  }
  const passkey = passkeys.find((k) => k.id === proof.response.id);
  if (!passkey) return refuse("unknown device", "This device is not set up for fee changes.");
  try {
    const { verified, authenticationInfo } = await verifyAuthenticationResponse({
      response: proof.response,
      expectedChallenge: check.challenge,
      expectedOrigin: origin(),
      expectedRPID: rpID(),
      requireUserVerification: true,
      credential: {
        id: passkey.id,
        publicKey: new Uint8Array(passkey.publicKey),
        counter: passkey.counter,
        transports: transportsOf(passkey),
      },
    });
    if (!verified) return refuse("not verified", "Your device could not confirm it is you.");
    await prisma.passkey.update({
      where: { id: passkey.id },
      data: { counter: authenticationInfo.newCounter, lastUsedAt: new Date() },
    });
  } catch {
    return refuse("not verified", "Your device could not confirm it is you.");
  }
  await logAudit({
    action: "IDENTITY_CHECK_PASSED",
    actorId: admin.id,
    metadata: { for: approval.action, change: approval.lines, device: passkey.name },
  });
  return null;
}

function transportsOf(k: { transports: string | null }) {
  return (k.transports?.split(",") as AuthenticatorTransport[] | undefined) ?? undefined;
}

/* Setup codes */

const CODE_LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const CODE_LENGTH = 12;
const CODE_ATTEMPTS = 5;
const CODE_MS = 10 * 60_000;

const codeHash = (code: string) =>
  crypto.createHash("sha256").update(code.toUpperCase().replace(/[^A-Z0-9]/g, "")).digest("hex");

/** Makes a new code and cancels any earlier one. Only the command line calls this. */
export async function makeSetupCode(): Promise<string> {
  const code = Array.from(
    { length: CODE_LENGTH },
    () => CODE_LETTERS[crypto.randomInt(CODE_LETTERS.length)]
  ).join("");
  await prisma.$transaction([
    prisma.passkeyCode.deleteMany(),
    prisma.passkeyCode.create({
      data: {
        codeHash: codeHash(code),
        attemptsLeft: CODE_ATTEMPTS,
        expiresAt: new Date(Date.now() + CODE_MS),
      },
    }),
  ]);
  await logAudit({ action: "PASSKEY_CODE_MADE" });
  return code.match(/.{4}/g)!.join("-");
}

/** Returns the code's ID if it is right. Each try counts, and the last one ends the code. */
async function checkCode(admin: Admin, code: string): Promise<string | null> {
  // Counting first means many tries at once cannot get past the limit.
  const { count } = await prisma.passkeyCode.updateMany({
    where: { attemptsLeft: { gt: 0 }, expiresAt: { gt: new Date() } },
    data: { attemptsLeft: { decrement: 1 } },
  });
  const saved = count === 1 ? await prisma.passkeyCode.findFirst() : null;
  if (saved && saved.codeHash === codeHash(code)) return saved.id;
  await logAudit({ action: "PASSKEY_CODE_REFUSED", actorId: admin.id });
  return null;
}

const BAD_CODE =
  "This code is wrong, used or expired. Make a new one on the computer that runs the site.";

/**
 * Allows a change to the list of devices: with a setup code, or with a device
 * that is already set up. The password alone is never enough.
 */
export async function deviceListProblem(
  admin: Admin,
  approval: Approval,
  body: Record<string, unknown>
): Promise<{ problem: NextResponse } | { problem: null; codeId: string | null }> {
  if (typeof body.code === "string") {
    const codeId = await checkCode(admin, body.code.slice(0, 40));
    return codeId ? { problem: null, codeId } : { problem: fail(BAD_CODE, 403) };
  }
  if (!(await hasPasskey(admin.id))) {
    return { problem: fail("Enter the setup code first.", 403) };
  }
  const problem = await identityProblem(admin, approval, body.proof);
  return problem ? { problem } : { problem: null, codeId: null };
}

/** Uses up a code. False if it was used or replaced in the meantime. */
export async function spendCode(id: string): Promise<boolean> {
  const { count } = await prisma.passkeyCode.deleteMany({
    where: { id, expiresAt: { gt: new Date() } },
  });
  return count === 1;
}

/* Adding a device */

export async function startRegistration(admin: Admin, codeId: string | null) {
  const existing = await prisma.passkey.findMany({ where: { userId: admin.id } });
  const options = await generateRegistrationOptions({
    rpName: SCHOOL,
    rpID: rpID(),
    userID: new TextEncoder().encode(admin.id),
    userName: admin.loginId,
    userDisplayName: admin.name,
    timeout: REGISTER_MS,
    attestationType: "none",
    excludeCredentials: existing.map((k) => ({ id: k.id, transports: transportsOf(k) })),
    authenticatorSelection: {
      authenticatorAttachment: "platform",
      residentKey: "preferred",
      userVerification: "required",
    },
  });
  const subject = JSON.stringify({ action: "register", codeId });
  return { id: await open(admin, options.challenge, subject, REGISTER_MS), options };
}

export async function finishRegistration(
  admin: Admin,
  id: unknown,
  response: RegistrationResponseJSON,
  name: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const no = (error: string) => ({ ok: false as const, error });
  const check = await take(admin, id);
  const subject = check && (JSON.parse(check.subject) as { action: string; codeId: string | null });
  if (!check || subject?.action !== "register") return no("This took too long. Please start again.");
  const unverified = "Your device could not confirm it is you. Please start again.";
  const result = await verifyRegistrationResponse({
    response,
    expectedChallenge: check.challenge,
    expectedOrigin: origin(),
    expectedRPID: rpID(),
    requireUserVerification: true,
  }).catch(() => null);
  if (!result?.verified) return no(unverified);
  if (response.authenticatorAttachment && response.authenticatorAttachment !== "platform") {
    return no("Use this computer's own face, fingerprint or PIN, not a phone or a USB key.");
  }
  if (subject.codeId && !(await spendCode(subject.codeId))) return no(BAD_CODE);

  const { credential } = result.registrationInfo;
  await prisma.passkey.create({
    data: {
      id: credential.id,
      userId: admin.id,
      name,
      publicKey: Buffer.from(credential.publicKey),
      counter: credential.counter,
      transports: credential.transports?.join(",") || null,
    },
  });
  await logAudit({
    action: "ADD_PASSKEY",
    actorId: admin.id,
    metadata: { device: name, allowedBy: subject.codeId ? "setup code" : "another device" },
  });
  return { ok: true };
}
