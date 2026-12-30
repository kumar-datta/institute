import { schoolDetails } from "@/lib/site";
import { SiteFooter } from "./SiteFooter";
import { SiteHeader } from "./SiteHeader";

/** The school's header and footer around a form, such as signing in. */
export async function PublicPage({
  signedIn,
  children,
}: {
  signedIn?: { name: string; href: string } | null;
  children: React.ReactNode;
}) {
  const { school, contact } = await schoolDetails();
  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      <SiteHeader school={school} contact={contact} signedIn={signedIn} logins={false} />
      <main className="mx-auto w-full max-w-md px-4 py-10 sm:py-14">{children}</main>
      <SiteFooter school={school} contact={contact} logins={false} />
    </div>
  );
}
