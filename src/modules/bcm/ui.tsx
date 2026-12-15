"use client";
import { useState, type ReactNode } from "react";
import { CheckCircle2, CornerUpLeft, FilePlus2, Hourglass, Send, TriangleAlert } from "lucide-react";
import { ChangeHistory } from "@/components/workflow/ChangeHistory";
import { ProgressTrack } from "@/components/workflow/ProgressTrack";
import { Disclosure } from "@/components/ui/Reveal";
import { hoursText, reviewOf, waitingOn, type Check, type ProgressStep, type RouteCommand } from "@/lib/continuity";
import type { Criticality } from "@/lib/methodology";
import { toast } from "@/lib/toast";
import { useGrc } from "@/store/grc";
import { ghostBtn, inputCls, primaryBtn, selectCls } from "@/modules/erm/parts";
import type { ActionPriority, ChangeEntry, ContinuityReturn, ContinuityStage, ContinuityVersion } from "@/types/domain";

export { ghostBtn, inputCls, primaryBtn, selectCls };
export const linkBtn = "text-xs text-teal-300 font-medium hover:underline whitespace-nowrap";
export const smallBtn = "btn-primary text-white rounded-lg px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed";
export const smallGhost = "rounded-lg border border-slate-600 px-2.5 py-1.5 text-xs text-slate-200 hover:border-teal-400 whitespace-nowrap";

export const todayIso = () => new Date().toISOString().slice(0, 10);
/** Local date and time for form defaults, YYYY-MM-DDTHH:mm. */
export const nowLocal = (): string => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
/** A date-time as people read it: 2026-08-04 13:10. */
export const when = (iso: string | undefined | null) => (iso ? iso.replace("T", " ") : "—");

/** The person chosen in the header. */
export const useActor = () => useGrc((s) => s.user);

/** Shows the refusal when a step did not go through, or the confirmation when it did. Returns true when it went through. */
export const say = (res: { ok: boolean; error?: string }, done?: string): boolean => {
  if (!res.ok) {
    toast(res.error ?? "That could not be done.", "error");
    return false;
  }
  if (done) toast(done, "success");
  return true;
};

const TONE = {
  ok: "bg-emerald-900 text-emerald-300",
  warn: "bg-amber-900 text-amber-300",
  bad: "bg-rose-900 text-rose-300",
  info: "bg-cyan-900 text-cyan-300",
  teal: "bg-teal-900 text-teal-200",
  muted: "bg-inset-2 text-slate-400",
} as const;
export type ChipTone = keyof typeof TONE;

export const Chip = ({ tone = "muted", children, title }: { tone?: ChipTone; children: ReactNode; title?: string }) => (
  <span title={title} className={`inline-flex items-center gap-1 text-xs rounded-full px-2 py-0.5 font-medium whitespace-nowrap ${TONE[tone]}`}>{children}</span>
);

const STAGE_TONE: Record<ContinuityStage, ChipTone> = { Draft: "muted", "With Department Head": "warn", "With Risk Specialist": "info", Approved: "ok" };
/** Where a record is on its approval path. A draft that was sent back says so. */
export const StagePill = ({ stage, returned, inForce }: { stage: ContinuityStage; returned?: ContinuityReturn; inForce?: number }) => (
  <span className="inline-flex flex-wrap items-center gap-1.5">
    <Chip tone={stage === "Draft" && returned ? "bad" : STAGE_TONE[stage]}>{stage === "Draft" ? (returned ? "Sent back for changes" : "Draft") : stage === "Approved" ? "Approved" : `Waiting: ${stage.replace("With ", "")}`}</Chip>
    {inForce != null && stage !== "Approved" && <Chip tone="ok">Version {inForce} in force</Chip>}
  </span>
);

export const CritPill = ({ level }: { level: Criticality }) => (
  <Chip tone={level === "Critical" ? "bad" : level === "High" ? "warn" : "muted"}>{level === "—" ? "Not rated yet" : level === "Non-Critical" ? "Non-critical" : level}</Chip>
);

