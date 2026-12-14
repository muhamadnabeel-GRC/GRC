"use client";
import { useRef, useState } from "react";
import { CalendarClock, Pencil, Plus, Trash2, Wrench } from "lucide-react";
import { AiTextAssist } from "@/components/ai/AiTextAssist";
import { Card } from "@/components/ui/Card";
import { controlAdequacyLabel, treatmentMandatory } from "@/lib/methodology";
import { deliveryLines, residualIf, type RegisterRow } from "@/lib/riskRegister";
import { toast } from "@/lib/toast";
import { useGrc } from "@/store/grc";
import { RATE_COLORS, RES_COLORS } from "@/styles/theme";
import type { RiskTreatment, TreatmentApproval, TreatmentEffectiveness, TreatmentStatus } from "@/types/domain";
import { RatingPicker, ratingTone } from "./ControlsPanel";
import { Disclosure, NextHint, Reveal } from "@/components/ui/Reveal";
import { AttentionPill, Box, Field, PickLayout, RiskList, StageFlow, StepHeader, ghostBtn, inputCls, primaryBtn, selectCls, useSelectedRisk } from "./parts";
import { gradCss } from "@/components/charts/gradients";

const STRATEGIES: [string, string][] = [
  ["Reduce", "Add or strengthen controls so the risk is less likely or less damaging."],
  ["Accept", "Live with the risk as it is, with the reason recorded and approved."],
  ["Transfer", "Share it with someone else, for example through insurance or a contract."],
  ["Avoid", "Stop the activity that creates the risk."],
];
const APPROVAL: TreatmentApproval[] = ["Proposed", "Approved"];
const STATUS: TreatmentStatus[] = ["Planned", "In Process", "Completed"];
const EFFECT: TreatmentEffectiveness[] = ["Not assessed", "Effective", "Partially effective", "Not effective"];
const blank = (owner: string): RiskTreatment => ({ ref: "", name: "", description: "", owner, start: "", end: "", cost: "", approval: "Proposed", status: "Planned", completion: 0, effectiveness: "Not assessed", rating: null, remarks: "" });

export const STATUS_TONE: Record<TreatmentStatus, string> = { Planned: "bg-slate-500/20 text-slate-300", "In Process": "bg-sky-500/20 text-sky-200", Completed: "bg-emerald-500/20 text-emerald-200" };

export const Progress = ({ value, overdue }: { value: number; overdue?: boolean }) => (
  <div className="flex items-center gap-2 min-w-[6rem]">
    <div className="flex-1 h-1.5 rounded-full bg-inset-2 overflow-hidden">
      <div className="h-full rounded-full" style={{ width: `${Math.min(100, Math.max(0, value))}%`, background: gradCss(value >= 100 ? "#44a480" : overdue ? "#cb6765" : "#4095c8") }} />
    </div>
    <span className="text-xs text-slate-300 w-9 text-right">{value}%</span>
  </div>
);

