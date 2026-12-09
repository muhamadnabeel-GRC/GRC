"use client";
import { useState, type ReactNode } from "react";
import { Activity, CheckCircle2, ChevronDown, Database, History, Lock, PenLine, Shield, ShieldAlert, X } from "lucide-react";
import { useGuardedAssetSave } from "@/components/linkage/useGuardedAssetSave";
import { InfoTip } from "@/components/ui/InfoTip";
import { TierBadge } from "@/components/ui/TierBadge";
import type { GlossaryKey } from "@/lib/glossary";
import { CRIT_LEVELS, FIELD_LABEL, assetFloor, assetProcesses, assetRisks, critRank, floorViolations } from "@/lib/linkage";
import { residualClass, riskResidual, rtoPriority, tfLabel } from "@/lib/methodology";
import { useGrc } from "@/store/grc";
import { useLinkageContext } from "@/store/useLinkage";
import { RES_COLORS } from "@/styles/theme";
import type { Asset, AssetRatingField, Risk } from "@/types/domain";

interface AssetDrawerProps {
  asset: Asset | null;
  risks: Risk[];
  onClose: () => void;
  openRisk: (r: Risk) => void;
}

const FIELDS: AssetRatingField[] = ["C", "I", "A", "crit"];

/** A numbered, boxed section with a plain-language hint. */
const Section = ({ n, title, hint, tip, color, icon, action, children }: { n: number; title: string; hint: string; tip?: GlossaryKey; color: string; icon: ReactNode; action?: ReactNode; children: ReactNode }) => (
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
          {action && <div className="ml-auto">{action}</div>}
        </div>
        <p className="text-xs text-slate-500 mt-0.5">{hint}</p>
      </div>
    </div>
    <div className="mt-3">{children}</div>
  </section>
);

const ResPill = ({ res }: { res: keyof typeof RES_COLORS }) => (
  <span className="flex-shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium whitespace-nowrap" style={{ background: RES_COLORS[res].bg, color: RES_COLORS[res].text }}>
    {res}
  </span>
);

