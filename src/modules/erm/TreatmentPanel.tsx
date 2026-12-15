"use client";
import { useRef, useState, type ReactNode } from "react";
import { CalendarClock, FileText, Paperclip, Pencil, Plus, Trash2, Wrench } from "lucide-react";
import { AiTextAssist } from "@/components/ai/AiTextAssist";
import { Card } from "@/components/ui/Card";
import { EVIDENCE_RULE, EvidenceUpload, fileSize, type PickedFile } from "@/components/ui/EvidenceUpload";
import { InfoTip } from "@/components/ui/InfoTip";
import { controlAdequacyLabel } from "@/lib/methodology";
import { acceptanceBarred, acceptanceRoute, allowed, appetiteOf, wfOf } from "@/lib/riskWorkflow";
import { addMonths, isAboveAppetite } from "@/lib/settings";
import { deliveryLines, residualIf, type RegisterRow } from "@/lib/riskRegister";
import { toast } from "@/lib/toast";
import { useGrc } from "@/store/grc";
import { RATE_COLORS, RES_COLORS } from "@/styles/theme";
import type { RiskTreatment, TreatmentEffectiveness, TreatmentStatus } from "@/types/domain";
import { RatingPicker, ratingTone } from "./ControlsPanel";
import { Disclosure, NextHint, Reveal } from "@/components/ui/Reveal";
import { AttentionPill, Box, Field, PickLayout, RiskList, StageFlow, StepHeader, ghostBtn, inputCls, primaryBtn, selectCls, useSelectedRisk } from "./parts";
import { gradCss } from "@/components/charts/gradients";
import { AppetitePill, RiskWorkflowCard, runRisk, todayIso } from "./workflow";

const STRATEGIES: [string, string][] = [
  ["Reduce", "Add or strengthen controls so the risk is less likely or less damaging."],
  ["Accept", "Live with the risk as it is, with the reason recorded and approved."],
  ["Transfer", "Share it with someone else, for example through insurance or a contract."],
  ["Avoid", "Stop the activity that creates the risk."],
];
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

/** The boxed area where files are attached, the same on every form of an action. */
const EvidenceBox = ({ title, tip, onFile, children }: { title: string; tip: string; onFile: number; children: ReactNode }) => (
  <div data-evidence-box className="rounded-xl border border-line bg-inset px-3 py-2.5 space-y-2.5">
    <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
      <Paperclip size={13} className="text-teal-300" /> {title} <InfoTip term="Evidence" text={tip} />
      {onFile > 0 && <span className="ml-auto text-[11px] font-normal text-slate-500">{onFile} already on file</span>}
    </div>
    {children}
  </div>
);

/** Attach files to an action without changing anything else, at any stage of the plan. */
const AttachForm = ({ row, t, onDone }: { row: RegisterRow; t: RiskTreatment; onDone: () => void }) => {
  const [files, setFiles] = useState<PickedFile[]>([]);
  const [note, setNote] = useState("");
  const onFile = t.evidenceFiles ?? [];
  return (
    <div data-attach-form className="mt-3 rounded-xl border border-teal-400/40 bg-teal-500/[0.05] p-3 space-y-2.5 reveal">
      <EvidenceBox title="Attach evidence or a supporting document" tip={`Upload what shows the latest position: a report, a screenshot, a signed record. ${EVIDENCE_RULE} Each file is kept with who added it and when, and is never removed.`} onFile={onFile.length}>
        <EvidenceUpload files={files} onChange={setFiles} taken={onFile.map((x) => x.name)} label="Choose a file" />
        <Field label="What the file shows (optional)"><input value={note} onChange={(e) => setNote(e.target.value)} className={inputCls} placeholder="e.g. Signed test report for the November patch cycle" /></Field>
      </EvidenceBox>
      <div className="flex gap-2">
        <button data-cmd="attachEvidence" disabled={!files.length} onClick={() => { if (runRisk(row.id, { type: "attachEvidence", ref: t.ref, files, note }, files.length === 1 ? `File attached to ${t.ref}` : `${files.length} files attached to ${t.ref}`)) onDone(); }} className={primaryBtn}><Paperclip size={14} /> Attach</button>
        <button onClick={onDone} className={ghostBtn}>Cancel</button>
      </div>
    </div>
  );
};

