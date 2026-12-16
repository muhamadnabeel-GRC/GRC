// @ts-nocheck
"use client";
import { useEffect, useMemo, useState } from "react";
import { Building2, ChevronDown, Lock, Search, Sparkles } from "lucide-react";
import { KeystoneMark } from "@/components/brand/KeystoneMark";
import { Wordmark } from "@/components/brand/Wordmark";
import { AssetDrawer } from "@/components/shell/AssetDrawer";
import { Assistant } from "@/components/shell/Assistant";
import { CommandPalette } from "@/components/shell/CommandPalette";
import { NAV_ARCH, NAV_SURFACE_CLIP, NavArch } from "@/components/shell/NavArch";
import { NotificationBell } from "@/components/shell/NotificationBell";
import { RiskDrawer } from "@/components/shell/RiskDrawer";
import { Toaster } from "@/components/shell/Toaster";
import { Card } from "@/components/ui/Card";
import { isOverdue } from "@/lib/actions";
import { continuityReadiness } from "@/lib/continuity";
import { MODULES, NAV_GROUPS, ROLES } from "@/data/constants";
import { integratedCompliance, standardCompliance, systemCompliance } from "@/lib/compliance";
import { DEPTS } from "@/data/org";
import { KRIS } from "@/data/risks";
import { riskResidual } from "@/lib/methodology";
import { officialRisks } from "@/lib/riskWorkflow";
import { useBcm } from "@/store/bcm";
import { personaFor, useGrc } from "@/store/grc";
import { useAssessedStandards, useAssurance } from "@/store/assurance";
import { useIsms } from "@/store/isms";
import { useOrgContext } from "@/store/orgContext";
import { useCompetence, useCompetenceRecords } from "@/store/competence";
import { useConnectors } from "@/store/connectors";
import { competenceSummary, competenceSummaryLine } from "@/lib/competence";
import { contextBrief } from "@/lib/orgContext";
import { ActivityLog } from "@/modules/activity/ActivityLog";
import { Admin } from "@/modules/admin/Admin";
import { BCM } from "@/modules/bcm/BCM";
import { Compliance } from "@/modules/compliance/Compliance";
import { DashboardModule } from "@/modules/dashboard/DashboardModule";
import { ERM } from "@/modules/erm/ERM";
import { Governance } from "@/modules/governance/Governance";
import { LandingHub } from "@/modules/home/LandingHub";
import { Incidents } from "@/modules/incidents/Incidents";
import { InfoSec } from "@/modules/isms/InfoSec";
import { Learning } from "@/modules/learning/Learning";
import { MyWork } from "@/modules/mywork/MyWork";
import { NCCA } from "@/modules/ncca/NCCA";
import { Policies } from "@/modules/policies/Policies";
import { Reports } from "@/modules/reports/Reports";
import { ChartGradients } from "@/components/charts/gradients";