const TreatmentForm = ({ row, initial, onDone }: { row: RegisterRow; initial: RiskTreatment; onDone: () => void }) => {
  const [f, setF] = useState(initial);
  const set = <K extends keyof RiskTreatment>(k: K, v: RiskTreatment[K]) => setF((x) => ({ ...x, [k]: v }));
  const save = () => {
    if (!f.name.trim()) return;
    const st = useGrc.getState();
    const done = f.status === "Completed";
    st.saveTreatment(row.id, { ...f, name: f.name.trim(), completion: done ? 100 : Math.min(100, Math.max(0, Math.round(f.completion) || 0)) });
    if (!initial.ref && ["Monitoring", "Approved"].includes(row.lifecycle)) st.updateRisk(row.id, { lifecycle: "Treatment In Progress" });
    st.log({ action: initial.ref ? "updated" : "planned", object: row.id, module: "Enterprise Risk", category: "Treatment", dept: row.dept, detail: `Additional control “${f.name.trim()}” · ${f.status} · owner ${f.owner || "to be assigned"}` });
    toast(initial.ref ? "Additional control updated" : "Additional control added", "success");
    onDone();
  };
  return (
    <div className="rounded-2xl border border-orange-400/30 bg-orange-500/[0.04] p-4 space-y-3">
      <div className="text-sm font-semibold text-orange-200">{initial.ref ? `Edit additional control ${initial.ref}` : "Add an additional control"}</div>
      <div className="grid md:grid-cols-3 gap-3">
        <Field label="Additional control name" className="md:col-span-2"><input value={f.name} onChange={(e) => set("name", e.target.value)} className={inputCls} placeholder="e.g. Second approver on payment files" /></Field>
        <Field label="Mitigation owner"><input value={f.owner} onChange={(e) => set("owner", e.target.value)} className={inputCls} placeholder="Who will deliver it" /></Field>
      </div>
      <Field label="Additional control description">
        <textarea value={f.description} onChange={(e) => set("description", e.target.value)} rows={2} className={inputCls} placeholder="What will be put in place and how it reduces the risk" />
        <AiTextAssist kind="treatment" draft={f.description || f.name} context={row.statement} onApply={(t: string) => set("description", t)} />
      </Field>
      <div className="grid sm:grid-cols-2 md:grid-cols-4 gap-3">
        <Field label="Start date"><input type="date" value={f.start} onChange={(e) => set("start", e.target.value)} className={inputCls} /></Field>
        <Field label="End date"><input type="date" value={f.end} onChange={(e) => set("end", e.target.value)} className={inputCls} /></Field>
        <Field label="Control cost (estimate)" tip="A rough figure is enough. Write “None” if it needs no budget, or “To be confirmed”."><input value={f.cost} onChange={(e) => set("cost", e.target.value)} className={inputCls} placeholder="e.g. AED 40,000" /></Field>
        <Field label="Control approval" tip="Proposed until the budget holder or committee approves it."><select value={f.approval} onChange={(e) => set("approval", e.target.value as TreatmentApproval)} className={selectCls}>{APPROVAL.map((x) => <option key={x}>{x}</option>)}</select></Field>
        <Field label="Control status"><select value={f.status} onChange={(e) => set("status", e.target.value as TreatmentStatus)} className={selectCls}>{STATUS.map((x) => <option key={x}>{x}</option>)}</select></Field>
        <Field label="Completion percentage"><input type="number" min={0} max={100} step={5} value={f.status === "Completed" ? 100 : f.completion} disabled={f.status === "Completed"} onChange={(e) => set("completion", Number(e.target.value))} className={inputCls} /></Field>
        <Field label="Control effectiveness" tip="Judged once the control has been running: is it doing what it was meant to do?" className="sm:col-span-2"><select value={f.effectiveness} onChange={(e) => set("effectiveness", e.target.value as TreatmentEffectiveness)} className={selectCls}>{EFFECT.map((x) => <option key={x}>{x}</option>)}</select></Field>
      </div>
      <Field label="Additional control rating (the target)" tip="How strong the controls will be once this is in place, on the same 1–10 scale. Leave as “not assessed yet” until you can judge it.">
        <div className="mt-1.5 flex items-center gap-3 flex-wrap">
          <label className="text-xs text-slate-300 inline-flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={f.rating === null} onChange={(e) => set("rating", e.target.checked ? null : 3)} className="accent-teal-400" /> Not assessed yet
          </label>
          {f.rating !== null && <span className="text-xs text-slate-400">Target level: <AttentionPill level={residualIf(row, f.rating)} /></span>}
        </div>
        {f.rating !== null && <div className="mt-2"><RatingPicker value={f.rating} onChange={(v) => set("rating", v)} /></div>}
      </Field>
      <Field label="Remarks"><input value={f.remarks ?? ""} onChange={(e) => set("remarks", e.target.value)} className={inputCls} placeholder="Progress notes, blockers, decisions" /></Field>
      <div className="flex gap-2">
        <button onClick={save} disabled={!f.name.trim()} className={primaryBtn}><Wrench size={14} /> {initial.ref ? "Save changes" : "Add additional control"}</button>
        <button onClick={onDone} className={ghostBtn}>Cancel</button>
      </div>
    </div>
  );
};

