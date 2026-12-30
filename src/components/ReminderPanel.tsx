"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { formatPaise } from "@/lib/money";
import { secondaryButton, sendJson } from "./ui/Modal";

export interface ReminderRow {
  id: string;
  studentId: string;
  studentName: string;
  loginId: string;
  amountPaise: number;
  details: string;
  sentAt: string;
  read: boolean;
  nowDuePaise: number;
  /** The exact words of the reminder, with today's balance. */
  text: string;
  email: { status: string; waiting: boolean; note: string | null };
  whatsApp: { url: string | null; problem: string | null; openedAt: string | null };
}

export interface EmailInfo {
  mode: "test" | "live";
  testTo: string | null;
  problem: string | null;
}

const REFRESH_MS = 4000;
const th = "px-4 py-3 font-semibold";
const td = "px-4 py-3 align-top";

export function ReminderPanel({
  month,
  reminders,
  notReminded,
  email,
}: {
  month: string;
  reminders: ReminderRow[];
  notReminded: number;
  email: EmailInfo;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // Emails go out slowly after the button is pressed, so keep the list fresh.
  const sending = reminders.some((r) => r.email.waiting);
  useEffect(() => {
    if (!sending) return;
    const timer = window.setInterval(() => router.refresh(), REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [sending, router]);

  async function run<T>(url: string, done: (data: T) => string) {
    setBusy(true);
    setNotice(null);
    const result = await sendJson<T>(`/api/admin/fees/reminders${url}`, "POST");
    setBusy(false);
    setNotice(result.error ?? done(result.data as T));
    router.refresh();
  }

  return (
    <div className="space-y-4">
      <section className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 text-sm sm:grid-cols-2 lg:grid-cols-4">
        <Channel name="In the app" status="On" on>
          Shown on the student&apos;s home page until it is paid.
        </Channel>
        <Channel
          name="Email"
          status={email.problem ? "Not set up" : email.mode === "test" ? "Test mode" : "Live"}
          on={!email.problem}
        >
          {email.problem ??
            (email.mode === "test"
              ? `Every email goes only to ${email.testTo}.`
              : "Goes to the address saved for each student, once a month.")}
        </Channel>
        <Channel name="WhatsApp" status="By hand" on>
          Opens WhatsApp with the message typed in. You press Send there.
        </Channel>
        <Channel name="SMS" status="Not connected" on={false}>
          Needs a paid service. You can see each message under Text.
        </Channel>
      </section>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 p-4 text-sm">
          <p className="mr-auto text-slate-600">
            <strong className="text-slate-900">{month}:</strong> {reminders.length} reminded in the
            app, {notReminded} still to remind.
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              run<{ sent: number }>("", ({ sent }) =>
                sent === 0
                  ? "Every student with a balance already has this month's reminder."
                  : `Reminders shown in the app: ${sent}.`
              )
            }
            className={secondaryButton}
          >
            Send this month&apos;s reminders now
          </button>
          <button
            type="button"
            disabled={busy || sending || email.problem !== null}
            onClick={() =>
              run<{ queued: number }>("/email", ({ queued }) =>
                queued === 0 ? "No emails are left to send." : `Sending ${queued} emails, one by one.`
              )
            }
            className={secondaryButton}
          >
            {sending ? "Sending emails..." : "Email reminders"}
          </button>
          <button
            type="button"
            disabled={busy || email.problem !== null}
            onClick={() => run("/test-email", () => `Test email sent to ${email.testTo}.`)}
            className={secondaryButton}
          >
            Send test email
          </button>
        </div>
        {notice && (
          <p
            role="status"
            className="border-b border-slate-200 bg-indigo-50 px-4 py-3 text-sm text-indigo-900"
          >
            {notice}
          </p>
        )}
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500">
              <tr>
                <th className={th}>Student</th>
                <th className={`${th} text-right`}>Due now</th>
                <th className={th}>In the app</th>
                <th className={th}>Email</th>
                <th className={th}>WhatsApp</th>
                <th className={th}>Text</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {reminders.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                    No reminders this month yet.
                  </td>
                </tr>
              )}
              {reminders.map((r) => (
                <tr key={r.id}>
                  <td className={td}>
                    <div className="font-semibold text-slate-900">{r.studentName}</div>
                    <div className="font-mono text-xs text-slate-500">{r.loginId}</div>
                    <div className="text-xs text-slate-500">
                      Reminded of {formatPaise(r.amountPaise)}: {r.details}
                    </div>
                  </td>
                  <td className={`${td} text-right font-semibold`}>
                    {r.nowDuePaise === 0 ? "Paid" : formatPaise(r.nowDuePaise)}
                  </td>
                  <td className={td}>
                    {r.sentAt}
                    <div className="text-xs text-slate-500">{r.read ? "Seen" : "Not seen yet"}</div>
                  </td>
                  <td className={td}>
                    {r.email.status}
                    {r.email.note && <div className="text-xs text-slate-500">{r.email.note}</div>}
                  </td>
                  <td className={td}>
                    {r.whatsApp.url ? (
                      <a
                        href={r.whatsApp.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={async () => {
                          await sendJson(`/api/admin/fees/reminders/${r.id}/whatsapp`, "POST");
                          router.refresh();
                        }}
                        className="whitespace-nowrap text-xs font-semibold text-indigo-600 hover:text-indigo-700"
                      >
                        Send on WhatsApp
                      </a>
                    ) : (
                      <>
                        <button
                          type="button"
                          disabled
                          className="whitespace-nowrap text-xs font-semibold text-slate-500"
                        >
                          Send on WhatsApp
                        </button>
                        <div className="text-xs text-slate-500">{r.whatsApp.problem}</div>
                      </>
                    )}
                    {r.whatsApp.openedAt && (
                      <div className="text-xs text-slate-500">Opened {r.whatsApp.openedAt}</div>
                    )}
                  </td>
                  <td className={td}>
                    {r.nowDuePaise > 0 && (
                      <details className="max-w-64 text-xs">
                        <summary className="cursor-pointer font-semibold text-indigo-600">
                          SMS preview, not sent
                        </summary>
                        <p className="mt-1 text-slate-700">{r.text}</p>
                      </details>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function Channel({
  name,
  status,
  on,
  children,
}: {
  name: string;
  status: string;
  on: boolean;
  children: React.ReactNode;
}) {
  return (
    <div>
      <h3 className="font-semibold text-slate-900">
        {name}
        <span
          className={`ml-2 whitespace-nowrap rounded-full px-2 py-0.5 text-xs ${
            on ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"
          }`}
        >
          {status}
        </span>
      </h3>
      <p className="mt-1 break-words text-xs text-slate-500">{children}</p>
    </div>
  );
}
