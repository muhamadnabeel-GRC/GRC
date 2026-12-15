"use client";
import { useState } from "react";
import { AlertTriangle, Download, FilePlus2, FolderOpen, LayoutDashboard, Search, UserRound, type LucideIcon } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { SectionTitle } from "@/components/ui/SectionTitle";
import { TabBar } from "@/components/ui/TabBar";
import { DEPTS } from "@/data/org";
import { HSE_PATH, RISK_PATH, SEVERITIES, canSee, canSeeInvestigation, filterIncidents, incidentsCsv, isHseTeam, isSpecialist, myOpenActions, needsMe, reportState, waitingFor, type IncidentFilter } from "@/lib/incidents";
import { toast } from "@/lib/toast";
import { useGrc } from "@/store/grc";
import type { NavTarget, Role } from "@/types/domain";
import type { IncidentEvent } from "@/types/incident";
import { CaseDetail } from "./CaseDetail";
import { IncidentDashboard } from "./IncidentDashboard";
import { ReportForm } from "./ReportForm";
import { CaseStatusPill, LevelPill, SeverityPill, StreamChip, Tag, ghostBtn, inputCls, linkBtn, primaryBtn, reportLine, selectCls, when } from "./ui";
import { CardBand } from "@/components/ui/CardBand";

/* The picture first, then the work: the dashboard opens the module for everyone who handles cases. */
export const INCIDENT_TABS = ["Dashboard", "Cases", "Report an incident", "My reports"] as const;
export type IncidentTab = (typeof INCIDENT_TABS)[number];
const TAB_ICONS = { "Report an incident": FilePlus2, "My reports": UserRound, Cases: FolderOpen, Dashboard: LayoutDashboard };
const STATUSES = [...new Set([...RISK_PATH, ...HSE_PATH, "Returned", "On hold", "Reopened", "Duplicate", "Not accepted"])];

interface Props {
  navigate: (t: NavTarget) => void;
  tab: string;
  setTab: (t: IncidentTab) => void;
  /** Step into another demo role without leaving the page. */
  actAs: (role: Role, dept: string) => void;
}

/** What a list row says beyond the status: whether it waits for this person, their open actions, and the incident-report deadline. */
interface RowNotes {
  me: boolean;
  /** Open actions this person owns on the case. */
  myActions: number;
  /** Where the incident report stands (Risk incidents only). */
  report: string;
  reportLate: boolean;
}

