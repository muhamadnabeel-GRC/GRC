// @ts-nocheck
import { Activity, AlertTriangle, Database, GitBranch, Lock, X } from "lucide-react";
import { Dot, Pill } from "@/components/ui/Pill";
import { ASSETS } from "@/data/assets";
import { controlAdequacy, inherentRating, residualClass } from "@/lib/methodology";
import { LIFE_COLORS, RATE_COLORS, RES_COLORS } from "@/styles/theme";

/* ════════════════════════ RISK DETAIL DRAWER ════════════════════════ */
export const RiskDrawer = ({ risk, onClose, openAsset }) => {
  if (!risk) return null;
  const score = risk.L + risk.I;
  const res = residualClass(score, risk.ctrl);
  return (
    <div className="fixed inset-0 z-40 flex justify-end" onClick={onClose}>
      <div className="absolute inset-0 bg-slate-900 bg-opacity-20" />
      <div className="relative w-full max-w-xl bg-slate-800 h-full overflow-y-auto shadow-2xl p-6" onClick={e => e.stopPropagation()}>
        <div className="flex items-start justify-between mb-1">
          <div>
            <div className="text-xs text-slate-400 font-mono">{risk.id} · {risk.category}</div>
            <h3 className="text-lg font-semibold text-slate-100 mt-0.5">{risk.title}</h3>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-200 mt-1"><X size={18} /></button>
        </div>
        <div className="flex gap-2 mt-2 flex-wrap">
          <Pill map={RES_COLORS} label={res} />
          <Pill map={RATE_COLORS} label={inherentRating(score)} />
          <span className="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium bg-slate-700 text-slate-300"><Dot color={LIFE_COLORS[risk.lifecycle] || "#94a3b8"} />{risk.lifecycle}</span>
        </div>
        <p className="text-sm text-slate-300 mt-4 leading-relaxed">{risk.statement}</p>

        <div className="grid grid-cols-3 gap-2 mt-5">
          <div className="bg-slate-700 rounded-xl p-3 text-center"><div className="text-xs text-slate-400">Inherent (L+I)</div><div className="text-xl font-semibold text-slate-100">{risk.L}+{risk.I} = {score}</div></div>
          <div className="bg-slate-700 rounded-xl p-3 text-center"><div className="text-xs text-slate-400">Control rating</div><div className="text-xl font-semibold text-slate-100">{risk.ctrl}</div><div className="text-xs text-slate-500">{controlAdequacy(risk.ctrl)}</div></div>
          <div className="rounded-xl p-3 text-center" style={{ background: RES_COLORS[res].bg }}><div className="text-xs" style={{ color: RES_COLORS[res].text }}>Residual class</div><div className="text-sm font-semibold mt-1" style={{ color: RES_COLORS[res].text }}>{res}</div></div>
        </div>

        <div className="mt-5 space-y-2 text-sm">
          {[["Department", risk.dept], ["Process", risk.process], ["Risk owner (accountable)", risk.owner], ["Control owner (responsible)", risk.controlOwner], ["Mitigation owner", risk.mitOwner], ["Treatment strategy", risk.treatment], ["Next review", risk.review]].map(([k, v]) => (
            <div key={k} className="flex justify-between border-b border-slate-700 pb-1.5"><span className="text-slate-400">{k}</span><span className="text-slate-200 font-medium text-right">{v}</span></div>
          ))}
        </div>

        <div className="mt-5">
          <div className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Connected across the platform</div>
          <div className="flex flex-wrap gap-2">
            {risk.links.bia && <span className="text-xs bg-cyan-900 text-cyan-300 rounded-full px-2.5 py-1 flex items-center gap-1"><Activity size={12} /> {risk.links.bia}</span>}
            {risk.links.incidents > 0 && <span className="text-xs bg-amber-900 text-amber-300 rounded-full px-2.5 py-1 flex items-center gap-1"><AlertTriangle size={12} /> {risk.links.incidents} incident(s)</span>}
            {(risk.links.assetIds || []).map(aid => {
              const a = ASSETS.find(x => x.id === aid);
              return a && (
                <button key={aid} onClick={() => openAsset(a)} className="text-xs bg-violet-900 text-violet-300 rounded-full px-2.5 py-1 flex items-center gap-1 hover:bg-violet-900 transition-colors font-medium" title="Open asset record with its ISO 27001 risk assessment">
                  <Database size={12} /> {a.name} ↗
                </button>
              );
            })}
            {risk.links.infosec.map(i => <span key={i} className="text-xs bg-slate-700 text-slate-200 rounded-full px-2.5 py-1 flex items-center gap-1"><Lock size={12} /> {i}</span>)}
            <span className="text-xs bg-slate-700 text-slate-200 rounded-full px-2.5 py-1 flex items-center gap-1"><GitBranch size={12} /> KRI: {risk.kri}</span>
          </div>
        </div>

        {(res === "Continuous Review" || res === "Active Management") && (
          <div className="mt-5 rounded-xl border border-orange-700 bg-orange-900 p-3 text-sm text-orange-900">
            <div className="font-semibold flex items-center gap-1.5"><AlertTriangle size={14} /> Treatment required by methodology</div>
            <p className="text-xs mt-1 text-orange-300">A "{res}" classification requires a mitigation plan (or documented acceptance/transfer/avoidance) with a mitigation owner, target date, resources and an approval route before this risk can move to Monitoring.</p>
          </div>
        )}

        <div className="mt-5 text-xs text-slate-400 border-t border-slate-700 pt-3">
          Audit trail · Created by {risk.owner} · v2.1 · Approved by Dept Head → GRC Owner · Full change log available in record history
        </div>
      </div>
    </div>
  );
};
