"use client";
import { useEffect, useId, useState, type ReactNode } from "react";

interface ArcGaugeProps {
  /** 0 to 100: how far round the arc is filled. */
  pct: number;
  /** Width in pixels; the height follows. */
  size?: number;
  /** The arc runs from the lighter tone to the deeper one. */
  from: string;
  to: string;
  /** What to print in the middle. Defaults to the percentage. */
  value?: ReactNode;
  /** A short line under the figure, e.g. "of requirements". */
  caption?: string;
  /** Print 0 and 100 at the two ends of the scale. */
  ends?: boolean;
  /** ms before the arc draws in (stagger a row of gauges). */
  delay?: number;
  /** Read by screen readers in place of the drawing. */
  label?: string;
}

/* The scale is an open arc: 240° of a circle, starting bottom-left and ending bottom-right. */
const CX = 50, CY = 48, R = 39, SWEEP = 240, START = 150;
const at = (deg: number, r: number) => {
  const a = (deg * Math.PI) / 180;
  return [CX + r * Math.cos(a), CY + r * Math.sin(a)] as const;
};
const [X0, Y0] = at(START, R);
const [X1, Y1] = at(START + SWEEP, R);
const ARC = `M${X0.toFixed(2)},${Y0.toFixed(2)} A${R},${R} 0 1 1 ${X1.toFixed(2)},${Y1.toFixed(2)}`;
const TICKS = Array.from({ length: 21 }, (_, i) => i * 5);

/**
 * A percentage shown on an arc — the same curve as the side menu.
 * Tick marks every 5%, a soft glow under the filled part and a marker at the reading.
 */
export const ArcGauge = ({ pct, size = 150, from, to, value, caption, ends = false, delay = 0, label }: ArcGaugeProps) => {
  const id = useId().replace(/:/g, "");
  const [drawn, setDrawn] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setDrawn(true), 60 + delay);
    return () => clearTimeout(t);
  }, [delay]);
  const p = Math.max(0, Math.min(100, Number.isFinite(pct) ? pct : 0));
  const shown = drawn ? p : 0;
  const text = value ?? `${Math.round(p)}`;
  const isPct = value === undefined;

  return (
    <svg width={size} height={(size * 80) / 100} viewBox="0 0 100 80" role="img" aria-label={label ?? `${Math.round(p)}%`} className="arc-gauge flex-shrink-0">
      <defs>
        <linearGradient id={`g${id}`} gradientUnits="userSpaceOnUse" x1={CX - R} y1="0" x2={CX + R} y2="0">
          <stop offset="0%" style={{ stopColor: from }} />
          <stop offset="100%" style={{ stopColor: to }} />
        </linearGradient>
        <filter id={`b${id}`} x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="2.6" />
        </filter>
      </defs>

      {/* scale: a tick every 5%, longer every 25% */}
      {TICKS.map((t) => {
        const deg = START + (t / 100) * SWEEP;
        const major = t % 25 === 0;
        const [xa, ya] = at(deg, R - 7.5);
        const [xb, yb] = at(deg, R - (major ? 11 : 9.3));
        return <line key={t} x1={xa} y1={ya} x2={xb} y2={yb} stroke={t <= shown && shown > 0 ? to : "rgba(44, 46, 58,0.22)"} strokeOpacity={t <= shown && shown > 0 ? 0.55 : 1} strokeWidth={major ? 0.9 : 0.55} strokeLinecap="round" />;
      })}

      {/* track */}
      <path d={ARC} fill="none" stroke="rgba(44, 46, 58,0.085)" strokeWidth="7" strokeLinecap="round" />

      {/* glow, then the filled part */}
      {p > 0 && (
        <>
          <path d={ARC} pathLength={100} fill="none" stroke={`url(#g${id})`} strokeWidth="7" strokeLinecap="round" opacity="0.42" filter={`url(#b${id})`}
            className="arc-gauge-bar" strokeDasharray={`${shown} 100`} transform="translate(0 2)" />
          <path d={ARC} pathLength={100} fill="none" stroke={`url(#g${id})`} strokeWidth="7" strokeLinecap="round"
            className="arc-gauge-bar" strokeDasharray={`${shown} 100`} />
          {/* marker at the reading */}
          <g className="arc-gauge-mark" style={{ transform: `rotate(${(shown / 100) * SWEEP}deg)`, transformOrigin: `${CX}px ${CY}px` }}>
            <circle cx={X0} cy={Y0} r="1.7" fill="#ffffff" />
          </g>
        </>
      )}

      {ends && (
        <>
          <text x={X0 - 1} y={Y0 + 10.5} textAnchor="middle" fontSize="5.4" fill="#68728a">0</text>
          <text x={X1 + 1} y={Y1 + 10.5} textAnchor="middle" fontSize="5.4" fill="#68728a">100</text>
        </>
      )}

      <text x={CX} y={caption ? CY + 5 : CY + 7.5} textAnchor="middle" fontWeight="700" fill="#1b2236" style={{ fontFamily: "'Google Sans', system-ui, sans-serif", fontSize: String(text).length > 3 ? 15 : 22 }}>
        {text}
        {isPct && <tspan fontSize="11" fontWeight="600" dx="0.6" fill="#56607a">%</tspan>}
      </text>
      {caption && <text x={CX} y={CY + 14.5} textAnchor="middle" fontSize="5.6" fill="#68728a">{caption}</text>}
    </svg>
  );
};
