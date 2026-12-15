"use client";
import type { ReactNode } from "react";
import { ShieldAlert, ShieldCheck } from "lucide-react";
import type { AssetCommand, RiskCommand, SoaCommand, TreatmentState } from "@/lib/isms";
import { toast } from "@/lib/toast";
import { useGrc } from "@/store/grc";
import { useIsms } from "@/store/isms";

export const todayIso = () => new Date().toISOString().slice(0, 10);

export type Tone = "ok" | "warn" | "bad" | "muted" | "info";

const TONE: Record<Tone, string> = {
  ok: "bg-emerald-900 text-emerald-300",
  warn: "bg-amber-900 text-amber-300",
  bad: "bg-rose-900 text-rose-300",
  muted: "bg-inset-2 text-slate-400",
  info: "bg-teal-900 text-teal-200",
};

/** A small tinted status chip. */
export const TonePill = ({ tone, children, title }: { tone: Tone; children: ReactNode; title?: string }) => (
  <span title={title} className={`inline-flex items-center gap-1 text-[11px] rounded-full px-2 py-0.5 font-medium whitespace-nowrap ${TONE[tone]}`}>{children}</span>
);

/** The result of the appetite check on an asset risk. */
export const AppetiteFlag = ({ state, short }: { state: TreatmentState; short?: boolean }) => (
  <span data-appetite={state.code} title={state.detail} className={`inline-flex items-center gap-1 text-[11px] rounded-full px-2 py-0.5 font-medium whitespace-nowrap ${TONE[state.tone]}`}>
    {state.above ? <ShieldAlert size={11} /> : state.code === "within" ? <ShieldCheck size={11} /> : null}
    {short ? (state.above ? "Above appetite" : state.label) : state.label}
  </span>
);

/** Tone of a workflow status. */
export const statusTone = (status: string): Tone =>
  /sent back|returned/i.test(status) ? "bad" : /^with |in review|awaiting/i.test(status) ? "warn" : /recorded|confirmed|approved/i.test(status) ? "ok" : "muted";

/** Applies a step to an asset risk as the acting user and says what happened. True when it went through. */
export const runRisk = (id: string, cmd: RiskCommand, done?: string): boolean => {
  const res = useGrc.getState().ismsRiskCommand(id, cmd);
  if (!res.ok) {
    toast(res.error, "error");
    return false;
  }
  if (done) toast(done, "success");
  return true;
};

export const runAsset = (id: string, cmd: AssetCommand, done?: string): boolean => {
  const res = useGrc.getState().assetCommand(id, cmd);
  if (!res.ok) {
    toast(res.error, "error");
    return false;
  }
  if (done) toast(done, "success");
  return true;
};

export const runSoa = (cmd: SoaCommand, done?: string): boolean => {
  const res = useIsms.getState().soaCommand(cmd);
  if (!res.ok) {
    toast(res.error, "error");
    return false;
  }
  if (done) toast(done, "success");
  return true;
};

/** A label over a small block of form controls. */
export const Label = ({ children }: { children: ReactNode }) => <div className="text-xs font-medium text-slate-400 mb-1">{children}</div>;

/** One line of a read-only summary. */
export const Row = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="flex gap-3 text-sm py-1">
    <div className="w-36 flex-shrink-0 text-xs text-slate-500 pt-0.5">{label}</div>
    <div className="text-slate-100 min-w-0 flex-1">{children}</div>
  </div>
);
