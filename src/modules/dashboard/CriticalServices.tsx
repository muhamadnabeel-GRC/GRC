"use client";
import { useState } from "react";
import { Activity, AlertTriangle, CheckCircle2, Database, ShieldAlert } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { InfoTip } from "@/components/ui/InfoTip";
import { CiaChips } from "@/components/ui/ScoreChip";
import { assetProcesses, floorViolations, parseHours, processAssets, processPlans, processRisks, type LinkageContext } from "@/lib/linkage";
import { riskResidual, rtoPriority, tfLabel } from "@/lib/methodology";
import { RES_COLORS } from "@/styles/theme";
import type { Asset, Risk } from "@/types/domain";

interface CriticalServicesProps {
  ctx: LinkageContext;
  /** Limit to one department; null shows the whole organization. */
  dept: string | null;
  openRisk: (r: Risk) => void;
  openAsset: (a: Asset) => void;
  navigate: (to: { module: string; tab?: string }) => void;
}

/**
 * Dashboard › the organization's critical services (from the BIA) and the
 * critical systems they run on — with recovery time, threats and plan status.
 */
export const CriticalServices = ({ ctx, dept, openRisk, openAsset, navigate }: CriticalServicesProps) => {
  const [view, setView] = useState<"services" | "systems">("services");
  const services = ctx.processes.filter((p) => p.critical && (!dept || p.dept === dept)).sort((a, b) => a.rto - b.rto);
  const systems = ctx.assets
    .filter((a) => (a.crit === "Critical" || assetProcesses(a, ctx).some((p) => p.critical)) && (!dept || a.dept === dept || assetProcesses(a, ctx).some((p) => p.dept === dept)))
    .sort((a, b) => (parseHours(a.rto) ?? 999) - (parseHours(b.rto) ?? 999));
  const noPlan = services.filter((p) => !processPlans(p.id, ctx).length).length;

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-center gap-3 px-5 py-3.5 border-b border-white/5">
        <Activity size={16} className="text-cyan-300" />
        <div>
          <div className="text-sm font-semibold text-slate-100">Critical services & systems</div>
          <div className="text-xs text-slate-500">What the organization cannot be without, and how fast each must be back.</div>
        </div>
        <div className="ml-auto inline-flex rounded-xl bg-black/20 p-1" role="group" aria-label="Show services or systems">
          {(
            [
              ["services", `Services (${services.length})`],
              ["systems", `Systems (${systems.length})`],
            ] as const
          ).map(([v, l]) => (
            <button key={v} onClick={() => setView(v)} className={`text-xs rounded-lg px-3 py-1.5 font-medium transition-colors ${view === v ? "bg-teal-500/20 text-teal-200" : "text-slate-400 hover:text-slate-200"}`}>
              {l}
            </button>
          ))}
        </div>
      </div>

      {view === "services" ? (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-slate-400 uppercase tracking-wide">
                <th className="px-5 py-2.5 font-medium">Critical service</th>
                <th className="px-4 py-2.5 font-medium whitespace-nowrap">
                  <span className="inline-flex items-center gap-1">
                    Must be back within <InfoTip k="rto" size={11} />
                  </span>
                </th>
                <th className="px-4 py-2.5 font-medium">Runs on</th>
                <th className="px-4 py-2.5 font-medium">Threatened by</th>
                <th className="px-4 py-2.5 font-medium whitespace-nowrap">Recovery plan</th>
              </tr>
            </thead>
            <tbody>
              {services.map((p) => {
                const tier = rtoPriority(p.rto);
                const assets = processAssets(p.id, ctx);
                const risks = processRisks(p.id, ctx);
                const plans = processPlans(p.id, ctx);
                const tested = plans.some((b) => b.lastTest);
                return (
                  <tr key={p.id} className="border-t border-white/5">
                    <td className="px-5 py-3">
                      <button onClick={() => navigate({ module: "Business Continuity", tab: "Critical Processes" })} className="text-left hover:text-teal-200">
                        <div className="text-slate-100 font-medium">{p.process}</div>
                        <div className="text-xs text-slate-500">
                          {p.dept} · {p.owner}
                        </div>
                      </button>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className="text-sm font-semibold" style={{ color: tier?.c }}>
                        {tfLabel(p.rto)}
                      </span>
                      {tier && (
                        <span className="ml-2 text-[10px] rounded-full px-1.5 py-0.5 font-semibold" style={{ color: tier.c, background: `${tier.c}22` }}>
                          {tier.t}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {assets.map((a) => {
                          const slow = (parseHours(a.rto) ?? 0) > p.rto;
                          return (
                            <button
                              key={a.id}
                              onClick={() => openAsset(a)}
                              title={slow ? `Recovers in ${a.rto} — slower than this service needs` : `Recovers in ${a.rto}`}
                              className={`text-[11px] rounded-full px-2 py-0.5 inline-flex items-center gap-1 hover:opacity-80 ${slow ? "bg-rose-500/15 text-rose-300" : "bg-violet-500/10 text-violet-200"}`}
                            >
                              {slow && <AlertTriangle size={10} />}
                              {a.name}
                            </button>
                          );
                        })}
                        {!assets.length && <span className="text-xs text-slate-500">No system linked</span>}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {risks.map((r) => {
                          const res = riskResidual(r);
                          return (
                            <button key={r.id} onClick={() => openRisk(r)} title={`${r.title} · ${res}`} className="text-[11px] rounded-full px-2 py-0.5 font-medium hover:opacity-80" style={{ background: RES_COLORS[res].bg, color: RES_COLORS[res].text }}>
                              {r.id}
                            </button>
                          );
                        })}
                        {!risks.length && <span className="text-xs text-slate-500">—</span>}
                      </div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-xs">
                      {!plans.length ? (
                        <span className="text-rose-300 inline-flex items-center gap-1 font-medium">
                          <AlertTriangle size={12} /> No plan
                        </span>
                      ) : tested ? (
                        <span className="text-emerald-300 inline-flex items-center gap-1">
                          <CheckCircle2 size={12} /> {plans[0].status} · tested
                        </span>
                      ) : (
                        <span className="text-amber-300 inline-flex items-center gap-1">
                          <AlertTriangle size={12} /> {plans[0].status} · never tested
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
              {!services.length && (
                <tr>
                  <td colSpan={5} className="px-5 py-6 text-sm text-slate-500">
                    No critical services identified yet. They come from the Business Impact Analysis.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          {noPlan > 0 && (
            <div className="px-5 py-2.5 text-xs text-rose-200 bg-rose-500/[0.06] border-t border-white/5">
              {noPlan} critical service{noPlan > 1 ? "s have" : " has"} no recovery plan yet.
            </div>
          )}
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3 p-4">
          {systems.map((a) => {
            const procs = assetProcesses(a, ctx).filter((p) => p.critical);
            const below = floorViolations(a, ctx).some((v) => !v.override);
            return (
              <button key={a.id} onClick={() => openAsset(a)} className="text-left rounded-xl border border-white/[0.06] bg-black/15 p-3.5 hover:border-violet-400/40 transition-colors">
                <div className="flex items-center gap-2">
                  <Database size={14} className="text-violet-300 flex-shrink-0" />
                  <span className="text-sm font-semibold text-slate-100 truncate">{a.name}</span>
                  {below && (
                    <span title="Rated below its minimum" className="text-rose-300">
                      <ShieldAlert size={13} />
                    </span>
                  )}
                  <span className={`ml-auto text-[10px] rounded-full px-1.5 py-0.5 font-semibold ${a.crit === "Critical" ? "bg-rose-500/15 text-rose-300" : "bg-amber-500/15 text-amber-300"}`}>{a.crit}</span>
                </div>
                <div className="text-xs text-slate-500 mt-0.5">
                  {a.type} · {a.dept}
                </div>
                <div className="flex items-end justify-between mt-3">
                  <CiaChips C={a.C} I={a.I} A={a.A} size="sm" />
                  <div className="text-right text-xs">
                    <div className="text-slate-300">Recovers in {a.rto}</div>
                    <div className="text-slate-500">
                      supports {procs.length} critical service{procs.length === 1 ? "" : "s"}
                    </div>
                  </div>
                </div>
              </button>
            );
          })}
          {!systems.length && <div className="text-sm text-slate-500 p-2">No critical systems registered yet.</div>}
        </div>
      )}
    </Card>
  );
};
