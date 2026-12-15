"use client";
import { useState } from "react";
import { BellRing, CheckCircle2, MailX, X } from "lucide-react";
import { useGrc } from "@/store/grc";
import type { StaffMember } from "@/types/domain";

/** How a reminder is filed in the Activity Log, so a person's card can list the ones recorded for them. */
export const REMINDER = { module: "Governance", category: "Reminder" } as const;

/**
 * Records a reminder about a person's open tasks. Nothing is sent: the
 * reminder is written to the Activity Log and shown on the person's card.
 */
export const NotifyModal = ({ person, onClose }: { person: StaffMember | null; onClose: () => void }) => {
  const [done, setDone] = useState(false);
  const [note, setNote] = useState("");
  if (!person) return null;
  const open = (person.tasks || []).filter((t) => t.status !== "Closed");
  const close = () => { setDone(false); setNote(""); onClose(); };
  const record = () => {
    const list = open.map((t) => `${t.t} (due ${t.due}${t.status === "Overdue" ? ", overdue" : ""})`).join("; ");
    useGrc.getState().log({
      action: "recorded a reminder for", object: person.name, module: REMINDER.module, category: REMINDER.category, dept: person.dept,
      detail: `${open.length} open ${open.length === 1 ? "task" : "tasks"}${list ? `: ${list}` : ""}.${note.trim() ? ` Note: ${note.trim()}` : ""} No email was sent.`,
    });
    setDone(true);
  };
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4" onClick={close}>
      <div className="absolute inset-0 bg-[rgba(27,34,54,0.34)] backdrop-blur-[3px]" />
      <div role="dialog" aria-modal="true" aria-label={`Remind ${person.name}`} className="relative bg-white rounded-2xl shadow-2xl w-full max-w-md p-6" onClick={(e) => e.stopPropagation()}>
        {!done ? (
          <>
            <div className="flex items-center justify-between mb-1"><h3 className="font-semibold text-slate-100">Record a reminder for {person.name}</h3><button type="button" onClick={close} aria-label="Close" className="text-slate-400 hover:text-slate-200"><X size={18} /></button></div>
            <p className="text-sm text-slate-400 mb-3">About their {open.length} open {open.length === 1 ? "task" : "tasks"}. The reminder is written to the Activity Log and shown on their card on this page.</p>
            <div className="rounded-xl bg-amber-900 text-amber-300 px-3 py-2 text-sm flex items-start gap-2 mb-3">
              <MailX size={15} className="flex-shrink-0 mt-0.5" />
              <span>No email or message is sent by this prototype. Tell {person.name.split(" ")[0]} yourself as well.</span>
            </div>
            {open.length > 0 && (
              <ul className="text-sm text-slate-300 bg-inset rounded-xl px-3 py-2 space-y-1 mb-3 max-h-40 overflow-y-auto">
                {open.map((t, i) => <li key={i} className="flex justify-between gap-3"><span>{t.t}</span><span className={`text-xs whitespace-nowrap ${t.status === "Overdue" ? "text-rose-300 font-medium" : "text-slate-400"}`}>due {t.due}</span></li>)}
              </ul>
            )}
            <label className="text-xs font-medium text-slate-400" htmlFor="reminder-note">Note to record with it (optional)</label>
            <textarea id="reminder-note" value={note} onChange={(e) => setNote(e.target.value)} rows={3} className="mt-1 w-full rounded-xl border border-slate-700 px-3 py-2 text-sm focus:outline-none focus:border-teal-400" />
            <button type="button" onClick={record} className="mt-4 w-full btn-primary text-white rounded-xl py-2.5 text-sm font-semibold flex items-center justify-center gap-2 transition-colors"><BellRing size={14} /> Record the reminder</button>
          </>
        ) : (
          <div className="text-center py-4">
            <CheckCircle2 size={36} className="text-emerald-500 mx-auto mb-3" />
            <div className="font-semibold text-slate-100">Reminder recorded for {person.name}</div>
            <p className="text-sm text-slate-400 mt-1">It is in the Activity Log and on their card on this page. No email was sent.</p>
            <button type="button" onClick={close} className="mt-4 text-sm font-medium text-teal-300 hover:underline">Done</button>
          </div>
        )}
      </div>
    </div>
  );
};