const TreatmentForm = ({ row, initial, due, onDone }: { row: RegisterRow; initial: RiskTreatment; due?: string; onDone: () => void }) => {
  const [f, setF] = useState(initial);
  const [files, setFiles] = useState<PickedFile[]>([]);
  const set = <K extends keyof RiskTreatment>(k: K, v: RiskTreatment[K]) => setF((x) => ({ ...x, [k]: v }));
  const late = !!due && !!f.end && f.end > due;
  const onFile = initial.evidenceFiles ?? [];
  const save = () => {
    if (!f.name.trim()) return;
    if (runRisk(row.id, { type: "saveTreatment", treatment: { ...f, name: f.name.trim() }, files }, initial.ref ? (files.length ? "Action updated and files attached" : "Action updated") : "Action added to the plan")) onDone();
  };
  return (
    <div className="rounded-2xl border border-orange-400/30 bg-orange-500/[0.04] p-4 space-y-3">
      <div className="text-sm font-semibold text-orange-200">{initial.ref ? `Edit action ${initial.ref}` : "Add an action (additional control)"}</div>
      <div className="grid md:grid-cols-3 gap-3">
        <Field label="Additional control name" className="md:col-span-2"><input value={f.name} onChange={(e) => set("name", e.target.value)} className={inputCls} placeholder="e.g. Second approver on payment files" /></Field>
        <Field label="Mitigation owner" tip="The person who will deliver it. They update progress and add the evidence."><input value={f.owner} onChange={(e) => set("owner", e.target.value)} className={inputCls} placeholder="Who will deliver it" /></Field>
      </div>
      <Field label="Additional control description">
        <textarea value={f.description} onChange={(e) => set("description", e.target.value)} rows={2} className={inputCls} placeholder="What will be put in place and how it reduces the risk" />
        <AiTextAssist kind="treatment" draft={f.description || f.name} context={row.statement} onApply={(t: string) => set("description", t)} />
      </Field>
      <div className="grid sm:grid-cols-3 gap-3">
        <Field label="Start date"><input type="date" value={f.start} onChange={(e) => set("start", e.target.value)} className={inputCls} /></Field>
        <Field label="End date" tip={due ? `Treatment for this risk is due by ${due}. A later date needs an extension approved by the Risk Committee.` : undefined}><input type="date" value={f.end} max={due} onChange={(e) => set("end", e.target.value)} className={inputCls} /></Field>
        <Field label="Control cost (estimate)" tip="A rough figure is enough. Write “None” if it needs no budget, or “To be confirmed”."><input value={f.cost} onChange={(e) => set("cost", e.target.value)} className={inputCls} placeholder="e.g. AED 40,000" /></Field>
      </div>
      {late && <div className="text-xs text-rose-300 bg-rose-900 rounded-lg px-3 py-2">This end date is after the treatment deadline ({due}). Choose an earlier date, or ask for an extension below.</div>}
      <Field label="Additional control rating (the target)" tip="How strong the controls will be once this is in place, on the same 1–10 scale. This is a projection: it does not change the current rating.">
        <div className="mt-1.5 flex items-center gap-3 flex-wrap">
          <label className="text-xs text-slate-300 inline-flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={f.rating === null} onChange={(e) => set("rating", e.target.checked ? null : 3)} className="accent-teal-400" /> Not assessed yet
          </label>
          {f.rating !== null && <span className="text-xs text-slate-400">Projected level: <AttentionPill level={residualIf(row, f.rating)} /></span>}
        </div>
        {f.rating !== null && <div className="mt-2"><RatingPicker value={f.rating} onChange={(v) => set("rating", v)} /></div>}
      </Field>
      <Field label="Remarks"><input value={f.remarks ?? ""} onChange={(e) => set("remarks", e.target.value)} className={inputCls} placeholder="Notes, dependencies, decision reference" /></Field>
      <EvidenceBox title="Attachments and evidence" tip={`Attach what supports the action or shows its progress: a quotation, a business case, a report, a screenshot. ${EVIDENCE_RULE} Each file is kept with who added it and when, and is never removed.`} onFile={onFile.length}>
        <EvidenceUpload files={files} onChange={setFiles} taken={onFile.map((x) => x.name)} label="Attach a file" />
      </EvidenceBox>
      <div className="flex gap-2">
        <button onClick={save} disabled={!f.name.trim()} className={primaryBtn}><Wrench size={14} /> {initial.ref ? "Save changes" : "Add action"}</button>
        <button onClick={onDone} className={ghostBtn}>Cancel</button>
      </div>
    </div>
  );
};

