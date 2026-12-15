"use client";
import { useState, type ReactNode } from "react";
import { ArrowUp, CheckCircle2, CornerUpLeft, Hourglass, PenLine, Plus, Send, Undo2, X } from "lucide-react";
import { ChangeHistory } from "@/components/workflow/ChangeHistory";
import { ProgressTrack } from "@/components/workflow/ProgressTrack";
import { InfoTip } from "@/components/ui/InfoTip";
import { Reveal } from "@/components/ui/Reveal";
import { TierBadge } from "@/components/ui/TierBadge";
import {
  ANNEX_A, CIA_WORD, LEAD, SOA_THEMES, acceptanceRoute, allowedRisk, annexLabel, ratingOf, residualOf, riskDept, riskGaps, riskProgress, riskWaitingOn, riskWf, treatingControls, treatmentLimit, treatmentOf,
  type ReduceAction, type RiskCtx,
} from "@/lib/isms";
import { RESIDUAL_RISK_LEVEL, controlAdequacyLabel, impactLabel, inherentRating, likelihoodLabel } from "@/lib/methodology";
import { wfOf } from "@/lib/riskWorkflow";
import { addMonths } from "@/lib/settings";
import { toast } from "@/lib/toast";
import { AttentionPill, Fact, LevelPill, ghostBtn, inputCls, primaryBtn, selectCls } from "@/modules/erm/parts";
import { useGrc } from "@/store/grc";
import type { AssetRiskRating, InfosecRisk, Risk } from "@/types/domain";
import { ControlFields, RateFields, RatingResult } from "./AssetRiskForm";
import { AppetiteFlag, Label, Row, TonePill, runRisk, todayIso } from "./shared";

const field = inputCls.replace("mt-1 ", "");
const pick = selectCls.replace("mt-1 ", "");

/** A button that asks for a reason (or a note) before it acts. */
const Ask = ({ label, placeholder, confirm, onConfirm, icon, optional }: { label: string; placeholder: string; confirm: string; onConfirm: (text: string) => boolean; icon?: ReactNode; optional?: boolean }) => {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  if (!open) return <button type="button" onClick={() => setOpen(true)} className={ghostBtn}>{icon}{label}</button>;
  return (
    <div className="reveal w-full rounded-xl border border-line bg-inset p-3">
      <textarea value={text} onChange={(e) => setText(e.target.value)} rows={2} autoFocus placeholder={placeholder} className={field} aria-label={placeholder} />
      <div className="flex gap-2 mt-2">
        <button type="button" disabled={!optional && !text.trim()} onClick={() => { if (onConfirm(text)) { setOpen(false); setText(""); } }} className={primaryBtn}>{confirm}</button>
        <button type="button" onClick={() => setOpen(false)} className={ghostBtn}>Cancel</button>
      </div>
    </div>
  );
};

const Panel = ({ title, tip, right, children }: { title: string; tip?: ReactNode; right?: ReactNode; children: ReactNode }) => (
  <section className="rounded-xl border border-line bg-white/60 p-4">
    <div className="flex flex-wrap items-center gap-2 mb-2.5">
      <h4 className="text-[11px] font-semibold uppercase tracking-wide text-slate-400 flex items-center gap-1">{title}{tip}</h4>
      {right && <div className="ml-auto">{right}</div>}
    </div>
    {children}
  </section>
);

/* ─────────────────────────── Treatment decision ─────────────────────────── */

type Choice = "Reduce" | "Accept" | "Transfer" | "Avoid";
const CHOICES: { id: Choice; text: string }[] = [
  { id: "Reduce", text: "Strengthen controls. Actions go to the corrective-action tracker." },
  { id: "Accept", text: "Live with it for a limited time. The Department Head acknowledges the exposure." },
  { id: "Transfer", text: "Pass it to another party, for example an insurer or a supplier." },
  { id: "Avoid", text: "Stop the activity that causes the risk." },
];

