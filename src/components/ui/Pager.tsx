import Link from "next/link";

/** Links to the newer and older page of a long list. */
export function Pager({
  label,
  page,
  pages,
  href,
}: {
  label: string;
  page: number;
  pages: number;
  href: (page: number) => string;
}) {
  if (pages <= 1) return null;
  const link = "font-semibold text-navy-600 underline underline-offset-2 hover:text-navy-700";
  return (
    <nav
      aria-label={label}
      className="mt-4 flex items-center justify-between gap-4 border-t border-slate-200 pt-4 text-sm"
    >
      {page > 1 ? (
        <Link href={href(page - 1)} scroll={false} className={link}>
          Newer
        </Link>
      ) : (
        <span />
      )}
      <span className="text-slate-600">
        Page {page} of {pages}
      </span>
      {page < pages ? (
        <Link href={href(page + 1)} scroll={false} className={link}>
          Older
        </Link>
      ) : (
        <span />
      )}
    </nav>
  );
}
