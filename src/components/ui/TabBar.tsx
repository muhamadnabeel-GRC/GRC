interface TabBarProps<T extends string> {
  tabs: readonly T[];
  active: T;
  onChange: (tab: T) => void;
}

/** Dark glass pill tabs with a teal-glass active state. */
export const TabBar = <T extends string>({ tabs, active, onChange }: TabBarProps<T>) => (
  <div data-tabbar className="flex gap-1 flex-wrap mb-5 rounded-xl p-1 w-fit max-w-full bg-[rgba(10,30,34,0.6)] border border-[rgba(125,211,212,0.12)] shadow-[inset_0_1px_0_rgba(180,235,235,0.06)]">
    {tabs.map((t) => (
      <button
        key={t}
        onClick={() => onChange(t)}
        className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${active === t ? "bg-tab-active text-teal-300" : "text-slate-400 hover:text-slate-200"}`}
      >
        {t}
      </button>
    ))}
  </div>
);
