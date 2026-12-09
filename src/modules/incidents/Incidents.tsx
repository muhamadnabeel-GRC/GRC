// @ts-nocheck
import { AlertTriangle, Plus } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { SectionTitle } from "@/components/ui/SectionTitle";
import { INCIDENTS } from "@/data/actions";

/* ════════════════════════ INCIDENTS MODULE ════════════════════════ */
export const Incidents = ({ navigate, deptScope }) => {
  const incidents = INCIDENTS.filter(i => !deptScope || i.dept === deptScope);
  const lvl = (l) => l === 3 ? ["Gold · Crisis", "bg-rose-900 text-rose-300"] : l === 2 ? ["Silver · BCP-level", "bg-amber-900 text-amber-300"] : ["Bronze · SOP-managed", "bg-slate-700 text-slate-300"];
  return (
    <div>
      <SectionTitle icon={AlertTriangle} title="Incidents & Issues" sub="Bronze handled by SOPs · Silver may activate a BCP · Gold convenes the crisis team. Every closure feeds the risk register." />
      <div className="grid lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 space-y-3">
          {incidents.length === 0 && <Card className="p-5 text-sm text-slate-400">No incidents recorded for your department.</Card>}
          {incidents.map(i => {
            const [label, cls] = lvl(i.level);
            return (
              <Card key={i.id} className="p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-mono text-xs text-slate-400">{i.id}</span>
                    <span className="font-medium text-slate-100 text-sm truncate">{i.title}</span>
                  </div>
                  <span className={`text-xs rounded-full px-2 py-0.5 font-medium ${cls}`}>{label}</span>
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-1 mt-2 text-xs text-slate-500">
                  <span>{i.type}</span><span>{i.dept}</span><span>{i.date}</span><span>owner {i.owner}</span>
                  <span className={`font-medium ${i.status === "Closed" ? "text-slate-400" : "text-amber-300"}`}>{i.status}</span>
                </div>
                <div className="flex flex-wrap gap-1.5 mt-2.5">
                  <button onClick={() => navigate({ module: "Enterprise Risk", tab: "Risk Register" })} className="text-xs bg-teal-900 text-teal-300 rounded-full px-2 py-0.5 hover:bg-teal-900">linked risk {i.risk}</button>
                  {i.bcp && <span className="text-xs bg-cyan-900 text-cyan-300 rounded-full px-2 py-0.5">BCP activated</span>}
                  {i.rca && <span className="text-xs bg-violet-900 text-violet-300 rounded-full px-2 py-0.5">RCA required</span>}
                </div>
              </Card>
            );
          })}
        </div>
        <Card className="p-5 h-fit">
          <div className="font-semibold text-slate-100 text-sm mb-3">Escalation chain</div>
          {["Incident", "Issue", "Risk (register update)", "BCP activation", "Crisis", "Lessons learned", "Corrective action", "Risk register update"].map((s, i, arr) => (
            <div key={s} className="flex gap-3 relative">
              <div className="flex flex-col items-center"><div className="w-2.5 h-2.5 rounded-full bg-teal-700 mt-1.5" />{i < arr.length - 1 && <div className="w-px flex-1 bg-slate-600" />}</div>
              <div className="text-sm text-slate-300 pb-4">{s}</div>
            </div>
          ))}
          <button className="w-full bg-gradient-to-b from-teal-500 to-teal-700 hover:from-teal-400 hover:to-teal-600 shadow-md text-white rounded-xl py-2.5 text-sm font-semibold transition-colors flex items-center justify-center gap-2"><Plus size={14} /> Report an incident</button>
          <p className="text-xs text-slate-400 mt-2">The form captures impact across financial, operational, reputational, legal, InfoSec and continuity dimensions, plus immediate action and escalation needs.</p>
        </Card>
      </div>
    </div>
  );
};
