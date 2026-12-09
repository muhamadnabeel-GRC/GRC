"use client";
import { Fragment, useState, type ReactNode } from "react";
import { Activity, AlertTriangle, ArrowDown, ArrowRight, CheckCircle2, Database, FileWarning, Lock, Plus, ShieldAlert, Wrench } from "lucide-react";
import { DomainChips, DOMAIN_META } from "@/components/linkage/DomainChips";
import { InfoTip } from "@/components/ui/InfoTip";
import type { GlossaryKey } from "@/lib/glossary";
import { assetProcesses, floorViolations, type IntegrationFinding, type LinkageContext, type RiskLinkage } from "@/lib/linkage";
import { residualClass, rtoPriority, tfLabel } from "@/lib/methodology";
import { toast } from "@/lib/toast";
import { nextActionId, useGrc } from "@/store/grc";
import { RES_COLORS } from "@/styles/theme";
import type { Asset } from "@/types/domain";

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

const Column = ({ title, hint, tip, icon: Icon, color, count, children }: { title: string; hint: string; tip?: GlossaryKey; icon: typeof Lock; color: string; count?: number; children: ReactNode }) => (
  <div className="min-w-0 rounded-xl p-3 bg-black/15 border border-white/5">
    <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide" style={{ color }}>
      <Icon size={12} />
      {title}
      {tip && <InfoTip k={tip} size={11} />}
      {count != null && <span className="ml-auto text-slate-500 font-medium normal-case tracking-normal">{count}</span>}
    </div>
    <div className="text-[11px] text-slate-500 mb-2.5 mt-0.5">{hint}</div>
    <div className="space-y-2">{children}</div>
  </div>
);

const Empty = ({ children }: { children: ReactNode }) => <div className="text-xs text-slate-500 italic px-1 py-2">{children}</div>;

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
        <div className="text-sm font-medium text-slate-100">{f.title}</div>
        <div className="text-xs text-slate-400 mt-0.5">{f.detail}</div>
        <div className="text-xs text-teal-200/90 mt-1" title={f.standard}>
          <span className="text-slate-500">What to do: </span>
          {f.recommendation}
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

/** Compact list of findings: the most serious first, the rest behind "Show more". */
export const FindingList = ({ findings, owner, onOpenAsset, ctx, initial = 3 }: { findings: IntegrationFinding[]; owner: string; onOpenAsset?: (a: Asset) => void; ctx: LinkageContext; initial?: number }) => {
  const [all, setAll] = useState(false);
  const shown = all ? findings : findings.slice(0, initial);
  return (
    <div className="space-y-2">
      {shown.map((f) => (
        <FindingRow key={f.id} f={f} owner={owner} onOpenAsset={onOpenAsset} ctx={ctx} />
      ))}
      {findings.length > initial && (
        <button onClick={() => setAll((v) => !v)} className="text-xs text-teal-300 font-semibold hover:underline">
          {all ? "Show fewer" : `Show ${findings.length - initial} more`}
        </button>
      )}
    </div>
  );
};

/**
 * One risk, followed through every management system it touches:
 * information assets (ISMS) → critical processes (BIA) → continuity plans,
 * with the asset risks that roll up to it and the gaps found across registers.
 */
