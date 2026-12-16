// @ts-nocheck
import { useMemo, useState } from "react";
import { Activity, AlertTriangle, ArrowRight, BarChart3, BookOpen, Eye, LayoutDashboard, Link2, Lock, Plus, Scale, Shield, Zap } from "lucide-react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, LabelList, PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Donut } from "@/components/charts/Donut";
import { StackedRows } from "@/components/charts/StackedRows";
import { grad, gradCss } from "@/components/charts/gradients";
import { TierStrip } from "@/components/charts/TierStrip";
import { Card } from "@/components/ui/Card";
import { Pill } from "@/components/ui/Pill";
import { ScopeBar } from "@/components/ui/ScopeBar";
import { SectionTitle } from "@/components/ui/SectionTitle";
import { Stat } from "@/components/ui/Stat";
import { TabBar } from "@/components/ui/TabBar";
import { INCIDENTS } from "@/data/actions";
import { ASSETS } from "@/data/assets";
import { soaCounts, soaInForce } from "@/lib/isms";
import { useIsms } from "@/store/isms";
import { useGrc } from "@/store/grc";
import { useAssessedStandards } from "@/store/assurance";
import { dueDate, isOverdue } from "@/lib/actions";
import { appetiteSummary } from "@/lib/riskWorkflow";
import { appetiteStatement } from "@/lib/settings";
import { InfoTip, MoreInfo } from "@/components/ui/InfoTip";
import { toBcps, toBiaRows } from "@/lib/continuity";
import { useBcm } from "@/store/bcm";
import { KRIS } from "@/data/risks";
import { residualClass, riskInherent, riskResidual, riskVisible, rtoPriority } from "@/lib/methodology";
import { CATEGORY_GROUPS, CATEGORY_GROUP_COLOR, categoryGroup } from "@/lib/riskTaxonomy";
import { LEVEL_FILL, RATE_COLORS, RES_COLORS } from "@/styles/theme";
import { useLinkageContext } from "@/store/useLinkage";
import { CriticalServices } from "@/modules/dashboard/CriticalServices";
import { ComplianceOverview, OpenRequirementsCard } from "@/modules/dashboard/ComplianceOverview";
import { IntegratedRiskTab } from "@/modules/dashboard/IntegratedRiskTab";
import { CardBand } from "@/components/ui/CardBand";

/* Tab names are written out in full, the same way the modules are named in the side menu. */
const DASH_TABS = ["Overview", "Integrated Risk", "Enterprise Risk", "Business Continuity", "Information Security"];
const DASH_TAB_ICONS = { "Overview": LayoutDashboard, "Integrated Risk": Link2, "Enterprise Risk": Shield, "Business Continuity": Activity, "Information Security": Lock };