/** Progress, evidence and completion of one approved action. */
const ProgressForm = ({ row, t, onDone }: { row: RegisterRow; t: RiskTreatment; onDone: () => void }) => {
  const [status, setStatus] = useState<TreatmentStatus>(t.status === "Planned" ? "In Process" : t.status);
  const [completion, setCompletion] = useState(t.completion);
  const [remarks, setRemarks] = useState(t.remarks ?? "");
  const [evidence, setEvidence] = useState(t.evidence ?? "");
  const [files, setFiles] = useState<PickedFile[]>([]);
  const onFile = t.evidenceFiles ?? [];
  const completing = status === "Completed";
  const save = () => {
    if (runRisk(row.id, { type: "progress", ref: t.ref, status, completion, remarks, evidence, files }, completing ? `Action ${t.ref} completed` : files.length ? `Progress and evidence saved on ${t.ref}` : `Progress saved on ${t.ref}`)) onDone();
  };
  return (
    <div data-progress-form className="mt-3 rounded-xl border border-sky-400/40 bg-sky-500/[0.05] p-3 space-y-3 reveal">
      <div className="grid sm:grid-cols-3 gap-3">
        <Field label="Status"><select value={status} onChange={(e) => setStatus(e.target.value as TreatmentStatus)} className={selectCls}>{STATUS.map((x) => <option key={x}>{x}</option>)}</select></Field>
        <Field label="Completion percentage"><input type="number" min={0} max={100} step={5} value={completing ? 100 : completion} disabled={completing} onChange={(e) => setCompletion(Number(e.target.value))} className={inputCls} /></Field>
        <Field label="Progress note"><input value={remarks} onChange={(e) => setRemarks(e.target.value)} className={inputCls} placeholder="What was done, what is blocking" /></Field>
      </div>
      <div className="rounded-xl border border-line bg-inset px-3 py-2.5 space-y-2.5">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
          <Paperclip size={13} className="text-teal-300" />
          {completing ? "Evidence (required to complete)" : "Evidence for this update"}
          <InfoTip term="Evidence" text={`Upload what shows the latest progress: a report, a screenshot, a signed record. ${EVIDENCE_RULE} Each file is kept with who added it, when, and the completion reported. Files are never removed, so the trail stays complete. To complete the action, upload a file or write where the record is kept.`} />
        </div>
        <EvidenceUpload files={files} onChange={setFiles} taken={onFile.map((x) => x.name)} />
        <Field label="Reference or note (optional if a file is uploaded)" tip="A record number, a link or where the document is kept.">
          <input value={evidence} onChange={(e) => setEvidence(e.target.value)} className={inputCls} placeholder="e.g. Change record CHG-104; test report in the shared folder" />
        </Field>
        {onFile.length > 0 && <div className="text-[11px] text-slate-500">Already on file: {onFile.length} {onFile.length === 1 ? "file" : "files"}, shown on the action above.</div>}
      </div>
      <div className="flex gap-2"><button onClick={save} className={primaryBtn}>Save progress</button><button onClick={onDone} className={ghostBtn}>Cancel</button></div>
    </div>
  );
};

/** The files uploaded with progress updates, newest first. */
const EvidenceFiles = ({ t }: { t: RiskTreatment }) => {
  const files = [...(t.evidenceFiles ?? [])].reverse();
  if (!files.length) return null;
  return (
    <div data-evidence-files className="col-span-2 md:col-span-4">
      <span className="text-slate-500">Evidence files ({files.length})</span>
      <ul className="mt-1 grid sm:grid-cols-2 gap-1.5">
        {files.map((f, i) => (
          <li key={f.name} className="flex items-center gap-2 rounded-lg border border-line bg-inset-2 px-2.5 py-1.5 min-w-0">
            <FileText size={14} className="text-teal-300 flex-shrink-0" />
            <div className="min-w-0 flex-1">
              <div className="text-slate-100 truncate" title={f.name}>{f.name}</div>
              <div className="text-[11px] text-slate-500 truncate">{f.at.slice(0, 10)} · {f.by} · at {f.completion}% · {fileSize(f.sizeKb)}</div>
            </div>
            {i === 0 && <span className="text-[10px] rounded-full px-1.5 py-0.5 font-medium bg-teal-900 text-teal-200 flex-shrink-0">Latest</span>}
          </li>
        ))}
      </ul>
    </div>
  );
};

