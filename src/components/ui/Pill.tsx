// @ts-nocheck

/* ════════════════════════════ SHARED UI ════════════════════════════ */

export const Pill = ({ map, label }) => {
  const c = map[label] || { bg: "#eef2f7", text: "#475569" };
  return <span className="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap" style={{ background: c.bg, color: c.text }}>{label}</span>;
};
export const Dot = ({ color }) => <span className="inline-block w-2 h-2 rounded-full mr-1.5 flex-shrink-0" style={{ background: color }} />;