/** Whether the yearly review is due, as a chip. Nothing for a record that was never approved. */
export const ReviewChip = ({ nextReview }: { nextReview?: string }) => {
  if (!nextReview) return null;
  const r = reviewOf({ nextReview }, todayIso());
  return <Chip tone={r.overdue ? "bad" : r.soon ? "warn" : "muted"}>{r.label}</Chip>;
};

/** Small labelled value. */
export const Fact = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="rounded-lg bg-inset px-3 py-2 min-w-0">
    <div className="text-[11px] text-slate-500">{label}</div>
    <div className="text-sm text-slate-100 mt-0.5 break-words">{children}</div>
  </div>
);

export const Field = ({ label, hint, children, className = "" }: { label: string; hint?: string; children: ReactNode; className?: string }) => (
  <div className={className}>
    <label className="text-xs font-medium text-slate-400">{label}</label>
    {children}
    {hint && <div className="text-[11px] text-slate-500 mt-0.5">{hint}</div>}
  </div>
);

/** A time in hours. Blank means "not stated". */
export const HoursInput = ({ value, onChange, label }: { value: number | null; onChange: (v: number | null) => void; label: string }) => (
  <div className="relative mt-1">
    <input type="number" min={0} step={0.25} aria-label={label} value={value ?? ""} onChange={(e) => onChange(e.target.value === "" ? null : Math.max(0, Number(e.target.value)))} className="w-full rounded-xl border border-slate-700 pl-3 pr-12 py-2 text-sm focus:outline-none focus:border-teal-400" />
    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-500 pointer-events-none">hours</span>
  </div>
);

/** A reason (or note) with its confirm and cancel buttons. The confirm button stays off until something is written, unless the note is optional. */
export const ReasonBox = ({ label, placeholder, confirm, onConfirm, onCancel, optional = false }: { label: string; placeholder?: string; confirm: string; onConfirm: (text: string) => void; onCancel: () => void; optional?: boolean }) => {
  const [text, setText] = useState("");
  return (
    <div className="reveal rounded-xl border border-amber-800 bg-amber-950 p-3 mt-3" data-reason-box>
      <label className="text-xs font-medium text-slate-300">{label}</label>
      <textarea autoFocus rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder={placeholder} className={inputCls} />
      <div className="flex justify-end gap-2 mt-2">
        <button type="button" onClick={onCancel} className={smallGhost}>Cancel</button>
        <button type="button" disabled={!optional && !text.trim()} onClick={() => onConfirm(text)} className={smallBtn}>{confirm}</button>
      </div>
    </div>
  );
};

/** What is missing or flagged: blocking items first, flags after. */
export const Checks = ({ checks, title = "Before this can be sent" }: { checks: Check[]; title?: string }) => {
  if (!checks.length) return null;
  const blocking = checks.filter((c) => c.blocking), flags = checks.filter((c) => !c.blocking);
  return (
    <div className="mt-3 space-y-2" data-checks>
      {blocking.length > 0 && (
        <div className="rounded-xl border border-rose-800 bg-rose-950 px-3 py-2.5">
          <div className="text-xs font-semibold text-rose-300 flex items-center gap-1.5"><TriangleAlert size={13} /> {title}</div>
          <ul className="mt-1 text-xs text-slate-200 list-disc pl-5 space-y-0.5">{blocking.map((c) => <li key={c.text}>{c.text}</li>)}</ul>
        </div>
      )}
      {flags.length > 0 && (
        <div className="rounded-xl border border-amber-800 bg-amber-950 px-3 py-2.5">
          <div className="text-xs font-semibold text-amber-300">Flagged (does not stop the approval)</div>
          <ul className="mt-1 text-xs text-slate-200 list-disc pl-5 space-y-0.5">{flags.map((c) => <li key={c.text}>{c.text}</li>)}</ul>
        </div>
      )}
    </div>
  );
};

interface Routed {
  stage: ContinuityStage;
  dept: string;
  version: number;
  preparedBy: string;
  returned?: ContinuityReturn;
  versions: ContinuityVersion[];
  inForce?: { version: number };
}

/**
 * The approval path of an impact analysis or a continuity plan: where it stands, who has it,
 * and the buttons this person is allowed. Sending back and starting a new version ask for a reason.
 */
