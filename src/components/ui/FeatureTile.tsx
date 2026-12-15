import type { ReactNode } from "react";
import { ArrowRight, type LucideIcon } from "lucide-react";
import { TONES, type Tone } from "@/styles/theme";

interface FeatureTileProps {
  icon: LucideIcon;
  tone?: Tone;
  title: string;
  /** One short line: what this is. */
  text?: ReactNode;
  /** A quiet line under the text: who it is for, how often, how long. */
  meta?: ReactNode;
  /** A help control shown beside the title, for the longer explanation (opens on hover). */
  tip?: ReactNode;
  /** The words of the link at the foot of a tile that opens something: "Start guide". */
  cta?: string;
  onClick?: () => void;
  /** Buttons at the foot of a tile that does not open as a whole. */
  children?: ReactNode;
}

/**
 * A tile that stands for one thing the page offers: a guide, a report, a setting.
 * The icon sits on a gradient tile in the tone of the item, as in the card heading bands.
 */
export const FeatureTile = ({ icon: Icon, tone = "teal", title, text, meta, tip, cta, onClick, children }: FeatureTileProps) => {
  const c = TONES[tone];
  const cls = "glass-card relative rounded-2xl p-5 overflow-hidden text-left w-full h-full flex flex-col";
  const wash = { backgroundImage: `radial-gradient(220px 140px at 0% 0%, ${c.tint}, transparent 72%)` };
  const body = (
    <>
      <span className="flex items-start gap-3.5">
        <span className="w-10 h-10 rounded-xl flex items-center justify-center text-white flex-shrink-0" style={{ background: `linear-gradient(135deg, ${c.from}, ${c.to})`, boxShadow: `0 8px 14px -8px ${c.to}` }}>
          <Icon size={18} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <span className="text-[15px] font-semibold text-slate-50 leading-snug">{title}</span>
            {tip}
          </span>
          {text && <span className="block text-sm text-slate-400 mt-1 leading-snug">{text}</span>}
          {meta && <span className="block text-xs text-slate-500 mt-1.5">{meta}</span>}
        </span>
      </span>
      {cta && (
        <span className="mt-auto pt-3.5 inline-flex items-center gap-1 text-xs font-semibold" style={{ color: c.ink }}>
          {cta} <ArrowRight size={13} className="tile-link-arrow" aria-hidden="true" />
        </span>
      )}
      {children && <span className="mt-auto pt-3.5 flex flex-wrap gap-2">{children}</span>}
    </>
  );
  if (onClick) return <button type="button" onClick={onClick} data-feature-tile={title} className={`tile-link ${cls}`} style={wash}>{body}</button>;
  return <div data-feature-tile={title} className={cls} style={wash}>{body}</div>;
};