export const RiskLinkagePanel = ({ linkage: l, ctx, onOpenAsset, onOpenRisk, stacked }: RiskLinkagePanelProps) => {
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
    <Column key="isms" title="Information assets" hint="What this risk could hit" tip="cia" icon={Lock} color={DOMAIN_META.ISMS.color} count={l.assets.length}>
      {l.assets.length ? (
        l.assets.map((a) => {
          const viol = floorViolations(a, ctx);
          const below = viol.some((v) => !v.override);
          const overridden = viol.some((v) => v.override);
          const crit = assetProcesses(a, ctx).filter((p) => p.critical).length;
          return (
            <button key={a.id} onClick={() => onOpenAsset?.(a)} className="w-full text-left rounded-lg p-2.5 bg-white/[0.03] hover:bg-violet-500/10 transition-colors">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm text-slate-100 font-medium truncate flex items-center gap-1.5">
                  <Database size={12} className="text-violet-300 flex-shrink-0" />
                  {a.name}
                </span>
                <span className={`text-[10px] rounded-full px-1.5 py-0.5 font-semibold flex-shrink-0 ${a.crit === "Critical" ? "bg-rose-500/15 text-rose-300" : "bg-amber-500/15 text-amber-300"}`}>{a.crit}</span>
              </div>
              <div className={`text-[11px] mt-1 flex items-center gap-1 ${below ? "text-rose-300" : overridden ? "text-amber-300" : "text-slate-500"}`}>
                {below ? (
                  <>
                    <ShieldAlert size={11} /> Rated below its minimum — review
                  </>
                ) : overridden ? (
                  <>
                    <ShieldAlert size={11} /> Override logged
                  </>
                ) : crit ? (
                  `Supports ${crit} critical process${crit > 1 ? "es" : ""}`
                ) : (
                  "No critical process depends on it"
                )}
              </div>
            </button>
          );
        })
      ) : (
        <Empty>No information assets linked</Empty>
      )}
    </Column>,

    <Column key="bcms" title="Critical processes" hint="What would stop working (BIA)" tip="rto" icon={Activity} color={DOMAIN_META.BCMS.color} count={l.processes.length}>
      {l.processes.length ? (
        l.processes.map((p) => {
          const t = rtoPriority(p.rto);
          return (
            <div key={p.id} className={`rounded-lg p-2.5 bg-white/[0.03] ${p.critical ? "" : "opacity-60"}`}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm text-slate-100 font-medium truncate">{p.process}</span>
                {t && (
                  <span className="text-[10px] rounded-full px-1.5 py-0.5 font-semibold flex-shrink-0" style={{ color: t.c, background: `${t.c}22` }} title={`Must recover within ${tfLabel(p.rto)}`}>
                    {t.t} · {tfLabel(p.rto)}
                  </span>
                )}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                {p.dept} · {p.critical ? "Critical" : "Non-critical"}
              </div>
            </div>
          );
        })
      ) : (
        <Empty>No BIA processes linked</Empty>
      )}
    </Column>,

    <Column key="bcp" title="Continuity plans" hint="How we would recover" icon={FileWarning} color="#93c5fd" count={l.bcps.length}>
      {l.bcps.map((b) => (
        <div key={b.id} className="rounded-lg p-2.5 bg-white/[0.03]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm text-slate-100 font-medium truncate">{b.process}</span>
            <span className={`text-[10px] rounded-full px-1.5 py-0.5 flex-shrink-0 ${b.status === "Approved" ? "bg-emerald-500/15 text-emerald-300" : "bg-amber-500/15 text-amber-300"}`}>{b.status}</span>
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {b.id} · {b.lastTest ? `tested ${b.lastTest}` : "never tested"}
          </div>
        </div>
      ))}
      {uncovered.map((p) => (
        <div key={p.id} className="rounded-lg p-2.5 border border-dashed border-rose-400/40">
          <div className="text-xs text-rose-300 font-medium flex items-center gap-1">
            <AlertTriangle size={11} /> No plan
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">{p.process}</div>
        </div>
      ))}
      {!l.bcps.length && !uncovered.length && <Empty>No continuity plan in scope</Empty>}
    </Column>,
  ];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <DomainChips domains={l.domains} expected={l.expected} />
        <InfoTip k="reaches" />
        {onOpenRisk && (
          <button onClick={onOpenRisk} className="ml-auto text-xs text-teal-300 font-semibold hover:underline">
            Open full record ↗
          </button>
        )}
      </div>

      {fastest && tier && (
        <div className="rounded-xl px-3 py-2 text-xs text-slate-300 bg-cyan-500/5 border border-cyan-400/15">
          <span className="text-cyan-300 font-semibold">If this risk happens: </span>
          {l.criticalProcesses.length} critical process{l.criticalProcesses.length === 1 ? "" : "es"} could stop. The most urgent, “{fastest.process}”, must be back within{" "}
          <span style={{ color: tier.c }} className="font-semibold">
            {tfLabel(fastest.rto)}
          </span>
          .
        </div>
      )}

      <div className={stacked ? "flex flex-col" : "grid gap-1 grid-cols-1 lg:grid-cols-[minmax(0,1fr)_20px_minmax(0,1fr)_20px_minmax(0,1fr)]"}>
        {columns.map((c, i) => (
          <Fragment key={i}>
            {i > 0 && sep}
            {c}
          </Fragment>
        ))}
      </div>

      {l.ismsRisks.length > 0 && (
        <div className="rounded-xl border border-violet-400/15 bg-violet-500/[0.04] p-3">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-violet-300">
            <Lock size={12} /> Asset risks rolled up from ISMS <InfoTip k="rollUp" size={11} />
            <span className="ml-auto text-slate-500 font-medium normal-case tracking-normal">{l.ismsRisks.length}</span>
          </div>
          <div className="mt-2 space-y-1.5">
            {l.ismsRisks.map((r) => {
              const res = residualClass(r.inherent, r.ctrl);
              return (
                <div key={r.id} className="flex items-center gap-2 text-xs">
                  <span className="font-mono text-slate-500 w-11 flex-shrink-0">{r.id}</span>
                  <span className="text-slate-200 truncate">
                    {r.threat} <span className="text-slate-500">on {r.asset}</span>
                  </span>
                  <span className="ml-auto flex-shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium" style={{ background: RES_COLORS[res].bg, color: RES_COLORS[res].text }}>
                    {res}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div>
        <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400 mb-2">
          <Wrench size={12} /> Gaps to close <InfoTip k="finding" size={11} />
          <span className="text-slate-500 font-medium normal-case tracking-normal">· {l.findings.length || "none"}</span>
        </div>
        {l.findings.length ? (
          <FindingList findings={l.findings} owner={l.risk.mitOwner || l.risk.owner} onOpenAsset={onOpenAsset} ctx={ctx} />
        ) : (
          <div className="text-xs text-emerald-300 flex items-center gap-1.5">
            <CheckCircle2 size={12} /> No cross-system gaps found for this risk.
          </div>
        )}
      </div>
    </div>
  );
};