export const RoutePanel = ({ record, noun, steps, can, run, children }: {
  record: Routed;
  /** "impact analysis" or "plan" */
  noun: string;
  steps: ProgressStep[];
  can: Set<string>;
  /** Applies the step and reports the result. */
  run: (cmd: RouteCommand, done: string) => boolean;
  /** Checks and warnings shown under the buttons */
  children?: ReactNode;
}) => {
  const me = useActor();
  const [ask, setAsk] = useState<"sendBack" | "revise" | null>(null);
  const isHead = me.role === "Department Head" && me.dept === record.dept;
  const any = ["submit", "headApprove", "sendBack", "approve", "revise"].some((k) => can.has(k));
  return (
    <div data-route-panel>
      <ProgressTrack steps={steps} label={`Progress of the ${noun}`} />
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div className="text-sm text-slate-300 flex items-center gap-1.5">
          <Hourglass size={14} className="text-slate-500" />
          {record.stage === "Approved" ? <>Version {record.version} is approved and in force.</> : <>Waiting for <strong className="text-slate-100 font-semibold">{waitingOn(record)}</strong>.</>}
        </div>
        <div className="flex flex-wrap gap-2">
          {can.has("submit") && (
            <button type="button" data-cmd="submit" className={primaryBtn} onClick={() => run({ type: "submit" }, isHead ? `Signed off and sent to the Risk Specialist.` : `Sent to the Head of ${record.dept} to sign off.`)}>
              <Send size={14} /> {isHead ? "Sign off and send to the Risk Specialist" : "Send to the Department Head"}
            </button>
          )}
          {can.has("headApprove") && (
            <button type="button" data-cmd="headApprove" className={primaryBtn} onClick={() => run({ type: "headApprove" }, "Signed off. It is now with the Risk Specialist to review.")}>
              <CheckCircle2 size={14} /> Sign off and send to the Risk Specialist
            </button>
          )}
          {can.has("approve") && (
            <button type="button" data-cmd="approve" className={primaryBtn} onClick={() => run({ type: "approve" }, `Approved as version ${record.version}. The next review is due in one year.`)}>
              <CheckCircle2 size={14} /> Approve version {record.version}
            </button>
          )}
          {can.has("sendBack") && <button type="button" data-cmd="sendBack" className={ghostBtn} onClick={() => setAsk("sendBack")}><CornerUpLeft size={14} /> Send back</button>}
          {can.has("revise") && <button type="button" data-cmd="revise" className={ghostBtn} onClick={() => setAsk("revise")}><FilePlus2 size={14} /> Start a new version</button>}
          {!any && record.stage !== "Approved" && <span className="text-xs text-slate-500">Nothing for you to do here at this stage.</span>}
        </div>
      </div>
      {ask === "sendBack" && (
        <ReasonBox label={`Why are you sending the ${noun} back? ${record.preparedBy} will see this.`} confirm="Send back" onCancel={() => setAsk(null)}
          onConfirm={(reason) => { if (run({ type: "sendBack", reason }, `Sent back to ${record.preparedBy} with your reason.`)) setAsk(null); }} />
      )}
      {ask === "revise" && (
        <ReasonBox label={`What is the new version for? Version ${record.version} stays in force until the new one is approved.`} placeholder="For example: yearly review, new system, change after an exercise" confirm={`Open version ${record.version + 1} as a draft`} onCancel={() => setAsk(null)}
          onConfirm={(reason) => { if (run({ type: "revise", reason }, `Version ${record.version + 1} opened as a draft. Version ${record.version} stays in force.`)) setAsk(null); }} />
      )}
      {record.stage === "Draft" && record.returned && (
        <div className="mt-3 rounded-xl border border-rose-800 bg-rose-950 px-3 py-2.5 text-sm text-slate-200" data-returned>
          <span className="font-semibold text-rose-300">Sent back by {record.returned.by}</span> on {when(record.returned.at)}: {record.returned.reason}
        </div>
      )}
      {record.stage !== "Approved" && record.inForce && (
        <div className="mt-3 rounded-xl bg-inset px-3 py-2 text-xs text-slate-400">Version {record.inForce.version} stays in force, and the rest of the system keeps reading it, until this draft is approved.</div>
      )}
      {children}
    </div>
  );
};

