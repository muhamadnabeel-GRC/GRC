"use client";
import type { ReactNode } from "react";
import { X } from "lucide-react";
import { SidePanelSurface } from "@/components/ui/SidePanel";
import type { Command, Result } from "@/lib/actions";
import { useGrc } from "@/store/grc";
import type { ActionStatus } from "@/types/domain";

export const todayIso = () => new Date().toISOString().slice(0, 10);

/** Where a link in the tracker can take the user. */
export type Navigate = (to: { module: string; tab?: string }) => void;

/** Applies a step to a corrective action as the acting user. Returns the result so the form can show why it was refused. */
export const runAction = (id: string, cmd: Command): Result => useGrc.getState().actionCommand(id, cmd);

const chip = "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap";

const STATUS_TONE: Record<ActionStatus, string> = {
  Open: "bg-inset-2 text-slate-300",
  "In progress": "bg-amber-900 text-amber-300",
  "Awaiting verification": "bg-violet-900 text-violet-300",
  Closed: "bg-emerald-900 text-emerald-300",
  Cancelled: "bg-inset-2 text-slate-500",
};

export const StatusChip = ({ status }: { status: ActionStatus }) => <span className={`${chip} ${STATUS_TONE[status]}`}>{status}</span>;
export const OverdueChip = () => <span className={`${chip} bg-rose-900 text-rose-300`}>Overdue</span>;
export const PriorityChip = ({ priority }: { priority: string }) =>
  priority ? (
    <span className={`${chip} ${priority === "Critical" ? "bg-rose-900 text-rose-300" : priority === "High" ? "bg-orange-900 text-orange-300" : "bg-inset-2 text-slate-300"}`}>{priority}</span>
  ) : (
    <span className="text-xs text-slate-500">—</span>
  );
export const SourceChip = ({ children }: { children: ReactNode }) => <span className={`${chip} bg-inset-2 text-slate-300`}>{children}</span>;

/** A short coloured note: what the appetite check or a rule says about this record. */
export const Note = ({ tone, children }: { tone: "ok" | "warn" | "bad" | "muted"; children: ReactNode }) => {
  const c = { ok: "bg-emerald-900 text-emerald-300", warn: "bg-amber-900 text-amber-300", bad: "bg-rose-900 text-rose-300", muted: "bg-inset text-slate-400" }[tone];
  return <div className={`rounded-xl px-3 py-2 text-xs leading-relaxed ${c}`}>{children}</div>;
};

/** The message a form shows when the step was refused. */
export const FormError = ({ children }: { children: ReactNode }) => (children ? <div role="alert" className="text-xs font-medium text-rose-300 bg-rose-900 rounded-lg px-3 py-2">{children}</div> : null);

/** A panel that slides in from the right over the page. Clicking outside it, or the cross, closes it. */
export const Drawer = ({ label, onClose, children }: { label: string; onClose: () => void; children: ReactNode }) => (
  <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label={label} onClick={onClose}>
    <div className="absolute inset-0 bg-[rgba(27,34,54,0.34)] backdrop-blur-[3px]" />
    <SidePanelSurface width="max-w-2xl" className="bg-slate-800 p-6">
      {children}
    </SidePanelSurface>
  </div>
);

export const CloseButton = ({ onClose }: { onClose: () => void }) => (
  <button type="button" onClick={onClose} aria-label="Close" className="text-slate-400 hover:text-slate-200 flex-shrink-0">
    <X size={18} />
  </button>
);
