"use client";
import { Fragment, useMemo, useState } from "react";
import { Activity, ChevronDown, ChevronRight, GitMerge, Lock, ShieldAlert, Wrench } from "lucide-react";
import { DomainChips } from "@/components/linkage/DomainChips";
import { FindingRow, RiskLinkagePanel } from "@/components/linkage/RiskLinkagePanel";
import { Card } from "@/components/ui/Card";
import { Pill } from "@/components/ui/Pill";
import { ScoreTile } from "@/components/ui/ScoreTile";
import { allFindings, assetFindings, floorViolations, riskLinkage, type LinkageContext } from "@/lib/linkage";
import { rtoPriority, tfLabel } from "@/lib/methodology";
import { useGrc } from "@/store/grc";
import { RES_COLORS } from "@/styles/theme";
import type { Asset, Risk } from "@/types/domain";

interface IntegratedRiskTabProps {
  risks: Risk[];
  ctx: LinkageContext;
  openRisk: (r: Risk) => void;
  openAsset: (a: Asset) => void;
}

const RES_ORDER = ["Active Management", "Continuous Review", "Periodic Monitoring", "No Major Concern"];

/**
 * Dashboard › Integrated Risk — how each enterprise risk reaches the ISMS and BCMS,
 * and the cross-system gaps that need attention.
 */
