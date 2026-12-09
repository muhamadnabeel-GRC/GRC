// @ts-nocheck
import { useState } from "react";
import { ArrowRight, ListChecks } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { SectionTitle } from "@/components/ui/SectionTitle";
import { Stat } from "@/components/ui/Stat";
import { buildMyWork } from "@/lib/mywork";
import { useGrc } from "@/store/grc";

export const MyWork = ({ role, deptScope, navigate }) => {
  const [tab, setTab] = useState("All");
  const drafts = useGrc(s => s.policyDrafts);
  const items = buildMyWork(role, deptScope, drafts);
  const kinds = ["All", ...Array.from(new Set(items.map(i => i.kind)))];
  const shown = items.filter(i => tab === "All" || i.kind === tab);
  const sevDot = { high: "#f87171", med: "#fb923c", low: "#fbbf24" };
  const counts = { high: items.filter(i => i.sev === "high").length, total: items.length };
  return (
    <div>
      <SectionTitle icon={ListChecks} title="My Work" sub="Everything assigned to you across risk, continuity, security, compliance and actions — one prioritized queue, highest-severity first. No more hunting across modules." />
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-5">
        <Stat label="Open items" value={counts.total} tone="#2dd4bf" />
        <Stat label="High priority" value={counts.high} tone={counts.high ? "#f87171" : "#94a3b8"} />
        <Stat label="Overdue" value={items.filter(i => i.status === "Overdue").length} tone={items.filter(i => i.status === "Overdue").length ? "#f87171" : "#94a3b8"} />
        <Stat label="Categories" value={kinds.length - 1} />
      </div>
      <div className="flex flex-wrap gap-2 mb-4">
        {kinds.map(k => <button key={k} onClick={() => setTab(k)} className={`text-xs rounded-full px-3 py-1.5 font-medium transition-colors ${tab === k ? "bg-teal-700 text-white" : "bg-slate-800 border border-slate-700 text-slate-300 hover:border-teal-400"}`}>{k}{k !== "All" && <span className="ml-1.5 opacity-70">{items.filter(i => i.kind === k).length}</span>}</button>)}
      </div>
      {shown.length === 0 && <Card className="p-8 text-center text-sm text-slate-400">Nothing in this queue. You're all caught up. ✓</Card>}
      <div className="space-y-2">
        {shown.map((it, i) => (
          <button key={i} onClick={() => navigate(it.go)} className="w-full text-left bg-slate-800 border border-slate-700 rounded-2xl px-4 py-3 hover:border-teal-400 hover:shadow-sm transition-all flex items-center gap-3.5">
            <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: sevDot[it.sev] }} />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2"><span className="text-xs font-medium text-slate-400 bg-slate-700 rounded px-1.5 py-0.5">{it.kind}</span><span className="font-mono text-xs text-slate-400">{it.id}</span></div>
              <div className="text-sm text-slate-100 font-medium mt-1 truncate">{it.title}</div>
              <div className="text-xs text-slate-500 truncate">{it.sub}</div>
            </div>
            <div className="text-right flex-shrink-0">
              <div className="text-xs text-slate-400">due {it.due}</div>
              <span className={`text-xs rounded-full px-2 py-0.5 font-medium ${it.status === "Overdue" || it.status === "Breach" ? "bg-rose-900 text-rose-300" : "bg-slate-700 text-slate-300"}`}>{it.status}</span>
            </div>
            <ArrowRight size={15} className="text-slate-300 flex-shrink-0" />
          </button>
        ))}
      </div>
    </div>
  );
};
