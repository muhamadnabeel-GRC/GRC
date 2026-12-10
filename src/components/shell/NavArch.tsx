/**
 * The curved front edge of the side menu.
 *
 * The menu is drawn as a panel bent gently toward the reader: its top and bottom reach forward and
 * its middle sits back, like the shape of "(". This strip hangs off the menu's right side and
 * carries that curve, a soft shadow that follows it onto the page, and a thin highlight on the lip.
 */
export const NAV_ARCH = 20; // how far the top and bottom reach forward, in pixels

const W = 56; // room for the curve plus its shadow
const CURVE = `M${NAV_ARCH},0 Q${-NAV_ARCH},50 ${NAV_ARCH},100`;

/**
 * The same curve as a clip shape, measured from the panel's right edge so it holds at any width.
 * The menu's frosted surface is cut with this, which keeps the panel and its curved lip one piece.
 */
const STEPS = 40;
export const NAV_SURFACE_CLIP = `polygon(0 0, ${Array.from({ length: STEPS + 1 }, (_, i) => {
  const t = i / STEPS;
  const back = NAV_ARCH * 4 * t * (1 - t); // how far the edge sits back at this height
  return `calc(100% - ${back.toFixed(2)}px) ${(t * 100).toFixed(2)}%`;
}).join(", ")}, 0 100%)`;

/** The shadow the curved edge casts on the page, and the thin highlight along its lip. */
export function NavArch() {
  return (
    <svg aria-hidden="true" className="pointer-events-none absolute top-0 left-full h-full" width={W}
      viewBox={`0 0 ${W} 100`} preserveAspectRatio="none">
      <defs>
        {/* The shadow is deepest at the top and bottom, where the panel stands furthest off the page. */}
        <linearGradient id="navArchShade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2d3654" stopOpacity="0.3" />
          <stop offset="0.5" stopColor="#2d3654" stopOpacity="0.17" />
          <stop offset="1" stopColor="#2d3654" stopOpacity="0.3" />
        </linearGradient>
        <filter id="navArchBlur" filterUnits="userSpaceOnUse" x="-20" y="0" width={W + 40} height="100">
          <feGaussianBlur stdDeviation="7 0" />
        </filter>
        <clipPath id="navArchPage"><path d={`${CURVE} H${W} V0 Z`} /></clipPath>
      </defs>
      <g clipPath="url(#navArchPage)">
        <path d={`M0,0 H${NAV_ARCH + 6} Q${-NAV_ARCH + 6},50 ${NAV_ARCH + 6},100 H0 Z`} fill="url(#navArchShade)" filter="url(#navArchBlur)" />
      </g>
      <path d={CURVE} fill="none" stroke="#fff" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
      <path d={CURVE} fill="none" stroke="rgba(40,52,90,0.14)" strokeWidth="1" vectorEffect="non-scaling-stroke" transform="translate(1 0)" />
    </svg>
  );
}
