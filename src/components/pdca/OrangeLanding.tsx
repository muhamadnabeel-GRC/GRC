// @ts-nocheck
import { PdcaHud } from "@/components/pdca/PdcaHud";
import { PdcaOrange3D } from "@/components/pdca/PdcaOrange3D";
import { ScoreTile } from "@/components/ui/ScoreTile";

export const OrangeLanding = ({ title, sub, icon: Icon, wedges, onPick, stats, viz }) => (
  <div className="rounded-3xl p-6 md:p-8" style={{ background: "linear-gradient(160deg,#0e2a2f 0%,#08161b 62%,#0a2024 100%)", border: "1px solid rgba(255,255,255,.07)", boxShadow: "0 20px 60px rgba(2,6,23,.4)" }}>
    <style>{`@import url('https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600&display=swap');@keyframes o3pop{from{opacity:0;transform:scale(.5)}to{opacity:1;transform:scale(1)}}`}</style>
    <div className="flex items-center gap-3 mb-1">
      <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0" style={{ background: "rgba(45,212,191,.14)", boxShadow: "0 0 18px rgba(45,212,191,.25)" }}>{Icon && <Icon size={19} className="text-teal-300" />}</div>
      <div><h2 className="text-lg font-semibold text-white leading-tight">{title}</h2><p className="text-sm text-slate-400 max-w-2xl">{sub}</p></div>
    </div>
    {stats && (() => { const mx = Math.max(...stats.map(s => Number(s.value) || 0), 1); return (
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 my-5">{stats.map((s, i) => <ScoreTile key={s.label} label={s.label} value={s.value} sub={s.sub} tone={s.tone || "#2dd4bf"} pct={(Number(s.value) || 0) / mx * 100} delay={i * 90} />)}</div>
    ); })()}
    <div className="flex justify-center">
      <div className="rounded-2xl p-4 overflow-visible w-full max-w-2xl" style={{ background: "radial-gradient(460px 460px at 50% 46%, rgba(45,212,191,.10), transparent 70%)" }}>{viz === "hud" ? <PdcaHud wedges={wedges} onPick={onPick} /> : <PdcaOrange3D wedges={wedges} onPick={onPick} />}</div>
    </div>
  </div>
);
