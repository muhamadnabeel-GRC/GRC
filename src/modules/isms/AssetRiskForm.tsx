"use client";
import { useState } from "react";
import { Save, Send } from "lucide-react";
import { IsmsRiskComposer } from "@/components/ai/IsmsRiskComposer";
import { InfoTip } from "@/components/ui/InfoTip";
import { NextHint, Reveal } from "@/components/ui/Reveal";
import { CiaChips } from "@/components/ui/ScoreChip";
import { LEAD, classificationLabel, isChampionOf, isHeadOf, isLead, ratingOf, residualOf, riskGaps, type AssetRiskInput } from "@/lib/isms";
import { CONTROL_BANDS, IMPACT_SCALE, LIKELIHOOD_SCALE, RESIDUAL_RISK_LEVEL, controlAdequacyLabel, inherentRating, inherentScore } from "@/lib/methodology";
import { isAboveAppetite } from "@/lib/settings";
import { toast } from "@/lib/toast";
import { AttentionPill, LevelPill, ghostBtn, inputCls, primaryBtn, selectCls } from "@/modules/erm/parts";
import { useGrc } from "@/store/grc";
import type { Asset, AssetRiskRating, CiaProperty, InfosecRisk } from "@/types/domain";
import { Label, TonePill } from "./shared";

const CIA: { k: CiaProperty; label: string }[] = [{ k: "C", label: "Confidentiality" }, { k: "I", label: "Integrity" }, { k: "A", label: "Availability" }];

const Scale = ({ name, value, onChange, options }: { name: string; value: number; onChange: (v: number) => void; options: readonly { v: number; label: string; text?: string }[] }) => (
  <div className="grid grid-cols-5 gap-1.5" role="radiogroup" aria-label={name}>
    {options.map((o) => (
      <button key={o.v} type="button" role="radio" aria-checked={value === o.v} title={o.text} onClick={() => onChange(o.v)}
        className={`rounded-xl border px-1.5 py-2 text-center transition-colors ${value === o.v ? "border-teal-400/70 bg-teal-500/10" : "border-slate-700 bg-slate-800 hover:border-slate-500"}`}>
        <div className="text-sm font-semibold text-slate-100">{o.v}</div>
        <div className="text-[11px] text-slate-400 leading-tight">{o.label}</div>
      </button>
    ))}
  </div>
);

/** What a rating comes to: inherent rating, residual level and the appetite check, worked out as the user chooses. */
export const RatingResult = ({ rating }: { rating: AssetRiskRating }) => {
  const settings = useGrc((s) => s.settings);
  if (!rating.impact || !rating.likelihood) return null;
  const score = inherentScore(rating.likelihood, rating.impact);
  const residual = residualOf({ inherent: score, ctrl: rating.ctrl });
  const above = isAboveAppetite(residual, settings);
  return (
    <div className="rounded-xl bg-inset px-3.5 py-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
      <span className="inline-flex items-center gap-2 text-slate-300">Before controls <LevelPill level={inherentRating(score)} /> <InfoTip term="Inherent rating" text="Impact plus likelihood gives a score from 2 to 10. 9 or more is Extreme, 7 or 8 Significant, 6 Moderate and 5 or less Low." size={11} /></span>
      <span className="inline-flex items-center gap-2 text-slate-300">With existing controls <AttentionPill level={residual} /> <InfoTip k="residual" size={11} /></span>
      <span className="text-slate-400">{RESIDUAL_RISK_LEVEL[residual]} residual risk</span>
      {above
        ? <TonePill tone="bad" title={`The appetite limit is ${settings.appetiteLimit}.`}>Above appetite: a treatment decision will be required</TonePill>
        : <TonePill tone="ok" title={`The appetite limit is ${settings.appetiteLimit}.`}>Within appetite: monitoring only</TonePill>}
    </div>
  );
};

/** What is affected, impact and likelihood. */
export const RateFields = ({ rating, set }: { rating: AssetRiskRating; set: (patch: Partial<AssetRiskRating>) => void }) => (
  <div className="space-y-3">
    <div>
      <Label>What would be affected? <InfoTip k="cia" size={11} /></Label>
      <div className="flex flex-wrap gap-2">
        {CIA.map(({ k, label }) => {
          const on = rating.affects.includes(k);
          return (
            <button key={k} type="button" aria-pressed={on} onClick={() => set({ affects: on ? rating.affects.filter((x) => x !== k) : [...rating.affects, k] })}
              className={`rounded-xl border px-3 py-1.5 text-sm transition-colors inline-flex items-center gap-1.5 ${on ? "border-teal-400/70 bg-teal-500/10 text-slate-50 font-medium" : "border-slate-700 bg-slate-800 text-slate-300 hover:border-slate-500"}`}>
              {label} <InfoTip k={k} size={11} />
            </button>
          );
        })}
      </div>
    </div>
    <div className="grid md:grid-cols-2 gap-4">
      <div>
        <Label>Impact if it happens</Label>
        <Scale name="Impact" value={rating.impact} onChange={(v) => set({ impact: v })} options={IMPACT_SCALE} />
      </div>
      <div>
        <Label>Likelihood <InfoTip term="Likelihood" text="How likely the threat is to succeed given the weakness, before the existing controls are counted. Point at a number to read what it means." size={11} /></Label>
        <Scale name="Likelihood" value={rating.likelihood} onChange={(v) => set({ likelihood: v })} options={LIKELIHOOD_SCALE} />
      </div>
    </div>
  </div>
);

