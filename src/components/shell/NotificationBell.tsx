// @ts-nocheck
import { useState } from "react";
import { ArrowRight, Bell } from "lucide-react";
import { buildMyWork } from "@/lib/mywork";
import { useGrc } from "@/store/grc";

/* ════════════════════ NOTIFICATION BELL ════════════════════ */
export const NotificationBell = ({ role, deptScope, navigate, onOpenAll }) => {
  const [open, setOpen] = useState(false);
  const drafts = useGrc(s => s.policyDrafts);
  const items = buildMyWork(role, deptScope, drafts);
  const high = items.filter(i => i.sev === "high");
  const sevDot = { high: "#f87171", med: "#fb923c", low: "#fbbf24" };
  return (
    <div className="relative">
      <button onClick={() => setOpen(v => !v)} className="relative p-2.5 rounded-xl hover:bg-slate-700 transition-colors" title="Notifications">
        <Bell size={16} className="text-slate-300" />
        {high.length > 0 && <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-rose-500 text-white text-[9px] font-bold flex items-center justify-center">{high.length}</span>}
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div className="absolute right-0 mt-2 w-80 bg-slate-800 border border-slate-700 rounded-2xl shadow-xl z-40 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-700 flex items-center justify-between"><span className="font-semibold text-slate-100 text-sm">Notifications</span><span className="text-xs text-slate-400">{items.length} open</span></div>
            <div className="max-h-80 overflow-y-auto">
              {items.slice(0, 6).map((it, i) => (
                <button key={i} onClick={() => { navigate(it.go); setOpen(false); }} className="w-full text-left px-4 py-2.5 hover:bg-slate-700 border-b border-slate-50 flex gap-2.5">
                  <span className="w-2 h-2 rounded-full mt-1.5 flex-shrink-0" style={{ background: sevDot[it.sev] }} />
                  <span className="min-w-0"><span className="block text-sm text-slate-100 truncate">{it.title}</span><span className="block text-xs text-slate-400 truncate">{it.kind} · {it.id}</span></span>
                </button>
              ))}
              {items.length === 0 && <div className="px-4 py-6 text-center text-sm text-slate-400">No open items ✓</div>}
            </div>
            <button onClick={() => { onOpenAll(); setOpen(false); }} className="w-full px-4 py-2.5 text-sm font-medium text-teal-300 hover:bg-teal-900 transition-colors flex items-center justify-center gap-1.5">View all in My Work <ArrowRight size={13} /></button>
          </div>
        </>
      )}
    </div>
  );
};