export const DashboardModule = ({ risks, role, openRisk, openAsset, navigate, deptScope, startTab, startView }) => {
  const [tab, setTab] = useState(startTab || "Overview");
  const linkCtx = useLinkageContext(risks);
  const [drill, setDrill] = useState("All departments");
  const isMaster = !deptScope;
  const effDept = isMaster ? (drill === "All departments" ? null : drill) : deptScope;

  const scoped = risks.filter(r => riskVisible(r, effDept)).map(r => ({ ...r, score: r.L + r.I, res: riskResidual(r) }));
  const tier1 = scoped.filter(r => r.tier === 1);
  const tier2 = scoped.filter(r => r.tier === 2);
  const am = scoped.filter(r => r.res === "Active Management");
  const cr = scoped.filter(r => r.res === "Continuous Review");

  // Continuity figures come from the live impact analyses, plans and exercises.
  const bcmAnalyses = useBcm(s => s.analyses), bcmPlans = useBcm(s => s.plans), bcmExercises = useBcm(s => s.exercises);
  const biaRows = useMemo(() => toBiaRows(bcmAnalyses), [bcmAnalyses]).filter(b => !effDept || b.dept === effDept);
  const bcps = useMemo(() => toBcps({ plans: bcmPlans, exercises: bcmExercises }), [bcmPlans, bcmExercises]).filter(b => !effDept || b.dept === effDept);
  const [in90] = useState(() => new Date(Date.now() + 90 * 864e5).toISOString().slice(0, 10));
  const assets = ASSETS.filter(a => !effDept || a.dept === effDept);
  const assetDept = (name) => ASSETS.find(a => a.name === name)?.dept;
  const allIsRisks = useGrc(s => s.ismsRisks);
  const allActions = useGrc(s => s.actions);
  const settings = useGrc(s => s.settings);
  // Security control figures come from the Statement of Applicability version in force.
  const soaNow = soaCounts(soaInForce(useIsms(s => s.soa)));
  // Compliance figures follow the requirement assessments recorded in Compliance Mapping.
  const standards = useAssessedStandards();
  const todayIso = new Date().toISOString().slice(0, 10);
  const isRisks = allIsRisks.filter(r => !effDept || assetDept(r.asset) === effDept || (r.erm && scoped.some(x => x.id === r.erm)));
  const incidents = INCIDENTS.filter(i => !effDept || i.dept === effDept);
  const actions = allActions.filter(a => !effDept || (a.risk && scoped.some(r => r.id === a.risk)));
  // Overdue is worked out from the date in force, the same way the Corrective Actions page does it.
  const overdue = actions.filter(a => isOverdue(a, todayIso));
  const kris = KRIS.filter(k => scoped.some(r => r.id === k.risk));

  /* Every risk falls in one of the six main categories, so the slices always add up to the register. */
  const byCat = CATEGORY_GROUPS.map(g => ({ name: g, count: scoped.filter(r => categoryGroup(r.category) === g).length, color: CATEGORY_GROUP_COLOR[g] }));
  const uncategorised = scoped.length - byCat.reduce((n, c) => n + c.count, 0);
  if (uncategorised > 0) byCat.push({ name: "Other", count: uncategorised, color: "#9aa0ad" });
  const resDist = Object.keys(RES_COLORS).map(k => ({ name: k.replace("No Major Concern", "No Concern").replace("Periodic Monitoring", "Periodic").replace("Continuous Review", "Cont. Review").replace("Active Management", "Active Mgmt"), full: k, count: scoped.filter(r => r.res === k).length }));
  const spider = [
    { dim: "Preventive", v: 7.2 }, { dim: "Detective", v: 5.8 }, { dim: "Corrective", v: 6.1 },
    { dim: "Directive", v: 7.8 }, { dim: "Automated", v: 4.9 }, { dim: "Manual", v: 6.6 },
  ];
  const scopeName = effDept || "Organization";
  // Open the risk register already narrowed to what a tile counts. An administrator who has
  // drilled into one department keeps that department's view (its own risks and those shared with it).
  const toRegister = (filter) => navigate({ module: "Enterprise Risk", tab: "Risk Register", filter: { ...filter, ...(isMaster && effDept ? { scope: effDept } : {}) } });

  /* ── Normal staff: simple landing, no exposure to registers ── */
  if (role === "Normal Staff") {
    return (
      <div className="max-w-2xl mx-auto">
        <SectionTitle icon={Shield} title="Welcome, Alex" sub="What would you like to do today?" />
        <div className="grid grid-cols-2 gap-3">
          {[
            { icon: Plus, t: "Report a risk", d: "Spotted something that could go wrong? Tell us in plain language.", go: { module: "Enterprise Risk", tab: "Identify a Risk" } },
            { icon: AlertTriangle, t: "Report an incident or issue", d: "Something already happened? Log it so we can respond.", go: { module: "Incidents & Issues", tab: "Report an incident" } },
            { icon: BookOpen, t: "Guides", d: "Short, practical guides to reporting a risk or an incident.", go: { module: "Learning & Development" } },
            { icon: Eye, t: "What I have raised", d: "See where the things you raised stand, and anything waiting for you.", go: { module: "My Work" } },
          ].map(c => (
            <Card key={c.t} className="p-5" onClick={() => navigate(c.go)}>
              <c.icon size={20} className="text-teal-300 mb-3" />
              <div className="font-semibold text-slate-100">{c.t}</div>
              <div className="text-sm text-slate-500 mt-1">{c.d}</div>
            </Card>
          ))}
        </div>
        <p className="text-xs text-slate-400 mt-4">Registers, dashboards and plans are kept by your Department Head, the Champions and the Risk Specialist. What you report goes to them to confirm.</p>
      </div>
    );
  }

  return (
    <div>
      <SectionTitle icon={BarChart3}
        title={isMaster ? "GRC Dashboard — " + scopeName : `${deptScope} — ${role === "Department Head" ? "Department Cockpit" : "Champion Workspace"}`}
        sub={isMaster ? "Organization-wide picture with drill-down to any department." : "Your department's risks, continuity and security posture — plus enterprise risks shared with you."} />
      <ScopeBar isMaster={isMaster} drill={drill} setDrill={setDrill} dept={deptScope} />
      <TabBar tabs={DASH_TABS} icons={DASH_TAB_ICONS} active={tab} onChange={setTab} />

      {tab === "Integrated Risk" && <IntegratedRiskTab risks={scoped} ctx={linkCtx} openRisk={openRisk} openAsset={openAsset} navigate={navigate} startView={startView} />}

      {/* ════ CENTRALIZED OVERVIEW — leader-first posture across Risk · BCM · InfoSec · Compliance ════ */}
      {/* ════ CENTRALIZED OVERVIEW — leader posture: how healthy, where's the exposure, what's critical ════ */}
      {tab === "Overview" && (() => {
        const SEV = { "Active Management": 10, "Continuous Review": 7, "Periodic Monitoring": 4, "No Major Concern": 1 };
        const exposure = scoped.length ? scoped.reduce((s, r) => s + SEV[r.res], 0) / (scoped.length * 10) : 0;
        const rmScore = Math.round((1 - exposure) * 100);
        const SYSTEM_TAB = { erm: "Enterprise Risk", bcms: "Business Continuity", isms: "Information Security" };
        const openMapping = () => navigate({ module: "Compliance Mapping" });
        const finalBands = Object.keys(RES_COLORS).reverse().map(k => [k, k, RES_COLORS[k].dot]);
        const finalDist = finalBands.map(([name, cls, color]) => ({ name, color, count: scoped.filter(r => r.res === cls).length }));
        const catPie = byCat.map(c => ({ name: c.name, value: c.count, color: c.color }));
        const critRisks = [...scoped].filter(r => r.res === "Active Management" || r.res === "Continuous Review").sort((a, b) => b.score - a.score).slice(0, 4);
        const critProc = biaRows.filter(b => b.critical).slice(0, 4);
        const critAssets = assets.filter(a => a.crit === "Critical").slice(0, 4);
        const exp0 = Math.max(8, 100 - rmScore);
        const trend = [exp0 + 11, exp0 + 14, exp0 + 9, exp0 + 12, exp0 + 6, exp0 + 4, exp0 + 2, exp0].map((v, i) => ({ m: ["−7", "−6", "−5", "−4", "−3", "−2", "−1", "now"][i], v: Math.max(2, Math.round(v)) }));
        const finalPie = finalDist.map(f => ({ name: f.name, value: f.count, color: f.color }));
        // Where the same risks sit: by department, or by section once the page is narrowed to one department.
        const placeOf = (r) => (effDept ? r.section || "No section recorded" : r.dept);
        const byPlace = [...new Set(scoped.map(placeOf))]
          .map(name => ({ name, parts: finalBands.map(([band, cls, color]) => ({ name: band, value: scoped.filter(r => placeOf(r) === name && r.res === cls).length, color })) }))
          .sort((a, b) => b.parts.reduce((n, p) => n + p.value, 0) - a.parts.reduce((n, p) => n + p.value, 0));
        const placeCount = byPlace.length;
        byPlace.splice(8);
        return (
          <div className="space-y-4">
            {/* Compliance first: the integrated figure, then the three management systems side by side */}
            <ComplianceOverview standards={standards} department={effDept} canOpenMapping={isMaster} onOpenSystem={(id) => setTab(SYSTEM_TAB[id])} onOpenMapping={openMapping} />

            <div className="flex items-center gap-3 pt-2">
              <span className="text-xs font-semibold uppercase tracking-[0.08em] text-slate-400">Risk and resilience in detail</span>
              <span className="h-px flex-1 bg-inset-2" />
              <span className="text-xs text-slate-500">{scopeName}</span>
            </div>

            {/* Three charts side by side: how serious, what kind, and where */}
            <div className="grid lg:grid-cols-3 gap-4">
              <Card className="p-5 flex flex-col">
                <CardBand title="Risk posture" hint="Residual risk across the register (after controls)" />
                <div className="flex-1 flex flex-col justify-center"><Donut data={finalPie} unit="total risks" /></div>
              </Card>

              <Card className="p-5 flex flex-col">
                <CardBand title="Risk by category" hint="The same risks, by main category" />
                <div className="flex-1 flex flex-col justify-center"><Donut data={catPie} unit="total risks" /></div>
              </Card>

              <Card className="p-5 flex flex-col" data-risk-by-place>
                <CardBand title={effDept ? "Risk by section" : "Risk by department"} hint={effDept ? "The same risks, by the section that owns them" : "The same risks, by the department that owns them"}
                  tip={<InfoTip term={effDept ? "Risk by section" : "Risk by department"} text="Each bar is one owner's residual risks, split by the same four attention levels as the risk posture ring. All bars share one scale, so a longer bar means more risks. The figure at the end is the total." />} />
                <div className="flex-1 flex flex-col justify-center">
                  <StackedRows rows={byPlace} legend={finalDist.map(f => ({ name: f.name, color: f.color }))} unit="risk" empty="No risks in view."
                    onSelect={!effDept && isMaster ? (name) => setDrill(name) : undefined} />
                  <p className="text-[11px] text-slate-500 text-center mt-2">{placeCount > 8 ? `The 8 with the most risks, of ${placeCount}. ` : ""}{!effDept && isMaster ? "Click a department to narrow the page to it." : ""}</p>
                </div>
              </Card>
            </div>

            {/* The trend beside the requirements that hold the compliance score back */}
            <div className="grid lg:grid-cols-12 gap-4">
              <Card className="p-5 lg:col-span-7 flex flex-col">
                <CardBand title="Residual exposure trend" hint="Last 8 review cycles · lower is better" />
                <div className="flex-1 min-h-[220px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={trend} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                      <defs>
                        <linearGradient id="expFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#419b90" stopOpacity={0.45} />
                          <stop offset="100%" stopColor="#419b90" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid stroke="rgba(44, 46, 58,0.06)" vertical={false} />
                      <XAxis dataKey="m" tick={{ fontSize: 10, fill: "#8a94ab" }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 10, fill: "#8a94ab" }} axisLine={false} tickLine={false} />
                      <Tooltip formatter={(v) => [`${v}% exposure`, ""]} contentStyle={{ fontSize: 12, borderRadius: 10, background: "#ffffff", border: "1px solid rgba(44, 46, 58,0.14)", color: "#26315c" }} />
                      <Area type="monotone" dataKey="v" stroke="#419b90" strokeWidth={2.5} fill="url(#expFill)" dot={{ r: 2.5, fill: "#4bb2a4" }} activeDot={{ r: 4 }} />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </Card>

              <div className="lg:col-span-5">
                <OpenRequirementsCard standards={standards} limit={4} canOpenMapping={isMaster} onOpenMapping={openMapping} />
              </div>
            </div>

            {/* Row 4 — critical highlights */}
            <div className="grid lg:grid-cols-3 gap-4">
              <Card className="p-5">
                <CardBand title="Risks needing attention" icon={Shield} tone="danger" />
                <div className="space-y-2">
                  {critRisks.length === 0 && <div className="text-xs text-slate-500">None outstanding.</div>}
                  {critRisks.map(r => (
                    <button key={r.id} onClick={() => openRisk(r)} className="w-full text-left flex items-center gap-2.5 rounded-xl px-2.5 py-2 hover:bg-inset transition-colors">
                      <span className="w-1.5 h-8 rounded-full" style={{ background: RES_COLORS[r.res].dot }} />
                      <span className="min-w-0 flex-1"><span className="block text-sm text-slate-200 truncate">{r.title}</span><span className="block text-xs text-slate-500">{r.id} · {r.dept}</span></span>
                      <span className="text-xs font-medium px-2 py-0.5 rounded-full" style={{ background: RES_COLORS[r.res].bg, color: RES_COLORS[r.res].text }}>{r.score}</span>
                    </button>
                  ))}
                </div>
              </Card>
              <Card className="p-5">
                <CardBand title="Time-critical processes" icon={Activity} tone="progress" />
                <div className="space-y-2">
                  {critProc.length === 0 && <div className="text-xs text-slate-500">None flagged.</div>}
                  {critProc.map((b, i) => (
                    <div key={i} className="flex items-center gap-2.5 rounded-xl px-2.5 py-2">
                      <span className="w-1.5 h-8 rounded-full bg-cyan-400" />
                      <span className="min-w-0 flex-1"><span className="block text-sm text-slate-200 truncate">{b.process || b.title || b.name || "Critical process"}</span><span className="block text-xs text-slate-500">{b.dept}{b.rto != null ? ` · RTO ${b.rto}h` : ""}</span></span>
                    </div>
                  ))}
                </div>
              </Card>
              <Card className="p-5">
                <CardBand title="Critical assets" icon={Lock} tone="teal" />
                <div className="space-y-2">
                  {critAssets.length === 0 && <div className="text-xs text-slate-500">None classified critical.</div>}
                  {critAssets.map(a => (
                    <div key={a.id} className="flex items-center gap-2.5 rounded-xl px-2.5 py-2">
                      <span className="w-1.5 h-8 rounded-full bg-teal-400" />
                      <span className="min-w-0 flex-1"><span className="block text-sm text-slate-200 truncate">{a.name}</span><span className="block text-xs text-slate-500">{a.type} · {a.classification}</span></span>
                    </div>
                  ))}
                </div>
              </Card>
            </div>

            {/* Critical services & systems — what the organization cannot be without */}
            <CriticalServices ctx={linkCtx} dept={effDept} openRisk={openRisk} openAsset={openAsset} navigate={navigate} />
          </div>
                );
      })()}
      {tab === "Enterprise Risk" && (
        <div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
            <Stat label="Tier 1 · Organizational" value={tier1.length} sub="Executive ownership · committee oversight" tone="#2e736c" onClick={() => toRegister({ tier: 1 })} hint="Open the register showing only Tier 1 risks" />
            <Stat label="Tier 2 · Departmental" value={tier2.length} sub="Managed within the department or section" tone="#295f9e" onClick={() => toRegister({ tier: 2 })} hint="Open the register showing only Tier 2 risks" />
            <Stat label="Risks requiring treatment" value={am.length + cr.length} sub="Continuous Review or Active Management" tone="#a3532b" onClick={() => toRegister({ priority: true })} hint="Open the register showing only these risks" />
            <Stat label="Risk indicators in breach" value={kris.filter(k => k.status === "Red").length} sub={`${kris.filter(k => k.status === "Amber").length} more at amber (warning)`} tone="#a2433e" onClick={() => navigate({ module: "Enterprise Risk", tab: "KRI Monitoring" })} hint="Open risk indicator monitoring" />
          </div>
          {/* Risk appetite: where the risks in scope stand against the limit */}
          {(() => {
            const ap = appetiteSummary(scoped, settings, todayIso);
            const parts = [
              { label: "Within appetite", value: ap.within, color: "#3aa273" },
              { label: "Above appetite, with an approved plan", value: ap.treating, color: "#3b7fc4" },
              { label: "Above appetite, no approved plan", value: ap.noPlan, color: "#d67e4a" },
              { label: "Above appetite, accepted", value: ap.accepted, color: "#d5a34a" },
              { label: "Above appetite, treatment overdue", value: ap.overdue, color: "#b5414d" },
            ];
            const go = () => navigate({ module: "Enterprise Risk", tab: "Approvals & Reviews" });
            return (
              <div data-appetite-card className="mb-4">
                <Card className="p-5" onClick={go}>
                  <CardBand icon={Scale} tone="teal" title="Risk appetite"
                    hint={`${ap.assessed} ${ap.assessed === 1 ? "risk" : "risks"} with a released assessment in ${scopeName === "Organization" ? "the organization" : scopeName}, of which ${ap.above} above appetite`}
                    right={<MoreInfo label="The appetite rule">{appetiteStatement(settings)} A risk is counted once its assessment has been released. “With an approved plan” includes plans whose actions are all completed and that wait for a new assessment; “no approved plan” includes plans still waiting for approval and acceptances requested or expired.</MoreInfo>} />
                  {ap.assessed > 0 ? (
                    <div className="flex h-2.5 gap-[2px] mb-4" role="img" aria-label={parts.map(p => `${p.value} ${p.label.toLowerCase()}`).join(", ")}>
                      {parts.filter(p => p.value > 0).map(p => <span key={p.label} className="h-full rounded-full" style={{ flexGrow: p.value, flexBasis: 0, background: gradCss(p.color) }} />)}
                    </div>
                  ) : <div className="h-2.5 rounded-full bg-inset-2 mb-4" />}
                  <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                    {parts.map(p => (
                      <div key={p.label} data-appetite-figure={p.label} className="rounded-xl bg-inset px-3 py-2.5">
                        <div className="flex items-center gap-2"><span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: gradCss(p.color, 135) }} /><span className="text-2xl font-semibold text-slate-50 tabular-nums leading-none">{p.value}</span></div>
                        <div className="text-xs text-slate-400 mt-1.5 leading-snug">{p.label}</div>
                      </div>
                    ))}
                  </div>
                  <button type="button" onClick={(e) => { e.stopPropagation(); go(); }} className="mt-3 text-xs font-semibold text-teal-300 hover:underline inline-flex items-center gap-1">Open Approvals &amp; Reviews <ArrowRight size={12} aria-hidden="true" /></button>
                </Card>
              </div>
            );
          })()}
          {(() => {
            const ratingDist = ["Extreme", "Significant", "Moderate", "Low"].map(k => ({ name: k, count: scoped.filter(r => riskInherent(r) === k).length }));
            const catPie = byCat.map(c => ({ name: c.name, value: c.count, color: c.color }));
            const deptBar = Object.entries(scoped.reduce((m, r) => ((m[r.dept] = (m[r.dept] || 0) + 1), m), {})).map(([name, count]) => ({ name: name.length > 12 ? name.slice(0, 11) + "…" : name, count }));
            return (
              <div className="grid lg:grid-cols-3 gap-4 mb-4">
                <Card className="p-5">
                  <CardBand title="Inherent rating" hint="Risks by how serious they are before controls. Click a bar to list them." />
                  <ResponsiveContainer width="100%" height={190}>
                    <BarChart data={ratingDist} margin={{ top: 20 }}>
                      <XAxis dataKey="name" tick={{ fontSize: 10, fill: "#8a94ab" }} axisLine={false} tickLine={false} /><YAxis hide allowDecimals={false} />
                      <Tooltip cursor={{ fill: "rgba(44, 46, 58,0.06)" }} />
                      <Bar dataKey="count" name="Risks" radius={[6, 6, 0, 0]} barSize={42} cursor="pointer" onClick={(d) => toRegister({ inherent: d.name })}>{ratingDist.map(d => <Cell key={d.name} fill={grad(LEVEL_FILL[d.name])} />)}<LabelList dataKey="count" position="top" style={{ fontSize: 11, fill: "#414b66", fontWeight: 600 }} /></Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </Card>
                <Card className="p-5">
                  <CardBand title="Risk by category" />
                  <Donut data={catPie} unit="total risks" size={176} legend="side" />
                </Card>
                <Card className="p-5">
                  <CardBand title="Risk by department" />
                  <ResponsiveContainer width="100%" height={190}>
                    <BarChart data={deptBar} layout="vertical" margin={{ left: 8, right: 16 }}>
                      <XAxis type="number" hide allowDecimals={false} /><YAxis type="category" dataKey="name" width={90} tick={{ fontSize: 10, fill: "#8a94ab" }} axisLine={false} tickLine={false} />
                      <Tooltip cursor={{ fill: "rgba(44, 46, 58,0.06)" }} /><Bar dataKey="count" radius={[0, 6, 6, 0]} fill={grad("#419b90", "h")} barSize={13}><LabelList dataKey="count" position="right" style={{ fontSize: 10, fill: "#8a94ab" }} /></Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </Card>
              </div>
          ); })()}
          <Card className="p-5 mb-4">
            <CardBand title="Needs attention" hint="Risks under Active Management, risk indicators in breach and overdue corrective actions in this scope." icon={Zap} tone="attention" />
            <div className="grid md:grid-cols-2 gap-2">
              {[
                ...am.map(r => ({ sev: "critical", label: `${r.id} · ${r.title}`, sub: "Residual level Active Management: needs an approved plan or acceptance", go: () => openRisk(r) })),
                ...kris.filter(k => k.status === "Red").map(k => ({ sev: "high", label: k.name, sub: `Risk indicator in breach · ${k.risk}`, go: () => navigate({ module: "Enterprise Risk", tab: "KRI Monitoring" }) })),
                ...overdue.map(a => ({ sev: "high", label: `${a.id} · ${a.desc}`, sub: `Corrective action overdue since ${dueDate(a)} · owner ${a.owner}`, go: () => navigate({ module: "Corrective Actions" }) })),
              ].slice(0, 6).map((a, i) => (
                <button key={i} onClick={a.go} className="list-row text-left rounded-xl px-3 py-2.5 flex gap-2.5">
                  <span className="w-2 h-2 rounded-full mt-1.5 flex-shrink-0" style={{ background: a.sev === "critical" ? "#cb6765" : "#d67e4a" }} />
                  <span className="min-w-0"><span className="block text-sm text-slate-100 font-medium truncate">{a.label}</span><span className="block text-xs text-slate-400 truncate">{a.sub}</span></span>
                </button>
              ))}
              {am.length + kris.filter(k => k.status === "Red").length + overdue.length === 0 && <div className="text-sm text-slate-400">Nothing needs attention in this scope.</div>}
            </div>
          </Card>
          <div className="mb-4"><TierStrip tier1={tier1} tier2={tier2} openRisk={openRisk} /></div>
          <div className="grid lg:grid-cols-3 gap-4">
            <Card className="p-5">
              <CardBand title="Residual distribution" />
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={resDist}>
                  <XAxis dataKey="name" tick={{ fontSize: 10, fill: "#8a94ab" }} axisLine={false} tickLine={false} /><YAxis hide allowDecimals={false} />
                  <Tooltip cursor={{ fill: "rgba(44, 46, 58,0.06)" }} />
                  <Bar dataKey="count" radius={[6, 6, 0, 0]}>{resDist.map(d => <Cell key={d.full} fill={grad(RES_COLORS[d.full].dot)} />)}</Bar>
                </BarChart>
              </ResponsiveContainer>
            </Card>
            <Card className="p-5">
              <CardBand title={<>Control effectiveness <span className="text-slate-400 font-normal">(10 = fully effective)</span></>} />
              <ResponsiveContainer width="100%" height={200}>
                <RadarChart data={spider} outerRadius={72}>
                  <PolarGrid stroke="rgba(44, 46, 58,0.08)" /><PolarAngleAxis dataKey="dim" tick={{ fontSize: 11, fill: "#8a94ab" }} />
                  <Radar dataKey="v" stroke="#419b90" fill="#419b90" fillOpacity={0.25} />
                </RadarChart>
              </ResponsiveContainer>
            </Card>
            <Card className="p-5">
              <CardBand title="KRI status in scope" />
              {kris.length ? kris.map(k => (
                <div key={k.name} className="flex items-center justify-between border-b border-line py-2 text-sm">
                  <span className="text-slate-300 text-xs flex-1 pr-2">{k.name}</span>
                  <span className={`text-xs rounded-full px-2 py-0.5 font-semibold ${k.status === "Red" ? "bg-rose-900 text-rose-300" : k.status === "Amber" ? "bg-amber-900 text-amber-300" : "bg-emerald-900 text-emerald-300"}`}>{k.status}</span>
                </div>
              )) : <div className="text-xs text-slate-400">No KRIs configured for risks in scope.</div>}
              <button onClick={() => navigate({ module: "Enterprise Risk", tab: "KRI Monitoring" })} className="mt-3 text-xs font-medium text-teal-300 hover:underline">Open KRI monitoring →</button>
            </Card>
          </div>
          <Card className="p-5 mt-4">
            <CardBand title="How the two tiers work together" />
            <p className="text-sm text-slate-300">Tier 2 risks are identified, assessed and treated inside one department. Tier 1 risks affect the organization as a whole: the Risk Committee endorses them before they enter the register, and they are visible to every department they are shared with. Being above appetite does not change the tier of a risk. It means the risk needs an approved mitigation plan or an approved acceptance, as the Risk appetite card above shows.</p>
          </Card>
        </div>
      )}

      {/* ════ BCM TAB ════ */}
      {tab === "Business Continuity" && (
        <div>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-4">
            <Stat label="Processes with a BIA started" value={`${biaRows.filter(b => b.status !== "Not Started").length} of ${biaRows.length || 0}`} tone="#2e736c" onClick={() => navigate({ module: "Business Continuity", tab: "Business Impact Analysis" })} hint="Open the business impact analyses" />
            <Stat label="Critical processes" value={biaRows.filter(b => b.critical).length} onClick={() => navigate({ module: "Business Continuity", tab: "Critical Processes" })} hint="Open the critical processes" />
            <Stat label="Continuity plans approved" value={`${bcps.filter(b => b.status === "Approved").length} of ${bcps.length || 0}`} onClick={() => navigate({ module: "Business Continuity", tab: "Business Continuity Plans" })} hint="Open the business continuity plans" />
            <Stat label="Processes with a recovery gap" value={biaRows.filter(b => b.gap).length} tone="#a3532b" onClick={() => navigate({ module: "Business Continuity", tab: "Critical Processes" })} hint="Open the critical processes, where each gap is flagged" />
            <Stat label="Exercises due within 90 days" value={bcps.filter(b => b.nextTest && b.nextTest < in90).length} onClick={() => navigate({ module: "Business Continuity", tab: "Testing & Exercises" })} hint="Open testing and exercises" />
          </div>
          {(() => {
            const tiers = ["Platinum", "Gold", "Silver", "Bronze"];
            const tierColor = { Platinum: "#419ab1", Gold: "#d5a34a", Silver: "#68728a", Bronze: "#a85c2e" };
            const tierBar = tiers.map(t => ({ name: t, count: biaRows.filter(b => { const p = rtoPriority(b.rto); return p && p.t === t; }).length }));
            const critPie = [{ name: "Critical", value: biaRows.filter(b => b.critical).length, color: "#a2433e" }, { name: "Non-critical", value: biaRows.filter(b => !b.critical).length, color: "#56607a" }];
            const statuses = Array.from(new Set(biaRows.map(b => b.status)));
            const stColor = { "Approved": "#44a480", "Under Review": "#d5a34a", "Not Started": "#414b66", "Draft": "#8a94ab" };
            const statusPie = statuses.map(s => ({ name: s, value: biaRows.filter(b => b.status === s).length, color: stColor[s] || "#295f9e" }));
            return (
              <div className="grid lg:grid-cols-3 gap-4 mb-4">
                <Card className="p-5">
                  <CardBand title="Processes by recovery priority" />
                  <ResponsiveContainer width="100%" height={190}>
                    <BarChart data={tierBar} margin={{ top: 10 }}><XAxis dataKey="name" tick={{ fontSize: 10, fill: "#8a94ab" }} axisLine={false} tickLine={false} /><YAxis hide allowDecimals={false} /><Tooltip cursor={{ fill: "rgba(44, 46, 58,0.06)" }} /><Bar dataKey="count" radius={[6, 6, 0, 0]} barSize={40}>{tierBar.map(d => <Cell key={d.name} fill={grad(tierColor[d.name])} />)}<LabelList dataKey="count" position="top" style={{ fontSize: 11, fill: "#414b66", fontWeight: 600 }} /></Bar></BarChart>
                  </ResponsiveContainer>
                </Card>
                <Card className="p-5">
                  <CardBand title="Process criticality" />
                  <Donut data={critPie} unit="processes" size={176} legend="side" />
                </Card>
                <Card className="p-5">
                  <CardBand title="BIA status" />
                  <Donut data={statusPie} unit="impact analyses" size={176} legend="side" />
                </Card>
              </div>
          ); })()}
          <div className="grid lg:grid-cols-2 gap-4">
            <Card className="p-5">
              <CardBand title="Critical processes & recovery objectives" />
              {biaRows.filter(b => b.critical).length ? biaRows.filter(b => b.critical).sort((a, b) => a.rto - b.rto).map(b => (
                <div key={b.id} className="flex items-center justify-between border-b border-line py-2.5 text-sm">
                  <div className="min-w-0"><div className="text-slate-100 font-medium truncate">{b.process}</div><div className="text-xs text-slate-400">{b.dept}</div></div>
                  <div className="flex items-center gap-2 text-xs flex-shrink-0">
                    <span className="bg-inset-2 rounded-full px-2 py-0.5 text-slate-300">Back within {b.rto === 168 ? "1 week" : b.rto + "h"}</span>
                    {b.gap ? <span className="bg-orange-900 text-orange-300 rounded-full px-2 py-0.5">Recovery gap</span> : <span className="bg-emerald-900 text-emerald-300 rounded-full px-2 py-0.5">Meets target</span>}
                  </div>
                </div>
              )) : <div className="text-xs text-slate-400">No critical processes in scope.</div>}
              <button onClick={() => navigate({ module: "Business Continuity", tab: "Business Impact Analysis" })} className="mt-3 text-xs font-medium text-teal-300 hover:underline">Open BIA module →</button>
            </Card>
            <Card className="p-5">
              <CardBand title="Plan & test status" />
              {bcps.length ? bcps.map(b => (
                <div key={b.id} className="rounded-xl border border-slate-700 p-3 mb-2">
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-slate-100 font-medium">{b.process}</span>
                    <span className={`text-xs rounded-full px-2 py-0.5 font-medium ${b.status === "Approved" ? "bg-emerald-900 text-emerald-300" : "bg-inset-2 text-slate-500"}`}>{b.status}</span>
                  </div>
                  <div className="text-xs text-slate-400 mt-1">{b.lastTest ? `Last tested ${b.lastTest} (result: ${b.testResult})` : "Never tested"} · next test {b.nextTest}</div>
                </div>
              )) : <div className="text-xs text-slate-400">No continuity plans in scope.</div>}
              <div className="mt-2 text-xs text-slate-500 bg-inset-2 rounded-lg px-2.5 py-2">Continuity gaps in scope are linked to {scoped.filter(r => /continuity/i.test(r.category)).map(r => r.id).join(", ") || "the risk register"} and tracked through corrective actions.</div>
            </Card>
          </div>
        </div>
      )}

      {/* ════ INFOSEC TAB ════ */}
      {tab === "Information Security" && (
        <div>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-4">
            <Stat label="Assets in scope" value={assets.length} sub={`${assets.filter(a => a.crit === "Critical").length} critical assets`} tone="#2e736c" onClick={() => navigate({ module: "Information Security", tab: "Asset Inventory" })} hint="Open the asset inventory" />
            <Stat label="Information security risks" value={isRisks.length} onClick={() => navigate({ module: "Information Security", tab: "Risk Assessment" })} hint="Open the security risk assessment" />
            <Stat label="Security risks needing treatment" value={isRisks.filter(r => ["Continuous Review", "Active Management"].includes(residualClass(r.inherent, r.ctrl))).length} tone="#a3532b" onClick={() => navigate({ module: "Information Security", tab: "Risk Assessment" })} hint="Open the security risk assessment" />
            <Stat label="Assets that must stay available" value={assets.filter(a => a.A >= 5).length} sub="feed business continuity" onClick={() => navigate({ module: "Information Security", tab: "Asset Inventory" })} hint="Open the asset inventory" />
            <Stat label="Security controls implemented" value={`${soaNow.implemented} of ${soaNow.applicable}`} sub={effDept ? "organization-wide figure" : "from the Statement of Applicability"} onClick={() => navigate({ module: "Information Security", tab: "Statement of Applicability" })} hint="Open the Statement of Applicability" />
          </div>
          {(() => {
            const resBar = Object.keys(RES_COLORS).map(k => ({ name: k.replace("No Major Concern", "No Concern").replace("Periodic Monitoring", "Periodic").replace("Continuous Review", "Cont. Rev").replace("Active Management", "Active"), full: k, count: isRisks.filter(r => residualClass(r.inherent, r.ctrl) === k).length }));
            const critPie = [{ name: "Critical", value: assets.filter(a => a.crit === "Critical").length, color: "#a2433e" }, { name: "High", value: assets.filter(a => a.crit === "High").length, color: "#a3532b" }, { name: "Medium", value: assets.filter(a => a.crit !== "Critical" && a.crit !== "High").length, color: "#56607a" }];
            const soaPie = [{ name: "Implemented", value: soaNow.implemented, color: "#44a480" }, { name: "Partly implemented", value: soaNow.partly, color: "#d5a34a" }, { name: "Planned", value: soaNow.planned, color: "#3b7fc4" }, { name: "Not implemented", value: soaNow.notImplemented, color: "#cf6f6f" }, { name: "Excluded", value: soaNow.excluded, color: "#8a94ab" }].filter(x => x.value > 0);
            return (
              <div className="grid lg:grid-cols-3 gap-4 mb-4">
                <Card className="p-5">
                  <CardBand title="Residual risk class" />
                  <ResponsiveContainer width="100%" height={190}>
                    <BarChart data={resBar} margin={{ top: 10 }}><XAxis dataKey="name" tick={{ fontSize: 9, fill: "#8a94ab" }} axisLine={false} tickLine={false} interval={0} /><YAxis hide allowDecimals={false} /><Tooltip cursor={{ fill: "rgba(44, 46, 58,0.06)" }} /><Bar dataKey="count" radius={[6, 6, 0, 0]} barSize={34}>{resBar.map(d => <Cell key={d.full} fill={grad(RES_COLORS[d.full].dot)} />)}<LabelList dataKey="count" position="top" style={{ fontSize: 11, fill: "#414b66", fontWeight: 600 }} /></Bar></BarChart>
                  </ResponsiveContainer>
                </Card>
                <Card className="p-5">
                  <CardBand title="Assets by criticality" />
                  <Donut data={critPie} unit="assets" size={176} legend="side" />
                </Card>
                <Card className="p-5">
                  <CardBand title="Annex A (SoA) status" />
                  <Donut data={soaPie} unit="controls" size={176} legend="side" />
                </Card>
              </div>
          ); })()}
          <div className="grid lg:grid-cols-2 gap-4">
            <Card className="p-5">
              <CardBand title="Risk by CIA impact" />
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={[
                  { d: "Confidentiality", v: isRisks.filter(r => r.C >= 4).length },
                  { d: "Integrity", v: isRisks.filter(r => r.I >= 4).length },
                  { d: "Availability", v: isRisks.filter(r => r.A >= 4).length },
                ]}>
                  <XAxis dataKey="d" tick={{ fontSize: 11, fill: "#8a94ab" }} axisLine={false} tickLine={false} /><YAxis hide allowDecimals={false} />
                  <Tooltip cursor={{ fill: "rgba(44, 46, 58,0.06)" }} /><Bar dataKey="v" radius={[6, 6, 0, 0]} fill={grad("#419b90")} barSize={48} />
                </BarChart>
              </ResponsiveContainer>
              <p className="text-xs text-slate-400">Counting risks with high (≥4) impact on each dimension.</p>
            </Card>
            <Card className="p-5">
              <CardBand title="Asset-level risks in scope" />
              {isRisks.length ? isRisks.map(r => {
                const res = residualClass(r.inherent, r.ctrl);
                return (
                  <div key={r.id} className="flex items-center justify-between border-b border-line py-2 text-sm gap-2">
                    <div className="min-w-0"><span className="font-mono text-xs text-slate-400 mr-2">{r.id}</span><span className="text-slate-200 text-xs">{r.asset} · {r.threat}</span></div>
                    <div className="flex items-center gap-1.5 flex-shrink-0">
                      {r.erm && <span className="text-xs text-teal-300 font-medium">{r.erm}</span>}
                      <Pill map={RES_COLORS} label={res} />
                    </div>
                  </div>
                );
              }) : <div className="text-xs text-slate-400">No information-security risks tied to your department's assets or shared enterprise risks.</div>}
              <button onClick={() => navigate({ module: "Information Security", tab: "Risk Assessment" })} className="mt-3 text-xs font-medium text-teal-300 hover:underline">Open InfoSec module →</button>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
};