/* ════════════════════════ ASSET DRAWER — one asset, everything it is linked to ════════════════════════ */
export const AssetDrawer = ({ asset: selected, risks, onClose, openRisk }: AssetDrawerProps) => {
  const ctx = useLinkageContext(risks);
  const overrides = useGrc((s) => s.overrides);
  const ismsRisks = useGrc((s) => s.ismsRisks);
  const live = useGrc((s) => (selected ? s.assets.find((a) => a.id === selected.id) : undefined));
  const { save, modal } = useGuardedAssetSave(risks);
  const [draft, setDraft] = useState<Asset | null>(null);
  const [whyOpen, setWhyOpen] = useState(false);

  const asset = live ?? selected;
  if (!asset) return null;

  const floor = assetFloor(asset, ctx);
  const violations = floorViolations(asset, ctx);
  const below = new Set(violations.filter((v) => !v.override).map((v) => v.field));
  const overridden = new Set(violations.filter((v) => v.override).map((v) => v.field));
  const procs = assetProcesses(asset, ctx).slice().sort((a, b) => a.rto - b.rto);
  const linkedRisks = assetRisks(asset, ctx);
  const isr = ismsRisks.filter((r) => r.asset === asset.name);
  const history = overrides.filter((o) => o.assetId === asset.id).slice().reverse();
  const editing = draft !== null;
  const cur = draft ?? asset;
  const set = (f: AssetRatingField, v: string) => setDraft((d) => ({ ...(d ?? asset), [f]: f === "crit" ? v : Number(v) }));
  const minOf = (f: AssetRatingField) => (f === "crit" ? (floor.crit === "Low" ? null : floor.crit) : floor[f] > 1 ? floor[f] : null);
  const meets = (f: AssetRatingField) => (f === "crit" ? critRank(cur.crit) >= critRank(floor.crit) : cur[f] >= floor[f]);

  const close = () => {
    setDraft(null);
    setWhyOpen(false);
    onClose();
  };
  const goRisk = (r: Risk) => {
    close();
    openRisk(r);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end" onClick={close}>
      <div className="absolute inset-0 bg-black/30" />
      <div className="relative w-full max-w-xl bg-[#0b1d22] h-full overflow-y-auto shadow-2xl p-6 border-l border-white/5" onClick={(e) => e.stopPropagation()}>
        {/* ── Header ── */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs text-slate-500">
              <span className="font-mono">{asset.id}</span> · {asset.type} · {asset.dept}
            </div>
            <h3 className="text-xl font-semibold text-slate-100 mt-1 flex items-center gap-2">
              <Database size={18} className="text-violet-300" /> {asset.name}
              <span className={`text-xs rounded-full px-2 py-0.5 font-semibold ${asset.crit === "Critical" ? "bg-rose-500/15 text-rose-300" : asset.crit === "High" ? "bg-amber-500/15 text-amber-300" : "bg-white/5 text-slate-300"}`}>{asset.crit}</span>
            </h3>
            <div className="text-xs text-slate-400 mt-1.5 flex flex-wrap gap-x-3 gap-y-1">
              <span>Owner: {asset.owner}</span>
              <span>Classification: {asset.classification}</span>
              <span className="inline-flex items-center gap-1">
                Recovers in {asset.rto} <InfoTip k="rto" size={11} />
              </span>
              <span className="inline-flex items-center gap-1">
                Data loss ≤ {asset.rpo} <InfoTip k="rpo" size={11} />
              </span>
            </div>
          </div>
          <button onClick={close} className="text-slate-400 hover:text-slate-200 mt-1" aria-label="Close">
            <X size={18} />
          </button>
        </div>

        {/* ── Status banner ── */}
        {below.size > 0 ? (
          <div className="mt-4 rounded-xl border border-rose-400/30 bg-rose-500/10 px-3.5 py-2.5 flex items-center gap-2.5">
            <ShieldAlert size={16} className="text-rose-300 flex-shrink-0" />
            <div className="text-xs text-rose-100 flex-1">
              <b>{below.size === 1 ? "One rating is" : `${below.size} ratings are`} below the minimum.</b> This asset supports critical services, so it must be rated higher — or the lower rating justified.
            </div>
            {!editing && (
              <button onClick={() => setDraft({ ...asset })} className="text-xs font-semibold rounded-lg px-2.5 py-1.5 text-rose-100 border border-rose-300/40 hover:bg-rose-500/15 whitespace-nowrap">
                Review
              </button>
            )}
          </div>
        ) : overridden.size > 0 ? (
          <div className="mt-4 rounded-xl border border-amber-400/30 bg-amber-500/10 px-3.5 py-2.5 flex items-center gap-2.5 text-xs text-amber-100">
            <History size={15} className="text-amber-300 flex-shrink-0" /> A justified override is in place for {[...overridden].map((f) => FIELD_LABEL[f]).join(", ")}. See the history at the bottom.
          </div>
        ) : (
          <div className="mt-4 rounded-xl border border-emerald-400/20 bg-emerald-500/[0.07] px-3.5 py-2.5 flex items-center gap-2.5 text-xs text-emerald-100">
            <CheckCircle2 size={15} className="text-emerald-300 flex-shrink-0" /> Ratings meet every minimum set by what depends on this asset.
          </div>
        )}

        {/* ── 1 · Ratings ── */}
        <Section
          n={1}
          title="How important is it?"
          hint="Rated 1–5 for confidentiality, integrity and availability. Minimums come from the processes and risks linked to it."
          tip="minimum"
          color="#a78bfa"
          icon={<Lock size={14} />}
          action={
            !editing ? (
              <button onClick={() => setDraft({ ...asset })} className="text-xs text-teal-300 font-semibold flex items-center gap-1 hover:underline">
                <PenLine size={12} /> Edit
              </button>
            ) : (
              <div className="flex gap-2">
                <button onClick={() => setDraft(null)} className="text-xs text-slate-400 hover:text-slate-200">
                  Cancel
                </button>
                <button onClick={() => save(asset, cur, { onDone: () => setDraft(null) })} className="text-xs font-semibold rounded-lg px-3 py-1 text-white bg-gradient-to-b from-teal-500 to-teal-700">
                  Save
                </button>
              </div>
            )
          }
        >
          <div className="grid grid-cols-4 gap-2">
            {FIELDS.map((f) => {
              const min = minOf(f);
              const ok = meets(f);
              const flagged = !editing && below.has(f);
              return (
                <div key={f} className={`rounded-xl p-2.5 text-center border ${flagged ? "border-rose-400/50 bg-rose-500/[0.08]" : "border-white/5 bg-black/20"}`}>
                  <div className="text-[11px] text-slate-400 flex items-center justify-center gap-1">
                    {FIELD_LABEL[f]} <InfoTip k={f} size={10} />
                  </div>
                  {editing ? (
                    <select value={String(cur[f])} onChange={(e) => set(f, e.target.value)} className="glass-field mt-1.5 rounded-lg px-1 py-1 text-sm w-full">
                      {(f === "crit" ? CRIT_LEVELS : ["1", "2", "3", "4", "5"]).map((n) => (
                        <option key={n} value={n}>
                          {n}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <div className={`font-semibold text-slate-100 mt-1 ${f === "crit" ? "text-sm py-1" : "text-2xl"}`}>
                      {cur[f]}
                      {f !== "crit" && <span className="text-xs text-slate-500 font-normal">/5</span>}
                    </div>
                  )}
                  <div className={`text-[10px] mt-1 ${min == null ? "text-slate-600" : ok ? "text-emerald-300/80" : "text-rose-300"}`}>{min == null ? "no minimum" : `${ok ? "✓ " : ""}min ${min}`}</div>
                </div>
              );
            })}
          </div>
          {floor.reasons.length > 0 && (
            <div className="mt-3">
              <button onClick={() => setWhyOpen((v) => !v)} className="text-xs text-slate-300 hover:text-teal-200 flex items-center gap-1.5">
                <ChevronDown size={13} className={`transition-transform ${whyOpen ? "" : "-rotate-90"}`} /> Why these minimums?
              </button>
              {whyOpen && (
                <div className="mt-2 grid gap-2">
                  {FIELDS.filter((f) => floor.reasons.some((r) => r.field === f)).map((f) => (
                    <div key={f} className="rounded-lg bg-black/20 px-3 py-2">
                      <div className="text-[11px] font-semibold text-slate-300">
                        {FIELD_LABEL[f]} · minimum {minOf(f)}
                      </div>
                      <ul className="mt-1 space-y-0.5">
                        {floor.reasons
                          .filter((r) => r.field === f)
                          .map((r, i) => (
                            <li key={i} className="text-[11px] text-slate-400 flex gap-1.5">
                              <span className="text-slate-600">•</span>
                              {r.text}
                            </li>
                          ))}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </Section>

        {/* ── 2 · Dependencies (BCMS) ── */}
        <Section n={2} title="What depends on it" hint="Business processes from the BIA that stop if this asset is unavailable." tip="rto" color="#22d3ee" icon={<Activity size={14} />}>
          {procs.length ? (
            <div className="space-y-1.5">
              {procs.map((p) => {
                const t = rtoPriority(p.rto);
                return (
                  <div key={p.id} className="flex items-center justify-between gap-2 rounded-lg bg-black/20 px-3 py-2">
                    <div className="min-w-0">
                      <div className="text-sm text-slate-100 truncate">{p.process}</div>
                      <div className="text-[11px] text-slate-500">
                        {p.dept} · {p.critical ? "Critical process" : "Non-critical"}
                      </div>
                    </div>
                    {t && (
                      <span className="text-[10px] rounded-full px-2 py-0.5 font-semibold flex-shrink-0" style={{ color: t.c, background: `${t.c}22` }}>
                        Back within {tfLabel(p.rto)}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="text-xs text-slate-500">No BIA process depends on this asset yet.</div>
          )}
        </Section>

        {/* ── 3 · Risks (ERM + ISMS) ── */}
        <Section n={3} title="Risks linked to it" hint="Enterprise risks it is exposed to, and the security risks assessed on this asset." color="#2dd4bf" icon={<Shield size={14} />}>
          <div className="text-[11px] font-semibold uppercase tracking-wide text-teal-300/90 flex items-center gap-1">
            Enterprise risks · ERM <InfoTip k="tier" size={10} />
          </div>
          <div className="mt-1.5 space-y-1.5">
            {linkedRisks.length ? (
              linkedRisks.map((r) => (
                <button key={r.id} onClick={() => goRisk(r)} className="w-full text-left flex items-center gap-2 rounded-lg bg-black/20 px-3 py-2 hover:bg-teal-500/10 transition-colors">
                  <TierBadge tier={r.tier} compact />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm text-slate-100 truncate">{r.title}</span>
                    <span className="block text-[11px] text-slate-500 font-mono">{r.id}</span>
                  </span>
                  <ResPill res={riskResidual(r)} />
                </button>
              ))
            ) : (
              <div className="text-xs text-slate-500">Not linked to any enterprise risk.</div>
            )}
          </div>

          <div className="mt-4 text-[11px] font-semibold uppercase tracking-wide text-violet-300/90 flex items-center gap-1">
            Asset risks · ISMS <InfoTip k="ismsRisk" size={10} />
          </div>
          <div className="mt-1.5 space-y-1.5">
            {isr.length ? (
              isr.map((r) => {
                const parent = r.erm ? risks.find((x) => x.id === r.erm) : undefined;
                return (
                  <div key={r.id} className="rounded-lg bg-black/20 px-3 py-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] text-slate-500">{r.id}</span>
                      <span className="text-sm text-slate-100 truncate flex-1">{r.threat}</span>
                      <ResPill res={residualClass(r.inherent, r.ctrl)} />
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">Weakness: {r.vuln}</div>
                    <div className="text-[11px] mt-1">
                      {parent ? (
                        <button onClick={() => goRisk(parent)} className="text-teal-300 hover:underline">
                          ↑ Rolls up to {parent.id} · {parent.title}
                        </button>
                      ) : (
                        <span className="text-amber-300">Not yet in the risk register — link it from Information Security → Risk Assessment</span>
                      )}
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="text-xs text-slate-500">No security risk assessment recorded for this asset yet.</div>
            )}
          </div>
        </Section>

        {/* ── 4 · Override history ── */}
        {history.length > 0 && (
          <Section n={4} title="Override history" hint="Ratings kept below the minimum, with the reason given. Recorded in the audit trail." tip="override" color="#fbbf24" icon={<History size={14} />}>
            <div className="space-y-1.5">
              {history.map((o) => (
                <div key={o.id} className="rounded-lg border border-amber-500/20 bg-amber-500/5 px-3 py-2 text-xs">
                  <div className="text-slate-200">
                    {FIELD_LABEL[o.field]} kept at <b>{o.chosen}</b> (minimum {o.required})
                  </div>
                  <div className="text-slate-400 mt-0.5">“{o.justification}”</div>
                  <div className="text-slate-500 mt-0.5">
                    {o.actor} · {o.role} · {o.ts.replace("T", " ")}
                  </div>
                </div>
              ))}
            </div>
          </Section>
        )}
      </div>
      <div onClick={(e) => e.stopPropagation()}>{modal}</div>
    </div>
  );
};