/** One line per case. `action` is the button at the end of the row. */
const CaseTable = ({ title, hint, icon, rows, notes, action }: { title: string; hint: string; icon: LucideIcon; rows: IncidentEvent[]; notes: (i: IncidentEvent) => RowNotes; action: (i: IncidentEvent) => React.ReactNode }) => (
  <Card className="overflow-hidden">
    <CardBand pad={0} flush icon={icon} tone="progress" title={title} hint={hint} count={rows.length} />
    <div className="overflow-x-auto">
    <table className="w-full text-sm min-w-[52rem]">
      <thead>
        <tr className="text-left text-xs text-slate-500 border-b border-line">
          <th className="px-4 py-2.5 font-medium">Reference</th>
          <th className="px-2 py-2.5 font-medium">Incident</th>
          <th className="px-2 py-2.5 font-medium">Department</th>
          <th className="px-2 py-2.5 font-medium">Happened</th>
          <th className="px-2 py-2.5 font-medium">Severity</th>
          <th className="px-2 py-2.5 font-medium">Status</th>
          <th className="px-2 py-2.5 font-medium">Waiting for</th>
          <th className="px-4 py-2.5" />
        </tr>
      </thead>
      <tbody>
        {rows.map((i) => {
          const n = notes(i);
          return (
            <tr key={i.id} data-row={i.ref ?? i.id} className="border-b border-line last:border-0 align-top">
              <td className="px-4 py-3 font-mono text-xs text-slate-400 whitespace-nowrap">{i.ref ?? "Draft"}</td>
              <td className="px-2 py-3">
                <div className="font-medium text-slate-100">{i.title || "Untitled draft"}</div>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  <StreamChip stream={i.stream} />
                  {(i.responseLevel?.level ?? 1) > 1 && <LevelPill inc={i} />}
                  {n.me && <Tag tone="green">Waiting for you</Tag>}
                  {n.myActions > 0 && <Tag tone="blue">{n.myActions} open {n.myActions === 1 ? "action" : "actions"} of yours</Tag>}
                </div>
              </td>
              <td className="px-2 py-3 text-slate-300">{i.dept}</td>
              <td className="px-2 py-3 text-xs text-slate-400 whitespace-nowrap">{i.occurred.unknown ? "Not known" : when(i.occurred.at.slice(0, 10))}</td>
              <td className="px-2 py-3"><SeverityPill level={i.severity} /></td>
              <td className="px-2 py-3">
                <CaseStatusPill inc={i} />
                {n.report && <div className="text-[11px] mt-1 max-w-[14rem]" data-report-due style={n.reportLate ? { color: "#884623", fontWeight: 600 } : { color: "#6b7280" }}>{n.report}</div>}
              </td>
              <td className="px-2 py-3 text-xs text-slate-400 max-w-[16rem]">{waitingFor(i)}</td>
              <td className="px-4 py-3 text-right whitespace-nowrap">{action(i)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
    </div>
  </Card>
);

export const Incidents = ({ navigate, tab, setTab, actAs }: Props) => {
  const user = useGrc((s) => s.user);
  const incidents = useGrc((s) => s.incidents);
  const removeIncident = useGrc((s) => s.removeIncident);
  const settings = useGrc((s) => s.settings);
  const [today] = useState(() => new Date().toISOString().slice(0, 10));
  const [openId, setOpenId] = useState<string | null>(null);
  const [editId, setEditId] = useState<string | null>(null);
  const [formNo, setFormNo] = useState(0);
  const [filter, setFilter] = useState<IncidentFilter>({});

  const staff = user.role === "Normal Staff";
  const tabs: readonly IncidentTab[] = staff ? ["Report an incident", "My reports"] : INCIDENT_TABS;
  const active: IncidentTab = (tabs as readonly string[]).includes(tab) ? (tab as IncidentTab) : tabs[0];
  const go = (t: IncidentTab) => { setOpenId(null); setTab(t); };
  const edit = (id: string) => { setOpenId(null); setEditId(id); setFormNo((n) => n + 1); setTab("Report an incident"); };
  const startNew = () => { setEditId(null); setFormNo((n) => n + 1); };
  /** Open a case under the tab it belongs to for this person, so "Back to the list" lands somewhere useful. */
  const openCase = (id: string, asRole: Role = user.role) => { setTab(asRole === "Normal Staff" ? "My reports" : "Cases"); setOpenId(id); };
  const actAsHere = (role: Role, dept: string) => { actAs(role, dept); if (openId) openCase(openId, role); };

  const mine = incidents.filter((i) => i.reporter === user.name);
  const visible = incidents.filter((i) => canSee(i, user) && i.status !== "Draft");
  const shown = filterIncidents(incidents, filter, user).filter((i) => i.status !== "Draft");
  const waiting = visible.filter((i) => needsMe(i, user)).length;
  const me = (i: IncidentEvent) => needsMe(i, user);
  const notes = (i: IncidentEvent): RowNotes => {
    const r = reportState(i, today, settings);
    // The report deadline is for the people handling the case, not for the person who reported it.
    const report = r && canSeeInvestigation(i, user) ? reportLine(r, i.status === "Closed") : "";
    return { me: me(i), myActions: myOpenActions(i, user).length, report, reportLate: !!r?.late && !!report };
  };
  const wide = isSpecialist(user) || isHseTeam(user);
  const set = (p: Partial<IncidentFilter>) => setFilter((f) => ({ ...f, ...p }));

  const exportCsv = () => {
    const url = URL.createObjectURL(new Blob([incidentsCsv(shown)], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "incidents.csv";
    a.click();
    URL.revokeObjectURL(url);
    toast(`${shown.length} ${shown.length === 1 ? "case" : "cases"} exported. Restricted health details are never included.`);
  };

  return (
    <div>
      <SectionTitle icon={AlertTriangle} title="Incidents & Issues"
        sub="Report something that went wrong, or nearly did. Risk incidents go to the Risk Specialist and HSE incidents to the HSE Coordinator. Each report keeps one reference from the day it is sent until it is closed." />
      <TabBar tabs={tabs} active={active} onChange={go} icons={TAB_ICONS} />

      {openId ? (
        <CaseDetail id={openId} back={() => setOpenId(null)} edit={edit} navigate={navigate} actAs={actAsHere} />
      ) : active === "Report an incident" ? (
        <ReportForm key={`${user.name}|${editId ?? "new"}|${formNo}`} editId={editId} startNew={startNew} openCase={(id) => { startNew(); setTab("My reports"); setOpenId(id); }} showMyReports={() => { startNew(); go("My reports"); }} />
      ) : active === "My reports" ? (
        <div className="space-y-3">
          <p className="text-sm text-slate-400">
            Reports sent by {user.name}: <b className="text-slate-200">{mine.filter((i) => i.status !== "Draft").length} sent</b>, <b className="text-slate-200">{mine.filter((i) => i.status === "Draft").length} still in draft</b>
            {mine.some(me) && <>, <b style={{ color: "#26634d" }}>{mine.filter(me).length} waiting for you</b></>}. Drafts are visible only to you.
          </p>
          {mine.length === 0 ? (
            <Card className="p-6 text-sm text-slate-400">
              You have not reported anything yet.
              <div className="mt-3"><button type="button" className={primaryBtn} onClick={() => go("Report an incident")}>Report an incident</button></div>
            </Card>
          ) : (
            <CaseTable title="Your reports" hint="Everything you have sent or saved as a draft. Open one to see where it stands." icon={UserRound} rows={mine} notes={notes} action={(i) =>
              i.status === "Draft" ? (
                <span className="inline-flex gap-3">
                  <button type="button" className={linkBtn} data-act="continue-draft" onClick={() => edit(i.id)}>Continue</button>
                  <button type="button" className={`${linkBtn} !text-slate-500`} onClick={() => { removeIncident(i.id); toast("Draft deleted."); }}>Delete</button>
                </span>
              ) : i.status === "Returned" && i.returnedTo === "reporter" ? (
                <span className="inline-flex gap-3">
                  <button type="button" className={linkBtn} data-act="correct" onClick={() => edit(i.id)}>Correct and send again</button>
                  <button type="button" className={`${linkBtn} !text-slate-500`} onClick={() => setOpenId(i.id)}>Open</button>
                </span>
              ) : (
                <button type="button" className={linkBtn} data-act="open" onClick={() => setOpenId(i.id)}>Open</button>
              )} />
          )}
        </div>
      ) : active === "Cases" ? (
        <div className="space-y-3">
          <Card className="p-5">
            <CardBand icon={Search} title="Find a case" hint={`Showing ${shown.length} of the ${visible.length} cases ${user.name} can see`}
              right={<button type="button" className={ghostBtn} onClick={exportCsv} disabled={shown.length === 0}><Download size={14} /> Export this list</button>} />
            <div className="grid sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
              <label className="lg:col-span-2 text-xs font-medium text-slate-300">Search by reference or title
                <span className="relative block">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 mt-0.5 text-slate-500" />
                  <input className={`${inputCls} pl-8`} data-f="search" value={filter.q ?? ""} onChange={(e) => set({ q: e.target.value })} />
                </span>
              </label>
              {!isHseTeam(user) && (
                <label className="text-xs font-medium text-slate-300">Type of incident
                  <select className={selectCls} data-f="stream" value={filter.stream ?? ""} onChange={(e) => set({ stream: e.target.value as IncidentFilter["stream"] })}>
                    <option value="">Risk and HSE</option><option value="Risk">Risk Incident</option><option value="HSE">HSE Incident</option>
                  </select>
                </label>
              )}
              <label className="text-xs font-medium text-slate-300">Status
                <select className={selectCls} value={filter.status ?? ""} onChange={(e) => set({ status: e.target.value })}>
                  <option value="">Any status</option>{STATUSES.map((s) => <option key={s}>{s}</option>)}
                </select>
              </label>
              <label className="text-xs font-medium text-slate-300">Severity
                <select className={selectCls} value={filter.severity ?? ""} onChange={(e) => set({ severity: e.target.value })}>
                  <option value="">Any severity</option>{SEVERITIES.map((s) => <option key={s}>{s}</option>)}
                </select>
              </label>
              {wide && (
                <label className="text-xs font-medium text-slate-300">Department
                  <select className={selectCls} value={filter.dept ?? ""} onChange={(e) => set({ dept: e.target.value })}>
                    <option value="">All departments</option>{DEPTS.map((d) => <option key={d}>{d}</option>)}
                  </select>
                </label>
              )}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <label className="text-sm text-slate-200 flex items-center gap-2">
                <input type="checkbox" data-f="mine" checked={!!filter.mine} onChange={(e) => set({ mine: e.target.checked })} />
                Only cases waiting for me <Tag tone={waiting ? "green" : "grey"}>{waiting} waiting for you</Tag>
              </label>
            </div>
          </Card>
          {shown.length === 0 ? (
            <Card className="p-6 text-sm text-slate-400">No cases match. Clear a filter to see more.</Card>
          ) : (
            <CaseTable title="Cases" hint="The cases that match the filters above. Open one to work on it." icon={FolderOpen} rows={shown} notes={notes} action={(i) => <button type="button" className={linkBtn} data-act="open" onClick={() => setOpenId(i.id)}>Open</button>} />
          )}
        </div>
      ) : (
        <IncidentDashboard />
      )}
    </div>
  );
};