const Detail = ({ row }: { row: RegisterRow }) => {
  const [editing, setEditing] = useState<RiskTreatment | null>(null);
  const [remarks, setRemarks] = useState(row.remarks ?? "");
  const st = useGrc.getState();
  const today = new Date().toISOString().slice(0, 10);
  const remove = (t: RiskTreatment) => {
    st.removeTreatment(row.id, t.ref);
    st.log({ action: "removed", object: row.id, module: "Enterprise Risk", category: "Treatment", dept: row.dept, detail: `Additional control ${t.ref} “${t.name}” removed` });
  };
  return (
    <div className="space-y-3">
      <Card className="p-4">
        <div className="text-xs text-slate-500 font-mono">{row.id} · {row.ref} · {row.category}</div>
        <div className="text-base font-semibold text-slate-100 mt-0.5">{row.title}</div>
        <div className="text-xs text-slate-500 mt-1">{row.dept} · {row.section} · owner {row.owner}</div>
        <div className="mt-3">
          <StageFlow
            steps={[
              { label: "Management attention (residual)", value: row.residual, sub: `Controls: ${row.hasControls ? row.adequacy : "none"}`, bg: RES_COLORS[row.residual].bg, fg: RES_COLORS[row.residual].text },
              { label: "Additional control rating", value: row.addRating ?? "—", sub: row.addRating === null ? "not assessed yet" : undefined },
              { label: "Additional control adequacy", value: row.addAdequacy ?? "—" },
              row.awaiting
                ? { label: "Management attention (final)", value: "Awaiting assessment", sub: "rate an additional control" }
                : { label: "Management attention (final)", value: row.final, bg: RES_COLORS[row.final].bg, fg: RES_COLORS[row.final].text },
              { label: "Risk rating (final)", value: row.awaiting ? "—" : row.finalLevel, fg: row.awaiting ? undefined : RATE_COLORS[row.finalLevel].text },
            ]}
          />
        </div>
      </Card>

      <Box title="1 · Treatment decision" hint="How will this risk be handled?" color="#86495f">
        <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-2">
          {STRATEGIES.map(([k, d]) => (
            <button key={k} onClick={() => st.updateRisk(row.id, { treatment: k })} aria-pressed={row.treatment === k} className={`text-left rounded-xl border px-3 py-2.5 transition-colors ${row.treatment === k ? "border-violet-400/60 bg-violet-500/10" : "border-slate-700 hover:border-slate-500"}`}>
              <div className={`text-sm font-semibold ${row.treatment === k ? "text-violet-200" : "text-slate-200"}`}>{k}</div>
              <div className="text-xs text-slate-400 mt-0.5">{d}</div>
            </button>
          ))}
        </div>
      </Box>

      {STRATEGIES.some(([k]) => k === row.treatment) ? (
        <Reveal className="space-y-3">
        <Box
          title="2 · Additional controls"
          hint="New or improved controls that will bring the risk down. Each has an owner, dates, a cost and a status."
          color="#a3532b"
          right={!editing && <button onClick={() => setEditing(blank(row.mitOwner === "To be assigned" ? "" : row.mitOwner))} className={primaryBtn}><Plus size={14} /> Add</button>}
        >
          {row.treatments.length === 0 && !editing && (
            <div className="text-sm text-slate-400">
              {treatmentMandatory(row.residual) ? "This is a priority risk with no additional controls planned yet." : "No additional controls planned. None are required at this level."}
            </div>
          )}
          <div className="space-y-2">
            {row.treatments.map((t) =>
              editing?.ref === t.ref ? (
                <TreatmentForm key={t.ref} row={row} initial={t} onDone={() => setEditing(null)} />
              ) : (
                <div key={t.ref} className="rounded-xl border border-line bg-inset p-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-100"><span className="font-mono text-xs text-slate-500 mr-2">{t.ref}</span>{t.name}</div>
                      {t.description && <p className="text-xs text-slate-400 mt-1">{t.description}</p>}
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <span className={`text-[11px] rounded-full px-2 py-0.5 font-medium ${STATUS_TONE[t.status]}`}>{t.status}</span>
                      <button onClick={() => setEditing(t)} aria-label={`Edit ${t.ref}`} className="text-slate-400 hover:text-teal-300"><Pencil size={14} /></button>
                      <button onClick={() => remove(t)} aria-label={`Remove ${t.ref}`} className="text-slate-500 hover:text-rose-300"><Trash2 size={14} /></button>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-x-4 gap-y-1.5 mt-2.5 text-xs">
                    <div><span className="text-slate-500">Mitigation owner</span><div className="text-slate-200">{t.owner || "To be assigned"}</div></div>
                    <div><span className="text-slate-500">Start → end</span><div className={t.status !== "Completed" && t.end && t.end < today ? "text-rose-300" : "text-slate-200"}>{t.start || "—"} → {t.end || "—"}</div></div>
                    <div><span className="text-slate-500">Cost (estimate)</span><div className="text-slate-200">{t.cost || "—"}</div></div>
                    <div><span className="text-slate-500">Approval</span><div className={t.approval === "Approved" ? "text-emerald-300" : "text-amber-300"}>{t.approval}</div></div>
                    <div><span className="text-slate-500">Completion</span><Progress value={t.completion} overdue={t.status !== "Completed" && !!t.end && t.end < today} /></div>
                    <div><span className="text-slate-500">Effectiveness</span><div className="text-slate-200">{t.effectiveness}</div></div>
                    <div><span className="text-slate-500">Additional control rating</span><div className={t.rating === null ? "text-slate-400" : ratingTone(t.rating)}>{t.rating === null ? "Not assessed yet" : controlAdequacyLabel(t.rating)}</div></div>
                    {t.remarks && <div className="col-span-2 md:col-span-4"><span className="text-slate-500">Remarks</span><div className="text-slate-300">{t.remarks}</div></div>}
                  </div>
                </div>
              ),
            )}
            {editing && !editing.ref && <TreatmentForm row={row} initial={editing} onDone={() => setEditing(null)} />}
          </div>
        </Box>

        <Box title="3 · Remarks on the risk" hint="Anything a reviewer should know: why it is accepted, what changed since last cycle." color="#56607a">
          <textarea value={remarks} onChange={(e) => setRemarks(e.target.value)} rows={2} className={inputCls} placeholder="Remarks" />
          <button onClick={() => { st.updateRisk(row.id, { remarks: remarks.trim() || undefined }); toast("Remarks saved", "success"); }} disabled={remarks.trim() === (row.remarks ?? "")} className={`${ghostBtn} mt-2`}>Save remarks</button>
        </Box>
        </Reveal>
      ) : (
        <NextHint label="Additional controls and remarks" when="They open once you choose how the risk will be handled." />
      )}
    </div>
  );
};

