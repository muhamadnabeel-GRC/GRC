/**
 * The arch: the gentle curve first used on the side menu, shaped like "(".
 * The top and bottom of an edge reach forward and its middle sits back.
 *
 * It is used sparingly, wherever a surface slides over or stands apart from the page:
 * the side menu, the detail panels that open from the right, and the summary panel on the dashboard.
 */
const STEPS = 40;

/** How far the edge sits back at height t (0 = top, 1 = bottom). */
const back = (depth: number, t: number) => depth * 4 * t * (1 - t);

/**
 * A clip shape whose right (or left) edge follows the arch. Measured from the edge itself,
 * so it holds at any width and height.
 */
export const archEdgeClip = (depth: number, side: "left" | "right" = "right"): string => {
  const ts = Array.from({ length: STEPS + 1 }, (_, i) => i / STEPS);
  if (side === "right") {
    return `polygon(0 0, ${ts.map((t) => `calc(100% - ${back(depth, t).toFixed(2)}px) ${(t * 100).toFixed(2)}%`).join(", ")}, 0 100%)`;
  }
  return `polygon(100% 0, 100% 100%, ${ts.reverse().map((t) => `${back(depth, t).toFixed(2)}px ${(t * 100).toFixed(2)}%`).join(", ")})`;
};

/** The arch as an SVG path inside a strip `depth` wide and 100 tall. */
export const archPath = (depth: number, side: "left" | "right" = "right"): string =>
  side === "right" ? `M${depth},0 Q${-depth},50 ${depth},100` : `M0,0 Q${2 * depth},50 0,100`;

/** A thin highlight drawn along an arched edge, so the curve reads as a lip rather than a cut. */
export const ArchEdgeLine = ({ depth, side = "right", className = "" }: { depth: number; side?: "left" | "right"; className?: string }) => (
  <svg aria-hidden="true" className={`pointer-events-none absolute top-0 h-full ${side === "right" ? "right-0" : "left-0"} ${className}`} width={depth}
    viewBox={`0 0 ${depth} 100`} preserveAspectRatio="none" style={{ overflow: "visible" }}>
    <path d={archPath(depth, side)} fill="none" stroke="rgba(44, 46, 58,0.13)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
    <path d={archPath(depth, side)} fill="none" stroke="#ffffff" strokeWidth="1.5" vectorEffect="non-scaling-stroke" transform={`translate(${side === "right" ? 1.2 : -1.2} 0)`} />
  </svg>
);
