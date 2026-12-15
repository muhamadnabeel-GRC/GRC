"use client";

import { useLayoutEffect, useRef } from "react";
import type { LucideIcon } from "lucide-react";

interface TabBarProps<T extends string> {
  tabs: readonly T[];
  active: T;
  onChange: (tab: T) => void;
  /** Optional icon per tab, shown before its name. */
  icons?: Partial<Record<T, LucideIcon>>;
}

/**
 * Segmented control. The track is a tinted well and the selected tab is a solid
 * navy pill that slides to wherever you click, so tabs never look like the white
 * form cards underneath them. Hovering lights one tab up and quietens the rest
 * (styles live in globals.css under "Tabs").
 */
export const TabBar = <T extends string>({ tabs, active, onChange, icons }: TabBarProps<T>) => {
  const track = useRef<HTMLDivElement>(null);
  const pill = useRef<HTMLSpanElement>(null);
  const placed = useRef(false);
  const key = tabs.join("|");

  useLayoutEffect(() => {
    const el = track.current;
    const p = pill.current;
    if (!el || !p) return;
    const place = () => {
      const b = el.querySelector<HTMLElement>('[aria-selected="true"]');
      if (!b) {
        p.style.opacity = "0";
        return;
      }
      // The first placement must not slide in from the corner.
      if (!placed.current) p.style.transition = "none";
      p.style.width = `${b.offsetWidth}px`;
      p.style.height = `${b.offsetHeight}px`;
      p.style.transform = `translate(${b.offsetLeft}px, ${b.offsetTop}px)`;
      p.style.opacity = "1";
      if (!placed.current) {
        void p.offsetWidth; // apply the position before transitions come back
        p.style.transition = "";
        placed.current = true;
      }
    };
    place();
    const ro = new ResizeObserver(place);
    ro.observe(el);
    document.fonts?.ready.then(place).catch(() => {});
    return () => ro.disconnect();
  }, [active, key]);

  return (
    <div ref={track} data-tabbar role="tablist" className="relative flex gap-1 flex-wrap mb-6 rounded-2xl p-1 w-fit max-w-full bg-inset-2 border border-line shadow-[inset_0_1px_2px_rgba(44, 46, 58,0.08)]">
      <span ref={pill} aria-hidden className="tab-pill btn-primary absolute left-0 top-0 rounded-xl pointer-events-none" style={{ opacity: 0 }} />
      {tabs.map((t) => {
        const Icon: LucideIcon | undefined = icons?.[t];
        return (
          <button
            key={t}
            role="tab"
            aria-selected={active === t}
            onClick={() => onChange(t)}
            className={`px-3.5 py-1.5 rounded-xl text-sm font-medium inline-flex items-center gap-2 ${active === t ? "text-white" : "text-slate-400"}`}
          >
            {Icon && <Icon size={15} className="flex-shrink-0" />}
            {t}
          </button>
        );
      })}
    </div>
  );
};
