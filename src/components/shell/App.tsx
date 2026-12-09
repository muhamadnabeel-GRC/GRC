// @ts-nocheck
"use client";
import { useEffect, useMemo, useState } from "react";
import { Building2, Lock, Search, Sparkles, Target } from "lucide-react";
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
import { KRIS, seedRisks } from "@/data/risks";
import { residualClass } from "@/lib/methodology";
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
  const deptScope = (role === "Department Head" || role === "Risk / BCM Champion") ? myDept : role === "Normal Staff" ? myDept : null;
  const [navOpen, setNavOpen] = useState(false);
  const [govOpen, setGovOpen] = useState(true);
  const [aiOpen, setAiOpen] = useState(false);
  const [baseRisks, setRisks] = useState(seedRisks);
  // Risks added in the app (new submissions, ISMS escalations) are kept with the other saved records.
  const addedRisks = useGrc(s => s.addedRisks);
  const risks = useMemo(() => [...baseRisks, ...addedRisks.filter(a => !baseRisks.some(b => b.id === a.id))], [baseRisks, addedRisks]);
  // Restore saved edits (asset ratings, overrides, actions, audit trail) after mount.
  useEffect(() => { useGrc.persist.rehydrate(); }, []);
  // The acting user for audit entries follows the role selector until real auth lands.
  useEffect(() => { useGrc.getState().setUser(personaFor(role, myDept)); }, [role, myDept]);
  useEffect(() => {
    fetch("/api/risks")
      .then(res => (res.ok ? res.json() : Promise.reject(res.statusText)))
      .then(rows => {
        if (!rows.length) return;
        setRisks(rows.map(r => ({
          ...r,
          L: r.likelihood,
          I: r.impact,
          tier: r.tier,
          sharedWith: r.sharedWith || [],
          links: r.links || {},
        })));
      })
      .catch(() => { /* fall back to seed data */ });
  }, []);
  const createRisk = (r) => {
    const { L, I, ...rest } = r;
    fetch("/api/risks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...rest, likelihood: L, impact: I }),
    }).catch(() => {});
  };
  const [selRisk, setSelRisk] = useState(null);
  const [selAsset, setSelAsset] = useState(null);
  const [ermTab, setErmTab] = useState("Journey");
  const [bcmTab, setBcmTab] = useState("Journey");
  const [isTab, setIsTab] = useState("Journey");
  const [cmdOpen, setCmdOpen] = useState(false);

  const navigate = ({ module: m, tab }) => {
    setModule(m);
    if (tab) {
      if (m === "Enterprise Risk") setErmTab(tab);
      if (m === "Business Continuity") setBcmTab(tab);
      if (m === "Information Security") setIsTab(tab);
    }
  };

  useEffect(() => {
    const h = (e) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setCmdOpen(v => !v); } };
    window.addEventListener("keydown", h); return () => window.removeEventListener("keydown", h);
  }, []);

  const aiContext = useMemo(() => {
    const e = risks.map(r => ({ ...r, res: residualClass(r.L + r.I, r.ctrl) }));
    return `${e.length} risks (${e.filter(r => r.res === "Active Management").length} Active Management, ${e.filter(r => r.res === "Continuous Review").length} Continuous Review); top risk ERM-001 cyber disruption (Extreme); KRI breaches: ${KRIS.filter(k => k.status === "Red").map(k => k.name).join("; ")}; overdue actions: ${ACTIONS.filter(a => a.status === "Overdue").map(a => a.id + " " + a.desc).join("; ")}; BCM readiness 71%, ${BIA_ROWS.filter(b => b.critical).length} critical processes; compliance ISO31000 78%, ISO22301 71%, ISO27001 66%, NCEMA 74%. Current user role: ${role}, viewing module: ${module}.`;
  }, [risks, role, module]);

  return (
    <div className="h-screen flex text-slate-100" style={{ fontFamily: "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif", background: "#08161b" }}>
      <style>{`
        input:not([type=range]), textarea, select { background-color: rgba(10,30,34,0.66) !important; color: #e2e8f0; border-color: rgba(125,211,212,0.18); }
        input::placeholder, textarea::placeholder { color: #5b7780; }
        select option { background-color: #0e2329; color: #e2e8f0; }
        input[type=date]::-webkit-calendar-picker-indicator { filter: invert(.7); }
      `}</style>
      {/* Left hover nav — command-centre */}
      <nav onMouseEnter={() => setNavOpen(true)} onMouseLeave={() => setNavOpen(false)}
        className={`flex-shrink-0 transition-all duration-300 flex flex-col ${navOpen ? "w-60" : "w-16"}`}
        style={{ background: "linear-gradient(180deg,#0d2329,#08161b)", borderRight: "1px solid rgba(125,211,212,.10)" }}>
        <div className="flex items-center gap-2.5 px-4 h-16" style={{ borderBottom: "1px solid rgba(255,255,255,.06)" }}>
          <div className="w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0" style={{ background: "linear-gradient(135deg,#2dd4bf,#2dd4bf)", boxShadow: "0 0 16px rgba(45,212,191,.45)" }}><Target size={16} className="text-white" /></div>
          {navOpen && <div><div className="font-semibold text-sm leading-tight text-white">Keystone GRC</div><div className="text-xs text-slate-400 leading-tight">Govern · Assure · Recover</div></div>}
        </div>
        <div className="flex-1 py-3 space-y-0.5 px-2 overflow-y-auto">
          {MODULES.map(m => {
            const active = module === m.name;
            return (
              <button key={m.name} onClick={() => setModule(m.name)}
                className="w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all"
                style={active ? { background: "rgba(45,212,191,.12)", color: "#5eead4", boxShadow: "inset 2px 0 0 #2dd4bf" } : { color: "#94a3b8" }}
                onMouseEnter={e => { if (!active) { e.currentTarget.style.background = "rgba(255,255,255,.05)"; e.currentTarget.style.color = "#e2e8f0"; } }}
                onMouseLeave={e => { if (!active) { e.currentTarget.style.background = "transparent"; e.currentTarget.style.color = "#94a3b8"; } }}>
                <m.icon size={17} className="flex-shrink-0" />
                {navOpen && <span className="truncate">{m.name}</span>}
              </button>
            );
          })}
        </div>
        {navOpen && <div className="p-3 text-xs text-slate-500" style={{ borderTop: "1px solid rgba(255,255,255,.06)" }}>Generic enterprise prototype · all data illustrative</div>}
      </nav>

      {/* Center */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 flex items-center gap-3 px-5 flex-shrink-0" style={{ background: "rgba(8,22,27,.96)", borderBottom: "1px solid rgba(125,211,212,.10)" }}>
          <div className="flex items-center gap-2 rounded-xl px-3 py-2 flex-1 max-w-md cursor-pointer transition-colors" style={{ background: "rgba(255,255,255,.06)" }} onClick={() => setCmdOpen(true)}>
            <Search size={15} className="text-slate-400" />
            <span className="text-sm text-slate-400">Search or jump to…</span>
            <kbd className="text-xs text-slate-400 rounded px-1.5 py-0.5 ml-auto" style={{ background: "rgba(255,255,255,.07)", border: "1px solid rgba(255,255,255,.1)" }}>⌘K</kbd>
          </div>
          <div className="ml-auto flex items-center gap-3">
            <NotificationBell role={role} deptScope={deptScope} navigate={navigate} onOpenAll={() => setModule("My Work")} />
            <div className="hidden md:flex items-center gap-2 text-xs text-slate-400"><Building2 size={13} /> Demo Organization</div>
            <select value={role} onChange={e => { setRole(e.target.value); setModule("Dashboard"); }}
              className="text-sm rounded-xl px-3 py-2 font-medium focus:outline-none" style={{ background: "rgba(255,255,255,.06)", border: "1px solid rgba(255,255,255,.1)", color: "#e2e8f0" }}>
              {ROLES.map(r => <option key={r} style={{ color: "#e2e8f0" }}>{r}</option>)}
            </select>
            {(role === "Department Head" || role === "Risk / BCM Champion") && (
              <select value={myDept} onChange={e => setMyDept(e.target.value)}
                className="text-sm rounded-xl px-3 py-2 font-medium focus:outline-none" style={{ background: "rgba(255,255,255,.06)", border: "1px solid rgba(255,255,255,.1)", color: "#e2e8f0" }} title="Acting as department (demo)">
                {DEPTS.map(d => <option key={d} style={{ color: "#e2e8f0" }}>{d}</option>)}
              </select>
            )}
            <button onClick={() => setAiOpen(v => !v)} className="text-white rounded-xl p-2.5 transition-colors" style={{ background: "linear-gradient(135deg,#2dd4bf,#2dd4bf)", boxShadow: "0 0 14px rgba(45,212,191,.4)" }} title="AI assistant"><Sparkles size={16} /></button>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto" style={{ padding: 0 }}>
          <div className="p-6 min-h-full" style={{ background: "radial-gradient(1100px 600px at 84% -8%, rgba(45,212,191,.10), transparent 55%), radial-gradient(900px 600px at -8% 108%, rgba(34,150,160,.10), transparent 50%), #08161b" }}>
          {module === "Home" && <LandingHub navigate={navigate} role={role} />}
          {module === "Governance" && <Governance navigate={navigate} />}
          {module === "Dashboard" && <DashboardModule risks={risks} role={role} openRisk={setSelRisk} openAsset={setSelAsset} navigate={navigate} deptScope={deptScope} />}
          {module === "My Work" && <MyWork role={role} deptScope={deptScope} navigate={navigate} />}
          {module === "Learning & Development" && <Learning navigate={navigate} />}
          {module === "Activity Log" && <ActivityLog deptScope={deptScope} />}
          {module === "Relationship Graph" && <RelationshipGraph risks={risks} openRisk={setSelRisk} openAsset={setSelAsset} navigate={navigate} />}
          {module === "Enterprise Risk" && <ERM navigate={navigate} risks={risks} openAsset={setSelAsset} addRisk={r => { useGrc.getState().addRisk(r); createRisk(r); }} openRisk={setSelRisk} tab={ermTab} setTab={setErmTab} deptScope={deptScope} />}
          {module === "Business Continuity" && <BCM tab={bcmTab} setTab={setBcmTab} navigate={navigate} deptScope={deptScope} openRisk={setSelRisk} openAsset={setSelAsset} risks={risks} addRisk={r => { useGrc.getState().addRisk(r); createRisk(r); }} />}
          {module === "Information Security" && <InfoSec navigate={navigate} tab={isTab} setTab={setIsTab} openRisk={setSelRisk} risks={risks} deptScope={deptScope} openAsset={setSelAsset} addRisk={r => { useGrc.getState().addRisk(r); createRisk(r); }} />}
          {module === "Policies & Procedures" && <Policies risks={risks} deptScope={deptScope} navigate={navigate} openRisk={setSelRisk} />}
          {module === "Compliance Mapping" && (deptScope ? <Card className="p-8 max-w-xl"><Lock size={20} className="text-slate-400 mb-3" /><div className="font-semibold text-slate-100">Compliance mapping is managed centrally</div><p className="text-sm text-slate-500 mt-1.5">Clause-level mapping and evidence approval sit with the GRC Owner, CISO and BCM Specialist. Your department contributes through assigned corrective actions and evidence requests, which appear in your Corrective Actions module.</p></Card> : <Compliance />)}
          {module === "Incidents & Issues" && <Incidents navigate={navigate} deptScope={deptScope} />}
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
