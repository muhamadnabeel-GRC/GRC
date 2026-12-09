// @ts-nocheck
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, CircleDot, Send, Sparkles, X, Zap } from "lucide-react";
import { INTENTS } from "@/data/constants";
import { callAI } from "@/lib/ai";

export const Assistant = ({ open, setOpen, navigate, context }) => {
  const [q, setQ] = useState("");
  const [msgs, setMsgs] = useState([{ role: "assistant", text: "Tell me what you came to do — I'll take you there, explain what's required, or help draft risk statements, causes, consequences and controls. I never change or approve a record without your confirmation." }]);
  const [busy, setBusy] = useState(false);
  const endRef = useRef(null);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [msgs]);

  const shortcuts = useMemo(() => INTENTS.filter(i => i.match.test(q)).slice(0, 3), [q]);

  const ask = async () => {
    if (!q.trim() || busy) return;
    const userQ = q.trim();
    setMsgs(m => [...m, { role: "user", text: userQ }]);
    setQ(""); setBusy(true);
    const intent = INTENTS.find(i => i.match.test(userQ));
    try {
      const answer = await callAI(
`You are the embedded assistant inside an integrated GRC platform (ERM per ISO 31000, BCM per ISO 22301, InfoSec per ISO 27001, compliance mapping, incidents, corrective actions). Methodology: inherent impact 1–5 (Notable to Catastrophic) and likelihood 1–5 (Rare to Almost Certain) are read off an impact-weighted 5×5 matrix to give Low, Moderate, Significant or Extreme; their sum is kept as a reference score. Each current control is rated 1–10 (1–4 Adequate, 5–10 Inadequate) and the risk takes the average. Inherent rating × control rating gives the management attention level: No Major Concern (Low, Inactive), Periodic Monitoring (Moderate), Continuous Review (Significant), Active Management (Extreme) — the last two are priority risks needing additional controls with an owner, dates and approval. The final (target) level is the same table read with the additional control rating. Risk categories: Strategic, Operational, Financial, Compliance, Reputational and Artificial Intelligence. You may suggest, draft and explain, but never approve or modify records yourself.

Current platform snapshot: ${context}

User (currently on this platform) asks: "${userQ}"

Reply in under 150 words, plain language, no markdown headers. If they want to draft something (risk statement, cause, consequence, control, treatment), produce a concrete draft using cause–event–impact structure. If they ask about a standard, explain it simply.`, 1000);
      const text = answer || "I couldn't generate a response — please try again.";
      setMsgs(m => [...m, { role: "assistant", text, action: intent?.action, actionLabel: intent?.label }]);
    } catch (e) {
      setMsgs(m => [...m, { role: "assistant", text: e?.code === "not_configured" ? "The AI service is not connected yet, so I can't answer questions — but I can still take you to the right place." : "I couldn't reach the AI service just now, but I can still route you.", action: intent?.action, actionLabel: intent?.label }]);
    }
    setBusy(false);
  };

  if (!open) return null;
  return (
    <div className="fixed bottom-5 right-5 w-96 max-w-full bg-slate-800 rounded-2xl border border-slate-700 shadow-2xl z-50 flex flex-col" style={{ height: "32rem" }}>
      <div className="flex items-center justify-between px-4 py-3 border-b border-slate-700">
        <div className="flex items-center gap-2"><Sparkles size={16} className="text-teal-300" /><span className="font-semibold text-sm text-slate-100">Assistant</span><span className="text-xs text-slate-400">suggests · never approves</span></div>
        <button onClick={() => setOpen(false)} className="text-slate-400 hover:text-slate-200"><X size={16} /></button>
      </div>
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {msgs.map((m, i) => (
          <div key={i} className={m.role === "user" ? "flex justify-end" : ""}>
            <div className={`rounded-2xl px-3 py-2 text-sm max-w-xs whitespace-pre-wrap ${m.role === "user" ? "bg-teal-700 text-white" : "bg-slate-700 text-slate-100"}`}>
              {m.text}
              {m.action && (
                <button onClick={() => { navigate(m.action); setOpen(false); }} className="mt-2 flex items-center gap-1 text-xs font-semibold text-teal-300 bg-slate-800 rounded-lg px-2 py-1 hover:bg-teal-900 transition-colors w-full">
                  <ArrowRight size={12} /> {m.actionLabel}
                </button>
              )}
            </div>
          </div>
        ))}
        {busy && <div className="text-xs text-slate-400 flex items-center gap-1"><CircleDot size={12} className="animate-pulse" /> thinking…</div>}
        <div ref={endRef} />
      </div>
      {shortcuts.length > 0 && (
        <div className="px-4 pb-1 space-y-1">
          {shortcuts.map(s => (
            <button key={s.label} onClick={() => { navigate(s.action); setOpen(false); }} className="w-full text-left text-xs text-teal-300 bg-teal-900 hover:bg-teal-900 rounded-lg px-2.5 py-1.5 flex items-center gap-1.5 transition-colors">
              <Zap size={12} /> {s.label}
            </button>
          ))}
        </div>
      )}
      <div className="p-3 border-t border-slate-700 flex gap-2">
        <input value={q} onChange={e => setQ(e.target.value)} onKeyDown={e => e.key === "Enter" && ask()}
          placeholder='Try "I want to report a new risk"…'
          className="flex-1 text-sm rounded-xl border border-slate-700 px-3 py-2 focus:outline-none focus:border-teal-400" />
        <button onClick={ask} disabled={busy} className="bg-gradient-to-b from-teal-500 to-teal-700 hover:from-teal-400 hover:to-teal-600 shadow-md disabled:opacity-50 text-white rounded-xl px-3 transition-colors"><Send size={15} /></button>
      </div>
    </div>
  );
};
