// @ts-nocheck
import { useEffect, useMemo, useRef, useState } from "react";
import { InfoTip } from "@/components/ui/InfoTip";
import { useGrc } from "@/store/grc";
import { useLinkageContext } from "@/store/useLinkage";
import { AlertTriangle, ArrowRight, CheckCircle2, Clock, PencilLine, Plus, Send, Shield, Sparkles, Users } from "lucide-react";
import { Bar, BarChart, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AiRiskFramer } from "@/components/ai/AiRiskFramer";
import { PolicyRiskSuggestions } from "@/components/policies/PolicyRiskSuggestions";
import { ORG_WIDE, RISK_CATEGORIES } from "@/lib/policyReview";
import { OrangeLanding } from "@/components/pdca/OrangeLanding";
import { RM_WEDGES } from "@/components/pdca/wedges";
import { Card } from "@/components/ui/Card";
import { Disclosure, NextHint, Reveal, StartHere } from "@/components/ui/Reveal";
import { Dot, Pill } from "@/components/ui/Pill";
import { Stepper } from "@/components/ui/Stepper";
import { TabBar } from "@/components/ui/TabBar";
import { ERM_STEPS } from "@/data/constants";
import { DEPTS, SECTIONS } from "@/data/org";
import { useConnectors } from "@/store/connectors";
import { KRIS, VOTES } from "@/data/risks";
import { matrixRating, riskVisible } from "@/lib/methodology";
import { nextRiskId, nextRiskRef, registerRows } from "@/lib/riskRegister";
import { CATEGORY_GROUPS, categoryGroup } from "@/lib/riskTaxonomy";
import { isRegistered, officialRisks, riskTasks, similarRisks, appetiteSummary, identificationGaps, waitingOn, wfOf, workingRisk } from "@/lib/riskWorkflow";
import { ApprovalsPanel } from "./ApprovalsPanel";
import { todayIso } from "./workflow";
import { AssessRisk } from "./AssessRisk";
import { ControlsPanel } from "./ControlsPanel";
import { MethodologyPanel } from "./MethodologyPanel";
import { RiskPortfolio } from "./RiskPortfolio";
import { RiskRegister } from "./RiskRegister";
import { TreatmentPanel } from "./TreatmentPanel";
import { StepHeader } from "./parts";
import { toast } from "@/lib/toast";
import { LEVEL_FILL, LIFE_COLORS, RATE_COLORS, RES_COLORS } from "@/styles/theme";
import { grad, gradCss } from "@/components/charts/gradients";
import { CardBand } from "@/components/ui/CardBand";

