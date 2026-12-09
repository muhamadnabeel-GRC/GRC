"use client";
import { useState } from "react";
import { ShieldAlert, X } from "lucide-react";
import { FIELD_LABEL, type FloorViolation } from "@/lib/linkage";

interface IntegrityGuardModalProps {
  assetName: string;
  violations: FloorViolation[];
  /** Use the system minimum for every blocked field. */
  onApplyMinimum: () => void;
  /** Keep the lower rating; the justification is logged against each field. */
  onOverride: (justification: string) => void;
  onCancel: () => void;
}

const MIN_JUSTIFICATION = 20;

/**
 * Blocks a rating that falls below what an asset's linked critical processes
 * and risks require. The user either accepts the system minimum or records a
 * justified, consented override that goes to the audit trail.
 */
export const IntegrityGuardModal = ({ assetName, violations, onApplyMinimum, onOverride, onCancel }: IntegrityGuardModalProps) => {
  const [mode, setMode] = useState<"choose" | "override">("choose");
  const [why, setWhy] = useState("");
  const [consent, setConsent] = useState(false);
  const canOverride = why.trim().length >= MIN_JUSTIFICATION && consent;

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4" onClick={onCancel}>
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
      <div className="relative w-full max-w-lg glass-card rounded-2xl p-6 !bg-[#0e2329]" onClick={(e) => e.stopPropagation()}>
        <button onClick={onCancel} className="absolute right-4 top-4 text-slate-400 hover:text-slate-200" aria-label="Close">
          <X size={18} />
        </button>
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl flex items-center justify-center bg-amber-500/15 text-amber-300">
            <ShieldAlert size={18} />
          </span>
          <div>
            <div className="text-xs uppercase tracking-wide text-amber-300 font-semibold">Integrity check</div>
            <div className="font-semibold text-slate-100">{assetName} can’t be rated this low</div>
          </div>
        </div>
        <p className="text-sm text-slate-400 mt-3">
          This asset is linked to critical services and enterprise risks. Keystone sets a minimum rating from those links so the ISMS and BCMS stay consistent.
        </p>

        <div className="mt-4 space-y-2.5">
          {violations.map((v) => (
            <div key={v.field} className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-3">
              <div className="flex items-center justify-between text-sm">
                <span className="font-medium text-slate-100">{FIELD_LABEL[v.field]}</span>
                <span className="text-xs">
                  <span className="text-rose-300 font-semibold">{v.current}</span>
                  <span className="text-slate-500"> → minimum </span>
                  <span className="text-teal-300 font-semibold">{v.required}</span>
                </span>
              </div>
              <ul className="mt-1.5 space-y-0.5">
                {v.reasons.map((r) => (
                  <li key={r} className="text-xs text-slate-400 flex gap-1.5">
                    <span className="text-amber-400">•</span>
                    {r}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        {mode === "choose" ? (
          <div className="mt-5 flex flex-col sm:flex-row gap-2">
            <button onClick={onApplyMinimum} className="flex-1 rounded-xl px-4 py-2.5 text-sm font-semibold text-white bg-gradient-to-b from-teal-500 to-teal-700 hover:from-teal-400 hover:to-teal-600">
              Use the system minimum
            </button>
            <button onClick={() => setMode("override")} className="flex-1 rounded-xl px-4 py-2.5 text-sm font-medium text-amber-200 border border-amber-500/40 hover:bg-amber-500/10">
              Keep my rating (override)…
            </button>
          </div>
        ) : (
          <div className="mt-5">
            <label className="text-xs font-medium text-slate-400">Justification (min. {MIN_JUSTIFICATION} characters)</label>
            <textarea
              value={why}
              onChange={(e) => setWhy(e.target.value)}
              rows={3}
              autoFocus
              placeholder="Why is the lower rating appropriate despite the linked critical processes?"
              className="glass-field mt-1 w-full rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-amber-400"
            />
            <label className="mt-3 flex items-start gap-2 text-xs text-slate-300 cursor-pointer">
              <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 accent-amber-500" />
              I accept accountability for this override. I understand it is recorded in the audit trail and reported to the GRC Owner and CISO for review.
            </label>
            <div className="mt-4 flex gap-2">
              <button onClick={() => setMode("choose")} className="rounded-xl px-4 py-2.5 text-sm text-slate-300 hover:bg-white/5">
                Back
              </button>
              <button
                disabled={!canOverride}
                onClick={() => onOverride(why.trim())}
                className="flex-1 rounded-xl px-4 py-2.5 text-sm font-semibold text-slate-900 bg-amber-400 hover:bg-amber-300 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Record override
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
