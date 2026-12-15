"use client";

import { useState, type ReactNode } from "react";
import { ChevronDown, MousePointerClick } from "lucide-react";

/**
 * Step-by-step screens: a page opens with only its first choice, and each later
 * part appears once the choice before it is made. These pieces keep that
 * pattern the same in every module.
 */

/** Wraps a part of the page that has just become relevant, so it eases in. */
export const Reveal = ({ children, className = "" }: { children: ReactNode; className?: string }) => (
  <div className={`reveal ${className}`}>{children}</div>
);

/** "Start here" line above the first choice on a page. */
export const StartHere = ({ children }: { children: ReactNode }) => (
  <div className="flex items-center gap-2 text-sm font-medium text-slate-200 mb-2">
    <span className="w-6 h-6 rounded-full bg-teal-900 text-teal-300 flex items-center justify-center flex-shrink-0">
      <MousePointerClick size={13} />
    </span>
    <span>{children}</span>
  </div>
);

/** Quiet placeholder that names the part that comes next and what opens it. */
export const NextHint = ({ label, when }: { label: string; when: string }) => (
  <div className="rounded-2xl border border-dashed border-slate-600 px-4 py-3 text-sm text-slate-500">
    <span className="font-medium text-slate-400">Next: {label}.</span> {when}
  </div>
);

interface DisclosureProps {
  title: string;
  /** One line that says what is inside, shown while closed and open. */
  sub?: ReactNode;
  /** Small count or status shown beside the title. */
  badge?: ReactNode;
  icon?: ReactNode;
  defaultOpen?: boolean;
  children: ReactNode;
}

/** A secondary section that stays closed until the user asks for it. */
export const Disclosure = ({ title, sub, badge, icon, defaultOpen = false, children }: DisclosureProps) => {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="rounded-2xl glass-card overflow-hidden">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="disclosure-head w-full text-left px-5 py-3 flex items-center gap-3">
        {icon && <span className="w-8 h-8 rounded-xl flex items-center justify-center text-white flex-shrink-0 [&>svg]:w-4 [&>svg]:h-4" style={{ background: "linear-gradient(135deg, #969cec, #4a57a8)", boxShadow: "0 6px 12px -7px #4a57a8" }}>{icon}</span>}
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2">
            <span className="text-[15px] font-semibold text-slate-50 leading-tight">{title}</span>
            {badge}
          </span>
          {sub && <span className="block text-xs text-slate-400 mt-0.5">{sub}</span>}
        </span>
        <span className="text-xs font-medium text-slate-400 flex items-center gap-1 flex-shrink-0">
          {open ? "Hide" : "Show"}
          <ChevronDown size={14} className={`transition-transform ${open ? "rotate-180" : ""}`} />
        </span>
      </button>
      {open && <div className="reveal border-t border-line p-5">{children}</div>}
    </section>
  );
};
