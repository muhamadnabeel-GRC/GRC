import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { ArrowRight, BellRing, BookOpenCheck, Building2, CalendarDays, ChevronDown, ChevronRight, ClipboardList, Gavel, GraduationCap, Info, Landmark, Layers, ListChecks, Network, Search, UserRound, Users, X } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { SectionTitle } from "@/components/ui/SectionTitle";
import { GOVERNANCE, ORG, allStaff } from "@/data/org";
import { canRecordGovernance } from "@/lib/assurance";
import { officialRisks } from "@/lib/riskWorkflow";
import { ReadOnlyNote } from "@/modules/admin/parts";
import { Champions, type ChampionsView } from "@/modules/governance/Champions";
import { DecisionsLog } from "@/modules/governance/DecisionsLog";
import { GovernanceCalendar } from "@/modules/governance/GovernanceCalendar";
import { ManagementReviews } from "@/modules/governance/ManagementReviews";
import { OrgContext } from "@/modules/governance/OrgContext";
import { AnnualProgramme } from "@/modules/governance/AnnualProgramme";
import { ProgrammeStatus } from "@/modules/governance/ProgrammeStatus";
import { NotifyModal, REMINDER } from "@/modules/governance/NotifyModal";
import { useGrc } from "@/store/grc";
import type { Navigate, OrgNode, Risk, StaffMember } from "@/types/domain";
import { SidePanelSurface } from "@/components/ui/SidePanel";
import { CardBand } from "@/components/ui/CardBand";
import { TabBar } from "@/components/ui/TabBar";

const TABS = ["Organization chart", "Organization context", "Champions & competence", "Calendar", "Programme status", "Decisions", "Management reviews"] as const;
type Tab = (typeof TABS)[number];
const TAB_ICONS = { "Organization chart": Network, "Organization context": BookOpenCheck, "Champions & competence": GraduationCap, Calendar: CalendarDays, "Programme status": ListChecks, Decisions: Gavel, "Management reviews": ClipboardList };

/* ════════════════════ GOVERNANCE — organization chart ════════════════════
   Board → Director General → divisions (side by side) → departments →
   sections → people. Every level shows who leads it and the open work under it. */

const LINE = "rgba(65,155,144,0.3)";
const TONE = {
  Oversight: "#af6a84",
  Executive: "#54bdd3",
  Division: "#419b90",
  Department: "#5987d5",
  Section: "#d5a34a",
} as const;

const initials = (name: string) => name.split(" ").map((w) => w[0]).slice(0, 2).join("");
const openTasks = (s: StaffMember) => (s.tasks || []).filter((t) => t.status !== "Closed");
const staffOf = (n: OrgNode): StaffMember[] => [...(n.staff ?? []), ...(n.children ?? []).flatMap(staffOf)];
const tally = (people: StaffMember[]) => ({
  people: people.length,
  open: people.reduce((s, p) => s + openTasks(p).length, 0),
  overdue: people.reduce((s, p) => s + openTasks(p).filter((t) => t.status === "Overdue").length, 0),
});
const plural = (n: number, one: string, many = one + "s") => `${n} ${n === 1 ? one : many}`;
const taskTone = (s: string) => (s === "Overdue" ? "bg-rose-500/15 text-rose-300" : s === "In Progress" ? "bg-amber-500/15 text-amber-300" : "bg-inset-2 text-slate-300");

const Avatar = ({ name, color = TONE.Division, size = 32 }: { name: string; color?: string; size?: number }) => (
  <div className="rounded-full flex items-center justify-center font-semibold flex-shrink-0" style={{ width: size, height: size, fontSize: size * 0.36, color, background: color + "1f", border: `1px solid ${color}55` }}>
    {initials(name)}
  </div>
);

