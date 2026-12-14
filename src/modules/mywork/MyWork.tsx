// @ts-nocheck
import { useState } from "react";
import { AlertTriangle, ArrowRight, Flag, ListChecks } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { SectionTitle } from "@/components/ui/SectionTitle";
import { Stat } from "@/components/ui/Stat";
import { buildMyWork } from "@/lib/mywork";
import { useGrc } from "@/store/grc";
import { BandEmpty, CardBand } from "@/components/ui/CardBand";

export const MyWork = ({ role, deptScope, navigate }) => {
  const [tab, setTab] = useState("All");
  const drafts = useGrc(s => s.policyDrafts);
  const items = buildMyWork(role, deptScope, drafts);
  const kinds = ["All", ...Array.from(new Set(items.map(i => i.kind)))];
  const shown = items.filter(i => tab === "All" || i.kind === tab);
  const sevDot = { high: "#cb6765", med: "#d67e4a", low: "#d5a34a" };
  const late = (i) => i.status === "Overdue" || i.status === "Breach";
  const counts = { late: items.filter(late).length, high: items.filter(i => !late(i) && i.sev === "high").length, total: items.length };
  const groups = [
    { title: "Overdue or over a limit", hint: "Past the due date, or a risk indicator has crossed its limit. Do these first.", tone: "danger", icon: AlertTriangle, rows: shown.filter(late), empty: "Nothing is overdue." },
    { title: "High priority, still on time", hint: "Serious items that are still within their date.", tone: "attention", icon: Flag, rows: shown.filter(i => !late(i) && i.sev === "high"), empty: "Nothing else is marked high priority." },
    { title: "Open and on track", hint: "Everything else assigned to you, soonest first.", tone: "progress", icon: ListChecks, rows: shown.filter(i => !late(i) && i.sev !== "high"), empty: "Nothing else is open." },
  ];
  return (
    <div>
      <SectionTitle icon={ListChecks} title="My Work" sub="Everything assigned to you across risk, continuity, security, compliance and actions — one queue, grouped by how urgent it is." />
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-5">
        <Stat label="Open items" value={counts.total} tone="#2e736c" />
        <Stat label="Overdue or over a limit" value={counts.late} tone={counts.late ? "#a2433e" : "#8a94ab"} />
        <Stat label="High priority, still on time" value={counts.high} tone={counts.high ? "#a3532b" : "#8a94ab"} />
        <Stat label="Open and on track" value={counts.total - counts.late - counts.high} />
      </div>
      <div className="flex flex-wrap gap-2 mb-4">
        {kinds.map(k => <button key={k} onClick={() => setTab(k)} className={`text-xs rounded-full px-3 py-1.5 font-medium transition-colors ${tab === k ? "bg-teal-700 text-white" : "bg-slate-800 border border-slate-700 text-slate-300 hover:border-teal-400"}`}>{k}{k !== "All" && <span className="ml-1.5 opacity-70">{items.filter(i => i.kind === k).length}</span>}</button>)}
      </div>
      {shown.length === 0 && <Card className="p-8 text-center text-sm text-slate-400">Nothing in this queue. You're all caught up. ✓</Card>}
      <div className="space-y-4">
        {shown.length > 0 && groups.map((g) => (
        <Card key={g.title} className="p-5" >
        <CardBand title={g.title} hint={g.hint} icon={g.icon} tone={g.tone} count={g.rows.length} />
        {g.rows.length === 0 && <BandEmpty>{g.empty}</BandEmpty>}
        <div className="space-y-2" data-work-group={g.tone}>
        {g.rows.map((it, i) => (
          <button key={i} onClick={() => navigate(it.go)} className="list-row w-full text-left rounded-xl px-4 py-3 flex items-center gap-3.5">
            <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: sevDot[it.sev] }} />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2"><span className="text-xs font-medium text-slate-400 bg-inset-2 rounded px-1.5 py-0.5">{it.kind}</span><span className="font-mono text-xs text-slate-400">{it.id}</span></div>
              <div className="text-sm text-slate-100 font-medium mt-1 truncate">{it.title}</div>
              <div className="text-xs text-slate-500 truncate">{it.sub}</div>
            </div>
            <div className="text-right flex-shrink-0">
              <div className="text-xs text-slate-400">due {it.due}</div>
              <span className={`text-xs rounded-full px-2 py-0.5 font-medium ${it.status === "Overdue" || it.status === "Breach" ? "bg-rose-900 text-rose-300" : "bg-inset-2 text-slate-300"}`}>{it.status}</span>
            </div>
            <ArrowRight size={15} className="text-slate-300 flex-shrink-0" />
          </button>
        ))}
        </div>
        </Card>
        ))}
      </div>
    </div>
  );
};
