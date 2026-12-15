"use client";
import { useState } from "react";
import { ArrowRight, Bell } from "lucide-react";
import type { WorkItem } from "@/lib/mywork";
import { useMyWork } from "@/store/useMyWork";

interface Props {
  navigate: (go: WorkItem["go"]) => void;
  onOpenAll: () => void;
}

const DOT: Record<WorkItem["sev"], string> = { high: "#cb6765", med: "#d67e4a", low: "#d5a34a" };

/** The bell: how many things are waiting for the person signed in, and the most urgent of them. */
export const NotificationBell = ({ navigate, onOpenAll }: Props) => {
  const [open, setOpen] = useState(false);
  const items = useMyWork();
  const urgent = items.filter((i) => i.overdue || i.sev === "high").length;
  const label = items.length ? `${items.length} waiting for you${urgent ? `, ${urgent} overdue or high priority` : ""}` : "Nothing is waiting for you";
  return (
    <div className="relative">
      <button onClick={() => setOpen((v) => !v)} className="relative p-2.5 rounded-xl hover:bg-inset-2 transition-colors" title={label} aria-label={label} data-bell>
        <Bell size={16} className="text-slate-300" />
        {items.length > 0 && <span data-bell-count className={`absolute top-1 right-1 min-w-4 h-4 px-0.5 rounded-full text-white text-[9px] font-bold flex items-center justify-center ${urgent ? "bg-rose-500" : "bg-slate-500"}`}>{items.length}</span>}
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div className="absolute right-0 mt-2 w-96 bg-slate-800 border border-slate-700 rounded-2xl shadow-xl z-40 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-700">
              <div className="font-semibold text-slate-100 text-sm">Waiting for you</div>
              <div className="text-xs text-slate-400">{items.length} open{urgent ? ` · ${urgent} overdue or high priority` : ""}</div>
            </div>
            <div className="max-h-80 overflow-y-auto">
              {items.slice(0, 6).map((it) => (
                <button key={it.key} onClick={() => { navigate(it.go); setOpen(false); }} className="w-full text-left px-4 py-2.5 hover:bg-inset-2 border-b border-line flex gap-2.5">
                  <span className="w-2 h-2 rounded-full mt-1.5 flex-shrink-0" style={{ background: DOT[it.sev] }} />
                  <span className="min-w-0">
                    <span className="block text-sm text-slate-100">{it.what}</span>
                    <span className="block text-xs text-slate-400 truncate">{it.kind} · {it.id}{it.overdue ? " · overdue" : it.due ? ` · due ${it.due}` : ""}</span>
                  </span>
                </button>
              ))}
              {items.length === 0 && <div className="px-4 py-6 text-center text-sm text-slate-400">Nothing is waiting for you.</div>}
            </div>
            <button onClick={() => { onOpenAll(); setOpen(false); }} className="w-full px-4 py-2.5 text-sm font-medium text-teal-300 hover:bg-teal-900 transition-colors flex items-center justify-center gap-1.5">View all in My Work <ArrowRight size={13} /></button>
          </div>
        </>
      )}
    </div>
  );
};
