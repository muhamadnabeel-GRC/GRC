// @ts-nocheck
import { useState } from "react";
import { CheckCircle2, Clock, Sparkles } from "lucide-react";
import { aiErrorText, callAI, parseJSON } from "@/lib/ai";

/* Generic "improve this entry" for controls and treatment/mitigation text */
export const AiTextAssist = ({ kind, draft, context, onApply }) => {
  const [busy, setBusy] = useState(false);
  const [out, setOut] = useState(null);
  const [err, setErr] = useState(false);
  const guidance = {
    control: `best-practice internal control. A strong control names WHAT is done, by WHOM/WHAT (owner or system), HOW OFTEN (frequency), and whether it is preventive/detective/corrective and manual/automated.`,
    treatment: `best-practice risk treatment/mitigation action. A strong treatment states the action, the accountable owner, a target date, and the residual effect intended (reduce likelihood or impact). Choose a treatment strategy: treat/tolerate/transfer/terminate.`,
  };
  const run = async () => {
    setBusy(true); setErr(false); setOut(null);
    const prompt = `You are a GRC expert. Improve the user's draft ${kind} into a ${guidance[kind]}
Context (the risk this relates to): ${context}
User's draft: "${draft || "(empty — propose a sensible one from the context)"}"
Return ONLY a JSON object, no markdown, with keys: "text" (the improved ${kind}, 1–2 sentences), "tip" (one short sentence on why this is good practice).`;
    try { const t = await callAI(prompt); const j = parseJSON(t); if (j) setOut(j); else setErr(true); }
    catch (e) { setErr(aiErrorText(e)); } setBusy(false);
  };
  return (
    <div className="mt-1.5">
      <button onClick={run} disabled={busy} className="text-xs font-medium text-violet-300 hover:text-violet-100 disabled:opacity-50 flex items-center gap-1">
        {busy ? <><Clock size={11} className="animate-spin" /> Drafting…</> : <><Sparkles size={11} /> Improve with AI</>}
      </button>
      {err && <div className="text-xs text-rose-300 mt-1">{err === true ? "The AI gave an answer that couldn't be used — please try again." : err}</div>}
      {out && (
        <div className="mt-1.5 bg-violet-900 rounded-lg border border-violet-800 p-2.5">
          <div className="text-xs text-slate-100">{out.text}</div>
          {out.tip && <div className="text-xs text-violet-300 mt-1">{out.tip}</div>}
          <button onClick={() => { onApply(out.text); setOut(null); }} className="mt-1.5 text-xs font-semibold text-teal-300 hover:underline flex items-center gap-1"><CheckCircle2 size={11} /> Use this</button>
        </div>
      )}
    </div>
  );
};
