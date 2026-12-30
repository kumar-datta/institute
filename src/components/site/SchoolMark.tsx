/** The school's plain text mark and name. */
export function SchoolMark({
  name,
  shortName,
  note,
  onNavy = false,
}: {
  name: string;
  shortName: string;
  note?: string;
  onNavy?: boolean;
}) {
  return (
    <span className="flex items-center gap-3">
      <span
        aria-hidden="true"
        className={`flex h-11 w-13 shrink-0 items-center justify-center rounded-control border-b-2 border-gold-500 font-serif text-lg font-bold tracking-wide [print-color-adjust:exact] ${
          onNavy ? "bg-white text-navy-800" : "bg-navy-700 text-white"
        }`}
      >
        {shortName}
      </span>
      <span className="leading-tight">
        <span
          className={`block font-serif text-lg font-semibold sm:text-xl ${
            onNavy ? "text-white" : "text-navy-800"
          }`}
        >
          {name}
        </span>
        {note && (
          <span className={`block text-xs ${onNavy ? "text-navy-200" : "text-slate-600"}`}>
            {note}
          </span>
        )}
      </span>
    </span>
  );
}
