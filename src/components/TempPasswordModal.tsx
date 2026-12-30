"use client";

import { useState } from "react";
import { Check, Copy, Download, Printer, X, KeyRound } from "lucide-react";

interface TempPasswordModalProps {
  title: string;
  name: string;
  loginId: string;
  tempPassword: string;
  onClose: () => void;
}

export function TempPasswordModal({
  title,
  name,
  loginId,
  tempPassword,
  onClose,
}: TempPasswordModalProps) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    const text = `Name: ${name}\nLogin ID: ${loginId}\nTemporary Password: ${tempPassword}`;
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  function handleDownload() {
    const content = [
      "Bala Edu Center — Portal Credentials",
      "==========================================",
      `Name: ${name}`,
      `Login ID: ${loginId}`,
      `Temporary Password: ${tempPassword}`,
      "",
      "Note: You will be required to set a new password on your first login.",
    ].join("\n");

    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${loginId}-credentials.txt`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handlePrint() {
    const win = window.open("", "_blank", "width=480,height=420");
    if (!win) return;
    win.document.write(`
      <html>
        <head><title>Credentials - ${loginId}</title></head>
        <body style="font-family: sans-serif; padding: 24px;">
          <h2>Bala Edu Center — Portal Credentials</h2>
          <p><strong>Name:</strong> ${name}</p>
          <p><strong>Login ID:</strong> ${loginId}</p>
          <p><strong>Temporary Password:</strong> <code>${tempPassword}</code></p>
          <p style="margin-top: 16px; color: #555; font-size: 13px;">
            You will be required to set a new password on first login.
          </p>
        </body>
      </html>
    `);
    win.document.close();
    win.print();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/50 p-4">
      <div className="w-full max-w-md rounded-panel border border-slate-300 bg-white p-6 shadow-lg">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-control bg-amber-100 text-amber-700">
              <KeyRound className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-900">{title}</h3>
              <p className="text-xs text-slate-600">
                Shown once only. Save or share securely.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-control p-1 text-slate-600 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-5 space-y-3 rounded-control border border-slate-300 bg-slate-50 p-4 text-sm">
          <div>
            <span className="text-xs font-medium text-slate-600">Name</span>
            <div className="font-semibold text-slate-900">{name}</div>
          </div>
          <div>
            <span className="text-xs font-medium text-slate-600">
              Login ID
            </span>
            <div className="font-mono font-bold text-navy-700">{loginId}</div>
          </div>
          <div>
            <span className="text-xs font-medium text-slate-600">
              Temporary Password
            </span>
            <div className="mt-0.5 font-mono text-base font-bold text-slate-900 select-all">
              {tempPassword}
            </div>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center justify-center gap-1.5 rounded-control border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600" />
                Copied
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Copy
              </>
            )}
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center justify-center gap-1.5 rounded-control border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Printer className="h-3.5 w-3.5" />
            Print
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center justify-center gap-1.5 rounded-control border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            Download
          </button>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-4 w-full rounded-control bg-navy-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-navy-700"
        >
          Done
        </button>
      </div>
    </div>
  );
}
