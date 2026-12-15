"use client";
import { useState } from "react";
import { ArrowRight, Pencil, Plus, ShieldCheck, Trash2 } from "lucide-react";
import { AiTextAssist } from "@/components/ai/AiTextAssist";
import { Card } from "@/components/ui/Card";
import { CONTROL_BANDS, RESIDUAL_RISK_LEVEL, controlAdequacyLabel, controlIsAdequate } from "@/lib/methodology";
import { allowed, wfOf } from "@/lib/riskWorkflow";
import { isAboveAppetite } from "@/lib/settings";
import { residualIf, type RegisterRow } from "@/lib/riskRegister";
import { useGrc } from "@/store/grc";
import { RATE_COLORS, RES_COLORS } from "@/styles/theme";
import type { ControlAutomation, ControlFrequency, ControlType, RiskControl } from "@/types/domain";
import { Reveal } from "@/components/ui/Reveal";
import { AttentionPill, Box, Field, PickLayout, RiskList, StageFlow, StepHeader, ghostBtn, inputCls, primaryBtn, selectCls, useSelectedRisk } from "./parts";
import { RiskWorkflowCard, runRisk, todayIso } from "./workflow";

const TYPES: ControlType[] = ["Preventive", "Detective"];
const AUTOMATION: ControlAutomation[] = ["Manual", "System", "Combination"];
const FREQUENCY: ControlFrequency[] = ["Transactional", "Daily", "Weekly", "Monthly", "Quarterly", "Half-yearly", "Yearly"];
const blank = (): RiskControl => ({ ref: "", name: "", description: "", type: "Preventive", automation: "Manual", frequency: "Monthly", rating: 4, owner: "" });

export const ratingTone = (r: number) => (r >= 7 ? "text-rose-300" : controlIsAdequate(r) ? "text-emerald-300" : "text-amber-300");

/** 1–10 rating picker grouped into the five adequacy bands. */
export const RatingPicker = ({ value, onChange }: { value: number; onChange: (v: number) => void }) => (
  <div>
    <div className="grid grid-cols-5 gap-1.5">
      {CONTROL_BANDS.map((b) => (
        <div key={b.adequacy} className={`rounded-xl border p-1.5 ${value >= b.from && value <= b.to ? "border-teal-400/60 bg-teal-500/[0.07]" : "border-slate-700"}`}>
          <div className="flex gap-1">
            {[b.from, b.to].map((v) => (
              <button key={v} type="button" onClick={() => onChange(v)} aria-pressed={value === v} aria-label={`Rating ${v}: ${b.adequacy}`} className={`flex-1 rounded-lg py-1.5 text-sm font-bold transition-colors ${value === v ? "bg-teal-500 text-ink" : "bg-inset text-slate-300 hover:bg-slate-600"}`}>
                {v}
              </button>
            ))}
          </div>
          <div className={`text-[10px] text-center mt-1 leading-tight ${b.adequate ? "text-emerald-300" : b.from >= 7 ? "text-rose-300" : "text-amber-300"}`}>{b.adequacy.replace("-", " · ")}</div>
        </div>
      ))}
    </div>
    <p className="text-xs text-slate-400 mt-2">{CONTROL_BANDS.find((b) => value >= b.from && value <= b.to)?.text}</p>
  </div>
);

const ControlForm = ({ row, initial, onDone }: { row: RegisterRow; initial: RiskControl; onDone: () => void }) => {
  const [f, setF] = useState(initial);
  const set = <K extends keyof RiskControl>(k: K, v: RiskControl[K]) => setF((x) => ({ ...x, [k]: v }));
  const save = () => {
    if (!f.name.trim()) return;
    if (runRisk(row.id, { type: "saveControl", control: { ...f, name: f.name.trim() } }, initial.ref ? "Control updated in the assessment draft" : "Control added to the assessment draft")) onDone();
  };
  return (
    <div className="rounded-2xl border border-teal-400/30 bg-teal-500/[0.04] p-4 space-y-3">
      <div className="text-sm font-semibold text-teal-200">{initial.ref ? `Edit control ${initial.ref}` : "Add a control"}</div>
      <div className="grid md:grid-cols-3 gap-3">
        <Field label="Control name" className="md:col-span-2"><input value={f.name} onChange={(e) => set("name", e.target.value)} className={inputCls} placeholder="e.g. Monthly bank reconciliation" /></Field>
        <Field label="Control owner"><input value={f.owner ?? ""} onChange={(e) => set("owner", e.target.value)} className={inputCls} placeholder="Who runs it" /></Field>
      </div>
      <Field label="Control description" tip="Say what the control does. Add references (policy or procedure), any weaknesses you know about, and who owns it.">
        <textarea value={f.description} onChange={(e) => set("description", e.target.value)} rows={2} className={inputCls} placeholder="What it does · reference · known weaknesses" />
        <AiTextAssist kind="control" draft={f.description || f.name} context={row.statement} onApply={(t: string) => set("description", t)} />
      </Field>
      <div className="grid md:grid-cols-3 gap-3">
        <Field label="Control type" tip="Preventive controls stop the event from happening. Detective controls find it after it has happened.">
          <select value={f.type} onChange={(e) => set("type", e.target.value as ControlType)} className={selectCls}>{TYPES.map((x) => <option key={x}>{x}</option>)}</select>
        </Field>
        <Field label="Control automation" tip="Manual: done by a person. System: done by a system without a person. Combination: both.">
          <select value={f.automation} onChange={(e) => set("automation", e.target.value as ControlAutomation)} className={selectCls}>{AUTOMATION.map((x) => <option key={x}>{x}</option>)}</select>
        </Field>
        <Field label="Control frequency" tip="How often the control is performed. Transactional means every time the activity happens.">
          <select value={f.frequency} onChange={(e) => set("frequency", e.target.value as ControlFrequency)} className={selectCls}>{FREQUENCY.map((x) => <option key={x}>{x}</option>)}</select>
        </Field>
      </div>
      <Field label="Current control rating (1 is strongest, 10 is weakest)" tip="A control that exists on paper but is not followed counts as 5 or above.">
        <div className="mt-1.5"><RatingPicker value={f.rating} onChange={(v) => set("rating", v)} /></div>
      </Field>
      <div className="text-xs text-slate-400">With this rating alone the risk would need: <AttentionPill level={residualIf(row, f.rating)} /></div>
      <div className="flex gap-2">
        <button onClick={save} disabled={!f.name.trim()} className={primaryBtn}><ShieldCheck size={14} /> {initial.ref ? "Save changes" : "Add control"}</button>
        <button onClick={onDone} className={ghostBtn}>Cancel</button>
      </div>
    </div>
  );
};

