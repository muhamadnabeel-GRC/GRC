"use client";
import { Fragment, type ReactNode } from "react";
import { Activity, AlertTriangle, ArrowDown, ArrowRight, CheckCircle2, Database, FileWarning, Lock, Plus, Shield, ShieldAlert, Wrench } from "lucide-react";
import { DomainChips, DOMAIN_META } from "@/components/linkage/DomainChips";
import { Pill } from "@/components/ui/Pill";
import { assetProcesses, floorViolations, type IntegrationFinding, type LinkageContext, type RiskLinkage } from "@/lib/linkage";
import { inherentRating, rtoPriority, tfLabel } from "@/lib/methodology";
import { toast } from "@/lib/toast";
import { nextActionId, useGrc } from "@/store/grc";
import { RATE_COLORS, RES_COLORS } from "@/styles/theme";
import type { Asset, AssetRatingField } from "@/types/domain";

interface RiskLinkagePanelProps {
  linkage: RiskLinkage;
  ctx: LinkageContext;
  onOpenAsset?: (a: Asset) => void;
  onOpenRisk?: () => void;
  /** Single-column layout for drawers and narrow spaces. */
  stacked?: boolean;
}

const SEV = {
  high: { color: "#f87171", bg: "rgba(248,113,113,0.10)", label: "High" },
  med: { color: "#fb923c", bg: "rgba(251,146,60,0.08)", label: "Medium" },
  low: { color: "#94a3b8", bg: "rgba(148,163,184,0.06)", label: "Info" },
} as const;

const Column = ({ title, icon: Icon, color, count, children }: { title: string; icon: typeof Shield; color: string; count?: number; children: ReactNode }) => (
  <div className="min-w-0 rounded-xl p-3 bg-black/15 border border-white/5">
    <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide mb-2.5" style={{ color }}>
      <Icon size={12} />
      {title}
      {count != null && <span className="ml-auto text-slate-500 font-medium normal-case tracking-normal">{count}</span>}
    </div>
    <div className="space-y-2">{children}</div>
  </div>
);

const Empty = ({ children }: { children: ReactNode }) => <div className="text-xs text-slate-500 italic px-1 py-2">{children}</div>;

const CiaChip = ({ k, v, below }: { k: string; v: number; below?: boolean }) => (
  <span
    title={below ? "Below the minimum its links require" : undefined}
    className={`inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${below ? "bg-rose-500/15 text-rose-300 ring-1 ring-rose-400/60" : "bg-white/5 text-slate-300"}`}
  >
    {k}
    <span className="text-slate-100">{v}</span>
  </span>
);

/** Shared "raise a corrective action from a finding" behaviour. */
export const useRaiseAction = () => {
  const actions = useGrc((s) => s.actions);
  const raise = (f: IntegrationFinding, owner: string) => {
    const { addAction, log } = useGrc.getState();
    const id = nextActionId(useGrc.getState().actions);
    const target = new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10);
    addAction({
      id,
      source: "Integration Finding",
      desc: f.recommendation,
      risk: f.riskId ?? null,
      owner,
      target,
      priority: f.severity === "high" ? "High" : "Medium",
      status: "Open",
      clause: f.standard ?? "",
      note: `${f.title} — ${f.detail}`,
      findingId: f.id,
    });
    log({ action: "raised", object: id, module: "Corrective Actions", category: "Record created", detail: `Raised from integration finding: ${f.title}` });
    toast(`${id} raised in Corrective Actions`, "success");
  };
  const raisedFor = (f: IntegrationFinding) => actions.find((a) => a.findingId === f.id);
  return { raise, raisedFor };
};