/** The Department Head's judgement of a completed action. */
const EffectivenessForm = ({ row, t, onDone }: { row: RegisterRow; t: RiskTreatment; onDone: () => void }) => {
  const [eff, setEff] = useState<TreatmentEffectiveness>(t.effectiveness === "Not assessed" ? "Effective" : t.effectiveness);
  const [rating, setRating] = useState<number>(t.rating ?? 3);
  const save = () => {
    if (runRisk(row.id, { type: "effectiveness", ref: t.ref, effectiveness: eff, rating }, `Effectiveness of ${t.ref} recorded`)) onDone();
  };
  return (
    <div className="mt-3 rounded-xl border border-violet-400/40 bg-violet-500/[0.05] p-3 space-y-2 reveal">
      <Field label="Is the action doing what it was meant to do?"><select value={eff} onChange={(e) => setEff(e.target.value as TreatmentEffectiveness)} className={selectCls}>{EFFECT.filter((x) => x !== "Not assessed").map((x) => <option key={x}>{x}</option>)}</select></Field>
      <Field label="Control rating now that it is in place" tip="This is used when the risk is reassessed. It does not change the released rating by itself."><div className="mt-1.5"><RatingPicker value={rating} onChange={setRating} /></div></Field>
      <div className="flex gap-2"><button onClick={save} className={primaryBtn}>Record effectiveness</button><button onClick={onDone} className={ghostBtn}>Cancel</button></div>
    </div>
  );
};

const PLAN_TONE: Record<string, string> = {
  "Not required": "bg-inset-2 text-slate-400", Required: "bg-rose-900 text-rose-300", Draft: "bg-inset-2 text-slate-300", Returned: "bg-rose-900 text-rose-300",
  "With Department Head": "bg-amber-900 text-amber-300", "With Risk Specialist": "bg-amber-900 text-amber-300", "With Risk Committee": "bg-amber-900 text-amber-300",
  Approved: "bg-emerald-900 text-emerald-300", Completed: "bg-emerald-900 text-emerald-300",
};

/** Request to live with a risk above appetite for a set time. */
const AcceptanceForm = ({ row, onDone }: { row: RegisterRow; onDone: () => void }) => {
  const settings = useGrc((s) => s.settings);
  const max = addMonths(todayIso(), settings.acceptanceMaxMonths);
  const [f, setF] = useState({ justification: "", alternatives: "", compensating: "", consequences: "", indicators: "", expiry: "" });
  const set = (k: keyof typeof f, v: string) => setF((x) => ({ ...x, [k]: v }));
  const send = () => {
    if (runRisk(row.id, { type: "requestAcceptance", ...f }, "Acceptance requested. It is with the Department Head")) onDone();
  };
  const route = acceptanceRoute(row.residual);
  return (
    <div data-acceptance-form className="mt-3 rounded-2xl border border-violet-400/40 bg-violet-500/[0.05] p-4 space-y-3 reveal">
      <div className="text-sm font-semibold text-violet-200">Ask to accept this risk above appetite</div>
      <p className="text-xs text-slate-400">Decided by: {route.join(" → ")}. The rating and the above-appetite flag stay visible while it is accepted, and mitigation is required again when the acceptance ends.</p>
      <Field label="Why should the risk be accepted?"><textarea rows={2} value={f.justification} onChange={(e) => set("justification", e.target.value)} className={inputCls} placeholder="The business reason" /></Field>
      <div className="grid md:grid-cols-2 gap-3">
        <Field label="Alternatives considered and rejected"><textarea rows={2} value={f.alternatives} onChange={(e) => set("alternatives", e.target.value)} className={inputCls} placeholder="What else was looked at, and why not" /></Field>
        <Field label="Compensating controls"><textarea rows={2} value={f.compensating} onChange={(e) => set("compensating", e.target.value)} className={inputCls} placeholder="What limits the exposure meanwhile" /></Field>
        <Field label="What could happen while it is accepted?"><textarea rows={2} value={f.consequences} onChange={(e) => set("consequences", e.target.value)} className={inputCls} placeholder="The consequences being accepted" /></Field>
        <Field label="What will be watched?" tip="The indicators or checks that would show the risk is getting worse."><textarea rows={2} value={f.indicators} onChange={(e) => set("indicators", e.target.value)} className={inputCls} placeholder="Monitoring indicators" /></Field>
      </div>
      <Field label="Review / expiry date" tip={`An acceptance can run for ${settings.acceptanceMaxMonths} months at most, then it is decided again.`} className="max-w-xs"><input type="date" min={todayIso()} max={max} value={f.expiry} onChange={(e) => set("expiry", e.target.value)} className={inputCls} /></Field>
      <div className="flex gap-2"><button onClick={send} className={primaryBtn}>Send the request</button><button onClick={onDone} className={ghostBtn}>Cancel</button></div>
    </div>
  );
};