export default function App() {
  const [module, setModule] = useState("Home");
  const [role, setRole] = useState("GRC Administrator");
  const [myDept, setMyDept] = useState("Operations");
  const deptScope = (role === "Department Head" || role === "Risk / BCM Champion") ? myDept : (role === "Normal Staff" || role === "HSE Coordinator") ? myDept : null;
  const [navOpen, setNavOpen] = useState(false);
  // Menu sections the user has folded away (all open to begin with).
  const [navClosed, setNavClosed] = useState({});
  const [aiOpen, setAiOpen] = useState(false);
  // The risk register lives with the other saved records, so edits in one module show everywhere.
  const risks = useGrc(s => s.risks);
  const actions = useGrc(s => s.actions);
  const standards = useAssessedStandards();
  const bcmAnalyses = useBcm(s => s.analyses), bcmPlans = useBcm(s => s.plans), bcmExercises = useBcm(s => s.exercises);
  const orgContext = useOrgContext((s) => s.record);
  const competence = useCompetenceRecords();
  const readiness = useMemo(() => continuityReadiness({ analyses: bcmAnalyses, plans: bcmPlans, exercises: bcmExercises }, new Date().toISOString().slice(0, 10)), [bcmAnalyses, bcmPlans, bcmExercises]);
  // Other modules read the official register only: risks approved into it with a released assessment.
  const official = useMemo(() => officialRisks(risks), [risks]);
  // Restore saved edits (risks, asset ratings, overrides, actions, audit trail) after mount.
  useEffect(() => { useGrc.persist.rehydrate(); }, []);
  // The Escape key closes whichever side panel or dialog is on top, the same as clicking outside it.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      const open = document.querySelectorAll<HTMLElement>("div.fixed.inset-0");
      const top = open[open.length - 1];
      if (top) top.click();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  useEffect(() => { useAssurance.persist.rehydrate(); }, []);
  useEffect(() => { useBcm.persist.rehydrate(); }, []);
  useEffect(() => { useIsms.persist.rehydrate(); }, []);
  useEffect(() => { useOrgContext.persist.rehydrate(); }, []);
  useEffect(() => { useCompetence.persist.rehydrate(); }, []);
  useEffect(() => { useConnectors.persist.rehydrate(); }, []);
  // The acting user for audit entries follows the role selector until real auth lands.
  useEffect(() => { useGrc.getState().setUser(personaFor(role, myDept)); }, [role, myDept]);
  const addRisk = (r) => useGrc.getState().addRisk(r);
  const [selRisk, setSelRisk] = useState(null);
  const [selAsset, setSelAsset] = useState(null);
  const [ermTab, setErmTab] = useState("Journey");
  const [bcmTab, setBcmTab] = useState("Journey");
  const [isTab, setIsTab] = useState("Journey");
  const [polTab, setPolTab] = useState("Document library");
  const [incTab, setIncTab] = useState("Dashboard");
  const [govTab, setGovTab] = useState("Organization chart");
  const [cmdOpen, setCmdOpen] = useState(false);

  // Where a link wants a page to open: a dashboard view, or the risk register already filtered.
  // Cleared when the page is opened from the side menu instead.
  const [jump, setJump] = useState({});

  const navigate = ({ module: m, tab, filter, view, focus }) => {
    setModule(m);
    setJump({ dashTab: m === "Dashboard" ? tab : undefined, dashView: m === "Dashboard" ? view : undefined, ermFilter: m === "Enterprise Risk" ? filter : undefined, ermFocus: m === "Enterprise Risk" ? focus : undefined, govView: m === "Governance" ? view : undefined, govFocus: m === "Governance" ? focus : undefined });
    if (tab) {
      if (m === "Enterprise Risk") setErmTab(tab);
      if (m === "Business Continuity") setBcmTab(tab);
      if (m === "Information Security") setIsTab(tab);
      if (m === "Policies & Procedures") setPolTab(tab);
      if (m === "Incidents & Issues") setIncTab(tab);
      if (m === "Governance") setGovTab(tab);
    }
  };

  useEffect(() => {
    const h = (e) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setCmdOpen(v => !v); } };
    window.addEventListener("keydown", h); return () => window.removeEventListener("keydown", h);
  }, []);

  const aiContext = useMemo(() => {
    const e = official.map(r => ({ ...r, res: riskResidual(r) }));
    return `${e.length} risks (${e.filter(r => r.res === "Active Management").length} Active Management, ${e.filter(r => r.res === "Continuous Review").length} Continuous Review); KRI breaches: ${KRIS.filter(k => k.status === "Red").map(k => k.name).join("; ")}; overdue actions: ${actions.filter(a => isOverdue(a, new Date().toISOString().slice(0, 10))).map(a => a.id + " " + a.desc).join("; ")}; continuity readiness ${readiness.pct}% (${readiness.ready} of ${readiness.total} critical and high processes ready); compliance (met counts in full, partly met counts half): ${standards.map(s => `${s.name} ${standardCompliance(s).pct}%`).join(", ")}; integrated compliance ${integratedCompliance(systemCompliance(standards))}%. ${contextBrief(orgContext, risks.map(r => r.id))} Champions and competence: ${competenceSummaryLine(competenceSummary(competence, new Date().toISOString().slice(0, 10)))} Current user role: ${role}, viewing module: ${module}.`;
  }, [official, risks, actions, standards, readiness, orgContext, competence, role, module]);

  return (
    <div className="h-screen flex text-slate-100 app-canvas">
      {/* Left hover nav: a frosted panel, bent gently forward, that opens on hover */}
      <nav onMouseEnter={() => setNavOpen(true)} onMouseLeave={() => setNavOpen(false)}
        className={`relative z-40 flex-shrink-0 transition-all duration-300 ease-out flex flex-col ${navOpen ? "w-[17rem]" : "w-16"}`}>
        {/* One frosted surface for the panel and its curved lip */}
        <div aria-hidden="true" className="absolute inset-y-0 left-0 -z-10 pointer-events-none"
          style={{ right: -NAV_ARCH, clipPath: NAV_SURFACE_CLIP, background: "linear-gradient(180deg, rgba(255,255,255,0.78), rgba(255,255,255,0.56))", backdropFilter: "blur(18px) saturate(1.15)" }} />
        <NavArch />
        <div className="flex items-center gap-2.5 px-4 h-16 -mr-4 border-b border-line">
          <KeystoneMark size={34} className="flex-shrink-0 -ml-px" />
          {navOpen && <div><div className="font-semibold text-[15px] leading-tight text-slate-50"><Wordmark /></div><div className="text-xs text-slate-500 leading-tight">Risk · Continuity · Security</div></div>}
        </div>
        <div className="flex-1 py-3 space-y-1 px-2 overflow-y-auto overflow-x-hidden">
          {(() => {
            // Icons keep one column whether the menu is open or closed, in a section or not,
            // so nothing shifts sideways under the pointer when the menu opens.
            const item = (m, inSection = false) => {
              const active = module === m.name;
              return (
                <button key={m.name} data-module={m.name} onClick={() => { setModule(m.name); setJump({}); }} title={navOpen ? undefined : m.name} aria-current={active ? "page" : undefined}
                  className={`w-full flex items-center gap-3 rounded-xl ${inSection ? "pl-[11px]" : "pl-4"} pr-3 py-2 text-sm font-medium ${active ? "btn-primary" : "text-slate-400 hover:bg-inset-2 hover:text-slate-100"}`}>
                  <m.icon size={17} className="flex-shrink-0" />
                  {navOpen && <span className="truncate">{m.name}</span>}
                </button>
              );
            };
            return MODULES.map(m => {
              const g = NAV_GROUPS.find(x => x.items.includes(m.name));
              if (!g) return item(m);
              if (g.items[0] !== m.name) return null; // drawn with the first module of its section
              const open = !navClosed[g.title];
              const holdsCurrent = g.items.includes(module);
              return (
                <div key={g.title} data-nav-group={g.title} className="rounded-2xl border border-line bg-inset/70 p-1">
                  <button type="button" onClick={() => setNavClosed(c => ({ ...c, [g.title]: open }))} aria-expanded={open}
                    title={navOpen ? g.hint : `${g.title}: ${g.hint}`}
                    className={`w-full flex items-center gap-3 rounded-lg pl-3 pr-1.5 h-7 text-[11px] font-semibold uppercase tracking-[0.05em] ${!open && holdsCurrent ? "bg-white text-slate-100 shadow-[0_1px_3px_rgba(44, 46, 58,0.14)]" : "text-slate-500"} hover:text-slate-100`}>
                    <g.icon size={15} className="flex-shrink-0" />
                    {navOpen && <><span className="truncate">{g.title}</span><ChevronDown size={14} className={`ml-auto flex-shrink-0 transition-transform duration-200 ${open ? "" : "-rotate-90"}`} /></>}
                  </button>
                  {open && <div className="space-y-1 mt-0.5">{g.items.map(n => item(MODULES.find(x => x.name === n), true))}</div>}
                </div>
              );
            });
          })()}
        </div>
        {navOpen && <div className="p-3 text-xs text-slate-500 border-t border-line">Generic enterprise prototype · all data illustrative</div>}
      </nav>

      {/* Center */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="relative z-30 h-16 flex items-center gap-3 pl-9 pr-6 flex-shrink-0 border-b border-white/80" style={{ background: "rgba(255,255,255,0.62)", backdropFilter: "blur(18px) saturate(1.15)", boxShadow: "0 1px 0 rgba(44, 46, 58,0.06)" }}>
          <button type="button" className="flex items-center gap-2 rounded-full px-4 py-2 flex-1 max-w-md cursor-pointer bg-white border border-slate-700 hover:border-slate-600 shadow-[0_1px_2px_rgba(44, 46, 58,0.05)] text-left" onClick={() => setCmdOpen(true)}>
            <Search size={15} className="text-slate-500" />
            <span className="text-sm text-slate-500">Search or jump to…</span>
            <kbd className="text-xs text-slate-500 rounded-md px-1.5 py-0.5 ml-auto bg-slate-800 border border-slate-700">⌘K</kbd>
          </button>
          <div className="ml-auto flex items-center gap-3">
            <NotificationBell navigate={navigate} onOpenAll={() => setModule("My Work")} />
            <div className="hidden md:flex items-center gap-2 text-xs text-slate-500"><Building2 size={13} /> Demo Organization</div>
            <select value={role} onChange={e => { setRole(e.target.value); setModule("Dashboard"); setJump({}); }} aria-label="Role" title="Demonstration: choose whose view you see. Each role sees its own queue and buttons."
              className="text-sm rounded-full border px-3.5 py-2 font-medium">
              {ROLES.map(r => <option key={r} value={r}>{r === "GRC Administrator" ? "Risk Specialist (GRC Administrator)" : r}</option>)}
            </select>
            {(role === "Department Head" || role === "Risk / BCM Champion") && (
              <select value={myDept} onChange={e => setMyDept(e.target.value)} aria-label="Department"
                className="text-sm rounded-full border px-3.5 py-2 font-medium" title="Acting as department (demo)">
                {DEPTS.map(d => <option key={d}>{d}</option>)}
              </select>
            )}
            <button onClick={() => setAiOpen(v => !v)} className="btn-primary rounded-full p-2.5" title="AI assistant" aria-label="AI assistant"><Sparkles size={16} /></button>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto">
          <div className="p-6 pl-9 lg:pr-8 lg:pl-11 lg:py-7 min-h-full">
          {module === "Home" && <LandingHub navigate={navigate} role={role} />}
          {module === "Governance" && <Governance navigate={navigate} openRisk={setSelRisk} tab={govTab} setTab={setGovTab} view={jump.govView} focus={jump.govFocus} />}
          {module === "Dashboard" && <DashboardModule risks={official} role={role} startTab={jump.dashTab} startView={jump.dashView} openRisk={setSelRisk} openAsset={setSelAsset} navigate={navigate} deptScope={deptScope} />}
          {module === "My Work" && <MyWork navigate={navigate} />}
          {module === "Learning & Development" && <Learning navigate={navigate} />}
          {module === "Activity Log" && <ActivityLog deptScope={deptScope} />}
          {module === "Enterprise Risk" && <ERM navigate={navigate} risks={risks} startFilter={jump.ermFilter} startFocus={jump.ermFocus} openAsset={setSelAsset} addRisk={addRisk} openRisk={setSelRisk} tab={ermTab} setTab={setErmTab} deptScope={deptScope} />}
          {module === "Business Continuity" && <BCM tab={bcmTab} setTab={setBcmTab} navigate={navigate} deptScope={deptScope} openRisk={setSelRisk} openAsset={setSelAsset} risks={official} addRisk={addRisk} />}
          {module === "Information Security" && <InfoSec navigate={navigate} tab={isTab} setTab={setIsTab} openRisk={setSelRisk} risks={official} deptScope={deptScope} openAsset={setSelAsset} addRisk={addRisk} />}
          {module === "Policies & Procedures" && <Policies risks={official} deptScope={deptScope} navigate={navigate} openRisk={setSelRisk} tab={polTab} setTab={setPolTab} />}
          {module === "Compliance Mapping" && (deptScope ? <Card className="p-8 max-w-xl"><Lock size={20} className="text-slate-400 mb-3" /><div className="font-semibold text-slate-100">Compliance mapping is managed centrally</div><p className="text-sm text-slate-500 mt-1.5">Each clause is assessed by the Risk Specialist. Your department contributes through the corrective actions and evidence assigned to it, which you will find in My Work.</p></Card> : <Compliance navigate={navigate} />)}
          {module === "Incidents & Issues" && <Incidents navigate={navigate} tab={incTab} setTab={setIncTab} actAs={(r, d) => { setRole(r); if (DEPTS.includes(d)) setMyDept(d); }} />}
          {module === "Corrective Actions" && <NCCA deptScope={deptScope} risks={official} navigate={navigate} />}
          {module === "Reports & Analytics" && <Reports risks={official} navigate={navigate} />}
          {module === "Administration" && (deptScope ? <Card className="p-8 max-w-xl"><Lock size={20} className="text-slate-400 mb-3" /><div className="font-semibold text-slate-100">Administration is restricted</div><p className="text-sm text-slate-500 mt-1.5">The appetite limit, deadlines and review cycles are set by the Risk Specialist. The rules in force are shown wherever they apply.</p></Card> : <Admin />)}
          </div>
        </main>
      </div>

      <Assistant open={aiOpen} setOpen={setAiOpen} navigate={navigate} context={aiContext} />
      <RiskDrawer risk={selRisk && { ...selRisk }} risks={risks} onClose={() => setSelRisk(null)} openAsset={a => { setSelRisk(null); setSelAsset(a); }} />
      <AssetDrawer asset={selAsset && { ...selAsset }} onClose={() => setSelAsset(null)} openRisk={r => setSelRisk(r)} risks={risks} />
      <ChartGradients />
      <CommandPalette open={cmdOpen} setOpen={setCmdOpen} navigate={navigate} risks={official} openRisk={setSelRisk} />
      <Toaster />
    </div>
  );
}