export const FindingRow = ({ f, owner, onOpenAsset, ctx }: { f: IntegrationFinding; owner: string; onOpenAsset?: (a: Asset) => void; ctx: LinkageContext }) => {
  const { raise, raisedFor } = useRaiseAction();
  const s = SEV[f.severity];
  const existing = raisedFor(f);
  const asset = f.assetId ? ctx.assets.find((a) => a.id === f.assetId) : undefined;
  return (
    <div className="rounded-xl p-3 flex gap-3" style={{ background: s.bg, borderLeft: `3px solid ${s.color}` }}>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-sm font-medium text-slate-100">{f.title}</span>
          <DomainChips domains={f.domains} size="sm" />
        </div>
        <div className="text-xs text-slate-400 mt-0.5">{f.detail}</div>
        <div className="text-xs text-teal-200/90 mt-1">
          <span className="text-slate-500">Recommended: </span>
          {f.recommendation}
          {f.standard && <span className="text-slate-500"> · {f.standard}</span>}
        </div>
      </div>
      <div className="flex-shrink-0 self-center">
        {f.kind === "under-rated-asset" && asset && onOpenAsset ? (
          <button onClick={() => onOpenAsset(asset)} className="text-xs font-semibold rounded-lg px-2.5 py-1.5 text-amber-200 border border-amber-500/40 hover:bg-amber-500/10 whitespace-nowrap">
            Review rating
          </button>
        ) : f.kind === "override-in-place" ? null : existing ? (
          <span className="text-xs text-emerald-300 flex items-center gap-1 whitespace-nowrap">
            <CheckCircle2 size={12} /> {existing.id} raised
          </span>
        ) : (
          <button onClick={() => raise(f, owner)} className="text-xs font-semibold rounded-lg px-2.5 py-1.5 text-teal-200 border border-teal-500/40 hover:bg-teal-500/10 flex items-center gap-1 whitespace-nowrap">
            <Plus size={12} /> Raise action
          </button>
        )}
      </div>
    </div>
  );
};

/**
 * One risk, followed through every management system it touches:
 * enterprise risk → information assets (ISMS) → critical processes (BIA) → continuity plans,
 * with the integration findings that only appear when the registers are read together.
 */
