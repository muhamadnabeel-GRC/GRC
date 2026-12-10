// @ts-nocheck
import { useEffect, useState } from "react";
import { AlertTriangle, GitBranch, ListChecks, Plus, Search, Shield } from "lucide-react";
import { MODULES } from "@/data/constants";

/* ════════════════════ COMMAND PALETTE (⌘K) ════════════════════ */
export const CommandPalette = ({ open, setOpen, navigate, risks, openRisk }) => {
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  useEffect(() => { if (open) { setQ(""); setSel(0); } }, [open]);
  const nav = MODULES.map(m => ({ type: "Navigate", label: m.name, icon: m.icon, run: () => navigate({ module: m.name }) }));
  const actions = [
    { type: "Action", label: "Report a risk", icon: Plus, run: () => navigate({ module: "Enterprise Risk", tab: "Identify a Risk" }) },
    { type: "Action", label: "Initiate a BIA", icon: Plus, run: () => navigate({ module: "Business Continuity", tab: "Business Impact Analysis" }) },
    { type: "Action", label: "Add an asset", icon: Plus, run: () => navigate({ module: "Information Security", tab: "Asset Inventory" }) },
    { type: "Action", label: "Report an incident", icon: AlertTriangle, run: () => navigate({ module: "Incidents & Issues", tab: "Report an incident" }) },
    { type: "Action", label: "Open the relationship graph", icon: GitBranch, run: () => navigate({ module: "Dashboard", tab: "Integrated Risk", view: "graph" }) },
    { type: "Action", label: "View my work", icon: ListChecks, run: () => navigate({ module: "My Work" }) },
    { type: "Action", label: "Open activity log", icon: GitBranch, run: () => navigate({ module: "Activity Log" }) },
  ];
  const recs = risks.map(r => ({ type: "Risk", label: `${r.id} · ${r.title}`, icon: Shield, run: () => openRisk(r) }));
  const all = [...actions, ...nav, ...recs];
  const ql = q.toLowerCase().trim();
  const results = (ql ? all.filter(x => x.label.toLowerCase().includes(ql) || x.type.toLowerCase().includes(ql)) : [...actions, ...nav]).slice(0, 9);
  useEffect(() => { setSel(0); }, [q]);
  useEffect(() => {
    if (!open) return;
    const h = (e) => {
      if (e.key === "ArrowDown") { e.preventDefault(); setSel(s => Math.min(s + 1, results.length - 1)); }
      else if (e.key === "ArrowUp") { e.preventDefault(); setSel(s => Math.max(s - 1, 0)); }
      else if (e.key === "Enter") { e.preventDefault(); const r = results[sel]; if (r) { r.run(); setOpen(false); } }
      else if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", h); return () => window.removeEventListener("keydown", h);
  }, [open, results, sel]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[90] flex items-start justify-center pt-24 px-4" onClick={() => setOpen(false)}>
      <div className="absolute inset-0 bg-slate-900/30" />
      <div className="relative w-full max-w-xl bg-slate-800 rounded-2xl shadow-2xl overflow-hidden" onClick={e => e.stopPropagation()}>
        <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-700">
          <Search size={17} className="text-slate-400" />
          <input autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder="Search modules, actions, risks…" className="flex-1 text-sm focus:outline-none text-slate-200 bg-transparent" />
          <kbd className="text-xs text-slate-400 bg-inset-2 rounded px-1.5 py-0.5">esc</kbd>
        </div>
        <div className="max-h-80 overflow-y-auto py-1.5">
          {results.length === 0 && <div className="px-4 py-6 text-center text-sm text-slate-400">No matches.</div>}
          {results.map((r, i) => (
            <button key={i} onMouseEnter={() => setSel(i)} onClick={() => { r.run(); setOpen(false); }}
              className={`w-full flex items-center gap-3 px-4 py-2.5 text-left transition-colors ${i === sel ? "bg-teal-900" : "hover:bg-inset-2"}`}>
              <r.icon size={15} className={i === sel ? "text-teal-300" : "text-slate-400"} />
              <span className="text-sm text-slate-100 flex-1 truncate">{r.label}</span>
              <span className="text-xs text-slate-400">{r.type}</span>
            </button>
          ))}
        </div>
        <div className="px-4 py-2 border-t border-slate-700 flex items-center gap-3 text-xs text-slate-400">
          <span><kbd className="bg-inset-2 rounded px-1">↑</kbd><kbd className="bg-inset-2 rounded px-1 ml-0.5">↓</kbd> navigate</span>
          <span><kbd className="bg-inset-2 rounded px-1">↵</kbd> select</span>
        </div>
      </div>
    </div>
  );
};
