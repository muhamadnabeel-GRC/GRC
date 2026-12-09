// @ts-nocheck
import React from "react";
import { ChevronRight } from "lucide-react";

export const Stepper = ({ steps, activeTab, onGo }) => (
  <div className="flex items-stretch gap-1.5 mb-5 overflow-x-auto pb-1">
    {steps.map((s, i) => {
      const active = s.tab === activeTab;
      const done = steps.findIndex(x => x.tab === activeTab) > i;
      return (
        <React.Fragment key={s.n}>
          <button onClick={() => onGo(s.tab)}
            className={`flex-1 min-w-36 text-left rounded-xl border px-3 py-2.5 transition-colors ${active ? "border-teal-600 bg-teal-900" : "border-slate-700 bg-slate-800 hover:border-teal-400"}`}>
            <div className="flex items-center gap-2">
              <span className={`w-5 h-5 rounded-full text-xs font-semibold flex items-center justify-center flex-shrink-0 ${active ? "bg-teal-700 text-white" : done ? "bg-teal-900 text-teal-300" : "bg-slate-700 text-slate-500"}`}>{s.n}</span>
              <span className={`text-sm font-semibold ${active ? "text-teal-300" : "text-slate-200"}`}>{s.label}</span>
            </div>
            <div className="text-xs text-slate-400 mt-1 leading-snug">{s.d}</div>
          </button>
          {i < steps.length - 1 && <div className="self-center text-slate-300 flex-shrink-0"><ChevronRight size={15} /></div>}
        </React.Fragment>
      );
    })}
  </div>
);
