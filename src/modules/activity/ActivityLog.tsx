"use client";
import { useMemo, useState } from "react";
import { Building2, CalendarDays, CircleDot, Download, GitBranch, Lock, Search, X } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { CardBand } from "@/components/ui/CardBand";
import { SectionTitle } from "@/components/ui/SectionTitle";
import { activityCsv } from "@/lib/assurance";
import { toast } from "@/lib/toast";
import { downloadCsv } from "@/modules/reports/download";
import { useGrc } from "@/store/grc";
import { ACT_CAT_STYLE } from "@/styles/theme";
import type { ActivityEntry } from "@/types/domain";

/** Colour for a category that has no style of its own yet. */
const FALLBACK_COLOR = "#5d6478";
const styleOf = (category: string) => {
  const s = ACT_CAT_STYLE[category];
  return { color: s?.[0] ?? FALLBACK_COLOR, Icon: s?.[1] ?? CircleDot };
};
const uniq = (xs: string[]) => Array.from(new Set(xs.filter(Boolean))).sort((a, b) => a.localeCompare(b));
const fieldCls = "mt-1 w-full rounded-lg border border-slate-700 px-2.5 py-1.5 text-sm bg-slate-800 disabled:bg-inset-2";

export const ActivityLog = ({ deptScope }: { deptScope: string | null }) => {
  const activity = useGrc((s) => s.activity);
  const [q, setQ] = useState("");
  const [fDept, setFDept] = useState(deptScope || "All");
  const [fModule, setFModule] = useState("All");
  const [fCat, setFCat] = useState("All");
  const [fFrom, setFFrom] = useState("");
  const [fTo, setFTo] = useState("");

  // A department sees its own entries; the filters offer only what those entries contain.
  const base = useMemo(() => activity.filter((a) => !deptScope || a.dept === deptScope), [activity, deptScope]);
  const depts = useMemo(() => uniq(base.map((a) => a.dept)), [base]);
  const modules = useMemo(() => uniq(base.map((a) => a.module)), [base]);
  const cats = useMemo(() => uniq(base.map((a) => a.category)), [base]);
  const countOf = (c: string) => base.filter((a) => a.category === c).length;

  const ql = q.toLowerCase().trim();
  const rows = base.filter((a) =>
    (fDept === "All" || a.dept === fDept) &&
    (fModule === "All" || a.module === fModule) &&
    (fCat === "All" || a.category === fCat) &&
    (!fFrom || a.ts.slice(0, 10) >= fFrom) &&
    (!fTo || a.ts.slice(0, 10) <= fTo) &&
    (!ql || [a.actor, a.role, a.object, a.detail, a.action, a.module, a.dept, a.category].join(" ").toLowerCase().includes(ql)),
  );
  const groups = rows.reduce<Record<string, ActivityEntry[]>>((m, a) => { const d = a.ts.slice(0, 10); (m[d] = m[d] || []).push(a); return m; }, {});
  const dayLabel = (d: string) => new Date(d + "T00:00").toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric" });
  const reset = () => { setQ(""); setFDept(deptScope || "All"); setFModule("All"); setFCat("All"); setFFrom(""); setFTo(""); };
  const filtered = fDept !== (deptScope || "All") || fModule !== "All" || fCat !== "All" || !!fFrom || !!fTo || !!ql;

  const exportCsv = () => {
    if (!rows.length) return toast("There is nothing to export: no entry matches these filters.", "info");
    const today = new Date().toISOString().slice(0, 10);
    downloadCsv(`activity-log-${today}.csv`, activityCsv(rows));
    toast(`${rows.length} ${rows.length === 1 ? "entry" : "entries"} downloaded${filtered ? " (the filtered list)" : ""}.`, "success");
  };

  return (
    <div>
      <SectionTitle icon={GitBranch} title="Activity & Audit Trail" sub="A record of who did what, and when: approvals, assessments, rule changes, corrective actions and incidents are written here as they happen." />
      <div className="rounded-xl border border-line bg-inset px-4 py-2.5 text-sm text-slate-300 flex items-start gap-2.5 mb-4" data-log-readonly>
        <Lock size={15} className="text-slate-400 flex-shrink-0 mt-0.5" />
        <span>Entries cannot be edited or deleted. There is no screen or button that changes one: an entry is only ever added. The log is kept in this browser with the other records of the prototype.</span>
      </div>

      <Card className="p-5 mb-4">
        <CardBand icon={Search} title="Find an entry" hint={`Showing ${rows.length} of ${base.length} entries`}
          right={<button onClick={exportCsv} data-export="activity" className="inline-flex items-center gap-1.5 text-xs font-semibold rounded-full border border-line bg-white px-3 py-1.5 text-slate-100 hover:border-slate-500 transition-colors"><Download size={12} /> Download {filtered ? "these entries" : "all entries"} (CSV)</button>} />
        <div className="flex items-center gap-2 glass-field rounded-xl px-3 py-2 mb-3">
          <Search size={15} className="text-slate-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search people, records, actions, details…" aria-label="Search the activity log" className="flex-1 bg-transparent text-sm focus:outline-none text-slate-200" />
          {q && <button onClick={() => setQ("")} aria-label="Clear search" className="text-slate-400 hover:text-slate-300"><X size={14} /></button>}
        </div>
        <div className="grid md:grid-cols-5 gap-2.5">
          <div><label className="text-xs font-medium text-slate-500" htmlFor="act-dept">Department</label>
            <select id="act-dept" value={fDept} onChange={(e) => setFDept(e.target.value)} disabled={!!deptScope} className={fieldCls}>{!deptScope && <option>All</option>}{(deptScope ? [deptScope] : depts).map((d) => <option key={d}>{d}</option>)}</select></div>
          <div><label className="text-xs font-medium text-slate-500" htmlFor="act-module">Module</label>
            <select id="act-module" value={fModule} onChange={(e) => setFModule(e.target.value)} className={fieldCls}><option>All</option>{modules.map((d) => <option key={d}>{d}</option>)}</select></div>
          <div><label className="text-xs font-medium text-slate-500" htmlFor="act-cat">Category</label>
            <select id="act-cat" value={fCat} onChange={(e) => setFCat(e.target.value)} className={fieldCls}><option>All</option>{cats.map((d) => <option key={d}>{d}</option>)}</select></div>
          <div><label className="text-xs font-medium text-slate-500" htmlFor="act-from">From date</label>
            <input id="act-from" type="date" value={fFrom} onChange={(e) => setFFrom(e.target.value)} className={fieldCls} /></div>
          <div><label className="text-xs font-medium text-slate-500" htmlFor="act-to">To date</label>
            <input id="act-to" type="date" value={fTo} onChange={(e) => setFTo(e.target.value)} className={fieldCls} /></div>
        </div>
        <div className="flex items-start justify-between gap-3 mt-3">
          {/* One chip per category that actually has entries, with how many. */}
          <div className="flex flex-wrap gap-1.5" data-category-chips>
            {cats.map((c) => {
              const { color } = styleOf(c);
              const on = fCat === c;
              return (
                <button key={c} onClick={() => setFCat(on ? "All" : c)} aria-pressed={on} title={`${countOf(c)} ${countOf(c) === 1 ? "entry" : "entries"} in this category`}
                  className="text-xs rounded-full px-2 py-0.5 font-medium transition-opacity" style={{ background: on ? color : color + "18", color: on ? "#fff" : color }}>
                  {c} <span className="opacity-70 tabular-nums">{countOf(c)}</span>
                </button>
              );
            })}
          </div>
          {filtered && <button onClick={reset} className="text-xs font-medium text-teal-300 hover:underline whitespace-nowrap">Clear filters</button>}
        </div>
      </Card>

      {rows.length === 0 && <Card className="p-8 text-center text-sm text-slate-400">No entry matches these filters.</Card>}

      <div className="space-y-4">
        {Object.keys(groups).sort((a, b) => b.localeCompare(a)).map((day) => (
          <div key={day} data-day={day}>
            <Card className="overflow-hidden">
              <CardBand pad={0} flush icon={CalendarDays} title={dayLabel(day)} hint={groups[day].length === 1 ? "1 entry" : `${groups[day].length} entries`} />
              <div className="p-2">
                {groups[day].map((a, i) => {
                  const { color, Icon } = styleOf(a.category);
                  return (
                    <div key={a.id ?? `${a.ts}-${i}`} className="flex gap-3 px-3 py-3 border-b border-line last:border-0">
                      <div className="flex flex-col items-center flex-shrink-0">
                        <div className="w-8 h-8 rounded-full flex items-center justify-center" style={{ background: color + "18" }}><Icon size={14} style={{ color }} /></div>
                        <div className="text-xs text-slate-400 mt-1 tabular-nums">{a.ts.slice(11, 16)}</div>
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm font-semibold text-slate-100">{a.actor}</span>
                          <span className="text-xs text-slate-400">{a.role}</span>
                          <span className="text-xs rounded-full px-1.5 py-0.5 font-medium" style={{ background: color + "18", color }}>{a.category}</span>
                        </div>
                        <div className="text-sm text-slate-300 mt-0.5">{a.action} <span className="font-mono text-xs bg-inset-2 rounded px-1.5 py-0.5 text-slate-300">{a.object}</span> · {a.detail}</div>
                        <div className="text-xs text-slate-400 mt-0.5 flex items-center gap-2"><span className="inline-flex items-center gap-1"><Building2 size={11} /> {a.dept}</span><span>·</span><span>{a.module}</span></div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>
          </div>
        ))}
      </div>
    </div>
  );
};
