"use client";
import { useMemo, useState, type ReactNode } from "react";
import { Donut } from "@/components/charts/Donut";
import { grad } from "@/components/charts/gradients";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, LabelList, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AlertTriangle, Info, ListChecks, ShieldCheck, TrendingDown, TrendingUp } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { InfoTip } from "@/components/ui/InfoTip";
import { DEPTS } from "@/data/org";
import { CURRENT_CYCLE, RISK_CYCLES } from "@/data/risks";
import { matrixRating } from "@/lib/methodology";
import { appetiteSummary } from "@/lib/riskWorkflow";
import { appetiteStatement } from "@/lib/settings";
import { useGrc } from "@/store/grc";
import { ATTENTION, LEVELS, cycleFromRows, cycleRatios, interpretMovement, portfolioSummary, type RegisterFilter, type RegisterRow } from "@/lib/riskRegister";
import { CATEGORY_GROUPS, CATEGORY_GROUP_COLOR, categoryGroup } from "@/lib/riskTaxonomy";
import { ATTENTION_FILL, CHART_SURFACE, CYCLE_RAMP, LEVEL_FILL, SERIES, chart } from "@/styles/theme";
import { MatrixGrid } from "./MatrixGrid";
import { AttentionPill, LevelPill } from "./parts";
import { DeliveryTable } from "./TreatmentPanel";
import { CardBand } from "@/components/ui/CardBand";

const VIEWS = ["Executive summary", "Trend analysis", "Heat map", "Departments"] as const;
type View = (typeof VIEWS)[number];

const axis = { tick: chart.axisTick, axisLine: false, tickLine: false } as const;
const tip = { contentStyle: chart.tooltip, cursor: { fill: "rgba(44, 46, 58,0.04)" }, itemStyle: { color: "#26315c" }, labelStyle: { color: "#56607a", marginBottom: 2 } } as const;
/* Keep the legend in series order (not alphabetical) so levels read in order of severity. */
const legend = { iconType: "circle" as const, iconSize: 8, wrapperStyle: { fontSize: 11, color: "#56607a" }, itemSorter: () => 0 };
const gap = { stroke: CHART_SURFACE, strokeWidth: 2 };

const Panel = ({ title, sub, children, className = "", right }: { title: string; sub?: ReactNode; children: ReactNode; className?: string; right?: ReactNode }) => (
  <Card className={`p-5 ${className}`}>
    <CardBand title={title} hint={sub} right={right} />
    {children}
  </Card>
);

const Kpi = ({ label, value, sub, tone = "#1b2236", tipText, onClick }: { label: string; value: ReactNode; sub?: string; tone?: string; tipText?: string; onClick?: () => void }) => (
  <Card className="p-4" onClick={onClick}>
    <div className="text-[11px] text-slate-400 font-medium uppercase tracking-wide flex items-center gap-1">{label}{tipText && <InfoTip term={label} text={tipText} size={11} />}</div>
    <div className="mt-1 text-2xl font-semibold" style={{ color: tone }}>{value}</div>
    {sub && <div className="text-xs text-slate-500 mt-0.5">{sub}</div>}
  </Card>
);

