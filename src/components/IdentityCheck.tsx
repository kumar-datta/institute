"use client";

import { useState } from "react";
import Link from "next/link";
import { startAuthentication } from "@simplewebauthn/browser";
import { FormError, Modal, Reply, requestJson } from "./ui/Modal";
import { primaryButton, secondaryButton } from "./ui/styles";

type Options = Parameters<typeof startAuthentication>[0]["optionsJSON"];
interface Check {
  id: string;
  options: Options;
  title: string;
  lines: string[];
}
type Proof = { id: string; response: Awaited<ReturnType<typeof startAuthentication>> };

/**
 * Sends a change that needs the admin's face, fingerprint or PIN. When the
 * server asks for the check, the dialog shows the exact change, and the same
 * request is sent again with the device's answer. Render the dialog somewhere
 * outside any form.
 */
export function useIdentityCheck() {
  const [asking, setAsking] = useState<{ check: Check; done: (p: Proof | null) => void } | null>(
    null
  );

  async function send(
    url: string,
    method: "POST" | "PATCH" | "PUT" | "DELETE",
    body: Record<string, unknown>
  ): Promise<Reply> {
    const first = await requestJson(url, method, body);
    if (first.status !== 428) return first;
    const proof = await new Promise<Proof | null>((done) =>
      setAsking({ check: first.data.check as Check, done })
    );
    setAsking(null);
    return proof
      ? requestJson(url, method, { ...body, proof })
      : { ok: false, status: 0, data: { error: "Not confirmed, so nothing was saved." } };
  }

  const dialog = asking && (
    <ConfirmDialog key={asking.check.id} check={asking.check} onDone={asking.done} />
  );
  return { send, dialog };
}

function ConfirmDialog({ check, onDone }: { check: Check; onDone: (p: Proof | null) => void }) {
  const [waiting, setWaiting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirm() {
    setWaiting(true);
    setError(null);
    try {
      onDone({
        id: check.id,
        response: await startAuthentication({ optionsJSON: check.options }),
      });
    } catch {
      setError("Your device did not confirm it is you. Try again, or press Cancel.");
      setWaiting(false);
    }
  }

  return (
    <Modal title="Confirm it is you" onClose={() => onDone(null)}>
      <div className="mt-4 space-y-4 text-sm text-slate-700">
        <FormError message={error} />
        <div className="rounded-control border border-slate-300 bg-slate-50 p-4">
          <p className="font-semibold text-slate-900">{check.title}</p>
          {check.lines.map((line) => (
            <p key={line} className="mt-1 text-base text-slate-900">
              {line}
            </p>
          ))}
        </div>
        <p>
          Check the change, then confirm with this device&apos;s face, fingerprint or PIN within 2
          minutes. It is saved only after that.
        </p>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={() => onDone(null)} className={secondaryButton}>
            Cancel
          </button>
          <button type="button" onClick={confirm} disabled={waiting} className={primaryButton}>
            {waiting ? "Waiting for your device..." : "Confirm"}
          </button>
        </div>
      </div>
    </Modal>
  );
}

/** Shown wherever fee amounts are read-only because no device is set up. */
export function FeesLocked() {
  return (
    <p className="rounded-control border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
      Fee amounts are locked until you set up the identity check.{" "}
      <Link href="/admin/security" className="font-semibold underline">
        Set it up
      </Link>
    </p>
  );
}
