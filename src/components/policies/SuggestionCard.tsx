"use client";

import { Check, FileText, Plus, RotateCcw, X } from "lucide-react";
import { TierBadge } from "@/components/ui/TierBadge";
import { ORG_WIDE, riskStatement } from "@/lib/policyReview";
import type { PolicyRiskSuggestion } from "@/types/domain";

interface Props {
  s: PolicyRiskSuggestion;
  /** Shown as "From: …" when the card is not already inside its document. */
  docTitle?: string;
  useLabel?: string;
  onUse: () => void;
  onDismiss: () => void;
  onRestore?: () => void;
  onOpenRisk?: () => void;
  /** Tighter layout for use above the risk form. */
  compact?: boolean;
}

/** One risk proposed from a policy or procedure, with the reason and where it came from. */
export const SuggestionCard = ({ s, docTitle, useLabel = "Add to risk register", onUse, onDismiss, onRestore, onOpenRisk, compact }: Props) => {
  const done = s.status !== "new";
  return (
    <div className={`rounded-xl border p-3.5 ${done ? "border-slate-700/60 bg-slate-900/20" : "border-violet-400/25 bg-violet-500/[0.05]"}`}>
      <div className="flex flex-wrap items-center gap-2">
        <span className={`text-sm font-semibold ${done ? "text-slate-400" : "text-slate-100"}`}>{s.title}</span>
        <TierBadge tier={s.tier} />
        <span className="text-[11px] rounded-full px-2 py-0.5 bg-slate-700/60 text-slate-300">{s.category}</span>
        <span className="text-[11px] text-slate-400">{s.dept === ORG_WIDE ? "All departments" : s.dept}</span>
      </div>
      {!done && compact && (
        <>
          <p className="text-sm text-slate-300 mt-1.5 leading-relaxed">{riskStatement(s)}</p>
          <p className="text-xs text-slate-400 mt-1.5 flex items-start gap-1.5">
            <FileText size={12} className="mt-0.5 flex-shrink-0 text-slate-500" />
            <span>{docTitle ? <><span className="text-slate-200 font-medium">{docTitle}</span> · </> : null}{s.source}. {s.why}</span>
          </p>
        </>
      )}
      {!done && !compact && (
        <>
          <p className="text-sm text-slate-300 mt-2 leading-relaxed">{riskStatement(s)}</p>
          <div className="mt-2 grid sm:grid-cols-2 gap-2 text-xs">
            <div className="rounded-lg bg-slate-900/40 border border-slate-700/60 px-2.5 py-2">
              <div className="text-slate-500 flex items-center gap-1"><FileText size={11} /> Where it comes from</div>
              <div className="text-slate-300 mt-0.5">{docTitle ? <><span className="text-slate-200 font-medium">{docTitle}</span> · </> : null}{s.source}</div>
            </div>
            <div className="rounded-lg bg-slate-900/40 border border-slate-700/60 px-2.5 py-2">
              <div className="text-slate-500">Why it matters</div>
              <div className="text-slate-300 mt-0.5">{s.why}</div>
            </div>
          </div>
        </>
      )}
      <div className={`${compact ? "mt-2.5" : "mt-3"} flex flex-wrap items-center gap-2`}>
        {s.status === "new" && (
          <>
            <button onClick={onUse} className="text-xs font-semibold text-white bg-teal-600 hover:bg-teal-500 rounded-lg px-3 py-1.5 transition-colors flex items-center gap-1.5"><Plus size={13} /> {useLabel}</button>
            <button onClick={onDismiss} className="text-xs font-medium text-slate-300 border border-slate-600 hover:border-slate-400 rounded-lg px-3 py-1.5 transition-colors flex items-center gap-1.5"><X size={13} /> Not relevant</button>
          </>
        )}
        {s.status === "added" && (
          <span className="text-xs text-emerald-300 flex items-center gap-1.5">
            <Check size={13} /> Added to the risk register
            {s.riskId && (onOpenRisk ? <button onClick={onOpenRisk} className="font-mono underline underline-offset-2 hover:text-emerald-200">{s.riskId}</button> : <span className="font-mono">{s.riskId}</span>)}
          </span>
        )}
        {s.status === "dismissed" && (
          <>
            <span className="text-xs text-slate-500">Marked not relevant</span>
            {onRestore && <button onClick={onRestore} className="text-xs text-slate-300 hover:text-white flex items-center gap-1"><RotateCcw size={12} /> Bring back</button>}
          </>
        )}
      </div>
    </div>
  );
};