/** The existing controls in words, and how strong they are. */
export const ControlFields = ({ rating, set }: { rating: AssetRiskRating; set: (patch: Partial<AssetRiskRating>) => void }) => (
  <div className="grid md:grid-cols-[1fr_16rem] gap-3">
    <div>
      <Label>Existing controls</Label>
      <textarea value={rating.controls} onChange={(e) => set({ controls: e.target.value })} rows={2} className={inputCls.replace("mt-1 ", "")} placeholder="What already protects the asset against this. Write “None” if nothing does." />
    </div>
    <div>
      <Label>How strong are they? <InfoTip term="Control rating" text={<>1 is strongest and 10 is weakest, the same scale as enterprise risk.{CONTROL_BANDS.map((b) => <span key={b.from} className="block mt-1"><b>{b.from}–{b.to} {b.adequacy.split("-")[1]}:</b> {b.text}</span>)}</>} size={11} /></Label>
      <select value={rating.ctrl} onChange={(e) => set({ ctrl: Number(e.target.value) })} className={selectCls.replace("mt-1 ", "")} aria-label="Control rating">
        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => <option key={n} value={n}>{controlAdequacyLabel(n)}</option>)}
      </select>
    </div>
  </div>
);

interface AssetRiskFormProps {
  assets: Asset[];
  /** A draft to carry on with. Leave out to record a new asset risk. */
  draft?: InfosecRisk;
  /** Asset chosen before the form opened. */
  presetAsset?: string;
  onDone: (id: string) => void;
  onCancel: () => void;
}

