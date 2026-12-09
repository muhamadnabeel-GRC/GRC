// @ts-nocheck
import { Fragment, useEffect, useState } from "react";
import { ChevronDown } from "lucide-react";
import { DomainChips } from "@/components/linkage/DomainChips";
import { InfoTip } from "@/components/ui/InfoTip";
import { TierBadge } from "@/components/ui/TierBadge";
import { useGrc } from "@/store/grc";
import { RiskLinkagePanel } from "@/components/linkage/RiskLinkagePanel";
import { riskLinkage } from "@/lib/linkage";
import { useLinkageContext } from "@/store/useLinkage";
import { AlertTriangle, ArrowRight, CheckCircle2, ChevronRight, Clock, Plus, Send, Shield, Sparkles } from "lucide-react";
import { Bar, BarChart, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AiRiskFramer } from "@/components/ai/AiRiskFramer";
import { AiTextAssist } from "@/components/ai/AiTextAssist";
import { PolicyRiskSuggestions } from "@/components/policies/PolicyRiskSuggestions";
import { ORG_WIDE, RISK_CATEGORIES } from "@/lib/policyReview";
import { OrangeLanding } from "@/components/pdca/OrangeLanding";
import { RM_WEDGES } from "@/components/pdca/wedges";
import { Card } from "@/components/ui/Card";
import { Dot, Pill } from "@/components/ui/Pill";
import { Stepper } from "@/components/ui/Stepper";
import { TabBar } from "@/components/ui/TabBar";
import { ERM_STEPS } from "@/data/constants";
import { DEPTS } from "@/data/org";
import { KRIS, RISK_CONTROLS, VOTES } from "@/data/risks";
import { controlAdequacy, inherentRating, isSharedView, residualClass, riskVisible } from "@/lib/methodology";
import { toast } from "@/lib/toast";
import { LIFE_COLORS, RATE_COLORS, RES_COLORS } from "@/styles/theme";