export const RiskLinkagePanel = ({ linkage: l, ctx, onOpenAsset, onOpenRisk, stacked }: RiskLinkagePanelProps) => {
  const score = l.risk.L + l.risk.I;
  const fastest = l.criticalProcesses[0];
  const tier = fastest ? rtoPriority(fastest.rto) : null;
  const uncovered = l.criticalProcesses.filter((p) => !l.bcps.some((b) => (b.covers || []).includes(p.id)));
  const Arrow = stacked ? ArrowDown : ArrowRight;
  const sep = (
    <div className={`flex items-center justify-center text-slate-600 ${stacked ? "py-0.5" : "pt-8"}`}>
      <Arrow size={16} />
    </div>
  );

  const columns: ReactNode[] = [
    <Column key="erm" title="Enterprise risk" icon={Shield} color={DOMAIN_META.ERM.color}>
      <div className="rounded-lg p-2.5 bg-white/[0.03]">
        <div className="font-mono text-[10px] text-slate-500">{l.risk.id} · {l.risk.category}</div>
        <div className="text-sm text-slate-100 font-medium leading-snug mt-0.5">{l.risk.title}</div>
        <div className="flex flex-wrap gap-1 mt-1.5">
          <Pill map={RATE_COLORS} label={inherentRating(score)} />
          <Pill map={RES_COLORS} label={l.residual} />
        </div>
      </div>
      <div className="text-[11px] text-slate-500 uppercase tracking-wide pt-1">Controls</div>
      {l.controls.length ? (
        l.controls.map((c) => (
          <div key={c.id} className="flex items-center justify-between gap-2 text-xs">
            <span className="text-slate-300 truncate">{c.n}</span>
            <span className={`flex-shrink-0 font-semibold ${c.rating >= 7 ? "text-rose-300" : c.rating >= 5 ? "text-amber-300" : "text-emerald-300"}`}>{c.rating}/10</span>
          </div>
        ))
      ) : (
        <Empty>No controls captured yet</Empty>
      )}
      {(l.kris.length > 0 || l.actions.length > 0 || l.incidents.length > 0) && (
        <div className="flex flex-wrap gap-1 pt-1">
          {l.kris.map((k) => (
            <span key={k.name} title={k.name} className={`text-[10px] rounded-full px-1.5 py-0.5 ${k.status === "Red" ? "bg-rose-500/15 text-rose-300" : k.status === "Amber" ? "bg-amber-500/15 text-amber-300" : "bg-emerald-500/15 text-emerald-300"}`}>
              KRI {k.status}
            </span>
          ))}
          {l.actions.length > 0 && <span className="text-[10px] rounded-full px-1.5 py-0.5 bg-white/5 text-slate-300">{l.actions.length} action{l.actions.length > 1 ? "s" : ""}</span>}
          {l.incidents.length > 0 && <span className="text-[10px] rounded-full px-1.5 py-0.5 bg-amber-500/10 text-amber-300">{l.incidents.length} incident{l.incidents.length > 1 ? "s" : ""}</span>}
        </div>
      )}
    </Column>,

    <Column key="isms" title="Information assets" icon={Lock} color={DOMAIN_META.ISMS.color} count={l.assets.length}>
      {l.assets.length ? (
        l.assets.map((a) => {
          const below = new Set<AssetRatingField>(floorViolations(a, ctx).filter((v) => !v.override).map((v) => v.field));
          const overridden = floorViolations(a, ctx).some((v) => v.override);
          const isr = l.ismsRisks.filter((r) => r.asset === a.name);
          const crit = assetProcesses(a, ctx).filter((p) => p.critical).length;
          return (
            <button key={a.id} onClick={() => onOpenAsset?.(a)} className="w-full text-left rounded-lg p-2.5 bg-white/[0.03] hover:bg-violet-500/10 transition-colors">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm text-slate-100 font-medium truncate flex items-center gap-1.5">
                  <Database size={12} className="text-violet-300 flex-shrink-0" />
                  {a.name}
                </span>
                <span className={`text-[10px] rounded-full px-1.5 py-0.5 font-semibold flex-shrink-0 ${below.has("crit") ? "bg-rose-500/15 text-rose-300 ring-1 ring-rose-400/60" : a.crit === "Critical" ? "bg-rose-500/15 text-rose-300" : "bg-amber-500/15 text-amber-300"}`}>{a.crit}</span>
              </div>
              <div className="flex flex-wrap items-center gap-1 mt-1.5">
                <CiaChip k="C" v={a.C} below={below.has("C")} />
                <CiaChip k="I" v={a.I} below={below.has("I")} />
                <CiaChip k="A" v={a.A} below={below.has("A")} />
                <span className="text-[10px] text-slate-500 ml-1">RTO {a.rto}</span>
              </div>
              <div className="flex flex-wrap gap-1 mt-1.5 text-[10px]">
                {isr.map((r) => (
                  <span key={r.id} className="rounded-full px-1.5 py-0.5 bg-violet-500/10 text-violet-200" title={`${r.threat} · ${r.vuln}`}>
                    {r.id} {r.threat}
                  </span>
                ))}
                {!isr.length && <span className="text-slate-500">No ISMS assessment</span>}
                {crit > 0 && <span className="text-cyan-300">· supports {crit} critical</span>}
              </div>
              {(below.size > 0 || overridden) && (
                <div className={`text-[10px] mt-1.5 flex items-center gap-1 ${below.size ? "text-rose-300" : "text-amber-300"}`}>
                  <ShieldAlert size={10} /> {below.size ? "Rated below its links — review" : "Override logged"}
                </div>
              )}
            </button>
          );
        })
      ) : (
        <Empty>No information assets linked</Empty>
      )}
    </Column>,

    <Column key="bcms" title="Critical processes · BIA" icon={Activity} color={DOMAIN_META.BCMS.color} count={l.processes.length}>
      {l.processes.length ? (
        l.processes.map((p) => {
          const t = rtoPriority(p.rto);
          return (
            <div key={p.id} className={`rounded-lg p-2.5 bg-white/[0.03] ${p.critical ? "" : "opacity-70"}`}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm text-slate-100 font-medium truncate">{p.process}</span>
                {t && (
                  <span className="text-[10px] rounded-full px-1.5 py-0.5 font-semibold flex-shrink-0" style={{ color: t.c, background: `${t.c}22` }}>
                    {t.t} · {tfLabel(p.rto)}
                  </span>
                )}
              </div>
              <div className="text-[10px] text-slate-500 mt-1">
                {p.dept} · {p.critical ? "Critical" : "Non-critical"} · via {p.via.join(", ")}
              </div>
            </div>
          );
        })
      ) : (
        <Empty>No BIA processes linked</Empty>
      )}
    </Column>,

    <Column key="bcp" title="Continuity plans" icon={FileWarning} color="#93c5fd" count={l.bcps.length}>
      {l.bcps.map((b) => (
        <div key={b.id} className="rounded-lg p-2.5 bg-white/[0.03]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm text-slate-100 font-medium">{b.id}</span>
            <span className={`text-[10px] rounded-full px-1.5 py-0.5 ${b.status === "Approved" ? "bg-emerald-500/15 text-emerald-300" : "bg-amber-500/15 text-amber-300"}`}>{b.status}</span>
          </div>
          <div className="text-[10px] text-slate-500 mt-1">
            {b.process} · {b.lastTest ? `tested ${b.lastTest}` : "never tested"}
          </div>
        </div>
      ))}
      {uncovered.map((p) => (
        <div key={p.id} className="rounded-lg p-2.5 border border-dashed border-rose-400/40">
          <div className="text-xs text-rose-300 font-medium flex items-center gap-1">
            <AlertTriangle size={11} /> No plan
          </div>
          <div className="text-[10px] text-slate-500 mt-0.5">{p.process}</div>
        </div>
      ))}
      {!l.bcps.length && !uncovered.length && <Empty>No continuity plan in scope</Empty>}
    </Column>,
  ];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <DomainChips domains={l.domains} expected={l.expected} />
        <span className="text-xs text-slate-400">
          {l.assets.length} asset{l.assets.length === 1 ? "" : "s"} · {l.processes.length} process{l.processes.length === 1 ? "" : "es"}
          {l.criticalProcesses.length > 0 && ` (${l.criticalProcesses.length} critical)`} · {l.bcps.length} plan{l.bcps.length === 1 ? "" : "s"}
        </span>
        {onOpenRisk && (
          <button onClick={onOpenRisk} className="ml-auto text-xs text-teal-300 font-semibold hover:underline">
            Open full record ↗
          </button>
        )}
      </div>

      {fastest && tier && (
        <div className="rounded-xl px-3 py-2 text-xs text-slate-300 bg-cyan-500/5 border border-cyan-400/15">
          <span className="text-cyan-300 font-semibold">Continuity exposure: </span>
          if this risk materialises it can disrupt {l.criticalProcesses.length} critical process{l.criticalProcesses.length === 1 ? "" : "es"}; the most urgent, “{fastest.process}”, must recover within{" "}
          <span style={{ color: tier.c }} className="font-semibold">
            {tfLabel(fastest.rto)} ({tier.t})
          </span>
          .
        </div>
      )}

      <div className={stacked ? "flex flex-col" : "grid gap-1 grid-cols-1 lg:grid-cols-[minmax(0,1fr)_20px_minmax(0,1fr)_20px_minmax(0,1fr)_20px_minmax(0,1fr)]"}>
        {columns.map((c, i) => (
          <Fragment key={i}>
            {i > 0 && sep}
            {c}
          </Fragment>
        ))}
      </div>

      <div>
        <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400 mb-2">
          <Wrench size={12} /> Integrated findings
          <span className="text-slate-500 font-medium normal-case tracking-normal">· {l.findings.length ? `${l.findings.length} to address` : "none"}</span>
        </div>
        {l.findings.length ? (
          <div className="space-y-2">
            {l.findings.map((f) => (
              <FindingRow key={f.id} f={f} owner={l.risk.mitOwner || l.risk.owner} onOpenAsset={onOpenAsset} ctx={ctx} />
            ))}
          </div>
        ) : (
          <div className="text-xs text-emerald-300 flex items-center gap-1.5">
            <CheckCircle2 size={12} /> No cross-system gaps found for this risk.
          </div>
        )}
      </div>
    </div>
  );
};
