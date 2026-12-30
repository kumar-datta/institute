import Link from "next/link";
import type { Contact, School } from "@/lib/site";
import { LogoutButton } from "@/components/LogoutButton";
import { SchoolMark } from "./SchoolMark";
import { SiteMenu } from "./SiteMenu";

const LOGINS = [
  { label: "Student Login", href: "/login/student" },
  { label: "Teacher Login", href: "/login/teacher" },
  { label: "Admin Login", href: "/login/admin" },
];

/** The header of the public pages: contact and sign-in links, the school's name, and the menu. */
export function SiteHeader({
  school,
  contact,
  signedIn,
  logins = true,
}: {
  school: School;
  contact: Contact;
  /** The signed-in person's name and their own first page. */
  signedIn?: { name: string; href: string } | null;
  /** False leaves out the sign-in links, as on the sign-in pages. */
  logins?: boolean;
}) {
  return (
    <header>
      <div className="on-navy bg-navy-900 text-xs text-navy-100">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-1 px-4 py-2 sm:px-6">
          <div className="flex flex-wrap gap-x-5 gap-y-1">
            {contact.phone && <span>Phone: {contact.phone}</span>}
            {contact.email && (
              <a href={`mailto:${contact.email}`} className="hover:underline">
                Email: {contact.email}
              </a>
            )}
          </div>
          {signedIn ? (
            <div className="flex items-center gap-4">
              <Link href={signedIn.href} className="font-semibold text-white hover:underline">
                {signedIn.name}: open my pages
              </Link>
              <LogoutButton className="inline-flex items-center gap-1.5 font-semibold text-white hover:underline" />
            </div>
          ) : logins && (
            <nav aria-label="Sign in" className="flex flex-wrap gap-x-4 gap-y-1">
              {LOGINS.map((l) => (
                <Link key={l.href} href={l.href} className="font-semibold text-white hover:underline">
                  {l.label}
                </Link>
              ))}
            </nav>
          )}
        </div>
      </div>
      <div className="border-b border-slate-300 bg-white">
        <div className="mx-auto max-w-6xl px-4 py-4 sm:px-6">
          <Link href="/" className="inline-block">
            <SchoolMark name={school.instituteName} shortName={school.shortName} note="Classes 1 to 10" />
          </Link>
        </div>
      </div>
      <SiteMenu />
    </header>
  );
}
