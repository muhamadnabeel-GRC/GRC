"use client";
import { useState } from "react";
import { Activity, Database, History, Lock, PenLine, Shield, ShieldAlert, X } from "lucide-react";
import { useGuardedAssetSave } from "@/components/linkage/useGuardedAssetSave";
import { Pill } from "@/components/ui/Pill";
import { SOA } from "@/data/assets";
import { CRIT_LEVELS, FIELD_LABEL, assetFloor, assetProcesses, assetRisks, floorViolations } from "@/lib/linkage";
import { controlAdequacy, inherentRating, residualClass, riskResidual, rtoPriority, tfLabel } from "@/lib/methodology";
import { useGrc } from "@/store/grc";
import { useLinkageContext } from "@/store/useLinkage";
import { RATE_COLORS, RES_COLORS } from "@/styles/theme";
import type { Asset, AssetRatingField, Risk } from "@/types/domain";
import { INFOSEC_RISKS } from "@/data/assets";

interface AssetDrawerProps {
  asset: Asset | null;
  risks: Risk[];
  onClose: () => void;
  openRisk: (r: Risk) => void;
}

const tone = (v: number) => (v >= 5 ? "bg-rose-500/15 text-rose-200" : v === 4 ? "bg-orange-500/15 text-orange-200" : "bg-white/5 text-slate-200");

