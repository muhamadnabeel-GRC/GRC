"use client";
import { Fragment, useState } from "react";
import { Activity, ChevronDown, Gauge } from "lucide-react";
import { OrangeLanding } from "@/components/pdca/OrangeLanding";
import { BCM_WEDGES } from "@/components/pdca/wedges";
import { Card } from "@/components/ui/Card";
import { MoreInfo } from "@/components/ui/InfoTip";
import { Disclosure, StartHere } from "@/components/ui/Reveal";
import { BackLink } from "@/components/ui/Stepper";
import { TabBar } from "@/components/ui/TabBar";
import { analysisInForce, approvedPlansFor, continuityReadiness, exercisesDue, isPriority, itGaps, plansFor, processRows } from "@/lib/continuity";
import { floorViolations, parseHours, processAssets, processRisks } from "@/lib/linkage";
import { riskResidual } from "@/lib/methodology";
import { BIAModule } from "@/modules/bcm/BIAModule";
import { ExercisesTab } from "@/modules/bcm/Exercises";
import { InvocationsTab } from "@/modules/bcm/Invocations";
import { PlansTab } from "@/modules/bcm/Plans";
import { Chip, CritPill, hoursText, linkBtn, todayIso } from "@/modules/bcm/ui";
import { useBcm } from "@/store/bcm";
import { useLinkageContext } from "@/store/useLinkage";
import { RES_COLORS } from "@/styles/theme";
import type { Asset, Risk } from "@/types/domain";

const TABS = ["Business Impact Analysis", "Critical Processes", "Business Continuity Plans", "Plan Invocations", "Testing & Exercises"] as const;

interface BcmProps {
  tab: string;
  setTab: (tab: string) => void;
  navigate: (to: { module: string; tab?: string }) => void;
  deptScope: string | null;
  openRisk: (r: Risk) => void;
  openAsset: (a: Asset) => void;
  risks: Risk[];
}

const point = (h: number | null) => (h == null ? "Not stated" : h === 0 ? "No data loss" : hoursText(h));

