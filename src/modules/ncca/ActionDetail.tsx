"use client";
import { useState, type ReactNode } from "react";
import { ArrowRight, Ban, CalendarClock, CheckCircle2, CornerUpLeft, FileCheck2, Flag, History, PenLine, Play, Search, UserRoundCog } from "lucide-react";
import { ChangeHistory } from "@/components/workflow/ChangeHistory";
import { ProgressTrack } from "@/components/workflow/ProgressTrack";
import { InfoTip } from "@/components/ui/InfoTip";
import { Reveal } from "@/components/ui/Reveal";
import {
  ACTION_PRIORITIES, allowed, canRetest, dueDate, isExtended, isOverdue, isSpecialist, linkedRiskAppetite, needsRootCause, progressOf, statusOf, verifyBlock, waitingOn,
  type Actor, type Command, type CommandType,
} from "@/lib/actions";
import { addDays } from "@/lib/settings";
import { toast } from "@/lib/toast";
import { Fact, Field, ghostBtn, inputCls, primaryBtn, selectCls } from "@/modules/erm/parts";
import type { ActionPriority, CorrectiveAction, GrcSettings, Risk } from "@/types/domain";
import { CloseButton, FormError, Note, OverdueChip, PriorityChip, SourceChip, StatusChip, runAction, todayIso } from "./ui";

type FormKey = Exclude<CommandType, "start">;

const BUTTONS: { cmd: CommandType; label: string; icon: ReactNode; primary?: boolean }[] = [
  { cmd: "start", label: "Start work", icon: <Play size={14} />, primary: true },
  { cmd: "verify", label: "Verify and close", icon: <CheckCircle2 size={14} />, primary: true },
  { cmd: "sendBack", label: "Send back", icon: <CornerUpLeft size={14} /> },
  { cmd: "decideExtension", label: "Decide the extension", icon: <CalendarClock size={14} />, primary: true },
  { cmd: "submitEvidence", label: "Submit closure evidence", icon: <FileCheck2 size={14} />, primary: true },
  { cmd: "progress", label: "Update progress", icon: <PenLine size={14} /> },
  { cmd: "rootCause", label: "Record the root cause", icon: <Search size={14} /> },
  { cmd: "requestExtension", label: "Ask for more time", icon: <CalendarClock size={14} /> },
  { cmd: "reassign", label: "Change the owner", icon: <UserRoundCog size={14} /> },
  { cmd: "priority", label: "Change the priority", icon: <Flag size={14} /> },
  { cmd: "cancel", label: "Cancel the action", icon: <Ban size={14} /> },
];

const FORM_TITLE: Record<FormKey, string> = {
  progress: "Update progress",
  rootCause: "Record the root cause",
  submitEvidence: "Submit closure evidence",
  verify: "Verify and close",
  sendBack: "Send back to the owner",
  requestExtension: "Ask for more time",
  decideExtension: "Decide the extension request",
  reassign: "Change the owner",
  priority: "Change the priority",
  cancel: "Cancel the action",
};

const DONE: Record<CommandType, string> = {
  start: "Work started",
  progress: "Progress saved",
  rootCause: "Root cause recorded",
  submitEvidence: "Evidence sent to the Risk Specialist to verify",
  verify: "Verified and closed",
  sendBack: "Sent back to the owner",
  requestExtension: "Extension request sent to the Risk Specialist",
  decideExtension: "Extension decided",
  reassign: "Owner changed",
  priority: "Priority changed",
  cancel: "Action cancelled",
};

const when = (iso?: string) => (iso ? iso.replace("T", " ") : "—");
const textarea = `${inputCls} resize-y`;

interface StepFormProps {
  form: FormKey;
  action: CorrectiveAction;
  today: string;
  owners: string[];
  onDone: () => void;
  onCancel: () => void;
}

