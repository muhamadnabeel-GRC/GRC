// @ts-nocheck
import { useState } from "react";
import { Building2, FileText, GitBranch, Search, X } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { SectionTitle } from "@/components/ui/SectionTitle";
import { useGrc } from "@/store/grc";
import { toast } from "@/lib/toast";
import { ACT_CAT_STYLE } from "@/styles/theme";

export const ActivityLog = ({ deptScope }) => {
  const ACTIVITY = useGrc(s => s.activity);
  const [q, setQ] = useState("");
  const [fDept, setFDept] = useState(deptScope || "All");
  const [fModule, setFModule] = useState("All");
  const [fCat, setFCat] = useState("All");
  const [fFrom, setFFrom] = useState("");
  const [fTo, setFTo] = useState("");
  const depts = ["All", ...Array.from(new Set(ACTIVITY.map(a => a.dept)))];
  const modules = ["All", ...Array.from(new Set(ACTIVITY.map(a => a.module)))];
  const cats = ["All", ...Array.from(new Set(ACTIVITY.map(a => a.category)))];
  const ql = q.toLowerCase().trim();
  const base = ACTIVITY.filter(a => !deptScope || a.dept === deptScope);
  const rows = base.filter(a =>
    (fDept === "All" || a.dept === fDept) &&
    (fModule === "All" || a.module === fModule) &&
    (fCat === "All" || a.category === fCat) &&
    (!fFrom || a.ts.slice(0, 10) >= fFrom) &&
    (!fTo || a.ts.slice(0, 10) <= fTo) &&
    (!ql || [a.actor, a.role, a.object, a.detail, a.action, a.module, a.dept, a.category].join(" ").toLowerCase().includes(ql))
  );
  // group by calendar date
  const groups = rows.reduce((m, a) => { const d = a.ts.slice(0, 10); (m[d] = m[d] || []).push(a); return m; }, {});
  const dayLabel = (d) => new Date(d + "T00:00").toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric" });
  const fmtTime = (ts) => ts.slice(11, 16);
  const reset = () => { setQ(""); setFDept(deptScope || "All"); setFModule("All"); setFCat("All"); setFFrom(""); setFTo(""); };
  const active = (fDept !== (deptScope || "All")) || fModule !== "All" || fCat !== "All" || fFrom || fTo || ql;

  return (
    <div>
      <SectionTitle icon={GitBranch} title="Activity & Audit Trail" sub="An append-only record of who did what, when — the evidence backbone for audits and board assurance. Filter by department, module, category and date, or search across every entry." />

      <Card className="p-4 mb-4">
        <div className="flex items-center gap-2 bg-inset-2 rounded-xl px-3 py-2 mb-3">
          <Search size={15} className="text-slate-400" />
          <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search people, records, actions, details…" className="flex-1 bg-transparent text-sm focus:outline-none text-slate-200" />
          {q && <button onClick={() => setQ("")} className="text-slate-400 hover:text-slate-300"><X size={14} /></button>}
        </div>
        <div className="grid md:grid-cols-5 gap-2.5">
          <div><label className="text-xs font-medium text-slate-500">Department</label>
            <select value={fDept} onChange={e => setFDept(e.target.value)} disabled={!!deptScope} className="mt-1 w-full rounded-lg border border-slate-700 px-2.5 py-1.5 text-sm bg-slate-800 disabled:bg-inset-2">{depts.map(d => <option key={d}>{d}</option>)}</select></div>
          <div><label className="text-xs font-medium text-slate-500">Module</label>
            <select value={fModule} onChange={e => setFModule(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-700 px-2.5 py-1.5 text-sm bg-slate-800">{modules.map(d => <option key={d}>{d}</option>)}</select></div>
          <div><label className="text-xs font-medium text-slate-500">Category</label>
            <select value={fCat} onChange={e => setFCat(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-700 px-2.5 py-1.5 text-sm bg-slate-800">{cats.map(d => <option key={d}>{d}</option>)}</select></div>
          <div><label className="text-xs font-medium text-slate-500">From date</label>
            <input type="date" value={fFrom} onChange={e => setFFrom(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-700 px-2.5 py-1.5 text-sm bg-slate-800" /></div>
          <div><label className="text-xs font-medium text-slate-500">To date</label>
            <input type="date" value={fTo} onChange={e => setFTo(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-700 px-2.5 py-1.5 text-sm bg-slate-800" /></div>
        </div>
        <div className="flex items-center justify-between mt-3">
          <div className="flex flex-wrap gap-1.5">
            {Object.keys(ACT_CAT_STYLE).map(c => { const [col] = ACT_CAT_STYLE[c]; return (
              <button key={c} onClick={() => setFCat(fCat === c ? "All" : c)} className="text-xs rounded-full px-2 py-0.5 font-medium transition-opacity" style={{ background: col + (fCat === c ? "" : "18"), color: fCat === c ? "#fff" : col }}>{c}</button>
            ); })}
          </div>
          {active && <button onClick={reset} className="text-xs font-medium text-teal-300 hover:underline whitespace-nowrap">Clear filters</button>}
        </div>
      </Card>

      <div className="flex items-center justify-between mb-2 px-1">
        <span className="text-xs text-slate-400">{rows.length} of {base.length} entries</span>
        <button onClick={() => toast("Evidence pack exported (demo) — signed PDF of the filtered trail", "success")} className="text-xs font-medium text-teal-300 hover:underline flex items-center gap-1"><FileText size={12} /> Export evidence pack</button>
      </div>

      {rows.length === 0 && <Card className="p-8 text-center text-sm text-slate-400">No activity matches these filters.</Card>}

      <div className="space-y-4">
        {Object.keys(groups).sort((a, b) => b.localeCompare(a)).map(day => (
          <div key={day}>
            <div className="flex items-center gap-2 mb-2">
              <div className="text-xs font-semibold text-slate-500 uppercase tracking-wide">{dayLabel(day)}</div>
              <div className="flex-1 h-px bg-inset-2" />
              <div className="text-xs text-slate-400">{groups[day].length} {groups[day].length === 1 ? "event" : "events"}</div>
            </div>
            <Card className="p-2">
              {groups[day].map((a, i) => { const [c, Icon] = ACT_CAT_STYLE[a.category] || ACT_CAT_STYLE["Configuration"]; return (
                <div key={i} className="flex gap-3 px-3 py-3 border-b border-line last:border-0">
                  <div className="flex flex-col items-center flex-shrink-0">
                    <div className="w-8 h-8 rounded-full flex items-center justify-center" style={{ background: c + "18" }}><Icon size={14} style={{ color: c }} /></div>
                    <div className="text-xs text-slate-400 mt-1 tabular-nums">{fmtTime(a.ts)}</div>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-semibold text-slate-100">{a.actor}</span>
                      <span className="text-xs text-slate-400">{a.role}</span>
                      <span className="text-xs rounded-full px-1.5 py-0.5 font-medium" style={{ background: c + "18", color: c }}>{a.category}</span>
                    </div>
                    <div className="text-sm text-slate-300 mt-0.5">{a.action} <span className="font-mono text-xs bg-inset-2 rounded px-1.5 py-0.5 text-slate-300">{a.object}</span> — {a.detail}</div>
                    <div className="text-xs text-slate-400 mt-0.5 flex items-center gap-2"><span className="inline-flex items-center gap-1"><Building2 size={11} /> {a.dept}</span><span>·</span><span>{a.module}</span></div>
                  </div>
                </div>
              ); })}
            </Card>
          </div>
        ))}
      </div>
      <p className="text-xs text-slate-400 mt-4">In production this log is append-only and exportable as a signed evidence pack per record, per standard, department, or date range.</p>
    </div>
  );
};
