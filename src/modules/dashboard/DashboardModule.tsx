// @ts-nocheck
import { useState } from "react";
import { Activity, AlertTriangle, BarChart3, BookOpen, Eye, LayoutDashboard, Link2, Lock, Plus, Shield, Zap } from "lucide-react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, LabelList, Legend, Pie, PieChart, PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { TierStrip } from "@/components/charts/TierStrip";
import { Card } from "@/components/ui/Card";
import { Pill } from "@/components/ui/Pill";
import { ScopeBar } from "@/components/ui/ScopeBar";
import { ScoreTile } from "@/components/ui/ScoreTile";
import { SectionTitle } from "@/components/ui/SectionTitle";
import { Stat } from "@/components/ui/Stat";
import { TabBar } from "@/components/ui/TabBar";
import { ACTIONS, INCIDENTS } from "@/data/actions";
import { ASSETS, SOA } from "@/data/assets";
import { useGrc } from "@/store/grc";
import { BCPS, BIA_ROWS } from "@/data/bia";
import { STANDARDS } from "@/data/constants";
import { KRIS } from "@/data/risks";
import { residualClass, riskInherent, riskResidual, riskVisible, rtoPriority } from "@/lib/methodology";
import { categoryShort } from "@/lib/riskTaxonomy";
import { CC as CHART_CATS, RATE_COLORS, RES_COLORS } from "@/styles/theme";
import { useLinkageContext } from "@/store/useLinkage";
import { CriticalServices } from "@/modules/dashboard/CriticalServices";
import { IntegratedRiskTab } from "@/modules/dashboard/IntegratedRiskTab";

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

  const biaRows = BIA_ROWS.filter(b => !effDept || b.dept === effDept);
  const bcps = BCPS.filter(b => !effDept || b.dept === effDept);
  const assets = ASSETS.filter(a => !effDept || a.dept === effDept);
  const assetDept = (name) => ASSETS.find(a => a.name === name)?.dept;
  const allIsRisks = useGrc(s => s.ismsRisks);
  const isRisks = allIsRisks.filter(r => !effDept || assetDept(r.asset) === effDept || (r.erm && scoped.some(x => x.id === r.erm)));
  const incidents = INCIDENTS.filter(i => !effDept || i.dept === effDept);
  const actions = ACTIONS.filter(a => !effDept || (a.risk && scoped.some(r => r.id === a.risk)));
  const overdue = actions.filter(a => a.status === "Overdue");
  const kris = KRIS.filter(k => scoped.some(r => r.id === k.risk));

  const byCat = Object.entries(scoped.reduce((m, r) => ((m[r.category] = (m[r.category] || 0) + 1), m), {})).map(([name, count]) => ({ name: categoryShort(name), count })).sort((a, b) => b.count - a.count).slice(0, 8);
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
            { icon: BookOpen, t: "My awareness & training", d: "1 module assigned · BCM awareness due 30 Jun", go: { module: "Administration" } },
            { icon: Eye, t: "My submitted items", d: "2 submitted · 1 approved · 1 under review", go: { module: "Enterprise Risk", tab: "Identify a Risk" } },
          ].map(c => (
            <Card key={c.t} className="p-5" onClick={() => navigate(c.go)}>
              <c.icon size={20} className="text-teal-300 mb-3" />
              <div className="font-semibold text-slate-100">{c.t}</div>
              <div className="text-sm text-slate-500 mt-1">{c.d}</div>
            </Card>
          ))}
        </div>
        <p className="text-xs text-slate-400 mt-4">Registers, dashboards and plans are visible to your department head, champions and the GRC team — your reports reach them through the approval workflow.</p>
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
        const soaImpl = Math.round((SOA.filter(s => s.impl === "Implemented").length / SOA.length) * 100);
        const compAvg = Math.round(STANDARDS.reduce((s, x) => s + x.score, 0) / STANDARDS.length);
        const bcmReadiness = 71;
        const SEV = { "Active Management": 10, "Continuous Review": 7, "Periodic Monitoring": 4, "No Major Concern": 1 };
        const exposure = scoped.length ? scoped.reduce((s, r) => s + SEV[r.res], 0) / (scoped.length * 10) : 0;
        const rmScore = Math.round((1 - exposure) * 100);
        const health = Math.round((rmScore + compAvg + bcmReadiness + soaImpl) / 4);
        const postureBars = [
          ["Risk management", rmScore, { module: "Dashboard" }, "Inverse of residual exposure across the register"],
          ["Compliance", compAvg, { module: "Compliance Mapping" }, "Average across ISO 31000 / 22301 / 27001 / NCEMA"],
          ["BCM readiness", bcmReadiness, { module: "Business Continuity", tab: "Journey" }, "BIA coverage, plan approval and test currency"],
          ["InfoSec posture", soaImpl, { module: "Information Security", tab: "Statement of Applicability" }, "Annex A controls implemented"],
        ];
        const compSpider = STANDARDS.map(s => ({ dim: s.name.replace("ISO/IEC ", "").replace("ISO ", "").replace("NCEMA ", "N ").replace(/:\d{4}$/, ""), v: s.score }));
        const finalBands = Object.keys(RES_COLORS).reverse().map(k => [k, k, RES_COLORS[k].dot]);
        const finalDist = finalBands.map(([name, cls, color]) => ({ name, color, count: scoped.filter(r => r.res === cls).length }));
        const catPie = byCat.map(c => ({ name: c.name, value: c.count }));
        const CATC = CHART_CATS;
        const critRisks = [...scoped].filter(r => r.res === "Active Management" || r.res === "Continuous Review").sort((a, b) => b.score - a.score).slice(0, 4);
        const critProc = biaRows.filter(b => b.critical).slice(0, 4);
        const critAssets = assets.filter(a => a.crit === "Critical").slice(0, 4);
        const Donut = ({ data }) => {
          const total = data.reduce((s, d) => s + d.value, 0) || 1;
          return (
            <div>
              <ResponsiveContainer width="100%" height={150}>
                <PieChart>
                  <Pie data={data} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={40} outerRadius={64} paddingAngle={2} stroke="#ffffff" strokeWidth={2}>
                    {data.map((d, i) => <Cell key={i} fill={d.color || CATC[i % CATC.length]} />)}
                  </Pie>
                  <Tooltip formatter={(v, n) => [`${v} (${Math.round((v / total) * 100)}%)`, n]} contentStyle={{ fontSize: 12, borderRadius: 10, border: "1px solid #2a3350" }} />
                </PieChart>
              </ResponsiveContainer>
              <div className="flex flex-wrap gap-x-3 gap-y-1.5 justify-center mt-2 px-1">
                {data.filter(d => d.value > 0).map((d, i) => (
                  <span key={d.name} className="flex items-center gap-1.5 text-[11px] text-slate-300 max-w-[46%]" title={`${d.name}: ${d.value}`}>
                    <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: d.color || CATC[data.indexOf(d) % CATC.length] }} />
                    <span className="truncate">{d.name}</span>
                    <span className="font-semibold text-slate-100 flex-shrink-0">{d.value}</span>
                  </span>
                ))}
              </div>
            </div>
          );
        };
        const exp0 = Math.max(8, 100 - rmScore);
        const trend = [exp0 + 11, exp0 + 14, exp0 + 9, exp0 + 12, exp0 + 6, exp0 + 4, exp0 + 2, exp0].map((v, i) => ({ m: ["−7", "−6", "−5", "−4", "−3", "−2", "−1", "now"][i], v: Math.max(2, Math.round(v)) }));
        const finalPie = finalDist.map(f => ({ name: f.name, value: f.count, color: f.color }));
        return (
          <div className="space-y-4">
            {/* Row 1 — KPI ring gauges */}
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
              <ScoreTile label="GRC Health" value={`${health}%`} sub={scopeName} tone="#486f6a" pct={health} />
              <ScoreTile label="Risk Management" value={`${rmScore}%`} tone="#4a715f" pct={rmScore} delay={80} onClick={() => setTab("Enterprise Risk")} hint="Open the enterprise risk view of this dashboard" />
              <ScoreTile label="Compliance" value={`${compAvg}%`} tone="#466a76" pct={compAvg} delay={160} onClick={() => navigate({ module: "Compliance Mapping" })} hint="Open compliance mapping" />
              <ScoreTile label="BCM Readiness" value={`${bcmReadiness}%`} tone="#47607f" pct={bcmReadiness} delay={240} onClick={() => setTab("Business Continuity")} hint="Open the business continuity view of this dashboard" />
              <ScoreTile label="InfoSec Posture" value={`${soaImpl}%`} tone="#466a76" pct={soaImpl} delay={320} onClick={() => setTab("Information Security")} hint="Open the information security view of this dashboard" />
            </div>

            {/* Row 2 — hero donut · compliance radar · category mix */}
            <div className="grid lg:grid-cols-12 gap-4">
              <Card className="p-5 lg:col-span-4">
                <div className="font-semibold text-slate-100 text-sm">Risk posture</div>
                <div className="text-xs text-slate-400 mb-1">Residual risk across the register (after controls)</div>
                <div className="relative" style={{ filter: "drop-shadow(0 0 10px rgba(101,148,141,0.2))" }}>
                  <ResponsiveContainer width="100%" height={216}>
                    <PieChart>
                      <Pie data={finalPie} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={64} outerRadius={94} paddingAngle={2} stroke="none">
                        {finalPie.map((f, i) => <Cell key={i} fill={f.color} />)}
                      </Pie>
                      <Tooltip formatter={(v, n) => [`${v} risks`, n]} contentStyle={{ fontSize: 12, borderRadius: 10, background: "#ffffff", border: "1px solid rgba(40,52,90,0.14)", color: "#2a3350" }} />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                    <div className="text-4xl font-bold text-slate-50 leading-none">{scoped.length}</div>
                    <div className="text-xs text-slate-400 mt-1">total risks</div>
                  </div>
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-1.5 justify-center mt-2">
                  {finalDist.map(f => (
                    <span key={f.name} className="flex items-center gap-1.5 text-xs text-slate-300">
                      <span className="w-2.5 h-2.5 rounded-full" style={{ background: f.color }} />{f.name}<span className="font-semibold text-slate-100">{f.count}</span>
                    </span>
                  ))}
                </div>
              </Card>

              <Card className="p-5 lg:col-span-4">
                <div className="font-semibold text-slate-100 text-sm mb-2">Compliance by standard</div>
                <ResponsiveContainer width="100%" height={230}>
                  <RadarChart data={compSpider} outerRadius={84}>
                    <PolarGrid stroke="rgba(40,52,90,0.14)" />
                    <PolarAngleAxis dataKey="dim" tick={{ fontSize: 10, fill: "#8a94ab" }} />
                    <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
                    <Radar dataKey="v" stroke="#65948d" strokeWidth={2} fill="#65948d" fillOpacity={0.28} />
                    <Tooltip formatter={(v) => [`${v}%`, "Score"]} contentStyle={{ fontSize: 12, borderRadius: 10, background: "#ffffff", border: "1px solid rgba(40,52,90,0.14)", color: "#2a3350" }} />
                  </RadarChart>
                </ResponsiveContainer>
              </Card>

              <Card className="p-5 lg:col-span-4">
                <div className="font-semibold text-slate-100 text-sm mb-2">Risk by category</div>
                <Donut data={catPie} />
              </Card>
            </div>

            {/* Row 3 — residual exposure trend (area) */}
            <Card className="p-5">
              <div className="flex items-center justify-between mb-1">
                <div className="font-semibold text-slate-100 text-sm">Residual exposure trend</div>
                <div className="text-xs text-slate-400">last 8 review cycles · lower is better</div>
              </div>
              <ResponsiveContainer width="100%" height={176}>
                <AreaChart data={trend} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                  <defs>
                    <linearGradient id="expFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#65948d" stopOpacity={0.45} />
                      <stop offset="100%" stopColor="#65948d" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="rgba(40,52,90,0.06)" vertical={false} />
                  <XAxis dataKey="m" tick={{ fontSize: 10, fill: "#8a94ab" }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 10, fill: "#8a94ab" }} axisLine={false} tickLine={false} />
                  <Tooltip formatter={(v) => [`${v}% exposure`, ""]} contentStyle={{ fontSize: 12, borderRadius: 10, background: "#ffffff", border: "1px solid rgba(40,52,90,0.14)", color: "#2a3350" }} />
                  <Area type="monotone" dataKey="v" stroke="#65948d" strokeWidth={2.5} fill="url(#expFill)" dot={{ r: 2.5, fill: "#79a9a1" }} activeDot={{ r: 4 }} />
                </AreaChart>
              </ResponsiveContainer>
            </Card>

            {/* Row 4 — critical highlights */}
            <div className="grid lg:grid-cols-3 gap-4">
              <Card className="p-5">
                <div className="font-semibold text-slate-100 text-sm mb-3 flex items-center gap-1.5"><Shield size={15} className="text-rose-300" /> Risks needing attention</div>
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
                <div className="font-semibold text-slate-100 text-sm mb-3 flex items-center gap-1.5"><Activity size={15} className="text-cyan-300" /> Time-critical processes</div>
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
                <div className="font-semibold text-slate-100 text-sm mb-3 flex items-center gap-1.5"><Lock size={15} className="text-teal-300" /> Critical assets</div>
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
            <Stat label="Tier 1 · Organizational" value={tier1.length} sub="Executive ownership · committee oversight" tone="#486f6a" onClick={() => toRegister({ tier: 1 })} hint="Open the register showing only Tier 1 risks" />
            <Stat label="Tier 2 · Departmental" value={tier2.length} sub="Managed within the department or section" tone="#47607f" onClick={() => toRegister({ tier: 2 })} hint="Open the register showing only Tier 2 risks" />
            <Stat label="Risks requiring treatment" value={am.length + cr.length} sub="Continuous Review or Active Management" tone="#8f5f49" onClick={() => toRegister({ priority: true })} hint="Open the register showing only these risks" />
            <Stat label="Risk indicators in breach" value={kris.filter(k => k.status === "Red").length} sub={`${kris.filter(k => k.status === "Amber").length} more at amber (warning)`} tone="#8f524d" onClick={() => navigate({ module: "Enterprise Risk", tab: "KRI Monitoring" })} hint="Open risk indicator monitoring" />
          </div>
          {(() => {
            const ratingDist = ["Extreme", "Significant", "Moderate", "Low"].map(k => ({ name: k, count: scoped.filter(r => riskInherent(r) === k).length }));
            const catPie = byCat.map(c => ({ name: c.name, value: c.count }));
            const deptBar = Object.entries(scoped.reduce((m, r) => ((m[r.dept] = (m[r.dept] || 0) + 1), m), {})).map(([name, count]) => ({ name: name.length > 12 ? name.slice(0, 11) + "…" : name, count }));
            const CC = CHART_CATS;
            return (
              <div className="grid lg:grid-cols-3 gap-4 mb-4">
                <Card className="p-5">
                  <div className="font-semibold text-slate-100 text-sm">Inherent rating</div>
                  <div className="text-xs text-slate-500 mb-1">Risks by how serious they are before controls. Click a bar to list them.</div>
                  <ResponsiveContainer width="100%" height={190}>
                    <BarChart data={ratingDist} margin={{ top: 20 }}>
                      <XAxis dataKey="name" tick={{ fontSize: 10, fill: "#8a94ab" }} axisLine={false} tickLine={false} /><YAxis hide allowDecimals={false} />
                      <Tooltip cursor={{ fill: "rgba(40,52,90,0.06)" }} />
                      <Bar dataKey="count" name="Risks" radius={[6, 6, 0, 0]} barSize={42} cursor="pointer" onClick={(d) => toRegister({ inherent: d.name })}>{ratingDist.map(d => <Cell key={d.name} fill={RATE_COLORS[d.name].text} />)}<LabelList dataKey="count" position="top" style={{ fontSize: 11, fill: "#414b66", fontWeight: 600 }} /></Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </Card>
                <Card className="p-5">
                  <div className="font-semibold text-slate-100 text-sm mb-1">Risk by category</div>
                  <ResponsiveContainer width="100%" height={190}>
                    <PieChart><Pie data={catPie} dataKey="value" nameKey="name" cx="42%" cy="50%" outerRadius={64} innerRadius={36} paddingAngle={2} stroke="#fff" strokeWidth={2}>{catPie.map((c, i) => <Cell key={i} fill={CC[i % CC.length]} />)}</Pie><Tooltip /><Legend layout="vertical" align="right" verticalAlign="middle" iconType="circle" wrapperStyle={{ fontSize: 10 }} /></PieChart>
                  </ResponsiveContainer>
                </Card>
                <Card className="p-5">
                  <div className="font-semibold text-slate-100 text-sm mb-1">Risk by department</div>
                  <ResponsiveContainer width="100%" height={190}>
                    <BarChart data={deptBar} layout="vertical" margin={{ left: 8, right: 16 }}>
                      <XAxis type="number" hide allowDecimals={false} /><YAxis type="category" dataKey="name" width={90} tick={{ fontSize: 10, fill: "#8a94ab" }} axisLine={false} tickLine={false} />
                      <Tooltip cursor={{ fill: "rgba(40,52,90,0.06)" }} /><Bar dataKey="count" radius={[0, 6, 6, 0]} fill="#65948d" barSize={13}><LabelList dataKey="count" position="right" style={{ fontSize: 10, fill: "#8a94ab" }} /></Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </Card>
              </div>
          ); })()}
          <Card className="p-5 mb-4">
            <div className="font-semibold text-slate-100 text-sm mb-1 flex items-center gap-1.5"><Zap size={14} className="text-amber-500" /> Needs your decision</div>
            <p className="text-xs text-slate-400 mb-3">Ranked by severity — every item carries an accountable owner and an open action.</p>
            <div className="grid md:grid-cols-2 gap-2">
              {[
                ...am.map(r => ({ sev: "critical", label: `${r.id} · ${r.title}`, sub: "Active Management — treatment decision required", go: () => openRisk(r) })),
                ...kris.filter(k => k.status === "Red").map(k => ({ sev: "high", label: k.name, sub: `KRI breach · ${k.risk} — escalation fired`, go: () => navigate({ module: "Enterprise Risk", tab: "KRI Monitoring" }) })),
                ...overdue.map(a => ({ sev: "high", label: `${a.id} · ${a.desc}`, sub: `Overdue since ${a.target} — ${a.owner}`, go: () => navigate({ module: "Corrective Actions" }) })),
              ].slice(0, 6).map((a, i) => (
                <button key={i} onClick={a.go} className="text-left rounded-xl border border-slate-700 px-3 py-2.5 hover:border-teal-400 transition-colors flex gap-2.5">
                  <span className="w-2 h-2 rounded-full mt-1.5 flex-shrink-0" style={{ background: a.sev === "critical" ? "#b67572" : "#c08a6c" }} />
                  <span className="min-w-0"><span className="block text-sm text-slate-100 font-medium truncate">{a.label}</span><span className="block text-xs text-slate-400 truncate">{a.sub}</span></span>
                </button>
              ))}
              {am.length + kris.filter(k => k.status === "Red").length + overdue.length === 0 && <div className="text-sm text-slate-400">Nothing demanding attention in this scope. ✓</div>}
            </div>
          </Card>
          <div className="mb-4"><TierStrip tier1={tier1} tier2={tier2} openRisk={openRisk} /></div>
          <div className="grid lg:grid-cols-3 gap-4">
            <Card className="p-5">
              <div className="font-semibold text-slate-100 text-sm mb-1">Residual distribution</div>
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={resDist}>
                  <XAxis dataKey="name" tick={{ fontSize: 10, fill: "#8a94ab" }} axisLine={false} tickLine={false} /><YAxis hide allowDecimals={false} />
                  <Tooltip cursor={{ fill: "rgba(40,52,90,0.06)" }} />
                  <Bar dataKey="count" radius={[6, 6, 0, 0]}>{resDist.map(d => <Cell key={d.full} fill={RES_COLORS[d.full].dot} />)}</Bar>
                </BarChart>
              </ResponsiveContainer>
            </Card>
            <Card className="p-5">
              <div className="font-semibold text-slate-100 text-sm mb-1">Control effectiveness <span className="text-slate-400 font-normal">(10 = fully effective)</span></div>
              <ResponsiveContainer width="100%" height={200}>
                <RadarChart data={spider} outerRadius={72}>
                  <PolarGrid stroke="rgba(40,52,90,0.08)" /><PolarAngleAxis dataKey="dim" tick={{ fontSize: 11, fill: "#8a94ab" }} />
                  <Radar dataKey="v" stroke="#65948d" fill="#65948d" fillOpacity={0.25} />
                </RadarChart>
              </ResponsiveContainer>
            </Card>
            <Card className="p-5">
              <div className="font-semibold text-slate-100 text-sm mb-2">KRI status in scope</div>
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
            <div className="font-semibold text-slate-100 text-sm mb-2">How the two tiers work together</div>
            <p className="text-sm text-slate-300">Tier 2 risks are identified, assessed and treated inside each department. When a Tier 2 risk breaches appetite, recurs across departments, or its residual reaches Active Management, it is escalated for Tier 1 adoption with executive ownership — the link is preserved, so departmental detail still rolls up. Tier 1 risks cascade monitoring tasks and shared controls down to every department they are shared with.</p>
          </Card>
        </div>
      )}

      {/* ════ BCM TAB ════ */}
      {tab === "Business Continuity" && (
        <div>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-4">
            <Stat label="Processes with a BIA started" value={`${biaRows.filter(b => b.status !== "Not Started").length} of ${biaRows.length || 0}`} tone="#486f6a" onClick={() => navigate({ module: "Business Continuity", tab: "Business Impact Analysis" })} hint="Open the business impact analyses" />
            <Stat label="Critical processes" value={biaRows.filter(b => b.critical).length} onClick={() => navigate({ module: "Business Continuity", tab: "Critical Processes" })} hint="Open the critical processes" />
            <Stat label="Continuity plans approved" value={`${bcps.filter(b => b.status === "Approved").length} of ${bcps.length || 0}`} onClick={() => navigate({ module: "Business Continuity", tab: "Business Continuity Plans" })} hint="Open the business continuity plans" />
            <Stat label="Processes with a recovery gap" value={biaRows.filter(b => b.gap).length} tone="#8f5f49" onClick={() => navigate({ module: "Business Continuity", tab: "Critical Processes" })} hint="Open the critical processes, where each gap is flagged" />
            <Stat label="Exercises due within 90 days" value={bcps.filter(b => b.nextTest && b.nextTest < "2026-09-10").length} onClick={() => navigate({ module: "Business Continuity", tab: "Testing & Exercises" })} hint="Open testing and exercises" />
          </div>
          {(() => {
            const tiers = ["Platinum", "Gold", "Silver", "Bronze"];
            const tierColor = { Platinum: "#6695a3", Gold: "#c6a877", Silver: "#68728a", Bronze: "#96664c" };
            const tierBar = tiers.map(t => ({ name: t, count: biaRows.filter(b => { const p = rtoPriority(b.rto); return p && p.t === t; }).length }));
            const critPie = [{ name: "Critical", value: biaRows.filter(b => b.critical).length, color: "#8f524d" }, { name: "Non-critical", value: biaRows.filter(b => !b.critical).length, color: "#56607a" }];
            const statuses = Array.from(new Set(biaRows.map(b => b.status)));
            const stColor = { "Approved": "#699d86", "Under Review": "#c6a877", "Not Started": "#414b66", "Draft": "#8a94ab" };
            const statusPie = statuses.map(s => ({ name: s, value: biaRows.filter(b => b.status === s).length, color: stColor[s] || "#47607f" }));
            return (
              <div className="grid lg:grid-cols-3 gap-4 mb-4">
                <Card className="p-5">
                  <div className="font-semibold text-slate-100 text-sm mb-1">Processes by recovery priority</div>
                  <ResponsiveContainer width="100%" height={190}>
                    <BarChart data={tierBar} margin={{ top: 10 }}><XAxis dataKey="name" tick={{ fontSize: 10, fill: "#8a94ab" }} axisLine={false} tickLine={false} /><YAxis hide allowDecimals={false} /><Tooltip cursor={{ fill: "rgba(40,52,90,0.06)" }} /><Bar dataKey="count" radius={[6, 6, 0, 0]} barSize={40}>{tierBar.map(d => <Cell key={d.name} fill={tierColor[d.name]} />)}<LabelList dataKey="count" position="top" style={{ fontSize: 11, fill: "#414b66", fontWeight: 600 }} /></Bar></BarChart>
                  </ResponsiveContainer>
                </Card>
                <Card className="p-5">
                  <div className="font-semibold text-slate-100 text-sm mb-1">Process criticality</div>
                  <ResponsiveContainer width="100%" height={190}>
                    <PieChart><Pie data={critPie} dataKey="value" nameKey="name" cx="42%" cy="50%" outerRadius={64} innerRadius={36} paddingAngle={2} stroke="#fff" strokeWidth={2}>{critPie.map((c, i) => <Cell key={i} fill={c.color} />)}</Pie><Tooltip /><Legend layout="vertical" align="right" verticalAlign="middle" iconType="circle" wrapperStyle={{ fontSize: 11 }} /></PieChart>
                  </ResponsiveContainer>
                </Card>
                <Card className="p-5">
                  <div className="font-semibold text-slate-100 text-sm mb-1">BIA status</div>
                  <ResponsiveContainer width="100%" height={190}>
                    <PieChart><Pie data={statusPie} dataKey="value" nameKey="name" cx="42%" cy="50%" outerRadius={64} innerRadius={36} paddingAngle={2} stroke="#fff" strokeWidth={2}>{statusPie.map((c, i) => <Cell key={i} fill={c.color} />)}</Pie><Tooltip /><Legend layout="vertical" align="right" verticalAlign="middle" iconType="circle" wrapperStyle={{ fontSize: 11 }} /></PieChart>
                  </ResponsiveContainer>
                </Card>
              </div>
          ); })()}
          <div className="grid lg:grid-cols-2 gap-4">
            <Card className="p-5">
              <div className="font-semibold text-slate-100 text-sm mb-3">Critical processes & recovery objectives</div>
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
              <div className="font-semibold text-slate-100 text-sm mb-3">Plan & test status</div>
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
            <Stat label="Assets in scope" value={assets.length} sub={`${assets.filter(a => a.crit === "Critical").length} critical assets`} tone="#486f6a" onClick={() => navigate({ module: "Information Security", tab: "Asset Inventory" })} hint="Open the asset inventory" />
            <Stat label="Information security risks" value={isRisks.length} onClick={() => navigate({ module: "Information Security", tab: "Risk Assessment" })} hint="Open the security risk assessment" />
            <Stat label="Security risks needing treatment" value={isRisks.filter(r => ["Continuous Review", "Active Management"].includes(residualClass(r.inherent, r.ctrl))).length} tone="#8f5f49" onClick={() => navigate({ module: "Information Security", tab: "Risk Assessment" })} hint="Open the security risk assessment" />
            <Stat label="Assets that must stay available" value={assets.filter(a => a.A >= 5).length} sub="feed business continuity" onClick={() => navigate({ module: "Information Security", tab: "Asset Inventory" })} hint="Open the asset inventory" />
            <Stat label="Security controls implemented" value={`${SOA.filter(s => s.impl === "Implemented").length} of ${SOA.length}`} sub={effDept ? "organization-wide figure" : "from the Statement of Applicability"} onClick={() => navigate({ module: "Information Security", tab: "Statement of Applicability" })} hint="Open the Statement of Applicability" />
          </div>
          {(() => {
            const resBar = Object.keys(RES_COLORS).map(k => ({ name: k.replace("No Major Concern", "No Concern").replace("Periodic Monitoring", "Periodic").replace("Continuous Review", "Cont. Rev").replace("Active Management", "Active"), full: k, count: isRisks.filter(r => residualClass(r.inherent, r.ctrl) === k).length }));
            const critPie = [{ name: "Critical", value: assets.filter(a => a.crit === "Critical").length, color: "#8f524d" }, { name: "High", value: assets.filter(a => a.crit === "High").length, color: "#8f5f49" }, { name: "Medium", value: assets.filter(a => a.crit !== "Critical" && a.crit !== "High").length, color: "#56607a" }];
            const soaStatuses = Array.from(new Set(SOA.map(s => s.impl)));
            const soaColor = { "Implemented": "#699d86", "Partial": "#c6a877", "Planned": "#607fa1", "Not Applicable": "#414b66" };
            const soaPie = soaStatuses.map(s => ({ name: s, value: SOA.filter(x => x.impl === s).length, color: soaColor[s] || "#68728a" }));
            return (
              <div className="grid lg:grid-cols-3 gap-4 mb-4">
                <Card className="p-5">
                  <div className="font-semibold text-slate-100 text-sm mb-1">Residual risk class</div>
                  <ResponsiveContainer width="100%" height={190}>
                    <BarChart data={resBar} margin={{ top: 10 }}><XAxis dataKey="name" tick={{ fontSize: 9, fill: "#8a94ab" }} axisLine={false} tickLine={false} interval={0} /><YAxis hide allowDecimals={false} /><Tooltip cursor={{ fill: "rgba(40,52,90,0.06)" }} /><Bar dataKey="count" radius={[6, 6, 0, 0]} barSize={34}>{resBar.map(d => <Cell key={d.full} fill={RES_COLORS[d.full].dot} />)}<LabelList dataKey="count" position="top" style={{ fontSize: 11, fill: "#414b66", fontWeight: 600 }} /></Bar></BarChart>
                  </ResponsiveContainer>
                </Card>
                <Card className="p-5">
                  <div className="font-semibold text-slate-100 text-sm mb-1">Assets by criticality</div>
                  <ResponsiveContainer width="100%" height={190}>
                    <PieChart><Pie data={critPie} dataKey="value" nameKey="name" cx="42%" cy="50%" outerRadius={64} innerRadius={36} paddingAngle={2} stroke="#fff" strokeWidth={2}>{critPie.map((c, i) => <Cell key={i} fill={c.color} />)}</Pie><Tooltip /><Legend layout="vertical" align="right" verticalAlign="middle" iconType="circle" wrapperStyle={{ fontSize: 11 }} /></PieChart>
                  </ResponsiveContainer>
                </Card>
                <Card className="p-5">
                  <div className="font-semibold text-slate-100 text-sm mb-1">Annex A (SoA) status</div>
                  <ResponsiveContainer width="100%" height={190}>
                    <PieChart><Pie data={soaPie} dataKey="value" nameKey="name" cx="42%" cy="50%" outerRadius={64} innerRadius={36} paddingAngle={2} stroke="#fff" strokeWidth={2}>{soaPie.map((c, i) => <Cell key={i} fill={c.color} />)}</Pie><Tooltip /><Legend layout="vertical" align="right" verticalAlign="middle" iconType="circle" wrapperStyle={{ fontSize: 11 }} /></PieChart>
                  </ResponsiveContainer>
                </Card>
              </div>
          ); })()}
          <div className="grid lg:grid-cols-2 gap-4">
            <Card className="p-5">
              <div className="font-semibold text-slate-100 text-sm mb-1">Risk by CIA impact</div>
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={[
                  { d: "Confidentiality", v: isRisks.filter(r => r.C >= 4).length },
                  { d: "Integrity", v: isRisks.filter(r => r.I >= 4).length },
                  { d: "Availability", v: isRisks.filter(r => r.A >= 4).length },
                ]}>
                  <XAxis dataKey="d" tick={{ fontSize: 11, fill: "#8a94ab" }} axisLine={false} tickLine={false} /><YAxis hide allowDecimals={false} />
                  <Tooltip cursor={{ fill: "rgba(40,52,90,0.06)" }} /><Bar dataKey="v" radius={[6, 6, 0, 0]} fill="#65948d" barSize={48} />
                </BarChart>
              </ResponsiveContainer>
              <p className="text-xs text-slate-400">Counting risks with high (≥4) impact on each dimension.</p>
            </Card>
            <Card className="p-5">
              <div className="font-semibold text-slate-100 text-sm mb-3">Asset-level risks in scope</div>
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