/** Per-person workload, always with the noun so a number is never left unexplained. */
const Workload = ({ open, overdue }: { open: number; overdue: number }) => (
  <>
    {open > 0 && <span className="text-[11px] rounded-full px-1.5 py-0.5 font-semibold bg-amber-500/15 text-amber-300 whitespace-nowrap">{plural(open, "open task")}</span>}
    {overdue > 0 && <span className="text-[11px] rounded-full px-1.5 py-0.5 font-semibold bg-rose-500/15 text-rose-300 whitespace-nowrap">{plural(overdue, "overdue task")}</span>}
  </>
);

interface FactItem { label: string; value: number; tone?: "warn" | "bad"; onClick?: () => void; title?: string }

/** A small labelled strip of figures: each number sits above the words that say what it counts. */
const Facts = ({ items, className = "" }: { items: FactItem[]; className?: string }) => (
  <dl className={`grid grid-flow-col auto-cols-fr rounded-xl border border-line bg-inset divide-x divide-[rgba(44, 46, 58,0.11)] overflow-hidden ${className}`}>
    {items.map((f) => {
      const tone = f.value === 0 ? "text-slate-500" : f.tone === "bad" ? "text-rose-300" : f.tone === "warn" ? "text-amber-300" : "text-slate-100";
      const body = (
        <>
          <dd className={`text-sm font-semibold leading-none ${tone}`}>{f.value}</dd>
          <dt className="text-[10px] text-slate-500 leading-tight mt-1">{f.label}</dt>
        </>
      );
      return f.onClick ? (
        <button key={f.label} type="button" onClick={f.onClick} title={f.title} className="px-1.5 py-2 text-center hover:bg-inset-2">{body}</button>
      ) : (
        <div key={f.label} className="px-1.5 py-2 text-center">{body}</div>
      );
    })}
  </dl>
);

const Level = ({ color, children }: { color: string; children: ReactNode }) => (
  <span className="text-[10px] font-semibold uppercase tracking-wider" style={{ color }}>{children}</span>
);

