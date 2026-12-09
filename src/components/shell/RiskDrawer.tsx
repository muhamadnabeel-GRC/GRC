"use client";
import type { ReactNode } from "react";
import { AlertTriangle, GitMerge, Gauge, ShieldCheck, Users, Wrench, X } from "lucide-react";
import { RiskLinkagePanel } from "@/components/linkage/RiskLinkagePanel";
import { InfoTip } from "@/components/ui/InfoTip";
import { Dot, Pill } from "@/components/ui/Pill";
import { TierBadge } from "@/components/ui/TierBadge";
import type { GlossaryKey } from "@/lib/glossary";
import { riskLinkage } from "@/lib/linkage";
import { controlAdequacyLabel, controlIsAdequate, impactLabel, likelihoodLabel, treatmentMandatory } from "@/lib/methodology";
import { registerRow } from "@/lib/riskRegister";
import { useLinkageContext } from "@/store/useLinkage";
import { LIFE_COLORS, RATE_COLORS, RES_COLORS } from "@/styles/theme";
import type { Asset, Risk } from "@/types/domain";

interface RiskDrawerProps {
  risk: Risk | null;
  risks: Risk[];
  onClose: () => void;
  openAsset: (a: Asset) => void;
}

const Section = ({ n, title, hint, tip, color, icon, children }: { n: number; title: string; hint: string; tip?: GlossaryKey; color: string; icon: ReactNode; children: ReactNode }) => (
  <section className="mt-4 rounded-2xl border border-white/[0.06] bg-white/[0.02] p-4">
    <div className="flex items-start gap-3">
      <span className="w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0" style={{ background: `${color}22`, color }}>
        {n}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span style={{ color }}>{icon}</span>
          <h4 className="text-sm font-semibold text-slate-100">{title}</h4>
          {tip && <InfoTip k={tip} />}
        </div>
        <p className="text-xs text-slate-500 mt-0.5">{hint}</p>
      </div>
    </div>
    <div className="mt-3">{children}</div>
  </section>
);

