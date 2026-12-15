"use client";
import { Fragment, useState } from "react";
import { ChevronDown, ClipboardPen, Plus } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { CardBand } from "@/components/ui/CardBand";
import { InfoTip, MoreInfo } from "@/components/ui/InfoTip";
import { StartHere } from "@/components/ui/Reveal";
import { TierBadge } from "@/components/ui/TierBadge";
import { LEAD, residualOf, riskDept, riskStatusLabel, riskWaitingOn, riskWf, treatmentOf } from "@/lib/isms";
import { appetiteStatement } from "@/lib/settings";
import { AttentionPill, primaryBtn } from "@/modules/erm/parts";
import { useGrc } from "@/store/grc";
import type { GlossaryKey } from "@/lib/glossary";
import type { Asset, InfosecRisk, Risk } from "@/types/domain";
import { AssetRiskDetail } from "./AssetRiskDetail";
import { AssetRiskForm } from "./AssetRiskForm";
import { AppetiteFlag, TonePill, statusTone, todayIso } from "./shared";

type View = "all" | "decision" | "review" | "drafts" | "above";

interface AssetRisksProps {
  /** Assets in view (already limited to the department for department users). */
  assets: Asset[];
  /** Asset risks in view. */
  isRisks: InfosecRisk[];
  /** The official enterprise register. */
  risks: Risk[];
  deptScope: string | null;
  openRisk: (r: Risk) => void;
  /** The asset risk that is open, kept by the module so other tabs can open one. */
  openId: string | null;
  setOpenId: (id: string | null) => void;
}

const HEAD: [string, GlossaryKey | null][] = [["", null], ["Asset risk", "ismsRisk"], ["Status", null], ["Residual", "residual"], ["Appetite check", null], ["Rolls up to", "rollUp"], ["Waiting for", null]];