export const IntegratedRiskTab = ({ risks, ctx, openRisk, openAsset }: IntegratedRiskTabProps) => {
  const overrides = useGrc((s) => s.overrides);
  const [open, setOpen] = useState<string | null>(null);
  const [onlyLinked, setOnlyLinked] = useState(true);

  const rows = useMemo(
    () =>
      risks
        .map((r) => riskLinkage(r, ctx))
        .sort((a, b) => b.domains.length - a.domains.length || RES_ORDER.indexOf(a.residual) - RES_ORDER.indexOf(b.residual) || b.findings.length - a.findings.length),
    [risks, ctx],
  );
  const shown = onlyLinked ? rows.filter((l) => l.domains.length > 1) : rows;

  const riskIds = new Set(risks.map((r) => r.id));
  const findings = allFindings(ctx).filter((f) => !f.riskId || riskIds.has(f.riskId));
  const high = findings.filter((f) => f.severity === "high").length;
  const fullyLinked = rows.filter((l) => l.domains.length === 3).length;
  const exposedAssets = new Set(rows.flatMap((l) => l.assets.filter((a) => a.crit === "Critical" || l.criticalProcesses.length).map((a) => a.id)));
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
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <ScoreTile label="Risks across ERM·ISMS·BCMS" value={`${fullyLinked}/${rows.length}`} pct={rows.length ? (fullyLinked / rows.length) * 100 : 0} icon={GitMerge} />
        <ScoreTile label="Critical assets exposed" value={exposedAssets.size} pct={ctx.assets.length ? (exposedAssets.size / ctx.assets.length) * 100 : 0} tone="#a78bfa" icon={Lock} delay={80} />
        <ScoreTile label="Critical processes at risk" value={exposedProcs.size} pct={(exposedProcs.size / Math.max(1, ctx.processes.filter((p) => p.critical).length)) * 100} tone="#22d3ee" icon={Activity} delay={160} />
        <ScoreTile label="High integrated findings" value={high} sub={`${findings.length} in total`} pct={findings.length ? (high / findings.length) * 100 : 0} tone="#f87171" icon={Wrench} delay={240} />
        <ScoreTile label="Rating overrides logged" value={overrides.length} sub={`${watchlist.length} asset(s) below minimum`} pct={watchlist.length ? 100 : 0} tone="#fbbf24" icon={ShieldAlert} delay={320} />
      </div>

      <Card className="overflow-hidden">
        <div className="flex items-center gap-3 px-4 py-3 border-b border-white/5">
          <div className="text-sm font-semibold text-slate-100">Risk linkage register</div>
          <div className="text-xs text-slate-500">Expand a risk to follow its chain</div>
          <label className="ml-auto flex items-center gap-1.5 text-xs text-slate-400 cursor-pointer">
            <input type="checkbox" checked={onlyLinked} onChange={(e) => setOnlyLinked(e.target.checked)} className="accent-teal-500" />
            Only risks reaching ISMS or BCMS
          </label>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-slate-400 uppercase tracking-wide">
                {["", "Risk", "Residual", "Reaches", "Assets", "Critical processes", "Plans", "Findings"].map((h) => (
                  <th key={h} className="px-4 py-2.5 font-medium whitespace-nowrap">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shown.map((l) => {
                const isOpen = open === l.risk.id;
                const fastest = l.criticalProcesses[0];
                const tier = fastest ? rtoPriority(fastest.rto) : null;
                const covered = l.criticalProcesses.filter((p) => l.bcps.some((b) => (b.covers || []).includes(p.id))).length;
                const hi = l.findings.filter((f) => f.severity === "high").length;
                return (
                  <Fragment key={l.risk.id}>
                    <tr onClick={() => setOpen(isOpen ? null : l.risk.id)} className={`border-t border-white/5 cursor-pointer transition-colors ${isOpen ? "bg-teal-500/10" : "hover:bg-white/[0.03]"}`}>
                      <td className="pl-4 py-3 text-slate-400 w-6">{isOpen ? <ChevronDown size={15} /> : <ChevronRight size={15} />}</td>
                      <td className="px-4 py-3 max-w-sm">
                        <div className="font-mono text-[10px] text-slate-500">{l.risk.id} · {l.risk.dept}</div>
                        <div className="text-slate-100 font-medium truncate">{l.risk.title}</div>
                      </td>
                      <td className="px-4 py-3">
                        <Pill map={RES_COLORS} label={l.residual} />
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <DomainChips domains={l.domains} expected={l.expected} size="sm" />
                      </td>
                      <td className="px-4 py-3 text-slate-300">{l.assets.length || "—"}</td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {fastest && tier ? (
                          <span className="text-slate-300">
                            {l.criticalProcesses.length}{" "}
                            <span className="text-[10px] rounded-full px-1.5 py-0.5 font-semibold ml-1" style={{ color: tier.c, background: `${tier.c}22` }}>
                              {tier.t} {tfLabel(fastest.rto)}
                            </span>
                          </span>
                        ) : (
                          <span className="text-slate-500">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs whitespace-nowrap">
                        {l.criticalProcesses.length ? <span className={covered < l.criticalProcesses.length ? "text-amber-300" : "text-emerald-300"}>{covered}/{l.criticalProcesses.length} covered</span> : <span className="text-slate-500">—</span>}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {l.findings.length ? (
                          <span className="inline-flex gap-1">
                            {hi > 0 && <span className="text-[11px] rounded-full px-1.5 py-0.5 bg-rose-500/15 text-rose-300 font-semibold">{hi} high</span>}
                            {l.findings.length - hi > 0 && <span className="text-[11px] rounded-full px-1.5 py-0.5 bg-amber-500/10 text-amber-300">{l.findings.length - hi} other</span>}
                          </span>
                        ) : (
                          <span className="text-xs text-emerald-300">None</span>
                        )}
                      </td>
                    </tr>
                    {isOpen && (
                      <tr className="bg-black/20">
                        <td colSpan={8} className="px-4 py-4">
                          <RiskLinkagePanel linkage={l} ctx={ctx} onOpenAsset={openAsset} onOpenRisk={() => openRisk(l.risk)} />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
              {!shown.length && (
                <tr>
                  <td colSpan={8} className="px-4 py-6 text-sm text-slate-500">
                    No risks in this scope reach the ISMS or BCMS yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {watchlist.length > 0 && (
        <Card className="p-5">
          <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-100 mb-1">
            <ShieldAlert size={15} className="text-amber-300" /> Asset integrity watchlist
          </div>
          <p className="text-xs text-slate-500 mb-3">Assets rated below the minimum their linked critical processes and risks require. Open one to correct the rating or review the logged override.</p>
          <div className="space-y-2">
            {watchlist.flatMap((a) =>
              assetFindings(a, ctx)
                .filter((f) => f.kind === "under-rated-asset" || f.kind === "override-in-place")
                .map((f) => <FindingRow key={f.id} f={f} owner={a.owner} onOpenAsset={openAsset} ctx={ctx} />),
            )}
          </div>
        </Card>
      )}
    </div>
  );
};
