// @ts-nocheck
"use client";
import { useEffect, useMemo, useState } from "react";
import { Building2, Lock, Search, Sparkles } from "lucide-react";
import { KeystoneMark } from "@/components/brand/KeystoneMark";
import { AssetDrawer } from "@/components/shell/AssetDrawer";
import { Assistant } from "@/components/shell/Assistant";
import { CommandPalette } from "@/components/shell/CommandPalette";
import { NotificationBell } from "@/components/shell/NotificationBell";
import { RiskDrawer } from "@/components/shell/RiskDrawer";
import { Toaster } from "@/components/shell/Toaster";
import { Card } from "@/components/ui/Card";
import { ACTIONS } from "@/data/actions";
import { BIA_ROWS } from "@/data/bia";
import { MODULES, ROLES } from "@/data/constants";
import { DEPTS } from "@/data/org";
import { KRIS } from "@/data/risks";
import { riskResidual } from "@/lib/methodology";
import { personaFor, useGrc } from "@/store/grc";
import { ActivityLog } from "@/modules/activity/ActivityLog";
import { Admin } from "@/modules/admin/Admin";
import { BCM } from "@/modules/bcm/BCM";
import { Compliance } from "@/modules/compliance/Compliance";
import { DashboardModule } from "@/modules/dashboard/DashboardModule";
import { ERM } from "@/modules/erm/ERM";
import { Governance } from "@/modules/governance/Governance";
import { RelationshipGraph } from "@/modules/graph/RelationshipGraph";
import { LandingHub } from "@/modules/home/LandingHub";
import { Incidents } from "@/modules/incidents/Incidents";
import { InfoSec } from "@/modules/isms/InfoSec";
import { Learning } from "@/modules/learning/Learning";
import { MyWork } from "@/modules/mywork/MyWork";
import { NCCA } from "@/modules/ncca/NCCA";
import { Policies } from "@/modules/policies/Policies";
import { Reports } from "@/modules/reports/Reports";

