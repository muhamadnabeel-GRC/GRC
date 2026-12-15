"use client";
import { useId, type CSSProperties, type MouseEvent, type ReactNode } from "react";
import { archEdgeClip } from "@/components/ui/Arch";

/** How far the top and bottom of the panel's edge reach forward, in pixels. */
export const SIDE_PANEL_ARCH = 16;
const W = 52; // room for the curve plus the shadow it casts
const D = SIDE_PANEL_ARCH;
const CURVE = `M${W - D},0 Q${W + D},50 ${W - D},100`;

interface SidePanelSurfaceProps {
  children: ReactNode;
  /** Tailwind width limit, e.g. "max-w-xl". */
  width?: string;
  /** Extra classes for the scrolling surface (background, padding). */
  className?: string;
  style?: CSSProperties;
}

/**
 * The surface of a detail panel that slides in from the right.
 *
 * Its leading edge carries the same arch as the side menu, mirrored: the top and bottom
 * reach toward the page and the middle sits back, with a soft shadow that follows the curve.
 * Place it inside a `fixed inset-0 flex justify-end` wrapper, after the backdrop.
 */
export const SidePanelSurface = ({ children, width = "max-w-xl", className = "bg-white p-6", style }: SidePanelSurfaceProps) => {
  const id = useId().replace(/:/g, "");
  const stop = (e: MouseEvent) => e.stopPropagation();
  return (
    <div className={`relative w-full ${width} h-full`} onClick={stop} data-side-panel>
      <svg aria-hidden="true" className="pointer-events-none absolute top-0 h-full" style={{ left: D - W }} width={W} viewBox={`0 0 ${W} 100`} preserveAspectRatio="none">
        <defs>
          <linearGradient id={`s${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#253362" stopOpacity="0.34" />
            <stop offset="0.5" stopColor="#253362" stopOpacity="0.2" />
            <stop offset="1" stopColor="#253362" stopOpacity="0.34" />
          </linearGradient>
          <filter id={`f${id}`} filterUnits="userSpaceOnUse" x="-20" y="0" width={W + 40} height="100">
            <feGaussianBlur stdDeviation="8 0" />
          </filter>
          <clipPath id={`c${id}`}><path d={`${CURVE} H0 V0 Z`} /></clipPath>
        </defs>
        <g clipPath={`url(#c${id})`}>
          <path d={`M${W},0 H${W - D - 7} Q${W + D - 7},50 ${W - D - 7},100 H${W} Z`} fill={`url(#s${id})`} filter={`url(#f${id})`} />
        </g>
        <path d={CURVE} fill="none" stroke="rgba(44, 46, 58,0.16)" strokeWidth="1" vectorEffect="non-scaling-stroke" transform="translate(-1 0)" />
        <path d={CURVE} fill="none" stroke="#ffffff" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className={`h-full overflow-y-auto ${className}`} style={{ ...style, clipPath: archEdgeClip(D, "left"), paddingLeft: 24 + D }}>
        {children}
      </div>
    </div>
  );
};
