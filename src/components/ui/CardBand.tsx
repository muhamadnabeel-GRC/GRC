import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { InfoTip } from "@/components/ui/InfoTip";
import { TONES, type Tone } from "@/styles/theme";

interface CardBandProps {
  title: ReactNode;
  /** One short line under the title: what the box holds. */
  hint?: ReactNode;
  icon?: LucideIcon;
  /** A step number, shown in the tile in place of an icon. */
  num?: number;
  /** A small help control that sits beside the title. */
  tip?: ReactNode;
  tone?: Tone;
  /** How many items the box holds. Shown beside the title. */
  count?: number;
  /** Controls that belong to the box (a filter, a link). */
  right?: ReactNode;
  /** The padding of the card this heads, in Tailwind units (p-4, p-5, p-6). Use 0 for a card with no padding of its own. */
  pad?: 0 | 4 | 5 | 6;
  /** Leave no gap below, for a table or list that runs edge to edge. */
  flush?: boolean;
  /** The colours of one management system, in place of a tone. */
  colors?: { from: string; to: string; tint: string };
  /** For a band inside a card that is itself a button: drawn with inline elements, and no heading tag. */
  inline?: boolean;
}

const EDGE = { 0: "px-5", 4: "-mx-4 -mt-4 px-4", 5: "-mx-5 -mt-5 px-5", 6: "-mx-6 -mt-6 px-6" } as const;

/**
 * The heading band of a card: a tinted strip across the top with an icon tile, the title,
 * an optional count and a one-line hint. It is what separates "the name of this box"
 * from the things inside it. Place it as the first child of a padded card.
 */
export const CardBand = ({ title, hint, icon: Icon, num, tip, tone = "neutral", count, right, pad = 5, flush = false, colors, inline = false }: CardBandProps) => {
  const c = colors ?? TONES[tone];
  const Box = inline ? "span" : "div";
  const Title = inline ? "span" : "h3";
  return (
    <Box data-card-band className={`${EDGE[pad]} ${flush ? "" : "mb-4"} py-3 flex flex-wrap items-center gap-3 border-b border-line rounded-t-2xl`}
      style={{ background: `linear-gradient(90deg, ${c.tint}, rgba(255,255,255,0) 78%)` }}>
      {Icon || num !== undefined ? (
        <span className="w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 text-white" style={{ background: `linear-gradient(135deg, ${c.from}, ${c.to})`, boxShadow: `0 6px 12px -7px ${c.to}` }}>
          {Icon ? <Icon size={16} /> : <span className="text-sm font-semibold tabular-nums">{num}</span>}
        </span>
      ) : (
        <span className="w-1.5 h-7 rounded-full flex-shrink-0" style={{ background: `linear-gradient(180deg, ${c.from}, ${c.to})` }} />
      )}
      <Box className="block min-w-[10rem] flex-1">
        <Box className="flex items-center gap-2 flex-wrap">
          <Title className="text-[15px] font-semibold text-slate-50 leading-tight">{title}</Title>
          {typeof tip === "string" ? <InfoTip text={tip} /> : tip}
          {count !== undefined && (
            <span className="text-[11px] font-semibold rounded-full px-2 py-0.5 tabular-nums" data-band-count
              style={count > 0 ? { background: c.to, color: "#ffffff" } : { background: "rgba(44, 46, 58,0.07)", color: "#56607a" }}>
              {count}
            </span>
          )}
        </Box>
        {hint && <Box className="block text-xs text-slate-400 mt-0.5 leading-snug">{hint}</Box>}
      </Box>
      {right && <Box className="block flex-shrink-0">{right}</Box>}
    </Box>
  );
};

/** What a box says when it has nothing in it. */
export const BandEmpty = ({ children }: { children: ReactNode }) => (
  <div className="rounded-xl border border-dashed border-line px-4 py-3 text-sm text-slate-500">{children}</div>
);