export const ERM = ({ risks, addRisk, openRisk, openAsset, tab, setTab, deptScope, navigate }) => {
  const linkCtx = useLinkageContext(risks);
  const [expanded, setExpanded] = useState(null);
  const tabs = ["Journey", "Overview", "Identify a Risk", "Assessment Workshop", "Controls & Reassessment", "Treatment", "Risk Register", "KRI Monitoring", "Methodology"];
  const [filt, setFilt] = useState({ dept: "All", res: "All", rating: "All", tier: "All", isms: false });
  const ismsRisks = useGrc(s => s.ismsRisks);
  const ismsCount = (id) => ismsRisks.filter(x => x.erm === id).length;
  const enriched = risks.filter(r => riskVisible(r, deptScope)).map(r => ({ ...r, score: r.L + r.I, res: residualClass(r.L + r.I, r.ctrl), rating: inherentRating(r.L + r.I) }));
  const visible = enriched.filter(r => (filt.dept === "All" || r.dept === filt.dept) && (filt.res === "All" || r.res === filt.res) && (filt.rating === "All" || r.rating === filt.rating) && (filt.tier === "All" || r.tier === filt.tier) && (!filt.isms || ismsCount(r.id) > 0)).sort((a, b) => a.tier - b.tier);
  const scopedKris = KRIS.filter(k => enriched.some(r => r.id === k.risk));
  const goRegister = (patch) => { setFilt({ dept: "All", res: "All", rating: "All", tier: "All", isms: false, ...patch }); setTab("Risk Register"); };

  /* — identification form — */
  const emptyForm = () => ({ title: "", cause: "", event: "", impact: "", dept: deptScope || DEPTS[0], category: "Operational Risk", process: "", owner: "", tier: 2 });
  /* A risk suggested from a policy or procedure fills the form; the user still checks and submits it. */
  const fromSuggestion = (s, f) => ({ ...f, title: s.title, cause: s.cause, event: s.event, impact: s.impact, category: s.category, tier: s.tier, dept: deptScope || (s.dept === ORG_WIDE ? f.dept : s.dept) });
  // Arriving from Policies & Procedures with a suggestion chosen: start with it filled in.
  const [startWith] = useState(() => { const st = useGrc.getState(); return st.policySuggestions.find(x => x.id === st.draftSuggestionId) || null; });
  useEffect(() => { useGrc.getState().setDraftSuggestion(null); }, []);
  const [form, setForm] = useState(() => (startWith ? fromSuggestion(startWith, emptyForm()) : emptyForm()));
  const [usedSuggestion, setUsedSuggestion] = useState(startWith);
  const [submitted, setSubmitted] = useState(false);
  /* — AI-assisted control & treatment composers — */
  const [addedControls, setAddedControls] = useState({});
  const [addedTreatments, setAddedTreatments] = useState([]);
  const [ctrlForm, setCtrlForm] = useState({ risk: "", n: "", type: "Preventive", nature: "Manual", owner: "", rating: 4, freq: "Quarterly" });
  const [treatForm, setTreatForm] = useState({ risk: "", strategy: "Reduce", action: "", owner: "", target: "" });
  const submit = () => {
    if (!form.title || !form.event) return;
    const newId = `ERM-${String(Math.max(0, ...risks.map(x => parseInt(x.id.replace(/\D/g, ""), 10) || 0)) + 1).padStart(3, "0")}`;
    addRisk({
      id: newId,
      title: form.title,
      statement: `Because ${form.cause || "…"}, ${form.event} may occur, resulting in ${form.impact || "…"}.`,
      dept: form.dept, process: form.process || "—", category: form.category,
      owner: form.owner || "To be assigned", controlOwner: "To be assigned", mitOwner: "To be assigned",
      L: 3, I: 3, ctrl: 5, lifecycle: "Submitted", treatment: "—", kri: "—", tier: form.tier, sharedWith: form.tier === 1 ? ["All"] : [],
      links: { incidents: 0, bia: null, assets: 0, assetIds: [], infosec: [] }, review: "—",
    });
    if (usedSuggestion) {
      const st = useGrc.getState();
      st.setSuggestionStatus(usedSuggestion.id, "added", newId);
      st.log({ action: "accepted", object: newId, module: "Enterprise Risk", category: "Record created", dept: form.dept, detail: `Risk raised from a suggestion on "${st.policies.find(d => d.id === usedSuggestion.docId)?.title || "a policy document"}"` });
      setUsedSuggestion(null);
    }
    setSubmitted(true);
    setForm(emptyForm());
  };

  /* — assessment session state: one demo session in voting stage — */
  const SMES = ["Omar Velasquez", "Jin Park", "Khalid Rahman", "Sara Lin", "Lena Kovac", "Noor Aldin"];
  const ASSESSOR_DEPT = { "Omar Velasquez": "Information Technology", "Jin Park": "Information Technology", "Khalid Rahman": "Operations", "Sara Lin": "Finance", "Lena Kovac": "GRC", "Noor Aldin": "Finance" };
  const [session, setSession] = useState({ risk: "ERM-001", stage: "voting", assessors: VOTES.map(v => v.who).concat(["Lena Kovac"]) });
  const [pickAssessors, setPickAssessors] = useState([]);
  const [wsDept, setWsDept] = useState(deptScope || "All");
  const pendingAssessment = enriched.filter(r => ["Submitted", "Approved", "Under Review"].includes(r.lifecycle));
  const wsStatusOf = (r) => (r.id === session.risk && ["assign", "invited", "voting"].includes(session.stage)) ? "In progress"
    : ["Submitted", "Approved", "Under Review"].includes(r.lifecycle) ? "To be initiated" : "Assessed";
  const wsDeptList = deptScope ? [deptScope] : DEPTS.filter(d => enriched.some(r => r.dept === d));
  const wsScoped = enriched.filter(r => wsDept === "All" || r.dept === wsDept);
  const sessionRisk = enriched.find(r => r.id === session.risk);
  const avgL = (VOTES.reduce((s, v) => s + v.L, 0) / VOTES.length).toFixed(1);
  const avgI = (VOTES.reduce((s, v) => s + v.I, 0) / VOTES.length).toFixed(1);

  /* — overview metrics — */
  const byRating = ["Extreme", "Significant", "Moderate", "Low"].map(k => ({ k, n: enriched.filter(r => r.rating === k).length }));
  const byRes = Object.keys(RES_COLORS).map(k => ({ k, n: enriched.filter(r => r.res === k).length }));
  const lifeOrder = ["Submitted", "Under Review", "Approved", "Treatment In Progress", "Monitoring", "Escalated", "Accepted"];
  const byLife = lifeOrder.map(k => ({ k, n: enriched.filter(r => r.lifecycle === k).length })).filter(x => x.n > 0);
  const maxLife = Math.max(...byLife.map(x => x.n), 1);

  const am2 = enriched.filter(r => r.res === "Active Management");
  const noCtrl = enriched.filter(r => !(RISK_CONTROLS[r.id] && RISK_CONTROLS[r.id].length));
  const rmPhases = [
    { phase: "Plan", label: "Identify", d: "Capture risks in plain cause → event → impact language, tag owner, category and process.", color: "#2dd4bf", tab: "Identify a Risk", badge: `${enriched.length} on register`, badgeColor: "#2dd4bf" },
    { phase: "Do", label: "Assess & Control", d: "SMEs vote likelihood × impact; capture controls; reassess to a residual class.", color: "#3b82c4", tab: "Assessment Workshop", badge: noCtrl.length ? `${noCtrl.length} need controls` : "controls captured", badgeColor: noCtrl.length ? "#fb923c" : "#34d399" },
    { phase: "Check", label: "Monitor", d: "Track KRIs and the live register; breaches and trend shifts trigger escalation.", color: "#fbbf24", tab: "KRI Monitoring", badge: `${scopedKris.filter(k => k.status === "Red").length} KRI red`, badgeColor: "#f87171" },
    { phase: "Act", label: "Treat", d: "Mandatory treatment for Active Management & Continuous Review; plans become corrective actions.", color: "#fb923c", tab: "Treatment", badge: `${am2.length} mandatory`, badgeColor: am2.length ? "#f87171" : "#34d399" },
  ];

  if (tab === "Journey") {
    return <OrangeLanding icon={Shield} title={deptScope ? `Enterprise Risk — ${deptScope}` : "Enterprise Risk Management"}
      sub="Risk management as a continual cycle (ISO 31000). Follow the numbered steps, or jump straight to the one you need."
      wedges={RM_WEDGES()} onPick={setTab} navigate={navigate}
      stats={[{ label: "Risks on register", value: enriched.length, sub: `${enriched.filter(r => r.tier === 1).length} Tier 1`, tone: "#2dd4bf" }, { label: "Active Management", value: am2.length, tone: am2.length ? "#f87171" : "#94a3b8" }, { label: "Needing controls", value: noCtrl.length, tone: noCtrl.length ? "#fb923c" : "#94a3b8" }, { label: "KRI breaches", value: scopedKris.filter(k => k.status === "Red").length, tone: "#f87171" }]} />;
  }

  return (
    <div>
      <button onClick={() => setTab("Journey")} className="text-sm text-teal-300 font-medium flex items-center gap-1 mb-3 hover:underline"><ChevronRight size={14} className="rotate-180" /> Risk management journey</button>
      <Stepper steps={ERM_STEPS} activeTab={tab} onGo={setTab} />
      <TabBar tabs={tabs.filter(t => t !== "Journey")} active={tab} onChange={setTab} />

      {/* ═══ OVERVIEW — the ERM cockpit, click anything to act on it ═══ */}
      {tab === "Overview" && (
        <div>
          <div className="grid md:grid-cols-5 gap-3 mb-4">
            <Card className="p-4" onClick={() => goRegister({})}>
              <div className="text-xs text-slate-500 font-medium uppercase tracking-wide">Total risks</div>
              <div className="mt-1 text-3xl font-semibold text-teal-300">{enriched.length}</div>
              <div className="text-xs text-slate-400 mt-0.5">{enriched.filter(r => r.tier === 1).length} Tier 1 · {enriched.filter(r => r.tier === 2).length} Tier 2 → open register</div>
            </Card>
            {byRating.map(b => (
              <Card key={b.k} className="p-4" onClick={() => goRegister({ rating: b.k })}>
                <div className="text-xs font-medium uppercase tracking-wide" style={{ color: RATE_COLORS[b.k].text }}>{b.k}</div>
                <div className="mt-1 text-3xl font-semibold" style={{ color: RATE_COLORS[b.k].text }}>{b.n}</div>
                <div className="h-1 rounded-full mt-2" style={{ background: RATE_COLORS[b.k].bg }}><div className="h-full rounded-full" style={{ width: `${enriched.length ? (b.n / enriched.length) * 100 : 0}%`, background: RATE_COLORS[b.k].text }} /></div>
              </Card>
            ))}
          </div>
          <div className="grid lg:grid-cols-3 gap-4">
            <Card className="p-5">
              <div className="font-semibold text-slate-100 text-sm mb-3">Residual classes <span className="text-slate-400 font-normal">— click to filter</span></div>
              {byRes.map(b => (
                <button key={b.k} onClick={() => goRegister({ res: b.k })} className="w-full flex items-center gap-3 mb-2.5 group">
                  <Dot color={RES_COLORS[b.k].dot} />
                  <span className="text-sm text-slate-300 flex-1 text-left group-hover:text-teal-300">{b.k}</span>
                  <div className="w-28 h-2 bg-slate-700 rounded-full overflow-hidden"><div className="h-full rounded-full" style={{ width: `${enriched.length ? (b.n / enriched.length) * 100 : 0}%`, background: RES_COLORS[b.k].dot }} /></div>
                  <span className="text-sm font-semibold text-slate-100 w-5 text-right">{b.n}</span>
                </button>
              ))}
              <div className="text-xs text-slate-400 mt-2 border-t border-slate-700 pt-2">{byRes[2].n + byRes[3].n} risks currently demand treatment (Continuous Review + Active Management).</div>
            </Card>
            <Card className="p-5">
              <div className="font-semibold text-slate-100 text-sm mb-3">Where risks sit in the lifecycle</div>
              {byLife.map(b => (
                <div key={b.k} className="flex items-center gap-3 mb-2.5">
                  <span className="text-xs text-slate-500 w-36 truncate flex items-center"><Dot color={LIFE_COLORS[b.k] || "#94a3b8"} />{b.k}</span>
                  <div className="flex-1 h-2 bg-slate-700 rounded-full overflow-hidden"><div className="h-full rounded-full" style={{ width: `${(b.n / maxLife) * 100}%`, background: LIFE_COLORS[b.k] || "#94a3b8" }} /></div>
                  <span className="text-sm font-semibold text-slate-100 w-5 text-right">{b.n}</span>
                </div>
              ))}
            </Card>
            <Card className="p-5">
              <div className="font-semibold text-slate-100 text-sm mb-3">Your next moves</div>
              <div className="space-y-2">
                {pendingAssessment.length > 0 && (
                  <button onClick={() => setTab("Assessment Workshop")} className="w-full text-left rounded-xl border border-amber-700 bg-amber-900 px-3 py-2.5 hover:border-amber-400 transition-colors">
                    <div className="text-sm font-medium text-amber-100">{pendingAssessment.length} risk(s) awaiting assessment</div>
                    <div className="text-xs text-amber-300 mt-0.5">Initiate a voting workshop → step 2</div>
                  </button>
                )}
                <button onClick={() => setTab("Treatment")} className="w-full text-left rounded-xl border border-orange-700 bg-orange-900 px-3 py-2.5 hover:border-orange-400 transition-colors">
                  <div className="text-sm font-medium text-orange-100">{byRes[2].n + byRes[3].n} residual exposures need a treatment decision</div>
                  <div className="text-xs text-orange-300 mt-0.5">Reduce, accept, transfer or avoid → step 4</div>
                </button>
                {scopedKris.filter(k => k.status === "Red").length > 0 && (
                  <button onClick={() => setTab("KRI Monitoring")} className="w-full text-left rounded-xl border border-rose-700 bg-rose-900 px-3 py-2.5 hover:border-rose-400 transition-colors">
                    <div className="text-sm font-medium text-rose-100">{scopedKris.filter(k => k.status === "Red").length} KRI(s) in breach</div>
                    <div className="text-xs text-rose-300 mt-0.5">Escalation fired, mitigation required → step 5</div>
                  </button>
                )}
                <button onClick={() => setTab("Identify a Risk")} className="w-full text-left rounded-xl border border-slate-700 px-3 py-2.5 hover:border-teal-400 transition-colors">
                  <div className="text-sm font-medium text-slate-100 flex items-center gap-1.5"><Plus size={13} /> Propose a new risk</div>
                  <div className="text-xs text-slate-400 mt-0.5">Start the cycle → step 1</div>
                </button>
              </div>
            </Card>
          </div>
        </div>
      )}

      {/* ═══ STEP 1 — IDENTIFY: form on top, then workflow, then what you've submitted ═══ */}
      {tab === "Identify a Risk" && (
        <div className="space-y-4">
          <PolicyRiskSuggestions dept={form.dept} lockedDept={!!deptScope} activeId={usedSuggestion?.id} navigate={navigate}
            onUse={(s) => { setForm(f => fromSuggestion(s, f)); setUsedSuggestion(s); setSubmitted(false); }} />
          <Card className="p-6">
            <div className="flex items-center gap-2 mb-1"><span className="w-6 h-6 rounded-full bg-teal-700 text-white text-xs font-semibold flex items-center justify-center">1</span><span className="font-semibold text-slate-100">Capture the risk</span></div>
            <p className="text-sm text-slate-500 mb-5">Write it as cause → event → impact. The assistant can draft this for you. Nothing reaches the register without approval.</p>
            <div className="space-y-4">
              {usedSuggestion && (
                <div className="rounded-xl border border-violet-400/30 bg-violet-500/[0.07] px-3 py-2.5 text-sm text-violet-100 flex flex-wrap items-center gap-2">
                  <Sparkles size={14} /> Filled in from a suggestion on your policies and procedures. Check the wording, complete the rest, then submit.
                  <button onClick={() => { setUsedSuggestion(null); setForm(emptyForm()); }} className="ml-auto text-xs text-violet-200 underline underline-offset-2 hover:text-white">Clear and start blank</button>
                </div>
              )}
              <div>
                <label className="text-xs font-medium text-slate-500">Risk title</label>
                <input value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-3 py-2 text-sm focus:outline-none focus:border-teal-400" placeholder="e.g. Loss of key supplier for exam logistics" />
              </div>
              <div className="grid md:grid-cols-3 gap-3">
                {[["cause", "Because of… (cause)", "single supplier with no alternates"], ["event", "…this may happen (event)", "supplier ceases operations"], ["impact", "…resulting in (impact)", "exams delayed beyond SLA"]].map(([k, l, ph]) => (
                  <div key={k}>
                    <label className="text-xs font-medium text-slate-500">{l}</label>
                    <textarea value={form[k]} onChange={e => setForm(f => ({ ...f, [k]: e.target.value }))} rows={2} className="mt-1 w-full rounded-xl border border-slate-700 px-3 py-2 text-sm focus:outline-none focus:border-teal-400" placeholder={ph} />
                  </div>
                ))}
              </div>
              <AiRiskFramer form={form} category={form.category} onApply={(o) => setForm(f => ({ ...f, title: o.title || f.title, cause: o.cause || f.cause, event: o.event || f.event, impact: o.impact || f.impact }))} />
              <div className="grid md:grid-cols-4 gap-3">
                <div><label className="text-xs font-medium text-slate-500">Department</label>
                  <select value={form.dept} disabled={!!deptScope} onChange={e => setForm(f => ({ ...f, dept: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-2.5 py-2 text-sm bg-slate-800 disabled:bg-slate-700 disabled:text-slate-500">{(deptScope ? [deptScope] : DEPTS).map(d => <option key={d}>{d}</option>)}</select></div>
                <div><label className="text-xs font-medium text-slate-500">Category</label>
                  <select value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-2.5 py-2 text-sm bg-slate-800">
                    {RISK_CATEGORIES.map(c => <option key={c}>{c}</option>)}
                  </select></div>
                <div><label className="text-xs font-medium text-slate-500">Process / service</label>
                  <input value={form.process} onChange={e => setForm(f => ({ ...f, process: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-3 py-2 text-sm" /></div>
                <div><label className="text-xs font-medium text-slate-500">Suggested risk owner</label>
                  <input value={form.owner} onChange={e => setForm(f => ({ ...f, owner: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-3 py-2 text-sm" /></div>
              </div>
              <div>
                <label className="text-xs font-medium text-slate-500 flex items-center gap-1">Risk level <InfoTip k="tier" /></label>
                <div className="mt-1 grid md:grid-cols-2 gap-2">
                  {[[2, "Tier 2 · Departmental", "Sits within your department or section and is managed there. Most new risks start here."], [1, "Tier 1 · Organizational", "Threatens the organization as a whole or several departments. Owned at executive level."]].map(([t, l, d]) => (
                    <button type="button" key={t} onClick={() => setForm(f => ({ ...f, tier: t }))} className={`text-left rounded-xl border px-3 py-2.5 transition-colors ${form.tier === t ? "border-teal-400/60 bg-teal-500/10" : "border-slate-700 hover:border-slate-500"}`}>
                      <div className={`text-sm font-semibold ${form.tier === t ? "text-teal-200" : "text-slate-200"}`}>{l}</div>
                      <div className="text-xs text-slate-400 mt-0.5">{d}</div>
                    </button>
                  ))}
                </div>
                {form.tier === 2 && (form.category === "Information Security Risk" || form.category === "Technology Risk") && <div className="text-xs text-violet-300 mt-1.5">Tip: detailed asset-level security risks are recorded in Information Security → Risk Assessment and roll up to a risk like this one.</div>}
              </div>
              <button onClick={submit} className="bg-gradient-to-b from-teal-500 to-teal-700 hover:from-teal-400 hover:to-teal-600 shadow-md text-white rounded-xl px-5 py-2.5 text-sm font-semibold transition-colors flex items-center gap-2"><Send size={14} /> Submit for approval</button>
              {submitted && <div className="text-sm text-emerald-300 bg-emerald-900 rounded-xl px-3 py-2 flex items-center gap-2"><CheckCircle2 size={15} /> Submitted — it now sits with your line manager and appears below with lifecycle "Submitted".</div>}
            </div>
          </Card>
          <div className="grid lg:grid-cols-3 gap-4">
            <Card className="p-5 lg:col-span-2">
              <div className="font-semibold text-slate-100 text-sm mb-3">Recently identified — awaiting workflow</div>
              {enriched.filter(r => ["Submitted", "Under Review"].includes(r.lifecycle)).length === 0 && <div className="text-sm text-slate-400">Nothing in the approval pipeline right now.</div>}
              {enriched.filter(r => ["Submitted", "Under Review"].includes(r.lifecycle)).map(r => (
                <button key={r.id} onClick={() => openRisk(r)} className="w-full flex items-center gap-3 rounded-xl border border-slate-700 px-3 py-2.5 mb-2 hover:border-teal-400 transition-colors text-left">
                  <span className="text-xs font-mono text-slate-400">{r.id}</span>
                  <span className="text-sm text-slate-100 flex-1 truncate">{r.title}</span>
                  <span className="text-xs text-slate-300 flex items-center"><Dot color={LIFE_COLORS[r.lifecycle]} />{r.lifecycle}</span>
                </button>
              ))}
            </Card>
            <Card className="p-5">
              <div className="font-semibold text-slate-100 text-sm mb-3">The approval path</div>
              {["You / champion submit", "Line manager review", "Department head approval", "GRC owner review & taxonomy check", "Enters register → step 2: Assess"].map((s, i) => (
                <div key={s} className="flex gap-3 pb-3 relative">
                  <div className="flex flex-col items-center"><div className={`w-5 h-5 rounded-full flex items-center justify-center text-xs font-semibold ${i === 0 ? "bg-teal-700 text-white" : "bg-slate-700 text-slate-500"}`}>{i + 1}</div>{i < 4 && <div className="w-px flex-1 bg-slate-600 mt-1" />}</div>
                  <div className="text-xs text-slate-300 pt-0.5">{s}</div>
                </div>
              ))}
            </Card>
          </div>
        </div>
      )}

      {/* ═══ STEP 2 — ASSESS: pending queue → assign assessors → votes (horizontal) → consolidation ═══ */}
      {tab === "Assessment Workshop" && (
        <div className="space-y-4">
          <Card className="p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 mb-1"><span className="w-6 h-6 rounded-full bg-teal-700 text-white text-xs font-semibold flex items-center justify-center">2</span><span className="font-semibold text-slate-100">Assessment workshops — by department</span></div>
                <p className="text-sm text-slate-500 max-w-2xl">Risks are assessed department by department. {deptScope ? "Your department's queue is shown below." : "Select a department to see what's to be initiated, in progress or already assessed, then run its workshop."}</p>
              </div>
              <div>
                <label className="text-xs font-medium text-slate-500">Department</label>
                <select value={wsDept} onChange={e => setWsDept(e.target.value)} disabled={!!deptScope}
                  className="mt-1 block w-56 rounded-xl border border-slate-700 px-3 py-2 text-sm bg-slate-800 disabled:bg-slate-700 focus:outline-none focus:border-teal-400">
                  {!deptScope && <option value="All">All departments</option>}
                  {wsDeptList.map(d => <option key={d} value={d}>{d}</option>)}
                </select>
              </div>
            </div>
          </Card>

          {/* per-department status board */}
          {wsDept === "All" ? (
            <Card className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="text-left text-xs text-slate-400 uppercase tracking-wide">{["Department", "To be initiated", "In progress", "Assessed", "Total", ""].map(h => <th key={h} className="px-4 py-3 font-medium">{h}</th>)}</tr></thead>
                <tbody>
                  {wsDeptList.map(d => {
                    const rs = enriched.filter(r => r.dept === d);
                    const ti = rs.filter(r => wsStatusOf(r) === "To be initiated").length;
                    const ip = rs.filter(r => wsStatusOf(r) === "In progress").length;
                    const as = rs.filter(r => wsStatusOf(r) === "Assessed").length;
                    return (
                      <tr key={d} className="border-t border-slate-700 hover:bg-slate-700 cursor-pointer" onClick={() => setWsDept(d)}>
                        <td className="px-4 py-3 font-medium text-slate-100">{d}</td>
                        <td className="px-4 py-3">{ti > 0 ? <span className="text-xs font-semibold rounded-full px-2 py-0.5 bg-amber-900 text-amber-300">{ti}</span> : <span className="text-slate-300">—</span>}</td>
                        <td className="px-4 py-3">{ip > 0 ? <span className="text-xs font-semibold rounded-full px-2 py-0.5 bg-cyan-900 text-cyan-300">{ip}</span> : <span className="text-slate-300">—</span>}</td>
                        <td className="px-4 py-3">{as > 0 ? <span className="text-xs font-semibold rounded-full px-2 py-0.5 bg-emerald-900 text-emerald-300">{as}</span> : <span className="text-slate-300">—</span>}</td>
                        <td className="px-4 py-3 text-slate-500">{rs.length}</td>
                        <td className="px-4 py-3 text-right"><span className="text-xs text-teal-300 font-medium flex items-center justify-end gap-1">Open <ArrowRight size={12} /></span></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </Card>
          ) : (
            <div className="grid grid-cols-3 gap-3">
              {[["To be initiated", "#fb923c", "bg-amber-900"], ["In progress", "#0e7490", "bg-cyan-900"], ["Assessed", "#34d399", "bg-emerald-900"]].map(([label, color, bg]) => (
                <Card key={label} className="p-4">
                  <div className="text-xs text-slate-500">{label}</div>
                  <div className="text-2xl font-semibold mt-0.5" style={{ color }}>{wsScoped.filter(r => wsStatusOf(r) === label).length}</div>
                </Card>
              ))}
            </div>
          )}

          {/* pending queue for the selected department */}
          <Card className="p-5">
            <div className="font-semibold text-slate-100 text-sm mb-1">Risks to be initiated {wsDept !== "All" && <span className="font-normal text-slate-400">· {wsDept}</span>}</div>
            <p className="text-sm text-slate-500 mb-4">Identified risks awaiting a workshop. Initiate an assessment to assign SMEs and collect votes.</p>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="text-left text-xs text-slate-400 uppercase tracking-wide">{["ID", "Risk", "Department", "Lifecycle", "Owner", ""].map(h => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}</tr></thead>
                <tbody>
                  {wsScoped.filter(r => wsStatusOf(r) === "To be initiated").length === 0 && <tr><td colSpan={6} className="px-3 py-4 text-sm text-slate-400">Nothing to initiate in this scope — all risks here are in progress or assessed.</td></tr>}
                  {wsScoped.filter(r => wsStatusOf(r) === "To be initiated").map(r => (
                    <tr key={r.id} className="border-t border-slate-700">
                      <td className="px-3 py-2.5 font-mono text-xs text-slate-400">{r.id}</td>
                      <td className="px-3 py-2.5 text-slate-100 font-medium max-w-xs truncate">{r.title}</td>
                      <td className="px-3 py-2.5 text-slate-500 whitespace-nowrap">{r.dept}</td>
                      <td className="px-3 py-2.5"><span className="text-xs text-slate-300 flex items-center"><Dot color={LIFE_COLORS[r.lifecycle]} />{r.lifecycle}</span></td>
                      <td className="px-3 py-2.5 text-slate-500 whitespace-nowrap">{r.owner}</td>
                      <td className="px-3 py-2.5 text-right">
                        <button onClick={() => { setSession({ risk: r.id, stage: "assign", assessors: [] }); setPickAssessors([]); toast(`Assessment initiated for ${r.id}`, "info"); }}
                          className="text-xs font-semibold text-white bg-gradient-to-b from-teal-500 to-teal-700 hover:from-teal-400 hover:to-teal-600 shadow-md rounded-lg px-3 py-1.5 transition-colors whitespace-nowrap">Initiate assessment</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          {session.stage === "assign" && sessionRisk && (wsDept === "All" || sessionRisk.dept === wsDept) && (
            <Card className="p-5 border-teal-600 ring-1 ring-teal-600">
              <div className="font-semibold text-slate-100 text-sm mb-1">Assign assessors · {session.risk} — {sessionRisk.title}</div>
              <p className="text-xs text-slate-500 mb-3">Pick the SMEs and stakeholders who should vote. Each receives a task with the risk statement and assessment guidance.</p>
              <div className="flex flex-wrap gap-2 mb-4">
                {SMES.map(p => (
                  <button key={p} onClick={() => setPickAssessors(a => a.includes(p) ? a.filter(x => x !== p) : [...a, p])}
                    className={`text-sm rounded-full px-3 py-1.5 border transition-colors ${pickAssessors.includes(p) ? "border-teal-600 bg-teal-900 text-teal-300 font-medium" : "border-slate-700 text-slate-300 hover:border-teal-400"}`}>
                    {pickAssessors.includes(p) && <CheckCircle2 size={13} className="inline mr-1 -mt-0.5" />}{p}
                  </button>
                ))}
              </div>
              <button disabled={pickAssessors.length < 2} onClick={() => setSession(s => ({ ...s, stage: "invited", assessors: pickAssessors }))}
                className="bg-gradient-to-b from-teal-500 to-teal-700 hover:from-teal-400 hover:to-teal-600 shadow-md disabled:opacity-40 text-white rounded-xl px-4 py-2 text-sm font-semibold transition-colors">Start voting session ({pickAssessors.length} assessors)</button>
              {pickAssessors.length < 2 && <span className="text-xs text-slate-400 ml-3">Select at least two assessors.</span>}
            </Card>
          )}

          {session.stage === "invited" && sessionRisk && (wsDept === "All" || sessionRisk.dept === wsDept) && (
            <Card className="p-5">
              <div className="font-semibold text-slate-100 text-sm mb-1 flex items-center gap-2"><Clock size={14} className="text-amber-300" /> Voting open · {session.risk} — {sessionRisk.title}</div>
              <p className="text-xs text-slate-500 mb-3">Invitations sent. Votes appear below as each assessor submits likelihood, impact, confidence and rationale. 0 of {session.assessors.length} received.</p>
              <div className="flex flex-wrap gap-2">{session.assessors.map(a => <span key={a} className="text-xs bg-slate-700 text-slate-300 rounded-full px-2.5 py-1 flex items-center gap-1"><Clock size={11} /> {a} — pending</span>)}</div>
            </Card>
          )}

          {session.stage === "voting" && (wsDept === "All" || (sessionRisk && sessionRisk.dept === wsDept)) && (
            <>
              <div>
                <div className="flex items-center justify-between mb-2">
                  <div className="font-semibold text-slate-100 text-sm">Votes received · ERM-001 — Critical digital services disruption <span className="text-xs font-normal text-teal-300 bg-teal-900 rounded-full px-2 py-0.5 ml-1">4 of 5 in</span></div>
                </div>
                <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-3">
                  {VOTES.map(v => (
                    <Card key={v.who} className="p-4">
                      <div className="text-sm font-semibold text-slate-100">{v.who}</div>
                      <div className="text-xs text-slate-400">SME · {ASSESSOR_DEPT[v.who] || "—"}</div>
                      <div className="flex gap-2 mt-2">
                        <span className="text-xs bg-slate-700 rounded-full px-2 py-0.5 font-medium">L {v.L}</span>
                        <span className="text-xs bg-slate-700 rounded-full px-2 py-0.5 font-medium">I {v.I}</span>
                        <span className={`text-xs rounded-full px-2 py-0.5 ${v.conf === "High" ? "bg-emerald-900 text-emerald-300" : "bg-amber-900 text-amber-300"}`}>{v.conf}</span>
                      </div>
                      <p className="text-xs text-slate-500 mt-2 leading-snug">{v.note}</p>
                    </Card>
                  ))}
                </div>
              </div>

              {/* categorized votes breakdown — shown separately underneath */}
              <Card className="p-5">
                <div className="font-semibold text-slate-100 text-sm mb-3">Votes, categorized</div>
                <div className="grid md:grid-cols-3 gap-5">
                  {[["Likelihood", "L"], ["Impact", "I"]].map(([label, key]) => {
                    const dist = [1, 2, 3, 4, 5].map(v => ({ v, n: VOTES.filter(x => x[key] === v).length }));
                    const mode = dist.reduce((a, b) => b.n > a.n ? b : a, dist[0]);
                    return (
                      <div key={key}>
                        <div className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">{label} votes</div>
                        <div className="space-y-1.5">
                          {dist.map(d => (
                            <div key={d.v} className="flex items-center gap-2">
                              <span className="text-xs text-slate-400 w-4">{d.v}</span>
                              <div className="flex-1 h-4 bg-slate-700 rounded-md overflow-hidden"><div className="h-full rounded-md" style={{ width: `${(d.n / VOTES.length) * 100}%`, background: d.v === mode.v && d.n ? "#2dd4bf" : "#cbd5e1" }} /></div>
                              <span className="text-xs text-slate-500 w-8">{d.n ? d.n + (d.n === 1 ? " vote" : "") : ""}</span>
                            </div>
                          ))}
                        </div>
                        <div className="text-xs text-slate-400 mt-1.5">Consensus at <span className="font-semibold text-slate-300">{key} {mode.v}</span></div>
                      </div>
                    );
                  })}
                  <div>
                    <div className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Confidence & agreement</div>
                    <div className="space-y-2">
                      {["High", "Medium", "Low"].map(c => { const n = VOTES.filter(v => v.conf === c).length; return (
                        <div key={c} className="flex items-center justify-between text-sm"><span className="text-slate-300">{c} confidence</span><span className="font-semibold text-slate-100">{n}</span></div>
                      ); })}
                    </div>
                    <div className="mt-3 pt-3 border-t border-slate-700 text-xs">
                      {(() => { const Ls = VOTES.map(v => v.L), Is = VOTES.map(v => v.I); const spread = (Math.max(...Ls) - Math.min(...Ls)) + (Math.max(...Is) - Math.min(...Is)); return (
                        <div className={`rounded-lg px-2.5 py-2 ${spread <= 2 ? "bg-emerald-900 text-emerald-300" : "bg-amber-900 text-amber-300"}`}>{spread <= 2 ? "Strong agreement — low spread across assessors." : "Some divergence — review outliers before consolidating."}</div>
                      ); })()}
                    </div>
                  </div>
                </div>
                <div className="mt-4 pt-3 border-t border-slate-700">
                  <div className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Outliers & rationale to reconcile</div>
                  <div className="space-y-1.5">
                    {(() => { const avgLn = VOTES.reduce((s, v) => s + v.L, 0) / VOTES.length, avgIn = VOTES.reduce((s, v) => s + v.I, 0) / VOTES.length;
                      const out = VOTES.filter(v => Math.abs(v.L - avgLn) >= 1 || Math.abs(v.I - avgIn) >= 1);
                      return out.length ? out.map(v => <div key={v.who} className="text-xs text-slate-300 flex gap-2"><span className="font-medium text-amber-300 whitespace-nowrap">{v.who} (L{v.L}/I{v.I})</span><span className="text-slate-500">{v.note}</span></div>)
                        : <div className="text-xs text-slate-400">No material outliers.</div>;
                    })()}
                  </div>
                </div>
              </Card>
              <Card className="p-5">
                <div className="font-semibold text-slate-100 text-sm mb-3">Consolidation & final rating</div>
                <div className="grid md:grid-cols-4 gap-4 items-center">
                  <div className="grid grid-cols-2 gap-2 text-center">
                    <div className="bg-slate-700 rounded-xl py-3"><div className="text-2xl font-semibold text-slate-100">{avgL}</div><div className="text-xs text-slate-400">Avg L</div></div>
                    <div className="bg-slate-700 rounded-xl py-3"><div className="text-2xl font-semibold text-slate-100">{avgI}</div><div className="text-xs text-slate-400">Avg I</div></div>
                  </div>
                  <div className="md:col-span-2">
                    <ResponsiveContainer width="100%" height={130}>
                      <BarChart data={VOTES.map(v => ({ name: v.who.split(" ")[0], L: v.L, I: v.I }))}>
                        <XAxis dataKey="name" tick={{ fontSize: 10, fill: "#94a3b8" }} axisLine={false} tickLine={false} /><YAxis hide domain={[0, 5]} />
                        <Tooltip /><Bar dataKey="L" fill="#5eead4" radius={[3, 3, 0, 0]} /><Bar dataKey="I" fill="#2dd4bf" radius={[3, 3, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                    <div className="text-xs text-slate-500 flex gap-4"><span>Range L 3–4 · I 4–5</span><span className="text-amber-300">Outlier: Sara Lin (I=4)</span></div>
                  </div>
                  <div className="rounded-xl bg-slate-700 p-3 text-center">
                    <div className="text-xs text-slate-400">Proposed final</div>
                    <div className="text-lg font-semibold text-slate-100 mt-0.5">L4 + I5 = 9</div>
                    <Pill map={RATE_COLORS} label="Extreme" />
                    <button className="mt-3 w-full bg-gradient-to-b from-teal-500 to-teal-700 hover:from-teal-400 hover:to-teal-600 shadow-md text-white rounded-xl py-2 text-xs font-semibold transition-colors">Send for owner approval</button>
                  </div>
                </div>
                <div className="text-xs text-slate-400 mt-3 border-t border-slate-700 pt-2.5">Once the risk owner, department head and GRC owner approve the rating, the risk moves to step 3 — capture and rate its controls.</div>
              </Card>
            </>
          )}
        </div>
      )}

      {/* ═══ STEP 3 — CONTROLS & REASSESSMENT: per-risk flow inherent → controls → residual ═══ */}
      {tab === "Controls & Reassessment" && (
        <div className="space-y-4">
          <Card className="p-5">
            <div className="flex items-center gap-2 mb-1"><span className="w-6 h-6 rounded-full bg-teal-700 text-white text-xs font-semibold flex items-center justify-center">3</span><span className="font-semibold text-slate-100">Capture controls, rate adequacy, derive residual</span></div>
            <p className="text-sm text-slate-500">Controls belong to a risk — they're captured after the inherent rating is agreed. Each is rated 1–10 (lower = stronger); the average drives the residual class, which decides whether step 4 (treatment) is mandatory.</p>
          </Card>

          <Card className="p-5">
            <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-100 mb-3"><Sparkles size={15} className="text-violet-300" /> Add a control — with AI assistance</div>
            <div className="grid md:grid-cols-2 gap-3">
              <div><label className="text-xs font-medium text-slate-500">Risk</label>
                <select value={ctrlForm.risk} onChange={e => setCtrlForm(f => ({ ...f, risk: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-2.5 py-2 text-sm bg-slate-800"><option value="">Select risk…</option>{enriched.filter(r => r.lifecycle !== "Submitted").map(r => <option key={r.id} value={r.id}>{r.id} · {r.title}</option>)}</select></div>
              <div><label className="text-xs font-medium text-slate-500">Control owner</label><input value={ctrlForm.owner} onChange={e => setCtrlForm(f => ({ ...f, owner: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-3 py-2 text-sm" /></div>
            </div>
            <div className="mt-3"><label className="text-xs font-medium text-slate-500">Control description</label>
              <textarea value={ctrlForm.n} onChange={e => setCtrlForm(f => ({ ...f, n: e.target.value }))} rows={2} className="mt-1 w-full rounded-xl border border-slate-700 px-3 py-2 text-sm focus:outline-none focus:border-teal-400" placeholder="Describe the control in plain language — AI can refine it to best practice" />
              <AiTextAssist kind="control" draft={ctrlForm.n} context={(enriched.find(r => r.id === ctrlForm.risk) || {}).statement || (enriched.find(r => r.id === ctrlForm.risk) || {}).title || "a risk"} onApply={t => setCtrlForm(f => ({ ...f, n: t }))} />
            </div>
            <div className="grid md:grid-cols-4 gap-3 mt-3">
              <div><label className="text-xs font-medium text-slate-500">Type</label><select value={ctrlForm.type} onChange={e => setCtrlForm(f => ({ ...f, type: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-2.5 py-2 text-sm bg-slate-800">{["Preventive", "Detective", "Corrective"].map(t => <option key={t}>{t}</option>)}</select></div>
              <div><label className="text-xs font-medium text-slate-500">Nature</label><select value={ctrlForm.nature} onChange={e => setCtrlForm(f => ({ ...f, nature: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-2.5 py-2 text-sm bg-slate-800">{["Manual", "Automated", "Hybrid"].map(t => <option key={t}>{t}</option>)}</select></div>
              <div><label className="text-xs font-medium text-slate-500">Adequacy (1–10)</label><input type="number" min={1} max={10} value={ctrlForm.rating} onChange={e => setCtrlForm(f => ({ ...f, rating: +e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-3 py-2 text-sm" /></div>
              <div><label className="text-xs font-medium text-slate-500">Test frequency</label><select value={ctrlForm.freq} onChange={e => setCtrlForm(f => ({ ...f, freq: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-2.5 py-2 text-sm bg-slate-800">{["Monthly", "Quarterly", "Bi-annually", "Annually"].map(t => <option key={t}>{t}</option>)}</select></div>
            </div>
            <button onClick={() => { if (!ctrlForm.risk || !ctrlForm.n) return; setAddedControls(m => ({ ...m, [ctrlForm.risk]: [...(m[ctrlForm.risk] || []), { id: "C-" + Date.now(), n: ctrlForm.n, type: ctrlForm.type, nature: ctrlForm.nature, owner: ctrlForm.owner || "TBD", rating: ctrlForm.rating, std: "Internal control", next: "scheduled" }] })); setCtrlForm({ risk: "", n: "", type: "Preventive", nature: "Manual", owner: "", rating: 4, freq: "Quarterly" }); }}
              disabled={!ctrlForm.risk || !ctrlForm.n} className="mt-4 bg-gradient-to-b from-teal-500 to-teal-700 hover:from-teal-400 hover:to-teal-600 shadow-md disabled:opacity-40 text-white rounded-xl px-5 py-2 text-sm font-semibold flex items-center gap-1.5 transition-colors"><Plus size={14} /> Add control</button>
          </Card>

          {enriched.filter(r => r.lifecycle !== "Submitted").map(r => {
            const ctrls = [...(RISK_CONTROLS[r.id] || []), ...(addedControls[r.id] || [])];
            const avg = ctrls.length ? Math.round(ctrls.reduce((s, c) => s + c.rating, 0) / ctrls.length) : null;
            return (
              <Card key={r.id} className="p-5">
                <div className="flex flex-wrap items-center gap-3">
                  <button onClick={() => openRisk(r)} className="flex items-center gap-2 min-w-0 flex-1 text-left group">
                    <span className="font-mono text-xs text-slate-400">{r.id}</span>
                    <span className="font-medium text-slate-100 text-sm truncate group-hover:text-teal-300">{r.title}</span>
                  </button>
                  <div className="flex items-center gap-2 text-xs flex-shrink-0">
                    <span className="rounded-full px-2 py-0.5 font-medium" style={{ background: RATE_COLORS[r.rating].bg, color: RATE_COLORS[r.rating].text }}>Inherent {r.score} · {r.rating}</span>
                    <ChevronRight size={13} className="text-slate-300" />
                    <span className="bg-slate-700 rounded-full px-2 py-0.5 text-slate-300">{ctrls.length} control(s){avg ? ` · avg ${avg} (${controlAdequacy(avg).split(" · ")[0]})` : ""}</span>
                    <ChevronRight size={13} className="text-slate-300" />
                    <Pill map={RES_COLORS} label={r.res} />
                  </div>
                </div>
                {ctrls.length > 0 ? (
                  <div className="grid md:grid-cols-3 gap-2 mt-3">
                    {ctrls.map(c => (
                      <div key={c.id} className="rounded-xl bg-slate-700 p-3">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-slate-200 truncate">{c.n}</span>
                          <span className={`text-xs font-semibold rounded-full px-1.5 ${c.rating <= 4 ? "bg-emerald-900 text-emerald-300" : "bg-orange-900 text-orange-300"}`}>{c.rating}</span>
                        </div>
                        <div className="text-xs text-slate-400 mt-1">{c.type} · {c.nature} · owner {c.owner}</div>
                        <div className="text-xs text-violet-300 mt-0.5">{c.std} · next test {c.next}</div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="mt-3 text-xs text-slate-400 bg-slate-700 rounded-lg px-3 py-2 flex items-center justify-between">
                    <span>No controls captured yet — capture them to reassess and derive the residual class.</span>
                    <button className="text-teal-300 font-semibold whitespace-nowrap ml-3">+ Add control</button>
                  </div>
                )}
                {(r.res === "Continuous Review" || r.res === "Active Management") && (
                  <div className="mt-3 text-xs text-orange-300 bg-orange-900 rounded-lg px-3 py-2 flex items-center gap-1.5"><AlertTriangle size={12} /> Residual "{r.res}" → treatment is mandatory. <button onClick={() => setTab("Treatment")} className="font-semibold underline ml-1">Go to step 4</button></div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      {/* ═══ STEP 4 — TREAT ═══ */}
      {tab === "Treatment" && (
        <div className="space-y-4">
          <Card className="p-5">
            <div className="flex items-center gap-2 mb-1"><span className="w-6 h-6 rounded-full bg-teal-700 text-white text-xs font-semibold flex items-center justify-center">4</span><span className="font-semibold text-slate-100">Decide & plan treatment</span></div>
            <p className="text-sm text-slate-500">Every Continuous Review / Active Management residual needs a decision: reduce, accept, transfer or avoid — with a mitigation owner, target date, resources and an approval route. Acceptance of higher residuals escalates up the governance structure.</p>
            <div className="flex flex-wrap gap-2 mt-3">
              {enriched.filter(r => ["Continuous Review", "Active Management"].includes(r.res)).map(r => (
                <button key={r.id} onClick={() => openRisk(r)} className="text-xs rounded-full px-2.5 py-1 font-medium hover:opacity-80 transition-opacity" style={{ background: RES_COLORS[r.res].bg, color: RES_COLORS[r.res].text }}>{r.id} · {r.res}</button>
              ))}
            </div>
          </Card>

          <Card className="p-5">
            <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-100 mb-3"><Sparkles size={15} className="text-violet-300" /> Plan a treatment — with AI assistance</div>
            <div className="grid md:grid-cols-3 gap-3">
              <div><label className="text-xs font-medium text-slate-500">Risk</label>
                <select value={treatForm.risk} onChange={e => setTreatForm(f => ({ ...f, risk: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-2.5 py-2 text-sm bg-slate-800"><option value="">Select risk…</option>{enriched.map(r => <option key={r.id} value={r.id}>{r.id} · {r.title}</option>)}</select></div>
              <div><label className="text-xs font-medium text-slate-500">Strategy</label><select value={treatForm.strategy} onChange={e => setTreatForm(f => ({ ...f, strategy: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-2.5 py-2 text-sm bg-slate-800">{["Reduce", "Accept", "Transfer", "Avoid"].map(t => <option key={t}>{t}</option>)}</select></div>
              <div><label className="text-xs font-medium text-slate-500">Mitigation owner</label><input value={treatForm.owner} onChange={e => setTreatForm(f => ({ ...f, owner: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-3 py-2 text-sm" /></div>
            </div>
            <div className="mt-3"><label className="text-xs font-medium text-slate-500">Treatment / mitigation action</label>
              <textarea value={treatForm.action} onChange={e => setTreatForm(f => ({ ...f, action: e.target.value }))} rows={2} className="mt-1 w-full rounded-xl border border-slate-700 px-3 py-2 text-sm focus:outline-none focus:border-teal-400" placeholder="Describe the action — AI can sharpen it into a best-practice treatment" />
              <AiTextAssist kind="treatment" draft={treatForm.action} context={(enriched.find(r => r.id === treatForm.risk) || {}).statement || (enriched.find(r => r.id === treatForm.risk) || {}).title || "a risk"} onApply={t => setTreatForm(f => ({ ...f, action: t }))} />
            </div>
            <div className="flex items-end gap-3 mt-3">
              <div className="w-48"><label className="text-xs font-medium text-slate-500">Target date</label><input type="date" value={treatForm.target} onChange={e => setTreatForm(f => ({ ...f, target: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-3 py-2 text-sm" /></div>
              <button onClick={() => { if (!treatForm.risk || !treatForm.action) return; setAddedTreatments(a => [...a, { r: treatForm.risk, s: treatForm.strategy, a: treatForm.action, o: treatForm.owner || "TBD", t: treatForm.target || "—", ap: "Dept Head → GRC Owner", st: treatForm.strategy === "Accept" ? "Accepted" : "Planned" }]); setTreatForm({ risk: "", strategy: "Reduce", action: "", owner: "", target: "" }); }}
                disabled={!treatForm.risk || !treatForm.action} className="bg-gradient-to-b from-teal-500 to-teal-700 hover:from-teal-400 hover:to-teal-600 shadow-md disabled:opacity-40 text-white rounded-xl px-5 py-2 text-sm font-semibold flex items-center gap-1.5 transition-colors"><Plus size={14} /> Add treatment</button>
            </div>
          </Card>

          <Card className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-xs text-slate-400 uppercase tracking-wide">
                {["Risk", "Strategy", "Action", "Mitigation owner", "Target", "Approval route", "Status"].map(h => <th key={h} className="px-4 py-3 font-medium whitespace-nowrap">{h}</th>)}
              </tr></thead>
              <tbody>
                {[...[
                  { r: "ERM-001", s: "Reduce", a: "MFA enforcement + middleware patching + SOC use-case expansion", o: "Jin Park", t: "2026-08-15", ap: "Dept Head → CISO → GRC Owner", st: "In Progress" },
                  { r: "ERM-007", s: "Reduce", a: "Secondary vendor qualification & tested exit plan", o: "Jin Park", t: "2026-08-01", ap: "Dept Head → GRC Owner", st: "In Progress" },
                  { r: "ERM-010", s: "Reduce", a: "Quarterly DR failover tests for 2 critical apps", o: "Jin Park", t: "2026-07-30", ap: "CISO → BCM Specialist", st: "In Progress" },
                  { r: "ERM-004", s: "Reduce", a: "Finalize & approve departmental procedures", o: "Head of L&A", t: "2026-05-30", ap: "Dept Head → GRC Owner", st: "Overdue" },
                  { r: "ERM-008", s: "Accept", a: "Documented acceptance — interim workload controls", o: "Head of HC", t: "—", ap: "Dept Head → DG (acceptance)", st: "Accepted" },
                ], ...addedTreatments].filter(t => enriched.some(r => r.id === t.r)).map(t => (
                  <tr key={t.r + t.a} className="border-t border-slate-700">
                    <td className="px-4 py-3 font-mono text-xs text-slate-400">{t.r}</td>
                    <td className="px-4 py-3"><span className="text-xs bg-slate-700 rounded-full px-2 py-0.5 text-slate-300">{t.s}</span></td>
                    <td className="px-4 py-3 text-slate-200 max-w-sm">{t.a}</td>
                    <td className="px-4 py-3 text-slate-500 whitespace-nowrap">{t.o}</td>
                    <td className="px-4 py-3 text-slate-500 whitespace-nowrap">{t.t}</td>
                    <td className="px-4 py-3 text-xs text-slate-400 whitespace-nowrap">{t.ap}</td>
                    <td className="px-4 py-3"><span className={`text-xs rounded-full px-2 py-0.5 font-medium ${t.st === "Overdue" ? "bg-rose-900 text-rose-300" : t.st === "Accepted" ? "bg-slate-700 text-slate-300" : t.st === "Planned" ? "bg-cyan-900 text-cyan-300" : "bg-amber-900 text-amber-300"}`}>{t.st}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="px-4 py-3 text-xs text-slate-400 border-t border-slate-700">Treatments link to the corrective action tracker; closure requires evidence and validation, after which the risk is reassessed and moves to step 5 — monitoring.</div>
          </Card>
        </div>
      )}

      {/* ═══ STEP 5 — MONITOR ═══ */}
      {tab === "KRI Monitoring" && (
        <div className="space-y-3">
          <Card className="p-5">
            <div className="flex items-center gap-2 mb-1"><span className="w-6 h-6 rounded-full bg-teal-700 text-white text-xs font-semibold flex items-center justify-center">5</span><span className="font-semibold text-slate-100">Monitor & review</span></div>
            <p className="text-sm text-slate-500">KRIs watch each risk between reviews. A red breach fires the escalation workflow to the risk owner and requires a mitigation plan; persistent breaches trigger reassessment — back to step 2.</p>
          </Card>
          {scopedKris.length === 0 && <Card className="p-5 text-sm text-slate-400">No KRIs configured for risks visible to your department.</Card>}
          {scopedKris.map(k => (
            <Card key={k.name} className="p-4 flex flex-wrap items-center gap-4">
              <div className="flex-1 min-w-48">
                <div className="font-medium text-slate-100 text-sm">{k.name}</div>
                <div className="text-xs text-slate-400 mt-0.5">{k.risk} · owner {k.owner} · thresholds G {k.green} / A {k.amber} / R {k.red}</div>
              </div>
              <div className="w-32 h-10">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={k.trend.map((v, i) => ({ i, v }))}><Line dataKey="v" stroke={k.status === "Red" ? "#f87171" : k.status === "Amber" ? "#fbbf24" : "#34d399"} strokeWidth={2} dot={false} /></LineChart>
                </ResponsiveContainer>
              </div>
              <div className="text-right">
                <div className="text-lg font-semibold text-slate-100">{k.value}{typeof k.value === "number" && k.value < 100 && String(k.value).includes(".") ? "%" : ""}</div>
                <span className={`text-xs rounded-full px-2 py-0.5 font-semibold ${k.status === "Red" ? "bg-rose-900 text-rose-300" : k.status === "Amber" ? "bg-amber-900 text-amber-300" : "bg-emerald-900 text-emerald-300"}`}>{k.status}</span>
              </div>
              {k.status === "Red" && <div className="w-full text-xs text-rose-300 bg-rose-900 rounded-lg px-2.5 py-1.5 flex items-center gap-1.5"><AlertTriangle size={12} /> Breach rule fired → escalated to risk owner, mitigation plan required (see corrective actions).</div>}
            </Card>
          ))}
        </div>
      )}

      {/* ═══ OUTCOME — RISK REGISTER ═══ */}
      {tab === "Risk Register" && (
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center gap-2 p-4 border-b border-slate-700">
            <div className="inline-flex rounded-xl bg-black/20 p-1" role="group" aria-label="Filter by tier">
              {[["All", "All tiers"], [1, "Tier 1 · Organizational"], [2, "Tier 2 · Departmental"]].map(([v, l]) => (
                <button key={v} onClick={() => setFilt(f => ({ ...f, tier: v }))} className={`text-xs rounded-lg px-3 py-1.5 font-medium transition-colors ${filt.tier === v ? "bg-teal-500/20 text-teal-200" : "text-slate-400 hover:text-slate-200"}`}>
                  {l} <span className="text-slate-500">{v === "All" ? enriched.length : enriched.filter(r => r.tier === v).length}</span>
                </button>
              ))}
            </div>
            <InfoTip k="tier" />
            {!deptScope && (
              <select value={filt.dept} onChange={e => setFilt(f => ({ ...f, dept: e.target.value }))} className="glass-field text-xs rounded-lg px-2.5 py-1.5">
                <option value="All">All departments</option>{DEPTS.map(d => <option key={d}>{d}</option>)}
              </select>
            )}
            <select value={filt.res} onChange={e => setFilt(f => ({ ...f, res: e.target.value }))} className="glass-field text-xs rounded-lg px-2.5 py-1.5">
              <option value="All">All residual classes</option>{Object.keys(RES_COLORS).map(d => <option key={d}>{d}</option>)}
            </select>
            <label className="text-xs text-slate-300 flex items-center gap-1.5 cursor-pointer select-none">
              <input type="checkbox" checked={filt.isms} onChange={e => setFilt(f => ({ ...f, isms: e.target.checked }))} className="accent-violet-400" />
              Has asset risks (ISMS) <InfoTip k="rollUp" />
            </label>
            {filt.rating !== "All" && <button onClick={() => setFilt(f => ({ ...f, rating: "All" }))} className="text-xs rounded-full px-2.5 py-1 bg-white/5 text-slate-300 hover:bg-white/10">Inherent: {filt.rating} ✕</button>}
            {deptScope && <span className="text-xs bg-teal-900 text-teal-300 rounded-full px-2.5 py-1 font-medium">{deptScope} + shared risks</span>}
            <div className="ml-auto text-xs text-slate-400">{visible.length} risks · click a row to see what it’s linked to</div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-xs text-slate-400 uppercase tracking-wide">
                {[["", null], ["Risk", null], ["Tier", "tier"], ["Reaches", "reaches"], ["Residual", "residual"], ["Lifecycle", null]].map(([h, k]) => <th key={h} className="px-4 py-2.5 font-medium whitespace-nowrap"><span className="inline-flex items-center gap-1">{h}{k && <InfoTip k={k} size={11} />}</span></th>)}
              </tr></thead>
              <tbody>
                {visible.map(r => { const lk = riskLinkage(r, linkCtx); const isOpen = expanded === r.id; const gaps = lk.findings.filter(f => f.severity === "high").length; const nIs = ismsCount(r.id); return (
                  <Fragment key={r.id}>
                  <tr onClick={() => setExpanded(isOpen ? null : r.id)} className={`border-t border-slate-700 cursor-pointer transition-colors ${isOpen ? "bg-teal-900/40" : "hover:bg-teal-900/30"}`}>
                    <td className="pl-4 py-3 text-slate-400 w-6"><ChevronDown size={14} className={`transition-transform ${isOpen ? "" : "-rotate-90"}`} /></td>
                    <td className="px-4 py-3">
                      <div className="text-slate-100 font-medium">{r.title}</div>
                      <div className="text-xs text-slate-500 mt-0.5 flex items-center gap-1.5 flex-wrap">
                        <span className="font-mono">{r.id}</span>
                        <span>· {r.dept}</span>
                        {nIs > 0 && <span className="text-violet-300">· {nIs} asset risk{nIs > 1 ? "s" : ""} (ISMS)</span>}
                        {isSharedView(r, deptScope) && <span className="text-cyan-300">· shared with you</span>}
                      </div>
                    </td>
                    <td className="px-4 py-3"><TierBadge tier={r.tier} /></td>
                    <td className="px-4 py-3 whitespace-nowrap"><DomainChips domains={lk.domains} expected={lk.expected} size="sm" />{gaps > 0 && <span className="ml-1.5 text-[10px] rounded-full px-1.5 py-0.5 bg-rose-500/15 text-rose-300 font-semibold">{gaps} gap{gaps > 1 ? "s" : ""}</span>}</td>
                    <td className="px-4 py-3"><Pill map={RES_COLORS} label={r.res} /></td>
                    <td className="px-4 py-3 whitespace-nowrap"><span className="text-xs text-slate-300 flex items-center"><Dot color={LIFE_COLORS[r.lifecycle] || "#94a3b8"} />{r.lifecycle}</span></td>
                  </tr>
                  {isOpen && (
                    <tr className="bg-black/20"><td colSpan={6} className="px-4 py-4">
                      <RiskLinkagePanel linkage={lk} ctx={linkCtx} onOpenAsset={openAsset} onOpenRisk={() => openRisk(r)} />
                    </td></tr>
                  )}
                  </Fragment>
                ); })}
                {visible.length === 0 && <tr><td colSpan={6} className="px-4 py-8 text-center text-sm text-slate-400">No risks match these filters.</td></tr>}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* ═══ METHODOLOGY ═══ */}
      {tab === "Methodology" && (
        <div className="grid md:grid-cols-2 gap-4">
          <Card className="p-5 md:col-span-2">
            <div className="font-semibold text-slate-100 text-sm mb-1">How the risk levels fit together</div>
            <p className="text-xs text-slate-400 mb-3">One risk universe, three levels of detail. Lower levels roll up; nothing is managed in isolation.</p>
            <div className="grid md:grid-cols-3 gap-3">
              {[
                ["Tier 1 · Organizational", "ERM register", "Risks to the organization as a whole or across departments. Owned by executives, overseen by the Risk & Resilience Committee.", "e.g. ERM-001 Critical digital services disruption", "#5eead4"],
                ["Tier 2 · Departmental", "ERM register", "Risks within one department or section, managed locally. Escalated to Tier 1 when appetite is breached or other departments are affected.", "e.g. ERM-010 Data centre outage (IT)", "#cbd5e1"],
                ["Asset level", "ISMS · ISO 27001", "Risks to a single information asset (threat × vulnerability × CIA), assessed by IT / the CISO team. Each one rolls up to a Tier 1 or Tier 2 risk.", "e.g. IS-01 Ransomware on ERP Core → ERM-001", "#c4b5fd"],
              ].map(([t, where, d, ex, c], i) => (
                <div key={t} className="rounded-xl border border-white/5 bg-black/15 p-4">
                  <div className="flex items-center gap-2"><span className="w-5 h-5 rounded-full text-[11px] font-bold flex items-center justify-center" style={{ background: c + "22", color: c }}>{i + 1}</span><span className="text-sm font-semibold" style={{ color: c }}>{t}</span></div>
                  <div className="text-[11px] text-slate-500 mt-1 uppercase tracking-wide">{where}</div>
                  <p className="text-xs text-slate-300 mt-1.5">{d}</p>
                  <div className="text-[11px] text-slate-500 mt-2 font-mono">{ex}</div>
                </div>
              ))}
            </div>
          </Card>
          <Card className="p-5">
            <div className="font-semibold text-slate-100 text-sm mb-3">Scoring model (configurable)</div>
            <div className="text-sm text-slate-300 space-y-2">
              <p><strong>Inherent</strong> = Likelihood (1–5) + Impact (1–5). Impact is taken as the highest of financial, operational, reputational, regulatory, legal, safety, InfoSec and continuity dimensions.</p>
              <div className="flex flex-wrap gap-2">{Object.keys(RATE_COLORS).map(r => <Pill key={r} map={RATE_COLORS} label={r} />)}</div>
              <p className="text-xs text-slate-400">≤5 Low · 6 Moderate · 7–8 Significant · 9–10 Extreme</p>
            </div>
          </Card>
          <Card className="p-5">
            <div className="font-semibold text-slate-100 text-sm mb-3">Control adequacy (1–10, lower is stronger)</div>
            <div className="text-sm text-slate-300 space-y-1">
              {[["1–2", "Adequate · Excellent"], ["3–4", "Adequate · Good"], ["5–6", "Inadequate · Fair"], ["7–8", "Inadequate · Poor"], ["9–10", "Inadequate · Unsatisfactory"]].map(([a, b]) => (
                <div key={a} className="flex justify-between border-b border-slate-50 pb-1"><span className="font-mono text-xs text-slate-400">{a}</span><span>{b}</span></div>
              ))}
            </div>
          </Card>
          <Card className="p-5 md:col-span-2">
            <div className="font-semibold text-slate-100 text-sm mb-3">Residual classification & mandatory consequences</div>
            <div className="grid md:grid-cols-4 gap-3">
              {[
                ["No Major Concern", "No immediate action. Standard review cycle."],
                ["Periodic Monitoring", "Review on the defined cycle; watch KRIs."],
                ["Continuous Review", "Monitor closely, reassess controls, create mitigation where required."],
                ["Active Management", "Immediate management attention. Treatment plan, owner, target date and approval route are mandatory."],
              ].map(([k, d]) => (
                <div key={k} className="rounded-xl p-3" style={{ background: RES_COLORS[k].bg }}>
                  <div className="text-sm font-semibold" style={{ color: RES_COLORS[k].text }}>{k}</div>
                  <p className="text-xs mt-1" style={{ color: RES_COLORS[k].text }}>{d}</p>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}
    </div>
  );
};
