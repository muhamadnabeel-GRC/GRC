"use client";
import { gradCss } from "@/components/charts/gradients";

export interface StackPart { name: string; value: number; color: string }
export interface StackRow { name: string; parts: StackPart[] }

interface StackedRowsProps {
  rows: StackRow[];
  /** The parts, in the order they are drawn, for the list under the bars. */
  legend: { name: string; color: string }[];
  /** What one unit is, for the hover text: "risk". */
  unit: string;
  /** Makes a row open something. */
  onSelect?: (name: string) => void;
  empty?: string;
}

/**
 * One bar per row, split by level, with the row's total at the end. Bars are
 * drawn to the same scale, so a longer bar is more of the thing counted.
 */
export const StackedRows = ({ rows, legend, unit, onSelect, empty = "Nothing recorded." }: StackedRowsProps) => {
  const totals = rows.map((r) => r.parts.reduce((n, p) => n + p.value, 0));
  const max = Math.max(1, ...totals);
  const plural = (n: number) => `${n} ${unit}${n === 1 ? "" : "s"}`;
  if (!rows.length) return <div className="text-sm text-slate-400">{empty}</div>;
  return (
    <div data-stacked-rows>
      <ul className="space-y-2">
        {rows.map((r, i) => {
          const total = totals[i];
          const body = (
            <span className="grid grid-cols-[minmax(0,9.5rem)_minmax(0,1fr)_auto] items-center gap-2.5">
              <span className="text-xs text-slate-300 truncate text-left" title={r.name}>{r.name}</span>
              <span className="h-3.5 rounded-full bg-inset-2 overflow-hidden">
                <span className="flex h-full gap-[2px]" style={{ width: `${(total / max) * 100}%` }}>
                  {r.parts.filter((p) => p.value > 0).map((p) => (
                    <span key={p.name} title={`${r.name} · ${p.name}: ${plural(p.value)}`} className="h-full first:rounded-l-full last:rounded-r-full" style={{ flexGrow: p.value, flexBasis: 0, background: gradCss(p.color) }} />
                  ))}
                </span>
              </span>
              <span className="text-xs font-semibold text-slate-100 tabular-nums w-5 text-right">{total}</span>
            </span>
          );
          const label = `${r.name}: ${plural(total)}. ${r.parts.filter((p) => p.value > 0).map((p) => `${p.value} ${p.name}`).join(", ")}`;
          return (
            <li key={r.name} data-stack-row={r.name}>
              {onSelect
                ? <button type="button" onClick={() => onSelect(r.name)} aria-label={label} className="block w-full rounded-lg py-1 hover:bg-inset transition-colors">{body}</button>
                : <div aria-label={label}>{body}</div>}
            </li>
          );
        })}
      </ul>
      <div className="flex flex-wrap gap-x-4 gap-y-1.5 justify-center mt-5">
        {legend.map((l) => (
          <span key={l.name} className="flex items-center gap-1.5 text-xs text-slate-300">
            <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: l.color }} />{l.name}
          </span>
        ))}
      </div>
    </div>
  );
};
