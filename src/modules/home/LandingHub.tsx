// @ts-nocheck
import { useState } from "react";
import { Activity, AlertTriangle, ArrowRight, BookOpen, ChevronRight, Lock, Network, Search, Shield, Sparkles, X } from "lucide-react";
import { GrcEmblem } from "@/components/pdca/GrcEmblem";
import { HUB_DEST, LEARN } from "@/data/constants";

export const LandingHub = ({ navigate, role }) => {
  const [q, setQ] = useState("");
  const [learn, setLearn] = useState(null);
  const ql = q.toLowerCase().trim();
  const wantsLearn = /\b(learn|how to|teach|guide|training|understand)\b/.test(ql);
  const matches = ql ? HUB_DEST.filter(d => d.kw.some(k => ql.includes(k))) : [];
  const learnKey = ql ? Object.keys(LEARN).find(k => ql.includes(k) || LEARN[k].title.toLowerCase().split(" ").some(w => w.length > 3 && ql.includes(w))) : null;

  const quick = [
    { icon: Shield, t: "Report a risk", go: { module: "Enterprise Risk", tab: "Identify a Risk" } },
    { icon: Activity, t: "Start a BIA", go: { module: "Business Continuity", tab: "Business Impact Analysis" } },
    { icon: AlertTriangle, t: "Report an incident", go: { module: "Incidents & Issues" } },
    { icon: Lock, t: "Add an asset", go: { module: "Information Security", tab: "Asset Inventory" } },
    { icon: BookOpen, t: "Check compliance", go: { module: "Compliance Mapping" } },
    { icon: Network, t: "View org structure", go: { module: "Governance" } },
  ];

  return (
    <div className="max-w-5xl mx-auto pt-6">
      <div className="relative mb-7 px-6 pt-4 pb-6 overflow-hidden">
        <div className="relative flex flex-col items-center text-center">
          <GrcEmblem />
          <h1 className="text-4xl md:text-5xl font-semibold tracking-tight bg-gradient-to-r from-teal-300 via-cyan-300 to-teal-400 bg-clip-text text-transparent mt-1">Keystone</h1>
          <div className="inline-flex items-center gap-2 rounded-full px-3 py-1 mt-3 text-xs font-medium" style={{ background: "rgba(45,212,191,.12)", color: "#5eead4", border: "1px solid rgba(45,212,191,.25)" }}><span className="w-1.5 h-1.5 rounded-full" style={{ background: "#2dd4bf", boxShadow: "0 0 8px #2dd4bf" }} /> Integrated GRC Command Centre</div>
          <p className="mt-5 text-xl md:text-2xl font-semibold text-slate-100 max-w-2xl leading-snug">Welcome to your integrated <span className="text-teal-300">Risk</span>, <span className="text-cyan-300">Business Continuity</span> and <span className="text-violet-300">Information Security</span> platform</p>
          <p className="mt-2 text-sm md:text-base text-slate-400 max-w-xl">One risk, one picture — every asset, service and plan connected.</p>
        </div>
      </div>

      <div className="relative max-w-2xl mx-auto">
        <div className="flex items-center gap-3 rounded-2xl px-4 py-3.5 transition-colors" style={{ background: "linear-gradient(180deg, rgba(24,52,58,0.7), rgba(13,32,38,0.7))", border: "1px solid rgba(125,211,212,0.18)", boxShadow: "inset 0 1px 0 rgba(180,235,235,0.10), 0 10px 26px rgba(0,0,0,0.34)" }}>
          <Search size={18} className="text-slate-400" />
          <input autoFocus value={q} onChange={e => setQ(e.target.value)}
            onKeyDown={e => { if (e.key === "Enter" && matches[0]) navigate(matches[0].go); }}
            placeholder="What would you like to do today?  (e.g. “update BIA for Finance”, “learn about BIA”)"
            className="flex-1 text-sm focus:outline-none text-slate-200 bg-transparent placeholder:text-slate-500" />
          <Sparkles size={16} className="text-teal-300" />
        </div>

        {ql && (
          <div className="absolute left-0 right-0 mt-2 bg-slate-800 border border-slate-700 rounded-2xl shadow-xl p-2 z-20">
            {matches.length > 0 && <div className="px-2 py-1.5 text-xs font-semibold text-slate-400 uppercase tracking-wide">Go to</div>}
            {matches.map(m => (
              <button key={m.label} onClick={() => navigate(m.go)} className="w-full flex items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-slate-700 text-left transition-colors">
                <m.icon size={16} className="text-teal-300" /><span className="text-sm text-slate-100 flex-1">{m.label}</span><ArrowRight size={14} className="text-slate-300" />
              </button>
            ))}
            {(wantsLearn || learnKey) && learnKey && (
              <>
                <div className="px-2 py-1.5 text-xs font-semibold text-slate-400 uppercase tracking-wide border-t border-slate-700 mt-1">Learn & develop</div>
                <button onClick={() => navigate({ module: "Learning & Development" })} className="w-full flex items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-slate-700 text-left transition-colors">
                  <BookOpen size={16} className="text-violet-400" /><span className="text-sm text-slate-100 flex-1">Training: {LEARN[learnKey].title}</span><ChevronRight size={14} className="text-slate-300" />
                </button>
              </>
            )}
            {matches.length === 0 && !learnKey && <div className="px-3 py-2.5 text-sm text-slate-400">No match — try “risk”, “bia”, “asset”, “incident”, or “learn about …”.</div>}
          </div>
        )}
      </div>

      <div className="flex flex-wrap justify-center gap-2 mt-5">
        {quick.map(a => (
          <button key={a.t} onClick={() => navigate(a.go)} className="flex items-center gap-2 bg-slate-800 border border-slate-700 rounded-full px-4 py-2 text-sm text-slate-200 hover:border-teal-400 hover:text-teal-300 transition-colors">
            <a.icon size={14} /> {a.t}
          </button>
        ))}
      </div>

      {learn && (
        <div className="fixed inset-0 z-50 flex justify-end" onClick={() => setLearn(null)}>
          <div className="absolute inset-0 bg-slate-900 bg-opacity-25" />
          <div className="relative w-full max-w-lg bg-slate-800 h-full overflow-y-auto shadow-2xl p-6" onClick={e => e.stopPropagation()}>
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-2"><BookOpen size={18} className="text-violet-300" /><h3 className="text-lg font-semibold text-slate-100">{LEARN[learn].title}</h3></div>
              <button onClick={() => setLearn(null)} className="text-slate-400 hover:text-slate-200"><X size={18} /></button>
            </div>
            <p className="text-sm text-slate-500 mt-1">A simple, practical guide. Follow the steps, then open the module to do it for real.</p>
            <div className="mt-5 space-y-3">
              {LEARN[learn].steps.map((s, i) => (
                <div key={i} className="flex gap-3">
                  <div className="w-7 h-7 rounded-full bg-violet-900 text-violet-300 text-sm font-semibold flex items-center justify-center flex-shrink-0">{i + 1}</div>
                  <p className="text-sm text-slate-200 pt-0.5">{s}</p>
                </div>
              ))}
            </div>
            <button onClick={() => { navigate(LEARN[learn].go); setLearn(null); }} className="mt-6 w-full bg-gradient-to-b from-teal-500 to-teal-700 hover:from-teal-400 hover:to-teal-600 shadow-md text-white rounded-xl py-2.5 text-sm font-semibold flex items-center justify-center gap-2 transition-colors">
              <ArrowRight size={15} /> Open the {LEARN[learn].title} module
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
