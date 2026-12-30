"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { startRegistration } from "@simplewebauthn/browser";
import { useIdentityCheck } from "./IdentityCheck";
import { FormError, requestJson } from "./ui/Modal";
import { inputClass, labelClass, panelClass, primaryButton, secondaryButton } from "./ui/styles";

type Options = Parameters<typeof startRegistration>[0]["optionsJSON"];

export function PasskeysClient({
  devices,
}: {
  devices: { id: string; name: string; addedAt: string; lastUsedAt: string | null }[];
}) {
  const router = useRouter();
  const { send, dialog } = useIdentityCheck();
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const isFirst = devices.length === 0;
  // Without a code, an existing device is asked to allow the change.
  const permission = () => (code.trim() ? { code } : {});

  function finish(problem: unknown, success: string) {
    setBusy(false);
    if (problem) return setError(String(problem));
    setCode("");
    setName("");
    setDone(success);
    router.refresh();
  }

  function begin() {
    setBusy(true);
    setError(null);
    setDone(null);
  }

  async function add(e: React.FormEvent) {
    e.preventDefault();
    begin();
    const start = await send("/api/admin/passkeys/start", "POST", permission());
    if (!start.ok) return finish(start.data.error, "");
    let response;
    try {
      response = await startRegistration({ optionsJSON: start.data.options as Options });
    } catch (err) {
      return finish(
        err instanceof Error && err.name === "InvalidStateError"
          ? "This device is already set up."
          : "The device was not set up. Windows Hello was cancelled or is not available here.",
        ""
      );
    }
    const saved = await requestJson("/api/admin/passkeys", "POST", {
      id: start.data.id,
      response,
      name,
    });
    finish(saved.ok ? null : saved.data.error, "This device can now approve fee changes.");
  }

  async function remove(id: string) {
    begin();
    const result = await send(
      `/api/admin/passkeys/${encodeURIComponent(id)}`,
      "DELETE",
      permission()
    );
    finish(result.ok ? null : result.data.error, "The device was removed.");
  }

  return (
    <div className="space-y-6">
      {dialog}
      <FormError message={error} />
      {done && (
        <p
          role="status"
          className="rounded-control border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          {done}
        </p>
      )}

      {!isFirst && (
        <section className={`${panelClass} p-6`}>
          <h2 className="text-lg font-semibold text-navy-800">Devices that can approve</h2>
          <ul className="mt-3 divide-y divide-slate-200 text-sm">
            {devices.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <div className="font-semibold text-slate-900">{d.name}</div>
                  <div className="text-xs text-slate-600">
                    Added {d.addedAt}. {d.lastUsedAt ? `Last used ${d.lastUsedAt}.` : "Not used yet."}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => remove(d.id)}
                  aria-label={`Remove ${d.name}`}
                  className={secondaryButton}
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className={`${panelClass} p-6`}>
        <h2 className="text-lg font-semibold text-navy-800">
          {isFirst ? "Set up this computer" : "Add another device"}
        </h2>
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-slate-700">
          <li>
            On the computer that runs the site, open PowerShell in the project folder and run{" "}
            <code className="rounded-control bg-slate-100 px-1.5 py-0.5 text-slate-900">
              npm run admin:passkey-code
            </code>
            . It shows a code that works once, for 10 minutes.
          </li>
          <li>Enter the code below, give this device a name, and press the button.</li>
          <li>Windows then asks for your face, fingerprint or PIN.</li>
        </ol>
        {!isFirst && (
          <p className="mt-3 text-sm text-slate-700">
            Leave the code empty to allow the change with a device that is already set up. If that
            device is lost, use a new code to remove it and add another.
          </p>
        )}
        <form onSubmit={add} className="mt-4 grid max-w-xl gap-4 sm:grid-cols-2">
          <label className={labelClass}>
            Setup code{isFirst ? "" : " (optional)"}
            <input
              value={code}
              onChange={(e) => setCode(e.target.value)}
              required={isFirst}
              autoComplete="off"
              spellCheck={false}
              maxLength={20}
              className={`${inputClass} uppercase`}
            />
          </label>
          <label className={labelClass}>
            Name of this device
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              maxLength={60}
              placeholder="Such as Office computer"
              className={inputClass}
            />
          </label>
          <button type="submit" disabled={busy} className={`${primaryButton} w-fit`}>
            {busy ? "Please wait..." : "Set up this device"}
          </button>
        </form>
      </section>
    </div>
  );
}
