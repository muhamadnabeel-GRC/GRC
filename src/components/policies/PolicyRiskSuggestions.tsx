"use client";

import { useState } from "react";
import { ArrowRight, ScrollText, Sparkles } from "lucide-react";
import { SuggestionCard } from "@/components/policies/SuggestionCard";
import { Card } from "@/components/ui/Card";
import { ORG_WIDE } from "@/lib/policyReview";
import { useGrc } from "@/store/grc";
import type { Navigate, PolicyRiskSuggestion } from "@/types/domain";

interface Props {
  /** Department currently chosen on the risk form. */
  dept: string;
  /** True when the user can only work in this one department. */
  lockedDept?: boolean;
  /** Suggestion currently loaded into the form, if any. */
  activeId?: string;
  onUse: (s: PolicyRiskSuggestion) => void;
  navigate: Navigate;
}

/**
 * Identify a Risk: risks proposed from the department's own policies and
 * procedures (plus organization-wide documents), ready to load into the form.
 */
export const PolicyRiskSuggestions = ({ dept, lockedDept, activeId, onUse, navigate }: Props) => {
  const all = useGrc((s) => s.policySuggestions);
  const policies = useGrc((s) => s.policies);
  const setStatus = useGrc((s) => s.setSuggestionStatus);
  const [showAll, setShowAll] = useState(false);

  // Retired documents no longer count, and their suggestions are closed.
  const live = policies.filter((d) => !d.retired);
  const mine = all.filter((s) => s.status === "new" && s.id !== activeId && (s.dept === dept || s.dept === ORG_WIDE) && live.some((d) => d.id === s.docId));
  const docCount = live.filter((d) => d.dept === dept || d.dept === ORG_WIDE).length;
  const shown = showAll ? mine : mine.slice(0, 2);
  const title = (id: string) => policies.find((d) => d.id === id)?.title;
  const toPolicies = () => navigate({ module: "Policies & Procedures" });

  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-center gap-2">
        <Sparkles size={16} className="text-violet-300" />
        <span className="font-semibold text-slate-100">Suggested from your policies &amp; procedures</span>
        <span className="text-xs rounded-full px-2 py-0.5 bg-inset text-slate-300">{dept}</span>
        {mine.length > 0 && <span className="text-xs rounded-full px-2 py-0.5 font-semibold" style={{ background: "#d5a34a", color: "#372b10" }}>{mine.length} suggested {mine.length === 1 ? "risk" : "risks"} to review</span>}
        <button onClick={toPolicies} className="ml-auto text-xs text-teal-300 hover:text-teal-200 flex items-center gap-1"><ScrollText size={13} /> Policies &amp; Procedures <ArrowRight size={12} /></button>
      </div>
      <p className="text-sm text-slate-400 mt-1">
        Risks found by reading {lockedDept ? "your department's" : `the ${dept} department's`} documents, and those that apply to everyone. Choose one to fill in the form below, then check it and submit.
        {!lockedDept && " Change the department on the form to see another department's suggestions."}
      </p>

      {mine.length === 0 ? (
        <div className="mt-3 rounded-xl border border-dashed border-slate-700 px-4 py-4 text-sm text-slate-400 flex flex-wrap items-center gap-3">
          <span className="flex-1 min-w-[220px]">
            {docCount === 0 ? `There are no current policies or procedures for ${dept} yet.` : `Nothing waiting for ${dept}: every suggestion from its ${docCount} document${docCount === 1 ? "" : "s"} has been handled.`}
          </span>
          <button onClick={toPolicies} className="text-xs font-semibold text-white bg-teal-600 hover:bg-teal-500 rounded-lg px-3 py-1.5">Open the document library</button>
        </div>
      ) : (
        <div className="mt-3 space-y-2">
          {shown.map((s) => (
            <SuggestionCard key={s.id} s={s} docTitle={title(s.docId)} compact useLabel="Use this" onUse={() => onUse(s)} onDismiss={() => setStatus(s.id, "dismissed")} />
          ))}
          {mine.length > 2 && (
            <button onClick={() => setShowAll((v) => !v)} className="text-xs text-teal-300 hover:text-teal-200">{showAll ? "Show fewer" : `Show all ${mine.length} suggestions`}</button>
          )}
        </div>
      )}
    </Card>
  );
};
