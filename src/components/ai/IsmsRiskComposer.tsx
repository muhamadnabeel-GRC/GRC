"use client";
import { useState } from "react";
import { CheckCircle2, Clock, Sparkles } from "lucide-react";
import { aiErrorText, callAI, parseJSON } from "@/lib/ai";
import { CIA_WORD } from "@/lib/isms";
import type { CiaProperty } from "@/types/domain";

interface Suggestion {
  threat: string;
  vuln: string;
  statement: string;
  tip?: string;
}

interface IsmsRiskComposerProps {
  asset: string;
  threat: string;
  vuln: string;
  affects: CiaProperty[];
  /** Puts the suggested wording into the form. Nothing is saved until the form is saved. */
  onUse: (s: { threat: string; vuln: string }) => void;
}

/**
 * Optional help with the wording of an asset risk. It only suggests text for
 * the threat and the vulnerability: the user decides whether to use it, and
 * the form works the same without it.
 */
export const IsmsRiskComposer = ({ asset, threat, vuln, affects, onUse }: IsmsRiskComposerProps) => {
  const [busy, setBusy] = useState(false);
  const [out, setOut] = useState<Suggestion | null>(null);
  const [err, setErr] = useState("");

  const run = async () => {
    setBusy(true);
    setErr("");
    setOut(null);
    const prompt = `You are an ISO 27001 information-security risk expert. Reword the user's draft into clear, plain language using the structure: "[Threat] could exploit [vulnerability] in [asset], leading to loss of [confidentiality/integrity/availability] and [business consequence]."
Draft:
- Asset: ${asset || "(none)"}
- Threat: ${threat || "(none)"}
- Vulnerability: ${vuln || "(none)"}
- Affects: ${affects.map((k) => CIA_WORD[k]).join(", ") || "(not chosen)"}
Return ONLY JSON, no markdown, keys: "threat" (concise threat phrase, at most 8 words), "vuln" (concise vulnerability phrase, at most 12 words), "statement" (one full sentence in the structure above), "tip" (one short best-practice tip).`;
    try {
      const j = parseJSON(await callAI(prompt)) as Partial<Suggestion> | null;
      if (j && typeof j.threat === "string" && typeof j.vuln === "string") setOut({ threat: j.threat, vuln: j.vuln, statement: typeof j.statement === "string" ? j.statement : "", tip: typeof j.tip === "string" ? j.tip : undefined });
      else setErr("The suggestion could not be read. Try again, or keep your own wording.");
    } catch (e) {
      setErr(aiErrorText(e));
    }
    setBusy(false);
  };

  return (
    <div className="rounded-xl border border-dashed border-slate-600 px-3.5 py-3">
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={run} disabled={busy || !asset || threat.trim().length < 3} className="text-xs font-semibold rounded-lg px-3 py-1.5 border border-slate-600 text-slate-200 hover:border-teal-400 disabled:opacity-50 inline-flex items-center gap-1.5">
          {busy ? <><Clock size={12} className="animate-spin" /> Working on it…</> : <><Sparkles size={12} /> Help me word this</>}
        </button>
        <span className="text-xs text-slate-500">Optional. An AI service suggests wording for the threat and the vulnerability; you decide whether to use it.</span>
      </div>
      {err && <div role="alert" className="text-xs text-rose-300 mt-2">{err}</div>}
      {out && (
        <div className="reveal mt-3 rounded-xl bg-inset p-3">
          {out.statement && <div className="text-sm text-slate-100">{out.statement}</div>}
          <div className="flex flex-wrap gap-2 mt-2 text-xs">
            <span className="bg-slate-800 rounded-full px-2 py-0.5 text-slate-300 border border-line">Threat: {out.threat}</span>
            <span className="bg-slate-800 rounded-full px-2 py-0.5 text-slate-300 border border-line">Vulnerability: {out.vuln}</span>
          </div>
          {out.tip && <div className="text-xs text-slate-400 mt-2">Tip: {out.tip}</div>}
          <div className="flex gap-2 mt-3">
            <button type="button" onClick={() => { onUse({ threat: out.threat, vuln: out.vuln }); setOut(null); }} className="text-xs font-semibold text-white btn-primary rounded-lg px-3 py-1.5 inline-flex items-center gap-1.5"><CheckCircle2 size={12} /> Use this wording</button>
            <button type="button" onClick={() => setOut(null)} className="text-xs rounded-lg px-3 py-1.5 border border-slate-600 text-slate-300">Keep mine</button>
          </div>
        </div>
      )}
    </div>
  );
};