/** The appetite check for the portfolio: how many risks sit within appetite, and what is happening with the rest. */
const AppetiteBand = ({ rows, goRegister }: { rows: RegisterRow[]; goRegister: (f: RegisterFilter) => void }) => {
  const settings = useGrc((st) => st.settings);
  const a = useMemo(() => appetiteSummary(rows, settings, new Date().toISOString().slice(0, 10)), [rows, settings]);
  const parts = [
    { key: "within", label: "Within appetite", n: a.within, color: "#44a480", f: { appetite: "within" } as RegisterFilter },
    { key: "treating", label: "Above, approved plan under way", n: a.treating, color: "#4095c8", f: { appetite: "above" } as RegisterFilter },
    { key: "accepted", label: "Above, accepted for a set period", n: a.accepted, color: "#8a7cc2", f: { appetite: "above" } as RegisterFilter },
    { key: "noPlan", label: "Above, no approved plan or acceptance yet", n: a.noPlan, color: "#d5a34a", f: { appetite: "action" } as RegisterFilter },
    { key: "overdue", label: "Above, treatment past its deadline", n: a.overdue, color: "#cf6f6f", f: { appetite: "action" } as RegisterFilter },
  ];
  const total = Math.max(1, a.assessed);
  return (
    <Card className="overflow-hidden" data-appetite-band>
      <CardBand icon={ShieldCheck} tone={a.noPlan + a.overdue > 0 ? "attention" : "done"} title="Risk appetite check" pad={0} flush hint={`${a.above} of ${a.assessed} assessed risks are above appetite.`} tip={<InfoTip term="Risk appetite" text={`${appetiteStatement(settings)} A risk above appetite needs an approved mitigation plan, finished within ${settings.treatmentMonths} months of the date it was found, or an approved acceptance with an end date.`} />} />
      <div className="px-5 pb-4 pt-3">
        <div className="flex h-3 w-full gap-0.5 rounded-full overflow-hidden bg-inset" role="img" aria-label={parts.map((p) => `${p.label}: ${p.n}`).join("; ")}>
          {parts.filter((p) => p.n > 0).map((p) => <div key={p.key} style={{ width: `${(p.n / total) * 100}%`, background: p.color }} />)}
        </div>
        <div className="mt-3 grid sm:grid-cols-2 lg:grid-cols-5 gap-2">
          {parts.map((p) => (
            <button key={p.key} type="button" data-appetite-part={p.key} onClick={() => goRegister(p.f)} className="text-left rounded-xl bg-inset hover:bg-inset-2 px-3 py-2 transition-colors">
              <div className="flex items-center gap-2"><span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: p.color }} /><span className="text-lg font-semibold text-slate-100 leading-none">{p.n}</span></div>
              <div className="text-[11px] text-slate-400 mt-1 leading-snug">{p.label}</div>
            </button>
          ))}
        </div>
      </div>
    </Card>
  );
};

interface Props {
  /** Risks the current user can see. */
  rows: RegisterRow[];
  /** The whole register, for organization-wide trends. */
  allRows: RegisterRow[];
  deptScope: string | null;
  /** Open the consolidated register with this filter. */
  goRegister: (f: RegisterFilter) => void;
  goStep: (tab: string, id: string) => void;
}

