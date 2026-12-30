"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import { LogoutButton } from "./LogoutButton";
import { SchoolMark } from "./site/SchoolMark";

export interface NavItem {
  label: string;
  href: string;
  /** Other addresses that belong to this menu item. */
  also?: string[];
}

interface PortalShellProps {
  userName: string;
  /** "Admin", "Teacher" or "Student". */
  roleLabel: string;
  /** Shown under the name, such as "Class 8, Section A". */
  detail: string;
  navItems: NavItem[];
  children: React.ReactNode;
}

/** The frame around every signed-in page: school header, menu and content. */
export function PortalShell({ userName, roleLabel, detail, navItems, children }: PortalShellProps) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  // The page where a form was filled in and not sent yet.
  const edited = useRef<string | null>(null);

  function refresh() {
    // Reloading would end a running test.
    if (document.querySelector("[data-running-test]")) return;
    if (edited.current === pathname) {
      // The browser asks before the words typed in the form are lost.
      window.addEventListener("beforeunload", (e) => e.preventDefault(), { once: true });
    }
    window.location.reload();
  }

  const isCurrent = (item: NavItem) =>
    pathname === item.href ||
    (item.href.split("/").length > 2 && pathname.startsWith(`${item.href}/`)) ||
    (item.also ?? []).some((start) => pathname.startsWith(start));

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      <header className="on-navy sticky top-0 z-30 border-b-2 border-gold-500 bg-navy-800 text-white print:hidden">
        <div className="flex items-center justify-between gap-4 px-4 py-2.5 sm:px-6">
          <button
            type="button"
            onClick={refresh}
            aria-label="Bala Edu Center, refresh this page"
            title="Refresh this page"
            className="text-left"
          >
            <SchoolMark
              name="Bala Edu Center"
              shortName="BEC"
              note={`${roleLabel} Portal`}
              onNavy
            />
          </button>
          <div className="flex items-center gap-4">
            <div className="hidden text-right leading-tight sm:block">
              <div className="text-sm font-semibold">{userName}</div>
              <div className="text-xs text-navy-200">{detail}</div>
            </div>
            <LogoutButton className="inline-flex shrink-0 items-center gap-1.5 rounded-control border border-navy-400 px-3 py-1.5 text-sm font-semibold text-white hover:bg-navy-700" />
          </div>
        </div>
      </header>

      <div className="flex flex-1 flex-col lg:flex-row">
        <nav
          aria-label="Main menu"
          className="shrink-0 border-b border-slate-300 bg-white lg:w-60 lg:border-b-0 lg:border-r print:hidden"
        >
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
            className="flex w-full items-center gap-2 px-4 py-2.5 text-sm font-semibold text-navy-800 sm:px-6 lg:hidden"
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            Menu
            <span className="ml-auto text-xs font-normal text-slate-600 sm:hidden">
              {userName}, {detail}
            </span>
          </button>
          <ul className={`${open ? "block" : "hidden"} pb-2 lg:sticky lg:top-20 lg:block lg:py-4`}>
            {navItems.map((item) => {
              const current = isCurrent(item);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={() => setOpen(false)}
                    aria-current={current ? "page" : undefined}
                    className={`block border-l-4 px-5 py-2.5 text-sm ${
                      current
                        ? "border-gold-500 bg-navy-50 font-semibold text-navy-800"
                        : "border-transparent text-slate-700 hover:bg-slate-50 hover:text-navy-800"
                    }`}
                  >
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <main
          onInput={(e) => {
            if ((e.target as HTMLElement).closest("form")) edited.current = pathname;
          }}
          onSubmit={() => {
            edited.current = null;
          }}
          className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8 print:p-0"
        >
          <div className="mx-auto max-w-6xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
