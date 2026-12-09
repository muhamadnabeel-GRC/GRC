// @ts-nocheck

export const TabBar = ({ tabs, active, onChange }) => (
  <div data-tabbar className="flex gap-1 flex-wrap mb-5 rounded-xl p-1 w-fit max-w-full" style={{ background: "rgba(10,30,34,0.6)", border: "1px solid rgba(125,211,212,0.12)", boxShadow: "inset 0 1px 0 rgba(180,235,235,0.06)" }}>
    {tabs.map(t => (
      <button key={t} onClick={() => onChange(t)}
        className="px-3 py-1.5 rounded-lg text-sm font-medium transition-colors"
        style={active === t ? { background: "rgba(45,212,191,0.16)", color: "#5eead4" } : { color: "#94a3b8" }}>
        {t}
      </button>
    ))}
  </div>
);