const Detail = ({ row }: { row: RegisterRow }) => {
  const [editing, setEditing] = useState<RiskTreatment | null>(null);
  const [working, setWorking] = useState<{ ref: string; mode: "progress" | "effect" | "attach" } | null>(null);
  const [panel, setPanel] = useState<"accept" | "endAccept" | "extend" | "revise" | null>(null);
  const [remarks, setRemarks] = useState(row.remarks ?? "");
  const [text, setText] = useState("");
  const [newDate, setNewDate] = useState("");
  const st = useGrc.getState();
  const user = useGrc((s) => s.user);
  const settings = useGrc((s) => s.settings);
  const today = todayIso();
  const w = wfOf(row, settings);
  const ap = appetiteOf(row, settings, today);
  const can = allowed(row, user, settings, today);
  const canPlan = can.has("saveTreatment");
  const acc = w.acceptance;
  const barred = acceptanceBarred(row, settings);
  const remove = (t: RiskTreatment) => runRisk(row.id, { type: "removeTreatment", ref: t.ref }, `Action ${t.ref} removed from the plan`);
  const closePanel = () => { setPanel(null); setText(""); setNewDate(""); };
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
                ? { label: "Projected level once treated", value: "Awaiting assessment", sub: "rate an additional control" }
                : { label: "Projected level once treated", value: row.final, sub: isAboveAppetite(row.final, settings) ? "still above appetite" : "within appetite", bg: RES_COLORS[row.final].bg, fg: RES_COLORS[row.final].text },
              { label: "Risk rating (projected)", value: row.awaiting ? "—" : row.finalLevel, fg: row.awaiting ? undefined : RATE_COLORS[row.finalLevel].text },
            ]}
          />
        </div>
      </Card>

      <RiskWorkflowCard riskId={row.id} />

      <Box title="1 · Treatment decision" hint={ap.above ? "This risk is above appetite: reduce, transfer or avoid it with an approved plan, or ask for it to be accepted for a set time." : "This risk is within appetite. Treatment is optional."} color="#86495f">
        <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-2">
          {STRATEGIES.map(([k, d]) => {
            const isAccept = k === "Accept";
            const chosen = row.treatment === k;
            const enabled = isAccept ? can.has("requestAcceptance") : can.has("strategy");
            return (
              <button key={k} data-strategy={k} disabled={!enabled && !chosen} onClick={() => (isAccept ? setPanel(panel === "accept" ? null : "accept") : runRisk(row.id, { type: "strategy", treatment: k }, `Treatment decision: ${k}`))} aria-pressed={chosen}
                className={`text-left rounded-xl border px-3 py-2.5 transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${chosen ? "border-violet-400/60 bg-violet-500/10" : "border-slate-700 hover:border-slate-500"}`}>
                <div className={`text-sm font-semibold ${chosen ? "text-violet-200" : "text-slate-200"}`}>{k}</div>
                <div className="text-xs text-slate-400 mt-0.5">{isAccept ? (barred ? "Not available: a compliance risk cannot be accepted above appetite." : !ap.above ? "Not needed: the risk is within appetite." : `Needs approval by the ${acceptanceRoute(row.residual).join(" and the ")}, for a set time.`) : d}</div>
              </button>
            );
          })}
        </div>
        {acc && (
          <div data-acceptance={acc.status} className="mt-3 rounded-xl bg-inset px-3 py-2.5 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium text-slate-100">Acceptance</span>
              <span className={`text-[11px] rounded-full px-2 py-0.5 font-medium ${acc.status === "Approved" ? (acc.expiry >= today ? "bg-emerald-900 text-emerald-300" : "bg-rose-900 text-rose-300") : acc.status.startsWith("With") ? "bg-amber-900 text-amber-300" : "bg-inset-2 text-slate-400"}`}>{acc.status === "Approved" ? (acc.expiry >= today ? `Approved until ${acc.expiry}` : `Expired on ${acc.expiry}`) : acc.status}</span>
              {acc.decidedBy && <span className="text-xs text-slate-500">decided by {acc.decidedBy}</span>}
              {can.has("withdrawAcceptance") && <button onClick={() => { setText(""); setPanel(panel === "endAccept" ? null : "endAccept"); }} className="ml-auto text-xs text-rose-300 font-medium hover:underline">End or close this acceptance</button>}
            </div>
            <p className="text-xs text-slate-400 mt-1">{acc.justification}</p>
            {acc.note && <p className="text-xs text-slate-500 mt-0.5">Decision note: {acc.note}</p>}
            {panel === "endAccept" && can.has("withdrawAcceptance") && (
              <div className="mt-2 reveal">
                <textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} className={inputCls} placeholder="Reason (required)" />
                <div className="flex gap-2 mt-2"><button onClick={() => { if (runRisk(row.id, { type: "withdrawAcceptance", reason: text }, "Acceptance closed. Mitigation is required")) closePanel(); }} className={primaryBtn}>End the acceptance</button><button onClick={closePanel} className={ghostBtn}>Cancel</button></div>
              </div>
            )}
          </div>
        )}
        {panel === "accept" && can.has("requestAcceptance") && <AcceptanceForm row={row} onDone={closePanel} />}
      </Box>

      {STRATEGIES.some(([k]) => k === row.treatment) || ap.above || row.treatments.length > 0 ? (
        <Reveal className="space-y-3">
        <Box
          title="2 · Mitigation plan"
          hint="The actions (additional controls) that will bring the risk down. The plan is approved before work starts; owners then report progress with evidence."
          color="#a3532b"
          right={
            <div className="flex items-center gap-2 flex-shrink-0">
              <span data-plan-status className={`text-[11px] rounded-full px-2 py-0.5 font-medium whitespace-nowrap ${PLAN_TONE[w.plan.status]}`}>Plan: {w.plan.status}</span>
              {!editing && canPlan && <button onClick={() => setEditing(blank(row.mitOwner === "To be assigned" ? "" : row.mitOwner))} className={primaryBtn}><Plus size={14} /> Add</button>}
            </div>
          }
        >
          {ap.above && ap.due && (
            <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs rounded-lg bg-inset px-3 py-2">
              <span className="text-slate-300"><CalendarClock size={12} className="inline -mt-0.5 mr-1" />Treatment deadline: <b className={`font-semibold ${ap.due < today ? "text-rose-300" : "text-slate-100"}`}>{ap.due}</b>{ap.originalDue && ap.originalDue !== ap.due ? ` (original ${ap.originalDue}, extended by the Risk Committee)` : ""}</span>
              <span className="text-slate-500">{settings.treatmentMonths} months from {w.aboveSince ?? "the date it was found above appetite"}</span>
              {w.extension && <span className={`rounded-full px-2 py-0.5 font-medium ${w.extension.status === "Requested" ? "bg-amber-900 text-amber-300" : w.extension.status === "Approved" ? "bg-emerald-900 text-emerald-300" : "bg-inset-2 text-slate-400"}`}>Extension to {w.extension.newDate}: {w.extension.status.toLowerCase()}</span>}
              {can.has("requestExtension") && <button data-extend onClick={() => setPanel(panel === "extend" ? null : "extend")} className="ml-auto text-teal-300 font-medium hover:underline">Ask for more time</button>}
            </div>
          )}
          {panel === "extend" && can.has("requestExtension") && (
            <div className="mb-3 rounded-xl border border-teal-400/40 bg-teal-500/[0.05] p-3 reveal">
              <div className="grid sm:grid-cols-[12rem_1fr] gap-3">
                <Field label="New deadline"><input type="date" min={ap.due} value={newDate} onChange={(e) => setNewDate(e.target.value)} className={inputCls} /></Field>
                <Field label="Reason (the Risk Committee decides)"><input value={text} onChange={(e) => setText(e.target.value)} className={inputCls} placeholder="Why the work cannot finish in time" /></Field>
              </div>
              <div className="flex gap-2 mt-2"><button onClick={() => { if (runRisk(row.id, { type: "requestExtension", newDate, reason: text }, "Extension requested from the Risk Committee")) closePanel(); }} className={primaryBtn}>Request the extension</button><button onClick={closePanel} className={ghostBtn}>Cancel</button></div>
            </div>
          )}
          {row.treatments.length === 0 && !editing && (
            <div className="text-sm text-slate-400">
              {ap.above ? "This risk is above appetite and has no actions planned yet." : "No actions planned. None are required at this level."}
            </div>
          )}
          <div className="space-y-2">
            {row.treatments.map((t) =>
              editing?.ref === t.ref ? (
                <TreatmentForm key={t.ref} row={row} initial={t} due={ap.due} onDone={() => setEditing(null)} />
              ) : (
                <div key={t.ref} data-action={t.ref} className="rounded-xl border border-line bg-inset p-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-100"><span className="font-mono text-xs text-slate-500 mr-2">{t.ref}</span>{t.name}</div>
                      {t.description && <p className="text-xs text-slate-400 mt-1">{t.description}</p>}
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <span className={`text-[11px] rounded-full px-2 py-0.5 font-medium ${STATUS_TONE[t.status]}`}>{t.status}</span>
                      {canPlan && <button onClick={() => setEditing(t)} aria-label={`Edit ${t.ref}`} className="text-slate-400 hover:text-teal-300"><Pencil size={14} /></button>}
                      {canPlan && <button onClick={() => remove(t)} aria-label={`Remove ${t.ref}`} className="text-slate-500 hover:text-rose-300"><Trash2 size={14} /></button>}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-x-4 gap-y-1.5 mt-2.5 text-xs">
                    <div><span className="text-slate-500">Mitigation owner</span><div className="text-slate-200">{t.owner || "To be assigned"}</div></div>
                    <div><span className="text-slate-500">Start → end</span><div className={t.status !== "Completed" && t.end && t.end < today ? "text-rose-300" : "text-slate-200"}>{t.start || "—"} → {t.end || "—"}</div></div>
                    <div><span className="text-slate-500">Cost (estimate)</span><div className="text-slate-200">{t.cost || "—"}</div></div>
                    <div><span className="text-slate-500">Approval</span><div className={t.approval === "Approved" ? "text-emerald-300" : "text-amber-300"}>{t.approval === "Approved" ? "Approved" : "Not approved yet"}</div></div>
                    <div><span className="text-slate-500">Completion</span><Progress value={t.completion} overdue={t.status !== "Completed" && !!t.end && t.end < today} /></div>
                    <div><span className="text-slate-500">Effectiveness</span><div className="text-slate-200">{t.effectiveness}{t.effectivenessBy ? ` · ${t.effectivenessBy}` : ""}</div></div>
                    <div><span className="text-slate-500">Target rating</span><div className={t.rating === null ? "text-slate-400" : ratingTone(t.rating)}>{t.rating === null ? "Not assessed yet" : controlAdequacyLabel(t.rating)}</div></div>
                    <div><span className="text-slate-500">Evidence</span><div className={t.evidence || t.evidenceFiles?.length ? "text-slate-200" : "text-slate-500"}>{t.evidence || (t.evidenceFiles?.length ? `${t.evidenceFiles.length} ${t.evidenceFiles.length === 1 ? "file" : "files"} uploaded` : "None yet")}</div></div>
                    <EvidenceFiles t={t} />
                    {t.remarks && <div className="col-span-2 md:col-span-4"><span className="text-slate-500">Remarks</span><div className="text-slate-300">{t.remarks}</div></div>}
                  </div>
                  {working?.ref !== t.ref && (
                    <div className="flex flex-wrap gap-2 mt-2.5">
                      {can.has("progress") && t.status !== "Completed" && (canPlan || t.owner === user.name || can.has("revisePlan")) && <button data-progress={t.ref} onClick={() => setWorking({ ref: t.ref, mode: "progress" })} className={ghostBtn}>Update progress</button>}
                      {can.has("effectiveness") && t.status === "Completed" && <button data-effect={t.ref} onClick={() => setWorking({ ref: t.ref, mode: "effect" })} className={ghostBtn}>{t.effectiveness === "Not assessed" ? "Review effectiveness" : "Change effectiveness"}</button>}
                      {can.has("attachEvidence") && (canPlan || t.owner === user.name || can.has("revisePlan") || can.has("progress")) && <button data-attach={t.ref} onClick={() => setWorking({ ref: t.ref, mode: "attach" })} className={ghostBtn}><Paperclip size={14} /> Attach evidence</button>}
                    </div>
                  )}
                  {working?.ref === t.ref && working.mode === "attach" && <AttachForm row={row} t={t} onDone={() => setWorking(null)} />}
                  {working?.ref === t.ref && working.mode === "progress" && <ProgressForm row={row} t={t} onDone={() => setWorking(null)} />}
                  {working?.ref === t.ref && working.mode === "effect" && <EffectivenessForm row={row} t={t} onDone={() => setWorking(null)} />}
                </div>
              ),
            )}
            {editing && !editing.ref && <TreatmentForm row={row} initial={editing} due={ap.due} onDone={() => setEditing(null)} />}
          </div>
          {can.has("revisePlan") && (
            <div className="mt-3 text-xs text-slate-400">
              The plan is approved, so its actions are locked.{" "}
              {panel === "revise" ? null : <button data-revise onClick={() => { setPanel("revise"); setText(""); }} className="text-teal-300 font-medium hover:underline">Change the approved plan</button>}
              {panel === "revise" && (
                <div className="mt-2 reveal">
                  <textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} className={inputCls} placeholder="Reason for the change (required). The plan will need approval again." />
                  <div className="flex gap-2 mt-2"><button onClick={() => { if (runRisk(row.id, { type: "revisePlan", reason: text }, "Plan reopened. It needs approval again")) closePanel(); }} className={primaryBtn}>Reopen the plan</button><button onClick={closePanel} className={ghostBtn}>Cancel</button></div>
                </div>
              )}
            </div>
          )}
        </Box>

        <Box title="3 · Remarks on the risk" hint="Anything a reviewer should know: what changed since last cycle, decisions and their references." color="#56607a">
          <textarea value={remarks} onChange={(e) => setRemarks(e.target.value)} rows={2} className={inputCls} placeholder="Remarks" />
          <button onClick={() => { st.updateRisk(row.id, { remarks: remarks.trim() || undefined }); st.log({ action: "changed", object: row.id, module: "Enterprise Risk", category: "Treatment", dept: row.dept, detail: `Remarks: ${remarks.trim() || "cleared"}` }); toast("Remarks saved", "success"); }} disabled={remarks.trim() === (row.remarks ?? "")} className={`${ghostBtn} mt-2`}>Save remarks</button>
        </Box>
        </Reveal>
      ) : (
        <NextHint label="Mitigation plan and remarks" when="They open once you choose how the risk will be handled." />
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
              <td className="px-4 py-2.5"><span className={`text-[11px] rounded-full px-2 py-0.5 font-medium whitespace-nowrap ${STATUS_TONE[t.status]}`}>{t.status}</span><div className={`text-[10px] mt-1 ${t.approval === "Approved" ? "text-emerald-300" : "text-amber-300"}`}>{t.approval === "Approved" ? "Approved" : "Not approved yet"}</div></td>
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
  const settings = useGrc((s) => s.settings);
  const today = todayIso();
  return (
    <div className="space-y-4" ref={top}>
      <StepHeader n={4} title="Treat the risk — additional controls and the target" captured="Treatment">
        A risk above the appetite limit needs an approved mitigation plan or an approved acceptance. Plan the actions, get the plan approved, then report progress with evidence. The projected level shows where the plan should leave the risk; the current rating changes only when a new assessment is released.
      </StepHeader>
      <PickLayout picked={!!row}>
        <RiskList
          rows={rows}
          selected={row?.id ?? null}
          onSelect={select}
          deptScope={deptScope}
          prompt="Start here: choose the risk you want to treat."
          views={[
            { label: "Above appetite", test: (r) => appetiteOf(r, settings, today).above },
            { label: "Action needed", test: (r) => appetiteOf(r, settings, today).actionNeeded },
            { label: "All", test: () => true },
          ]}
          badge={(r) => { const a = appetiteOf(r, settings, today); return a.above ? <AppetitePill state={a} short={!a.actionNeeded} /> : r.treatments.length ? <span className="text-[11px] text-slate-400 whitespace-nowrap">{r.completion}% of treatment done</span> : null; }}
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