/* ════════════════════════ ASSET DRAWER — ISMS record with its integrated links ════════════════════════ */
export const AssetDrawer = ({ asset: selected, risks, onClose, openRisk }: AssetDrawerProps) => {
  const ctx = useLinkageContext(risks);
  const overrides = useGrc((s) => s.overrides);
  const live = useGrc((s) => (selected ? s.assets.find((a) => a.id === selected.id) : undefined));
  const { save, modal } = useGuardedAssetSave(risks);
  const [draft, setDraft] = useState<Asset | null>(null);

  const asset = live ?? selected;
  if (!asset) return null;

  const floor = assetFloor(asset, ctx);
  const violations = floorViolations(asset, ctx);
  const below = new Set(violations.filter((v) => !v.override).map((v) => v.field));
  const procs = assetProcesses(asset, ctx);
  const linkedRisks = assetRisks(asset, ctx);
  const isr = INFOSEC_RISKS.filter((r) => r.asset === asset.name);
  const history = overrides.filter((o) => o.assetId === asset.id).slice().reverse();
  const assetRto = asset.rto;
  const editing = draft !== null;
  const cur = draft ?? asset;
  const set = (f: AssetRatingField, v: string) => setDraft((d) => ({ ...(d ?? asset), [f]: f === "crit" ? v : Number(v) }));

  const close = () => {
    setDraft(null);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end" onClick={close}>
      <div className="absolute inset-0 bg-black/30" />
      <div className="relative w-full max-w-xl bg-[#0b1d22] h-full overflow-y-auto shadow-2xl p-6 border-l border-white/5" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between mb-1">
          <div>
            <div className="text-xs text-slate-400 font-mono">
              {asset.id} · {asset.type}
            </div>
            <h3 className="text-lg font-semibold text-slate-100 mt-0.5 flex items-center gap-2">
              <Database size={17} className="text-violet-300" /> {asset.name}
            </h3>
          </div>
          <button onClick={close} className="text-slate-400 hover:text-slate-200 mt-1" aria-label="Close">
            <X size={18} />
          </button>
        </div>
        <div className="flex gap-2 mt-2 flex-wrap">
          <span className={`text-xs rounded-full px-2 py-0.5 font-medium ${asset.crit === "Critical" ? "bg-rose-500/15 text-rose-300" : "bg-amber-500/15 text-amber-300"} ${below.has("crit") ? "ring-1 ring-rose-400/60" : ""}`}>{asset.crit}</span>
          <span className="text-xs bg-white/5 rounded-full px-2 py-0.5 text-slate-300">{asset.classification}</span>
          <span className="text-xs bg-white/5 rounded-full px-2 py-0.5 text-slate-300">
            RTO {assetRto} · RPO {asset.rpo}
          </span>
        </div>

        {/* ── Ratings, guarded by the integrity floor ── */}
        <div className="mt-5 flex items-center justify-between">
          <div className="text-xs font-semibold text-slate-500 uppercase tracking-wide">CIA & criticality</div>
          {!editing ? (
            <button onClick={() => setDraft({ ...asset })} className="text-xs text-teal-300 font-semibold flex items-center gap-1 hover:underline">
              <PenLine size={12} /> Edit ratings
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
          )}
        </div>
        <div className="grid grid-cols-4 gap-2 mt-2">
          {(["C", "I", "A"] as const).map((k) => (
            <div key={k} className={`rounded-xl p-3 text-center ${tone(cur[k])} ${below.has(k) && !editing ? "ring-1 ring-rose-400/60" : ""}`}>
              <div className="text-[11px] text-slate-400">{FIELD_LABEL[k]}</div>
              {editing ? (
                <select value={cur[k]} onChange={(e) => set(k, e.target.value)} className="glass-field mt-1 rounded-lg px-1.5 py-0.5 text-sm w-full">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </select>
              ) : (
                <div className="text-xl font-semibold text-slate-100">
                  {cur[k]}
                  <span className="text-xs text-slate-400 font-normal"> /5</span>
                </div>
              )}
              {floor[k] > 1 && <div className={`text-[10px] mt-0.5 ${cur[k] < floor[k] ? "text-rose-300" : "text-slate-500"}`}>min {floor[k]}</div>}
            </div>
          ))}
          <div className={`rounded-xl p-3 text-center bg-white/5 ${below.has("crit") && !editing ? "ring-1 ring-rose-400/60" : ""}`}>
            <div className="text-[11px] text-slate-400">Criticality</div>
            {editing ? (
              <select value={cur.crit} onChange={(e) => set("crit", e.target.value)} className="glass-field mt-1 rounded-lg px-1 py-0.5 text-xs w-full">
                {CRIT_LEVELS.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            ) : (
              <div className="text-sm font-semibold text-slate-100 mt-1.5">{cur.crit}</div>
            )}
            {floor.crit !== "Low" && <div className="text-[10px] mt-0.5 text-slate-500">min {floor.crit}</div>}
          </div>
        </div>
        {floor.reasons.length > 0 && (
          <div className="mt-2 rounded-xl px-3 py-2 bg-white/[0.03] text-[11px] text-slate-400">
            <div className="text-slate-300 font-medium mb-0.5 flex items-center gap-1">
              <Shield size={11} className="text-teal-300" /> Why these minimums
            </div>
            {floor.reasons.map((r, i) => (
              <div key={i}>
                <span className="text-slate-500">{FIELD_LABEL[r.field]}:</span> {r.text}
              </div>
            ))}
          </div>
        )}
        {below.size > 0 && !editing && (
          <div className="mt-2 text-xs text-rose-300 flex items-center gap-1.5">
            <ShieldAlert size={12} /> Rated below what its links require. Edit the ratings to correct them or record a justified override.
          </div>
        )}

        {/* ── BCMS: what it supports ── */}
        <div className="mt-6">
          <div className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2 flex items-center gap-1.5">
            <Activity size={12} className="text-cyan-300" /> Supports these BIA processes
          </div>
          {procs.length ? (
            <div className="space-y-1.5">
              {procs.map((p) => {
                const t = rtoPriority(p.rto);
                return (
                  <div key={p.id} className="flex items-center justify-between gap-2 rounded-lg bg-white/[0.03] px-3 py-2">
                    <div className="min-w-0">
                      <div className="text-sm text-slate-100 truncate">{p.process}</div>
                      <div className="text-[11px] text-slate-500">
                        {p.dept} · {p.critical ? "Critical" : "Non-critical"}
                      </div>
                    </div>
                    {t && (
                      <span className="text-[10px] rounded-full px-1.5 py-0.5 font-semibold flex-shrink-0" style={{ color: t.c, background: `${t.c}22` }}>
                        {t.t} · RTO {tfLabel(p.rto)}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="text-sm text-slate-500">Not linked to any BIA process.</div>
          )}
        </div>

        {/* ── ERM: risks it is exposed to ── */}
        <div className="mt-5">
          <div className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2 flex items-center gap-1.5">
            <Shield size={12} className="text-teal-300" /> Exposed to these enterprise risks
          </div>
          {linkedRisks.length ? (
            <div className="flex flex-wrap gap-1.5">
              {linkedRisks.map((r) => (
                <button
                  key={r.id}
                  onClick={() => {
                    close();
                    openRisk(r);
                  }}
                  className="text-xs rounded-full px-2.5 py-1 font-medium hover:opacity-80"
                  style={{ background: RES_COLORS[riskResidual(r)].bg, color: RES_COLORS[riskResidual(r)].text }}
                  title={r.title}
                >
                  {r.id} · {riskResidual(r)} ↗
                </button>
              ))}
            </div>
          ) : (
            <div className="text-sm text-slate-500">No enterprise risk linked.</div>
          )}
        </div>

        {/* ── ISMS: asset-level risk assessment ── */}
        <div className="mt-6">
          <div className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2 flex items-center gap-1.5">
            <Lock size={12} className="text-violet-300" /> ISO 27001 risk assessment for this asset
          </div>
          {isr.length === 0 && <div className="text-sm text-slate-400 bg-white/[0.03] rounded-xl px-3 py-3">No asset-level risk assessment recorded yet — the CISO team assesses threat × vulnerability × CIA per asset.</div>}
          <div className="space-y-2.5">
            {isr.map((r) => {
              const res = residualClass(r.inherent, r.ctrl);
              return (
                <div key={r.id} className="rounded-xl border border-white/5 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs text-slate-400">{r.id}</span>
                    <Pill map={RES_COLORS} label={res} />
                  </div>
                  <div className="text-sm text-slate-100 font-medium mt-1">{r.threat}</div>
                  <div className="text-xs text-slate-500">{r.vuln}</div>
                  <div className="grid grid-cols-4 gap-1.5 mt-2.5 text-center">
                    <div className="bg-white/5 rounded-lg py-1.5">
                      <div className="text-xs text-slate-400">C/I/A</div>
                      <div className="text-xs font-semibold text-slate-200">
                        {r.C}/{r.I}/{r.A}
                      </div>
                    </div>
                    <div className="bg-white/5 rounded-lg py-1.5">
                      <div className="text-xs text-slate-400">Inherent</div>
                      <div className="text-xs font-semibold" style={{ color: RATE_COLORS[inherentRating(r.inherent)].text }}>
                        {r.inherent} · {inherentRating(r.inherent)}
                      </div>
                    </div>
                    <div className="bg-white/5 rounded-lg py-1.5">
                      <div className="text-xs text-slate-400">Ctrl maturity</div>
                      <div className="text-xs font-semibold text-slate-200">
                        {r.ctrl} · {controlAdequacy(r.ctrl).split(" · ")[0]}
                      </div>
                    </div>
                    <div className="bg-white/5 rounded-lg py-1.5">
                      <div className="text-xs text-slate-400">Annex A</div>
                      <div className="text-xs font-semibold text-violet-300">{r.annex}</div>
                    </div>
                  </div>
                  <div className="text-xs text-slate-400 mt-2.5">
                    Treatment: {r.treatOwner} · target {r.target} · {r.linkType}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* ── Override history ── */}
        {history.length > 0 && (
          <div className="mt-6">
            <div className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2 flex items-center gap-1.5">
              <History size={12} className="text-amber-300" /> Rating overrides (logged)
            </div>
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
          </div>
        )}

        <div className="mt-5 text-xs text-slate-400 border-t border-white/5 pt-3">
          SoA clauses {SOA.filter((s) => s.risks.some((rid) => isr.some((x) => x.id === rid))).map((s) => s.clause).join(", ") || "—"} apply to this asset · evidence and testing tracked in the InfoSec module.
        </div>
      </div>
      <div onClick={(e) => e.stopPropagation()}>{modal}</div>
    </div>
  );
};
