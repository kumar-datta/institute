const TONES = {
  neutral: "border-slate-300 bg-slate-50 text-slate-700",
  info: "border-navy-200 bg-navy-50 text-navy-700",
  good: "border-emerald-300 bg-emerald-50 text-emerald-800",
  warning: "border-amber-300 bg-amber-50 text-amber-900",
  bad: "border-red-300 bg-red-50 text-red-800",
} as const;

/** A small status label. The words carry the meaning, not only the colour. */
export function Badge({
  tone = "neutral",
  children,
}: {
  tone?: keyof typeof TONES;
  children: React.ReactNode;
}) {
  return (
    <span
      className={`inline-block w-fit max-w-full rounded-control border px-2 py-0.5 text-xs font-semibold ${TONES[tone]}`}
    >
      {children}
    </span>
  );
}