/** The small form behind one button. It sends the step to the store and shows the reason when it is refused. */
const StepForm = ({ form, action, today, owners, onDone, onCancel }: StepFormProps) => {
  const [text, setText] = useState("");
  const [evidence, setEvidence] = useState(action.evidence ?? "");
  const [cause, setCause] = useState(action.rootCause ?? "");
  const [date, setDate] = useState("");
  const [owner, setOwner] = useState("");
  const [priority, setPriority] = useState<ActionPriority | "">("");
  const [error, setError] = useState("");
  const due = dueDate(action);
  const ext = action.extension;

  const send = (cmd: Command, done = DONE[cmd.type]) => {
    const res = runAction(action.id, cmd);
    if (!res.ok) { setError(res.error); return; }
    toast(`${action.id}: ${done}`, "success");
    onDone();
  };

  const submit = () => {
    switch (form) {
      case "progress": return send({ type: "progress", note: text });
      case "rootCause": return send({ type: "rootCause", rootCause: cause });
      case "submitEvidence": return send({ type: "submitEvidence", evidence, rootCause: cause, note: text });
      case "verify": return send({ type: "verify", note: text, retestDate: date || undefined });
      case "sendBack": return send({ type: "sendBack", reason: text });
      case "requestExtension": return send({ type: "requestExtension", newDate: date, reason: text });
      case "reassign": return send({ type: "reassign", owner, reason: text });
      case "priority": return priority ? send({ type: "priority", priority, reason: text }) : setError("Choose a priority.");
      case "cancel": return send({ type: "cancel", reason: text });
      case "decideExtension": return;
    }
  };

  const submitLabel: Record<FormKey, string> = {
    progress: "Save the update", rootCause: "Save the root cause", submitEvidence: "Send for verification", verify: "Verify and close", sendBack: "Send back",
    requestExtension: "Send the request", decideExtension: "", reassign: "Change the owner", priority: "Change the priority", cancel: "Cancel the action",
  };

  return (
    <Reveal>
      <div className="rounded-2xl border border-teal-400/30 bg-teal-500/[0.04] p-4 space-y-3" data-action-form={form}>
        <div className="text-sm font-semibold text-slate-100">{FORM_TITLE[form]}</div>

        {form === "progress" && (
          <Field label="What has been done since the last update">
            <textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} className={textarea} data-f="note" />
          </Field>
        )}

        {form === "rootCause" && (
          <Field label="Root cause" tip="Why the finding happened, not what happened. The action should remove this cause.">
            <textarea rows={3} value={cause} onChange={(e) => setCause(e.target.value)} className={textarea} data-f="rootCause" />
          </Field>
        )}

        {form === "submitEvidence" && (
          <>
            <Field label="Closure evidence" tip="A reference the Risk Specialist can look up: a file name, a record number or a link. Files are not uploaded here.">
              <input value={evidence} onChange={(e) => setEvidence(e.target.value)} className={inputCls} placeholder="File name, record number or link" data-f="evidence" />
            </Field>
            {needsRootCause(action.source) && (
              <Field label="Root cause" tip="Required for findings from incidents, audits, exercises, tests and control testing.">
                <textarea rows={2} value={cause} onChange={(e) => setCause(e.target.value)} className={textarea} data-f="rootCause" />
              </Field>
            )}
            <Field label="Note for the Risk Specialist (optional)">
              <input value={text} onChange={(e) => setText(e.target.value)} className={inputCls} data-f="note" />
            </Field>
            <p className="text-xs text-slate-400">The action then waits for the Risk Specialist, who checks the evidence and closes it or sends it back.</p>
          </>
        )}

        {form === "verify" && (
          <>
            <Note tone="muted">
              <span className="text-slate-500">Evidence: </span><span className="text-slate-100">{action.evidence || "—"}</span>
              {action.rootCause && <><br /><span className="text-slate-500">Root cause: </span><span className="text-slate-100">{action.rootCause}</span></>}
            </Note>
            <Field label="What you checked" tip="Recorded with today's date as the verification: the action addressed the cause.">
              <textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} className={textarea} data-f="note" />
            </Field>
            {canRetest(action.source) && (
              <Field label="Retest date (optional)" tip="When the fix will be exercised or tested again.">
                <input type="date" min={today} value={date} onChange={(e) => setDate(e.target.value)} className={inputCls} data-f="retestDate" />
              </Field>
            )}
          </>
        )}

        {form === "sendBack" && (
          <Field label="Why it is going back" tip="The owner sees this reason and submits new evidence when the work is done.">
            <textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} className={textarea} data-f="reason" />
          </Field>
        )}

        {form === "requestExtension" && (
          <>
            <div className="grid sm:grid-cols-2 gap-3">
              <Fact label="Current date">{due || "—"}</Fact>
              <Field label="New date">
                <input type="date" min={due ? addDays(due, 1) : today} value={date} onChange={(e) => setDate(e.target.value)} className={inputCls} data-f="newDate" />
              </Field>
            </div>
            <Field label="Reason for the extension">
              <textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} className={textarea} data-f="reason" />
            </Field>
            <p className="text-xs text-slate-400">The Risk Specialist approves or declines. The original target date ({action.target || "—"}) stays on record either way.</p>
          </>
        )}

        {form === "decideExtension" && ext && (
          <>
            <div className="grid sm:grid-cols-2 gap-2">
              <Fact label="Date in force now">{due || "—"}</Fact>
              <Fact label="New date asked for">{ext.newDate}</Fact>
              <div className="sm:col-span-2"><Fact label={`Reason given by ${ext.requestedBy}`}>{ext.reason}</Fact></div>
            </div>
            <Field label="Your note" tip="Required when you decline.">
              <textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} className={textarea} data-f="note" />
            </Field>
          </>
        )}

        {form === "reassign" && (
          <>
            <div className="grid sm:grid-cols-2 gap-3">
              <Fact label="Current owner">{action.owner || "—"}</Fact>
              <Field label="New owner">
                <input list={`owners-${action.id}`} value={owner} onChange={(e) => setOwner(e.target.value)} className={inputCls} data-f="owner" />
                <datalist id={`owners-${action.id}`}>{owners.filter((o) => o !== action.owner).map((o) => <option key={o} value={o} />)}</datalist>
              </Field>
            </div>
            <Field label="Reason for the change">
              <input value={text} onChange={(e) => setText(e.target.value)} className={inputCls} data-f="reason" />
            </Field>
          </>
        )}

        {form === "priority" && (
          <>
            <div className="grid sm:grid-cols-2 gap-3">
              <Fact label="Current priority">{String(action.priority || "—")}</Fact>
              <Field label="New priority">
                <select value={priority} onChange={(e) => setPriority(e.target.value as ActionPriority | "")} className={selectCls} data-f="priority">
                  <option value="">Choose…</option>
                  {ACTION_PRIORITIES.filter((p) => p !== action.priority).map((p) => <option key={p}>{p}</option>)}
                </select>
              </Field>
            </div>
            <Field label="Reason for the change">
              <input value={text} onChange={(e) => setText(e.target.value)} className={inputCls} data-f="reason" />
            </Field>
          </>
        )}

        {form === "cancel" && (
          <Field label="Why the action is no longer needed" tip="A cancelled action stays on record with this reason and cannot be reopened.">
            <textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} className={textarea} data-f="reason" />
          </Field>
        )}

        <FormError>{error}</FormError>
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" onClick={onCancel} className={ghostBtn}>Back</button>
          {form === "decideExtension" ? (
            <>
              <button type="button" data-submit="decline" onClick={() => send({ type: "decideExtension", approve: false, note: text }, "Extension declined")} className={ghostBtn}>Decline</button>
              <button type="button" data-submit="approve" onClick={() => send({ type: "decideExtension", approve: true, note: text }, `Extension approved to ${ext?.newDate ?? ""}`)} className={primaryBtn}>Approve the new date</button>
            </>
          ) : (
            <button type="button" data-submit={form} onClick={submit} className={primaryBtn}>{submitLabel[form]}</button>
          )}
        </div>
      </div>
    </Reveal>
  );
};