const Detail = ({ row, onNext }: { row: RegisterRow; onNext: (id: string) => void }) => {
  const [editing, setEditing] = useState<RiskControl | null>(null);
  // The decision opens once a control is recorded, or the user says there are none.
  const [noneExist, setNoneExist] = useState(false);
  const user = useGrc((s) => s.user);
  const settings = useGrc((s) => s.settings);
  const w = wfOf(row, settings);
  const canEdit = allowed(row, user, settings, todayIso()).has("saveControl");
  const remove = (c: RiskControl) => runRisk(row.id, { type: "removeControl", ref: c.ref }, `Control ${c.ref} removed from the assessment draft`);
  const setNeeded = (v: boolean) => {
    const st = useGrc.getState();
    st.updateRisk(row.id, { mitigationNeeded: v });
    st.log({ action: "changed", object: row.id, module: "Enterprise Risk", category: "Treatment", dept: row.dept, detail: `Additional mitigation needed: ${v ? "Yes" : "No"}` });
  };
  const must = isAboveAppetite(row.residual, settings);
  const draft = !!w.assessment.pending;

  return (
    <div className="space-y-3">
      <Card className="p-4">
        <div className="text-xs text-slate-500 font-mono">{row.id} · {row.ref} · {row.category}</div>
        <div className="text-base font-semibold text-slate-100 mt-0.5">{row.title}</div>
        <div className="text-xs text-slate-500 mt-1">{row.dept} · {row.section} · owner {row.owner}</div>
        <div className="mt-3">
          <StageFlow
            steps={[
              { label: "Risk rating (inherent)", value: row.inherent, sub: `Impact ${row.I} · Likelihood ${row.L}`, fg: RATE_COLORS[row.inherent].text },
              { label: "Average control rating", value: row.hasControls ? row.ctrlRating : "—", sub: row.hasControls ? `${row.controls.length} control${row.controls.length === 1 ? "" : "s"}` : "none recorded" },
              { label: "Control adequacy", value: row.hasControls ? row.adequacy : "No controls", sub: row.hasControls ? undefined : "counted as 9" },
              { label: "Management attention (residual)", value: row.residual, bg: RES_COLORS[row.residual].bg, fg: RES_COLORS[row.residual].text },
              { label: "Risk rating (residual)", value: RESIDUAL_RISK_LEVEL[row.residual], sub: `Status: ${row.status}`, fg: RATE_COLORS[row.residualLevel].text },
            ]}
          />
        </div>
      </Card>

      <RiskWorkflowCard riskId={row.id} />

      <Box
        title="Current controls"
        hint="What already exists to prevent or detect this risk. Each control is rated; the risk takes the average."
        right={!editing && canEdit && <button onClick={() => setEditing(blank())} className={primaryBtn}><Plus size={14} /> Add control</button>}
      >
        {draft && <div className="mb-2 text-xs text-slate-400 bg-inset rounded-lg px-3 py-2">These controls are part of the assessment draft. The register keeps the released controls until the draft is approved and released.</div>}
        {row.controls.length === 0 && !editing && <div className="text-sm text-slate-400">No controls recorded yet, so the risk is treated as having none. Add what is in place today.</div>}
        <div className="space-y-2">
          {row.controls.map((c) =>
            editing?.ref === c.ref ? (
              <ControlForm key={c.ref} row={row} initial={c} onDone={() => setEditing(null)} />
            ) : (
              <div key={c.ref} className="rounded-xl border border-line bg-inset p-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-100"><span className="font-mono text-xs text-slate-500 mr-2">{c.ref}</span>{c.name}</div>
                    {c.description && <p className="text-xs text-slate-400 mt-1">{c.description}</p>}
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {[c.type, c.automation, c.frequency, c.owner ? `Owner: ${c.owner}` : null].filter(Boolean).map((x) => (
                        <span key={x} className="text-[11px] rounded-full px-2 py-0.5 bg-inset text-slate-300">{x}</span>
                      ))}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <span className={`text-xs font-semibold ${ratingTone(c.rating)}`}>{controlAdequacyLabel(c.rating)}</span>
                    {canEdit && <button onClick={() => setEditing(c)} aria-label={`Edit ${c.ref}`} className="text-slate-400 hover:text-teal-300"><Pencil size={14} /></button>}
                    {canEdit && <button onClick={() => remove(c)} aria-label={`Remove ${c.ref}`} className="text-slate-500 hover:text-rose-300"><Trash2 size={14} /></button>}
                  </div>
                </div>
              </div>
            ),
          )}
          {editing && !editing.ref && <ControlForm row={row} initial={editing} onDone={() => setEditing(null)} />}
        </div>
      </Box>

      {row.controls.length > 0 || noneExist || row.mitigationNeeded !== undefined ? (
        <Reveal>
        <Box title={must ? "Above appetite: mitigation is required" : "Additional mitigation needed?"} hint={must ? "The residual level is above the appetite limit." : "The residual level is within appetite. Decide whether you still want to improve it."} color={must || row.needsMitigation ? "#a3532b" : "#44a480"}>
          {must ? (
            <div className="flex flex-wrap items-center gap-3">
              <p className="text-sm text-slate-300 flex-1 min-w-[16rem]">
                A “{row.residual}” risk is above the appetite limit ({settings.appetiteLimit}). {draft ? "Once this assessment is released, it" : "It"} needs an approved mitigation plan within {settings.treatmentMonths} months, or an approved acceptance.
              </p>
              <button onClick={() => onNext(row.id)} className={ghostBtn}>{draft ? "See treatment" : "Plan treatment"} <ArrowRight size={14} /></button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              <div className="inline-flex rounded-xl bg-inset p-1" role="group" aria-label="Additional mitigation needed">
                {([["Yes", true], ["No", false]] as const).map(([l, v]) => (
                  <button key={l} disabled={!canEdit} onClick={() => setNeeded(v)} aria-pressed={row.needsMitigation === v} className={`text-sm rounded-lg px-4 py-1.5 font-medium transition-colors ${row.needsMitigation === v ? (v ? "bg-orange-500/25 text-orange-200" : "bg-emerald-500/20 text-emerald-200") : "text-slate-400 hover:text-slate-200"}`}>{l}</button>
                ))}
              </div>
              <p className="text-xs text-slate-400 flex-1 min-w-[16rem]">A “{row.residual}” risk does not require more controls. Choose Yes if you still want to improve it.</p>
              {row.needsMitigation && <button onClick={() => onNext(row.id)} className={ghostBtn}>Plan treatment <ArrowRight size={14} /></button>}
            </div>
          )}
        </Box>
        </Reveal>
      ) : (
        <div className="rounded-2xl border border-dashed border-slate-600 px-4 py-3 text-sm text-slate-500 flex flex-wrap items-center gap-x-3 gap-y-2">
          <span><span className="font-medium text-slate-400">Next: is more mitigation needed?</span> It opens once you add the first control.</span>
          {canEdit && <button onClick={() => setNoneExist(true)} className="text-teal-300 font-medium underline underline-offset-2">There are no controls in place</button>}
        </div>
      )}
    </div>
  );
};

