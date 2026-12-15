"use client";
import { useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { HelpCircle, Lightbulb } from "lucide-react";
import { GLOSSARY, type GlossaryKey } from "@/lib/glossary";

interface InfoTipProps {
  /** A glossary entry, or a custom term/text pair. */
  k?: GlossaryKey;
  term?: string;
  text?: ReactNode;
  size?: number;
  className?: string;
}

/**
 * A small "?" that explains a term in plain language on hover or focus.
 * Rendered in a portal so it is never clipped by tables or scroll areas.
 */
export const InfoTip = ({ k, term, text, size = 12, className = "" }: InfoTipProps) => {
  const ref = useRef<HTMLSpanElement>(null);
  const [pos, setPos] = useState<{ x: number; y: number; below: boolean } | null>(null);
  const entry = k ? GLOSSARY[k] : undefined;
  const t = term ?? entry?.term;
  const body = text ?? entry?.text;

  const show = () => {
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    const x = Math.min(Math.max(r.left + r.width / 2, 150), window.innerWidth - 150);
    const below = r.top < 140;
    setPos({ x, y: below ? r.bottom + 8 : r.top - 8, below });
  };

  return (
    <span
      ref={ref}
      tabIndex={0}
      role="button"
      aria-label={t ? `What is ${t}?` : "More information"}
      onMouseEnter={show}
      onMouseLeave={() => setPos(null)}
      onFocus={show}
      onBlur={() => setPos(null)}
      onClick={(e) => e.stopPropagation()}
      className={`inline-flex align-middle text-slate-500 hover:text-teal-300 focus:text-teal-300 focus:outline-none cursor-help normal-case tracking-normal font-normal ${className}`}
    >
      <HelpCircle size={size} />
      {pos &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            role="tooltip"
            className="fixed z-[100] w-72 rounded-xl border border-teal-400/20 bg-white px-3 py-2.5 text-xs text-slate-300 shadow-2xl pointer-events-none"
            style={{ left: pos.x, top: pos.y, transform: `translate(-50%, ${pos.below ? "0" : "-100%"})` }}
          >
            {t && <div className="font-semibold text-teal-200 mb-0.5">{t}</div>}
            <div className="leading-relaxed">{body}</div>
          </div>,
          document.body,
        )}
    </span>
  );
};

/** A boxed guidance note: icon, short title and one or two sentences. */
export const GuideNote = ({ icon, title, children, tone = "teal" }: { icon?: ReactNode; title: string; children: ReactNode; tone?: "teal" | "violet" | "cyan" | "amber" }) => {
  const c = { teal: "border-teal-400/15 bg-teal-500/[0.04] text-teal-300", violet: "border-violet-400/15 bg-violet-500/[0.05] text-violet-300", cyan: "border-cyan-400/15 bg-cyan-500/[0.04] text-cyan-300", amber: "border-amber-400/20 bg-amber-500/[0.05] text-amber-300" }[tone];
  return (
    <div className={`rounded-xl border px-4 py-3 flex gap-3 ${c}`}>
      {icon && <div className="flex-shrink-0 mt-0.5">{icon}</div>}
      <div className="min-w-0">
        <div className="text-sm font-semibold text-slate-100">{title}</div>
        <div className="text-xs text-slate-400 mt-0.5 leading-relaxed">{children}</div>
      </div>
    </div>
  );
};

interface MoreInfoProps {
  /** The few words that stay on the page beside the bulb: what the note explains. */
  label: string;
  /** The explanation itself, shown only while the bulb is pointed at, focused or tapped. */
  children: ReactNode;
  /** The colour of the bulb. */
  color?: string;
}

/**
 * Extra detail that is there when wanted and out of the way when not: a bulb and a short label
 * stay on the page, and the full explanation opens when the reader points at it, tabs to it or taps it.
 * Use it for "how this is worked out" notes and other background that is useful but not needed to act.
 */
export const MoreInfo = ({ label, children, color = "#36837c" }: MoreInfoProps) => {
  const ref = useRef<HTMLButtonElement>(null);
  const [pos, setPos] = useState<{ x: number; y: number; below: boolean } | null>(null);
  const [pinned, setPinned] = useState(false);

  const show = () => {
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    const half = Math.min(190, window.innerWidth / 2 - 12);
    const x = Math.min(Math.max(r.left + r.width / 2, half + 12), window.innerWidth - half - 12);
    /* Open under the label when there is room, so the note never covers the text it explains. */
    const below = window.innerHeight - r.bottom > 190 || r.top < 220;
    setPos({ x, y: below ? r.bottom + 10 : r.top - 10, below });
  };
  const hide = () => { setPos(null); setPinned(false); };

  return (
    <>
      <button
        ref={ref}
        type="button"
        data-more-info
        aria-expanded={!!pos}
        onMouseEnter={show}
        onMouseLeave={() => { if (!pinned) setPos(null); }}
        onFocus={show}
        onBlur={hide}
        onKeyDown={(e) => { if (e.key === "Escape") hide(); }}
        onClick={(e) => {
          e.stopPropagation();
          if (pinned) hide();
          else { show(); setPinned(true); }
        }}
        className="more-info inline-flex items-center gap-2 rounded-full border border-line bg-white/70 pl-1.5 pr-3.5 py-1 text-xs font-medium text-slate-200 cursor-help"
      >
        <span className="more-info-bulb w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0" style={{ background: `color-mix(in oklab, ${color} 14%, white)`, color }}>
          <Lightbulb size={13} />
        </span>
        {label}
      </button>
      {pos &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            role="tooltip"
            data-more-info-panel
            className="fixed z-[100] w-[380px] max-w-[calc(100vw-24px)] rounded-2xl border border-line bg-white px-4 py-3.5 shadow-2xl pointer-events-none"
            style={{ left: pos.x, top: pos.y, transform: `translate(-50%, ${pos.below ? "0" : "-100%"})` }}
          >
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-50 mb-1.5">
              <Lightbulb size={14} style={{ color }} /> {label}
            </div>
            <div className="text-xs text-slate-300 leading-relaxed">{children}</div>
          </div>,
          document.body,
        )}
    </>
  );
};