interface ActionDetailProps {
  action: CorrectiveAction;
  user: Actor;
  risks: Risk[];
  settings: GrcSettings;
  /** Names offered when the owner is changed. */
  owners: string[];
  onClose: () => void;
}

/** One corrective action: where it stands, the facts, the steps this person may take and the full history. */
export const ActionDetail = ({ action, user, risks, settings, owners, onClose }: ActionDetailProps) => {
  const [form, setForm] = useState<FormKey | null>(null);
  const today = todayIso();
  const status = statusOf(action);
  const can = allowed(action, user);
  const due = dueDate(action);
  const waiting = waitingOn(action);
  const appetite = linkedRiskAppetite(action, risks, settings, today);
  const risk = action.risk ? risks.find((r) => r.id === action.risk) : undefined;
  const ext = action.extension;
  const blocked = isSpecialist(user) && status !== "Closed" && status !== "Cancelled" ? verifyBlock(action, user) : null;
  const buttons = BUTTONS.filter((b) => can.has(b.cmd));

  const press = (cmd: CommandType) => {
    if (cmd !== "start") { setForm(cmd); return; }
    const res = runAction(action.id, { type: "start" });
    toast(res.ok ? `${action.id}: ${DONE.start}` : res.error, res.ok ? "success" : "error");
  };

  return (
    <div data-action-detail={action.id}>
      <div className="flex items-start justify-between gap-3 mb-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
            <span className="font-mono">{action.id}</span>
            <SourceChip>{action.source}</SourceChip>
            <StatusChip status={status} />
            {isOverdue(action, today) && <OverdueChip />}
            <PriorityChip priority={String(action.priority ?? "")} />
          </div>
          <h3 className="text-lg font-semibold text-slate-100 mt-1.5 leading-snug">{action.desc}</h3>
        </div>
        <CloseButton onClose={onClose} />
      </div>

      <div className="rounded-2xl bg-inset border border-line px-3 py-4">
        <ProgressTrack steps={progressOf(action, today)} label={`Progress of ${action.id}`} />
      </div>

      {waiting && (
        <div className="mt-3 flex items-start gap-2 text-sm text-slate-200" data-waiting-on>
          <ArrowRight size={15} className="text-teal-300 mt-0.5 flex-shrink-0" />
          <span><span className="font-semibold">Next: {waiting.who}.</span> {waiting.what}.</span>
        </div>
      )}
      {status === "Closed" && <div className="mt-3"><Note tone="ok">{action.verification ? `Verified and closed on ${action.verification.date} by ${action.verification.by}.` : "Closed before verification was recorded in this tracker."} A closed action cannot be changed.</Note></div>}
      {status === "Cancelled" && <div className="mt-3"><Note tone="muted">Cancelled{action.cancelled ? ` on ${action.cancelled.at.slice(0, 10)} by ${action.cancelled.by}: ${action.cancelled.reason}` : ""}. A cancelled action cannot be changed.</Note></div>}
      {ext?.status === "Requested" && <div className="mt-3"><Note tone="warn">{ext.requestedBy} asked to move the date to {ext.newDate}. The Risk Specialist decides. Until then the date in force is {due || "—"}.</Note></div>}
      {blocked && <div className="mt-3"><Note tone="warn">{blocked}</Note></div>}
      {appetite && (
        <div className="mt-3" data-appetite={appetite.above ? "above" : "within"}>
          <Note tone={appetite.priorityLow ? "bad" : appetite.above ? "warn" : appetite.state.tone === "muted" ? "muted" : "ok"}>
            <span className="font-semibold">{appetite.message}</span> {appetite.above && <span>{appetite.state.detail}</span>}
          </Note>
        </div>
      )}

      {status !== "Closed" && status !== "Cancelled" && (
        <div className="mt-4">
          {form ? (
            <StepForm key={form} form={form} action={action} today={today} owners={owners} onDone={() => setForm(null)} onCancel={() => setForm(null)} />
          ) : buttons.length ? (
            <div className="flex flex-wrap gap-2" data-action-buttons>
              {buttons.map((b) => (
                <button key={b.cmd} type="button" data-cmd={b.cmd} onClick={() => press(b.cmd)} className={b.primary ? primaryBtn : ghostBtn}>
                  {b.icon} {b.label}
                </button>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-400">You can read this action. Only its owner, the Champion or Head of {action.dept || "its department"} and the Risk Specialist can change it.</p>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-5">
        <Fact label="Department">{action.dept || "Not set"}</Fact>
        <Fact label="Owner">{action.owner || "—"}</Fact>
        <Fact label="Raised">{action.raisedBy ? `${action.raisedBy} · ${when(action.raisedAt)}` : "Before this tracker kept a history"}</Fact>
        <Fact label={isExtended(action) ? "Original target date" : "Target date"}>{action.target || "—"}</Fact>
        {isExtended(action) && <Fact label="Extended to (date in force)">{due}{ext?.status === "Approved" && ext.decidedBy ? ` · approved by ${ext.decidedBy}` : ""}</Fact>}
        <Fact label="Linked risk">{risk ? `${risk.id} · ${risk.title}` : action.risk || "None"}</Fact>
        {action.clause && <Fact label="Standard clause">{action.clause}</Fact>}
        {action.retestDate && <Fact label="Retest date">{action.retestDate}</Fact>}
        {action.note && <div className="sm:col-span-2"><Fact label="Background">{action.note}</Fact></div>}
        <div className="sm:col-span-2">
          <Fact label="Root cause">
            {action.rootCause || (needsRootCause(action.source) ? <span className="text-slate-400">Not recorded yet. Required before closure for this kind of finding.</span> : <span className="text-slate-400">Not recorded</span>)}
          </Fact>
        </div>
        {action.lastUpdate && <div className="sm:col-span-2"><Fact label={`Latest update · ${action.lastUpdate.by} · ${when(action.lastUpdate.at)}`}>{action.lastUpdate.note}</Fact></div>}
        {action.evidence && <div className="sm:col-span-2"><Fact label={`Closure evidence${action.evidenceBy ? ` · ${action.evidenceBy} · ${when(action.evidenceAt)}` : ""}`}>{action.evidence}</Fact></div>}
        {action.verification && <div className="sm:col-span-2"><Fact label={`Verification · ${action.verification.by} · ${action.verification.date}`}>{action.verification.note}</Fact></div>}
        {ext && ext.status !== "Requested" && (
          <div className="sm:col-span-2">
            <Fact label={`Extension to ${ext.newDate} · ${ext.status.toLowerCase()}${ext.decidedBy ? ` by ${ext.decidedBy}` : ""}`}>
              {ext.reason}{ext.note ? ` Decision note: ${ext.note}` : ""}
            </Fact>
          </div>
        )}
      </div>

      <div className="mt-6">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-100 mb-3">
          <History size={15} className="text-teal-300" /> Change history
          <InfoTip term="Change history" text="Every step taken on this action, newest first: who did it, when, the reason given and what changed. Lines are only ever added." />
        </div>
        <ChangeHistory entries={action.history ?? []} empty="No history: this action was recorded before the tracker kept one. Steps taken from now on are listed here." />
      </div>
    </div>
  );
};
