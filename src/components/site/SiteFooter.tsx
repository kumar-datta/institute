import Link from "next/link";
import type { Contact, School } from "@/lib/site";

export function SiteFooter({
  school,
  contact,
  logins = true,
}: {
  school: School;
  contact: Contact;
  /** False leaves out the sign-in links, as on the sign-in pages. */
  logins?: boolean;
}) {
  const details = [
    ["Address", contact.address],
    ["Phone", contact.phone],
    ["Email", contact.email],
    ["Office hours", contact.hours],
  ].filter(([, value]) => value);
  return (
    <footer className="on-navy mt-auto border-t-2 border-gold-500 bg-navy-900 text-sm text-navy-100">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:px-6 md:grid-cols-3">
        <div>
          <p className="font-serif text-lg font-semibold text-white">{school.instituteName}</p>
          {school.tagline && <p className="mt-2">{school.tagline}</p>}
        </div>
        <dl className="space-y-1.5">
          {details.map(([label, value]) => (
            <div key={label}>
              <dt className="inline font-semibold text-white">{label}: </dt>
              <dd className="inline">{value}</dd>
            </div>
          ))}
        </dl>
        <nav aria-label="Footer" className="grid content-start gap-1.5">
          <Link href="/#notices" className="hover:underline">Notices</Link>
          <Link href="/#classes" className="hover:underline">Classes and boards</Link>
          <Link href="/#contact" className="hover:underline">Admissions and contact</Link>
          {logins && (
            <>
              <Link href="/login/student" className="hover:underline">Student login</Link>
              <Link href="/login/teacher" className="hover:underline">Teacher login</Link>
              <Link href="/login/admin" className="hover:underline">Admin login</Link>
            </>
          )}
        </nav>
      </div>
      <p className="border-t border-navy-700 px-4 py-4 text-center text-xs">
        © {new Date().getFullYear()} {school.instituteName}
      </p>
    </footer>
  );
}