export const ERM = ({ risks, addRisk, openRisk, openAsset, tab, setTab, deptScope, navigate, startFilter, startFocus }) => {
  const linkCtx = useLinkageContext(risks);
  const tabs = ["Journey", "Overview", "Approvals & Reviews", "Identify a Risk", "Assessment Workshop", "Controls & Reassessment", "Treatment", "Risk Register", "Risk Portfolio", "KRI Monitoring", "Methodology"];
  /* Filter of the consolidated register; set from the overview, the portfolio charts and the heat map. */
  const [regFilter, setRegFilter] = useState(startFilter || {});
  /* Risk to open first when moving between the working steps. */
  const [focus, setFocus] = useState(startFocus ?? null);
  // Arriving from My Work or the bell: open the risk that was clicked.
  const [seenFocus, setSeenFocus] = useState(startFocus ?? null);
  if ((startFocus ?? null) !== seenFocus) { setSeenFocus(startFocus ?? null); if (startFocus) setFocus(startFocus); }
  const goStep = (t, id) => { setFocus(id); setTab(t); };
  const ismsRisks = useGrc(s => s.ismsRisks);
  const ismsCount = (id) => ismsRisks.filter(x => x.erm === id).length;
  const settings = useGrc(s => s.settings);
  const user = useGrc(s => s.user);
  const today = todayIso();
  /* The official register: only risks approved into it whose assessment has been released. */
  const allRows = useMemo(() => registerRows(officialRisks(risks)), [risks]);
  /* Every visible risk with its calculated register fields. `res` and `rating` are the names older panels use. */
  const enriched = useMemo(() => allRows.filter(r => riskVisible(r, deptScope)).map(r => ({ ...r, res: r.residual, rating: r.inherent })), [allRows, deptScope]);
  /* Risks in the register as they are being worked on: the assessment draft laid over the released values. */
  const workRows = useMemo(() => registerRows(risks.filter(isRegistered).map(workingRisk)).filter(r => riskVisible(r, deptScope)).map(r => ({ ...r, res: r.residual, rating: r.inherent })), [risks, deptScope]);
  /* Raised but not yet in the register. */
  const incoming = useMemo(() => risks.filter(r => riskVisible(r, deptScope) && ["Draft", "Returned", "With Department Head", "With Risk Specialist", "With Risk Committee"].includes(wfOf(r).stage)), [risks, deptScope]);
  const myTasks = useMemo(() => riskTasks(risks.filter(r => riskVisible(r, deptScope)), user, settings, today), [risks, deptScope, user, settings, today]);
  const appetite = useMemo(() => appetiteSummary(risks.filter(r => riskVisible(r, deptScope)), settings, today), [risks, deptScope, settings, today]);
  // Indicators kept by the service-health connector sit beside the sample ones, for the risk each is linked to.
  const connectorKris = useConnectors(s => s.kris);
  const scopedKris = [...KRIS, ...connectorKris].filter(k => enriched.some(r => r.id === k.risk));
  const goRegister = (patch) => { setRegFilter(patch || {}); setTab("Risk Register"); };

  /* — identification form — */
  const emptyForm = () => ({ title: "", cause: "", event: "", impact: "", dept: deptScope || DEPTS[0], section: SECTIONS[deptScope || DEPTS[0]][0], category: "Operational - Process", process: "", owner: "", tier: 2 });
  const deptAndSection = (dept, f) => ({ dept, section: (SECTIONS[dept] || []).includes(f.section) ? f.section : (SECTIONS[dept] || ["General"])[0] });
  /* A risk suggested from a policy or procedure fills the form; the user still checks and submits it. */
  const fromSuggestion = (s, f) => ({ ...f, title: s.title, cause: s.cause, event: s.event, impact: s.impact, category: s.category, tier: s.tier, ...deptAndSection(deptScope || (s.dept === ORG_WIDE ? f.dept : s.dept), f) });
  // Arriving from Policies & Procedures with a suggestion chosen: start with it filled in.
  const [startWith] = useState(() => { const st = useGrc.getState(); return st.policySuggestions.find(x => x.id === st.draftSuggestionId) || null; });
  useEffect(() => { useGrc.getState().setDraftSuggestion(null); }, []);
  const [form, setForm] = useState(() => (startWith ? fromSuggestion(startWith, emptyForm()) : emptyForm()));
  const [usedSuggestion, setUsedSuggestion] = useState(startWith);
  // The identify form stays closed until the user picks a suggestion or chooses to write the risk themselves.
  const [formOpen, setFormOpen] = useState(!!startWith);
  const [showSuggest, setShowSuggest] = useState(false);
  const formRef = useRef(null);
  const toForm = () => setTimeout(() => formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
  const [submitted, setSubmitted] = useState(null);
  const formGaps = identificationGaps({ title: form.title, statement: "", event: form.event, category: form.category, section: form.section, owner: form.owner });
  const lookalikes = form.title.trim().length >= 8 ? similarRisks(form.title, form.dept, risks) : [];
  const submit = (send) => {
    if (form.title.trim().length < 5) return;
    const st = useGrc.getState();
    const risk = st.raiseRisk({ title: form.title, cause: form.cause, event: form.event, impact: form.impact, dept: form.dept, section: form.section, process: form.process, category: form.category, owner: form.owner, tier: form.tier, source: usedSuggestion ? "Policy or procedure review" : "Department" });
    if (usedSuggestion) {
      st.setSuggestionStatus(usedSuggestion.id, "added", risk.id);
      st.log({ action: "accepted", object: risk.id, module: "Enterprise Risk", category: "Record created", dept: form.dept, detail: `Risk raised from a suggestion on "${st.policies.find(d => d.id === usedSuggestion.docId)?.title || "a policy document"}"` });
      setUsedSuggestion(null);
    }
    let sent = false;
    if (send) {
      const res = st.riskCommand(risk.id, { type: "submit" });
      sent = res.ok;
      if (!res.ok) toast(res.error, "error");
    }
    const now = useGrc.getState().risks.find(r => r.id === risk.id);
    setSubmitted({ id: risk.id, sent, stage: now ? wfOf(now).stage : "Draft" });
    setForm(emptyForm());
  };

  /* — assessment session state: one demo session in voting stage — */
  const SMES = ["Omar Velasquez", "Jin Park", "Khalid Rahman", "Sara Lin", "Lena Kovac", "Noor Aldin"];
  const ASSESSOR_DEPT = { "Omar Velasquez": "Information Technology", "Jin Park": "Information Technology", "Khalid Rahman": "Operations", "Sara Lin": "Finance", "Lena Kovac": "GRC", "Noor Aldin": "Finance" };
  const [session, setSession] = useState({ risk: "ERM-001", stage: "voting", assessors: VOTES.map(v => v.who).concat(["Lena Kovac"]) });
  const [pickAssessors, setPickAssessors] = useState([]);
  const [wsDept, setWsDept] = useState(deptScope || "All");
  const notAssessed = (r) => wfOf(r).assessment.versions.length === 0;
  const pendingAssessment = workRows.filter(notAssessed);
  const wsStatusOf = (r) => (r.id === session.risk && ["assign", "invited", "voting"].includes(session.stage)) ? "In progress"
    : notAssessed(r) ? "To be initiated" : "Assessed";
  const wsDeptList = deptScope ? [deptScope] : DEPTS.filter(d => workRows.some(r => r.dept === d));
  const wsScoped = workRows.filter(r => wsDept === "All" || r.dept === wsDept);
  const sessionRisk = workRows.find(r => r.id === session.risk);
  const avgL = (VOTES.reduce((s, v) => s + v.L, 0) / VOTES.length).toFixed(1);
  const avgI = (VOTES.reduce((s, v) => s + v.I, 0) / VOTES.length).toFixed(1);

  /* — overview metrics — */
  const byRating = ["Extreme", "Significant", "Moderate", "Low"].map(k => ({ k, n: enriched.filter(r => r.rating === k).length }));
  const byRes = Object.keys(RES_COLORS).map(k => ({ k, n: enriched.filter(r => r.res === k).length }));
  const lifeOrder = ["Submitted", "Under Review", "Approved", "Treatment In Progress", "Monitoring", "Escalated", "Accepted"];
  const byLife = lifeOrder.map(k => ({ k, n: enriched.filter(r => r.lifecycle === k).length })).filter(x => x.n > 0);
  const maxLife = Math.max(...byLife.map(x => x.n), 1);

  const am2 = enriched.filter(r => r.res === "Active Management");
  const noCtrl = enriched.filter(r => !r.hasControls);
  const rmPhases = [
    { phase: "Plan", label: "Identify", d: "Capture risks in plain cause → event → impact language, tag owner, category and process.", color: "#2e736c", tab: "Identify a Risk", badge: `${enriched.length} risks on the register`, badgeColor: "#419b90" },
    { phase: "Do", label: "Assess & Control", d: "SMEs vote likelihood × impact; capture controls; reassess to a residual class.", color: "#295f9e", tab: "Assessment Workshop", badge: noCtrl.length ? `${noCtrl.length} need controls` : "controls captured", badgeColor: noCtrl.length ? "#d67e4a" : "#44a480" },
    { phase: "Check", label: "Monitor", d: "Track KRIs and the live register; breaches and trend shifts trigger escalation.", color: "#885d29", tab: "KRI Monitoring", badge: `${scopedKris.filter(k => k.status === "Red").length} indicators in breach`, badgeColor: "#cb6765" },
    { phase: "Act", label: "Treat", d: "Mandatory treatment for Active Management & Continuous Review; plans become corrective actions.", color: "#a3532b", tab: "Treatment", badge: `${am2.length} risks must be treated`, badgeColor: am2.length ? "#cb6765" : "#44a480" },
  ];

  if (tab === "Journey") {
    return <OrangeLanding icon={Shield} title={deptScope ? `Enterprise Risk — ${deptScope}` : "Enterprise Risk Management"}
      system="erm" standard="ISO 31000 · Risk management"
      sub="Risk management as a continual cycle. Follow the numbered steps, or jump straight to the one you need."
      wedges={RM_WEDGES()} onPick={setTab} navigate={navigate}
      stats={[
        { label: "Risks on register", value: enriched.length, sub: `${enriched.filter(r => r.tier === 1).length} are Tier 1 (organizational)`, tone: "#2e736c", onClick: () => goRegister({}), hint: "Open the risk register" },
        { label: "Risks in Active Management", value: am2.length, sub: `of ${enriched.length} risks on the register`, pct: enriched.length ? (am2.length / enriched.length) * 100 : 0, tone: am2.length ? "#a2433e" : "#8a94ab", onClick: () => goRegister({ level: "Extreme" }), hint: "Open the register showing only these risks" },
        { label: "Risks with no controls", value: noCtrl.length, sub: `of ${enriched.length} risks on the register`, pct: enriched.length ? (noCtrl.length / enriched.length) * 100 : 0, tone: noCtrl.length ? "#a3532b" : "#8a94ab", onClick: () => goRegister({ noControls: true }), hint: "Open the register showing only these risks" },
        { label: "Risk indicators in breach", value: scopedKris.filter(k => k.status === "Red").length, sub: `of ${scopedKris.length} indicators watched`, pct: scopedKris.length ? (scopedKris.filter(k => k.status === "Red").length / scopedKris.length) * 100 : 0, tone: "#a2433e", onClick: () => setTab("KRI Monitoring"), hint: "Open risk indicator monitoring" },
      ]} />;
  }

  return (
    <div>
      <Stepper steps={ERM_STEPS} activeTab={tab} onGo={setTab} back={{ label: "Risk management journey", onClick: () => setTab("Journey") }} />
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
              <Card key={b.k} className="p-4" onClick={() => goRegister({ inherent: b.k })}>
                <div className="text-xs font-medium uppercase tracking-wide" style={{ color: RATE_COLORS[b.k].text }}>{b.k}</div>
                <div className="mt-1 text-3xl font-semibold" style={{ color: RATE_COLORS[b.k].text }}>{b.n}</div>
                <div className="h-1 rounded-full mt-2" style={{ background: RATE_COLORS[b.k].bg }}><div className="h-full rounded-full" style={{ width: `${enriched.length ? (b.n / enriched.length) * 100 : 0}%`, background: gradCss(LEVEL_FILL[b.k]) }} /></div>
              </Card>
            ))}
          </div>
          <div className="grid lg:grid-cols-3 gap-4">
            <Card className="p-5">
              <CardBand title={<>Residual classes <span className="text-slate-400 font-normal">— click to filter</span></>} />
              {byRes.map(b => (
                <button key={b.k} onClick={() => goRegister({ level: { "Active Management": "Extreme", "Continuous Review": "Significant", "Periodic Monitoring": "Moderate", "No Major Concern": "Low" }[b.k] })} className="w-full flex items-center gap-3 mb-2.5 group">
                  <Dot color={RES_COLORS[b.k].dot} />
                  <span className="text-sm text-slate-300 flex-1 text-left group-hover:text-teal-300">{b.k}</span>
                  <div className="w-28 h-2 bg-inset-2 rounded-full overflow-hidden"><div className="h-full rounded-full" style={{ width: `${enriched.length ? (b.n / enriched.length) * 100 : 0}%`, background: gradCss(RES_COLORS[b.k].dot) }} /></div>
                  <span className="text-sm font-semibold text-slate-100 w-5 text-right">{b.n}</span>
                </button>
              ))}
              <button data-appetite-summary onClick={() => setTab("Approvals & Reviews")} className="w-full text-left text-xs text-slate-400 mt-2 border-t border-slate-700 pt-2 hover:text-teal-300">
                <b className={appetite.above ? "text-rose-300" : "text-emerald-300"}>{appetite.above} of {appetite.assessed} risks are above appetite</b> (limit: {settings.appetiteLimit}). {appetite.noPlan} with no approved plan, {appetite.treating} being treated, {appetite.overdue} overdue, {appetite.accepted} accepted.
              </button>
            </Card>
            <Card className="p-5">
              <CardBand title="Where risks sit in the lifecycle" />
              {byLife.map(b => (
                <div key={b.k} className="flex items-center gap-3 mb-2.5">
                  <span className="text-xs text-slate-500 w-36 truncate flex items-center"><Dot color={LIFE_COLORS[b.k] || "#56607a"} />{b.k}</span>
                  <div className="flex-1 h-2 bg-inset-2 rounded-full overflow-hidden"><div className="h-full rounded-full" style={{ width: `${(b.n / maxLife) * 100}%`, background: gradCss(LIFE_COLORS[b.k] || "#8a94ab") }} /></div>
                  <span className="text-sm font-semibold text-slate-100 w-5 text-right">{b.n}</span>
                </div>
              ))}
            </Card>
            <Card className="p-5">
              <CardBand title="Your next moves" tone="attention" />
              <div className="space-y-2">
                {myTasks.length === 0 && <div className="text-sm text-slate-400 rounded-xl bg-inset px-3 py-2.5">No risk step is waiting for you as {user.title}.</div>}
                {myTasks.slice(0, 4).map((t, k) => (
                  <button key={k} data-task={t.riskId} onClick={() => goStep(t.tab, t.riskId)} className={`w-full text-left rounded-xl border px-3 py-2.5 transition-colors ${t.overdue ? "border-rose-700 bg-rose-900 hover:border-rose-400" : "border-amber-700 bg-amber-900 hover:border-amber-400"}`}>
                    <div className={`text-sm font-medium ${t.overdue ? "text-rose-100" : "text-amber-100"}`}>{t.what}</div>
                    <div className={`text-xs mt-0.5 ${t.overdue ? "text-rose-300" : "text-amber-300"}`}><span className="font-mono">{t.riskId}</span> · {t.title}{t.due ? ` · due ${t.due}` : ""}{t.overdue ? " · overdue" : ""}</div>
                  </button>
                ))}
                {myTasks.length > 4 && <button onClick={() => setTab("Approvals & Reviews")} className="w-full text-left text-xs text-teal-300 font-medium px-1 hover:underline">{myTasks.length - 4} more risk steps are waiting for you → open the queues</button>}
                {scopedKris.filter(k => k.status === "Red").length > 0 && (
                  <button onClick={() => setTab("KRI Monitoring")} className="w-full text-left rounded-xl border border-rose-700 bg-rose-900 px-3 py-2.5 hover:border-rose-400 transition-colors">
                    <div className="text-sm font-medium text-rose-100">{scopedKris.filter(k => k.status === "Red").length} key risk {scopedKris.filter(k => k.status === "Red").length === 1 ? "indicator" : "indicators"} in breach</div>
                    <div className="text-xs text-rose-300 mt-0.5">Check whether the risk needs a review → step 5</div>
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
          <StepHeader n={1} title="Identify the risk — what could go wrong, and where" captured="Identify a Risk">
            Describe the risk as cause → event → impact, then say where it belongs. The assistant can draft the wording. The Risk ID and the department reference are given automatically. The Department Head confirms it and the Risk Specialist approves it into the register; scoring comes after that.
          </StepHeader>
          <Card className="p-5">
            <StartHere>Start here: how do you want to add the risk?</StartHere>
            <div className="grid sm:grid-cols-2 gap-3 max-w-3xl">
              <button type="button" data-start="suggest" aria-pressed={showSuggest} onClick={() => setShowSuggest(v => !v)} className={`text-left rounded-xl border px-4 py-3 transition-colors ${showSuggest ? "border-teal-400/70 bg-teal-500/10" : "border-slate-700 bg-slate-800 hover:border-slate-500"}`}>
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-100"><Sparkles size={15} className="text-teal-300" /> Use a suggested risk</div>
                <p className="text-xs text-slate-400 mt-1">Risks the assistant found by reading your policies and procedures. Pick one and check it.</p>
              </button>
              <button type="button" data-start="write" aria-pressed={formOpen && !usedSuggestion} onClick={() => { setFormOpen(true); toForm(); }} className={`text-left rounded-xl border px-4 py-3 transition-colors ${formOpen && !usedSuggestion ? "border-teal-400/70 bg-teal-500/10" : "border-slate-700 bg-slate-800 hover:border-slate-500"}`}>
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-100"><PencilLine size={15} className="text-teal-300" /> Write the risk myself</div>
                <p className="text-xs text-slate-400 mt-1">A short form in three parts: what could go wrong, where it belongs, and how wide it reaches.</p>
              </button>
            </div>
          </Card>
          {showSuggest && <Reveal><PolicyRiskSuggestions dept={form.dept} lockedDept={!!deptScope} activeId={usedSuggestion?.id} navigate={navigate}
            onUse={(s) => { setForm(f => fromSuggestion(s, f)); setUsedSuggestion(s); setSubmitted(false); setFormOpen(true); toForm(); }} /></Reveal>}
          {!formOpen && !showSuggest && <NextHint label="The risk form" when="It opens once you choose one of the two options above." />}
          <div ref={formRef} className="scroll-mt-4" />
          {formOpen && <Reveal><Card className="p-6">
            <div className="space-y-4">
              {usedSuggestion && (
                <div className="rounded-xl border border-violet-400/30 bg-violet-500/[0.07] px-3 py-2.5 text-sm text-violet-100 flex flex-wrap items-center gap-2">
                  <Sparkles size={14} /> Filled in from a suggestion on your policies and procedures. Check the wording, complete the rest, then submit.
                  <button onClick={() => { setUsedSuggestion(null); setForm(emptyForm()); }} className="ml-auto text-xs text-violet-200 underline underline-offset-2 hover:text-slate-50">Clear and start blank</button>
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
              {form.title.trim().length < 3 && <NextHint label="Where it belongs and how wide it reaches" when="These open once you give the risk a title." />}
              {form.title.trim().length >= 3 && <Reveal className="space-y-4">
              <div className="rounded-2xl border border-line bg-inset p-4">
                <div className="text-xs font-semibold uppercase tracking-wide text-slate-400 mb-3">Where it belongs</div>
                <div className="grid md:grid-cols-3 gap-3 items-end">
                  <div><label className="text-xs font-medium text-slate-500">Department</label>
                    <select value={form.dept} disabled={!!deptScope} onChange={e => setForm(f => ({ ...f, ...deptAndSection(e.target.value, f) }))} className="mt-1 w-full rounded-xl border border-slate-700 px-2.5 py-2 text-sm bg-slate-800 disabled:bg-inset-2 disabled:text-slate-500">{(deptScope ? [deptScope] : DEPTS).map(d => <option key={d}>{d}</option>)}</select></div>
                  <div><label className="text-xs font-medium text-slate-500 flex items-center gap-1">Section <InfoTip term="Section" text="The team inside the department that owns the process. It also sets the short code used in the department risk reference." /></label>
                    <select value={form.section} onChange={e => setForm(f => ({ ...f, section: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-2.5 py-2 text-sm bg-slate-800">{(SECTIONS[form.dept] || ["General"]).map(d => <option key={d}>{d}</option>)}</select></div>
                  <div><label className="text-xs font-medium text-slate-500">Process</label>
                    <input value={form.process} onChange={e => setForm(f => ({ ...f, process: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-3 py-2 text-sm" placeholder="e.g. Supplier payments" /></div>
                  <div><label className="text-xs font-medium text-slate-500 flex items-center gap-1">Risk category <InfoTip term="Risk category" text="Where the risk comes from. Categories are grouped as Strategic, Operational, Financial, Compliance, Reputational and Artificial Intelligence. The full guide is under Methodology." /></label>
                    <select value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-2.5 py-2 text-sm bg-slate-800">
                      {CATEGORY_GROUPS.map(g => { const subs = RISK_CATEGORIES.filter(c => c !== g && categoryGroup(c) === g); return subs.length ? <optgroup key={g} label={g}>{subs.map(c => <option key={c} value={c}>{c}</option>)}</optgroup> : <option key={g} value={g}>{g}</option>; })}
                    </select></div>
                  <div><label className="text-xs font-medium text-slate-500">Risk owner</label>
                    <input value={form.owner} onChange={e => setForm(f => ({ ...f, owner: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-3 py-2 text-sm" placeholder="Who is accountable" /></div>
                  <div><label className="text-xs font-medium text-slate-500 flex items-center gap-1">References <InfoTip term="References" text="Given automatically when you submit: a register-wide Risk ID and a department risk reference built from the section code." /></label>
                    <div className="mt-1 rounded-xl border border-dashed border-slate-600 px-3 py-2 text-sm text-slate-300 font-mono">{nextRiskId(risks)} · {nextRiskRef(risks, form.section)}</div></div>
                </div>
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
                {form.tier === 2 && form.category === "Operational - Information Technology" && <div className="text-xs text-violet-300 mt-1.5">Tip: detailed asset-level security risks are recorded in Information Security → Risk Assessment and roll up to a risk like this one.</div>}
              </div>
              {lookalikes.length > 0 && (
                <div data-duplicate-warning className="text-sm text-amber-300 bg-amber-900 rounded-xl px-3 py-2.5">
                  <div className="font-medium flex items-center gap-1.5"><AlertTriangle size={14} /> This looks like a risk {form.dept} already has. Check before you raise it again.</div>
                  {lookalikes.slice(0, 3).map(r => <button key={r.id} type="button" onClick={() => openRisk(r)} className="block text-left text-xs mt-1 underline underline-offset-2 hover:text-slate-50"><span className="font-mono">{r.id}</span> · {r.title} ({wfOf(r).stage === "Registered" ? "in the register" : wfOf(r).stage.toLowerCase()})</button>)}
                </div>
              )}
              {formGaps.length > 0 && <div className="text-xs text-slate-400">To send it for confirmation, add {formGaps.join(", ")}. You can save it as a draft meanwhile.</div>}
              <div className="flex flex-wrap gap-2">
                <button data-raise="send" onClick={() => submit(true)} disabled={formGaps.length > 0} className="btn-primary text-white rounded-xl px-5 py-2.5 text-sm font-semibold transition-colors flex items-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed"><Send size={14} /> Send for confirmation</button>
                <button data-raise="draft" onClick={() => submit(false)} disabled={form.title.trim().length < 5} className="rounded-xl border border-slate-600 px-4 py-2.5 text-sm text-slate-200 hover:border-teal-400 transition-colors disabled:opacity-40">Save as a draft</button>
              </div>
              </Reveal>}
              {submitted && <div data-raised={submitted.id} className="text-sm text-emerald-300 bg-emerald-900 rounded-xl px-3 py-2 flex items-center gap-2"><CheckCircle2 size={15} /> <span><b className="font-mono">{submitted.id}</b> {submitted.sent ? (submitted.stage === "With Risk Specialist" ? "is with the Risk Specialist for approval into the register." : `is with the Head of ${risks.find(r => r.id === submitted.id)?.dept || "the department"} for confirmation.`) : "is saved as your draft."} It is not in the register yet. <button onClick={() => goStep("Approvals & Reviews", submitted.id)} className="underline underline-offset-2 hover:text-slate-50">Follow its progress</button>.</span></div>}
            </div>
          </Card></Reveal>}
          <Disclosure title="After you send it" sub="Who confirms and approves a new risk, and the risks that are on that path now." badge={<span className="text-[11px] rounded-full px-2 py-0.5 bg-inset-2 text-slate-400">{incoming.length} {incoming.length === 1 ? "risk" : "risks"} not yet in the register</span>}>
          <div className="grid lg:grid-cols-3 gap-4">
            <Card className="p-5 lg:col-span-2">
              <CardBand title="Raised, not yet in the register" tone="attention" hint="Open one to see where it stands and take your step." />
              {incoming.length === 0 && <div className="text-sm text-slate-400">No new risk is waiting for confirmation or approval.</div>}
              {incoming.map(r => { const wait = waitingOn(r, settings, today); return (
                <button key={r.id} data-incoming={r.id} onClick={() => goStep("Approvals & Reviews", r.id)} className="w-full flex items-center gap-3 rounded-xl border border-slate-700 px-3 py-2.5 mb-2 hover:border-teal-400 transition-colors text-left">
                  <span className="text-xs font-mono text-slate-400">{r.id}</span>
                  <span className="flex-1 min-w-0"><span className="block text-sm text-slate-100 truncate">{r.title}</span><span className="block text-xs text-slate-400">{wait ? `With ${wait.who}: ${wait.what}` : wfOf(r).stage}</span></span>
                  <span className="text-xs text-slate-300 flex items-center whitespace-nowrap"><Dot color={LIFE_COLORS[r.lifecycle] || "#7c869c"} />{wfOf(r).stage}</span>
                </button>
              ); })}
            </Card>
            <Card className="p-5">
              <CardBand title="The approval path" />
              {[["You or the Champion", "Raise the risk and send it"], ["Department Head", "Confirms it, or sends it back with a reason"], ["Risk Specialist", "Approves it into the register"], ["Risk Committee", "Endorses it, for Tier 1 risks only"], ["Champion", "Assessment falls due → step 2"]].map(([who, what], i) => (
                <div key={who + i} className="flex gap-3 pb-3 relative">
                  <div className="flex flex-col items-center"><div className={`w-5 h-5 rounded-full flex items-center justify-center text-xs font-semibold ${i === 0 ? "bg-teal-700 text-white" : "bg-inset-2 text-slate-500"}`}>{i + 1}</div>{i < 4 && <div className="w-px flex-1 bg-slate-600 mt-1" />}</div>
                  <div className="text-xs pt-0.5"><div className="text-slate-100 font-medium">{who}</div><div className="text-slate-400">{what}</div></div>
                </div>
              ))}
              <p className="text-xs text-slate-500">The person who sends a risk cannot be the one who confirms it.</p>
            </Card>
          </div>
          </Disclosure>
        </div>
      )}

      {/* ═══ APPROVALS & REVIEWS ═══ */}
      {tab === "Approvals & Reviews" && <ApprovalsPanel key={focus || "queues"} risks={risks} deptScope={deptScope} preferred={focus} goStep={goStep} />}

      {/* ═══ STEP 2 — ASSESS: pending queue → assign assessors → votes (horizontal) → consolidation ═══ */}
      {tab === "Assessment Workshop" && (
        <div className="space-y-4">
          <AssessRisk rows={workRows} deptScope={deptScope} preferred={focus} onNext={(id) => goStep("Controls & Reassessment", id)} />
          <Disclosure title="Or agree the scores together in a workshop" sub="Invite several assessors to score a risk, then agree one final rating. Choose a department to see its queue." icon={<Users size={15} />}>
          <div className="space-y-4">
          <Card className="p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 mb-1"><span className="font-semibold text-slate-100">Assessment workshops — by department</span></div>
                <p className="text-sm text-slate-500 max-w-2xl">Risks are assessed department by department. {deptScope ? "Your department's queue is shown below." : "Select a department to see what's to be initiated, in progress or already assessed, then run its workshop."}</p>
              </div>
              <div>
                <label className="text-xs font-medium text-slate-500">Department</label>
                <select value={wsDept} onChange={e => setWsDept(e.target.value)} disabled={!!deptScope}
                  className="mt-1 block w-56 rounded-xl border border-slate-700 px-3 py-2 text-sm bg-slate-800 disabled:bg-inset-2 focus:outline-none focus:border-teal-400">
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
                <thead><tr className="text-left text-xs text-slate-400 uppercase tracking-wide">{["Department", "Risks to be initiated", "Risks in progress", "Risks assessed", "Total risks", ""].map(h => <th key={h} className="px-4 py-3 font-medium">{h}</th>)}</tr></thead>
                <tbody>
                  {wsDeptList.map(d => {
                    const rs = workRows.filter(r => r.dept === d);
                    const ti = rs.filter(r => wsStatusOf(r) === "To be initiated").length;
                    const ip = rs.filter(r => wsStatusOf(r) === "In progress").length;
                    const as = rs.filter(r => wsStatusOf(r) === "Assessed").length;
                    return (
                      <tr key={d} className="border-t border-slate-700 hover:bg-inset-2 cursor-pointer" onClick={() => setWsDept(d)}>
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
              {[["Risks to be initiated", "#d67e4a", "bg-amber-900"], ["In progress", "#2f7289", "bg-cyan-900"], ["Assessed", "#44a480", "bg-emerald-900"]].map(([label, color, bg]) => (
                <Card key={label} className="p-4">
                  <div className="text-xs text-slate-500">{label}</div>
                  <div className="text-2xl font-semibold mt-0.5" style={{ color }}>{wsScoped.filter(r => wsStatusOf(r) === label).length}</div>
                </Card>
              ))}
            </div>
          )}

          {/* pending queue for the selected department */}
          {wsDept === "All" && <NextHint label="Risks waiting for a workshop" when="They open once you choose a department above." />}
          {wsDept !== "All" && <Card className="p-5 reveal">
            <CardBand title={<>Risks to be initiated <span className="font-normal text-slate-400">· {wsDept}</span></>} hint="Identified risks awaiting a workshop. Initiate an assessment to assign SMEs and collect votes." tone="attention" />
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
                        <button onClick={() => { setSession({ risk: r.id, stage: "assign", assessors: [] }); setPickAssessors([]); toast(`Workshop opened for ${r.id}`, "info"); }}
                          className="text-xs font-semibold text-white btn-primary rounded-lg px-3 py-1.5 transition-colors whitespace-nowrap">Initiate assessment</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>}

          {session.stage === "assign" && sessionRisk && sessionRisk.dept === wsDept && (
            <Card className="p-5 border-teal-600 ring-1 ring-teal-600">
              <CardBand title={<>Assign assessors · {session.risk} — {sessionRisk.title}</>} hint="Pick the subject experts and stakeholders who should vote. Sample session: sending tasks to assessors is not built yet." />
              <div className="flex flex-wrap gap-2 mb-4">
                {SMES.map(p => (
                  <button key={p} onClick={() => setPickAssessors(a => a.includes(p) ? a.filter(x => x !== p) : [...a, p])}
                    className={`text-sm rounded-full px-3 py-1.5 border transition-colors ${pickAssessors.includes(p) ? "border-teal-600 bg-teal-900 text-teal-300 font-medium" : "border-slate-700 text-slate-300 hover:border-teal-400"}`}>
                    {pickAssessors.includes(p) && <CheckCircle2 size={13} className="inline mr-1 -mt-0.5" />}{p}
                  </button>
                ))}
              </div>
              <button disabled={pickAssessors.length < 2} onClick={() => setSession(s => ({ ...s, stage: "invited", assessors: pickAssessors }))}
                className="btn-primary disabled:opacity-40 text-white rounded-xl px-4 py-2 text-sm font-semibold transition-colors">Start voting session ({pickAssessors.length} assessors)</button>
              {pickAssessors.length < 2 && <span className="text-xs text-slate-400 ml-3">Select at least two assessors.</span>}
            </Card>
          )}

          {session.stage === "invited" && sessionRisk && sessionRisk.dept === wsDept && (
            <Card className="p-5">
              <CardBand icon={Clock} tone="attention" title={<>Voting open · {session.risk} — {sessionRisk.title}</>} hint={<>Sample session: invitations and vote collection are not built yet. In a live session votes would appear below as each assessor submits. 0 of {session.assessors.length} received.</>} />
              <div className="flex flex-wrap gap-2">{session.assessors.map(a => <span key={a} className="text-xs bg-inset-2 text-slate-300 rounded-full px-2.5 py-1 flex items-center gap-1"><Clock size={11} /> {a} — pending</span>)}</div>
            </Card>
          )}

          {session.stage === "voting" && sessionRisk && sessionRisk.dept === wsDept && (
            <>
              <div>
                <div className="flex items-center justify-between mb-2">
                  <div className="font-semibold text-slate-100 text-sm">Votes received (sample session) · ERM-001 — Critical digital services disruption <span className="text-xs font-normal text-teal-300 bg-teal-900 rounded-full px-2 py-0.5 ml-1">4 of 5 in</span></div>
                </div>
                <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-3">
                  {VOTES.map(v => (
                    <Card key={v.who} className="p-4">
                      <div className="text-sm font-semibold text-slate-100">{v.who}</div>
                      <div className="text-xs text-slate-400">SME · {ASSESSOR_DEPT[v.who] || "—"}</div>
                      <div className="flex gap-2 mt-2">
                        <span className="text-xs bg-inset-2 rounded-full px-2 py-0.5 font-medium">L {v.L}</span>
                        <span className="text-xs bg-inset-2 rounded-full px-2 py-0.5 font-medium">I {v.I}</span>
                        <span className={`text-xs rounded-full px-2 py-0.5 ${v.conf === "High" ? "bg-emerald-900 text-emerald-300" : "bg-amber-900 text-amber-300"}`}>{v.conf}</span>
                      </div>
                      <p className="text-xs text-slate-500 mt-2 leading-snug">{v.note}</p>
                    </Card>
                  ))}
                </div>
              </div>

              {/* categorized votes breakdown — shown separately underneath */}
              <Card className="p-5">
                <CardBand title="Votes, categorized" />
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
                              <div className="flex-1 h-4 bg-inset-2 rounded-md overflow-hidden"><div className="h-full rounded-md" style={{ width: `${(d.n / VOTES.length) * 100}%`, background: gradCss(d.v === mode.v && d.n ? "#419b90" : "#8a94ab") }} /></div>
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
                <CardBand title="Consolidation & final rating" />
                <div className="grid md:grid-cols-4 gap-4 items-center">
                  <div className="grid grid-cols-2 gap-2 text-center">
                    <div className="bg-inset-2 rounded-xl py-3"><div className="text-2xl font-semibold text-slate-100">{avgL}</div><div className="text-xs text-slate-400">Avg L</div></div>
                    <div className="bg-inset-2 rounded-xl py-3"><div className="text-2xl font-semibold text-slate-100">{avgI}</div><div className="text-xs text-slate-400">Avg I</div></div>
                  </div>
                  <div className="md:col-span-2">
                    <ResponsiveContainer width="100%" height={130}>
                      <BarChart data={VOTES.map(v => ({ name: v.who.split(" ")[0], L: v.L, I: v.I }))}>
                        <XAxis dataKey="name" tick={{ fontSize: 10, fill: "#8a94ab" }} axisLine={false} tickLine={false} /><YAxis hide domain={[0, 5]} />
                        <Tooltip /><Bar dataKey="L" name="Likelihood" fill={grad("#3073b4")} radius={[4, 4, 0, 0]} /><Bar dataKey="I" name="Impact" fill={grad("#419b90")} radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                    <div className="text-xs text-slate-500 flex gap-4"><span>Range L 3–4 · I 4–5</span><span className="text-amber-300">Outlier: Sara Lin (I=4)</span></div>
                  </div>
                  <div className="rounded-xl bg-inset-2 p-3 text-center">
                    <div className="text-xs text-slate-400">Proposed final</div>
                    <div className="text-lg font-semibold text-slate-100 mt-0.5">Impact {Math.round(avgI)} · Likelihood {Math.round(avgL)}</div>
                    <Pill map={RATE_COLORS} label={matrixRating(Math.round(avgL), Math.round(avgI))} />
                    <button onClick={() => { if (!sessionRisk) return; const res = useGrc.getState().riskCommand(sessionRisk.id, { type: "score", L: Math.round(avgL), I: Math.round(avgI), rationale: `Workshop consensus of ${VOTES.length} assessors: average impact ${avgI}, average likelihood ${avgL}.` }); if (res.ok) toast(`${sessionRisk.id}: workshop scores saved in the assessment draft`, "success"); else toast(res.error, "error"); }} className="mt-3 w-full btn-primary text-white rounded-xl py-2 text-xs font-semibold transition-colors">Save in the assessment draft</button>
                  </div>
                </div>
                <div className="text-xs text-slate-400 mt-3 border-t border-slate-700 pt-2.5">The agreed scores are read off the matrix and saved in the risk's assessment draft. Next is step 3: capture and rate its controls, then send the assessment for approval.</div>
              </Card>
            </>
          )}
          </div>
          </Disclosure>
        </div>
      )}

      {/* ═══ STEP 3 — CONTROLS & REASSESSMENT ═══ */}
      {tab === "Controls & Reassessment" && <ControlsPanel rows={workRows} deptScope={deptScope} preferred={focus} onNext={(id) => goStep("Treatment", id)} />}

      {/* ═══ STEP 4 — TREAT ═══ */}
      {tab === "Treatment" && <TreatmentPanel rows={enriched} deptScope={deptScope} preferred={focus} />}

      {/* ═══ STEP 5 — MONITOR ═══ */}
      {tab === "KRI Monitoring" && (
        <div className="space-y-3">
          <Card className="p-5">
            <div className="flex items-center gap-2 mb-1"><span className="w-6 h-6 rounded-full bg-teal-700 text-white text-xs font-semibold flex items-center justify-center">5</span><span className="font-semibold text-slate-100">Monitor & review</span></div>
            <p className="text-sm text-slate-500">Key risk indicators watch each risk between reviews. The readings below are sample data, except those marked as coming from service monitoring, which the service health connector keeps. Entering a reading by hand is not built yet. When an indicator is red, the Risk Specialist can make the risk's review due now, which puts it in the Champion's queue and back to step 2 if something has changed.</p>
          </Card>
          {scopedKris.length === 0 && <Card className="p-5 text-sm text-slate-400">No KRIs configured for risks visible to your department.</Card>}
          {scopedKris.map(k => (
            <Card key={k.name} className="p-4 flex flex-wrap items-center gap-4">
              <div className="flex-1 min-w-48">
                <div className="font-medium text-slate-100 text-sm flex flex-wrap items-center gap-2">{k.name}{k.source && <span data-kri-source title="Kept by the service health connector, under Administration, Connectors" className="text-[11px] font-medium rounded-full px-2 py-0.5 bg-teal-900 text-teal-200">From {k.source.toLowerCase()}</span>}</div>
                <div className="text-xs text-slate-400 mt-0.5">{k.risk} · owner {k.owner} · thresholds G {k.green} / A {k.amber} / R {k.red}</div>
              </div>
              <div className="w-32 h-10">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={k.trend.map((v, i) => ({ i, v }))}><Line dataKey="v" stroke={k.status === "Red" ? "#cb6765" : k.status === "Amber" ? "#d5a34a" : "#44a480"} strokeWidth={2} dot={false} /></LineChart>
                </ResponsiveContainer>
              </div>
              <div className="text-right">
                <div className="text-lg font-semibold text-slate-100">{k.value}{k.unit === "%" || (typeof k.value === "number" && k.value < 100 && String(k.value).includes(".")) ? "%" : ""}</div>
                <span className={`text-xs rounded-full px-2 py-0.5 font-semibold ${k.status === "Red" ? "bg-rose-900 text-rose-300" : k.status === "Amber" ? "bg-amber-900 text-amber-300" : "bg-emerald-900 text-emerald-300"}`}>{k.status}</span>
              </div>
              {k.status === "Red" && (() => { const r = risks.find(x => x.id === k.risk); const due = r && wfOf(r).review.trigger === `Indicator in breach: ${k.name}`; return (
                <div className="w-full text-xs text-rose-300 bg-rose-900 rounded-lg px-2.5 py-1.5 flex flex-wrap items-center gap-1.5"><AlertTriangle size={12} /> In breach. A red indicator for more than two months in a row, or amber for more than four, calls for a mitigation plan.
                  {due ? <span className="ml-auto font-medium">Review of {k.risk} is due</span> : user.role === "GRC Administrator" ? <button data-kri-review={k.risk} onClick={() => { useGrc.getState().flagRiskReview(k.risk, `Indicator in breach: ${k.name}`); toast(`Review of ${k.risk} is now due`, "success"); }} className="ml-auto underline underline-offset-2 font-medium hover:text-slate-50">Make the review of {k.risk} due now</button> : <span className="ml-auto">The Risk Specialist can call for a review.</span>}
                </div>
              ); })()}
            </Card>
          ))}
        </div>
      )}

      {/* ═══ OUTCOME — CONSOLIDATED REGISTER ═══ */}
      {tab === "Risk Register" && <RiskRegister rows={enriched} deptScope={deptScope} filter={regFilter} setFilter={setRegFilter} linkCtx={linkCtx} ismsCount={ismsCount} openRisk={openRisk} goStep={goStep} />}

      {/* ═══ PORTFOLIO ═══ */}
      {tab === "Risk Portfolio" && <RiskPortfolio rows={enriched} allRows={allRows} deptScope={deptScope} goRegister={goRegister} goStep={goStep} />}

      {/* ═══ METHODOLOGY ═══ */}
      {tab === "Methodology" && <MethodologyPanel />}
    </div>
  );
};
