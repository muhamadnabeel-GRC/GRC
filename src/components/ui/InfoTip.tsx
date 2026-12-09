"use client";
import { useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { HelpCircle } from "lucide-react";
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
            className="fixed z-[100] w-72 rounded-xl border border-teal-400/20 bg-[#0d2228] px-3 py-2.5 text-xs text-slate-300 shadow-2xl pointer-events-none"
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
