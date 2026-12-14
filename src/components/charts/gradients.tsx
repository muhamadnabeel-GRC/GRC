"use client";
import { useSyncExternalStore } from "react";
import { ATTENTION_FILL, CC, LEVEL_FILL, REQUIREMENT_COLORS, RES_COLORS, SERIES, SYSTEM_COLORS } from "@/styles/theme";

/**
 * One look for every chart: a mark starts light and deepens toward its value,
 * the same way the compliance gauges do. Nothing is flat, nothing is neon.
 *
 *   fill={grad(color)}        a column: light at the base, deep at the top
 *   fill={grad(color, "h")}   a bar running left to right, or a sheen across a stack
 *   fill={grad(color, "d")}   a slice of a donut
 *
 * The gradients themselves are drawn once, by <ChartGradients /> in the app shell.
 */
export type GradDir = "v" | "h" | "d";
/** "soft" keeps the mark nearly solid: for stacked bars that carry white figures inside them. */
export type GradStrength = "full" | "soft";

/** The lighter start and the slightly deeper end of a colour. */
export const gradStops = (color: string, strength: GradStrength = "full") => ({
  from: `color-mix(in oklab, ${color} ${strength === "soft" ? 84 : 56}%, white)`,
  to: `color-mix(in oklab, ${color} 92%, #1b2236)`,
});

/** The same gradient for HTML elements such as progress bars. */
export const gradCss = (color: string, angle = 90) => {
  const { from, to } = gradStops(color);
  return `linear-gradient(${angle}deg, ${from}, ${to})`;
};

const HEX = /^#[0-9a-f]{6}$/i;
const PRELOAD: string[] = Array.from(
  new Set(
    [
      ...CC, ...SERIES, ...Object.values(LEVEL_FILL), ...Object.values(ATTENTION_FILL),
      ...Object.values(RES_COLORS).map((c) => c.dot), ...Object.values(REQUIREMENT_COLORS).map((c) => c.fill),
      ...Object.values(SYSTEM_COLORS).map((c) => c.to),
    ].map((c) => c.toLowerCase()),
  ),
);

/* Colours asked for at run time are added to the sheet as they are first used. */
const seen = new Set(PRELOAD);
let snapshot = PRELOAD;
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => { listeners.delete(l); };
};

export const grad = (color: string, dir: GradDir = "v", strength: GradStrength = "full"): string => {
  if (!HEX.test(color)) return color;
  const c = color.toLowerCase();
  if (!seen.has(c)) {
    seen.add(c);
    snapshot = [...seen];
    queueMicrotask(() => listeners.forEach((l) => l()));
  }
  return `url(#cg-${dir}${strength === "soft" ? "s" : ""}-${c.slice(1)})`;
};

const VECTOR: Record<GradDir, { x1: number; y1: number; x2: number; y2: number }> = {
  v: { x1: 0, y1: 1, x2: 0, y2: 0 },
  h: { x1: 0, y1: 0, x2: 1, y2: 0 },
  d: { x1: 0, y1: 0, x2: 1, y2: 1 },
};

/** The shared gradient sheet. Rendered once; every chart on the page refers to it by colour. */
export const ChartGradients = () => {
  const colors = useSyncExternalStore(subscribe, () => snapshot, () => PRELOAD);
  return (
    <svg aria-hidden="true" width="0" height="0" style={{ position: "absolute", pointerEvents: "none" }}>
      <defs>
        {colors.flatMap((c) =>
          (["full", "soft"] as GradStrength[]).flatMap((s) => {
            const { from, to } = gradStops(c, s);
            return (Object.keys(VECTOR) as GradDir[]).map((d) => (
              <linearGradient key={`${d}${s}${c}`} id={`cg-${d}${s === "soft" ? "s" : ""}-${c.slice(1)}`} {...VECTOR[d]}>
                <stop offset="0" style={{ stopColor: from }} />
                <stop offset="1" style={{ stopColor: to }} />
              </linearGradient>
            ));
          }),
        )}
      </defs>
    </svg>
  );
};