/** All additional controls across the risks in view, for management follow-up. */
export const DeliveryTable = ({ rows, onOpen, limit }: { rows: RegisterRow[]; onOpen?: (id: string) => void; limit?: number }) => {
  const today = new Date().toISOString().slice(0, 10);
  const all = deliveryLines(rows, today);
  const lines = limit ? all.slice(0, limit) : all;
  if (!lines.length) return <div className="text-sm text-slate-400 px-4 py-6">No additional controls have been planned yet.</div>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-xs text-slate-400 uppercase tracking-wide">
            {["Risk / section", "Action", "Owner", "Due", "Status", "Progress", "Target", "Remarks"].map((h) => <th key={h} className="px-4 py-2.5 font-medium whitespace-nowrap">{h}</th>)}
          </tr>
        </thead>
        <tbody>
          {lines.map((t) => (
            <tr key={`${t.risk.id}-${t.ref}`} onClick={() => onOpen?.(t.risk.id)} className={`border-t border-slate-700/70 align-top ${onOpen ? "cursor-pointer hover:bg-teal-900/20" : ""}`}>
              <td className="px-4 py-2.5"><div className="text-slate-100">{t.risk.title}</div><div className="text-[11px] text-slate-500"><span className="font-mono">{t.risk.id}</span> · {t.risk.section}</div></td>
              <td className="px-4 py-2.5 text-slate-200 min-w-[14rem]"><span className="font-mono text-[11px] text-slate-500 mr-1.5">{t.ref}</span>{t.name}</td>
              <td className="px-4 py-2.5 text-slate-300 whitespace-nowrap">{t.owner || "—"}</td>
              <td className={`px-4 py-2.5 whitespace-nowrap ${t.overdue ? "text-rose-300 font-medium" : "text-slate-300"}`}>{t.end || "—"}{t.overdue && <div className="text-[10px]">overdue</div>}</td>
              <td className="px-4 py-2.5"><span className={`text-[11px] rounded-full px-2 py-0.5 font-medium whitespace-nowrap ${STATUS_TONE[t.status]}`}>{t.status}</span><div className={`text-[10px] mt-1 ${t.approval === "Approved" ? "text-emerald-300" : "text-amber-300"}`}>{t.approval}</div></td>
              <td className="px-4 py-2.5"><Progress value={t.completion} overdue={t.overdue} /></td>
              <td className="px-4 py-2.5">{t.rating === null ? <span className="text-xs text-slate-400 whitespace-nowrap">Awaiting assessment</span> : <AttentionPill level={residualIf(t.risk, t.rating)} />}</td>
              <td className="px-4 py-2.5 text-xs text-slate-400 min-w-[12rem]">{t.remarks || "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {limit && all.length > limit && <div className="px-4 py-2 text-xs text-slate-500 border-t border-slate-700/70">Showing {limit} of {all.length}. The full list is under Treatment.</div>}
    </div>
  );
};

interface Props {
  rows: RegisterRow[];
  deptScope: string | null;
  preferred: string | null;
}

/** Step 4 — additional controls for the risks that need them, and where they leave the risk (final). */
export const TreatmentPanel = ({ rows, deptScope, preferred }: Props) => {
  const [row, select] = useSelectedRisk(rows, preferred);
  const top = useRef<HTMLDivElement>(null);
  return (
    <div className="space-y-4" ref={top}>
      <StepHeader n={4} title="Treat the risk — additional controls and the target" captured="Treatment">
        Risks needing <b>Active Management</b> or <b>Continuous Review</b> are the priority set. Plan the additional controls, track them to completion, and rate how strong the controls will be afterwards: that gives the <b>final</b> (target) level.
      </StepHeader>
      <PickLayout picked={!!row}>
        <RiskList
          rows={rows}
          selected={row?.id ?? null}
          onSelect={select}
          deptScope={deptScope}
          prompt="Start here: choose the risk you want to treat."
          views={[
            { label: "Needs treatment", test: (r) => r.needsMitigation },
            { label: "Awaiting target", test: (r) => r.awaiting },
            { label: "All", test: () => true },
          ]}
          badge={(r) => (r.treatments.length ? <span className="text-[11px] text-slate-400 whitespace-nowrap">{r.completion}% of treatment done</span> : treatmentMandatory(r.residual) ? <span className="text-[11px] text-orange-300 whitespace-nowrap">No treatment plan</span> : null)}
        />
        {row && <Reveal key={row.id}><Detail row={row} /></Reveal>}
      </PickLayout>
      <Disclosure
        title="Treatment delivery and follow-up"
        sub="Every additional control in view, soonest due first. Click a line to open its risk above."
        icon={<CalendarClock size={15} />}
      >
        <div className="-m-5">
          <DeliveryTable rows={rows} onOpen={(id) => { select(id); top.current?.scrollIntoView({ behavior: "smooth", block: "start" }); }} />
        </div>
      </Disclosure>
    </div>
  );
};
