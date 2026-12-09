// @ts-nocheck
import { Database, Lock, X } from "lucide-react";
import { Pill } from "@/components/ui/Pill";
import { INFOSEC_RISKS, SOA } from "@/data/assets";
import { controlAdequacy, inherentRating, residualClass } from "@/lib/methodology";
import { RATE_COLORS, RES_COLORS } from "@/styles/theme";

/* ════════════════════════ ASSET DRAWER — InfoSec view reachable from ERM ════════════════════════ */
export const AssetDrawer = ({ asset, onClose, openRisk, risks }) => {
  if (!asset) return null;
  const isr = INFOSEC_RISKS.filter(r => r.asset === asset.name);
  const cia = [["Confidentiality", asset.C], ["Integrity", asset.I], ["Availability", asset.A]];
  return (
    <div className="fixed inset-0 z-50 flex justify-end" onClick={onClose}>
      <div className="absolute inset-0 bg-slate-900 bg-opacity-25" />
      <div className="relative w-full max-w-xl bg-slate-800 h-full overflow-y-auto shadow-2xl p-6" onClick={e => e.stopPropagation()}>
        <div className="flex items-start justify-between mb-1">
          <div>
            <div className="text-xs text-slate-400 font-mono">{asset.id} · {asset.type}</div>
            <h3 className="text-lg font-semibold text-slate-100 mt-0.5 flex items-center gap-2"><Database size={17} className="text-violet-300" /> {asset.name}</h3>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-200 mt-1"><X size={18} /></button>
        </div>
        <div className="flex gap-2 mt-2 flex-wrap">
          <span className={`text-xs rounded-full px-2 py-0.5 font-medium ${asset.crit === "Critical" ? "bg-rose-900 text-rose-300" : "bg-amber-900 text-amber-300"}`}>{asset.crit}</span>
          <span className="text-xs bg-slate-700 rounded-full px-2 py-0.5 text-slate-300">{asset.classification}</span>
          <span className="text-xs bg-slate-700 rounded-full px-2 py-0.5 text-slate-300">RTO {asset.rto} · RPO {asset.rpo}</span>
        </div>

        <div className="grid grid-cols-3 gap-2 mt-5">
          {cia.map(([k, v]) => (
            <div key={k} className="rounded-xl p-3 text-center" style={{ background: v >= 5 ? "#fbe5e4" : v === 4 ? "#fdeada" : "#fdf3df" }}>
              <div className="text-xs text-slate-500">{k}</div>
              <div className="text-xl font-semibold text-slate-100">{v}<span className="text-xs text-slate-400 font-normal"> /5</span></div>
            </div>
          ))}
        </div>

        <div className="mt-5 space-y-2 text-sm">
          {[["Asset owner (accountable)", asset.owner], ["Department", asset.dept], ["Linked BIA / critical process", asset.bia || "—"], ["Linked enterprise risk", asset.erm || "—"]].map(([k, v]) => (
            <div key={k} className="flex justify-between border-b border-slate-700 pb-1.5"><span className="text-slate-400">{k}</span><span className="text-slate-200 font-medium text-right">{v}</span></div>
          ))}
        </div>

        <div className="mt-6">
          <div className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2 flex items-center gap-1.5"><Lock size={12} /> ISO 27001 risk assessment for this asset</div>
          {isr.length === 0 && <div className="text-sm text-slate-400 bg-slate-700 rounded-xl px-3 py-3">No asset-level risk assessment recorded yet — the CISO team assesses threat × vulnerability × CIA per asset.</div>}
          <div className="space-y-2.5">
            {isr.map(r => {
              const res = residualClass(r.inherent, r.ctrl);
              return (
                <div key={r.id} className="rounded-xl border border-slate-700 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs text-slate-400">{r.id}</span>
                    <Pill map={RES_COLORS} label={res} />
                  </div>
                  <div className="text-sm text-slate-100 font-medium mt-1">{r.threat}</div>
                  <div className="text-xs text-slate-500">{r.vuln}</div>
                  <div className="grid grid-cols-4 gap-1.5 mt-2.5 text-center">
                    <div className="bg-slate-700 rounded-lg py-1.5"><div className="text-xs text-slate-400">C/I/A</div><div className="text-xs font-semibold text-slate-200">{r.C}/{r.I}/{r.A}</div></div>
                    <div className="bg-slate-700 rounded-lg py-1.5"><div className="text-xs text-slate-400">Inherent</div><div className="text-xs font-semibold" style={{ color: RATE_COLORS[inherentRating(r.inherent)].text }}>{r.inherent} · {inherentRating(r.inherent)}</div></div>
                    <div className="bg-slate-700 rounded-lg py-1.5"><div className="text-xs text-slate-400">Ctrl maturity</div><div className="text-xs font-semibold text-slate-200">{r.ctrl} · {controlAdequacy(r.ctrl).split(" · ")[0]}</div></div>
                    <div className="bg-slate-700 rounded-lg py-1.5"><div className="text-xs text-slate-400">Annex A</div><div className="text-xs font-semibold text-violet-300">{r.annex}</div></div>
                  </div>
                  <div className="flex items-center justify-between mt-2.5 text-xs">
                    <span className="text-slate-400">Treatment: {r.treatOwner} · target {r.target} · {r.linkType}</span>
                    {r.erm && <button onClick={() => { const er = risks.find(x => x.id === r.erm); if (er) { onClose(); openRisk(er); } }} className="text-teal-300 font-semibold hover:underline whitespace-nowrap">parent {r.erm} ↗</button>}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
        <div className="mt-5 text-xs text-slate-400 border-t border-slate-700 pt-3">SoA clauses {SOA.filter(s => s.risks.some(rid => isr.some(x => x.id === rid))).map(s => s.clause).join(", ") || "—"} apply to this asset · evidence and testing tracked in the InfoSec module.</div>
      </div>
    </div>
  );
};
