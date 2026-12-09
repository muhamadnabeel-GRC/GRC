// @ts-nocheck
import { useState } from "react";
import { CheckCircle2, Clock, Sparkles } from "lucide-react";
import { aiErrorText, callAI, parseJSON } from "@/lib/ai";

/* ISMS risk register entry composer with AI framing (threat × vulnerability × asset → CIA) */
export const IsmsRiskComposer = ({ assets }) => {
  const [f, setF] = useState({ asset: "", threat: "", vuln: "", C: 3, I: 3, A: 3, statement: "" });
  const [added, setAdded] = useState([]);
  const [busy, setBusy] = useState(false);
  const [out, setOut] = useState(null);
  const [err, setErr] = useState(false);
  const run = async () => {
    setBusy(true); setErr(false); setOut(null);
    const prompt = `You are an ISO 27001 information-security risk expert. Reframe the user's draft into a best-practice ISMS risk statement using the structure: "[Threat source/actor] could exploit [vulnerability] in [asset], leading to loss of [confidentiality/integrity/availability] and [business consequence]."
Draft:
- Asset: ${f.asset || "(none)"}
- Threat: ${f.threat || "(none)"}
- Vulnerability: ${f.vuln || "(none)"}
- CIA emphasis: C${f.C} I${f.I} A${f.A}
Return ONLY JSON, no markdown, keys: "threat" (concise threat phrase), "vuln" (concise vulnerability phrase), "statement" (full polished risk statement), "annex" (the most relevant ISO 27001 Annex A control reference, e.g. "A.8.8"), "tip" (one short best-practice tip).`;
    try { const t = await callAI(prompt); const j = parseJSON(t); if (j) setOut(j); else setErr(true); } catch (e) { setErr(aiErrorText(e)); } setBusy(false);
  };
  return (
    <div>
      <div className="grid md:grid-cols-3 gap-3">
        <div><label className="text-xs font-medium text-slate-500">Asset</label>
          <select value={f.asset} onChange={e => setF(s => ({ ...s, asset: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-2.5 py-2 text-sm bg-slate-800"><option value="">Select asset…</option>{assets.map(a => <option key={a.id} value={a.name}>{a.name}</option>)}</select></div>
        <div><label className="text-xs font-medium text-slate-500">Threat</label><input value={f.threat} onChange={e => setF(s => ({ ...s, threat: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-3 py-2 text-sm" placeholder="e.g. external attacker" /></div>
        <div><label className="text-xs font-medium text-slate-500">Vulnerability</label><input value={f.vuln} onChange={e => setF(s => ({ ...s, vuln: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-3 py-2 text-sm" placeholder="e.g. unpatched service" /></div>
      </div>
      <div className="grid md:grid-cols-3 gap-3 mt-3">
        {[["C", "Confidentiality"], ["I", "Integrity"], ["A", "Availability"]].map(([k, l]) => (
          <div key={k}><label className="text-xs font-medium text-slate-500">{l} ({f[k]}/5)</label><input type="range" min={1} max={5} value={f[k]} onChange={e => setF(s => ({ ...s, [k]: +e.target.value }))} className="mt-2 w-full accent-violet-600" /></div>
        ))}
      </div>
      <div className="mt-3">
        <button onClick={run} disabled={busy || !f.asset} className="text-xs font-semibold text-white bg-violet-600 hover:bg-violet-700 disabled:opacity-50 rounded-lg px-3 py-1.5 transition-colors flex items-center gap-1.5">
          {busy ? <><Clock size={12} className="animate-spin" /> Thinking…</> : <><Sparkles size={12} /> Suggest best-practice framing</>}
        </button>
        {err && <div className="text-xs text-rose-300 mt-2">{err === true ? "The AI gave an answer that couldn't be used — please try again." : err}</div>}
        {out && (
          <div className="mt-3 bg-violet-900 rounded-xl border border-violet-800 p-3">
            <div className="text-sm text-slate-100">{out.statement}</div>
            <div className="flex flex-wrap gap-2 mt-2 text-xs">
              <span className="bg-slate-800 rounded-full px-2 py-0.5 text-slate-300 border border-violet-800">Threat: {out.threat}</span>
              <span className="bg-slate-800 rounded-full px-2 py-0.5 text-slate-300 border border-violet-800">Vuln: {out.vuln}</span>
              {out.annex && <span className="bg-slate-800 rounded-full px-2 py-0.5 text-violet-300 border border-violet-800 font-medium">Annex {out.annex}</span>}
            </div>
            {out.tip && <div className="text-xs text-violet-300 mt-2">{out.tip}</div>}
            <button onClick={() => { setAdded(a => [...a, { asset: f.asset, threat: out.threat, vuln: out.vuln, statement: out.statement, annex: out.annex, C: f.C, I: f.I, A: f.A }]); setF({ asset: "", threat: "", vuln: "", C: 3, I: 3, A: 3, statement: "" }); setOut(null); }} className="mt-2 text-xs font-semibold text-white bg-gradient-to-b from-teal-500 to-teal-700 hover:from-teal-400 hover:to-teal-600 shadow-md rounded-lg px-3 py-1.5 transition-colors flex items-center gap-1.5"><CheckCircle2 size={12} /> Add to register</button>
          </div>
        )}
      </div>
      {added.length > 0 && (
        <div className="mt-4 space-y-2">
          <div className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Added this session</div>
          {added.map((a, i) => (
            <div key={i} className="rounded-xl border border-slate-700 p-3">
              <div className="flex items-center justify-between"><span className="text-sm font-medium text-slate-100">{a.asset}</span>{a.annex && <span className="text-xs text-violet-300 font-medium">{a.annex}</span>}</div>
              <div className="text-xs text-slate-500 mt-0.5">{a.statement}</div>
              <div className="text-xs text-slate-400 mt-1">C{a.C} · I{a.I} · A{a.A}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
