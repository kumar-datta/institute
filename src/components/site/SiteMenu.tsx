"use client";

import { useState } from "react";
import Link from "next/link";
import { Menu, X } from "lucide-react";

const LINKS = [
  { label: "Home", href: "/#home" },
  { label: "Notices", href: "/#notices" },
  { label: "About", href: "/#about" },
  { label: "Classes and Boards", href: "/#classes" },
  { label: "Achievements", href: "/#achievements" },
  { label: "Activities", href: "/#activities" },
  { label: "Admissions and Contact", href: "/#contact" },
];

export function SiteMenu() {
  const [open, setOpen] = useState(false);
  return (
    <nav
      aria-label="Main menu"
      className="on-navy border-b-2 border-gold-500 bg-navy-700 text-white"
    >
      <div className="mx-auto max-w-6xl sm:px-4">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="flex w-full items-center gap-2 px-4 py-2.5 text-sm font-semibold md:hidden"
        >
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          Menu
        </button>
        <ul className={`${open ? "block" : "hidden"} pb-2 md:flex md:flex-wrap md:pb-0`}>
          {LINKS.map((l) => (
            <li key={l.href}>
              <Link
                href={l.href}
                onClick={() => setOpen(false)}
                className="block px-4 py-2.5 text-sm font-semibold hover:bg-navy-800 md:px-3 lg:px-4"
              >
                {l.label}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </nav>
  );
}
