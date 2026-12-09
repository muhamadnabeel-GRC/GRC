// @ts-nocheck
import { useState } from "react";
import { CheckCircle2, CircleDot, Clock, Sparkles } from "lucide-react";
import { aiErrorText, callAI, parseJSON } from "@/lib/ai";

/* Reframes a rough risk into a best-practice cause → event → consequence statement */
export const AiRiskFramer = ({ form, category, onApply }) => {
  const [busy, setBusy] = useState(false);
  const [out, setOut] = useState(null);
  const [err, setErr] = useState(false);
  const run = async () => {
    setBusy(true); setErr(false); setOut(null);
    const prompt = `You are a risk management expert applying ISO 31000 best practice. A user is drafting a risk. Reframe it into a clear, well-structured risk statement using the cause → event → consequence structure (the "Because of [cause], there is a risk that [event], which could lead to [consequence]" pattern). Avoid stating a risk as merely a cause or merely a consequence; capture an uncertain event.

User's rough input:
- Title: ${form.title || "(none)"}
- Cause: ${form.cause || "(none)"}
- Event: ${form.event || "(none)"}
- Impact/consequence: ${form.impact || "(none)"}
- Risk category: ${category}

Return ONLY a JSON object, no markdown, with keys: "title" (a concise risk title, max 12 words), "cause" (the root cause, one phrase), "event" (the uncertain event, one phrase), "impact" (the consequence, one phrase), "statement" (the full polished statement), "tip" (one short sentence of advice on what makes this a good risk statement). Keep each phrase crisp.`;
    try { const t = await callAI(prompt); const j = parseJSON(t); if (j) setOut(j); else setErr(true); }
    catch (e) { setErr(aiErrorText(e)); } setBusy(false);
  };
  return (
    <div className="rounded-xl border border-violet-700 bg-violet-500/[0.07] p-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5 text-sm font-medium text-violet-300"><Sparkles size={14} /> AI risk-statement assist</div>
        <button onClick={run} disabled={busy} className="text-xs font-semibold text-white bg-violet-600 hover:bg-violet-700 disabled:opacity-50 rounded-lg px-3 py-1.5 transition-colors flex items-center gap-1.5">
          {busy ? <><Clock size={12} className="animate-spin" /> Thinking…</> : <>Suggest a best-practice framing</>}
        </button>
      </div>
      {err && <div className="text-xs text-rose-300 mt-2">{err === true ? "The AI gave an answer that couldn't be used — please try again." : err}</div>}
      {out && (
        <div className="mt-3 bg-slate-800 rounded-xl border border-violet-800 p-3">
          <div className="text-sm text-slate-100">{out.statement}</div>
          <div className="grid grid-cols-3 gap-2 mt-3 text-xs">
            {[["Cause", out.cause], ["Event", out.event], ["Consequence", out.impact]].map(([k, v]) => (
              <div key={k} className="bg-slate-700 rounded-lg p-2"><div className="text-slate-400">{k}</div><div className="text-slate-200 font-medium">{v}</div></div>
            ))}
          </div>
          {out.tip && <div className="text-xs text-violet-300 mt-2 flex items-start gap-1.5"><CircleDot size={11} className="mt-0.5 flex-shrink-0" /> {out.tip}</div>}
          <button onClick={() => onApply(out)} className="mt-3 text-xs font-semibold text-white bg-gradient-to-b from-teal-500 to-teal-700 hover:from-teal-400 hover:to-teal-600 shadow-md rounded-lg px-3 py-1.5 transition-colors flex items-center gap-1.5"><CheckCircle2 size={12} /> Apply to fields</button>
        </div>
      )}
    </div>
  );
};
