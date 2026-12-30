"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormError } from "./ui/Modal";
import { PasswordInput, ShowPassword } from "./ui/PasswordInput";
import { inputClass, labelClass, panelClass, primaryButton } from "./ui/styles";

type PortalRole = "admin" | "teacher" | "student";

const ROLES: Record<PortalRole, { heading: string; idLabel: string; example: string }> = {
  student: {
    heading: "Student Login",
    idLabel: "Student ID",
    example: "The ID the school gave you",
  },
  teacher: { heading: "Teacher Login", idLabel: "Employee ID", example: "Such as TCH-0001" },
  admin: { heading: "Admin Login", idLabel: "Admin ID", example: "Your admin ID" },
};

export function LoginForm({ role }: { role: PortalRole }) {
  const router = useRouter();
  const [loginId, setLoginId] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const meta = ROLES[role];

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ loginId: loginId.trim(), password, role }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Invalid login details for this portal.");
        return;
      }

      router.push(data.redirectTo);
      router.refresh();
    } catch {
      setError("Unable to reach the server. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className={panelClass}>
      <nav aria-label="Choose who is signing in" className="grid grid-cols-3 border-b border-slate-300">
        {(Object.keys(ROLES) as PortalRole[]).map((r) => (
          <Link
            key={r}
            href={`/login/${r}`}
            aria-current={r === role ? "page" : undefined}
            className={`border-b-2 py-3 text-center text-sm font-semibold capitalize ${
              r === role
                ? "border-gold-500 bg-white text-navy-800"
                : "border-transparent bg-slate-50 text-slate-700 hover:text-navy-700"
            }`}
          >
            {r}
          </Link>
        ))}
      </nav>
      <div className="p-6 sm:p-8">
        <h1 className="text-2xl font-semibold text-navy-800">{meta.heading}</h1>
        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <FormError message={error} />
          <div>
            <label htmlFor="loginId" className={labelClass}>
              {meta.idLabel}
            </label>
            <input
              id="loginId"
              name="loginId"
              type="text"
              autoComplete="username"
              required
              value={loginId}
              onChange={(e) => setLoginId(e.target.value)}
              placeholder={meta.example}
              className={`${inputClass} py-2.5 text-base`}
            />
          </div>
          <PasswordInput
            id="password"
            label="Password"
            autoComplete="current-password"
            value={password}
            onChange={setPassword}
            shown={showPassword}
          />
          <ShowPassword shown={showPassword} onChange={setShowPassword} />
          <button type="submit" disabled={loading} className={`${primaryButton} w-full py-2.5`}>
            {loading ? "Signing in..." : "Sign in"}
          </button>
        </form>
        <p className="mt-5 border-t border-slate-200 pt-4 text-sm text-slate-600">
          Forgot your password? Please ask the school office for a new one.
        </p>
      </div>
    </div>
  );
}
