"use client";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { grad } from "@/components/charts/gradients";
import { CC } from "@/styles/theme";

export interface DonutSlice {
  name: string;
  value: number;
  /** Left out, the slice takes the next colour of the shared palette, by its place in the list. */
  color?: string;
}

interface DonutProps {
  data: DonutSlice[];
  /** What the ring adds up to, written under the total in the middle: "total risks". */
  unit: string;
  /** The side of the ring in pixels. */
  size?: number;
  /** Where the list of slices goes: under the ring, or beside it for a short wide card. */
  legend?: "below" | "side";
  /** Show each slice's share of the total beside its count. */
  share?: boolean;
  /** Makes the slices and their legend rows open something. */
  onSelect?: (name: string) => void;
  animate?: boolean;
}

const EMPTY = "#e1e0db";
const TIP = { fontSize: 12, borderRadius: 10, background: "#ffffff", border: "1px solid rgba(44, 46, 58,0.14)", color: "#26315c" } as const;

/**
 * The one donut of the solution: a thick gradient ring with the total in the middle
 * and every slice named with its count. The slices are separated by a gap, not an outline.
 */
export const Donut = ({ data, unit, size = 216, legend = "below", share = false, onSelect, animate = true }: DonutProps) => {
  const slices = data.map((d, i) => ({ ...d, color: d.color ?? CC[i % CC.length] }));
  const total = slices.reduce((n, d) => n + d.value, 0);
  const drawn = total > 0 ? slices.filter((d) => d.value > 0) : [{ name: "Nothing recorded", value: 1, color: EMPTY }];
  const outer = size / 2 - 14;
  const inner = Math.round(outer * 0.68);
  const pct = (v: number) => Math.round((v / (total || 1)) * 100);
  const big = size >= 200;
  const side = legend === "side";

  const ring = (
    <div className="relative flex-shrink-0" style={{ width: side ? size : "100%", height: size, filter: "drop-shadow(0 0 10px rgba(65,155,144,0.2))" }}>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={drawn} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={inner} outerRadius={outer} paddingAngle={drawn.length > 1 ? 2 : 0} stroke="none"
            isAnimationActive={animate} className={onSelect ? "cursor-pointer" : undefined}
            onClick={onSelect && total > 0 ? (d: unknown) => onSelect((d as { name: string }).name) : undefined}>
            {drawn.map((d) => <Cell key={d.name} fill={grad(d.color, "d")} />)}
          </Pie>
          {total > 0 && <Tooltip formatter={(v, n) => [`${v} (${pct(Number(v))}%)`, n]} contentStyle={TIP} itemStyle={{ color: "#26315c" }} />}
        </PieChart>
      </ResponsiveContainer>
      <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none" data-donut-total={total}>
        <div className={`${big ? "text-4xl" : "text-[1.7rem]"} font-bold text-slate-50 leading-none tabular-nums`}>{total}</div>
        <div className={`${big ? "text-xs" : "text-[11px]"} text-slate-400 mt-1`}>{unit}</div>
      </div>
    </div>
  );

  const rows = slices.map((d) => {
    const body = (
      <>
        <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: d.color }} />
        <span className={side ? "flex-1 truncate" : "truncate"}>{d.name}</span>
        <span className="font-semibold text-slate-100 tabular-nums flex-shrink-0">{d.value}</span>
        {share && <span className="text-slate-500 tabular-nums w-9 text-right flex-shrink-0">{pct(d.value)}%</span>}
      </>
    );
    const cls = `flex items-center gap-1.5 text-xs text-slate-300 min-w-0 ${side ? "w-full rounded-lg px-2 py-1 text-left" : "max-w-full"}`;
    return onSelect && d.value > 0
      ? <button key={d.name} type="button" onClick={() => onSelect(d.name)} title={`${d.name}: ${d.value}`} className={`${cls} hover:bg-inset`}>{body}</button>
      : <span key={d.name} title={`${d.name}: ${d.value}`} className={cls}>{body}</span>;
  });

  return side ? (
    <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2" data-donut>
      {ring}
      <div className="flex-1 min-w-[9rem] max-w-[16rem] space-y-0.5">{rows}</div>
    </div>
  ) : (
    <div data-donut>
      {ring}
      <div className="flex flex-wrap gap-x-4 gap-y-1.5 justify-center mt-2">{rows}</div>
    </div>
  );
};