/** Portfolio view of the register: executive summary, movement across review cycles, heat map and departments. */
export const RiskPortfolio = ({ rows, allRows, deptScope, goRegister, goStep }: Props) => {
  const [view, setView] = useState<View>("Executive summary");
  const s = useMemo(() => portfolioSummary(rows), [rows]);
  const cycles = useMemo(() => [...RISK_CYCLES, cycleFromRows(CURRENT_CYCLE, allRows)], [allRows]);
  const ratios = cycles.map(cycleRatios);
  const [heatCycle, setHeatCycle] = useState(CURRENT_CYCLE);
  const last = ratios[ratios.length - 1], prev = ratios[ratios.length - 2];

  return (
    <div className="space-y-4">
      <Card className="p-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="text-xs text-slate-400 uppercase tracking-wide font-medium">Risk portfolio{deptScope ? ` · ${deptScope}` : ""} · {CURRENT_CYCLE} cycle</div>
            <div className="mt-1 flex items-baseline gap-3 flex-wrap">
              <span className="text-4xl font-semibold text-teal-300">{s.total}</span>
              <span className="text-sm text-slate-300 max-w-2xl">
                risks on the register. <b className="text-orange-200">{s.residualPriorities}</b> need priority attention after current controls; <b className="text-slate-100">{s.projectedPriorities}</b> would still be a priority once the planned treatment is delivered.
              </span>
            </div>
          </div>
          <div className="inline-flex rounded-xl bg-inset p-1 flex-wrap" role="tablist" aria-label="Portfolio views">
            {VIEWS.map((v) => (
              <button key={v} role="tab" aria-selected={view === v} onClick={() => setView(v)} className={`text-xs rounded-lg px-3 py-1.5 font-medium transition-colors ${view === v ? "bg-teal-500/20 text-teal-200" : "text-slate-400 hover:text-slate-200"}`}>{v}</button>
            ))}
          </div>
        </div>
      </Card>

      {/* ═══════════ EXECUTIVE SUMMARY ═══════════ */}
      {view === "Executive summary" && (
        <>
          <AppetiteBand rows={rows} goRegister={goRegister} />
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            <Kpi label="Control entries" value={s.controlEntries} sub="current controls recorded" tipText="The number of individual controls recorded against risks." />
            <Kpi label="Inherent priorities" value={s.inherentPriorities} sub="Extreme or Significant" tone={LEVEL_FILL.Significant} tipText="Risks rated Extreme or Significant before any controls." onClick={() => goRegister({})} />
            <Kpi label="Residual priorities" value={s.residualPriorities} sub="after current controls" tone={LEVEL_FILL.Extreme} tipText="Risks needing Active Management or Continuous Review after current controls." onClick={() => goRegister({ priority: true })} />
            <Kpi label="Projected priorities" value={s.projectedPriorities} sub="after planned treatment" tipText="Risks that would still need Active Management or Continuous Review once additional controls are delivered. Risks with no target assessed are counted at their current level." />
            <Kpi label="Targets assessed" value={`${s.targetsAssessed}/${s.residualPriorities}`} sub="priority risks with a target" tone={s.targetsAssessed === s.residualPriorities ? "#44a480" : "#d5a34a"} tipText="How many priority risks have an additional control rated, so a final (target) level can be shown." />
          </div>

          <div className="grid lg:grid-cols-2 gap-4">
            <Panel title="Risk portfolio by review cycle" sub="Total risks, and how many were Extreme or Significant before controls.">
              <ResponsiveContainer width="100%" height={230}>
                <LineChart data={cycles.map((c) => ({ cycle: c.cycle, "Total risks": c.total, "Inherent priorities": (c.inherent.Extreme || 0) + (c.inherent.Significant || 0) }))} margin={{ top: 16, right: 24, left: -18, bottom: 0 }}>
                  <CartesianGrid stroke={chart.grid} vertical={false} />
                  <XAxis dataKey="cycle" {...axis} padding={{ left: 28, right: 28 }} />
                  <YAxis {...axis} allowDecimals={false} />
                  <Tooltip {...tip} cursor={{ stroke: "rgba(44, 46, 58,0.15)" }} />
                  <Legend {...legend} />
                  <Line isAnimationActive={false} dataKey="Total risks" stroke={SERIES[0]} strokeWidth={2} dot={{ r: 4, stroke: CHART_SURFACE, strokeWidth: 2, fill: SERIES[0] }} activeDot={{ r: 6 }}><LabelList dataKey="Total risks" position="top" fill="#414b66" fontSize={11} /></Line>
                  <Line isAnimationActive={false} dataKey="Inherent priorities" stroke={SERIES[2]} strokeWidth={2} dot={{ r: 4, stroke: CHART_SURFACE, strokeWidth: 2, fill: SERIES[2] }} activeDot={{ r: 6 }} />
                </LineChart>
              </ResponsiveContainer>
            </Panel>

            <Panel title="Risk profile by assessment stage" sub="The same risks at three points: before controls, after current controls, and after planned treatment.">
              <ResponsiveContainer width="100%" height={230}>
                <BarChart data={s.stages} layout="vertical" margin={{ top: 4, right: 16, left: 4, bottom: 0 }} barSize={22}>
                  <CartesianGrid stroke={chart.grid} horizontal={false} />
                  <XAxis type="number" {...axis} allowDecimals={false} />
                  <YAxis type="category" dataKey="stage" {...axis} width={64} />
                  <Tooltip {...tip} />
                  <Legend {...legend} />
                  {LEVELS.map((l) => (
                    <Bar isAnimationActive={false} key={l} dataKey={l} stackId="s" fill={grad(LEVEL_FILL[l], "v", "soft")} {...gap}>
                      <LabelList dataKey={l} position="center" fill="#ffffff" fontSize={11} fontWeight={700} formatter={(v: unknown) => (Number(v) > 0 ? String(v) : "")} />
                    </Bar>
                  ))}
                </BarChart>
              </ResponsiveContainer>
            </Panel>
          </div>

          <div className="grid lg:grid-cols-3 gap-4">
            <Panel title="Residual priorities by section" sub="Where the priority risks sit. Click a bar to open them." className="lg:col-span-2">
              {s.bySection.length === 0 ? <div className="text-sm text-slate-400">No priority risks in view.</div> : (
                <ResponsiveContainer width="100%" height={Math.max(120, s.bySection.length * 34 + 40)}>
                  <BarChart data={s.bySection} layout="vertical" margin={{ top: 0, right: 20, left: 4, bottom: 0 }} barSize={16}>
                    <CartesianGrid stroke={chart.grid} horizontal={false} />
                    <XAxis type="number" {...axis} allowDecimals={false} />
                    <YAxis type="category" dataKey="section" {...axis} width={170} />
                    <Tooltip {...tip} />
                    <Legend {...legend} />
                    {(["Active Management", "Continuous Review"] as const).map((k) => (
                      <Bar isAnimationActive={false} key={k} dataKey={k} stackId="s" fill={grad(ATTENTION_FILL[k], "v", "soft")} {...gap} className="cursor-pointer" onClick={(d: unknown) => goRegister({ section: (d as { section?: string; payload?: { section: string } }).payload?.section ?? (d as { section: string }).section, priority: true })} />
                    ))}
                  </BarChart>
                </ResponsiveContainer>
              )}
            </Panel>
            <Panel title="Target assessment for priority risks" sub="Does the planned treatment bring each priority risk down?">
              <div className="space-y-2">
                {([
                  ["Lower target level", s.targets.lower, "#44a480", "Treatment is expected to reduce the attention level."],
                  ["Same target level", s.targets.same, "#d5a34a", "Treatment is planned but the level is not expected to change."],
                  ["Higher target level", s.targets.higher, LEVEL_FILL.Extreme, "The target is worse than today. Check the rating."],
                  ["Awaiting assessment", s.targets.awaiting, "#8a94ab", "No additional control has been rated yet."],
                ] as const).map(([l, n, c, d]) => (
                  <div key={l} className="flex items-center gap-3 rounded-xl bg-inset px-3 py-2">
                    <span className="text-xl font-semibold w-8 text-right" style={{ color: c }}>{n}</span>
                    <div className="min-w-0"><div className="text-sm text-slate-100">{l}</div><div className="text-[11px] text-slate-500">{d}</div></div>
                  </div>
                ))}
              </div>
            </Panel>
          </div>

          <Card className="overflow-hidden">
            <CardBand pad={0} flush icon={AlertTriangle} tone="danger" title="Risks requiring attention" hint="Active Management and Continuous Review, most serious first. Click a risk to plan or update its treatment." />
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="text-left text-xs text-slate-400 uppercase tracking-wide">{["Ref", "Risk title", "Inherent", "Residual", "Target", "Status"].map((h) => <th key={h} className="px-4 py-2.5 font-medium">{h}</th>)}</tr></thead>
                <tbody>
                  {s.attention.map((r) => (
                    <tr key={r.id} onClick={() => goStep("Treatment", r.id)} className="border-t border-slate-700/70 cursor-pointer hover:bg-teal-900/20">
                      <td className="px-4 py-2.5 whitespace-nowrap"><span className="font-mono text-xs text-slate-200">{r.id}</span><div className="font-mono text-[11px] text-slate-500">{r.ref}</div></td>
                      <td className="px-4 py-2.5"><div className="text-slate-100">{r.title}</div><div className="text-[11px] text-slate-500">{r.dept} · {r.section}</div></td>
                      <td className="px-4 py-2.5"><LevelPill level={r.inherent} /></td>
                      <td className="px-4 py-2.5"><AttentionPill level={r.residual} /></td>
                      <td className="px-4 py-2.5">{r.awaiting ? <span className="text-xs text-slate-400 whitespace-nowrap">Awaiting assessment</span> : <AttentionPill level={r.final} />}</td>
                      <td className="px-4 py-2.5 text-xs text-slate-300 whitespace-nowrap">{r.treatments.length ? `${r.completion}% delivered` : "No treatment planned"}</td>
                    </tr>
                  ))}
                  {s.attention.length === 0 && <tr><td colSpan={6} className="px-4 py-8 text-center text-sm text-slate-400">No risks need priority attention.</td></tr>}
                </tbody>
              </table>
            </div>
          </Card>

          <Card className="overflow-hidden">
            <CardBand pad={0} flush icon={ListChecks} tone="progress" title="Treatment delivery and management follow-up" hint="Additional controls in progress, soonest due first." />
            <DeliveryTable rows={rows} onOpen={(id) => goStep("Treatment", id)} limit={8} />
          </Card>
        </>
      )}

      {/* ═══════════ TREND ANALYSIS ═══════════ */}
      {view === "Trend analysis" && (
        <>
          <div className="rounded-xl border border-sky-400/20 bg-sky-500/[0.06] px-4 py-2.5 text-xs text-sky-100 flex gap-2">
            <Info size={14} className="flex-shrink-0 mt-0.5" />
            <span>Trends cover the whole organization. {CURRENT_CYCLE} is calculated live from the register; earlier cycles are closed summaries{deptScope ? ", so they are not limited to your department" : ""}. In this demonstration the earlier cycles are sample figures.</span>
          </div>
          <div className="grid lg:grid-cols-3 gap-4">
            <Panel title="Risk-impact ratios by cycle" sub="Share of the register, in per cent." className="lg:col-span-2">
              <ResponsiveContainer width="100%" height={250}>
                <LineChart data={ratios.map((r) => ({ cycle: r.cycle, "Inherent priority %": r.inherentPriority, "Residual priority %": r.residualPriority, "Active risks %": r.activeShare }))} margin={{ top: 10, right: 24, left: -14, bottom: 0 }}>
                  <CartesianGrid stroke={chart.grid} vertical={false} />
                  <XAxis dataKey="cycle" {...axis} padding={{ left: 28, right: 28 }} />
                  <YAxis {...axis} domain={[0, 100]} unit="%" />
                  <Tooltip {...tip} cursor={{ stroke: "rgba(44, 46, 58,0.15)" }} formatter={(v: unknown) => `${v}%`} />
                  <Legend {...legend} />
                  {["Inherent priority %", "Residual priority %", "Active risks %"].map((k, i) => (
                    <Line isAnimationActive={false} key={k} dataKey={k} stroke={[SERIES[2], SERIES[4], SERIES[3]][i]} strokeWidth={2} dot={{ r: 4, stroke: CHART_SURFACE, strokeWidth: 2, fill: [SERIES[2], SERIES[4], SERIES[3]][i] }} activeDot={{ r: 6 }} />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            </Panel>
            <Panel title="Interpretation of portfolio movement" sub="Written from the figures, not by hand.">
              <ul className="space-y-2">
                {interpretMovement(cycles).map((t) => (
                  <li key={t} className="text-sm text-slate-300 flex gap-2"><span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-teal-400 flex-shrink-0" />{t}</li>
                ))}
              </ul>
            </Panel>
          </div>

          <div className="grid lg:grid-cols-2 gap-4">
            <Panel title="Inherent rating trend" sub="Risks by rating before controls.">
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={cycles.map((c) => ({ cycle: c.cycle, ...c.inherent }))} margin={{ top: 4, right: 12, left: -18, bottom: 0 }} barSize={24}>
                  <CartesianGrid stroke={chart.grid} vertical={false} />
                  <XAxis dataKey="cycle" {...axis} padding={{ left: 28, right: 28 }} />
                  <YAxis {...axis} allowDecimals={false} />
                  <Tooltip {...tip} />
                  <Legend {...legend} />
                  {[...LEVELS].reverse().map((l) => <Bar isAnimationActive={false} key={l} dataKey={l} stackId="s" fill={grad(LEVEL_FILL[l], "h", "soft")} {...gap} />)}
                </BarChart>
              </ResponsiveContainer>
            </Panel>
            <Panel title="Residual rating trend" sub="Risks by management attention level after controls.">
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={cycles.map((c) => ({ cycle: c.cycle, ...c.residual }))} margin={{ top: 4, right: 12, left: -18, bottom: 0 }} barSize={24}>
                  <CartesianGrid stroke={chart.grid} vertical={false} />
                  <XAxis dataKey="cycle" {...axis} padding={{ left: 28, right: 28 }} />
                  <YAxis {...axis} allowDecimals={false} />
                  <Tooltip {...tip} />
                  <Legend {...legend} />
                  {[...ATTENTION].reverse().map((l) => <Bar isAnimationActive={false} key={l} dataKey={l} stackId="s" fill={grad(ATTENTION_FILL[l], "h", "soft")} {...gap} />)}
                </BarChart>
              </ResponsiveContainer>
            </Panel>
            <Panel title="Total and active risk movement" sub="Active means the risk needs more than routine monitoring.">
              <ResponsiveContainer width="100%" height={230}>
                <LineChart data={ratios.map((r) => ({ cycle: r.cycle, "Total risks": r.total, "Active risks": r.active }))} margin={{ top: 16, right: 24, left: -18, bottom: 0 }}>
                  <CartesianGrid stroke={chart.grid} vertical={false} />
                  <XAxis dataKey="cycle" {...axis} padding={{ left: 28, right: 28 }} />
                  <YAxis {...axis} allowDecimals={false} />
                  <Tooltip {...tip} cursor={{ stroke: "rgba(44, 46, 58,0.15)" }} />
                  <Legend {...legend} />
                  <Line isAnimationActive={false} dataKey="Total risks" stroke={SERIES[0]} strokeWidth={2} dot={{ r: 4, stroke: CHART_SURFACE, strokeWidth: 2, fill: SERIES[0] }} />
                  <Line isAnimationActive={false} dataKey="Active risks" stroke={SERIES[1]} strokeWidth={2} dot={{ r: 4, stroke: CHART_SURFACE, strokeWidth: 2, fill: SERIES[1] }} />
                </LineChart>
              </ResponsiveContainer>
            </Panel>
            <Panel title="Attention set trend" sub="Risks needing Active Management or Continuous Review.">
              <ResponsiveContainer width="100%" height={230}>
                <AreaChart data={ratios.map((r) => ({ cycle: r.cycle, "Active Management": r.am, "Continuous Review": r.cr }))} margin={{ top: 16, right: 24, left: -18, bottom: 0 }}>
                  <CartesianGrid stroke={chart.grid} vertical={false} />
                  <XAxis dataKey="cycle" {...axis} padding={{ left: 28, right: 28 }} />
                  <YAxis {...axis} allowDecimals={false} />
                  <Tooltip {...tip} cursor={{ stroke: "rgba(44, 46, 58,0.15)" }} />
                  <Legend {...legend} />
                  <Area isAnimationActive={false} dataKey="Active Management" stackId="a" stroke={ATTENTION_FILL["Active Management"]} strokeWidth={2} fill={ATTENTION_FILL["Active Management"]} fillOpacity={0.25} />
                  <Area isAnimationActive={false} dataKey="Continuous Review" stackId="a" stroke={ATTENTION_FILL["Continuous Review"]} strokeWidth={2} fill={ATTENTION_FILL["Continuous Review"]} fillOpacity={0.25} />
                </AreaChart>
              </ResponsiveContainer>
            </Panel>
          </div>

          <Card className="overflow-hidden">
            <div className="px-5 py-3 border-b border-slate-700"><div className="font-semibold text-slate-100 text-sm">Year-on-year matrix</div><div className="text-xs text-slate-400 mt-0.5">The change column compares {last.cycle} with {prev?.cycle}. Green means fewer serious risks; grey is shown for information only.</div></div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="text-left text-xs text-slate-400 uppercase tracking-wide"><th className="px-4 py-2.5 font-medium">Measure</th>{cycles.map((c) => <th key={c.cycle} className="px-4 py-2.5 font-medium text-right">{c.cycle}</th>)}<th className="px-4 py-2.5 font-medium text-right">Change</th></tr></thead>
                <tbody>
                  {([
                    ["Total risks", (i: number) => cycles[i].total, true],
                    ["Active risks", (i: number) => cycles[i].active, false],
                    ...LEVELS.map((l) => [`Inherent · ${l}`, (i: number) => cycles[i].inherent[l] || 0, l === "Moderate" || l === "Low"] as const),
                    ...ATTENTION.map((l) => [`Residual · ${l}`, (i: number) => cycles[i].residual[l] || 0, l === "Periodic Monitoring" || l === "No Major Concern"] as const),
                  ] as [string, (i: number) => number, boolean][]).map(([label, get, neutral]) => {
                    const n = cycles.length, d = n > 1 ? get(n - 1) - get(n - 2) : 0;
                    const good = d === 0 || neutral ? null : d < 0;
                    return (
                      <tr key={label} className="border-t border-slate-700/70">
                        <td className="px-4 py-2 text-slate-200">{label}</td>
                        {cycles.map((c, i) => <td key={c.cycle} className="px-4 py-2 text-right text-slate-300 tabular-nums">{get(i)}</td>)}
                        <td className={`px-4 py-2 text-right tabular-nums font-medium ${good === null ? "text-slate-500" : good ? "text-emerald-300" : "text-rose-300"}`}>
                          <span className="inline-flex items-center gap-1 justify-end">{d > 0 ? <TrendingUp size={12} /> : d < 0 ? <TrendingDown size={12} /> : null}{d > 0 ? `+${d}` : d}</span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}

      {/* ═══════════ HEAT MAP ═══════════ */}
      {view === "Heat map" && (() => {
        const live = heatCycle === CURRENT_CYCLE;
        const c = cycles.find((x) => x.cycle === heatCycle)!;
        const heat = live ? cycleFromRows(CURRENT_CYCLE, rows).heat : c.heat;
        const total = Object.values(heat).reduce((a, b) => a + b, 0);
        const byRating = LEVELS.map((l) => ({ l, n: Object.entries(heat).reduce((a, [k, v]) => { const [i, lk] = k.split("_").map(Number); return a + (matrixRating(lk, i) === l ? v : 0); }, 0) }));
        return (
          <div className="grid lg:grid-cols-3 gap-4">
            <Panel title="Inherent risk heat map" sub={live ? "Number of risks at each impact and likelihood. Click a cell to open those risks." : `Closed cycle ${heatCycle}: counts only.`} className="lg:col-span-2"
              right={<select value={heatCycle} onChange={(e) => setHeatCycle(e.target.value)} aria-label="Review cycle" className="glass-field text-xs rounded-lg px-2.5 py-1.5">{[...cycles].reverse().map((x) => <option key={x.cycle} value={x.cycle}>{x.cycle}{x.cycle === CURRENT_CYCLE ? " (live)" : ""}</option>)}</select>}>
              <div className="max-w-2xl">
                <MatrixGrid size="lg" labels dimEmpty cell={(L, I) => heat[`${I}_${L}`] || null} onCell={live ? (L, I) => heat[`${I}_${L}`] && goRegister({ L, I }) : undefined} />
              </div>
            </Panel>
            <Panel title={`${heatCycle} at a glance`} sub={`${total} risks${live && deptScope ? ` visible to ${deptScope}` : ""}`}>
              <div className="space-y-2">
                {byRating.map(({ l, n }) => (
                  <button key={l} disabled={!live || !n} onClick={() => goRegister({ inherent: l })} className="w-full flex items-center gap-3 rounded-xl bg-inset px-3 py-2 text-left enabled:hover:bg-inset">
                    <span className="w-2.5 h-8 rounded-sm" style={{ background: LEVEL_FILL[l] }} />
                    <span className="flex-1 text-sm text-slate-200">{l}</span>
                    <span className="text-lg font-semibold text-slate-100 tabular-nums">{n}</span>
                    <span className="text-xs text-slate-500 w-10 text-right">{total ? Math.round((n / total) * 100) : 0}%</span>
                  </button>
                ))}
              </div>
              <p className="text-xs text-slate-400 mt-3">The colours follow the organization’s matrix, where impact weighs more than likelihood: a catastrophic impact is never rated below Significant.</p>
            </Panel>
          </div>
        );
      })()}

      {/* ═══════════ DEPARTMENTS ═══════════ */}
      {view === "Departments" && (() => {
        const depts = DEPTS.filter((d) => cycles.some((c) => c.byDept[d]) && (!deptScope || rows.some((r) => r.dept === d)));
        const byDeptNow = depts.map((d, i) => ({ name: d, value: rows.filter((r) => r.dept === d).length, fill: SERIES[DEPTS.indexOf(d) % SERIES.length], i })).filter((d) => d.value > 0);
        const byCat = CATEGORY_GROUPS.map((g) => ({ name: g, count: rows.filter((r) => categoryGroup(r.category) === g).length })).filter((x) => x.count > 0);
        const shownCycles = cycles.slice(-4);
        return (
          <>
            <Panel title="Risk count by department, cycle over cycle" sub={`Brighter bars are more recent. ${CURRENT_CYCLE} is live; earlier cycles are closed summaries.`}>
              <ResponsiveContainer width="100%" height={Math.max(220, depts.length * 58)}>
                <BarChart data={depts.map((d) => ({ dept: d, ...Object.fromEntries(shownCycles.map((c) => [c.cycle, c.byDept[d] || 0])) }))} layout="vertical" margin={{ top: 0, right: 24, left: 4, bottom: 0 }} barSize={9} barGap={2}>
                  <CartesianGrid stroke={chart.grid} horizontal={false} />
                  <XAxis type="number" {...axis} allowDecimals={false} />
                  <YAxis type="category" dataKey="dept" {...axis} width={170} />
                  <Tooltip {...tip} />
                  <Legend {...legend} />
                  {shownCycles.map((c, i) => <Bar isAnimationActive={false} key={c.cycle} dataKey={c.cycle} fill={CYCLE_RAMP[CYCLE_RAMP.length - shownCycles.length + i]} radius={[0, 4, 4, 0]} />)}
                </BarChart>
              </ResponsiveContainer>
            </Panel>
            <div className="grid lg:grid-cols-2 gap-4">
              <Panel title="Share of the register by department" sub="Click a department to open its risks.">
                <Donut data={byDeptNow.map((d) => ({ name: d.name, value: d.value, color: d.fill }))} unit="risks" size={208} legend="side" share animate={false} onSelect={(name) => goRegister({ dept: name })} />
              </Panel>
              <Panel title="Risks by category" sub="Grouped by the first level of the category list. Click a bar to open them.">
                <ResponsiveContainer width="100%" height={Math.max(200, byCat.length * 38 + 20)}>
                  <BarChart data={byCat} layout="vertical" margin={{ top: 0, right: 30, left: 4, bottom: 0 }} barSize={18}>
                    <CartesianGrid stroke={chart.grid} horizontal={false} />
                    <XAxis type="number" {...axis} allowDecimals={false} />
                    <YAxis type="category" dataKey="name" {...axis} width={140} />
                    <Tooltip {...tip} />
                    <Bar isAnimationActive={false} dataKey="count" name="Risks" radius={[0, 4, 4, 0]} className="cursor-pointer" onClick={(d: unknown) => goRegister({ category: (d as { name: string }).name })}>
                      {byCat.map((c) => <Cell key={c.name} fill={grad(CATEGORY_GROUP_COLOR[c.name] ?? SERIES[0], "h")} />)}
                      <LabelList dataKey="count" position="right" fill="#414b66" fontSize={11} />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </Panel>
            </div>
          </>
        );
      })()}
    </div>
  );
};
