// @ts-nocheck
import { BackLink } from "@/components/ui/Stepper";
import { SCORE_CHIP, impactLevel } from "@/styles/theme";
import React, { useState } from "react";
import { Activity, CalendarPlus, CheckCircle2, ChevronDown, CircleDot, Users, Wrench } from "lucide-react";
import { NextHint, Reveal, StartHere } from "@/components/ui/Reveal";
import { toast } from "@/lib/toast";
import { OrangeLanding } from "@/components/pdca/OrangeLanding";
import { BCM_WEDGES } from "@/components/pdca/wedges";
import { Card } from "@/components/ui/Card";
import { TabBar } from "@/components/ui/TabBar";
import { BCPS, BIA_FULL, BIA_ROWS } from "@/data/bia";
import { floorViolations, parseHours, processAssets, processPlans, processRisks } from "@/lib/linkage";
import { riskResidual } from "@/lib/methodology";
import { useLinkageContext } from "@/store/useLinkage";
import { RES_COLORS } from "@/styles/theme";
import { tfLabel } from "@/lib/methodology";
import { BIAModule } from "@/modules/bcm/BIAModule";
import { CardBand } from "@/components/ui/CardBand";

export const BCM = ({ tab, setTab, navigate, deptScope, openRisk, openAsset, risks, addRisk }) => {
  const linkCtx = useLinkageContext(risks);
  const tabs = ["Journey", "Business Impact Analysis", "Critical Processes", "Business Continuity Plans", "Testing & Exercises"];
  const biaRows = BIA_ROWS.filter(b => !deptScope || b.dept === deptScope);
  const bcps = BCPS.filter(b => !deptScope || b.dept === deptScope);
  const TF = [2, 4, 8, 24, 48, 168];
  const impColor = (v) => SCORE_CHIP[impactLevel(v)].bg;
  const impText = (v) => SCORE_CHIP[impactLevel(v)].fg;
  const [openBia, setOpenBia] = useState(null);
  // Critical Processes and Continuity Plans open one record at a time.
  const [openProc, setOpenProc] = useState(null);
  const [openPlan, setOpenPlan] = useState(null);
  const [exType, setExType] = useState(null);
  const [exPlan, setExPlan] = useState("");
  const [exDate, setExDate] = useState("");

  const bcmPhases = [
    { phase: "Plan", label: "Business Impact Analysis", d: "Analyse each process: impact over time, MTPD, RTO, RPO, dependencies.", color: "#2e736c", tab: "Business Impact Analysis", badge: `${BIA_FULL.filter(b => b.status === "Approved").length} of ${BIA_FULL.length} analyses approved`, badgeColor: "#419b90" },
    { phase: "Plan", label: "Critical Processes", d: "Prioritise by RTO/MTPD into Platinum / Gold / Silver / Bronze tiers.", color: "#295f9e", tab: "Critical Processes", badge: `${biaRows.filter(b => b.critical).length} critical processes`, badgeColor: "#cb6765" },
    { phase: "Do", label: "Continuity Plans", d: "Recovery strategies & step-by-step BCPs for people, premise, tech, vendors.", color: "#885d29", tab: "Business Continuity Plans", badge: `${bcps.filter(b => b.status === "Approved").length} of ${bcps.length} plans approved`, badgeColor: "#d5a34a" },
    { phase: "Check / Act", label: "Testing & Exercises", d: "Exercise the plans; gaps become corrective actions and register risks.", color: "#a3532b", tab: "Testing & Exercises", badge: "1 exercise overdue", badgeColor: "#cb6765" },
  ];

  if (tab === "Journey") {
    return <OrangeLanding icon={Activity} title={deptScope ? `Business Continuity — ${deptScope}` : "Business Continuity Management"}
      system="bcms" standard="ISO 22301 · NCEMA 7000"
      sub="Business continuity as a continual cycle. Follow the numbered steps, or jump straight to the one you need."
      wedges={BCM_WEDGES()} onPick={setTab} navigate={navigate}
      stats={[
        { label: "BCM readiness", value: "71%", pct: 71, tone: "#2e736c", onClick: () => navigate({ module: "Dashboard", tab: "Business Continuity" }), hint: "Open the business continuity dashboard" },
        { label: "Impact analyses approved", value: BIA_FULL.filter(b => b.status === "Approved").length, sub: `of ${BIA_FULL.length} business impact analyses`, pct: (BIA_FULL.filter(b => b.status === "Approved").length / BIA_FULL.length) * 100, onClick: () => setTab("Business Impact Analysis"), hint: "Open the business impact analyses" },
        { label: "Critical processes", value: biaRows.filter(b => b.critical).length, sub: `of ${biaRows.length} processes analysed`, pct: biaRows.length ? (biaRows.filter(b => b.critical).length / biaRows.length) * 100 : 0, onClick: () => setTab("Critical Processes"), hint: "Open the critical processes" },
        { label: "Recovery time or data gaps", value: 2, sub: "linked to enterprise risks", tone: "#a3532b", onClick: () => setTab("Critical Processes"), hint: "Open the critical processes, where each gap is flagged" },
      ]} />;
  }

  return (
    <div>
      <div className="mb-4"><BackLink label="BCM journey" onClick={() => setTab("Journey")} /></div>
      <TabBar tabs={tabs.filter(t => t !== "Journey")} active={tab} onChange={setTab} />

      {tab === "Business Impact Analysis" && <BIAModule deptScope={deptScope} navigate={navigate} openRisk={openRisk} risks={risks} addRisk={addRisk} />}


      {tab === "Critical Processes" && (
        <div>
        <StartHere>Start here: choose a process to see what it depends on, what threatens it and which plan recovers it.</StartHere>
        <Card className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs text-slate-400 uppercase tracking-wide">{["Priority", "Process", "Department", "Must be back within (RTO)", "Longest tolerable outage (MTPD)", "Data loss limit (RPO)", "Recovery capability", ""].map(h => <th key={h} className="px-4 py-3 font-medium">{h}</th>)}</tr></thead>
            <tbody>
              {biaRows.filter(b => b.critical).sort((a, b) => a.rto - b.rto).map((b, i) => (
                <React.Fragment key={b.id}>
                <tr data-proc={b.id} onClick={() => setOpenProc(openProc === b.id ? null : b.id)} aria-expanded={openProc === b.id} className={`border-t border-slate-700 cursor-pointer hover:bg-inset ${openProc === b.id ? "bg-inset" : ""}`}>
                  <td className="px-4 py-3"><span className="w-6 h-6 rounded-full bg-teal-700 text-white text-xs font-semibold inline-flex items-center justify-center">{i + 1}</span></td>
                  <td className="px-4 py-3 font-medium text-slate-100">{b.process}</td>
                  <td className="px-4 py-3 text-slate-500">{b.dept}</td>
                  <td className="px-4 py-3 text-slate-200 font-semibold">{tfLabel(b.rto)}</td>
                  <td className="px-4 py-3 text-slate-500">{tfLabel(b.mtpd)}</td>
                  <td className="px-4 py-3 text-slate-500">{b.rpo}</td>
                  <td className="px-4 py-3">{(() => { const slow = processAssets(b.id, linkCtx).filter(a => (parseHours(a.rto) ?? 0) > b.rto); return b.gap || slow.length ? <span className="text-xs bg-orange-900 text-orange-300 rounded-full px-2 py-0.5" title={[b.gap, ...slow.map(a => `${a.name} recovers in ${a.rto}`)].filter(Boolean).join(" · ")}>Gap identified</span> : <span className="text-xs bg-emerald-900 text-emerald-300 rounded-full px-2 py-0.5">Meets requirement</span>; })()}</td>
                  <td className="px-4 py-3 text-right"><span className="text-xs text-teal-300 font-medium inline-flex items-center gap-1 whitespace-nowrap">{openProc === b.id ? "Hide links" : "Show links"} <ChevronDown size={13} className={`transition-transform ${openProc === b.id ? "rotate-180" : ""}`} /></span></td>
                </tr>
                {openProc === b.id && (
                  <tr>
                    <td colSpan={8} className="px-4 pb-4 bg-inset">
                      <div className="reveal grid md:grid-cols-3 gap-4 rounded-xl bg-white border border-line p-4">
                        <div>
                          <div className="text-xs font-semibold text-slate-300">Depends on these assets</div>
                          <div className="text-[11px] text-slate-500 mb-1.5">From Information Security. Red means the asset recovers too slowly or is rated too low for this process.</div>
                          <div className="text-xs font-medium"><div className="flex flex-wrap gap-1">{processAssets(b.id, linkCtx).map(a => { const slow = (parseHours(a.rto) ?? 0) > b.rto; const under = floorViolations(a, linkCtx).some(v => !v.override); return (
                    <button key={a.id} onClick={() => openAsset(a)} title={slow ? `Asset RTO ${a.rto} is slower than this process (${tfLabel(b.rto)})` : under ? "Asset rated below what this process requires" : `C${a.C}/I${a.I}/A${a.A} · RTO ${a.rto}`}
                      className={`text-[11px] rounded-full px-2 py-0.5 whitespace-nowrap ${slow || under ? "bg-rose-500/15 text-rose-300 ring-1 ring-rose-400/50" : "bg-violet-500/15 text-violet-200"}`}>{a.name}{slow ? ` · recovers in ${a.rto}` : ""}</button>); })}
                    {!processAssets(b.id, linkCtx).length && <span className="text-xs text-slate-500">—</span>}</div></div>
                        </div>
                        <div>
                          <div className="text-xs font-semibold text-slate-300">Threatened by these risks</div>
                          <div className="text-[11px] text-slate-500 mb-1.5">From the enterprise risk register.</div>
                          <div className="text-xs font-medium"><div className="flex flex-wrap gap-1">{processRisks(b.id, linkCtx).map(r => <button key={r.id} onClick={() => openRisk(r)} title={r.title} className="text-[11px] rounded-full px-2 py-0.5 whitespace-nowrap" style={{ background: RES_COLORS[riskResidual(r)].bg, color: RES_COLORS[riskResidual(r)].text }}>{r.id}</button>)}
                    {!processRisks(b.id, linkCtx).length && <span className="text-xs text-slate-500">—</span>}</div></div>
                        </div>
                        <div>
                          <div className="text-xs font-semibold text-slate-300">Continuity plan</div>
                          <div className="text-[11px] text-slate-500 mb-1.5">The plan that recovers this process.</div>
                          <div className="text-xs font-medium">{processPlans(b.id, linkCtx).map(p => p.id).join(", ") ? <span className="text-teal-300">{processPlans(b.id, linkCtx).map(p => p.id).join(", ")}</span> : <span className="text-rose-300">No plan</span>}</div>
                        </div>
                      </div>
                    </td>
                  </tr>
                )}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </Card>
        </div>
      )}

      {tab === "Business Continuity Plans" && (
        <div className="space-y-3">
          <StartHere>Start here: choose a plan to open its approval stage, recovery team and scenarios.</StartHere>
          {bcps.map(b => (
            <Card key={b.id} className="overflow-hidden">
              <button type="button" data-plan={b.id} onClick={() => setOpenPlan(openPlan === b.id ? null : b.id)} aria-expanded={openPlan === b.id} className="w-full text-left p-5 flex flex-wrap items-start justify-between gap-2 hover:bg-inset">
                <div>
                  <div className="text-xs font-mono text-slate-400">{b.id} · BIA ref {b.bia}</div>
                  <div className="font-semibold text-slate-100">{b.process}</div>
                  <div className="text-xs text-slate-500 mt-0.5">Authority to invoke: {b.invoker} · {b.lastTest ? `last tested ${b.lastTest}` : "never tested"}</div>
                </div>
                <span className="flex items-center gap-3">
                  <span className={`text-xs rounded-full px-2 py-0.5 font-medium ${b.status === "Approved" ? "bg-emerald-900 text-emerald-300" : "bg-inset-2 text-slate-500"}`}>Plan status: {b.status}</span>
                  <span className="text-xs text-teal-300 font-medium inline-flex items-center gap-1">{openPlan === b.id ? "Hide plan" : "Open plan"} <ChevronDown size={13} className={`transition-transform ${openPlan === b.id ? "rotate-180" : ""}`} /></span>
                </span>
              </button>
              {openPlan === b.id && <div className="reveal px-5 pb-5 border-t border-line">
              <div className="text-xs font-semibold text-slate-300 mt-4">Approval stage</div>
              {(() => {
                const stages = ["Drafted", "Reviewed", "Approved", "Maintained"];
                const done = b.status === "Approved" ? 3 : b.status === "Under Review" ? 2 : 1;
                return (
                  <div className="flex items-center gap-1 mt-2">
                    {stages.map((st, i) => (
                      <React.Fragment key={st}>
                        <div className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${i < done ? "bg-teal-900 text-teal-300" : i === done ? "bg-amber-900 text-amber-300" : "bg-inset-2 text-slate-400"}`}>
                          {i < done ? <CheckCircle2 size={12} /> : <CircleDot size={12} />} {st}
                        </div>
                        {i < stages.length - 1 && <div className={`h-px flex-1 ${i < done ? "bg-teal-200" : "bg-slate-600"}`} />}
                      </React.Fragment>
                    ))}
                  </div>
                );
              })()}
              <div className="text-xs font-semibold text-slate-300 mt-4">Recovery team</div>
              <div className="flex flex-wrap gap-1.5 mt-2">{b.team.map(t => <span key={t} className="text-xs bg-inset-2 text-slate-300 rounded-full px-2 py-0.5 flex items-center gap-1"><Users size={11} /> {t}</span>)}</div>
              <div className="text-xs font-semibold text-slate-300 mt-4">What the plan does in each scenario</div>
              <div className="grid md:grid-cols-3 gap-2 mt-2">
                {b.scenarios.map(s => {
                  const [head, ...rest] = s.split(" — ");
                  return (
                    <div key={s} className="rounded-xl bg-inset-2 p-3">
                      <div className="text-xs font-semibold text-slate-200">{head}</div>
                      <p className="text-xs text-slate-500 mt-1">{rest.join(" — ")}</p>
                    </div>
                  );
                })}
              </div>
              <div className="text-xs font-semibold text-slate-300 mt-4">Testing</div>
              <div className="mt-1 text-xs text-slate-400">{b.lastTest ? `Last tested ${b.lastTest}` : "Never tested"} · next test {b.nextTest} · last result: {b.testResult}. Each recovery action carries an owner, time required and cumulative recovery time validated against RTO.</div>
            </div>}
            </Card>
          ))}
        </div>
      )}

      {tab === "Testing & Exercises" && (
        <div className="grid lg:grid-cols-3 gap-4">
          <Card className="p-5 lg:col-span-2">
            <CardBand title="Exercise log" />
            {[
              { d: "2026-03-10", p: "BCP-IT-01", t: "Technical DR test", r: "Partial pass", g: "Identity Service failover exceeded RTO by 90 min; runbook step 7 unclear", ca: "CA-029" },
              { d: "2025-11-20", p: "BCP-OPS-01", t: "Tabletop", r: "Pass with findings", g: "No alternate workspace agreement; call-tree contact data 20% stale", ca: "CA-031" },
              { d: "2025-09-05", p: "Org-wide", t: "Call tree test", r: "Pass", g: "Average acknowledgement 22 min (target 30)", ca: null },
            ].map(e => (
              <div key={e.d + e.p} className="rounded-xl border border-slate-700 p-3.5 mb-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-sm font-medium text-slate-100">{e.t} · <span className="text-slate-500 font-normal">{e.p}</span></div>
                  <div className="flex items-center gap-2 text-xs"><span className="text-slate-400">{e.d}</span><span className={`rounded-full px-2 py-0.5 font-medium ${e.r === "Pass" ? "bg-emerald-900 text-emerald-300" : "bg-amber-900 text-amber-300"}`}>{e.r}</span></div>
                </div>
                <p className="text-xs text-slate-500 mt-1.5">{e.g}</p>
                {e.ca && <span className="inline-flex items-center gap-1 text-xs text-teal-300 font-medium mt-1.5"><Wrench size={11} /> Corrective action {e.ca} raised & tracked to closure</span>}
              </div>
            ))}
          </Card>
          <Card className="p-5 self-start">
            <CardBand title="Schedule a new exercise" />
            <StartHere>Start here: choose the kind of exercise.</StartHere>
            {["Tabletop", "Walkthrough", "Simulation", "Technical DR test", "Call tree test"].map(t => (
              <button key={t} onClick={() => setExType(t)} aria-pressed={exType === t} className={`w-full text-left text-sm rounded-xl border px-3 py-2.5 mb-2 transition-colors ${exType === t ? "border-teal-400/70 bg-teal-500/10 text-teal-100 font-medium" : "border-slate-700 text-slate-200"}`}>{t}</button>
            ))}
            {!exType && <NextHint label="Plan and date" when="They open once you choose the kind of exercise." />}
            {exType && (
              <Reveal className="space-y-3 mt-1">
                <div>
                  <label className="text-xs font-medium text-slate-500">Which plan will be exercised?</label>
                  <select value={exPlan} onChange={e => setExPlan(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-700 px-2.5 py-2 text-sm bg-slate-800">
                    <option value="">Choose a plan</option>
                    {bcps.map(b => <option key={b.id} value={b.id}>{b.id} · {b.process}</option>)}
                    <option value="Org-wide">Organization-wide</option>
                  </select>
                </div>
                {exPlan && (
                  <Reveal className="space-y-3">
                    <div>
                      <label className="text-xs font-medium text-slate-500">Exercise date</label>
                      <input type="date" value={exDate} onChange={e => setExDate(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-700 px-3 py-2 text-sm" />
                    </div>
                    <button disabled={!exDate} onClick={() => { toast(`${exType} scheduled for ${exPlan} on ${exDate}`, "success"); setExType(null); setExPlan(""); setExDate(""); }} className="btn-primary text-white rounded-xl px-4 py-2 text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-40"><CalendarPlus size={14} /> Schedule exercise</button>
                  </Reveal>
                )}
              </Reveal>
            )}
            <p className="text-xs text-slate-400 mt-3">Findings flow automatically into lessons learned, corrective actions, and — where they expose risk — the enterprise register.</p>
          </Card>
        </div>
      )}
    </div>
  );
};
