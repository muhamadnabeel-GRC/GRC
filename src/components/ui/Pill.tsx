import type { BadgeColor } from "@/styles/theme";

interface PillProps {
  map: Record<string, BadgeColor>;
  label: string;
}

/** Status badge: pale tinted background, dark text of the same hue, colour looked up by label. */
export const Pill = ({ map, label }: PillProps) => {
  const c = map[label] || { bg: "rgba(44, 46, 58,0.08)", text: "#414b66" };
  return (
    <span className="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap" style={{ background: c.bg, color: c.text }}>
      {label}
    </span>
  );
};

export const Dot = ({ color }: { color: string }) => <span className="inline-block w-2 h-2 rounded-full mr-1.5 flex-shrink-0" style={{ background: color }} />;