const ReduceForm = ({ risk, limit, done }: { risk: InfosecRisk; limit: string; done: () => void }) => {
  const today = todayIso();
  const w = riskWf(risk);
  const already = w.treatment?.decision === "Reduce" ? (w.treatment.actions ?? []).length : 0;
  const [controls, setControls] = useState<string[]>(() => (w.treatment?.decision === "Reduce" ? w.treatment.controls ?? [] : treatingControls({ ...risk, wf: undefined })));
  const [add, setAdd] = useState("");
  const blank = (): ReduceAction => ({ desc: "", owner: risk.treatOwner, due: "", control: "" });
  const [actions, setActions] = useState<ReduceAction[]>(() => [blank()]);
  const setAction = (i: number, patch: Partial<ReduceAction>) => setActions((list) => list.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const filled = actions.filter((x) => x.desc.trim() || x.due);
  const expired = limit < today;

  return (
    <Reveal className="space-y-3">
      <div>
        <Label>Annex A controls that will treat it <InfoTip term="Annex A controls" text="The security controls of ISO/IEC 27001. The ones you choose here show against this risk in the Statement of Applicability." size={11} /></Label>
        <div className="flex flex-wrap gap-1.5 mb-2">
          {controls.map((c) => (
            <span key={c} className="inline-flex items-center gap-1 text-xs rounded-full bg-teal-900 text-teal-200 pl-2.5 pr-1 py-0.5">
              {annexLabel(c)}
              <button type="button" aria-label={`Remove ${c}`} onClick={() => setControls((x) => x.filter((y) => y !== c))} className="rounded-full p-0.5 hover:bg-white/60"><X size={11} /></button>
            </span>
          ))}
          {!controls.length && <span className="text-xs text-slate-500">None chosen yet.</span>}
        </div>
        <select value={add} onChange={(e) => { const v = e.target.value; if (v && !controls.includes(v)) setControls((x) => [...x, v]); setAdd(""); }} className={`${pick} max-w-lg`} aria-label="Add an Annex A control">
          <option value="">Add a control…</option>
          {SOA_THEMES.map((t) => (
            <optgroup key={t.theme} label={`${t.theme} controls`}>
              {ANNEX_A.filter((c) => c.theme === t.theme && !controls.includes(c.id)).map((c) => <option key={c.id} value={c.id}>{c.id} {c.title}</option>)}
            </optgroup>
          ))}
        </select>
      </div>

      {controls.length > 0 && (
        <Reveal>
          <Label>{already ? "Add an action" : "Actions"} <span className="font-normal text-slate-500">· each needs an owner and a due date on or before {limit}</span></Label>
          {expired && <div className="text-xs text-rose-300 mb-2">The time allowed for treatment ended on {limit}. Ask for a time-limited acceptance instead, or re-rate the risk if the controls have changed.</div>}
          <div className="space-y-2">
            {actions.map((x, i) => (
              <div key={i} className="grid md:grid-cols-[1fr_11rem_9.5rem_13rem_auto] gap-2 items-start">
                <input value={x.desc} onChange={(e) => setAction(i, { desc: e.target.value })} className={field} placeholder="What will be done" aria-label={`Action ${i + 1}: what will be done`} />
                <input value={x.owner} onChange={(e) => setAction(i, { owner: e.target.value })} className={field} placeholder="Owner" aria-label={`Action ${i + 1}: owner`} />
                <input type="date" value={x.due} min={today} max={limit} onChange={(e) => setAction(i, { due: e.target.value })} className={field} aria-label={`Action ${i + 1}: due date`} />
                <select value={controls.includes(x.control) ? x.control : ""} onChange={(e) => setAction(i, { control: e.target.value })} className={pick} aria-label={`Action ${i + 1}: control it delivers`}>
                  <option value="">Control it delivers…</option>
                  {controls.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
                {actions.length > 1 ? <button type="button" aria-label={`Remove action ${i + 1}`} onClick={() => setActions((l) => l.filter((_, j) => j !== i))} className="text-slate-400 hover:text-rose-300 p-2"><X size={14} /></button> : <span />}
              </div>
            ))}
          </div>
          <button type="button" onClick={() => setActions((l) => [...l, blank()])} className="mt-2 text-xs text-teal-300 font-medium hover:underline inline-flex items-center gap-1"><Plus size={12} /> Add another action</button>
        </Reveal>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={!controls.length || (!filled.length && !already)} className={primaryBtn}
          onClick={() => { if (runRisk(risk.id, { type: "reduce", controls, actions: filled }, filled.length ? `Decision recorded. ${filled.length} ${filled.length === 1 ? "action" : "actions"} raised in Corrective Actions` : "Controls updated")) done(); }}>
          <CheckCircle2 size={14} /> {filled.length ? "Record the decision and raise the actions" : "Save the controls"}
        </button>
        <span className="text-xs text-slate-500">The actions are followed up in Corrective Actions, where the Risk Specialist verifies them before they close.</span>
      </div>
    </Reveal>
  );
};

const AcceptForm = ({ risk, dept, done }: { risk: InfosecRisk; dept: string; done: () => void }) => {
  const settings = useGrc((s) => s.settings);
  const today = todayIso();
  const max = addMonths(today, settings.acceptanceMaxMonths);
  const [f, setF] = useState({ justification: "", watch: "", expiry: "" });
  const residual = residualOf(risk);
  return (
    <Reveal className="space-y-3">
      <div className="grid md:grid-cols-2 gap-3">
        <div><Label>Why accept it?</Label><textarea value={f.justification} onChange={(e) => setF({ ...f, justification: e.target.value })} rows={2} className={field} placeholder="Why treating it now is not possible or not worth it" /></div>
        <div><Label>What will be watched while it is accepted?</Label><textarea value={f.watch} onChange={(e) => setF({ ...f, watch: e.target.value })} rows={2} className={field} placeholder="The signs that would show the risk is getting worse" /></div>
      </div>
      <div className="max-w-xs">
        <Label>Expiry date <span className="font-normal text-slate-500">· no later than {max}</span></Label>
        <input type="date" value={f.expiry} min={today} max={max} onChange={(e) => setF({ ...f, expiry: e.target.value })} className={field} aria-label="Expiry date" />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={!f.justification.trim() || !f.watch.trim() || !f.expiry} className={primaryBtn} onClick={() => { if (runRisk(risk.id, { type: "requestAcceptance", ...f }, "Acceptance requested")) done(); }}><Send size={14} /> Ask for the acceptance</button>
        <span className="text-xs text-slate-500">Decided by: {acceptanceRoute(residual).map((x) => (x === "Department Head" ? `Head of ${dept}` : x)).join(", then ")}. When it expires the risk goes back to “treatment decision required”.</span>
      </div>
    </Reveal>
  );
};

const NoteForm = ({ risk, decision, done }: { risk: InfosecRisk; decision: "Transfer" | "Avoid"; done: () => void }) => {
  const [note, setNote] = useState("");
  return (
    <Reveal className="space-y-3">
      <div><Label>{decision === "Transfer" ? "Who takes the risk on, and how?" : "What will stop, and from when?"}</Label><textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} className={field} placeholder="A short note" /></div>
      <button type="button" disabled={!note.trim()} className={primaryBtn} onClick={() => { if (runRisk(risk.id, { type: "transferOrAvoid", decision, note }, `Decision recorded: ${decision.toLowerCase()}`)) done(); }}><CheckCircle2 size={14} /> Record the decision</button>
    </Reveal>
  );
};

const TreatmentArea = ({ risk, dept, ctx }: { risk: InfosecRisk; dept: string; ctx: RiskCtx }) => {
  const user = useGrc((s) => s.user);
  const actions = useGrc((s) => s.actions);
  const today = ctx.now.slice(0, 10);
  const w = riskWf(risk);
  const t = treatmentOf(risk, ctx.settings, today);
  const can = allowedRisk(risk, user, ctx);
  const limit = treatmentLimit(risk, ctx.settings, today);
  const [choice, setChoice] = useState<Choice | "">("");
  const [changing, setChanging] = useState(false);
  const [ack, setAck] = useState(false);
  const acc = w.acceptance;
  const mayDecide = can.has("reduce") || can.has("requestAcceptance") || can.has("transferOrAvoid");
  const choosing = mayDecide && (t.actionNeeded || changing);
  const done = () => { setChoice(""); setChanging(false); };
  const options = CHOICES.filter((c) => (c.id === "Accept" ? can.has("requestAcceptance") : c.id === "Reduce" ? can.has("reduce") : can.has("transferOrAvoid")));
  const accPending = acc && t.code === "acceptance-pending";

  return (
    <Panel title="Treatment decision" tip={<InfoTip term="Treatment decision" text="A recorded asset risk above the appetite limit needs one of four decisions: reduce it, accept it for a limited time, transfer it or avoid it." size={11} />} right={<AppetiteFlag state={t} />}>
      <p className="text-sm text-slate-300">{t.detail}</p>

      {/* What has been decided */}
      {w.treatment?.decision === "Reduce" && (
        <div className="mt-3">
          <div className="flex flex-wrap gap-1.5">{(w.treatment.controls ?? []).map((c) => <span key={c} className="text-xs rounded-full bg-teal-900 text-teal-200 px-2.5 py-0.5">{annexLabel(c)}</span>)}</div>
          <table className="w-full text-sm mt-2">
            <tbody>
              {(w.treatment.actions ?? []).map((x, i) => {
                const live = actions.find((a) => a.id === x.actionId);
                const late = x.due < today && live?.status !== "Closed";
                return (
                  <tr key={i} className="border-t border-line align-top">
                    <td className="py-1.5 pr-3 font-mono text-xs text-slate-500 whitespace-nowrap">{x.actionId ?? "—"}</td>
                    <td className="py-1.5 pr-3 text-slate-100">{x.desc}<div className="text-xs text-slate-500">{x.owner} · {x.control}</div></td>
                    <td className={`py-1.5 pr-3 text-xs whitespace-nowrap ${late ? "text-rose-300 font-medium" : "text-slate-400"}`}>{late ? `Was due ${x.due}` : `Due ${x.due}`}</td>
                    <td className="py-1.5 text-xs whitespace-nowrap text-right">{live ? <TonePill tone={live.status === "Closed" ? "ok" : late ? "bad" : "info"}>{live.status}</TonePill> : <span className="text-slate-500">Not in the tracker</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="text-xs text-slate-500 mt-1.5">Decided by {w.treatment.decidedBy}{w.treatment.decidedAt ? ` on ${w.treatment.decidedAt.slice(0, 10)}` : ""}. Action status comes from Corrective Actions.</div>
        </div>
      )}
      {(w.treatment?.decision === "Transfer" || w.treatment?.decision === "Avoid") && <div className="text-xs text-slate-500 mt-2">Decided by {w.treatment.decidedBy} on {w.treatment.decidedAt.slice(0, 10)}.</div>}

      {/* The acceptance, while it is asked for or in force */}
      {acc && (accPending || t.code === "accepted" || t.code === "acceptance-expired") && (
        <div className="mt-3 rounded-xl bg-inset p-3">
          <Row label="Level accepted"><AttentionPill level={acc.residual} /></Row>
          <Row label="Why accept it">{acc.justification}</Row>
          <Row label="What is watched">{acc.watch}</Row>
          <Row label="Expiry date">{acc.expiry}{acc.expiry < today && acc.status === "Approved" ? <span className="text-rose-300 font-medium"> · expired</span> : ""}</Row>
          <Row label="Asked by">{acc.requestedBy} on {acc.requestedAt.slice(0, 10)}</Row>
          {acc.acknowledgedBy && <Row label="Acknowledged by">{acc.acknowledgedBy}</Row>}
          {acc.status === "Approved" && <Row label="Decided by">{acc.decidedBy}</Row>}
          {accPending && <Row label="Waiting for"><span className="inline-flex items-center gap-1.5"><Hourglass size={13} className="text-amber-300" />{acc.status.replace("With ", "")}</span></Row>}
        </div>
      )}
      {can.has("acknowledgeAcceptance") && (
        <div className="mt-3 space-y-2">
          <label className="flex items-start gap-2 text-sm text-slate-200 cursor-pointer">
            <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} className="mt-1 accent-teal-700" />
            As Head of {dept} I acknowledge this exposure and take responsibility for it until {acc?.expiry}.
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={!ack} className={primaryBtn} onClick={() => runRisk(risk.id, { type: "acknowledgeAcceptance", acknowledged: ack }, acc?.residual === "Active Management" ? "Acknowledged. Sent to the Risk Committee to decide" : "Acceptance approved")}><CheckCircle2 size={14} /> {acc?.residual === "Active Management" ? "Acknowledge and send to the Risk Committee" : "Acknowledge and accept"}</button>
            <Ask label="Decline" icon={<CornerUpLeft size={14} />} placeholder="Why the acceptance is declined" confirm="Decline the acceptance" onConfirm={(reason) => runRisk(risk.id, { type: "declineAcceptance", reason }, "Acceptance declined")} />
          </div>
        </div>
      )}
      {can.has("decideAcceptance") && (
        <div className="mt-3 flex flex-wrap gap-2">
          <Ask label="Approve the acceptance" icon={<CheckCircle2 size={14} />} placeholder="A note on the decision" confirm="Approve" onConfirm={(note) => runRisk(risk.id, { type: "decideAcceptance", approve: true, note }, "Acceptance approved")} />
          <Ask label="Decline" icon={<CornerUpLeft size={14} />} placeholder="Why the acceptance is declined" confirm="Decline the acceptance" onConfirm={(note) => runRisk(risk.id, { type: "decideAcceptance", approve: false, note }, "Acceptance declined")} />
        </div>
      )}
      {can.has("withdrawAcceptance") && !can.has("acknowledgeAcceptance") && !can.has("decideAcceptance") && (
        <div className="mt-3"><Ask label={t.code === "accepted" ? "End the acceptance early" : "Close the request"} icon={<Undo2 size={14} />} placeholder="Why it is being ended" confirm="Confirm" onConfirm={(reason) => runRisk(risk.id, { type: "withdrawAcceptance", reason }, "Acceptance ended. A treatment decision is required")} /></div>
      )}

      {/* Choosing */}
      {mayDecide && !choosing && (
        <button type="button" onClick={() => setChanging(true)} className="mt-3 text-xs text-teal-300 font-medium hover:underline inline-flex items-center gap-1"><PenLine size={12} /> {w.treatment?.decision === "Reduce" ? "Add an action or change the decision" : "Change the decision"}</button>
      )}
      {choosing && (
        <Reveal className="mt-3 pt-3 border-t border-line">
          <Label>How will this risk be treated?</Label>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2 mb-3" role="radiogroup" aria-label="Treatment decision">
            {options.map((o) => (
              <button key={o.id} type="button" role="radio" aria-checked={choice === o.id} onClick={() => setChoice(o.id)} className={`text-left rounded-xl border px-3 py-2 transition-colors ${choice === o.id ? "border-teal-400/70 bg-teal-500/10" : "border-slate-700 bg-slate-800 hover:border-slate-500"}`}>
                <div className="text-sm font-medium text-slate-100">{o.id}</div>
                <div className="text-xs text-slate-400 mt-0.5">{o.text}</div>
              </button>
            ))}
          </div>
          {choice === "Reduce" && <ReduceForm risk={risk} limit={limit} done={done} />}
          {choice === "Accept" && <AcceptForm risk={risk} dept={dept} done={done} />}
          {(choice === "Transfer" || choice === "Avoid") && <NoteForm key={choice} risk={risk} decision={choice} done={done} />}
          {changing && !t.actionNeeded && <button type="button" onClick={done} className="mt-2 text-xs text-slate-400 hover:text-slate-200">Leave the decision as it is</button>}
        </Reveal>
      )}
      {!mayDecide && t.actionNeeded && <div className="mt-2 text-xs text-slate-500">The Champion or Head of {dept} decides the treatment.</div>}
    </Panel>
  );
};

/* ─────────────────────────── Re-rating ─────────────────────────── */

const RerateForm = ({ risk, done }: { risk: InfosecRisk; done: () => void }) => {
  const w = riskWf(risk);
  const [x, setX] = useState<AssetRiskRating>(() => (w.pending ? { impact: w.pending.impact, likelihood: w.pending.likelihood, affects: w.pending.affects, ctrl: w.pending.ctrl, controls: w.pending.controls } : ratingOf(risk)));
  const [reason, setReason] = useState(w.pending?.reason ?? "");
  const set = (patch: Partial<AssetRiskRating>) => setX((v) => ({ ...v, ...patch }));
  return (
    <Reveal className="space-y-3">
      <RateFields rating={x} set={set} />
      <ControlFields rating={x} set={set} />
      <RatingResult rating={x} />
      <div><Label>Why is the rating changing?</Label><textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={2} className={field} placeholder="What has changed since it was recorded" /></div>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={!reason.trim()} className={primaryBtn} onClick={() => { if (runRisk(risk.id, { type: "rerate", ...x, reason }, "Re-rating sent for review")) done(); }}><Send size={14} /> Send the re-rating for review</button>
        <button type="button" onClick={done} className={ghostBtn}>Cancel</button>
        <span className="text-xs text-slate-500">The recorded rating stays in force until the re-rating is recorded.</span>
      </div>
    </Reveal>
  );
};

/* ─────────────────────────── Roll-up ─────────────────────────── */

const RollUp = ({ risk, dept, official, openRisk, canLink }: { risk: InfosecRisk; dept: string; official: Risk[]; openRisk: (r: Risk) => void; canLink: boolean }) => {
  const all = useGrc((s) => s.risks);
  const [pickId, setPickId] = useState("");
  const parent = risk.erm ? all.find((x) => x.id === risk.erm) : undefined;
  const inRegister = parent ? official.some((x) => x.id === parent.id) : false;
  const suggested = official.filter((x) => x.category === "Operational - Information Technology" || x.category === "Operational - Business Continuity" || x.dept === dept).sort((a, b) => a.tier - b.tier);
  const others = official.filter((x) => !suggested.includes(x)).sort((a, b) => a.tier - b.tier);
  const escalate = () => {
    const res = useGrc.getState().escalateIsmsRisk(risk.id);
    if (!res.ok) return void toast(res.error, "error");
    toast(`${res.riskId} drafted in Enterprise Risk. Send it for confirmation there`, "success");
  };
  return (
    <Panel title="Roll-up to the enterprise risk register" tip={<InfoTip k="rollUp" size={11} />}>
      {parent ? (
        <div className="rounded-lg bg-inset px-3 py-2 flex items-center gap-2">
          <ArrowUp size={13} className="text-teal-300 flex-shrink-0" />
          <TierBadge tier={parent.tier} compact />
          <button type="button" onClick={() => openRisk(parent)} className="text-sm text-slate-100 truncate hover:underline text-left">{parent.id} · {parent.title}</button>
          {!inRegister && <TonePill tone="warn" title="The enterprise risk is not in the register until it has been approved and assessed.">{wfOf(parent).stage === "Registered" ? "Not assessed yet" : wfOf(parent).stage}</TonePill>}
        </div>
      ) : risk.erm ? <div className="text-sm text-amber-300">Linked to {risk.erm}, which is no longer in the register.</div> : <div className="text-sm text-amber-300">Not part of the enterprise risk register yet.</div>}
      {canLink ? (
        <>
          <div className="flex gap-2 mt-2.5">
            <select value={pickId} onChange={(e) => setPickId(e.target.value)} className={`${pick} flex-1 min-w-0`} aria-label="Enterprise risk">
              <option value="">{risk.erm ? "Change to another enterprise risk…" : "Choose an enterprise risk…"}</option>
              <optgroup label="Suggested">{suggested.map((x) => <option key={x.id} value={x.id}>Tier {x.tier} · {x.id} · {x.title}</option>)}</optgroup>
              <optgroup label="Other risks">{others.map((x) => <option key={x.id} value={x.id}>Tier {x.tier} · {x.id} · {x.title}</option>)}</optgroup>
            </select>
            <button type="button" disabled={!pickId || pickId === risk.erm} onClick={() => { if (runRisk(risk.id, { type: "link", erm: pickId }, `${risk.id} now rolls up to ${pickId}`)) setPickId(""); }} className={primaryBtn}>Link</button>
          </div>
          <div className="flex flex-wrap items-center gap-3 mt-2">
            {!risk.erm && <button type="button" onClick={escalate} className={ghostBtn}>No match? Escalate as a new enterprise risk for {dept}</button>}
            {risk.erm && <button type="button" onClick={() => runRisk(risk.id, { type: "link", erm: null }, `${risk.id} unlinked`)} className="text-xs text-slate-500 hover:text-rose-300">Remove the link</button>}
          </div>
          {!risk.erm && <div className="text-xs text-slate-500 mt-1.5">Escalating drafts a Tier 2 risk in Enterprise Risk under your name. It enters the register only after the Department Head confirms it and the Risk Specialist approves it.</div>}
        </>
      ) : <div className="text-xs text-slate-500 mt-2">The Champion or Head of {dept}, or the {LEAD}, links a recorded asset risk.</div>}
    </Panel>
  );
};

/* ─────────────────────────── The record ─────────────────────────── */

interface AssetRiskDetailProps {
  risk: InfosecRisk;
  /** The official enterprise register, for linking. */
  risks: Risk[];
  openRisk: (r: Risk) => void;
  /** Opens the entry form on this draft. */
  onEditDraft: (id: string) => void;
}

/** One asset risk: where it stands, what this person may do, the treatment decision and the history. */
export const AssetRiskDetail = ({ risk, risks, openRisk, onEditDraft }: AssetRiskDetailProps) => {
  const user = useGrc((s) => s.user);
  const settings = useGrc((s) => s.settings);
  const assets = useGrc((s) => s.assets);
  const [rerating, setRerating] = useState(false);
  const today = todayIso();
  const dept = riskDept(risk, assets);
  const ctx: RiskCtx = { now: `${today}T00:00`, settings, dept };
  const can = allowedRisk(risk, user, ctx);
  const w = riskWf(risk);
  const t = treatmentOf(risk, settings, today);
  const waiting = riskWaitingOn(risk, settings, today);
  const x = ratingOf(risk);
  const recorded = !!w.recordedBy;
  const residual = residualOf(risk);
  const lastReturn = w.status === "Returned" ? [...w.history].reverse().find((h) => h.to === "Returned") : undefined;
  const gaps = recorded ? [] : riskGaps(risk);
  const reviewing = w.status === "With information security lead" || w.status === "With Department Head";
  const p = w.pending;

  return (
    <div className="space-y-3">
      <ProgressTrack steps={riskProgress(risk, settings, today)} label={`Progress of ${risk.id}`} />
      {waiting && <div className="text-sm text-slate-300 flex items-center gap-2"><Hourglass size={14} className="text-amber-300 flex-shrink-0" /><span><b className="font-semibold text-slate-100">Waiting for {waiting.who}:</b> {waiting.what.charAt(0).toLowerCase() + waiting.what.slice(1)}.</span></div>}
      {lastReturn && <div className="rounded-xl bg-rose-900 text-rose-300 px-3.5 py-2 text-sm"><b className="font-semibold">Sent back by {lastReturn.by}:</b> {lastReturn.reason}</div>}

      {/* Steps this person can take on the entry itself */}
      {(can.has("submit") || can.has("record") || can.has("withdraw") || (can.has("rerate") && w.status === "Returned")) && (
        <div className="flex flex-wrap items-start gap-2">
          {can.has("edit") && <button type="button" onClick={() => onEditDraft(risk.id)} className={ghostBtn}><PenLine size={14} /> {w.status === "Returned" ? "Make the changes" : "Carry on with the draft"}</button>}
          {can.has("submit") && <button type="button" disabled={gaps.length > 0} title={gaps.length ? `Still needed: ${gaps.join(", ")}` : undefined} onClick={() => runRisk(risk.id, { type: "submit" }, `${risk.id} sent for review`)} className={primaryBtn}><Send size={14} /> Send for review</button>}
          {can.has("record") && <Ask label={p ? "Record the re-rating" : "Record in the register"} icon={<CheckCircle2 size={14} />} optional placeholder="A note on the review (optional)" confirm="Record" onConfirm={(note) => runRisk(risk.id, { type: "record", note }, `${risk.id} recorded. The appetite check has run`)} />}
          {can.has("return") && <Ask label="Send back" icon={<CornerUpLeft size={14} />} placeholder="What needs to change" confirm="Send back" onConfirm={(reason) => runRisk(risk.id, { type: "return", reason }, `${risk.id} sent back`)} />}
          {can.has("rerate") && w.status === "Returned" && !rerating && <button type="button" onClick={() => setRerating(true)} className={ghostBtn}><PenLine size={14} /> Change the re-rating</button>}
          {can.has("withdraw") && <button type="button" onClick={() => runRisk(risk.id, { type: "withdraw" }, recorded ? "Re-rating withdrawn" : `${risk.id} taken back to edit`)} className={ghostBtn}><Undo2 size={14} /> {recorded ? "Withdraw the re-rating" : "Take back to edit"}</button>}
          {can.has("submit") && gaps.length > 0 && <span className="text-xs text-slate-500 self-center">Still needed before sending: {gaps.join(", ")}.</span>}
        </div>
      )}
      {reviewing && can.has("record") && <div className="text-xs text-slate-500">Recording runs the appetite check. If the level is above the limit, the department is asked for a treatment decision.</div>}

      <Panel title={recorded ? "Recorded assessment" : "Assessment being prepared"} right={recorded ? <span className="text-xs text-slate-500">Recorded by {w.recordedBy}{w.recordedAt ? ` on ${w.recordedAt.slice(0, 10)}` : ""}</span> : undefined}>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
          <Fact label="Threat">{risk.threat || "—"}</Fact>
          <Fact label="Vulnerability" wide>{risk.vuln || "—"}</Fact>
          <Fact label="Affects">{x.affects.map((k) => CIA_WORD[k]).join(", ") || "—"}</Fact>
          <Fact label="Impact · likelihood">{x.impact} {impactLabel(x.impact)} · {x.likelihood} {likelihoodLabel(x.likelihood)}</Fact>
          <Fact label="Before controls"><span className="inline-flex items-center gap-2"><LevelPill level={inherentRating(risk.inherent)} /> score {risk.inherent}</span></Fact>
          <Fact label="Existing controls" wide>{x.controls || <span className="text-slate-500">Not described on this older record</span>}</Fact>
          <Fact label="Control rating">{controlAdequacyLabel(risk.ctrl)}</Fact>
          <Fact label="Residual level"><span className="inline-flex items-center gap-2"><AttentionPill level={residual} /> {RESIDUAL_RISK_LEVEL[residual]}</span></Fact>
          <Fact label="Risk owner">{risk.treatOwner || "—"}</Fact>
        </div>
        {p && (
          <div className="mt-3 rounded-xl border border-amber-400/40 bg-amber-900/40 p-3">
            <div className="text-xs font-semibold text-amber-300 mb-1">Re-rating {w.status === "Returned" ? "sent back" : "waiting for review"} · proposed by {p.by} on {p.at.slice(0, 10)}</div>
            <Row label="Reason">{p.reason}</Row>
            <Row label="Proposed">impact {p.impact}, likelihood {p.likelihood}, controls {controlAdequacyLabel(p.ctrl)} · affects {p.affects.map((k) => CIA_WORD[k]).join(", ")}</Row>
            <Row label="Level if recorded"><span className="inline-flex items-center gap-2"><AttentionPill level={residualOf({ inherent: p.impact + p.likelihood, ctrl: p.ctrl })} /> now <AttentionPill level={residual} /></span></Row>
          </div>
        )}
        {can.has("rerate") && w.status === "Recorded" && !rerating && <button type="button" onClick={() => setRerating(true)} className="mt-3 text-xs text-teal-300 font-medium hover:underline inline-flex items-center gap-1"><PenLine size={12} /> Re-rate this risk</button>}
        {rerating && can.has("rerate") && <div className="mt-3 pt-3 border-t border-line"><RerateForm risk={risk} done={() => setRerating(false)} /></div>}
      </Panel>

      {recorded && (t.above || w.treatment) && <TreatmentArea risk={risk} dept={dept} ctx={ctx} />}

      {recorded && !t.above && (
        <Panel title="Monitoring" right={<AppetiteFlag state={t} />}>
          <p className="text-sm text-slate-300">{t.detail}</p>
          {can.has("review") && <div className="mt-2.5"><Ask label="Record a review with no change" icon={<CheckCircle2 size={14} />} placeholder="What was checked" confirm="Record the review" onConfirm={(note) => runRisk(risk.id, { type: "review", note }, "Review recorded. The next review date is set")} /></div>}
        </Panel>
      )}

      {recorded && <RollUp risk={risk} dept={dept} official={risks} openRisk={openRisk} canLink={can.has("link")} />}

      <Panel title="Change history">
        <ChangeHistory entries={w.history} empty="This asset risk was carried over from the earlier register. Changes made from now on are listed here." />
      </Panel>
    </div>
  );
};
