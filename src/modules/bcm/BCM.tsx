// @ts-nocheck
import { SCORE_CHIP, impactLevel } from "@/styles/theme";
import React, { useState } from "react";
import { Activity, CheckCircle2, ChevronRight, CircleDot, Users, Wrench } from "lucide-react";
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

export const BCM = ({ tab, setTab, navigate, deptScope, openRisk, openAsset, risks, addRisk }) => {
  const linkCtx = useLinkageContext(risks);
  const tabs = ["Journey", "Business Impact Analysis", "Critical Processes", "Business Continuity Plans", "Testing & Exercises"];
  const biaRows = BIA_ROWS.filter(b => !deptScope || b.dept === deptScope);
  const bcps = BCPS.filter(b => !deptScope || b.dept === deptScope);
  const TF = [2, 4, 8, 24, 48, 168];
  const impColor = (v) => SCORE_CHIP[impactLevel(v)].bg;
  const impText = (v) => SCORE_CHIP[impactLevel(v)].fg;
  const [openBia, setOpenBia] = useState(null);

  const bcmPhases = [
    { phase: "Plan", label: "Business Impact Analysis", d: "Analyse each process: impact over time, MTPD, RTO, RPO, dependencies.", color: "#2dd4bf", tab: "Business Impact Analysis", badge: `${BIA_FULL.filter(b => b.status === "Approved").length}/${BIA_FULL.length} approved`, badgeColor: "#2dd4bf" },
    { phase: "Plan", label: "Critical Processes", d: "Prioritise by RTO/MTPD into Platinum / Gold / Silver / Bronze tiers.", color: "#3b82c4", tab: "Critical Processes", badge: `${biaRows.filter(b => b.critical).length} critical`, badgeColor: "#f87171" },
    { phase: "Do", label: "Continuity Plans", d: "Recovery strategies & step-by-step BCPs for people, premise, tech, vendors.", color: "#fbbf24", tab: "Business Continuity Plans", badge: `${bcps.filter(b => b.status === "Approved").length}/${bcps.length} approved`, badgeColor: "#fbbf24" },
    { phase: "Check / Act", label: "Testing & Exercises", d: "Exercise the plans; gaps become corrective actions and register risks.", color: "#fb923c", tab: "Testing & Exercises", badge: "1 test overdue", badgeColor: "#f87171" },
  ];

  if (tab === "Journey") {
    return <OrangeLanding icon={Activity} title={deptScope ? `Business Continuity — ${deptScope}` : "Business Continuity Management"}
      sub="Business continuity as a continual cycle (ISO 22301 · NCEMA 7000). Follow the numbered steps, or jump straight to the one you need."
      wedges={BCM_WEDGES()} onPick={setTab} navigate={navigate}
      stats={[{ label: "BCM readiness", value: "71%", tone: "#2dd4bf" }, { label: "BIA approved", value: `${BIA_FULL.filter(b => b.status === "Approved").length}/${BIA_FULL.length}` }, { label: "Critical processes", value: biaRows.filter(b => b.critical).length }, { label: "RTO/RPO gaps", value: 2, sub: "linked to ERM", tone: "#fb923c" }]} />;
  }

  return (
    <div>
      <button onClick={() => setTab("Journey")} className="text-sm text-teal-300 font-medium flex items-center gap-1 mb-3 hover:underline"><ChevronRight size={14} className="rotate-180" /> BCM journey</button>
      <TabBar tabs={tabs.filter(t => t !== "Journey")} active={tab} onChange={setTab} />

      {tab === "Business Impact Analysis" && <BIAModule deptScope={deptScope} navigate={navigate} openRisk={openRisk} risks={risks} addRisk={addRisk} />}


      {tab === "Critical Processes" && (
        <Card className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs text-slate-400 uppercase tracking-wide">{["Priority", "Process", "Department", "RTO", "MTPD", "RPO", "Depends on assets (ISMS)", "Threatened by (ERM)", "Recovery capability", "Linked plan"].map(h => <th key={h} className="px-4 py-3 font-medium">{h}</th>)}</tr></thead>
            <tbody>
              {biaRows.filter(b => b.critical).sort((a, b) => a.rto - b.rto).map((b, i) => (
                <tr key={b.id} className="border-t border-slate-700">
                  <td className="px-4 py-3"><span className="w-6 h-6 rounded-full bg-teal-700 text-white text-xs font-semibold inline-flex items-center justify-center">{i + 1}</span></td>
                  <td className="px-4 py-3 font-medium text-slate-100">{b.process}</td>
                  <td className="px-4 py-3 text-slate-500">{b.dept}</td>
                  <td className="px-4 py-3 text-slate-200 font-semibold">{tfLabel(b.rto)}</td>
                  <td className="px-4 py-3 text-slate-500">{tfLabel(b.mtpd)}</td>
                  <td className="px-4 py-3 text-slate-500">{b.rpo}</td>
                  <td className="px-4 py-3"><div className="flex flex-wrap gap-1">{processAssets(b.id, linkCtx).map(a => { const slow = (parseHours(a.rto) ?? 0) > b.rto; const under = floorViolations(a, linkCtx).some(v => !v.override); return (
                    <button key={a.id} onClick={() => openAsset(a)} title={slow ? `Asset RTO ${a.rto} is slower than this process (${tfLabel(b.rto)})` : under ? "Asset rated below what this process requires" : `C${a.C}/I${a.I}/A${a.A} · RTO ${a.rto}`}
                      className={`text-[11px] rounded-full px-2 py-0.5 whitespace-nowrap ${slow || under ? "bg-rose-500/15 text-rose-300 ring-1 ring-rose-400/50" : "bg-violet-500/15 text-violet-200"}`}>{a.name}{slow ? ` · ${a.rto}` : ""}</button>); })}
                    {!processAssets(b.id, linkCtx).length && <span className="text-xs text-slate-500">—</span>}</div></td>
                  <td className="px-4 py-3"><div className="flex flex-wrap gap-1">{processRisks(b.id, linkCtx).map(r => <button key={r.id} onClick={() => openRisk(r)} title={r.title} className="text-[11px] rounded-full px-2 py-0.5 whitespace-nowrap" style={{ background: RES_COLORS[riskResidual(r)].bg, color: RES_COLORS[riskResidual(r)].text }}>{r.id}</button>)}
                    {!processRisks(b.id, linkCtx).length && <span className="text-xs text-slate-500">—</span>}</div></td>
                  <td className="px-4 py-3">{(() => { const slow = processAssets(b.id, linkCtx).filter(a => (parseHours(a.rto) ?? 0) > b.rto); return b.gap || slow.length ? <span className="text-xs bg-orange-900 text-orange-300 rounded-full px-2 py-0.5" title={[b.gap, ...slow.map(a => `${a.name} recovers in ${a.rto}`)].filter(Boolean).join(" · ")}>Gap identified</span> : <span className="text-xs bg-emerald-900 text-emerald-300 rounded-full px-2 py-0.5">Meets requirement</span>; })()}</td>
                  <td className="px-4 py-3 text-xs font-medium">{processPlans(b.id, linkCtx).map(p => p.id).join(", ") ? <span className="text-teal-300">{processPlans(b.id, linkCtx).map(p => p.id).join(", ")}</span> : <span className="text-rose-300">No plan</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {tab === "Business Continuity Plans" && (
        <div className="space-y-3">
          {bcps.map(b => (
            <Card key={b.id} className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="text-xs font-mono text-slate-400">{b.id} · BIA ref {b.bia}</div>
                  <div className="font-semibold text-slate-100">{b.process}</div>
                  <div className="text-xs text-slate-500 mt-0.5">Authority to invoke: {b.invoker}</div>
                </div>
                <span className={`text-xs rounded-full px-2 py-0.5 font-medium ${b.status === "Approved" ? "bg-emerald-900 text-emerald-300" : "bg-slate-700 text-slate-500"}`}>{b.status}</span>
              </div>
              {/* approval workflow ribbon — mirrors the BIA lifecycle */}
              {(() => {
                const stages = ["Drafted", "Reviewed", "Approved", "Maintained"];
                const done = b.status === "Approved" ? 3 : b.status === "Under Review" ? 2 : 1;
                return (
                  <div className="flex items-center gap-1 mt-3">
                    {stages.map((st, i) => (
                      <React.Fragment key={st}>
                        <div className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${i < done ? "bg-teal-900 text-teal-300" : i === done ? "bg-amber-900 text-amber-300" : "bg-slate-700 text-slate-400"}`}>
                          {i < done ? <CheckCircle2 size={12} /> : <CircleDot size={12} />} {st}
                        </div>
                        {i < stages.length - 1 && <div className={`h-px flex-1 ${i < done ? "bg-teal-200" : "bg-slate-600"}`} />}
                      </React.Fragment>
                    ))}
                  </div>
                );
              })()}
              <div className="flex flex-wrap gap-1.5 mt-3">{b.team.map(t => <span key={t} className="text-xs bg-slate-700 text-slate-300 rounded-full px-2 py-0.5 flex items-center gap-1"><Users size={11} /> {t}</span>)}</div>
              <div className="grid md:grid-cols-3 gap-2 mt-4">
                {b.scenarios.map(s => {
                  const [head, ...rest] = s.split(" — ");
                  return (
                    <div key={s} className="rounded-xl bg-slate-700 p-3">
                      <div className="text-xs font-semibold text-slate-200">{head}</div>
                      <p className="text-xs text-slate-500 mt-1">{rest.join(" — ")}</p>
                    </div>
                  );
                })}
              </div>
              <div className="mt-3 text-xs text-slate-400">Last test {b.lastTest || "never"} · next {b.nextTest} · result: {b.testResult} · Each recovery action carries an owner, time required and cumulative recovery time validated against RTO.</div>
            </Card>
          ))}
        </div>
      )}

      {tab === "Testing & Exercises" && (
        <div className="grid lg:grid-cols-3 gap-4">
          <Card className="p-5 lg:col-span-2">
            <div className="font-semibold text-slate-100 text-sm mb-3">Exercise log</div>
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
          <Card className="p-5">
            <div className="font-semibold text-slate-100 text-sm mb-3">Schedule a new exercise</div>
            {["Tabletop", "Walkthrough", "Simulation", "Technical DR test", "Call tree test"].map(t => (
              <button key={t} className="w-full text-left text-sm text-slate-200 rounded-xl border border-slate-700 px-3 py-2.5 mb-2 hover:border-teal-400 hover:bg-teal-900 transition-colors">{t}</button>
            ))}
            <p className="text-xs text-slate-400 mt-1">Findings flow automatically into lessons learned, corrective actions, and — where they expose risk — the enterprise register.</p>
          </Card>
        </div>
      )}
    </div>
  );
};
