"use client";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { Activity, ArrowRight, Check, ChevronDown, ChevronRight, GitMerge, Layers, ListTree, Network, ShieldAlert, Wrench } from "lucide-react";
import { DomainChips } from "@/components/linkage/DomainChips";
import { FindingList, RiskLinkagePanel } from "@/components/linkage/RiskLinkagePanel";
import { InfoTip } from "@/components/ui/InfoTip";
import { TierBadge } from "@/components/ui/TierBadge";
import { Card } from "@/components/ui/Card";
import { Pill } from "@/components/ui/Pill";
import { ScoreTile } from "@/components/ui/ScoreTile";
import { allFindings, assetFindings, floorViolations, riskLinkage, type LinkageContext } from "@/lib/linkage";
import { rtoPriority, tfLabel } from "@/lib/methodology";
import { RelationshipGraph } from "@/modules/graph/RelationshipGraph";
import { useGrc } from "@/store/grc";
import { RES_COLORS, SYSTEM_COLORS } from "@/styles/theme";
import type { Asset, Risk } from "@/types/domain";

interface IntegratedRiskTabProps {
  risks: Risk[];
  ctx: LinkageContext;
  openRisk: (r: Risk) => void;
  openAsset: (a: Asset) => void;
  navigate?: (to: { module: string; tab?: string }) => void;
  /** Open straight on the graph (used by search and links). */
  startView?: IntegratedView;
}

export type IntegratedView = "register" | "graph";

/** The two ways to read the same linkage: every risk in a table, or one risk drawn out. */
const VIEWS: { id: IntegratedView; label: string; hint: string; icon: typeof ListTree }[] = [
  { id: "register", label: "Linkage register", hint: "A table of every risk and the systems it reaches", icon: ListTree },
  { id: "graph", label: "Relationship graph", hint: "A picture of one risk: what keeps it in check and how far it reaches", icon: Network },
];

/** A thumbnail of each view, so the two choices can be told apart at a glance: rows of a table, or a web of links. */
const ViewSketch = ({ kind, on }: { kind: IntegratedView; on: boolean }) => {
  const c = on ? SYSTEM_COLORS.all.to : "#a9b1c6";
  const soft = on ? SYSTEM_COLORS.all.from : "#d3d8e6";
  return (
    <svg width="76" height="44" viewBox="0 0 76 44" aria-hidden="true" className="flex-shrink-0 hidden lg:block">
      <rect x="0.5" y="0.5" width="75" height="43" rx="8" fill="#ffffff" stroke="rgba(37,51,98,0.12)" />
      {kind === "register" ? (
        <>
          <rect x="7" y="7" width="62" height="6" rx="3" fill={c} />
          {[18, 26, 34].map((y) => (
            <g key={y}>
              <rect x="7" y={y} width="22" height="4" rx="2" fill={soft} />
              <circle cx="38" cy={y + 2} r="2.4" fill={SYSTEM_COLORS.erm.to} opacity={on ? 1 : 0.45} />
              <circle cx="47" cy={y + 2} r="2.4" fill={SYSTEM_COLORS.isms.to} opacity={on ? 1 : 0.45} />
              <circle cx="56" cy={y + 2} r="2.4" fill={SYSTEM_COLORS.bcms.to} opacity={on ? (y === 26 ? 0.25 : 1) : 0.3} />
            </g>
          ))}
        </>
      ) : (
        <>
          {[[14, 10], [14, 34], [62, 8], [62, 22], [62, 36]].map(([x, y]) => <path key={`${x}-${y}`} d={`M38,22 C${(38 + x) / 2},22 ${(38 + x) / 2},${y} ${x},${y}`} fill="none" stroke={soft} strokeWidth="1.4" />)}
          <circle cx="14" cy="10" r="4" fill={SYSTEM_COLORS.erm.to} opacity={on ? 1 : 0.45} />
          <circle cx="14" cy="34" r="4" fill={SYSTEM_COLORS.erm.to} opacity={on ? 1 : 0.45} />
          <circle cx="62" cy="8" r="4" fill={SYSTEM_COLORS.isms.to} opacity={on ? 1 : 0.45} />
          <circle cx="62" cy="22" r="4" fill={SYSTEM_COLORS.bcms.to} opacity={on ? 1 : 0.45} />
          <circle cx="62" cy="36" r="4" fill={SYSTEM_COLORS.bcms.to} opacity={on ? 1 : 0.45} />
          <circle cx="38" cy="22" r="6.5" fill={c} />
        </>
      )}
    </svg>
  );
};

