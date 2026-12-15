import { useId } from "react";

/**
 * The ResilAIence mark: the plan–do–check–act cycle drawn as a ring of three
 * arcs, with a wedge-shaped keystone at the top that closes it.
 *
 * The colours mirror left to right. The ring is one piece of navy that
 * lightens toward the keystone on both sides alike, and the keystone is the
 * single bright stone: teal, lit from above.
 *
 * Geometry is shared by the small static mark (sidebar, reports) and the
 * animated emblem on the landing page.
 */

export const MARK = {
  navy: "#1f2a52",
  teal: "#36837c",
  /** The ring, from the keystone end (top) to the foot of the circle. */
  ring: ["#4d6a9a", "#1f2a52"],
  /** The keystone, from its crown to its base. */
  key: ["#6fd0bf", "#1b8478"],
  /** Radius of the centre line of the ring, and its thickness. */
  ringR: 63,
  ringW: 22,
  /** The keystone is taller than the ring so it reads as a separate stone. */
  keyR0: 44,
  keyR1: 88,
  keyHalfAngle: 19,
  /** Arcs as [start, end] in degrees, clockwise from the top. Left and right are mirror images. */
  arcs: [
    { from: 32, to: 112 },
    { from: 124, to: 236 },
    { from: 248, to: 328 },
  ],
} as const;

/** The two gradients of the mark, in the coordinates of a mark centred on (cx, cy). */
export const MarkGradients = ({ ringId, keyId, cx, cy }: { ringId: string; keyId: string; cx: number; cy: number }) => (
  <>
    <linearGradient id={ringId} gradientUnits="userSpaceOnUse" x1={cx} y1={cy - MARK.ringR - MARK.ringW / 2} x2={cx} y2={cy + MARK.ringR + MARK.ringW / 2}>
      <stop offset="0" stopColor={MARK.ring[0]} />
      <stop offset="0.62" stopColor={MARK.ring[1]} />
      <stop offset="1" stopColor={MARK.ring[1]} />
    </linearGradient>
    <linearGradient id={keyId} gradientUnits="userSpaceOnUse" x1={cx} y1={cy - MARK.keyR1} x2={cx} y2={cy - MARK.keyR0}>
      <stop offset="0" stopColor={MARK.key[0]} />
      <stop offset="1" stopColor={MARK.key[1]} />
    </linearGradient>
  </>
);

const r2 = (n: number) => Math.round(n * 100) / 100;

/** A point on a circle; the angle is in degrees, clockwise from the top. */
export const polar = (cx: number, cy: number, r: number, deg: number): [number, number] => {
  const t = (deg * Math.PI) / 180;
  return [r2(cx + r * Math.sin(t)), r2(cy - r * Math.cos(t))];
};

/** An open arc along a circle, for stroking. */
export const arcPath = (cx: number, cy: number, r: number, from: number, to: number) => {
  const [x1, y1] = polar(cx, cy, r, from);
  const [x2, y2] = polar(cx, cy, r, to);
  return `M${x1} ${y1}A${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${x2} ${y2}`;
};

/** A closed wedge between two radii. */
export const wedgePath = (cx: number, cy: number, r0: number, r1: number, from: number, to: number) => {
  const [ax, ay] = polar(cx, cy, r1, from);
  const [bx, by] = polar(cx, cy, r1, to);
  const [cx2, cy2] = polar(cx, cy, r0, to);
  const [dx, dy] = polar(cx, cy, r0, from);
  return `M${ax} ${ay}A${r1} ${r1} 0 0 1 ${bx} ${by}L${cx2} ${cy2}A${r0} ${r0} 0 0 0 ${dx} ${dy}Z`;
};

export const keystonePath = (cx: number, cy: number) => wedgePath(cx, cy, MARK.keyR0, MARK.keyR1, -MARK.keyHalfAngle, MARK.keyHalfAngle);

interface KeystoneMarkProps {
  size?: number;
  className?: string;
  /** Leave unset when the mark sits next to the product name, so it is not read out twice. */
  label?: string;
}

/** The static mark. */
export const KeystoneMark = ({ size = 32, className = "", label }: KeystoneMarkProps) => {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  return (
    <svg viewBox="0 0 200 200" width={size} height={size} className={className} role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <defs>
        <MarkGradients ringId={`kr${id}`} keyId={`kk${id}`} cx={100} cy={106} />
      </defs>
      {MARK.arcs.map((a) => (
        <path key={a.from} d={arcPath(100, 106, MARK.ringR, a.from, a.to)} fill="none" stroke={`url(#kr${id})`} strokeWidth={MARK.ringW} />
      ))}
      <path d={keystonePath(100, 106)} fill={`url(#kk${id})`} stroke={`url(#kk${id})`} strokeWidth="3" strokeLinejoin="round" />
    </svg>
  );
};
