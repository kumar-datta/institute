"use client";

import { useState } from "react";
import Link from "next/link";
import { GraduationCap, Menu, X, LayoutDashboard } from "lucide-react";
import { LogoutButton } from "./LogoutButton";

interface LandingNavbarProps {
  instituteName: string;
  shortName: string;
  loggedInDashboardPath: string | null;
  loggedInName: string | null;
}

const navLinks = [
  { label: "Home", href: "#home" },
  { label: "About", href: "#about" },
  { label: "Courses", href: "#courses" },
  { label: "Achievements", href: "#achievements" },
];

export function LandingNavbar({
  instituteName,
  shortName,
  loggedInDashboardPath,
  loggedInName,
}: LandingNavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
        {/* Left: Logo + Institute Name */}
        <Link href="#home" className="flex items-center gap-2.5 shrink-0">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
            <GraduationCap className="h-6 w-6" />
          </div>
          <div className="leading-tight">
            <span className="block text-sm font-bold text-slate-900 lg:text-lg">
              {instituteName}
            </span>
            <span className="hidden text-xs font-medium text-indigo-600 lg:block">
              {shortName} Learning Portal
            </span>
          </div>
        </Link>

        {/* Center: Section Navigation (Desktop) */}
        <nav className="hidden items-center gap-4 lg:gap-6 md:flex">
          {navLinks.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="text-sm font-medium text-slate-600 hover:text-indigo-600 transition"
            >
              {link.label}
            </a>
          ))}
        </nav>

        {/* Right: Role Login Buttons OR Dashboard + Logout (Desktop) */}
        <div className="hidden items-center gap-2 md:flex">
          {loggedInDashboardPath ? (
            <>
              <span className="mr-1 text-xs font-medium text-slate-500">
                {loggedInName}
              </span>
              <Link
                href={loggedInDashboardPath}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 transition"
              >
                <LayoutDashboard className="h-4 w-4" />
                Go to Dashboard
              </Link>
              <LogoutButton />
            </>
          ) : (
            <>
              <Link
                href="/login/admin"
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:border-indigo-300 hover:text-indigo-700 transition"
              >
                Admin
              </Link>
              <Link
                href="/login/teacher"
                className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-sm font-medium text-indigo-700 hover:bg-indigo-100 transition"
              >
                Teacher
              </Link>
              <Link
                href="/login/student"
                className="rounded-lg bg-indigo-600 px-3.5 py-1.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 transition"
              >
                Student
              </Link>
            </>
          )}
        </div>

        {/* Mobile Menu Button */}
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-label="Toggle navigation menu"
          className="inline-flex items-center justify-center rounded-lg border border-slate-200 p-2 text-slate-700 hover:bg-slate-50 md:hidden"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Mobile Dropdown */}
      {mobileOpen && (
        <div className="border-t border-slate-200 bg-white px-4 py-4 md:hidden">
          <nav className="flex flex-col gap-2 pb-4 border-b border-slate-100">
            {navLinks.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={() => setMobileOpen(false)}
                className="rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                {link.label}
              </a>
            ))}
          </nav>

          <div className="pt-4">
            {loggedInDashboardPath ? (
              <div className="flex flex-col gap-2">
                <Link
                  href={loggedInDashboardPath}
                  onClick={() => setMobileOpen(false)}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white"
                >
                  <LayoutDashboard className="h-4 w-4" />
                  Go to Dashboard
                </Link>
                <LogoutButton className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700" />
              </div>
            ) : (
              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Portal Login
                </p>
                <div className="grid grid-cols-3 gap-2">
                  <Link
                    href="/login/admin"
                    onClick={() => setMobileOpen(false)}
                    className="rounded-lg border border-slate-200 px-3 py-2 text-center text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Admin
                  </Link>
                  <Link
                    href="/login/teacher"
                    onClick={() => setMobileOpen(false)}
                    className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-center text-sm font-medium text-indigo-700"
                  >
                    Teacher
                  </Link>
                  <Link
                    href="/login/student"
                    onClick={() => setMobileOpen(false)}
                    className="rounded-lg bg-indigo-600 px-3 py-2 text-center text-sm font-semibold text-white"
                  >
                    Student
                  </Link>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