export const Governance = ({ navigate, openRisk, tab: tabProp, setTab: setTabProp, view, focus }: { navigate: Navigate; openRisk?: (r: Risk) => void; tab?: string; setTab?: (t: string) => void; view?: string; focus?: string }) => {
  const risks = useGrc((s) => s.risks);
  const user = useGrc((s) => s.user);
  const activity = useGrc((s) => s.activity);
  const canRecord = canRecordGovernance(user);
  const [ownTab, setOwnTab] = useState<Tab>("Organization chart");
  const tab: Tab = (TABS as readonly string[]).includes(tabProp ?? "") ? (tabProp as Tab) : ownTab;
  const setTab = (t: Tab) => { setOwnTab(t); setTabProp?.(t); };
  const [closed, setClosed] = useState<Record<string, boolean>>({});
  const [sel, setSel] = useState<StaffMember | null>(null);
  const [notify, setNotify] = useState<StaffMember | null>(null);
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();

  const departments = useMemo(() => ORG.flatMap((d) => d.children ?? []), []);
  const sections = useMemo(() => departments.flatMap((d) => d.children ?? []), [departments]);
  const everyone = useMemo(() => allStaff(), []);
  const total = tally(everyone);
  const risksByDept = useMemo(() => {
    const m: Record<string, number> = {};
    officialRisks(risks).forEach((r) => { m[r.dept] = (m[r.dept] || 0) + 1; });
    return m;
  }, [risks]);

  const hit = (text: string) => q !== "" && text.toLowerCase().includes(q);
  const personHit = (s: StaffMember) => hit(s.name) || hit(s.title);
  const unitHit = (n: OrgNode) => hit(n.name) || hit(n.head);
  const within = (n: OrgNode): boolean => unitHit(n) || (n.staff ?? []).some(personHit) || (n.children ?? []).some(within);
  const matches = q === "" ? 0 : everyone.filter(personHit).length + [...ORG, ...departments, ...sections].filter(unitHit).length;

  const allClosed = departments.every((d) => closed[d.id]);
  const setAll = (v: boolean) => setClosed(Object.fromEntries(departments.map((d) => [d.id, v])));

  const board = GOVERNANCE[0];
  const chief = GOVERNANCE[1];

  const PersonRow = ({ s, lit }: { s: StaffMember; lit: boolean }) => {
    const open = openTasks(s);
    const overdue = open.filter((t) => t.status === "Overdue").length;
    const dim = q !== "" && !lit && !personHit(s);
    return (
      <button onClick={() => setSel(s)} data-person={s.id}
        className={`w-full flex items-center gap-2.5 rounded-xl px-2 py-1.5 text-left transition-colors hover:bg-inset group ${dim ? "opacity-35" : ""} ${personHit(s) ? "ring-1 ring-teal-400/60 bg-teal-400/5" : ""}`}>
        <Avatar name={s.name} color="#56607a" size={30} />
        <div className="min-w-0 flex-1">
          <div className="text-sm text-slate-100 group-hover:text-teal-300 truncate">{s.name}</div>
          <div className="text-xs text-slate-400 leading-snug">{s.title}</div>
        </div>
        <div className="flex flex-col items-end gap-1 flex-shrink-0"><Workload open={open.length} overdue={overdue} /></div>
      </button>
    );
  };

  const Department = ({ dep, last, lit }: { dep: OrgNode; last: boolean; lit: boolean }) => {
    const t = tally(staffOf(dep));
    const riskCount = risksByDept[dep.dept ?? dep.name] || 0;
    const isOpen = q !== "" ? within(dep) || lit : !closed[dep.id];
    const depLit = lit || unitHit(dep);
    const dim = q !== "" && !lit && !within(dep);
    return (
      <div className="relative pl-5 pb-3">
        <span className="absolute left-0 top-0 w-px" style={{ background: LINE, height: last ? 28 : "100%" }} />
        <span className="absolute left-0 top-7 w-5 h-px" style={{ background: LINE }} />
        <div data-dept={dep.id} className={`rounded-2xl transition-opacity ${dim ? "opacity-35" : ""}`}
          style={{ background: "rgba(255,255,255,0.7)", border: `1px solid ${unitHit(dep) ? "rgba(65,155,144,0.6)" : "rgba(89,135,213,0.22)"}` }}>
          <button onClick={() => setClosed((c) => ({ ...c, [dep.id]: !c[dep.id] }))} aria-expanded={isOpen}
            className="w-full flex items-start gap-2.5 px-3 py-2.5 text-left rounded-2xl hover:bg-inset transition-colors">
            <div className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5" style={{ background: TONE.Department + "1f", color: TONE.Department }}><Building2 size={15} /></div>
            <div className="min-w-0 flex-1">
              <Level color={TONE.Department}>Department</Level>
              <div className="text-sm font-semibold text-slate-100 leading-snug">{dep.name}</div>
              <div className="text-xs text-slate-400 truncate">Led by {dep.head}</div>
            </div>
            <span className="text-slate-400 mt-1 flex-shrink-0">{isOpen ? <ChevronDown size={15} /> : <ChevronRight size={15} />}</span>
          </button>
          <div className="px-3 pb-3">
            <Facts items={[
              { label: "People", value: t.people },
              { label: "Risks on register", value: riskCount, onClick: riskCount > 0 ? () => navigate({ module: "Enterprise Risk", tab: "Risk Register" }) : undefined, title: "Open the risk register" },
              { label: "Open tasks", value: t.open, tone: "warn" },
              { label: "Overdue tasks", value: t.overdue, tone: "bad" },
            ]} />
          </div>
          {isOpen && (
            <div className="px-2 pb-2 space-y-2">
              {(dep.children ?? []).map((sec) => {
                const secLit = depLit || unitHit(sec);
                return (
                  <div key={sec.id} className={`rounded-xl px-1.5 pt-2 pb-1 ${unitHit(sec) ? "ring-1 ring-teal-400/60" : ""}`} style={{ background: "rgba(44, 46, 58,0.025)", borderLeft: `2px solid ${TONE.Section}88` }}>
                    <div className="px-2 pb-1">
                      <Level color={TONE.Section}>Section</Level>
                      <div className="text-[13px] font-medium text-slate-200 leading-snug">{sec.name}</div>
                    </div>
                    {(sec.staff ?? []).map((s) => <PersonRow key={s.id} s={s} lit={secLit} />)}
                    {(sec.staff ?? []).length === 0 && <div className="px-2 pb-1 text-xs text-slate-500">No people recorded yet.</div>}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div>
      <SectionTitle icon={Network} title="Governance & Accountability"
        sub="Who leads what, the context the organization works in, its Champions and their competence, the year's programme and the decisions taken." />
      <TabBar tabs={TABS} icons={TAB_ICONS} active={tab} onChange={setTab} />

      {(tab === "Calendar" || tab === "Decisions" || tab === "Management reviews") && !canRecord && <div className="mb-4"><ReadOnlyNote>You can read these records. Only the Risk Specialist and the Risk Committee can add to them or change them.</ReadOnlyNote></div>}
      {tab === "Organization context" && <OrgContext openRisk={openRisk} navigate={navigate} />}
      {tab === "Champions & competence" && <Champions key={`${view ?? "roles"}:${focus ?? ""}`} navigate={navigate} focus={focus} view={view === "training" || view === "tracker" || view === "roles" ? (view as ChampionsView) : undefined} />}
      {tab === "Programme status" && <div className="space-y-4"><AnnualProgramme navigate={navigate} /><ProgrammeStatus navigate={navigate} /></div>}
      {tab === "Calendar" && <GovernanceCalendar canRecord={canRecord} />}
      {tab === "Decisions" && <DecisionsLog canRecord={canRecord} navigate={navigate} />}
      {tab === "Management reviews" && <ManagementReviews canRecord={canRecord} />}

      {tab === "Organization chart" && (<>
      {/* ── Organization at a glance ── */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mb-4">
        {([
          ["Divisions", ORG.length, Layers, TONE.Division],
          ["Departments", departments.length, Building2, TONE.Department],
          ["Sections", sections.length, Network, TONE.Section],
          ["People", total.people, Users, "#414b66"],
          ["Open tasks", total.open, UserRound, "#debf70"],
          ["Overdue tasks", total.overdue, UserRound, "#ec8a9b"],
        ] as const).map(([label, value, Icon, color]) => (
          <Card key={label} className="px-4 py-3 flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0" style={{ background: color + "1a", color }}><Icon size={16} /></div>
            <div>
              <div className="text-xl font-semibold text-slate-50 leading-none">{value}</div>
              <div className="text-xs text-slate-400 mt-1">{label}</div>
            </div>
          </Card>
        ))}
      </div>

      <Card className="p-5">
        {/* ── Toolbar ── */}
        <CardBand icon={Network} tone="neutral" title="Organization chart" hint="Who leads what, and the open work each person carries. The people and their tasks are sample data. Click a department to open or close it, and a person to see their open work." right={
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 rounded-xl px-3 py-1.5 glass-field field-shell w-full sm:w-72">
            <Search size={14} className="text-slate-400 flex-shrink-0" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find a person, department or section" aria-label="Find a person, department or section"
              className="bg-transparent text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none flex-1 min-w-0" />
            {q !== "" && <button onClick={() => setQuery("")} aria-label="Clear search" className="text-slate-400 hover:text-slate-200"><X size={14} /></button>}
          </div>
          <button onClick={() => setAll(!allClosed)} disabled={q !== ""} className="text-xs font-medium rounded-xl px-3 py-2 border border-line text-slate-200 hover:border-teal-400 disabled:opacity-40 transition-colors">
            {allClosed ? "Expand all" : "Collapse all"}
          </button>
        </div>
        } />
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400 mb-6">
          {(["Oversight", "Executive", "Division", "Department", "Section"] as const).map((k) => (
            <span key={k} className="inline-flex items-center gap-1.5"><span className="w-2 h-2 rounded-full" style={{ background: TONE[k] }} />{k}</span>
          ))}
          {q !== "" && <span className="ml-auto text-slate-300">{matches === 0 ? "No matches" : plural(matches, "match", "matches")}</span>}
        </div>

        {/* ── Top of the house ── */}
        <div className="flex flex-col items-center">
          <div className="rounded-2xl px-4 py-2.5 flex items-center gap-3 max-w-full" style={{ background: "rgba(175,106,132,0.08)", border: "1px solid rgba(175,106,132,0.35)" }}>
            <div className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0" style={{ background: TONE.Oversight + "22", color: TONE.Oversight }}><Landmark size={16} /></div>
            <div className="min-w-0">
              <Level color={TONE.Oversight}>Oversight</Level>
              <div className="text-sm font-semibold text-slate-100">{board.person.name}</div>
              <div className="text-xs text-slate-400">Approves: {board.approves.join(" · ")}</div>
            </div>
          </div>
          <span className="w-px h-6" style={{ background: LINE }} />
          <div className="rounded-2xl px-5 py-3 flex items-center gap-3 max-w-full" style={{ background: "linear-gradient(180deg, rgba(65,154,177,0.14), rgba(255,255,255,0.75))", border: "1px solid rgba(65,154,177,0.45)", boxShadow: "0 0 28px rgba(65,155,144,0.12)" }}>
            <Avatar name={chief.person.name} color={TONE.Executive} size={42} />
            <div className="min-w-0">
              <Level color={TONE.Executive}>Executive</Level>
              <div className="text-base font-semibold text-slate-50 leading-tight">{chief.person.name}</div>
              <div className="text-xs text-slate-300">{chief.person.title} · accountable for all {ORG.length} divisions</div>
            </div>
          </div>
          <span className="w-px h-6" style={{ background: LINE }} />
        </div>

        {/* ── Divisions side by side, departments and people beneath ── */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {ORG.map((div, i) => {
            const t = tally(staffOf(div));
            const divLit = unitHit(div);
            const dim = q !== "" && !within(div);
            const deps = div.children ?? [];
            return (
              <div key={div.id} className="relative xl:pt-6">
                {/* connector: bar across the row and a drop to this division */}
                <span className="hidden xl:block absolute top-0 h-px" style={{ background: LINE, left: i === 0 ? "50%" : -8, right: i === ORG.length - 1 ? "50%" : -8 }} />
                <span className="hidden xl:block absolute top-0 left-1/2 w-px h-6" style={{ background: LINE }} />
                <div data-division={div.id} className={`rounded-2xl p-3.5 transition-opacity ${dim ? "opacity-35" : ""}`}
                  style={{ background: "linear-gradient(180deg, rgba(65,155,144,0.13), rgba(255,255,255,0.7))", border: `1px solid ${divLit ? "rgba(65,155,144,0.75)" : "rgba(65,155,144,0.32)"}`, borderTop: `3px solid ${TONE.Division}` }}>
                  <Level color={TONE.Division}>Division</Level>
                  <div className="text-[15px] font-semibold text-slate-50 leading-snug min-h-[2.6em]">{div.name}</div>
                  <div className="flex items-center gap-2 mt-2">
                    <Avatar name={div.head} color={TONE.Division} size={28} />
                    <div className="min-w-0">
                      <div className="text-sm text-slate-100 truncate">{div.head}</div>
                      <div className="text-xs text-slate-400">Division head</div>
                    </div>
                  </div>
                  <Facts className="mt-3" items={[
                    { label: "Departments", value: deps.length },
                    { label: "People", value: t.people },
                    { label: "Open tasks", value: t.open, tone: "warn" },
                    { label: "Overdue tasks", value: t.overdue, tone: "bad" },
                  ]} />
                </div>
                <div className="ml-5 pt-3 relative">
                  <span className="absolute left-0 top-0 w-px h-3" style={{ background: LINE }} />
                  {deps.map((dep, k) => <Department key={dep.id} dep={dep} last={k === deps.length - 1} lit={divLit} />)}
                </div>
              </div>
            );
          })}
        </div>

        {/* ── Guidance ── */}
        <div className="mt-3 rounded-xl px-4 py-3 flex items-start gap-3 text-sm" style={{ background: "rgba(65,155,144,0.06)", border: "1px solid rgba(65,155,144,0.18)" }}>
          <Info size={16} className="text-teal-300 flex-shrink-0 mt-0.5" />
          <p className="text-slate-300">
            <span className="font-semibold text-slate-100">How this chart is used.</span> It shows who leads what, so every record has a person behind it. In this prototype the chart is sample data and does not set permissions: what someone can do follows the role chosen at the top of the page, and the approval steps are listed under Administration, Who approves what.
          </p>
        </div>
      </Card>
      </>)}

      {sel && (
        <div className="fixed inset-0 z-50 flex justify-end" onClick={() => setSel(null)}>
          <div className="absolute inset-0 bg-[rgba(27,34,54,0.34)] backdrop-blur-[3px]" />
          <SidePanelSurface width="max-w-md" className="bg-white p-6">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <Avatar name={sel.name} size={48} />
                <div><div className="font-semibold text-slate-100">{sel.name}</div><div className="text-xs text-slate-400">{sel.title} · {sel.dept}</div></div>
              </div>
              <button onClick={() => setSel(null)} aria-label="Close" className="text-slate-400 hover:text-slate-200"><X size={18} /></button>
            </div>
            <div className="flex gap-2 mt-4">
              <button onClick={() => setNotify(sel)} className="flex-1 btn-primary text-white rounded-xl py-2 text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors"><BellRing size={13} /> Record a reminder</button>
              <button onClick={() => navigate({ module: "Dashboard" })} className="flex-1 border border-slate-700 hover:border-teal-400 rounded-xl py-2 text-sm font-medium text-slate-200 transition-colors">Open the dashboard</button>
            </div>
            {(() => {
              const reminders = activity.filter((a) => a.module === REMINDER.module && a.category === REMINDER.category && a.object === sel.name);
              return reminders.length > 0 && (
                <div className="mt-4 rounded-xl bg-inset px-3 py-2.5" data-reminders>
                  <div className="text-xs font-semibold text-slate-300">{plural(reminders.length, "reminder")} recorded <span className="font-normal text-slate-500">· no email is sent by this prototype</span></div>
                  <ul className="mt-1 space-y-0.5">
                    {reminders.slice(0, 3).map((r, i) => <li key={r.id ?? i} className="text-xs text-slate-400">{r.ts.replace("T", " ")} · by {r.actor}</li>)}
                  </ul>
                </div>
              );
            })()}
            <div className="mt-5 text-xs font-semibold text-slate-400 uppercase tracking-wide mb-2">Open tasks (sample data)</div>
            {openTasks(sel).length === 0 && <div className="text-sm text-slate-400">No open tasks.</div>}
            <div className="space-y-2">
              {(sel.tasks || []).map((t, i) => (
                <button key={i} onClick={() => t.go && navigate(t.go)} className="w-full text-left rounded-xl border border-slate-700 px-3 py-2.5 hover:border-teal-400 transition-colors">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-sm text-slate-100 flex-1">{t.t}</span>
                    <span className={`text-xs rounded-full px-2 py-0.5 font-medium whitespace-nowrap ${taskTone(t.status)}`}>{t.status}</span>
                  </div>
                  <div className="flex items-center justify-between mt-1"><span className="text-xs text-slate-400">Due {t.due}</span><span className="text-xs text-teal-300 font-medium flex items-center gap-1">Open <ArrowRight size={11} /></span></div>
                </button>
              ))}
            </div>
          </SidePanelSurface>
        </div>
      )}
      <NotifyModal person={notify} onClose={() => setNotify(null)} />
    </div>
  );
};