export default function App() {
  const [module, setModule] = useState("Home");
  const [role, setRole] = useState("GRC Administrator");
  const [myDept, setMyDept] = useState("Operations");
  const deptScope = (role === "Department Head" || role === "Risk / BCM Champion") ? myDept : (role === "Normal Staff" || role === "HSE Coordinator") ? myDept : null;
  const [navOpen, setNavOpen] = useState(false);
  const [govOpen, setGovOpen] = useState(true);
  const [aiOpen, setAiOpen] = useState(false);
  // The risk register lives with the other saved records, so edits in one module show everywhere.
  const risks = useGrc(s => s.risks);
  // Restore saved edits (risks, asset ratings, overrides, actions, audit trail) after mount.
  useEffect(() => { useGrc.persist.rehydrate(); }, []);
  // The acting user for audit entries follows the role selector until real auth lands.
  useEffect(() => { useGrc.getState().setUser(personaFor(role, myDept)); }, [role, myDept]);
  const addRisk = (r) => useGrc.getState().addRisk(r);
  const [selRisk, setSelRisk] = useState(null);
  const [selAsset, setSelAsset] = useState(null);
  const [ermTab, setErmTab] = useState("Journey");
  const [bcmTab, setBcmTab] = useState("Journey");
  const [isTab, setIsTab] = useState("Journey");
  const [polTab, setPolTab] = useState("Document library");
  const [incTab, setIncTab] = useState("Report an incident");
  const [cmdOpen, setCmdOpen] = useState(false);

  const navigate = ({ module: m, tab }) => {
    setModule(m);
    if (tab) {
      if (m === "Enterprise Risk") setErmTab(tab);
      if (m === "Business Continuity") setBcmTab(tab);
      if (m === "Information Security") setIsTab(tab);
      if (m === "Policies & Procedures") setPolTab(tab);
      if (m === "Incidents & Issues") setIncTab(tab);
    }
  };

  useEffect(() => {
    const h = (e) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setCmdOpen(v => !v); } };
    window.addEventListener("keydown", h); return () => window.removeEventListener("keydown", h);
  }, []);

  const aiContext = useMemo(() => {
    const e = risks.map(r => ({ ...r, res: riskResidual(r) }));
    return `${e.length} risks (${e.filter(r => r.res === "Active Management").length} Active Management, ${e.filter(r => r.res === "Continuous Review").length} Continuous Review); KRI breaches: ${KRIS.filter(k => k.status === "Red").map(k => k.name).join("; ")}; overdue actions: ${ACTIONS.filter(a => a.status === "Overdue").map(a => a.id + " " + a.desc).join("; ")}; BCM readiness 71%, ${BIA_ROWS.filter(b => b.critical).length} critical processes; compliance ISO31000 78%, ISO22301 71%, ISO27001 66%, NCEMA 74%. Current user role: ${role}, viewing module: ${module}.`;
  }, [risks, role, module]);

  return (
    <div className="h-screen flex text-slate-100 app-canvas">
      {/* Left hover nav: a frosted rail that opens on hover */}
      <nav onMouseEnter={() => setNavOpen(true)} onMouseLeave={() => setNavOpen(false)}
        className={`flex-shrink-0 transition-all duration-300 ease-out flex flex-col border-r border-white/80 ${navOpen ? "w-60" : "w-16"}`}
        style={{ background: "linear-gradient(180deg, rgba(255,255,255,0.78), rgba(255,255,255,0.56))", backdropFilter: "blur(18px) saturate(1.15)", boxShadow: "1px 0 0 rgba(40,52,90,0.06), 8px 0 28px -18px rgba(59,66,92,0.3)" }}>
        <div className="flex items-center gap-2.5 px-4 h-16 border-b border-line">
          <KeystoneMark size={34} className="flex-shrink-0 -ml-px" />
          {navOpen && <div><div className="font-semibold text-sm leading-tight text-slate-50">Keystone GRC</div><div className="text-xs text-slate-500 leading-tight">Govern · Assure · Recover</div></div>}
        </div>
        <div className="flex-1 py-3 space-y-1 px-2 overflow-y-auto">
          {MODULES.map(m => {
            const active = module === m.name;
            return (
              <button key={m.name} onClick={() => setModule(m.name)} title={navOpen ? undefined : m.name} aria-current={active ? "page" : undefined}
                className={`w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium ${active ? "btn-primary" : "text-slate-400 hover:bg-inset-2 hover:text-slate-100"}`}>
                <m.icon size={17} className="flex-shrink-0" />
                {navOpen && <span className="truncate">{m.name}</span>}
              </button>
            );
          })}
        </div>
        {navOpen && <div className="p-3 text-xs text-slate-500 border-t border-line">Generic enterprise prototype · all data illustrative</div>}
      </nav>

      {/* Center */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="relative z-30 h-16 flex items-center gap-3 px-6 flex-shrink-0 border-b border-white/80" style={{ background: "rgba(255,255,255,0.62)", backdropFilter: "blur(18px) saturate(1.15)", boxShadow: "0 1px 0 rgba(40,52,90,0.06)" }}>
          <button type="button" className="flex items-center gap-2 rounded-full px-4 py-2 flex-1 max-w-md cursor-pointer bg-white border border-slate-700 hover:border-slate-600 shadow-[0_1px_2px_rgba(40,52,90,0.05)] text-left" onClick={() => setCmdOpen(true)}>
            <Search size={15} className="text-slate-500" />
            <span className="text-sm text-slate-500">Search or jump to…</span>
            <kbd className="text-xs text-slate-500 rounded-md px-1.5 py-0.5 ml-auto bg-slate-800 border border-slate-700">⌘K</kbd>
          </button>
          <div className="ml-auto flex items-center gap-3">
            <NotificationBell role={role} deptScope={deptScope} navigate={navigate} onOpenAll={() => setModule("My Work")} />
            <div className="hidden md:flex items-center gap-2 text-xs text-slate-500"><Building2 size={13} /> Demo Organization</div>
            <select value={role} onChange={e => { setRole(e.target.value); setModule("Dashboard"); }} aria-label="Role"
              className="text-sm rounded-full border px-3.5 py-2 font-medium">
              {ROLES.map(r => <option key={r}>{r}</option>)}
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
          <div className="p-6 lg:px-8 lg:py-7 min-h-full">
          {module === "Home" && <LandingHub navigate={navigate} role={role} />}
          {module === "Governance" && <Governance navigate={navigate} />}
          {module === "Dashboard" && <DashboardModule risks={risks} role={role} openRisk={setSelRisk} openAsset={setSelAsset} navigate={navigate} deptScope={deptScope} />}
          {module === "My Work" && <MyWork role={role} deptScope={deptScope} navigate={navigate} />}
          {module === "Learning & Development" && <Learning navigate={navigate} />}
          {module === "Activity Log" && <ActivityLog deptScope={deptScope} />}
          {module === "Relationship Graph" && <RelationshipGraph risks={risks} openRisk={setSelRisk} openAsset={setSelAsset} navigate={navigate} />}
          {module === "Enterprise Risk" && <ERM navigate={navigate} risks={risks} openAsset={setSelAsset} addRisk={addRisk} openRisk={setSelRisk} tab={ermTab} setTab={setErmTab} deptScope={deptScope} />}
          {module === "Business Continuity" && <BCM tab={bcmTab} setTab={setBcmTab} navigate={navigate} deptScope={deptScope} openRisk={setSelRisk} openAsset={setSelAsset} risks={risks} addRisk={addRisk} />}
          {module === "Information Security" && <InfoSec navigate={navigate} tab={isTab} setTab={setIsTab} openRisk={setSelRisk} risks={risks} deptScope={deptScope} openAsset={setSelAsset} addRisk={addRisk} />}
          {module === "Policies & Procedures" && <Policies risks={risks} deptScope={deptScope} navigate={navigate} openRisk={setSelRisk} tab={polTab} setTab={setPolTab} />}
          {module === "Compliance Mapping" && (deptScope ? <Card className="p-8 max-w-xl"><Lock size={20} className="text-slate-400 mb-3" /><div className="font-semibold text-slate-100">Compliance mapping is managed centrally</div><p className="text-sm text-slate-500 mt-1.5">Clause-level mapping and evidence approval sit with the GRC Owner, CISO and BCM Specialist. Your department contributes through assigned corrective actions and evidence requests, which appear in your Corrective Actions module.</p></Card> : <Compliance />)}
          {module === "Incidents & Issues" && <Incidents navigate={navigate} tab={incTab} setTab={setIncTab} actAs={(r, d) => { setRole(r); if (DEPTS.includes(d)) setMyDept(d); }} />}
          {module === "Corrective Actions" && <NCCA deptScope={deptScope} risks={risks} />}
          {module === "Reports & Analytics" && <Reports risks={risks} navigate={navigate} />}
          {module === "Administration" && (deptScope ? <Card className="p-8 max-w-xl"><Lock size={20} className="text-slate-400 mb-3" /><div className="font-semibold text-slate-100">Administration is restricted</div><p className="text-sm text-slate-500 mt-1.5">Governance structure, workflow, taxonomy and standards configuration require the GRC Administrator role.</p></Card> : <Admin />)}
          </div>
        </main>
      </div>

      <Assistant open={aiOpen} setOpen={setAiOpen} navigate={navigate} context={aiContext} />
      <RiskDrawer risk={selRisk && { ...selRisk }} risks={risks} onClose={() => setSelRisk(null)} openAsset={a => { setSelRisk(null); setSelAsset(a); }} />
      <AssetDrawer asset={selAsset && { ...selAsset }} onClose={() => setSelAsset(null)} openRisk={r => setSelRisk(r)} risks={risks} />
      <CommandPalette open={cmdOpen} setOpen={setCmdOpen} navigate={navigate} risks={risks} openRisk={setSelRisk} />
      <Toaster />
    </div>
  );
}
