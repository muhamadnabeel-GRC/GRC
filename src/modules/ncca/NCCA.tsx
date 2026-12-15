// @ts-nocheck
import { useState } from "react";
import { CheckCircle2, PenLine, Plus, Wrench, X } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { SectionTitle } from "@/components/ui/SectionTitle";
import { ScoreTile } from "@/components/ui/ScoreTile";
import { MoreInfo } from "@/components/ui/InfoTip";
import { useGrc } from "@/store/grc";
import { riskVisible } from "@/lib/methodology";
import { toast } from "@/lib/toast";
import { SidePanelSurface } from "@/components/ui/SidePanel";
import { CardBand } from "@/components/ui/CardBand";

/* ════════════════════════ NCCA MODULE ════════════════════════ */
export const NCCA = ({ deptScope, risks }) => {
  const rows = useGrc(s => s.actions);
  const setRows = useGrc(s => s.setActions);
  const [edit, setEdit] = useState(null);          // action being edited (object) or "new"
  const [draft, setDraft] = useState(null);
  const visibleRiskIds = risks.filter(r => riskVisible(r, deptScope)).map(r => r.id);
  const acts = rows.filter(a => !deptScope || (a.risk && visibleRiskIds.includes(a.risk)));
  const STATUSES = ["Open", "In Progress", "Pending Validation", "Overdue", "Closed"];
  const PRIORITIES = ["Critical", "High", "Medium", "Low"];
  const SOURCES = ["Integration Finding", "Audit Finding", "Incident RCA", "BCP Test Finding", "Control Testing", "KRI Breach", "Compliance Gap", "Management Review"];
  const stTone = (s) => s === "Overdue" ? "bg-rose-900 text-rose-300" : s === "In Progress" ? "bg-amber-900 text-amber-300" : s === "Pending Validation" ? "bg-violet-900 text-violet-300" : s === "Closed" ? "bg-emerald-900 text-emerald-300" : "bg-inset-2 text-slate-300";
  const prTone = (p) => p === "Critical" ? "bg-rose-900 text-rose-300" : p === "High" ? "bg-orange-900 text-orange-300" : "bg-inset-2 text-slate-300";

  const openNew = () => { setDraft({ id: "CA-" + String(Math.floor(Math.random() * 900) + 100), source: "Audit Finding", desc: "", risk: "", owner: "", target: "", priority: "Medium", status: "Open", clause: "", note: "" }); setEdit("new"); };
  const openEdit = (a) => { setDraft({ ...a, note: a.note || "" }); setEdit(a.id); };
  const save = () => {
    if (edit === "new") { setRows(r => [draft, ...r]); toast(`${draft.id} created`, "success"); }
    else { setRows(r => r.map(x => x.id === edit ? draft : x)); toast(`${draft.id} updated`, "success"); }
    setEdit(null); setDraft(null);
  };
  const quickStatus = (a, s) => { setRows(r => r.map(x => x.id === a.id ? { ...x, status: s } : x)); toast(`${a.id} → ${s}`, "info"); };

  /* Every tile counts open actions only, so the four figures can be read against each other. */
  const open = acts.filter(a => a.status !== "Closed");
  const count = (f) => open.filter(f).length;
  const share = (n, of) => (of ? Math.round((n / of) * 100) : 0);
  const ofOpen = `of ${open.length} open ${open.length === 1 ? "action" : "actions"}`;

  return (
    <div>
      <SectionTitle icon={Wrench} title="Corrective Actions" sub="One tracker for every finding, whatever raised it: an audit, an incident, a continuity test, an indicator breach or a compliance gap."
        right={<button onClick={openNew} className="btn-primary text-white rounded-xl px-4 py-2 text-sm font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap"><Plus size={14} /> New finding / action</button>} />
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-4">
        <ScoreTile large label="Open actions" value={open.length} sub={`of ${acts.length} findings on record`} tone="#2e736c" pct={share(open.length, acts.length)} />
        <ScoreTile large label="Overdue" value={count(a => a.status === "Overdue")} sub={ofOpen} tone="#a2433e" pct={share(count(a => a.status === "Overdue"), open.length)} delay={90} />
        <ScoreTile large label="Critical priority" value={count(a => a.priority === "Critical")} sub={ofOpen} tone="#be6736" pct={share(count(a => a.priority === "Critical"), open.length)} delay={180} />
        <ScoreTile large label="Waiting for validation" value={count(a => a.status === "Pending Validation")} sub={ofOpen} tone="#2c6d81" pct={share(count(a => a.status === "Pending Validation"), open.length)} delay={270} />
      </div>

      <Card className="overflow-hidden">
        <CardBand pad={0} flush icon={Wrench} tone="attention" title="Findings and corrective actions" hint="One row per finding: where it came from, who owns the fix and when it is due." count={acts.length} />
        <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr className="text-left text-xs text-slate-500 border-b border-line">{["ID", "Source", "Finding / action", "Linked risk", "Clause", "Owner", "Target", "Priority", "Status", ""].map(h => <th key={h} className="px-4 py-2.5 font-medium whitespace-nowrap">{h}</th>)}</tr></thead>
          <tbody>
            {acts.map(a => (
              <tr key={a.id} className="border-b border-line last:border-0 hover:bg-inset">
                <td className="px-4 py-3 font-mono text-xs text-slate-400">{a.id}</td>
                <td className="px-4 py-3"><span className="text-xs bg-inset-2 rounded-full px-2 py-0.5 text-slate-300 whitespace-nowrap">{a.source}</span></td>
                <td className="px-4 py-3 text-slate-200 max-w-sm">{a.desc}{a.note && <div className="text-xs text-slate-400 mt-0.5">Note: {a.note}</div>}</td>
                <td className="px-4 py-3 text-xs text-teal-300 font-medium">{a.risk || "—"}</td>
                <td className="px-4 py-3 text-xs text-violet-300 whitespace-nowrap">{a.clause}</td>
                <td className="px-4 py-3 text-slate-500 whitespace-nowrap">{a.owner}</td>
                <td className="px-4 py-3 text-xs text-slate-500">{a.target}</td>
                <td className="px-4 py-3"><span className={`text-xs rounded-full px-2 py-0.5 font-medium ${prTone(a.priority)}`}>{a.priority}</span></td>
                <td className="px-4 py-3">
                  <select value={a.status} onChange={e => quickStatus(a, e.target.value)} className={`text-xs rounded-full pl-2 pr-1 py-0.5 font-medium border-0 cursor-pointer focus:outline-none ${stTone(a.status)}`}>
                    {STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
                  </select>
                </td>
                <td className="px-4 py-3 text-right"><button onClick={() => openEdit(a)} className="text-xs font-medium text-teal-300 hover:underline flex items-center gap-1"><PenLine size={12} /> Edit</button></td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
        <div className="px-4 py-3 border-t border-line">
          <MoreInfo label="How this tracker works">
            Change a status straight from the list, or use Edit to revise the finding, owner or target date and to add closure evidence. Overdue items are escalated up the governance structure.
            Closing an action sends it for independent validation first, and its effectiveness is reviewed again after 90 days.
          </MoreInfo>
        </div>
      </Card>

      {edit && draft && (
        <div className="fixed inset-0 z-50 flex justify-end" onClick={() => setEdit(null)}>
          <div className="absolute inset-0 bg-[rgba(27,34,54,0.34)] backdrop-blur-[3px]" />
          <SidePanelSurface width="max-w-lg" className="bg-slate-800 p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-slate-100">{edit === "new" ? "New finding / action" : `Update ${draft.id}`}</h3>
              <button onClick={() => setEdit(null)} className="text-slate-400 hover:text-slate-200"><X size={18} /></button>
            </div>
            <div className="space-y-3">
              <div><label className="text-xs font-medium text-slate-500">Finding / corrective action</label><textarea value={draft.desc} onChange={e => setDraft(d => ({ ...d, desc: e.target.value }))} rows={2} className="mt-1 w-full rounded-xl border border-slate-700 px-3 py-2 text-sm focus:outline-none focus:border-teal-400" /></div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="text-xs font-medium text-slate-500">Source</label><select value={draft.source} onChange={e => setDraft(d => ({ ...d, source: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-2.5 py-2 text-sm bg-slate-800">{SOURCES.map(s => <option key={s}>{s}</option>)}</select></div>
                <div><label className="text-xs font-medium text-slate-500">Linked risk</label><select value={draft.risk || ""} onChange={e => setDraft(d => ({ ...d, risk: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-2.5 py-2 text-sm bg-slate-800"><option value="">— none —</option>{risks.map(r => <option key={r.id} value={r.id}>{r.id}</option>)}</select></div>
                <div><label className="text-xs font-medium text-slate-500">Owner</label><input value={draft.owner} onChange={e => setDraft(d => ({ ...d, owner: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-3 py-2 text-sm" /></div>
                <div><label className="text-xs font-medium text-slate-500">Standard clause</label><input value={draft.clause} onChange={e => setDraft(d => ({ ...d, clause: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-3 py-2 text-sm" placeholder="e.g. ISO 27001 · A.8.8" /></div>
                <div><label className="text-xs font-medium text-slate-500">Target date</label><input type="date" value={draft.target} onChange={e => setDraft(d => ({ ...d, target: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-3 py-2 text-sm" /></div>
                <div><label className="text-xs font-medium text-slate-500">Priority</label><select value={draft.priority} onChange={e => setDraft(d => ({ ...d, priority: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-2.5 py-2 text-sm bg-slate-800">{PRIORITIES.map(p => <option key={p}>{p}</option>)}</select></div>
                <div><label className="text-xs font-medium text-slate-500">Status</label><select value={draft.status} onChange={e => setDraft(d => ({ ...d, status: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-2.5 py-2 text-sm bg-slate-800">{STATUSES.map(s => <option key={s}>{s}</option>)}</select></div>
              </div>
              <div><label className="text-xs font-medium text-slate-500">Progress / closure evidence note</label><textarea value={draft.note} onChange={e => setDraft(d => ({ ...d, note: e.target.value }))} rows={2} className="mt-1 w-full rounded-xl border border-slate-700 px-3 py-2 text-sm" placeholder="Latest update, or evidence reference required to close" /></div>
              {(draft.status === "Closed" || draft.status === "Pending Validation") && <div className="text-xs text-violet-300 bg-violet-900 rounded-lg px-3 py-2">Closure requires evidence and independent validation. This item will route to a validation owner before final closure.</div>}
            </div>
            <div className="flex justify-end gap-2 mt-5">
              <button onClick={() => setEdit(null)} className="rounded-xl px-4 py-2 text-sm font-medium text-slate-300 border border-slate-700">Cancel</button>
              <button onClick={save} disabled={!draft.desc} className="btn-primary disabled:opacity-40 text-white rounded-xl px-5 py-2 text-sm font-semibold flex items-center gap-1.5 transition-colors"><CheckCircle2 size={14} /> {edit === "new" ? "Create action" : "Save changes"}</button>
            </div>
          </SidePanelSurface>
        </div>
      )}
    </div>
  );
};
