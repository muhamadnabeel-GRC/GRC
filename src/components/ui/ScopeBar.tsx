// @ts-nocheck
import { Lock } from "lucide-react";
import { DEPTS } from "@/data/org";

/* ════════════════════════ DASHBOARD (tabbed, scope-aware) ════════════════════════ */

export const ScopeBar = ({ isMaster, drill, setDrill, dept }) => (
  <div className="flex items-center gap-2 mb-4 flex-wrap">
    {isMaster ? (
      <>
        <span className="text-xs text-slate-400 font-medium uppercase tracking-wide">Drill down</span>
        <select value={drill} onChange={e => setDrill(e.target.value)}
          className="text-sm border border-slate-700 rounded-xl px-3 py-1.5 bg-slate-800 text-slate-200 font-medium focus:outline-none focus:border-teal-400">
          <option>All departments</option>
          {DEPTS.map(d => <option key={d}>{d}</option>)}
        </select>
        {drill !== "All departments" && <button onClick={() => setDrill("All departments")} className="text-xs text-teal-300 font-medium hover:underline">← back to organization view</button>}
      </>
    ) : (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium bg-teal-900 text-teal-300 rounded-full px-3 py-1.5">
        <Lock size={11} /> Scoped to {dept} — you see your department's records plus risks shared with it
      </span>
    )}
  </div>
);