/** The approved versions of a record, newest first, with the draft being worked on. */
export const VersionList = ({ record }: { record: Routed }) => {
  const rows = [...record.versions].reverse();
  const drafting = record.stage !== "Approved";
  return (
    <table className="w-full text-sm" data-version-list>
      <thead><tr className="text-left text-xs text-slate-400">{["Version", "Approved on", "Approved by", "Signed off by", "What it was for"].map((h) => <th key={h} className="py-1.5 pr-3 font-medium">{h}</th>)}</tr></thead>
      <tbody>
        {drafting && (
          <tr className="border-t border-line"><td className="py-1.5 pr-3 text-slate-100">{record.version} <Chip>{record.stage === "Draft" ? "draft" : "in approval"}</Chip></td><td className="py-1.5 pr-3 text-slate-500" colSpan={4}>Not approved yet</td></tr>
        )}
        {rows.map((v, i) => (
          <tr key={v.version} className="border-t border-line">
            <td className="py-1.5 pr-3 text-slate-100">{v.version} {i === 0 && <Chip tone="ok">in force</Chip>}</td>
            <td className="py-1.5 pr-3 text-slate-300">{v.approvedAt}</td>
            <td className="py-1.5 pr-3 text-slate-300">{v.approvedBy}</td>
            <td className="py-1.5 pr-3 text-slate-300">{v.headApprovedBy ?? "—"}</td>
            <td className="py-1.5 pr-3 text-slate-400">{v.note ?? "—"}</td>
          </tr>
        ))}
        {!rows.length && !drafting && <tr><td colSpan={5} className="py-2 text-slate-500">No approved version yet.</td></tr>}
      </tbody>
    </table>
  );
};

/** The change history of a record, folded away until asked for. */
export const HistoryFold = ({ entries, open = false }: { entries: ChangeEntry[]; open?: boolean }) => (
  <Disclosure title="Change history" sub="Who did what and when, with the reason and the values that changed." badge={<Chip>{entries.length} {entries.length === 1 ? "entry" : "entries"}</Chip>} defaultOpen={open}>
    <ChangeHistory entries={entries} />
  </Disclosure>
);

/** Owner, target date and priority for a corrective action, with the button that raises it. */
export const ActionForm = ({ owner: owner0 = "", target: target0 = "", fixed = false, label = "Raise corrective action", onRaise, onCancel }: {
  owner?: string;
  target?: string;
  /** Owner and date are already on the finding: only the priority is asked. */
  fixed?: boolean;
  label?: string;
  onRaise: (input: { owner: string; target: string; priority: ActionPriority }) => void;
  onCancel: () => void;
}) => {
  const [owner, setOwner] = useState(owner0);
  const [target, setTarget] = useState(target0);
  const [priority, setPriority] = useState<ActionPriority>("High");
  return (
    <div className="reveal rounded-xl border border-line bg-inset p-3 mt-2 grid sm:grid-cols-4 gap-2 items-end" data-action-form>
      {!fixed && <Field label="Action owner"><input value={owner} onChange={(e) => setOwner(e.target.value)} className={inputCls} /></Field>}
      {!fixed && <Field label="Target date"><input type="date" value={target} onChange={(e) => setTarget(e.target.value)} className={inputCls} /></Field>}
      <Field label="Priority"><select value={priority} onChange={(e) => setPriority(e.target.value as ActionPriority)} className={selectCls}>{(["Critical", "High", "Medium", "Low"] as const).map((p) => <option key={p}>{p}</option>)}</select></Field>
      <div className="flex gap-2 justify-end sm:col-start-4">
        <button type="button" onClick={onCancel} className={smallGhost}>Cancel</button>
        <button type="button" disabled={!owner.trim() || !target} onClick={() => onRaise({ owner, target, priority })} className={smallBtn}>{label}</button>
      </div>
    </div>
  );
};

export { hoursText };