/** The Risk Assessment tab: record an asset risk, see each one's status, level and appetite flag, and open one to work on it. */
export const AssetRisks = ({ assets, isRisks, risks, deptScope, openRisk, openId, setOpenId }: AssetRisksProps) => {
  const settings = useGrc((s) => s.settings);
  const allAssets = useGrc((s) => s.assets);
  const allRisks = useGrc((s) => s.risks);
  const [form, setForm] = useState<{ draftId?: string } | null>(null);
  const [view, setView] = useState<View>("all");
  const today = todayIso();

  const rows = isRisks.map((r) => ({ r, w: riskWf(r), t: treatmentOf(r, settings, today), waiting: riskWaitingOn(r, settings, today) }));
  const VIEWS: { id: View; label: string; test: (x: (typeof rows)[number]) => boolean }[] = [
    { id: "all", label: "All asset risks", test: () => true },
    { id: "decision", label: "Treatment decision required", test: (x) => x.t.actionNeeded },
    { id: "above", label: "Above appetite", test: (x) => x.t.above },
    { id: "review", label: "In review", test: (x) => x.w.status === "With information security lead" || x.w.status === "With Department Head" },
    { id: "drafts", label: "Drafts and sent back", test: (x) => x.w.status === "Draft" || x.w.status === "Returned" },
  ];
  const shown = rows.filter(VIEWS.find((v) => v.id === view)!.test);
  const draft = form?.draftId ? isRisks.find((r) => r.id === form.draftId) : undefined;
  const nDecision = rows.filter((x) => x.t.actionNeeded).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <MoreInfo label="How an asset risk is rated">
          Impact (1 to 5) plus likelihood (1 to 5) gives a score: 9 or more is Extreme, 7 or 8 Significant, 6 Moderate, 5 or less Low. The rating of the existing controls (1 strongest to 10 weakest) then gives the residual level, on the same table enterprise risk uses.
        </MoreInfo>
        <MoreInfo label="The appetite check">
          {appetiteStatement(settings).replace("an approved mitigation plan", "a treatment decision with actions")} For an asset risk the decision is to reduce it (actions go to Corrective Actions), accept it for a limited time (the Department Head acknowledges; the Risk Committee decides at Active Management), transfer it or avoid it. The check runs each time a risk is recorded.
        </MoreInfo>
        <MoreInfo label="Who does what">
          The Champion or Head of the asset&apos;s department prepares the entry. The {LEAD} reviews and records it. Nobody reviews their own entry: when the lead prepares one, the Department Head reviews it.
        </MoreInfo>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <StartHere>
          Start here: record an asset risk, or choose one below to open it. {isRisks.length} asset {isRisks.length === 1 ? "risk" : "risks"}{deptScope ? ` in ${deptScope}` : ""}{nDecision ? `, ${nDecision} ${nDecision === 1 ? "needs" : "need"} a treatment decision` : ""}.
        </StartHere>
        {!form && <button type="button" onClick={() => setForm({})} className={primaryBtn}><Plus size={14} /> Record an asset risk</button>}
      </div>

      {form && (
        <Card className="p-5">
          <span data-asset-risk-form className="block scroll-mt-4" />
          <CardBand icon={ClipboardPen} tone="teal" title={draft ? `Carry on with ${draft.id}` : "Record an asset risk"} hint="Four short steps: the asset, what could happen, how serious it is, and what already protects it. You can save a draft at any point after the threat is named." />
          <AssetRiskForm key={form.draftId ?? "new"} assets={assets} draft={draft} onCancel={() => setForm(null)} onDone={(id) => { setForm(null); setView("all"); setOpenId(id); }} />
        </Card>
      )}

      <Card className="overflow-x-auto">
        <div className="flex flex-wrap gap-1 px-3 pt-3">
          {VIEWS.map((v) => {
            const n = rows.filter(v.test).length;
            return (
              <button key={v.id} type="button" onClick={() => setView(v.id)} aria-pressed={view === v.id} className={`text-xs rounded-lg px-2.5 py-1.5 font-medium transition-colors ${view === v.id ? "bg-teal-900 text-teal-200" : "text-slate-400 hover:text-slate-200"}`}>
                {v.label} <span className="tabular-nums opacity-80">· {n}</span>
              </button>
            );
          })}
        </div>
        <table className="w-full text-sm mt-1">
          <thead>
            <tr className="text-left text-xs text-slate-400 uppercase tracking-wide">
              {HEAD.map(([h, k]) => <th key={h} className="px-4 py-3 font-medium whitespace-nowrap"><span className="inline-flex items-center gap-1">{h}{k && <InfoTip k={k} size={11} />}</span></th>)}
            </tr>
          </thead>
          <tbody>
            {shown.length === 0 && <tr><td colSpan={7} className="px-4 py-8 text-center text-sm text-slate-500">No asset risks in this view.</td></tr>}
            {shown.map(({ r, w, t, waiting }) => {
              const isOpen = openId === r.id;
              const parent = r.erm ? allRisks.find((x) => x.id === r.erm) : undefined;
              const official = parent ? risks.some((x) => x.id === parent.id) : false;
              const status = riskStatusLabel(r);
              return (
                <Fragment key={r.id}>
                  <tr data-asset-risk={r.id} onClick={() => setOpenId(isOpen ? null : r.id)} className={`border-t border-slate-700 cursor-pointer transition-colors ${isOpen ? "bg-teal-900/40" : "hover:bg-teal-900/25"}`}>
                    <td className="pl-4 py-3 text-slate-400 w-6"><ChevronDown size={14} className={`transition-transform ${isOpen ? "" : "-rotate-90"}`} /></td>
                    <td className="px-4 py-3 max-w-sm"><div className="font-medium text-slate-100">{r.threat}</div><div className="text-xs text-slate-500"><span className="font-mono">{r.id}</span> · {r.asset} · {riskDept(r, allAssets)}</div></td>
                    <td className="px-4 py-3"><TonePill tone={statusTone(status)}>{status}</TonePill></td>
                    <td className="px-4 py-3">{w.recordedBy ? <AttentionPill level={residualOf(r)} /> : <span className="text-xs text-slate-500" title="The level counts once the risk is recorded.">Not recorded</span>}</td>
                    <td className="px-4 py-3"><AppetiteFlag state={t} /></td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {parent ? (
                        <span className="inline-flex items-center gap-1.5"><TierBadge tier={parent.tier} compact /><button type="button" onClick={(e) => { e.stopPropagation(); openRisk(parent); }} className="text-xs text-teal-300 font-medium hover:underline">{parent.id}</button>{!official && <span className="text-[11px] text-slate-500">draft</span>}</span>
                      ) : <span className="text-xs text-slate-500">Not linked</span>}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-400 max-w-[14rem]">{waiting ? waiting.who : <span className="text-slate-500">Nobody: up to date</span>}</td>
                  </tr>
                  {isOpen && (
                    <tr className="bg-inset">
                      <td colSpan={7} className="px-4 py-4"><AssetRiskDetail risk={r} risks={risks} openRisk={openRisk} onEditDraft={(id) => { setForm({ draftId: id }); requestAnimationFrame(() => document.querySelector("[data-asset-risk-form]")?.scrollIntoView({ behavior: "smooth", block: "start" })); }} /></td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </Card>
    </div>
  );
};