export const BCM = ({ tab, setTab, navigate, deptScope, openRisk, openAsset, risks }: BcmProps) => {
  const linkCtx = useLinkageContext(risks);
  const allAnalyses = useBcm((s) => s.analyses);
  const plans = useBcm((s) => s.plans);
  const exercises = useBcm((s) => s.exercises);
  const [openProc, setOpenProc] = useState<string | null>(null);
  const [invocation, setInvocation] = useState<string | null>(null);

  const today = todayIso();
  const analyses = allAnalyses.filter((a) => !deptScope || a.dept === deptScope);
  const rows = processRows(analyses);
  const priority = rows.filter((r) => isPriority(r.criticality)).sort((a, b) => (a.rto ?? 1e9) - (b.rto ?? 1e9));
  const ready = continuityReadiness({ analyses, plans, exercises }, today);
  const approved = analyses.filter((a) => analysisInForce(a)).length;
  const gaps = itGaps(analyses);
  const gapsOpen = gaps.filter((g) => !g.actionId).length;
  const overdue = exercisesDue({ analyses, plans, exercises }, today).filter((d) => d.overdue && (!deptScope || d.dept === deptScope));

  if (tab === "Journey") {
    return (
      <div>
        <OrangeLanding icon={Activity} title={deptScope ? `Business Continuity: ${deptScope}` : "Business Continuity Management"}
          system="bcms" standard="ISO 22301"
          sub="Business continuity as a continual cycle. Follow the numbered steps, or jump straight to the one you need."
          wedges={BCM_WEDGES()} onPick={setTab} navigate={navigate}
          stats={[
            {
              label: "Continuity readiness", value: `${ready.pct}%`, pct: ready.pct, tone: "#2e736c",
              sub: (
                <span data-readiness>
                  {ready.total ? `${ready.ready} of ${ready.total} critical and high processes are ready.` : "No critical or high process has been analysed yet."}{" "}
                  <MoreInfo label="How this is worked out">
                    A critical or high process is ready when it has all three: an approved impact analysis ({ready.analysisApproved} of {ready.total}), an approved continuity plan ({ready.planApproved} of {ready.total}) and a passed exercise in the last 12 months ({ready.exercised} of {ready.total}). {ready.ready} of {ready.total} have all three, which is {ready.pct}%. The processes that are not ready are listed under the tiles.
                  </MoreInfo>
                </span>
              ),
            },
            { label: "Impact analyses approved", value: approved, sub: `of ${analyses.length} business impact ${analyses.length === 1 ? "analysis" : "analyses"}`, pct: analyses.length ? (approved / analyses.length) * 100 : 0, onClick: () => setTab("Business Impact Analysis"), hint: "Open the business impact analyses" },
            { label: "Critical and high processes", value: priority.length, sub: `of ${rows.length} processes analysed`, pct: rows.length ? (priority.length / rows.length) * 100 : 0, onClick: () => setTab("Critical Processes"), hint: "Open the critical processes" },
            { label: "IT services that cannot meet the recovery need", value: gaps.length, sub: gaps.length ? `${gapsOpen} without a corrective action` : analyses.some((a) => a.itDeps.length) ? "IT meets every need it has answered" : "No IT service recorded yet", tone: "#a3532b", pct: gaps.length ? 100 : 0, onClick: () => setTab("Business Impact Analysis"), hint: "Open the impact analyses: each gap is on the IT services tab" },
          ]} />

        <div className="mt-5 space-y-3">
          <Disclosure title="What is holding readiness back" icon={<Gauge />} defaultOpen={false}
            sub={`${ready.gaps.length} critical or high ${ready.gaps.length === 1 ? "process is" : "processes are"} not ready, ${gaps.length} IT ${gaps.length === 1 ? "service" : "services"} cannot meet the recovery need, ${overdue.length} ${overdue.length === 1 ? "exercise" : "exercises"} overdue.`}
            badge={<Chip tone={ready.pct >= 80 ? "ok" : ready.pct >= 50 ? "warn" : "bad"}>{ready.pct}% ready</Chip>}>
            <div className="grid sm:grid-cols-3 gap-2" data-readiness-counts>
              {[
                { n: ready.analysisApproved, label: "have an approved impact analysis" },
                { n: ready.planApproved, label: "are covered by an approved continuity plan" },
                { n: ready.exercised, label: "passed an exercise in the last 12 months" },
              ].map((x) => (
                <div key={x.label} className="rounded-xl bg-inset px-3 py-2.5"><div className="text-lg font-semibold text-slate-100">{x.n} <span className="text-sm font-normal text-slate-400">of {ready.total}</span></div><div className="text-xs text-slate-400">critical and high processes {x.label}</div></div>
              ))}
            </div>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-sm" data-readiness-gaps>
                <thead><tr className="text-left text-xs text-slate-400">{["Process", "Department", "Criticality", "What is missing"].map((h) => <th key={h} className="py-1.5 pr-3 font-medium">{h}</th>)}</tr></thead>
                <tbody>
                  {ready.gaps.map((g) => (
                    <tr key={g.processId} className="border-t border-line align-top">
                      <td className="py-2 pr-3 text-slate-100 font-medium">{g.process}</td>
                      <td className="py-2 pr-3 text-slate-400">{g.dept}</td>
                      <td className="py-2 pr-3"><CritPill level={g.criticality} /></td>
                      <td className="py-2 pr-3"><span className="flex flex-wrap gap-1">{g.missing.map((m) => <Chip key={m} tone="warn">{m}</Chip>)}</span></td>
                    </tr>
                  ))}
                  {!ready.gaps.length && <tr><td colSpan={4} className="py-3 text-slate-500">{ready.total ? "Every critical and high process has all three." : "No critical or high process has been analysed yet."}</td></tr>}
                </tbody>
              </table>
            </div>
            {gaps.length > 0 && (
              <div className="mt-3" data-it-gaps>
                <div className="text-xs font-semibold text-slate-300">IT services that cannot meet the recovery need</div>
                <ul className="mt-1 space-y-1">
                  {gaps.map((g) => (
                    <li key={`${g.analysisId}-${g.no}`} className="text-xs text-slate-300">
                      <span className="font-medium text-slate-100">{g.service}</span> ({g.dept}): {g.lines.join(" ")} {g.actionId ? <Chip tone="teal">Corrective action {g.actionId}</Chip> : <Chip tone="warn">No corrective action yet</Chip>}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {overdue.length > 0 && (
              <div className="mt-3" data-overdue-exercises>
                <div className="text-xs font-semibold text-slate-300">Exercises overdue</div>
                <ul className="mt-1 space-y-1">
                  {overdue.map((d) => <li key={d.planId} className="text-xs text-slate-300"><span className="font-medium text-slate-100">{d.planId} {d.title}</span>: last exercised {d.last ?? "never"}, due by {d.due}{d.next ? `, next one scheduled for ${d.next}` : ", none scheduled"}.</li>)}
                </ul>
                <button type="button" onClick={() => setTab("Testing & Exercises")} className={`${linkBtn} mt-1.5`}>Open testing and exercises</button>
              </div>
            )}
          </Disclosure>
          <p className="text-xs text-slate-500" data-sample-note>The analyses, plans, exercises and the invocation this module starts with are sample records. What you do here is saved in this browser.</p>
        </div>
      </div>
    );
  }

  const active = (TABS as readonly string[]).includes(tab) ? (tab as (typeof TABS)[number]) : TABS[0];
  return (
    <div>
      <div className="mb-4"><BackLink label="BCM journey" onClick={() => setTab("Journey")} /></div>
      <TabBar tabs={TABS} active={active} onChange={setTab} />

      {active === "Business Impact Analysis" && <BIAModule deptScope={deptScope} openRisk={openRisk} risks={risks} />}

      {active === "Critical Processes" && (
        <div>
          <StartHere>Start here: choose a process to see what it depends on, what threatens it and which plan recovers it.</StartHere>
          <Card className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-xs text-slate-400">{["Order", "Process", "Department", "Criticality", "Must be back within", "Longest tolerable outage", "Data loss limit", "Continuity plan", "Recovery capability", ""].map((h, i) => <th key={i} className="px-4 py-3 font-medium">{h}</th>)}</tr></thead>
              <tbody>
                {priority.map((b, i) => {
                  const assets = processAssets(b.id, linkCtx);
                  const slow = assets.filter((a) => b.rto != null && (parseHours(a.rto) ?? 0) > b.rto);
                  const linked = processRisks(b.id, linkCtx);
                  const approvedPlans = approvedPlansFor(b.id, plans);
                  const anyPlans = plansFor(b.id, plans);
                  const isOpen = openProc === b.id;
                  return (
                    <Fragment key={b.id}>
                      <tr data-proc={b.id} onClick={() => setOpenProc(isOpen ? null : b.id)} aria-expanded={isOpen} className={`border-t border-line cursor-pointer hover:bg-inset ${isOpen ? "bg-inset" : ""}`}>
                        <td className="px-4 py-3"><span className="w-6 h-6 rounded-full bg-teal-700 text-white text-xs font-semibold inline-flex items-center justify-center">{i + 1}</span></td>
                        <td className="px-4 py-3 font-medium text-slate-100">{b.title}{!b.analysisApproved && <span className="block text-[11px] font-normal text-amber-300">From an analysis that is not approved yet</span>}</td>
                        <td className="px-4 py-3 text-slate-500">{b.dept}</td>
                        <td className="px-4 py-3"><CritPill level={b.criticality} /></td>
                        <td className="px-4 py-3 text-slate-200 font-semibold whitespace-nowrap">{hoursText(b.rto)}</td>
                        <td className="px-4 py-3 text-slate-500 whitespace-nowrap">{hoursText(b.mtpd)}</td>
                        <td className="px-4 py-3 text-slate-500 whitespace-nowrap">{point(b.rpo)}</td>
                        <td className="px-4 py-3">{approvedPlans.length ? <Chip tone="ok">{approvedPlans.map((p) => p.id).join(", ")}</Chip> : anyPlans.length ? <Chip tone="warn">{anyPlans.map((p) => p.id).join(", ")}: not approved yet</Chip> : <Chip tone="bad">No plan</Chip>}</td>
                        <td className="px-4 py-3">{b.gap || slow.length ? <Chip tone="warn" title={[b.gap, ...slow.map((a) => `${a.name} recovers in ${a.rto}`)].filter(Boolean).join(" · ")}>Gap identified</Chip> : <Chip tone="ok">Meets the need</Chip>}</td>
                        <td className="px-4 py-3 text-right"><span className="text-xs text-teal-300 font-medium inline-flex items-center gap-1 whitespace-nowrap">{isOpen ? "Hide links" : "Show links"} <ChevronDown size={13} className={`transition-transform ${isOpen ? "rotate-180" : ""}`} /></span></td>
                      </tr>
                      {isOpen && (
                        <tr>
                          <td colSpan={10} className="px-4 pb-4 bg-inset">
                            <div className="reveal grid md:grid-cols-3 gap-4 rounded-xl bg-white border border-line p-4">
                              <div>
                                <div className="text-xs font-semibold text-slate-300">Depends on these assets</div>
                                <div className="text-[11px] text-slate-500 mb-1.5">From Information Security. Red means the asset recovers too slowly or is rated too low for this process.</div>
                                <div className="flex flex-wrap gap-1">
                                  {assets.map((a) => {
                                    const isSlow = slow.includes(a);
                                    const under = floorViolations(a, linkCtx).some((v) => !v.override);
                                    return (
                                      <button key={a.id} type="button" onClick={() => openAsset(a)} title={isSlow ? `The asset recovers in ${a.rto}, slower than this process needs (${hoursText(b.rto)})` : under ? "Asset rated below what this process requires" : `C${a.C}/I${a.I}/A${a.A} · recovers in ${a.rto}`}
                                        className={`text-[11px] rounded-full px-2 py-0.5 whitespace-nowrap ${isSlow || under ? "bg-rose-900 text-rose-300" : "bg-violet-900 text-violet-300"}`}>{a.name}{isSlow ? ` · recovers in ${a.rto}` : ""}</button>
                                    );
                                  })}
                                  {!assets.length && <span className="text-xs text-slate-500">None linked</span>}
                                </div>
                                {b.gap && <div className="text-[11px] text-amber-300 mt-1.5">{b.gap}</div>}
                              </div>
                              <div>
                                <div className="text-xs font-semibold text-slate-300">Threatened by these risks</div>
                                <div className="text-[11px] text-slate-500 mb-1.5">From the enterprise risk register.</div>
                                <div className="flex flex-wrap gap-1">
                                  {linked.map((r) => <button key={r.id} type="button" onClick={() => openRisk(r)} title={r.title} className="text-[11px] rounded-full px-2 py-0.5 whitespace-nowrap" style={{ background: RES_COLORS[riskResidual(r)].bg, color: RES_COLORS[riskResidual(r)].text }}>{r.id}</button>)}
                                  {!linked.length && <span className="text-xs text-slate-500">None linked</span>}
                                </div>
                              </div>
                              <div>
                                <div className="text-xs font-semibold text-slate-300">Continuity plan</div>
                                <div className="text-[11px] text-slate-500 mb-1.5">The plan that recovers this process.</div>
                                {anyPlans.length
                                  ? anyPlans.map((p) => <div key={p.id} className="text-xs text-slate-200"><span className="font-mono text-slate-400">{p.id}</span> {p.title} <Chip tone={approvedPlans.includes(p) ? "ok" : "warn"}>{approvedPlans.includes(p) ? "approved" : "not approved yet"}</Chip></div>)
                                  : <span className="text-xs text-rose-300 font-medium">No plan</span>}
                                <button type="button" onClick={() => setTab("Business Continuity Plans")} className={`${linkBtn} mt-1.5 block`}>Open the continuity plans</button>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
                {!priority.length && <tr><td colSpan={10} className="px-4 py-5 text-slate-400">No critical or high process has been analysed yet{deptScope ? ` for ${deptScope}` : ""}.</td></tr>}
              </tbody>
            </table>
          </Card>
          <p className="text-xs text-slate-500 mt-2">The order is by recovery time, shortest first. The figures come from the approved version of each impact analysis; a process from an analysis that is not approved yet says so.</p>
        </div>
      )}

      {active === "Business Continuity Plans" && <PlansTab deptScope={deptScope} risks={risks} openRisk={openRisk} openInvocation={(id) => { setInvocation(id); setTab("Plan Invocations"); }} openExercises={() => setTab("Testing & Exercises")} />}
      {active === "Plan Invocations" && <InvocationsTab deptScope={deptScope} focus={invocation} setFocus={setInvocation} openPlans={() => setTab("Business Continuity Plans")} />}
      {active === "Testing & Exercises" && <ExercisesTab deptScope={deptScope} risks={risks} openRisk={openRisk} />}
    </div>
  );
};
