"use client";
import type { ReactNode } from "react";
import { AlertCircle, Eye, X } from "lucide-react";

/** A small form that opens over the page. Clicking outside or the cross closes it without saving. */
export const Dialog = ({ title, sub, onClose, children, wide = false }: { title: string; sub?: ReactNode; onClose: () => void; children: ReactNode; wide?: boolean }) => (
  <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 print:hidden" onClick={onClose}>
    <div className="absolute inset-0 bg-[rgba(27,34,54,0.34)] backdrop-blur-[3px]" />
    <div role="dialog" aria-modal="true" aria-label={title} className={`relative bg-white rounded-2xl shadow-2xl w-full ${wide ? "max-w-2xl" : "max-w-md"} p-6 max-h-[90vh] overflow-y-auto`} onClick={(e) => e.stopPropagation()}>
      <div className="flex items-start justify-between gap-3 mb-1">
        <h3 className="font-semibold text-slate-100 leading-snug">{title}</h3>
        <button type="button" onClick={onClose} aria-label="Close" className="text-slate-400 hover:text-slate-200 flex-shrink-0"><X size={18} /></button>
      </div>
      {sub && <p className="text-sm text-slate-400 mb-4">{sub}</p>}
      {children}
    </div>
  </div>
);

/** Why a step was refused, in the words the rule gave. */
export const Refusal = ({ children }: { children: ReactNode }) =>
  children ? (
    <div role="alert" className="mt-3 rounded-xl bg-rose-900 text-rose-300 px-3 py-2 text-sm flex items-start gap-2">
      <AlertCircle size={15} className="flex-shrink-0 mt-0.5" />
      <span>{children}</span>
    </div>
  ) : null;

/** Tells a reader that the page is read-only for them, and who can change it. */
export const ReadOnlyNote = ({ children }: { children: ReactNode }) => (
  <div className="rounded-xl border border-line bg-inset px-4 py-2.5 text-sm text-slate-300 flex items-start gap-2.5">
    <Eye size={15} className="text-slate-400 flex-shrink-0 mt-0.5" />
    <span>{children}</span>
  </div>
);

/** Marks a record that came with the demonstration data. */
export const SampleTag = () => <span className="text-[10px] font-medium uppercase tracking-wide rounded-full px-1.5 py-0.5 bg-inset-2 text-slate-400">sample</span>;

export const areaCls = "mt-1 w-full rounded-xl border border-slate-700 px-3 py-2 text-sm focus:outline-none focus:border-teal-400";