interface Props {
  rows: RegisterRow[];
  deptScope: string | null;
  preferred: string | null;
  onNext: (id: string) => void;
}

/** Step 3 — the controls in place today, their ratings, and what that leaves (residual). */
export const ControlsPanel = ({ rows, deptScope, preferred, onNext }: Props) => {
  const [row, select] = useSelectedRisk(rows, preferred);
  return (
    <div className="space-y-4">
      <StepHeader n={3} title="Controls and reassessment — what is in place, and what risk is left" captured="Controls & Reassessment">
        Record each control that exists today and rate how well it works. The system averages the ratings and reads the <b>management attention level</b> from the residual matrix: the stronger the controls, the less attention the risk needs.
      </StepHeader>
      <PickLayout picked={!!row}>
        <RiskList
          rows={rows}
          selected={row?.id ?? null}
          onSelect={select}
          deptScope={deptScope}
          prompt="Start here: choose the risk whose controls you want to record."
          views={[
            { label: "All", test: () => true },
            { label: "No controls", test: (r) => !r.hasControls },
            { label: "Weak controls", test: (r) => r.hasControls && !controlIsAdequate(r.ctrlRating) },
          ]}
          badge={(r) => <AttentionPill level={r.residual} />}
        />
        {row && <Reveal key={row.id}><Detail row={row} onNext={onNext} /></Reveal>}
      </PickLayout>
    </div>
  );
};
