// @ts-nocheck

/* ════════════════════ MODULE LANDING — PDCA cycle wheel ════════════════════ */
export const _pol = (cx, cy, r, deg) => { const a = (deg - 90) * Math.PI / 180; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; };
export const _arc = (cx, cy, rO, rI, a0, a1) => {
  const [x0, y0] = _pol(cx, cy, rO, a0), [x1, y1] = _pol(cx, cy, rO, a1);
  const [x2, y2] = _pol(cx, cy, rI, a1), [x3, y3] = _pol(cx, cy, rI, a0);
  const lg = a1 - a0 > 180 ? 1 : 0;
  return `M ${x0} ${y0} A ${rO} ${rO} 0 ${lg} 1 ${x1} ${y1} L ${x2} ${y2} A ${rI} ${rI} 0 ${lg} 0 ${x3} ${y3} Z`;
};
