// @ts-nocheck
import { useState } from "react";
import { CheckCircle2, Send, X } from "lucide-react";

/* ════════════════════ GOVERNANCE — org tree with drill-down, tasks, notify ════════════════════ */
export const NotifyModal = ({ person, onClose }) => {
  const [mode, setMode] = useState("auto");
  const [sent, setSent] = useState(false);
  const [msg, setMsg] = useState("");
  if (!person) return null;
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4" onClick={onClose}>
      <div className="absolute inset-0 bg-slate-900 bg-opacity-30" />
      <div className="relative bg-slate-800 rounded-2xl shadow-2xl w-full max-w-md p-6" onClick={e => e.stopPropagation()}>
        {!sent ? (
          <>
            <div className="flex items-center justify-between mb-1"><h3 className="font-semibold text-slate-100">Remind {person.name}</h3><button onClick={onClose} className="text-slate-400 hover:text-slate-200"><X size={18} /></button></div>
            <p className="text-sm text-slate-500 mb-4">Send a reminder about their {(person.tasks || []).filter(t => t.status !== "Closed").length} open item(s).</p>
            <div className="flex gap-2 mb-3">
              <button onClick={() => setMode("auto")} className={`flex-1 text-sm rounded-xl border px-3 py-2 ${mode === "auto" ? "border-teal-600 bg-teal-900 text-teal-300 font-medium" : "border-slate-700 text-slate-300"}`}>Automated</button>
              <button onClick={() => setMode("custom")} className={`flex-1 text-sm rounded-xl border px-3 py-2 ${mode === "custom" ? "border-teal-600 bg-teal-900 text-teal-300 font-medium" : "border-slate-700 text-slate-300"}`}>Custom</button>
            </div>
            {mode === "auto" ? (
              <div className="text-sm text-slate-300 bg-slate-700 rounded-xl p-3">A standard reminder listing each pending and overdue task with due dates and direct links will be emailed to {person.name.split(" ")[0].toLowerCase()}@org.</div>
            ) : (
              <textarea value={msg} onChange={e => setMsg(e.target.value)} rows={4} placeholder="Add a personal note…" className="w-full rounded-xl border border-slate-700 px-3 py-2 text-sm focus:outline-none focus:border-teal-400" />
            )}
            <button onClick={() => setSent(true)} className="mt-4 w-full bg-gradient-to-b from-teal-500 to-teal-700 hover:from-teal-400 hover:to-teal-600 shadow-md text-white rounded-xl py-2.5 text-sm font-semibold flex items-center justify-center gap-2 transition-colors"><Send size={14} /> Send reminder</button>
          </>
        ) : (
          <div className="text-center py-4">
            <CheckCircle2 size={36} className="text-emerald-500 mx-auto mb-3" />
            <div className="font-semibold text-slate-100">Reminder sent to {person.name}</div>
            <p className="text-sm text-slate-500 mt-1">A {mode === "auto" ? "standard" : "custom"} email reminder was dispatched and logged in the audit trail.</p>
            <button onClick={onClose} className="mt-4 text-sm font-medium text-teal-300 hover:underline">Done</button>
          </div>
        )}
      </div>
    </div>
  );
};
