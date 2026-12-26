"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Eye,
  EyeOff,
  GraduationCap,
  ArrowLeft,
  ShieldCheck,
  UserCheck,
  BookOpen,
} from "lucide-react";

type PortalRole = "admin" | "teacher" | "student";

interface LoginFormProps {
  role: PortalRole;
  instituteName: string;
}

const ROLE_META: Record<
  PortalRole,
  {
    heading: string;
    idLabel: string;
    idPlaceholder: string;
    subtitle: string;
  }
> = {
  admin: {
    heading: "Admin Login",
    idLabel: "Admin ID",
    idPlaceholder: "e.g. bala@edu.ac.in",
    subtitle: "Manage teachers, students, and institute settings.",
  },
  teacher: {
    heading: "Teacher Login",
    idLabel: "Employee ID",
    idPlaceholder: "e.g. TCH-0001",
    subtitle: "Access your assigned classes, subjects, and teaching tools.",
  },
  student: {
    heading: "Student Login",
    idLabel: "Student ID",
    idPlaceholder: "e.g. BEC2601",
    subtitle: "Enter your Student ID, password, and Class / Standard.",
  },
};

export function LoginForm({ role, instituteName }: LoginFormProps) {
  const router = useRouter();
  const [loginId, setLoginId] = useState("");
  const [password, setPassword] = useState("");
  const [standard, setStandard] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const meta = ROLE_META[role];

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          loginId: loginId.trim(),
          password,
          role,
          ...(role === "student" ? { standard: Number(standard) } : {}),
        }),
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
    <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 px-4 py-10">
      <div className="w-full max-w-md">
        {/* Institute Logo & Name */}
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-600 text-white shadow-sm">
            <GraduationCap className="h-7 w-7" />
          </div>
          <h1 className="mt-3 text-xl font-bold text-slate-900">
            {instituteName}
          </h1>
          <p className="text-xs text-slate-500">Role-Based Portal Access</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          {/* Role Switcher Tabs */}
          <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-slate-100 p-1 mb-6">
            <Link
              href="/login/admin"
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
                role === "admin"
                  ? "bg-white text-indigo-700 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              Admin
            </Link>
            <Link
              href="/login/teacher"
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
                role === "teacher"
                  ? "bg-white text-indigo-700 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <UserCheck className="h-3.5 w-3.5" />
              Teacher
            </Link>
            <Link
              href="/login/student"
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
                role === "student"
                  ? "bg-white text-indigo-700 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" />
              Student
            </Link>
          </div>

          <h2 className="text-2xl font-bold text-slate-900">{meta.heading}</h2>
          <p className="mt-1 text-sm text-slate-500">{meta.subtitle}</p>

          {error && (
            <div
              role="alert"
              className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="loginId"
                className="block text-sm font-medium text-slate-700"
              >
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
                placeholder={meta.idPlaceholder}
                className="mt-1.5 block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            {role === "student" && (
              <div>
                <label
                  htmlFor="standard"
                  className="block text-sm font-medium text-slate-700"
                >
                  Class / Standard
                </label>
                <select
                  id="standard"
                  name="standard"
                  required
                  value={standard}
                  onChange={(e) => setStandard(e.target.value)}
                  className="mt-1.5 block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                >
                  <option value="">Select your class / standard</option>
                  {Array.from({ length: 12 }, (_, i) => i + 1).map((lvl) => (
                    <option key={lvl} value={lvl}>
                      Class {lvl} ({lvl}th Standard)
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label
                htmlFor="password"
                className="block text-sm font-medium text-slate-700"
              >
                Password
              </label>
              <div className="relative mt-1.5">
                <input
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute inset-y-0 right-0 flex items-center pr-3 text-slate-400 hover:text-slate-600"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-60 transition"
            >
              {loading ? "Signing In..." : "Sign In"}
            </button>
          </form>

          <div className="mt-5 flex flex-col gap-3 border-t border-slate-100 pt-4 text-center">
            <p className="text-xs text-slate-500">
              Forgot password? Contact the Admin.
            </p>
            <Link
              href="/"
              className="inline-flex items-center justify-center gap-1.5 text-sm font-medium text-slate-600 hover:text-indigo-600 transition"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to Home
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