const RES_ORDER = ["Active Management", "Continuous Review", "Periodic Monitoring", "No Major Concern"];

/**
 * Dashboard › Integrated Risk — how each enterprise risk reaches the ISMS and BCMS,
 * and the cross-system gaps that need attention.
 */
export const IntegratedRiskTab = ({ risks, ctx, openRisk, openAsset, navigate, startView }: IntegratedRiskTabProps) => {
  const overrides = useGrc((s) => s.overrides);
  const [open, setOpen] = useState<string | null>(null);
  const [view, setView] = useState<IntegratedView>(startView ?? "register");
  /** The risk the graph opens on: the one last followed from the register. */
  const [graphRisk, setGraphRisk] = useState<string | null>(null);
  const showInGraph = (id: string) => { setGraphRisk(id); setView("graph"); };
  // The graph sits below the summary, so bring it to the top of the screen whenever it opens.
  const switchRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (view !== "graph") return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    switchRef.current?.scrollIntoView({ block: "start", behavior: calm ? "auto" : "smooth" });
  }, [view, graphRisk]);
  const [onlyLinked, setOnlyLinked] = useState(true);
  const [tierF, setTierF] = useState<"All" | 1 | 2>("All");

  const rows = useMemo(
    () =>
      risks
        .map((r) => riskLinkage(r, ctx))
        .sort((a, b) => b.domains.length - a.domains.length || RES_ORDER.indexOf(a.residual) - RES_ORDER.indexOf(b.residual) || b.findings.length - a.findings.length),
    [risks, ctx],
  );
  const shown = rows.filter((l) => (!onlyLinked || l.domains.length > 1) && (tierF === "All" || l.risk.tier === tierF));

  const riskIds = new Set(risks.map((r) => r.id));
  const findings = allFindings(ctx).filter((f) => !f.riskId || riskIds.has(f.riskId));
  const high = findings.filter((f) => f.severity === "high").length;
  const fullyLinked = rows.filter((l) => l.domains.length === 3).length;
  const unlinkedIsms = ctx.ismsRisks.filter((r) => !r.erm);
  const exposedProcs = new Set(rows.flatMap((l) => l.criticalProcesses.map((p) => p.id)));
  const watchlist = ctx.assets.filter((a) => floorViolations(a, ctx).length > 0);

  return (
    <div className="space-y-5">
      <Card className="p-5">
        <div className="flex items-start gap-3">
          <span className="w-9 h-9 rounded-xl flex items-center justify-center bg-teal-500/15 text-teal-300 flex-shrink-0">
            <GitMerge size={18} />
          </span>
          <div>
            <div className="font-semibold text-slate-100">One risk, every system it touches</div>
            <p className="text-sm text-slate-400 mt-0.5 max-w-3xl">
              Each enterprise risk is followed into the information assets it exposes (ISO 27001), the critical processes those assets support (ISO 22301 BIA) and the
              continuity plans that recover them. Gaps that only appear when the three registers are read together are raised as integrated findings.
            </p>
            <div className="flex flex-wrap items-center gap-1.5 mt-3 text-xs">
              {[
                ["Risk", "#4bb2a4"],
                ["Assets it hits · ISMS", "#d09fae"],
                ["Processes that stop · BIA", "#54bdd3"],
                ["How we recover · BCP", "#a0b4d1"],
              ].map(([t, c], i) => (
                <span key={t} className="inline-flex items-center gap-1.5">
                  {i > 0 && <ArrowRight size={12} className="text-slate-500" />}
                  <span className="rounded-full px-2.5 py-1" style={{ background: `${c}14`, color: c }}>
                    {t}
                  </span>
                </span>
              ))}
              <span className="text-slate-500 ml-1">Read it as a table, or pick one risk and see it drawn out.</span>
            </div>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <ScoreTile label="Risks reaching all 3 systems" value={`${fullyLinked}/${rows.length}`} pct={rows.length ? (fullyLinked / rows.length) * 100 : 0} icon={GitMerge} />
        <ScoreTile label="Critical processes at risk" value={exposedProcs.size} sub="from the BIA" pct={(exposedProcs.size / Math.max(1, ctx.processes.filter((p) => p.critical).length)) * 100} tone="#2c6d81" icon={Activity} delay={80} />
        <ScoreTile label="Serious gaps to close" value={high} sub={`${findings.length} linkage gaps in total`} pct={findings.length ? (high / findings.length) * 100 : 0} tone="#a2433e" icon={Wrench} delay={160} />
        <ScoreTile label="Asset ratings below minimum" value={watchlist.filter((a) => floorViolations(a, ctx).some((v) => !v.override)).length} sub={`${overrides.length} ${overrides.length === 1 ? "override" : "overrides"} logged`} pct={watchlist.length ? 100 : 0} tone="#885d29" icon={ShieldAlert} delay={240} />
      </div>

      {/* The same linkage, two ways: a table of every risk, or one risk drawn out. */}
      <div ref={switchRef} className="scroll-mt-4" data-integrated-views>
        <div className="flex items-center gap-3 mb-2.5">
          <span className="text-xs font-semibold uppercase tracking-[0.08em] text-slate-400">Choose how to look at the links</span>
          <span className="h-px flex-1 bg-inset-2" />
          <span className="text-xs text-slate-500">Two views of the same information</span>
        </div>
        <div className="grid sm:grid-cols-2 gap-3" role="tablist" aria-label="How to view the linkage">
          {VIEWS.map((v) => {
            const on = view === v.id;
            return (
              <button key={v.id} type="button" role="tab" aria-selected={on} onClick={() => setView(v.id)} data-integrated-view={v.id}
                className={`view-choice ${on ? "view-choice-on" : "tile-link"} relative rounded-2xl p-4 text-left flex items-center gap-4`}>
                <span className="w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0"
                  style={on ? { background: `linear-gradient(135deg, ${SYSTEM_COLORS.all.from}, ${SYSTEM_COLORS.all.to})`, color: "#fff", boxShadow: "0 8px 16px -8px rgba(52,65,130,0.7)" } : { background: SYSTEM_COLORS.all.tint, color: SYSTEM_COLORS.all.ink }}>
                  <v.icon size={20} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-semibold text-slate-50 leading-tight">{v.label}</span>
                  <span className="block text-xs text-slate-400 mt-1 leading-snug">{v.hint}.</span>
                </span>
                <ViewSketch kind={v.id} on={on} />
                <span className={`flex-shrink-0 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap ${on ? "text-white" : "bg-white border border-line text-slate-200"}`}
                  style={on ? { background: SYSTEM_COLORS.all.to } : undefined}>
                  {on ? <><Check size={12} /> Showing now</> : <>Open this view <ArrowRight size={12} className="tile-link-arrow" /></>}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {view === "graph" && !risks.length && <Card className="p-6 text-sm text-slate-500">There are no risks in this scope to draw yet.</Card>}
      {view === "graph" && risks.length > 0 && (
        <RelationshipGraph key={graphRisk ?? "first"} embedded risks={risks} startId={graphRisk} openRisk={openRisk} openAsset={openAsset} navigate={navigate ?? (() => {})} />
      )}

      {view === "register" && (
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-3 px-4 py-3 border-b border-line">
          <div className="text-sm font-semibold text-slate-100">Risk linkage register</div>
          <span className="text-xs text-slate-500">Click a risk to follow its chain.</span>
          <div className="inline-flex rounded-xl bg-inset p-1" role="group" aria-label="Filter by tier">
            {([["All", "All tiers"], [1, "Tier 1 · Organizational"], [2, "Tier 2 · Departmental"]] as const).map(([v, l]) => (
              <button key={v} onClick={() => setTierF(v)} className={`text-xs rounded-lg px-2.5 py-1 font-medium transition-colors ${tierF === v ? "bg-teal-500/20 text-teal-200" : "text-slate-400 hover:text-slate-200"}`}>
                {l}
              </button>
            ))}
          </div>
          <InfoTip k="tier" />
          <label className="ml-auto flex items-center gap-1.5 text-xs text-slate-400 cursor-pointer">
            <input type="checkbox" checked={onlyLinked} onChange={(e) => setOnlyLinked(e.target.checked)} className="accent-teal-500" />
            Only risks linked to ISMS or BCMS
          </label>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-slate-400 uppercase tracking-wide">
                {([["", null], ["Risk", null], ["Tier", "tier"], ["Residual", "residual"], ["Reaches", "reaches"], ["Most urgent recovery", "rto"], ["Gaps", "finding"]] as const).map(([h, k]) => (
                  <th key={h} className="px-4 py-2.5 font-medium whitespace-nowrap">
                    <span className="inline-flex items-center gap-1">
                      {h}
                      {k && <InfoTip k={k} size={11} />}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shown.map((l) => {
                const isOpen = open === l.risk.id;
                const fastest = l.criticalProcesses[0];
                const tier = fastest ? rtoPriority(fastest.rto) : null;
                                const hi = l.findings.filter((f) => f.severity === "high").length;
                return (
                  <Fragment key={l.risk.id}>
                    <tr onClick={() => setOpen(isOpen ? null : l.risk.id)} className={`border-t border-line cursor-pointer transition-colors ${isOpen ? "bg-teal-500/10" : "hover:bg-inset"}`}>
                      <td className="pl-4 py-3 text-slate-400 w-6">{isOpen ? <ChevronDown size={15} /> : <ChevronRight size={15} />}</td>
                      <td className="px-4 py-3 max-w-sm">
                        <div className="text-slate-100 font-medium truncate">{l.risk.title}</div>
                        <div className="text-xs text-slate-500">
                          <span className="font-mono">{l.risk.id}</span> · {l.risk.dept}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <TierBadge tier={l.risk.tier} compact />
                      </td>
                      <td className="px-4 py-3">
                        <Pill map={RES_COLORS} label={l.residual} />
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <DomainChips domains={l.domains} expected={l.expected} size="sm" />
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-xs">
                        {fastest && tier ? (
                          <span className="text-slate-300" title={fastest.process}>
                            <span className="font-semibold" style={{ color: tier.c }}>
                              {tfLabel(fastest.rto)}
                            </span>{" "}
                            <span className="text-slate-500">· {l.criticalProcesses.length} critical process{l.criticalProcesses.length > 1 ? "es" : ""}</span>
                          </span>
                        ) : (
                          <span className="text-slate-500">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {l.findings.length ? (
                          <span className={`text-[11px] rounded-full px-2 py-0.5 font-semibold ${hi ? "bg-rose-500/15 text-rose-300" : "bg-amber-500/10 text-amber-300"}`}>
                            {l.findings.length}
                            {hi ? ` · ${hi} serious` : ""}
                          </span>
                        ) : (
                          <span className="text-xs text-emerald-300">None</span>
                        )}
                      </td>
                    </tr>
                    {isOpen && (
                      <tr className="bg-inset">
                        <td colSpan={7} className="px-4 py-4">
                          <RiskLinkagePanel linkage={l} ctx={ctx} onOpenAsset={openAsset} onOpenRisk={() => openRisk(l.risk)} />
                          <div className="mt-3 flex justify-end">
                            <button type="button" onClick={() => showInGraph(l.risk.id)} data-show-graph={l.risk.id}
                              className="inline-flex items-center gap-1.5 text-xs font-semibold rounded-lg px-3 py-1.5 bg-white border border-line text-slate-200 hover:border-slate-500">
                              <Network size={13} /> See {l.risk.id} in the relationship graph
                            </button>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
              {!shown.length && (
                <tr>
                  <td colSpan={7} className="px-4 py-6 text-sm text-slate-500">
                    No risks in this scope reach the ISMS or BCMS yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>
      )}

      {view === "register" && (watchlist.length > 0 || unlinkedIsms.length > 0) && (
        <Card className="p-5">
          <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-100 mb-1">
            <ShieldAlert size={15} className="text-amber-300" /> Needs attention
          </div>
          <p className="text-xs text-slate-500 mb-3">Assets rated below what their critical processes and risks require, and asset risks that aren’t part of the risk register yet.</p>
          {watchlist.length > 0 && (
            <FindingList
              findings={watchlist.flatMap((a) => assetFindings(a, ctx).filter((f) => f.kind === "under-rated-asset" || f.kind === "override-in-place"))}
              owner="CISO"
              onOpenAsset={openAsset}
              ctx={ctx}
            />
          )}
          {unlinkedIsms.length > 0 && (
            <div className="mt-2 rounded-xl p-3 flex items-center gap-3 bg-violet-500/[0.06]" style={{ borderLeft: "3px solid #af6a84" }}>
              <Layers size={15} className="text-violet-300 flex-shrink-0" />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium text-slate-100">
                  {unlinkedIsms.length} asset risk{unlinkedIsms.length > 1 ? "s are" : " is"} not in the risk register
                </div>
                <div className="text-xs text-slate-400 mt-0.5">{unlinkedIsms.map((r) => `${r.id} ${r.threat} (${r.asset})`).join(" · ")}</div>
              </div>
              {navigate && (
                <button onClick={() => navigate({ module: "Information Security", tab: "Risk Assessment" })} className="text-xs font-semibold rounded-lg px-2.5 py-1.5 text-violet-200 border border-violet-400/40 hover:bg-violet-500/10 whitespace-nowrap">
                  Link or escalate
                </button>
              )}
            </div>
          )}
        </Card>
      )}
    </div>
  );
};
