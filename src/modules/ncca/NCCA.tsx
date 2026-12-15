"use client";
import { useState } from "react";
import { ArrowUpRight, ListChecks, Plus, UserCheck, Wrench } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { CardBand } from "@/components/ui/CardBand";
import { InfoTip, MoreInfo } from "@/components/ui/InfoTip";
import { ScoreTile } from "@/components/ui/ScoreTile";
import { SectionTitle } from "@/components/ui/SectionTitle";
import { DEPTS } from "@/data/org";
import { ACTION_STATUSES, actionTasks, canRaise, inScope, isSpecialist, linkedRiskAppetite, trackerRows, trackerSummary, withDept, type TrackerRow } from "@/lib/actions";
import { canSee } from "@/lib/incidents";
import { useGrc } from "@/store/grc";
import type { ActionStatus, DeptScope, Risk } from "@/types/domain";
import { ActionDetail } from "./ActionDetail";
import { RaiseForm } from "./RaiseForm";
import { Drawer, OverdueChip, PriorityChip, SourceChip, StatusChip, todayIso, type Navigate } from "./ui";

interface NCCAProps {
  deptScope: DeptScope;
  risks: Risk[];
  /** Opens another module, for rows that are held there. */
  navigate?: Navigate;
}

const filterCls = "rounded-lg border border-slate-700 px-2 py-1.5 text-xs bg-slate-800 focus:outline-none focus:border-teal-400";
const toggleCls = (on: boolean) => `text-xs rounded-lg px-2.5 py-1.5 font-medium border transition-colors ${on ? "border-teal-400/60 bg-teal-500/15 text-teal-200" : "border-slate-700 text-slate-400 hover:text-slate-200"}`;
const share = (n: number, of: number) => (of ? Math.round((n / of) * 100) : 0);
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/* ════════════════════════ Corrective Actions ════════════════════════ */
export const NCCA = ({ deptScope, risks, navigate }: NCCAProps) => {
  const user = useGrc((s) => s.user);
  const actions = useGrc((s) => s.actions);
  const incidents = useGrc((s) => s.incidents);
  const settings = useGrc((s) => s.settings);
  const today = todayIso();
  const year = today.slice(0, 4);

  const [openId, setOpenId] = useState<string | null>(null);
  const [raising, setRaising] = useState(false);
  const [fSource, setFSource] = useState("All");
  const [fStatus, setFStatus] = useState<ActionStatus | "All" | "Open ones">("All");
  const [fDept, setFDept] = useState("All");
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [mineOnly, setMineOnly] = useState(false);

  /* One list feeds the tiles, the filters and the table. */
  const all = trackerRows(actions, incidents.filter((i) => canSee(i, user)), risks, today);
  const scoped = all.filter((r) => inScope(r, deptScope, user.name));
  const sum = trackerSummary(scoped, year);
  const tasks = actionTasks(actions, user, today);
  const taskIds = new Set(tasks.map((t) => t.id));
  const isMine = (r: TrackerRow) => r.owner === user.name || (r.kind === "action" && taskIds.has(r.id));

  const sources = [...new Set(scoped.map((r) => r.sourceGroup))].sort();
  const depts = [...new Set([...DEPTS, ...scoped.map((r) => r.dept).filter(Boolean)])];
  const shown = scoped.filter(
    (r) =>
      (fSource === "All" || r.sourceGroup === fSource) &&
      (fStatus === "All" || (fStatus === "Open ones" ? r.open : r.status === fStatus)) &&
      (fDept === "All" || r.dept === fDept) &&
      (!overdueOnly || r.overdue) &&
      (!mineOnly || isMine(r)),
  );
  const filtered = fSource !== "All" || fStatus !== "All" || fDept !== "All" || overdueOnly || mineOnly;
  const clear = () => { setFSource("All"); setFStatus("All"); setFDept("All"); setOverdueOnly(false); setMineOnly(false); };

  const found = openId ? actions.find((a) => a.id === openId) : undefined;
  const opened = found ? withDept(found, risks) : undefined;
  const mayRaise = canRaise(user);
  const raiseDepts = isSpecialist(user) ? DEPTS : [user.dept];
  const ownersFor = (dept: string) => [...new Set([...(dept ? [`${dept} Champion`, `Head of ${dept}`] : []), ...actions.filter((a) => (a.dept ?? "") === dept).map((a) => a.owner)])].filter(Boolean);
  const showDept = !deptScope;
  const cols = ["ID", "Source", "Action", ...(showDept ? ["Department"] : []), "Owner", "Due", "Priority", "Status", ""];

  return (
    <div>
      <SectionTitle icon={Wrench} title="Corrective Actions"
        sub="One tracker for every finding, whatever raised it. The owner does the work and supplies the evidence; the Risk Specialist verifies it before the action is closed."
        right={mayRaise ? <button type="button" data-raise onClick={() => setRaising(true)} className="btn-primary text-white rounded-xl px-4 py-2 text-sm font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap"><Plus size={14} /> Raise an action</button> : undefined} />

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-4">
        <ScoreTile large label="Open actions" value={sum.open} sub={`of ${plural(sum.total, "action")} on record${deptScope ? ` for ${deptScope}` : ""}`} tone="#2e736c" pct={share(sum.open, sum.total)} />
        <ScoreTile large label="Overdue actions" value={sum.overdue} sub={`of ${plural(sum.open, "open action")}, past their date`} tone="#a2433e" pct={share(sum.overdue, sum.open)} delay={90} />
        <ScoreTile large label="Actions awaiting verification" value={sum.awaiting} sub={`of ${plural(sum.open, "open action")}, evidence is in`} tone="#2c6d81" pct={share(sum.awaiting, sum.open)} delay={180} />
        <ScoreTile large label={`Actions closed in ${year}`} value={sum.closedThisYear} sub={`of ${plural(sum.total, "action")} on record`} tone="#3d9674" pct={share(sum.closedThisYear, sum.total)} delay={270} />
      </div>

      {tasks.length > 0 && (
        <Card className="p-5 mb-4">
          <CardBand icon={UserCheck} tone="teal" title="Waiting for you" hint="Corrective actions where the next step is yours." count={tasks.length} />
          <ul className="space-y-1.5" data-my-actions>
            {tasks.map((t, i) => (
              <li key={`${t.id}-${i}`}>
                <button type="button" data-task={t.id} onClick={() => setOpenId(t.id)} className="w-full text-left rounded-xl border border-line bg-inset hover:border-teal-400/60 px-3 py-2 flex flex-wrap items-center gap-x-3 gap-y-1 transition-colors">
                  <span className="font-mono text-xs text-slate-400">{t.id}</span>
                  <span className="text-sm text-slate-100 font-medium flex-1 min-w-[12rem]">{t.what}</span>
                  <span className="text-xs text-slate-400 truncate max-w-[18rem]">{t.title}</span>
                  {t.due && <span className="text-xs text-slate-400 whitespace-nowrap">Due {t.due}</span>}
                  {t.overdue && <OverdueChip />}
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card className="overflow-hidden">
        <CardBand pad={0} flush icon={ListChecks} tone="attention" title="All actions in one list"
          hint="Corrective actions are worked on here. Actions inside incident cases and risk treatment plans are listed too, and open in their own module."
          count={shown.length} />
        <div className="px-4 py-3 border-b border-line flex flex-wrap items-center gap-2" data-action-filters>
          <select aria-label="Source" value={fSource} onChange={(e) => setFSource(e.target.value)} className={filterCls}>
            <option value="All">All sources</option>
            {sources.map((s) => <option key={s}>{s}</option>)}
          </select>
          <select aria-label="Status" value={fStatus} onChange={(e) => setFStatus(e.target.value as typeof fStatus)} className={filterCls}>
            <option value="All">All statuses</option>
            <option value="Open ones">Every open action</option>
            {ACTION_STATUSES.map((s) => <option key={s}>{s}</option>)}
          </select>
          {showDept && (
            <select aria-label="Department" value={fDept} onChange={(e) => setFDept(e.target.value)} className={filterCls}>
              <option value="All">All departments</option>
              {depts.map((d) => <option key={d}>{d}</option>)}
            </select>
          )}
          <button type="button" aria-pressed={overdueOnly} onClick={() => setOverdueOnly((v) => !v)} className={toggleCls(overdueOnly)}>Overdue only</button>
          <button type="button" aria-pressed={mineOnly} onClick={() => setMineOnly((v) => !v)} className={toggleCls(mineOnly)}>Mine</button>
          <InfoTip term="Mine" text="Actions you own, and corrective actions waiting for your decision." />
          <span className="text-xs text-slate-500 ml-auto">Showing {shown.length} of {plural(scoped.length, "action")}</span>
          {filtered && <button type="button" onClick={clear} className="text-xs text-teal-300 font-medium hover:underline">Reset filters</button>}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-slate-500 border-b border-line">
                {cols.map((h, i) => <th key={h || i} className="px-4 py-2.5 font-medium whitespace-nowrap">{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {shown.length === 0 && (
                <tr><td colSpan={cols.length} className="px-4 py-8 text-center text-sm text-slate-500">No actions match these filters.</td></tr>
              )}
              {shown.map((r) => {
                const flag = r.action ? linkedRiskAppetite(r.action, risks, settings, today) : null;
                return (
                  <tr key={r.key} data-action-row={r.id} data-kind={r.kind} className="border-b border-line last:border-0 hover:bg-inset align-top">
                    <td className="px-4 py-3 font-mono text-xs text-slate-400 whitespace-nowrap">{r.id}</td>
                    <td className="px-4 py-3"><SourceChip>{r.source}</SourceChip></td>
                    <td className="px-4 py-3 text-slate-200 min-w-[16rem] max-w-sm">
                      {r.desc}
                      {flag?.above && <div className={`text-xs mt-1 ${flag.priorityLow ? "text-rose-300 font-medium" : "text-amber-300"}`}>Linked risk {flag.risk.id} is above appetite{flag.priorityLow ? `: ${r.priority || "no"} priority may be too low` : ""}</div>}
                    </td>
                    {showDept && <td className="px-4 py-3 text-xs text-slate-400">{r.dept || "—"}</td>}
                    <td className="px-4 py-3 text-slate-400">{r.owner || "—"}</td>
                    <td className="px-4 py-3 text-xs text-slate-400 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">{r.due || "—"}{r.overdue && <OverdueChip />}</div>
                      {r.due !== r.target && <div className="text-[11px] text-slate-500 mt-0.5">Extended · original {r.target}</div>}
                    </td>
                    <td className="px-4 py-3"><PriorityChip priority={r.priority} /></td>
                    <td className="px-4 py-3">
                      <StatusChip status={r.status} />
                      {!r.editable && r.statusLabel !== r.status && <div className="text-[11px] text-slate-500 mt-0.5">{r.statusLabel}</div>}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      {r.editable ? (
                        <button type="button" data-open={r.id} onClick={() => setOpenId(r.id)} className="text-xs font-medium text-teal-300 hover:underline">View</button>
                      ) : r.link && navigate ? (
                        <button type="button" data-open-module={r.link.module} onClick={() => navigate({ module: r.link!.module, tab: r.link!.tab })} title={r.link.label} aria-label={r.link.label} className="text-xs font-medium text-teal-300 hover:underline inline-flex items-center gap-1">
                          Open <ArrowUpRight size={12} />
                        </button>
                      ) : (
                        <span className="text-xs text-slate-500">Held in {r.livesIn}</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="px-4 py-3 border-t border-line flex flex-wrap gap-2">
          <MoreInfo label="How a corrective action is closed">
            The owner, or the Champion or Head of the department, starts the work, records the root cause and submits closure evidence: a file name, record number or link.
            The Risk Specialist then verifies that the action addressed the cause and closes it with the verification date, or sends it back with a reason.
            The owner never verifies their own action. A closed or cancelled action cannot be changed.
          </MoreInfo>
          <MoreInfo label="How overdue is worked out">
            Nobody sets an action to overdue. An action is overdue when it is open or in progress and its date has passed.
            If the Risk Specialist approved more time, the extended date is used and the original target date stays on record.
            An action awaiting verification is not overdue: the evidence is in.
          </MoreInfo>
          <MoreInfo label="What this list includes">
            Corrective actions, the actions inside incident cases and approved risk treatment actions, each counted once.
            Incident and treatment actions stay in their own module and are opened there; this list only shows them so nothing is missed.
          </MoreInfo>
        </div>
      </Card>

      {opened && (
        <Drawer label={`Corrective action ${opened.id}`} onClose={() => setOpenId(null)}>
          <ActionDetail key={opened.id} action={opened} user={user} risks={risks} settings={settings} owners={ownersFor(opened.dept ?? "")} onClose={() => setOpenId(null)} />
        </Drawer>
      )}
      {raising && (
        <Drawer label="Raise a corrective action" onClose={() => setRaising(false)}>
          <RaiseForm user={user} risks={risks} settings={settings} depts={raiseDepts} ownersFor={ownersFor} onClose={() => setRaising(false)} onRaised={(id) => { setRaising(false); clear(); setOpenId(id); }} />
        </Drawer>
      )}
    </div>
  );
};
