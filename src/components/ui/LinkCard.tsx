import Link from "next/link";

/** A box that opens another page. */
export function LinkCard({
  href,
  title,
  description,
}: {
  href: string;
  title: string;
  description?: string;
}) {
  return (
    <Link
      href={href}
      className="group block rounded-panel border border-slate-300 border-t-2 border-t-navy-600 bg-white p-5 hover:bg-navy-50"
    >
      <h3 className="text-lg font-semibold text-navy-700 group-hover:underline">{title}</h3>
      {description && <p className="mt-1 text-sm text-slate-600">{description}</p>}
    </Link>
  );
}
