interface TabBarProps<T extends string> {
  tabs: readonly T[];
  active: T;
  onChange: (tab: T) => void;
}

/**
 * Segmented control. The track is a tinted well and the selected tab is a solid
 * navy pill, so tabs never look like the white form cards underneath them.
 */
export const TabBar = <T extends string>({ tabs, active, onChange }: TabBarProps<T>) => (
  <div data-tabbar role="tablist" className="flex gap-1 flex-wrap mb-6 rounded-2xl p-1 w-fit max-w-full bg-inset-2 border border-line shadow-[inset_0_1px_2px_rgba(40,52,90,0.08)]">
    {tabs.map((t) => (
      <button
        key={t}
        role="tab"
        aria-selected={active === t}
        onClick={() => onChange(t)}
        className={`px-3.5 py-1.5 rounded-xl text-sm font-medium ${active === t ? "btn-primary" : "text-slate-400 hover:text-slate-100 hover:bg-white/70"}`}
      >
        {t}
      </button>
    ))}
  </div>
);
