"use client";

import { useState } from "react";

export interface ChartPoint {
  /** Short label under the axis. */
  label: string;
  /** Full label for the tooltip and the table. */
  detail: string;
  value: number;
  /** The value as people should read it, such as "₹12,000". */
  display: string;
}

const COLOR = "#4f46e5";

/** Rounds up to a clean top for the axis: 1, 2, 2.5 or 5 times a power of ten. */
function niceMax(value: number): number {
  if (value <= 0) return 1;
  const power = 10 ** Math.floor(Math.log10(value));
  const step = [1, 2, 2.5, 5, 10].find((m) => m * power >= value) ?? 10;
  return step * power;
}

function Tooltip({ point }: { point: ChartPoint }) {
  return (
    <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 -translate-x-1/2 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-left shadow-md">
      <div className="text-sm font-bold text-slate-900">{point.display}</div>
      <div className="text-xs text-slate-500">{point.detail}</div>
    </div>
  );
}

function DataTable({ title, points }: { title: string; points: ChartPoint[] }) {
  return (
    <details className="mt-3 text-xs text-slate-600">
      <summary className="cursor-pointer font-semibold text-indigo-600">Show as a table</summary>
      <table className="mt-2 text-left">
        <caption className="sr-only">{title}</caption>
        <tbody>
          {points.map((p, i) => (
            <tr key={i}>
              <th className="py-0.5 pr-6 font-medium">{p.detail}</th>
              <td className="tabular-nums">{p.display}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}

/** Labels for a few positions only, so they never run into each other. */
const showLabel = (i: number, n: number) => {
  const every = Math.ceil(n / 8);
  return i % every === 0;
};

/** One amount for each day or month. */
export function ColumnChart({
  title,
  points,
  formatTick,
}: {
  title: string;
  points: ChartPoint[];
  formatTick: "rupees" | "percent";
}) {
  const [active, setActive] = useState<number | null>(null);
  const max = niceMax(Math.max(0, ...points.map((p) => p.value)));
  const tick = (v: number) =>
    formatTick === "percent"
      ? `${v}%`
      : `₹${new Intl.NumberFormat("en-IN", { notation: "compact" }).format(v)}`;

  return (
    <figure>
      <figcaption className="sr-only">{title}</figcaption>
      <div className="flex gap-2">
        <div className="flex h-48 w-12 shrink-0 flex-col justify-between text-right text-[11px] tabular-nums text-slate-500">
          {[max, max / 2, 0].map((v) => (
            <span key={v} className="-my-2">
              {tick(v)}
            </span>
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <div className="relative h-48">
            {[0, 50, 100].map((top) => (
              <div
                key={top}
                className="absolute inset-x-0 border-t border-slate-200"
                style={{ top: `${top}%` }}
              />
            ))}
            <div className="absolute inset-0 flex">
              {points.map((p, i) => (
                <button
                  key={i}
                  type="button"
                  aria-label={`${p.detail}: ${p.display}`}
                  onPointerEnter={() => setActive(i)}
                  onPointerLeave={() => setActive(null)}
                  onFocus={() => setActive(i)}
                  onBlur={() => setActive(null)}
                  className="flex h-full min-w-0 flex-1 cursor-default items-end justify-center px-px focus:outline-none"
                >
                  <span
                    className="relative block w-full max-w-6 rounded-t"
                    style={{
                      height: `${(Math.max(p.value, 0) / max) * 100}%`,
                      minHeight: p.value > 0 ? 2 : 0,
                      backgroundColor: COLOR,
                      opacity: active === null || active === i ? 1 : 0.55,
                    }}
                  >
                    {active === i && <Tooltip point={p} />}
                  </span>
                </button>
              ))}
            </div>
          </div>
          <div className="mt-1.5 flex text-[11px] text-slate-500">
            {points.map((p, i) => (
              <span key={i} className="relative h-4 min-w-0 flex-1">
                {showLabel(i, points.length) && (
                  <span className="absolute left-1/2 -translate-x-1/2 whitespace-nowrap">
                    {p.label}
                  </span>
                )}
              </span>
            ))}
          </div>
        </div>
      </div>
      <DataTable title={title} points={points} />
    </figure>
  );
}

/** Scores from 0 to 100, oldest first. */
export function ScoreTrend({ title, points }: { title: string; points: ChartPoint[] }) {
  const [active, setActive] = useState<number | null>(null);
  const x = (i: number) => ((i + 0.5) / points.length) * 100;
  const line = points.map((p, i) => `${x(i)},${100 - p.value}`).join(" ");
  return (
    <figure>
      <figcaption className="sr-only">{title}</figcaption>
      <div className="flex gap-2">
        <div className="flex h-40 w-10 shrink-0 flex-col justify-between text-right text-[11px] tabular-nums text-slate-500">
          {[100, 50, 0].map((v) => (
            <span key={v} className="-my-2">
              {v}%
            </span>
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <div className="relative h-40">
            {[0, 50, 100].map((top) => (
              <div
                key={top}
                className="absolute inset-x-0 border-t border-slate-200"
                style={{ top: `${top}%` }}
              />
            ))}
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              aria-hidden="true"
              className="absolute inset-0 h-full w-full overflow-visible"
            >
              <polyline
                points={line}
                fill="none"
                stroke={COLOR}
                strokeWidth={2}
                strokeLinejoin="round"
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
            <div className="absolute inset-0 flex">
              {points.map((p, i) => (
                <button
                  key={i}
                  type="button"
                  aria-label={`${p.detail}: ${p.display}`}
                  onPointerEnter={() => setActive(i)}
                  onPointerLeave={() => setActive(null)}
                  onFocus={() => setActive(i)}
                  onBlur={() => setActive(null)}
                  className="relative h-full min-w-0 flex-1 cursor-default focus:outline-none"
                >
                  {active === i && (
                    <span className="absolute inset-y-0 left-1/2 border-l border-slate-300" />
                  )}
                  <span
                    className="absolute left-1/2 h-2.5 w-2.5 -translate-x-1/2 translate-y-1/2 rounded-full ring-2 ring-white"
                    style={{ bottom: `${p.value}%`, backgroundColor: COLOR }}
                  >
                    {active === i && <Tooltip point={p} />}
                  </span>
                </button>
              ))}
            </div>
          </div>
          <div className="mt-1.5 flex text-[11px] text-slate-500">
            {points.map((p, i) => (
              <span key={i} className="relative h-4 min-w-0 flex-1">
                {showLabel(i, points.length) && (
                  <span className="absolute left-1/2 -translate-x-1/2 whitespace-nowrap">
                    {p.label}
                  </span>
                )}
              </span>
            ))}
          </div>
        </div>
      </div>
      <DataTable title={title} points={points} />
    </figure>
  );
}
