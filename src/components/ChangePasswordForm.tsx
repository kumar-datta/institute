"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormError } from "./ui/Modal";
import { PasswordInput, ShowPassword } from "./ui/PasswordInput";
import { panelClass, primaryButton } from "./ui/styles";

interface ChangePasswordFormProps {
  mustChangePassword: boolean;
  dashboardPath: string;
  userName: string;
  loginId: string;
}

export function ChangePasswordForm({
  mustChangePassword,
  dashboardPath,
  userName,
  loginId,
}: ChangePasswordFormProps) {
  const router = useRouter();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (newPassword.length < 8) {
      setError("New password must be at least 8 characters long.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("New password and confirmation do not match.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword: mustChangePassword ? undefined : currentPassword,
          newPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to update password.");
        return;
      }

      router.push(data.redirectTo || dashboardPath);
      router.refresh();
    } catch {
      setError("Unable to reach the server. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className={`${panelClass} p-6 sm:p-8`}>
      <h1 className="text-2xl font-semibold text-navy-800">
        {mustChangePassword ? "Set Your New Password" : "Change Password"}
      </h1>
      <p className="mt-1 text-sm text-slate-600">
        {userName} ({loginId})
      </p>

      {mustChangePassword && (
        <p className="mt-4 rounded-control border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          For your security, replace your temporary password before you go on.
        </p>
      )}

      <form onSubmit={handleSubmit} className="mt-5 space-y-4">
        <FormError message={error} />
        {!mustChangePassword && (
          <PasswordInput
            id="current-password"
            label="Current password"
            autoComplete="current-password"
            value={currentPassword}
            onChange={setCurrentPassword}
            shown={showPasswords}
          />
        )}
        <PasswordInput
          id="new-password"
          label="New password (at least 8 characters)"
          autoComplete="new-password"
          minLength={8}
          value={newPassword}
          onChange={setNewPassword}
          shown={showPasswords}
        />
        <PasswordInput
          id="confirm-password"
          label="New password again"
          autoComplete="new-password"
          minLength={8}
          value={confirmPassword}
          onChange={setConfirmPassword}
          shown={showPasswords}
        />
        <ShowPassword shown={showPasswords} onChange={setShowPasswords} />
        <button type="submit" disabled={loading} className={`${primaryButton} w-full py-2.5`}>
          {loading ? "Saving..." : "Save new password"}
        </button>
      </form>

      {!mustChangePassword && (
        <p className="mt-5 border-t border-slate-200 pt-4 text-sm">
          <Link href={dashboardPath} className="font-semibold text-navy-600 hover:underline">
            Back to my pages
          </Link>
        </p>
      )}
    </div>
  );
}