/** Record an asset risk step by step: asset, threat and vulnerability, rating, controls. Works without the AI helper. */
export const AssetRiskForm = ({ assets, draft, presetAsset, onDone, onCancel }: AssetRiskFormProps) => {
  const user = useGrc((s) => s.user);
  const mine = assets.filter((a) => isLead(user) || isHeadOf(user, a.dept) || isChampionOf(user, a.dept));
  const start = draft ? ratingOf(draft) : { impact: 0, likelihood: 0, affects: [] as CiaProperty[], ctrl: 5, controls: "" };
  const [f, setF] = useState<AssetRiskInput>({ asset: draft?.asset ?? presetAsset ?? "", threat: draft?.threat ?? "", vuln: draft?.vuln ?? "", owner: draft?.treatOwner ?? "", ...start });
  const set = (patch: Partial<AssetRiskInput>) => setF((x) => ({ ...x, ...patch }));
  const asset = assets.find((a) => a.name === f.asset);
  const described = f.threat.trim().length >= 3 && f.vuln.trim().length >= 3;
  const rated = f.affects.length > 0 && f.impact > 0 && f.likelihood > 0;
  const owner = f.owner.trim() || asset?.owner || "";
  const reviewer = isLead(user) ? `the Head of ${asset?.dept ?? "the asset's department"}` : `the ${LEAD}`;

  if (!mine.length) {
    return <div className="text-sm text-slate-400">Asset risks are recorded by the Champion or Head of the asset&apos;s department, or by the {LEAD}. Choose one of those roles in the header to record one.</div>;
  }

  const save = (send: boolean) => {
    const store = useGrc.getState();
    const input: AssetRiskInput = { ...f, owner, impact: f.impact || 1, likelihood: f.likelihood || 1 };
    let id = draft?.id;
    if (draft) {
      const res = store.ismsRiskCommand(draft.id, { type: "edit", patch: input });
      // Sending an unchanged draft is fine.
      if (!res.ok && !(send && res.error === "Nothing was changed.")) return toast(res.error, "error");
    } else {
      const res = store.addIsmsRisk(input);
      if (!res.ok) return toast(res.error, "error");
      id = res.risk.id;
    }
    if (!id) return;
    if (send) {
      const res = store.ismsRiskCommand(id, { type: "submit" });
      if (!res.ok) {
        toast(`${id} is saved as a draft. ${res.error}`, "error");
        return onDone(id);
      }
      toast(`${id} sent to ${reviewer} for review`, "success");
    } else toast(`${id} saved as a draft. Nothing is sent until you send it for review`, "success");
    onDone(id);
  };

  const preview: InfosecRisk = { id: "", erm: null, asset: f.asset, threat: f.threat, vuln: f.vuln, C: 1, I: 1, A: 1, inherent: 0, ctrl: f.ctrl, treatOwner: owner, target: "", annex: "", linkType: "", impact: f.impact, likelihood: f.likelihood, affects: f.affects, controls: f.controls };
  const gaps = riskGaps(preview);

  return (
    <div className="space-y-4">
      {/* 1 · the asset */}
      <div>
        <Label>1 · Which asset is at risk?</Label>
        <select value={f.asset} onChange={(e) => set({ asset: e.target.value })} className={`${selectCls.replace("mt-1 ", "")} max-w-md`} aria-label="Asset">
          <option value="">Choose an asset…</option>
          {mine.map((a) => <option key={a.id} value={a.name}>{a.name} · {a.dept}</option>)}
        </select>
        {asset && (
          <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-slate-400">
            <CiaChips C={asset.C} I={asset.I} A={asset.A} size="sm" />
            <span>{asset.classification} · {asset.crit} · owner {asset.owner}</span>
            <TonePill tone={classificationLabel(asset).tone}>{classificationLabel(asset).label}</TonePill>
          </div>
        )}
      </div>

      {/* 2 · threat and vulnerability */}
      {!asset ? <NextHint label="Describe the threat and the vulnerability" when="This opens once you choose the asset." /> : (
        <Reveal className="space-y-3">
          <Label>2 · What could happen, and what makes it possible?</Label>
          <div className="grid md:grid-cols-2 gap-3">
            <div>
              <div className="text-[11px] text-slate-500 mb-1 flex items-center gap-1">Threat <InfoTip term="Threat" text="What could harm the asset: an event or someone's action. For example ransomware, a power failure, a supplier outage, a mistake by staff." size={11} /></div>
              <input value={f.threat} onChange={(e) => set({ threat: e.target.value })} className={inputCls.replace("mt-1 ", "")} placeholder="e.g. Ransomware" />
            </div>
            <div>
              <div className="text-[11px] text-slate-500 mb-1 flex items-center gap-1">Vulnerability <InfoTip term="Vulnerability" text="The weakness the threat would use: something missing, out of date or not enforced. For example unpatched software, shared passwords, no tested backup." size={11} /></div>
              <input value={f.vuln} onChange={(e) => set({ vuln: e.target.value })} className={inputCls.replace("mt-1 ", "")} placeholder="e.g. Unpatched middleware components" />
            </div>
          </div>
          <IsmsRiskComposer asset={f.asset} threat={f.threat} vuln={f.vuln} affects={f.affects} onUse={(s) => set(s)} />
        </Reveal>
      )}

      {/* 3 · rating */}
      {asset && (!described ? <NextHint label="Rate the impact and the likelihood" when="This opens once the threat and the vulnerability are described." /> : (
        <Reveal>
          <Label>3 · How serious is it before controls?</Label>
          <RateFields rating={f} set={set} />
        </Reveal>
      ))}

      {/* 4 · controls and owner */}
      {asset && described && (!rated ? <NextHint label="Existing controls and the risk owner" when="This opens once you choose what is affected, the impact and the likelihood." /> : (
        <Reveal className="space-y-3">
          <Label>4 · What already protects it, and who owns the risk?</Label>
          <ControlFields rating={f} set={set} />
          <div className="max-w-md">
            <div className="text-[11px] text-slate-500 mb-1">Risk owner</div>
            <input value={f.owner} onChange={(e) => set({ owner: e.target.value })} className={inputCls.replace("mt-1 ", "")} placeholder={asset.owner ? `${asset.owner} (the asset owner) unless you name someone else` : "Who is accountable for this risk"} />
          </div>
          <RatingResult rating={f} />
        </Reveal>
      ))}

      <div className="flex flex-wrap items-center gap-2 pt-1">
        {asset && f.threat.trim().length >= 3 && (
          <>
            <button type="button" onClick={() => save(true)} disabled={gaps.length > 0} className={primaryBtn} title={gaps.length ? `Still needed: ${gaps.join(", ")}` : undefined}><Send size={14} /> Save and send for review</button>
            <button type="button" onClick={() => save(false)} className={ghostBtn}><Save size={14} /> Save as a draft</button>
          </>
        )}
        <button type="button" onClick={onCancel} className="text-sm text-slate-400 hover:text-slate-200 px-2">Cancel</button>
        {asset && rated && gaps.length === 0 && <span className="text-xs text-slate-500">Next: {reviewer} reviews it and records it. You cannot review your own entry.</span>}
        {asset && described && rated && gaps.length > 0 && <span className="text-xs text-slate-500">Still needed before sending: {gaps.join(", ")}.</span>}
      </div>
    </div>
  );
};
