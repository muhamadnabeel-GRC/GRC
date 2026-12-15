// @ts-nocheck
import { useState } from "react";
import { AlertTriangle, ChevronRight, Clock, Network } from "lucide-react";
import { GOVERNANCE } from "@/data/org";

/* ════════════════════════ GOVERNANCE RAIL ════════════════════════ */
const GovernanceRail = ({ open, setOpen, goTo }) => {
  const [hover, setHover] = useState(null);
  return (
    <div className={`flex-shrink-0 border-l border-slate-700 bg-slate-800 transition-all duration-300 ${open ? "w-80" : "w-12"} relative`}>
      <button onClick={() => setOpen(!open)} className="absolute top-4 left-0 -translate-x-1/2 z-10 bg-slate-800 border border-slate-700 rounded-full p-1.5 hover:border-teal-400 transition-colors shadow-sm">
        {open ? <ChevronRight size={14} /> : <Network size={14} className="text-teal-300" />}
      </button>
      {open ? (
        <div className="h-full overflow-y-auto p-4 pt-5">
          <div className="flex items-center gap-2 mb-1">
            <Network size={16} className="text-teal-300" />
            <h3 className="font-semibold text-slate-100 text-sm">Governance & Accountability</h3>
          </div>
          <p className="text-xs text-slate-500 mb-4">The roles of the governance structure and what each one approves. The counts are sample data. Hover a role for its card.</p>
          <div className="space-y-1.5">
            {GOVERNANCE.map(g => (
              <div key={g.id} className="relative" onMouseEnter={() => setHover(g.id)} onMouseLeave={() => setHover(null)}>
                <div className="flex items-center gap-2 rounded-xl border border-slate-700 px-3 py-2 hover:border-teal-400 hover:bg-teal-900 transition-colors cursor-default"
                  style={{ marginLeft: g.level * 10 }}>
                  <div className="w-7 h-7 rounded-full bg-inset-2 flex items-center justify-center text-xs font-semibold text-teal-300 flex-shrink-0">
                    {g.person.name.split(" ").map(w => w[0]).slice(0, 2).join("")}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-slate-100 truncate">{g.role}</div>
                    <div className="text-xs text-slate-500 truncate">{g.person.name}</div>
                  </div>
                  {(g.pending > 0 || g.overdue > 0) && (
                    <div className="flex gap-1 flex-shrink-0">
                      {g.pending > 0 && <span title={`${g.pending} pending approvals (sample)`} className="text-xs bg-amber-900 text-amber-300 rounded-full px-1.5 font-semibold">{g.pending} pending</span>}
                      {g.overdue > 0 && <span title={`${g.overdue} overdue approvals (sample)`} className="text-xs bg-rose-900 text-rose-300 rounded-full px-1.5 font-semibold">{g.overdue} overdue</span>}
                    </div>
                  )}
                </div>
                {hover === g.id && (
                  <div className="absolute right-full top-0 mr-2 w-72 bg-slate-800 rounded-2xl border border-slate-700 shadow-xl p-4 z-30">
                    <div className="font-semibold text-sm text-slate-100">{g.person.name}</div>
                    <div className="text-xs text-slate-500 mb-2">{g.person.title} · {g.role}</div>
                    {g.approves.length > 0 && <>
                      <div className="text-xs font-semibold text-slate-300 mt-2 mb-1">Approval authority (sample)</div>
                      <div className="flex flex-wrap gap-1">{g.approves.map(a => <span key={a} className="text-xs bg-inset-2 text-slate-300 rounded-full px-2 py-0.5">{a}</span>)}</div>
                    </>}
                    <div className="grid grid-cols-4 gap-1 mt-3 text-center">
                      {[["Risks", g.owns.risks], ["Controls", g.owns.controls], ["Assets", g.owns.assets], ["Plans", g.owns.plans]].map(([k, v]) => (
                        <div key={k} className="bg-inset-2 rounded-lg py-1.5">
                          <div className="text-sm font-semibold text-slate-100">{v}</div>
                          <div className="text-xs text-slate-400">{k}</div>
                        </div>
                      ))}
                    </div>
                    <div className="flex gap-2 mt-3 text-xs">
                      <span className="flex items-center gap-1 text-amber-300"><Clock size={12} /> {g.pending} pending approvals (sample)</span>
                      <span className="flex items-center gap-1 text-rose-300"><AlertTriangle size={12} /> {g.overdue} overdue approvals (sample)</span>
                    </div>
                    <button onClick={() => goTo("Administration")} className="mt-3 w-full text-xs font-medium text-teal-300 bg-teal-900 hover:bg-teal-900 rounded-lg py-1.5 transition-colors">See who approves what</button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-center pt-14 gap-3">
          <span className="text-xs text-slate-400" style={{ writingMode: "vertical-rl" }}>Governance structure</span>
        </div>
      )}
    </div>
  );
};