/* ════════════════════════ RISK DRAWER — one risk, everything it is linked to ════════════════════════ */
export const RiskDrawer = ({ risk: selected, risks, onClose, openAsset }: RiskDrawerProps) => {
  const ctx = useLinkageContext(risks);
  const risk = selected ? (risks.find((r) => r.id === selected.id) ?? selected) : null;
  if (!risk) return null;

  const row = registerRow(risk);
  const res = row.residual;
  const linkage = riskLinkage(risk, ctx);
  const people: [string, string][] = [
    ["Risk owner", risk.owner],
    ["Control owner", risk.controlOwner],
    ["Mitigation owner", risk.mitOwner],
    ["Department", risk.dept],
    ["Section", row.section],
    ["Process", risk.process],
    ["Next review", risk.review],
  ];

  return (
    <div className="fixed inset-0 z-40 flex justify-end" onClick={onClose}>
      <div className="absolute inset-0 bg-black/30" />
      <div className="relative w-full max-w-2xl bg-[#0b1d22] h-full overflow-y-auto shadow-2xl p-6 border-l border-white/5" onClick={(e) => e.stopPropagation()}>
        {/* ── Header ── */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs text-slate-500">
              <span className="font-mono">{risk.id}</span> · <span className="font-mono">{row.ref}</span> · {risk.category}
            </div>
            <h3 className="text-xl font-semibold text-slate-100 mt-1">{risk.title}</h3>
            <div className="flex gap-2 mt-2 flex-wrap items-center">
              <TierBadge tier={risk.tier} />
              <InfoTip k={risk.tier === 1 ? "tier1" : "tier2"} />
              <Pill map={RES_COLORS} label={res} />
              <span className="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium bg-white/5 text-slate-300">
                <Dot color={LIFE_COLORS[risk.lifecycle] || "#94a3b8"} />
                {risk.lifecycle}
              </span>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-200 mt-1" aria-label="Close">
            <X size={18} />
          </button>
        </div>
        <p className="text-sm text-slate-300 mt-4 leading-relaxed">{risk.statement}</p>

        {treatmentMandatory(res) && (
          <div className="mt-4 rounded-xl border border-orange-400/30 bg-orange-500/10 px-3.5 py-2.5 flex gap-2.5">
            <AlertTriangle size={15} className="text-orange-300 flex-shrink-0 mt-0.5" />
            <div className="text-xs text-orange-100">
              <b>Treatment plan required.</b> A “{res}” risk needs a mitigation plan (or documented acceptance) with an owner, target date and approval before it can move to Monitoring.
            </div>
          </div>
        )}

        {/* ── 1 · Assessment ── */}
        <Section n={1} title="How serious is it?" hint="Impact and likelihood give the inherent rating; current controls give the residual level; additional controls give the target." tip="residual" color="#fb923c" icon={<Gauge size={14} />}>
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl border border-white/5 bg-black/20 p-2.5">
              <div className="text-[11px] text-slate-400 flex items-center justify-center gap-1">
                Before controls <InfoTip k="inherent" size={10} />
              </div>
              <div className="text-sm font-semibold mt-1" style={{ color: RATE_COLORS[row.inherent].text }}>
                {row.inherent}
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5">
                Impact {risk.I} {impactLabel(risk.I)} · Likelihood {risk.L} {likelihoodLabel(risk.L)}
              </div>
            </div>
            <div className="rounded-xl p-2.5" style={{ background: RES_COLORS[res].bg }}>
              <div className="text-[11px]" style={{ color: RES_COLORS[res].text }}>
                After current controls
              </div>
              <div className="text-sm font-semibold mt-1" style={{ color: RES_COLORS[res].text }}>
                {res}
              </div>
              <div className="text-[10px] mt-0.5 opacity-80" style={{ color: RES_COLORS[res].text }}>
                {row.hasControls ? `Controls: ${row.adequacy}` : "No controls recorded"}
              </div>
            </div>
            <div className="rounded-xl p-2.5" style={{ background: row.awaiting ? "rgba(148,163,184,0.10)" : RES_COLORS[row.final].bg }}>
              <div className="text-[11px]" style={{ color: row.awaiting ? "#94a3b8" : RES_COLORS[row.final].text }}>
                Target after treatment
              </div>
              <div className="text-sm font-semibold mt-1" style={{ color: row.awaiting ? "#cbd5e1" : RES_COLORS[row.final].text }}>
                {row.awaiting ? "Awaiting assessment" : row.final}
              </div>
              <div className="text-[10px] mt-0.5 opacity-80" style={{ color: row.awaiting ? "#94a3b8" : RES_COLORS[row.final].text }}>
                Treatment: {risk.treatment}
              </div>
            </div>
          </div>
          {row.controls.length > 0 && (
            <div className="mt-3 space-y-1">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 flex items-center gap-1">
                <ShieldCheck size={11} /> Current controls
              </div>
              {row.controls.map((c) => (
                <div key={c.ref} className="flex items-center justify-between gap-2 text-xs rounded-lg bg-black/20 px-3 py-1.5">
                  <span className="text-slate-200 truncate">
                    <span className="font-mono text-slate-500 mr-2">{c.ref}</span>
                    {c.name}
                  </span>
                  <span className={`flex-shrink-0 font-medium ${c.rating >= 7 ? "text-rose-300" : controlIsAdequate(c.rating) ? "text-emerald-300" : "text-amber-300"}`}>{controlAdequacyLabel(c.rating)}</span>
                </div>
              ))}
            </div>
          )}
          {row.treatments.length > 0 && (
            <div className="mt-3 space-y-1">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 flex items-center gap-1">
                <Wrench size={11} /> Additional controls (treatment)
              </div>
              {row.treatments.map((t) => (
                <div key={t.ref} className="flex items-center justify-between gap-2 text-xs rounded-lg bg-black/20 px-3 py-1.5">
                  <span className="text-slate-200 truncate">
                    <span className="font-mono text-slate-500 mr-2">{t.ref}</span>
                    {t.name}
                  </span>
                  <span className="flex-shrink-0 text-slate-400">
                    {t.status} · {t.completion}% · due {t.end || "—"}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Section>

        {/* ── 2 · Ownership ── */}
        <Section n={2} title="Who is responsible" hint="The people accountable for the risk, its controls and its treatment." color="#2dd4bf" icon={<Users size={14} />}>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {people.map(([k, v]) => (
              <div key={k} className="rounded-lg bg-black/20 px-3 py-2">
                <div className="text-[11px] text-slate-500">{k}</div>
                <div className="text-sm text-slate-100 truncate">{v}</div>
              </div>
            ))}
          </div>
        </Section>

        {/* ── 3 · Linkage ── */}
        <Section n={3} title="What it is linked to" hint="The assets this risk could hit, the processes that would stop, and how we would recover." tip="reaches" color="#a78bfa" icon={<GitMerge size={14} />}>
          <RiskLinkagePanel linkage={linkage} ctx={ctx} onOpenAsset={openAsset} stacked />
        </Section>

        <div className="mt-5 text-xs text-slate-500 border-t border-white/5 pt-3">Changes to this record are kept in the Activity Log.</div>
      </div>
    </div>
  );
};
