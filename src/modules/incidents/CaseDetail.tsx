"use client";
import { CardBand } from "@/components/ui/CardBand";
import { useState, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, Bell, Check, ClipboardList, FileSearch, FileText, History, Link2, ListChecks, Lock, MessageSquare, Paperclip, Plus, UserRound } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { InfoTip } from "@/components/ui/InfoTip";
import { Disclosure, Reveal } from "@/components/ui/Reveal";
import { ChangeHistory } from "@/components/workflow/ChangeHistory";
import { ProgressTrack } from "@/components/workflow/ProgressTrack";
import { DEPTS } from "@/data/org";
import {
  ACK_HOURS, ACTION_STATUSES, ACTION_TYPES, HSE_EVENT_TYPES, PRIORITIES, RESPONSE_LEVELS, RISK_OUTCOMES, SEVERITIES,
  ackState, actionDone, actionOverdue, actionRights, allowed, canSee, canSeeEvidence, canSeeInvestigation, canSeeRestricted, caseProgress, closureGaps, closureRoute,
  followUpActions, hseFields, isEnded, isHseTeam, isInvestigator, isReporter, isSpecialist, isTeamOnlyEntry, mayConfirmLevel3, myOpenActions, needsMe, nextActor,
  reportState, responseLead, responsibleTeam, toChangeEntries, waitingFor,
  type Command, type CommandType,
} from "@/lib/incidents";
import { wfOf } from "@/lib/riskWorkflow";
import { RISK_CATEGORIES } from "@/lib/riskTaxonomy";
import { toast } from "@/lib/toast";
import { useGrc } from "@/store/grc";
import type { NavTarget, Risk, Role } from "@/types/domain";
import type { Amount, HseEventType, IncidentAction, IncidentEvent, IncidentSeverity, Investigation, ResponseLevel, ResponsePriority, RiskOutcomeType } from "@/types/incident";
import { CaseStatusPill, Field, LevelPill, Line, PriorityPill, SeverityPill, StreamChip, Tag, eventTime, ghostBtn, inputCls, linkBtn, nowLocal, primaryBtn, reportName, reportShort, selectCls, when } from "./ui";

const money = (a: Amount) => (a.kind === "Unknown" ? "Not known yet" : `AED ${(a.value ?? 0).toLocaleString("en-US")}${a.kind === "Estimated" ? " (estimated)" : ""}`);
const ownerOptions = (dept: string) => [`${dept} Champion`, `Head of ${dept}`, ...DEPTS.filter((d) => d !== dept).map((d) => `${d} Champion`)];
const today = () => new Date().toISOString().slice(0, 10);

/* ─────────────────────────── Small forms ─────────────────────────── */

const FormBox = ({ title, children }: { title: string; children: ReactNode }) => (
  <Reveal className="mt-3 rounded-2xl bg-white/70 border border-line p-4">
    <div className="text-sm font-semibold text-slate-100 mb-3">{title}</div>
    {children}
  </Reveal>
);
const FormButtons = ({ cta, onSubmit, onCancel }: { cta: string; onSubmit: () => void; onCancel: () => void }) => (
  <div className="mt-4 flex flex-wrap gap-2 justify-end">
    <button type="button" className={ghostBtn} onClick={onCancel}>Cancel</button>
    <button type="button" className={primaryBtn} data-act="confirm" onClick={onSubmit}>{cta}</button>
  </div>
);

/** A decision that only needs its reason. */
const ReasonForm = ({ title, label, hint, cta, onSubmit, onCancel, children }: { title: string; label: string; hint?: string; cta: string; onSubmit: (reason: string) => void; onCancel: () => void; children?: ReactNode }) => {
  const [reason, setReason] = useState("");
  return (
    <FormBox title={title}>
      {children}
      <Field label={label} hint={hint}>
        <textarea className={inputCls} data-f="reason" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
      </Field>
      <FormButtons cta={cta} onSubmit={() => onSubmit(reason)} onCancel={onCancel} />
    </FormBox>
  );
};

const SeverityPriority = ({ severity, priority, set }: { severity: IncidentSeverity; priority: ResponsePriority; set: (p: { severity?: IncidentSeverity; priority?: ResponsePriority }) => void }) => (
  <>
    <Field label="Severity (confirmed)">
      <select className={selectCls} value={severity} onChange={(e) => set({ severity: e.target.value as IncidentSeverity })}>{SEVERITIES.map((s) => <option key={s}>{s}</option>)}</select>
    </Field>
    <Field label="Response priority" hint={`Sets how long the owner has to acknowledge: ${PRIORITIES.map((p) => `${p} ${ACK_HOURS[p]} ${ACK_HOURS[p] === 1 ? "hour" : "hours"}`).join(", ")}. The deadline is shown on the case; nobody is reminded automatically.`}>
      <select className={selectCls} value={priority} onChange={(e) => set({ priority: e.target.value as ResponsePriority })}>{PRIORITIES.map((s) => <option key={s}>{s}</option>)}</select>
    </Field>
  </>
);

/** The response level and, for Level 2 and 3, the reason. `canConfirm` is false for someone who can only propose Level 3. */
const LevelFields = ({ level, reason, canConfirm, set }: { level: ResponseLevel; reason: string; canConfirm: boolean; set: (p: { responseLevel?: ResponseLevel; levelReason?: string }) => void }) => (
  <>
    <Field label={<>Response level <InfoTip term="Response level" text={RESPONSE_LEVELS.map((l) => `${l.label}: ${l.text} Led by: ${l.lead}.`).join(" ")} /></>} hint="Decides who leads the response.">
      <select className={selectCls} data-f="responseLevel" value={level} onChange={(e) => set({ responseLevel: Number(e.target.value) as ResponseLevel })}>
        {RESPONSE_LEVELS.map((l) => <option key={l.level} value={l.level}>{l.label}: {l.text}</option>)}
      </select>
    </Field>
    {level > 1 && (
      <Field label={`Why Level ${level}?`} hint={level === 3 && !canConfirm ? "Level 3 is recorded as proposed. The Risk Specialist or the Risk Committee confirms it; until then the case is led as Level 2." : "A reason is recorded for Level 2 and Level 3."}>
        <input className={inputCls} data-f="levelReason" value={reason} onChange={(e) => set({ levelReason: e.target.value })} />
      </Field>
    )}
  </>
);

const VerifyForm = ({ inc, risks, run, onCancel }: { inc: IncidentEvent; risks: Risk[]; run: (c: Command, done: string) => void; onCancel: () => void }) => {
  const [v, setV] = useState({
    owner: `${inc.dept} Champion`,
    category: inc.risk.category === "Unsure" ? "" : inc.risk.category,
    outcomeType: (inc.risk.outcomeType === "Unsure" ? "" : inc.risk.outcomeType) as RiskOutcomeType | "",
    severity: (inc.severity || "Medium") as IncidentSeverity,
    priority: (inc.priority || "Normal") as ResponsePriority,
    riskId: inc.risk.riskId ?? "",
    note: "",
    responseLevel: 1 as ResponseLevel,
    levelReason: "",
  });
  const set = (p: Partial<typeof v>) => setV((c) => ({ ...c, ...p }));
  return (
    <FormBox title="Verify this as a risk incident and assign an owner">
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label="Investigation owner" hint="This person investigates and delivers the actions.">
          <select className={selectCls} data-f="owner" value={v.owner} onChange={(e) => set({ owner: e.target.value })}>{ownerOptions(inc.dept).map((o) => <option key={o}>{o}</option>)}</select>
        </Field>
        <Field label="Risk category (confirmed)" hint={inc.risk.category === "Unsure" ? "The reporter was unsure. Choose the category." : undefined}>
          <select className={selectCls} data-f="category" value={v.category} onChange={(e) => set({ category: e.target.value })}>
            <option value="">Choose…</option>
            {RISK_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </Field>
        <Field label={<>Outcome type (confirmed) <InfoTip term="Outcome type" text={RISK_OUTCOMES.filter((o) => o.id !== "Unsure").map((o) => `${o.id}: ${o.text}`).join(" ")} /></>} hint={inc.risk.outcomeType === "Unsure" ? "The reporter was unsure. Choose the type." : "A root-cause analysis is required for losses of medium severity and above, rapidly recovered losses and near misses."}>
          <select className={selectCls} data-f="outcomeType" value={v.outcomeType} onChange={(e) => set({ outcomeType: e.target.value as RiskOutcomeType })}>
            <option value="">Choose…</option>
            {RISK_OUTCOMES.filter((o) => o.id !== "Unsure").map((o) => <option key={o.id}>{o.id}</option>)}
          </select>
        </Field>
        <Field label="Linked risk in the register" hint={inc.risk.proposedRisk ? "The reporter proposed a new risk. Link an existing one, or keep the proposal: it is then drafted in the risk register and goes through the normal approval there." : undefined}>
          <select className={selectCls} data-f="riskId" value={v.riskId} onChange={(e) => set({ riskId: e.target.value })}>
            <option value="">{inc.risk.proposedRisk ? "Keep the proposed new risk" : "Choose…"}</option>
            {risks.filter((r) => r.dept === inc.dept).map((r) => <option key={r.id} value={r.id}>{r.id} · {r.title}</option>)}
          </select>
        </Field>
        <SeverityPriority severity={v.severity} priority={v.priority} set={set} />
        <LevelFields level={v.responseLevel} reason={v.levelReason} canConfirm set={set} />
        <Field label="Note for the owner (optional)" className="sm:col-span-2">
          <input className={inputCls} value={v.note} onChange={(e) => set({ note: e.target.value })} />
        </Field>
      </div>
      <FormButtons cta="Verify and assign" onCancel={onCancel} onSubmit={() => run({ type: "verify", ...v, outcomeType: v.outcomeType || "Unsure", riskId: v.riskId || null }, `Verified and assigned to ${v.owner}.`)} />
    </FormBox>
  );
};

const TriageForm = ({ inc, run, onCancel }: { inc: IncidentEvent; run: (c: Command, done: string) => void; onCancel: () => void }) => {
  const [v, setV] = useState({
    owner: inc.owner ?? `${inc.dept} Champion`,
    severity: (inc.severity || "Medium") as IncidentSeverity,
    priority: (inc.priority || "Normal") as ResponsePriority,
    eventType: (inc.hse.eventType || "Hazard observation") as HseEventType,
    responseLevel: 1 as ResponseLevel,
    levelReason: "",
  });
  const set = (p: Partial<typeof v>) => setV((c) => ({ ...c, ...p }));
  return (
    <FormBox title="Triage this report and assign an investigator">
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label="Investigator" hint="This person investigates and delivers the corrective actions.">
          <select className={selectCls} data-f="owner" value={v.owner} onChange={(e) => set({ owner: e.target.value })}>{ownerOptions(inc.dept).map((o) => <option key={o}>{o}</option>)}</select>
        </Field>
        <Field label="Event type (confirmed)">
          <select className={selectCls} value={v.eventType} onChange={(e) => set({ eventType: e.target.value as HseEventType })}>{HSE_EVENT_TYPES.map((o) => <option key={o.id}>{o.id}</option>)}</select>
        </Field>
        <SeverityPriority severity={v.severity} priority={v.priority} set={set} />
        <LevelFields level={v.responseLevel} reason={v.levelReason} canConfirm={false} set={set} />
      </div>
      <FormButtons cta="Triage and assign" onCancel={onCancel} onSubmit={() => run({ type: "triage", ...v }, `Triaged and assigned to ${v.owner}.`)} />
    </FormBox>
  );
};

/** After triage: a change of severity, priority or outcome type needs a reason and is kept in the history. */
const ReclassifyForm = ({ inc, run, onCancel }: { inc: IncidentEvent; run: (c: Command, done: string) => void; onCancel: () => void }) => {
  const [v, setV] = useState({ severity: (inc.severity || "Medium") as IncidentSeverity, priority: (inc.priority || "Normal") as ResponsePriority, outcomeType: inc.risk.outcomeType });
  const set = (p: Partial<typeof v>) => setV((c) => ({ ...c, ...p }));
  return (
    <ReasonForm title="Change the severity, the priority or the outcome type" label="Reason for the change" hint="The old and new values, your name and this reason are kept in the case history." cta="Save the change" onCancel={onCancel}
      onSubmit={(reason) => run({ type: "reclassify", severity: v.severity, priority: v.priority, outcomeType: inc.stream === "Risk" && v.outcomeType ? v.outcomeType : undefined, reason }, "Change saved and recorded in the history.")}>
      <div className="grid sm:grid-cols-3 gap-4 mb-3">
        <Field label="Severity">
          <select className={selectCls} data-f="severity" value={v.severity} onChange={(e) => set({ severity: e.target.value as IncidentSeverity })}>{SEVERITIES.map((s) => <option key={s}>{s}</option>)}</select>
        </Field>
        <Field label="Response priority">
          <select className={selectCls} data-f="priority" value={v.priority} onChange={(e) => set({ priority: e.target.value as ResponsePriority })}>{PRIORITIES.map((s) => <option key={s}>{s}</option>)}</select>
        </Field>
        {inc.stream === "Risk" && (
          <Field label="Outcome type">
            <select className={selectCls} data-f="outcomeType" value={v.outcomeType} onChange={(e) => set({ outcomeType: e.target.value as RiskOutcomeType })}>{RISK_OUTCOMES.filter((o) => o.id !== "Unsure").map((o) => <option key={o.id}>{o.id}</option>)}</select>
          </Field>
        )}
      </div>
    </ReasonForm>
  );
};

const LevelForm = ({ inc, canConfirm, run, onCancel }: { inc: IncidentEvent; canConfirm: boolean; run: (c: Command, done: string) => void; onCancel: () => void }) => {
  const current = inc.responseLevel;
  const confirming = !!current?.awaitingConfirmation && canConfirm;
  const [level, setLevel] = useState<ResponseLevel>(confirming ? 3 : current?.level === 1 ? 2 : 1);
  return (
    <ReasonForm title={confirming ? "Confirm or change the proposed Level 3" : "Change the response level"} label="Reason" cta={confirming && level === 3 ? "Confirm Level 3" : "Set the level"} onCancel={onCancel}
      hint={level === 3 && !canConfirm ? "Level 3 is recorded as proposed. The Risk Specialist or the Risk Committee confirms it; until then the case is led as Level 2." : "The reason and the levels before and after are kept in the case history."}
      onSubmit={(reason) => run({ type: "setResponseLevel", level, reason }, level === 3 && !canConfirm ? "Level 3 proposed. It waits for the Risk Specialist or the Risk Committee." : `Response level set to Level ${level}.`)}>
      {confirming && <p className="text-sm text-slate-300 mb-3">Proposed by {current!.by}: {current!.reason}</p>}
      <Field label="Response level" className="mb-3">
        <select className={selectCls} data-f="responseLevel" value={level} onChange={(e) => setLevel(Number(e.target.value) as ResponseLevel)}>
          {RESPONSE_LEVELS.filter((l) => confirming || l.level !== current?.level).map((l) => <option key={l.level} value={l.level}>{l.label}: {l.text} Led by: {l.lead}.</option>)}
        </select>
      </Field>
    </ReasonForm>
  );
};

const ReassignForm = ({ inc, run, onCancel }: { inc: IncidentEvent; run: (c: Command, done: string) => void; onCancel: () => void }) => {
  const options = ownerOptions(inc.dept).filter((o) => o !== inc.owner);
  const [owner, setOwner] = useState(options[0]);
  return (
    <ReasonForm title="Reassign the case" label="Reason for the change" cta="Reassign" onCancel={onCancel} onSubmit={(reason) => run({ type: "reassign", owner, reason }, `Reassigned to ${owner}.`)}>
      <Field label="New owner" className="mb-3">
        <select className={selectCls} value={owner} onChange={(e) => setOwner(e.target.value)}>{options.map((o) => <option key={o}>{o}</option>)}</select>
      </Field>
    </ReasonForm>
  );
};

const InvestigationForm = ({ inc, run, onCancel }: { inc: IncidentEvent; run: (c: Command, done: string) => void; onCancel: () => void }) => {
  const [v, setV] = useState<Investigation>(inc.investigation);
  const risk = inc.stream === "Risk";
  const area = (key: keyof Investigation, label: string, hint?: string) => (
    <Field label={label} hint={hint}>
      <textarea className={inputCls} data-f={key} rows={2} value={(v[key] as string) ?? ""} onChange={(e) => setV((c) => ({ ...c, [key]: e.target.value }))} />
    </Field>
  );
  return (
    <FormBox title="Investigation findings">
      <div className="grid sm:grid-cols-2 gap-4">
        {area("findings", risk ? "Findings on the consequence" : "What the investigation found", risk ? "What was actually lost, disrupted or exposed." : "What happened and why, based on the evidence.")}
        {risk && area("controlFindings", "Findings on the controls", "Which control failed, was missing, or worked.")}
        {area("rootCause", "Root cause", "If none can be established, say why.")}
        {area("lessons", "Lessons learned", "What others should do differently.")}
        {risk && area("riskReviewOutcome", "Outcome of the risk review", "What should change in the risk register: rating, controls, or nothing.")}
      </div>
      <FormButtons cta="Save findings" onCancel={onCancel} onSubmit={() => run({ type: "saveInvestigation", investigation: v }, "Findings saved.")} />
    </FormBox>
  );
};

/**
 * One form, two kinds of answer. The people who manage the case (`rights.manage`) decide what the action is:
 * its type, description, owner, due date and critical flag. The person doing it reports the status,
 * a progress note and the evidence. Only the team that runs the stream can close it (`rights.close`).
 */
const ActionForm = ({ inc, action, rights, run, onCancel }: { inc: IncidentEvent; action: IncidentAction | null; rights: { manage: boolean; close: boolean }; run: (c: Command, done: string) => void; onCancel: () => void }) => {
  const [v, setV] = useState<IncidentAction>(
    action ?? { ref: "", type: "Corrective Action", title: "", details: "", owner: inc.owner ?? "", due: "", status: "Open", progress: 0, blocker: "", evidence: "", critical: false, note: "" },
  );
  const [reason, setReason] = useState("");
  const set = (p: Partial<IncidentAction>) => setV((c) => ({ ...c, ...p }));
  const done = v.status === "Completed with evidence" || v.status === "Closed";
  const statuses = ACTION_STATUSES.filter((s) => s !== "Closed" || rights.close || action?.status === "Closed");
  // Changing what was agreed about an existing action needs a reason.
  const changed = action ? [action.type !== v.type && "type", action.due !== v.due && "due date", action.critical !== v.critical && "critical flag"].filter(Boolean) : [];
  return (
    <FormBox title={action ? `Update action ${action.ref}` : "Add an action"}>
      <div className="grid sm:grid-cols-2 gap-4">
        {rights.manage && (
          <>
            <Field label="Type" hint="Corrective fixes what happened. Preventive stops it happening again.">
              <select className={selectCls} data-f="actionType" value={v.type} onChange={(e) => set({ type: e.target.value as IncidentAction["type"] })}>{ACTION_TYPES.map((t) => <option key={t}>{t}</option>)}</select>
            </Field>
            <Field label="Action">
              <input className={inputCls} data-f="actionTitle" value={v.title} onChange={(e) => set({ title: e.target.value })} />
            </Field>
            <Field label="Owner">
              <input className={inputCls} data-f="actionOwner" list="incident-people" value={v.owner} onChange={(e) => set({ owner: e.target.value })} />
              <datalist id="incident-people">{ownerOptions(inc.dept).map((o) => <option key={o} value={o} />)}</datalist>
            </Field>
            <Field label="Due date">
              <input type="date" className={inputCls} data-f="actionDue" value={v.due} onChange={(e) => set({ due: e.target.value })} />
            </Field>
          </>
        )}
        <Field label="Status" hint={rights.close ? "Choose Closed once you have checked the evidence." : `“Completed with evidence” is the last step for the person doing the action. The ${responsibleTeam(inc.stream)} checks the evidence and closes it.`}>
          <select className={selectCls} data-f="actionStatus" value={v.status}
            onChange={(e) => { const status = e.target.value as IncidentAction["status"]; set({ status, progress: status === "Completed with evidence" || status === "Closed" ? 100 : v.progress }); }}>
            {statuses.map((s) => <option key={s}>{s}</option>)}
          </select>
        </Field>
        <Field label="Progress (0 to 100%)">
          <input type="number" min={0} max={100} step={10} className={inputCls} value={v.progress} onChange={(e) => set({ progress: Math.max(0, Math.min(100, Number(e.target.value) || 0)) })} />
        </Field>
        <Field label="Progress note (optional)" hint="Where the work stands, in a sentence." className="sm:col-span-2">
          <input className={inputCls} data-f="actionNote" value={v.note ?? ""} onChange={(e) => set({ note: e.target.value })} />
        </Field>
        {v.status === "Blocked" && (
          <Field label="What is blocking it?" className="sm:col-span-2">
            <input className={inputCls} value={v.blocker} onChange={(e) => set({ blocker: e.target.value })} />
          </Field>
        )}
        {done && (
          <Field label="Completion evidence" hint="What proves it is done: a document, a log, a signed checklist. Required to mark an action done." className="sm:col-span-2">
            <input className={inputCls} data-f="actionEvidence" value={v.evidence} onChange={(e) => set({ evidence: e.target.value })} />
          </Field>
        )}
        {rights.manage && (
          <label className="sm:col-span-2 flex items-start gap-2 text-sm text-slate-200">
            <input type="checkbox" className="mt-1" data-f="actionCritical" checked={v.critical} onChange={(e) => set({ critical: e.target.checked })} />
            <span>Critical action <span className="block text-xs text-slate-400">The case cannot close while a critical action is open, unless the approver accepts it with a reason.</span></span>
          </label>
        )}
        {changed.length > 0 && (
          <Field label={`Why is the ${changed.join(" and the ")} changing?`} hint="The old and new values and this reason are kept in the case history." className="sm:col-span-2">
            <input className={inputCls} data-f="actionReason" value={reason} onChange={(e) => setReason(e.target.value)} />
          </Field>
        )}
      </div>
      {action && !rights.manage && <p className="text-xs text-slate-500 mt-3">The type, owner, due date and critical flag of an action are set by the investigator or the {responsibleTeam(inc.stream)}.</p>}
      <FormButtons cta={action ? "Save action" : "Add action"} onCancel={onCancel} onSubmit={() => run({ type: "saveAction", action: v, reason }, action ? `Action ${action.ref} updated.` : "Action added.")} />
    </FormBox>
  );
};

const RiskReviewForm = ({ inc, risks, run, onCancel }: { inc: IncidentEvent; risks: Risk[]; run: (c: Command, done: string) => void; onCancel: () => void }) => {
  const [riskId, setRiskId] = useState("");
  return (
    <ReasonForm title="Complete the linked risk review" label="Outcome of the review" hint="What this event means for the risk register." cta="Complete the review" onCancel={onCancel}
      onSubmit={(outcome) => run({ type: "completeRiskReview", outcome, riskId: riskId || null }, "Risk review completed.")}>
      <Field label="Risk this event relates to (optional)" className="mb-3">
        <select className={selectCls} value={riskId} onChange={(e) => setRiskId(e.target.value)}>
          <option value="">No risk linked</option>
          {risks.filter((r) => r.dept === inc.dept).map((r) => <option key={r.id} value={r.id}>{r.id} · {r.title}</option>)}
        </select>
      </Field>
    </ReasonForm>
  );
};

/* ─────────────────────────── The case ─────────────────────────── */

type Open =
  | { kind: Exclude<CommandType, "acceptAction"> }
  | { kind: "action"; ref: string | null }
  | { kind: "acceptAction"; ref: string };

interface Props {
  id: string;
  back: () => void;
  /** Open the report form on this record (a returned report or a draft). */
  edit: (id: string) => void;
  navigate: (t: NavTarget) => void;
  /** Step into another demo role. */
  actAs: (role: Role, dept: string) => void;
}

export const CaseDetail = ({ id, back, edit, navigate, actAs }: Props) => {
  const user = useGrc((s) => s.user);
  const inc = useGrc((s) => s.incidents.find((x) => x.id === id));
  const risks = useGrc((s) => s.risks);
  const incidentCommand = useGrc((s) => s.incidentCommand);
  const settings = useGrc((s) => s.settings);
  const [open, setOpen] = useState<Open | null>(null);
  const [comment, setComment] = useState({ text: "", restricted: false });
  const [now] = useState(nowLocal);

  const backBtn = (
    <button type="button" className={`${linkBtn} inline-flex items-center gap-1 mb-3`} onClick={back}><ArrowLeft size={13} /> Back to the list</button>
  );
  if (!inc || !canSee(inc, user)) {
    return (
      <div>
        {backBtn}
        <Card className="p-5 text-sm text-slate-300">
          This case is not available to {user.name} ({user.title}). Each role sees only the cases it is involved in.
        </Card>
      </div>
    );
  }

  const can = allowed(inc, user);
  const close = () => setOpen(null);
  const run = (cmd: Command, done: string) => {
    const res = incidentCommand(inc.id, cmd);
    if (!res.ok) return toast(res.error, "error");
    toast(done);
    setOpen(null);
  };
  const is = (k: CommandType) => open?.kind === k;
  const risk = inc.stream === "Risk";
  const team = canSeeInvestigation(inc, user);
  const restricted = canSeeRestricted(inc, user);
  const mine = needsMe(inc, user);
  const step = nextActor(inc);
  const gaps = closureGaps(inc);
  const hf = hseFields(inc);
  const linkedRisk = risks.find((r) => r.id === (inc.risk.riskId ?? inc.riskReview?.riskId));
  const openActions = inc.actions.filter((x) => !actionDone(x));
  const overdue = inc.actions.filter((x) => actionOverdue(x, today()));
  const route = closureRoute(inc);
  const lead = responseLead(inc);
  const ack = ackState(inc, now);
  const report = reportState(inc, today(), settings);
  // The report deadline and its review are for the people handling the case, not for the person who reported it.
  const reportText = report && team ? reportShort(report, inc.status === "Closed") : "";
  const reportLate = !!report?.late && !!reportText;
  const followUps = followUpActions(inc);
  const myActions = myOpenActions(inc, user);
  const confirmLevel = !!inc.responseLevel?.awaitingConfirmation && mayConfirmLevel3(user) && can.has("setResponseLevel");
  const steps = caseProgress(inc, now).map((st) => ({ ...st, note: st.note?.replace(/\d{4}-\d{2}-\d{2}(?: \d{2}:\d{2})?/g, (d) => when(d.replace(" ", "T"))) }));
  const history = team || isSpecialist(user) || isHseTeam(user) ? inc.history : inc.history.filter((h) => !isTeamOnlyEntry(h));
  const comments = inc.comments.filter((c) => !c.restricted || team);
  const notifications = team || isSpecialist(user) || isHseTeam(user) ? inc.notifications : inc.notifications.filter((n) => n.to === user.name);
  const evidence = inc.evidence.filter((e) => canSeeEvidence(inc, e, user));
  const hiddenEvidence = inc.evidence.length - evidence.length;
  const newAction = actionRights(inc, null, user);
  const review = inc.riskReview;
  const reviewOpen = !!review && (review.status === "Requested" || review.status === "In review");

  type Simple = Exclude<CommandType, "acceptAction">;
  const mainBtn = (k: Simple, label: string, direct?: () => void) =>
    can.has(k) && (
      <button key={k} type="button" data-cmd={k} className={primaryBtn} onClick={direct ?? (() => setOpen({ kind: k }))}>{label} <ArrowRight size={14} /></button>
    );
  const otherBtn = (k: Simple, label: string) =>
    can.has(k) && (
      <button key={k} type="button" data-cmd={k} className={`${ghostBtn} !py-1.5 !text-xs`} onClick={() => setOpen({ kind: k })}>{label}</button>
    );

  const others = [
    otherBtn("returnToReporter", "Ask the reporter to clarify"),
    otherBtn("notAccepted", "Not a risk incident"),
    otherBtn("duplicate", "Mark as a duplicate"),
    otherBtn("correctStream", `Move to ${risk ? "HSE Incident" : "Risk Incident"}`),
    otherBtn("return", "Return for corrections"),
    otherBtn("reviewRca", "Send the report back"),
    otherBtn("reclassify", risk ? "Change severity, priority or outcome type" : "Change severity or priority"),
    !confirmLevel && otherBtn("setResponseLevel", "Change the response level"),
    otherBtn("requestRiskReview", "Ask for a risk review"),
    otherBtn("riskReviewNotRequired", "Risk review not required"),
    otherBtn("reassign", "Reassign"),
    otherBtn("hold", "Put on hold"),
    otherBtn("reopen", "Reopen the case"),
  ].filter(Boolean);

  return (
    <div className="space-y-4">
      <div>
        {backBtn}
        <Card className="p-5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-sm font-semibold text-slate-200" data-case-ref>{inc.ref}</span>
            <StreamChip stream={inc.stream} />
            <CaseStatusPill inc={inc} />
            <SeverityPill level={inc.severity} />
            <PriorityPill level={inc.priority} />
            <LevelPill inc={inc} />
            {inc.urgent && <Tag tone="rose">Urgent help requested</Tag>}
            {ack?.state === "overdue" && <Tag tone="clay">Acknowledgement overdue</Tag>}
            {reportLate && report?.status === "Not sent" && <Tag tone="clay">Incident report late</Tag>}
          </div>
          <h2 className="text-lg font-semibold text-slate-50 mt-2">{inc.title}</h2>
          <div className="text-xs text-slate-500 mt-1 flex flex-wrap gap-x-4 gap-y-1">
            <span>Reported by {inc.reporter}</span>
            <span>{inc.dept}{inc.section ? ` · ${inc.section}` : ""}</span>
            <span>Happened {eventTime(inc.occurred)}</span>
            <span>Handled by the {responsibleTeam(inc.stream)}</span>
            <span>Owner: {inc.owner ?? "not assigned yet"}</span>
          </div>
          <dl className="mt-3 grid sm:grid-cols-3 gap-x-6 gap-y-2 text-xs" data-case-facts>
            <div>
              <dt className="text-slate-500 flex items-center gap-1">Response level <InfoTip term="Response level" text={RESPONSE_LEVELS.map((l) => `${l.label}: ${l.text} Led by: ${l.lead}.`).join(" ")} /></dt>
              <dd className="text-slate-100 mt-0.5">
                {lead ? <>{lead.label} · led by {lead.lead}<span className="block text-slate-400">{lead.text}{inc.responseLevel?.reason && (team || isSpecialist(user) || isHseTeam(user)) ? ` Reason: ${inc.responseLevel.reason}` : ""}</span></> : "Set when the report is triaged"}
              </dd>
            </div>
            {ack && (
              <div>
                <dt className="text-slate-500">Acknowledgement by the owner</dt>
                <dd className="mt-0.5 text-slate-100" style={ack.state === "missed" || ack.state === "overdue" ? { color: "#884623", fontWeight: 600 } : undefined}>
                  {ack.state === "met" ? `In time: ${when(ack.at)}` : ack.state === "missed" ? `Late: ${when(ack.at)}` : ack.state === "overdue" ? "Missed: not acknowledged yet" : "Not acknowledged yet"}
                  <span className="block text-slate-400 font-normal">{ack.state === "waiting" ? "Due" : "Was due"} by {when(ack.due)}</span>
                </dd>
              </div>
            )}
            {reportText && report && (
              <div>
                <dt className="text-slate-500 flex items-center gap-1">{reportName(report)} <InfoTip term="Incident report" text={`The investigator sends the incident report to the Risk Specialist within ${settings.rcaBusinessDays} working days of discovery. A root-cause analysis is part of it for losses of medium severity and above, rapidly recovered losses and near misses; the Risk Specialist approves the root cause, or sends it back, before the case can close.`} /></dt>
                <dd className="mt-0.5 text-slate-100" style={reportLate ? { color: "#884623", fontWeight: 600 } : undefined}>
                  {reportText}
                  {!report.rcaRequired && <span className="block text-slate-400 font-normal">A root-cause review is not required for this case.</span>}
                </dd>
              </div>
            )}
          </dl>
          <div className="mt-5"><ProgressTrack steps={steps} label="Progress of the case" /></div>
          {(inc.status === "Not accepted" || inc.status === "Duplicate" || inc.status === "Returned" || inc.status === "On hold") && (
            <p className="mt-3 text-sm text-slate-300">
              <b>{inc.status === "Not accepted" ? `Not accepted${inc.notAcceptedAs ? ` (${inc.notAcceptedAs})` : ""}` : inc.status === "Returned" ? `Returned to the ${inc.returnedTo === "reporter" ? "reporter" : "owner"}` : inc.status}:</b>{" "}
              {inc.decisionReason ?? [...inc.history].reverse().find((h) => h.reason)?.reason ?? "No reason recorded."}
              {inc.notAcceptedAs === "IT request" && " It is kept as a record but is not counted as an incident."}
            </p>
          )}
        </Card>
      </div>

      {/* What happens next */}
      <section className="rounded-2xl border p-5 overflow-hidden" style={{ background: mine ? "rgba(61,150,116,0.13)" : "rgba(255,255,255,0.45)", borderColor: mine ? "rgba(61,150,116,0.40)" : "rgba(44, 46, 58,0.10)" }} data-next>
        <CardBand icon={ClipboardList} tone={mine ? "done" : "neutral"} title="What happens next" hint={mine ? "This case is waiting for you" : "Who has the case now"} />
        <p className="text-sm text-slate-100"><span className="text-slate-400">Waiting for:</span> {waitingFor(inc)}</p>
        {reviewOpen && <p className="text-sm text-slate-100 mt-1"><span className="text-slate-400">Linked risk review ({review!.status.toLowerCase()}):</span> waiting for the Risk Specialist. It does not hold up this case.</p>}
        {inc.responseLevel?.awaitingConfirmation && <p className="text-sm text-slate-100 mt-1"><span className="text-slate-400">Level 3 (crisis) proposed by {inc.responseLevel.by}:</span> waiting for the Risk Specialist or the Risk Committee to confirm it. Until then the case is led as Level 2.</p>}
        {isInvestigator(inc, user) && !route.why && (inc.status === "Closure requested" || inc.status === "Head approved" || inc.status === "HSE review") && (
          <p className="text-xs text-slate-500 mt-1">You investigated this case, so its closure is decided by someone else.</p>
        )}
        {myActions.length > 0 && !can.has("requestClosure") && (
          <p className="text-sm mt-2" style={{ color: "#26634d" }} data-my-actions>
            You have {myActions.length} open {myActions.length === 1 ? "action" : "actions"} on this case{inc.status === "Closed" ? ", carried on after closure" : ""}. Update {myActions.length === 1 ? "it" : "them"} under “Actions” below: status, progress note and evidence.
          </p>
        )}

        {mine ? (
          <>
            <p className="text-sm font-medium mt-3" style={{ color: "#26634d" }}>This is waiting for you, {user.name}.</p>
            {can.has("requestClosure") && (
              <div className="mt-2 rounded-xl bg-white/70 border border-line p-3">
                <div className="text-xs font-semibold text-slate-300">Before you can {risk ? "request closure" : "send it for HSE review"}</div>
                {gaps.length === 0 ? (
                  <p className="text-sm text-slate-200 mt-1 flex items-center gap-1.5"><Check size={14} style={{ color: "#3d9674" }} /> Everything needed is recorded.</p>
                ) : (
                  <ul className="mt-1 space-y-1">{gaps.map((g) => <li key={g} className="text-sm text-slate-200 flex gap-2"><span className="text-slate-500">○</span>{g}</li>)}</ul>
                )}
                <p className="text-xs text-slate-500 mt-2">
                  Record findings under “Investigation” and actions under “Actions”, further down this page.
                  {risk && report?.rcaRequired && " The root cause is reviewed before closure: send the incident report once the findings and the root cause are recorded."}
                </p>
              </div>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              {mainBtn("submit", "Correct and send again", () => edit(inc.id))}
              {mainBtn("verify", "Verify and assign")}
              {!inc.owner && mainBtn("triage", "Triage and assign")}
              {mainBtn("acknowledge", "Acknowledge the assignment", () => run({ type: "acknowledge" }, "Assignment acknowledged. The case is now yours to investigate."))}
              {mainBtn("submitRca", report?.rcaRequired ? "Send the incident report and root cause" : "Send the incident report", () => run({ type: "submitRca" }, report?.rcaRequired ? "Incident report sent. The root cause is now waiting to be reviewed." : "Incident report sent."))}
              {can.has("requestClosure") && (
                <button type="button" data-cmd="requestClosure" disabled={gaps.length > 0} className={primaryBtn} onClick={() => run({ type: "requestClosure" }, risk ? "Closure requested." : "Sent for HSE review.")}>
                  {risk ? "Request closure" : "Send for HSE review"} <ArrowRight size={14} />
                </button>
              )}
              {mainBtn("reviewRca", "Approve the root cause", () => run({ type: "reviewRca", approve: true, reason: "" }, "Root cause approved. The owner can now request closure."))}
              {confirmLevel && mainBtn("setResponseLevel", "Confirm or change Level 3")}
              {mainBtn("approve", "Approve the closure", () => run({ type: "approve" }, "Closure approved."))}
              {mainBtn("close", route.closer === "Department Head" ? "Approve and close" : risk ? "Verify and close" : "Verify evidence and close", () => run({ type: "close" }, openActions.length ? `${inc.ref} is closed. ${openActions.length} follow-up ${openActions.length === 1 ? "action stays" : "actions stay"} open with ${openActions.length === 1 ? "its owner" : "their owners"}.` : `${inc.ref} is closed.`))}
              {mainBtn("startRiskReview", "Start the risk review", () => run({ type: "startRiskReview" }, "Risk review started."))}
              {mainBtn("completeRiskReview", "Complete the risk review")}
              {mainBtn("resume", "Resume the case", () => run({ type: "resume" }, "Case resumed."))}
            </div>
          </>
        ) : (
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <span className="text-xs text-slate-500 inline-flex items-center gap-1.5"><UserRound size={13} /> You are viewing this as {user.name} ({user.title}).</span>
            {step && !isEnded(inc) && (
              <button type="button" data-act-as className={ghostBtn} onClick={() => actAs(step.role, step.dept)}>Continue as {step.label} <span className="text-slate-500">(demo)</span></button>
            )}
          </div>
        )}

        {others.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-xs text-slate-500">Other options:</span>
            {others}
          </div>
        )}

        {is("verify") && <VerifyForm inc={inc} risks={risks} run={run} onCancel={close} />}
        {is("triage") && <TriageForm inc={inc} run={run} onCancel={close} />}
        {is("reassign") && <ReassignForm inc={inc} run={run} onCancel={close} />}
        {is("reclassify") && <ReclassifyForm inc={inc} run={run} onCancel={close} />}
        {is("setResponseLevel") && <LevelForm inc={inc} canConfirm={mayConfirmLevel3(user)} run={run} onCancel={close} />}
        {is("reviewRca") && <ReasonForm title="Send the incident report back" label="What needs to be corrected?" hint="The owner sees this reason and sends the report again." cta="Send it back" onCancel={close} onSubmit={(reason) => run({ type: "reviewRca", approve: false, reason }, "Report sent back to the owner.")} />}
        {is("completeRiskReview") && <RiskReviewForm inc={inc} risks={risks} run={run} onCancel={close} />}
        {is("returnToReporter") && <ReasonForm title="Ask the reporter to clarify" label="What do you need from the reporter?" cta="Return to the reporter" onCancel={close} onSubmit={(reason) => run({ type: "returnToReporter", reason }, "Returned to the reporter.")} />}
        {is("duplicate") && <ReasonForm title="Mark as a duplicate" label="Which report does this duplicate?" hint="Give the other reference. A duplicate is kept as a record but is not counted." cta="Mark as duplicate" onCancel={close} onSubmit={(reason) => run({ type: "duplicate", reason }, "Marked as a duplicate.")} />}
        {is("correctStream") && <ReasonForm title={`Move this report to ${risk ? "HSE Incident" : "Risk Incident"}`} label="Why does it belong there?" hint={`The reference ${inc.ref} stays the same and the event is still counted once.`} cta="Move the report" onCancel={close} onSubmit={(reason) => run({ type: "correctStream", reason }, "Report moved. The reference is unchanged.")} />}
        {is("return") && <ReasonForm title="Return to the owner for corrections" label="What needs to be corrected?" cta="Return the case" onCancel={close} onSubmit={(reason) => run({ type: "return", reason }, "Returned to the owner.")} />}
        {is("hold") && <ReasonForm title="Put the case on hold" label="Reason" cta="Put on hold" onCancel={close} onSubmit={(reason) => run({ type: "hold", reason }, "Case put on hold.")} />}
        {is("reopen") && <ReasonForm title="Reopen the case" label="Reason" cta="Reopen" onCancel={close} onSubmit={(reason) => run({ type: "reopen", reason }, "Case reopened.")} />}
        {is("requestRiskReview") && <ReasonForm title="Ask the Risk Specialist for a risk review" label="Why might this event matter to the organisation’s risks?" hint="This adds a review task under the same reference. It does not create a second incident." cta="Request the review" onCancel={close} onSubmit={(reason) => run({ type: "requestRiskReview", reason }, "Risk review requested.")} />}
        {is("riskReviewNotRequired") && <ReasonForm title="Risk review not required" label="Reason" cta="Record the decision" onCancel={close} onSubmit={(reason) => run({ type: "riskReviewNotRequired", reason }, "Recorded: a risk review is not required.")} />}
        {is("notAccepted") && <NotAcceptedForm run={run} onCancel={close} />}
      </section>

      {/* The record, section by section */}
      <Disclosure key={`report-${inc.status}`} title="The report" sub="What the reporter told us." icon={<FileText size={16} />} defaultOpen>
        <div className="grid lg:grid-cols-2 gap-x-8">
          <dl>
            <Line label="What happened">{inc.narrative}</Line>
            <Line label="Where">{inc.location}</Line>
            <Line label="Happened">{eventTime(inc.occurred)}</Line>
            <Line label="Discovered">{eventTime(inc.discovered)}</Line>
            <Line label="Done straight away">{inc.immediateAction}</Line>
            <Line label="Sent">{when(inc.submittedAt)}</Line>
            {(team || isReporter(inc, user) || isSpecialist(user) || isHseTeam(user)) && <Line label="Reporter contact">{`${inc.reporterEmail}\n${inc.reporterMobile}`}</Line>}
          </dl>
          {risk ? (
            <dl>
              <Line label="Outcome type">{inc.risk.outcomeType}</Line>
              <Line label="Risk category">{inc.risk.category}</Line>
              <Line label="Activity affected">{inc.risk.affectedActivity}</Line>
              <Line label="Impact">{inc.risk.impact}</Line>
              <Line label="Why a risk matter">{inc.risk.relevance}</Line>
              <Line label="Linked risk">
                {linkedRisk ? (
                  <>
                    <button type="button" className={`${linkBtn} !text-sm !whitespace-normal text-left`} onClick={() => navigate({ module: "Enterprise Risk", tab: "Risk Register" })}>{linkedRisk.id} · {linkedRisk.title}</button>
                    {wfOf(linkedRisk).stage !== "Registered" && (
                      <span className="block text-xs text-slate-400 mt-0.5" data-raised-risk>{inc.risk.proposedRisk ? "Drafted from this report. " : ""}Not in the risk register yet: {wfOf(linkedRisk).stage.toLowerCase()}.</span>
                    )}
                  </>
                ) : inc.risk.riskId ? inc.risk.riskId : inc.risk.proposedRisk ? `New risk proposed: ${inc.risk.proposedRisk}` : ""}
              </Line>
              <Line label="Impact ratings">
                {[["Financial", inc.risk.impacts.financial], ["Reputation", inc.risk.impacts.reputational], ["Disruption", inc.risk.impacts.disruption], ["Staff", inc.risk.impacts.staff]].filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join(" · ")}
              </Line>
              <Line label="Money lost">{money(inc.risk.loss)}</Line>
              <Line label="Money recovered">{money(inc.risk.recovery)}</Line>
              {inc.risk.itCase && <Line label="IT service desk case">{inc.risk.itCase}</Line>}
            </dl>
          ) : (
            <dl>
              <Line label="Event type">{inc.hse.eventType}</Line>
              {hf.persons && <Line label="Anyone affected?">{inc.hse.personsAffected === "Unknown" ? "Not known" : inc.hse.personsAffected}</Line>}
              {hf.health && (restricted ? (
                <>
                  <Line label="Injury or illness">{inc.hse.injurySummary}</Line>
                  <Line label="First aid given">{inc.hse.firstAid}</Line>
                </>
              ) : (
                <Line label="Health details"><span className="inline-flex items-center gap-1.5 text-slate-400" data-restricted><Lock size={13} /> Restricted. Only the HSE team and the investigator can read them.</span></Line>
              ))}
              {inc.hse.propertyDamage && <Line label="Property damage">{inc.hse.propertyDamage}</Line>}
              {inc.hse.environmentalImpact && <Line label="Environment">{inc.hse.environmentalImpact}</Line>}
            </dl>
          )}
        </div>
      </Disclosure>

      {team ? (
        <Disclosure key={`inv-${user.name}-${inc.status}`} title="Investigation" icon={<FileSearch size={16} />} defaultOpen={can.has("saveInvestigation")}
          sub={inc.investigation.at ? `Last saved by ${inc.investigation.by} on ${when(inc.investigation.at)}.` : "Nothing recorded yet."}
          badge={<Tag tone="grey"><Lock size={11} /> Case team only</Tag>}>
          <dl>
            <Line label={risk ? "Consequence" : "Findings"}>{inc.investigation.findings}</Line>
            {risk && <Line label="Controls">{inc.investigation.controlFindings}</Line>}
            <Line label="Root cause">{inc.investigation.rootCause}</Line>
            <Line label="Lessons learned">{inc.investigation.lessons}</Line>
            {risk && <Line label="Risk review outcome">{inc.investigation.riskReviewOutcome}</Line>}
            {risk && reportText && report && <Line label={reportName(report)}>{`${reportText}${inc.rca?.status === "Sent back" && inc.rca.reason ? `\nSent back by ${inc.rca.decidedBy}: ${inc.rca.reason}` : inc.rca?.status === "Approved" && inc.rca.decidedBy ? `\nApproved by ${inc.rca.decidedBy}, ${when(inc.rca.decidedAt)}` : ""}`}</Line>}
          </dl>
          {can.has("saveInvestigation") && !is("saveInvestigation") && (
            <button type="button" data-cmd="saveInvestigation" className={`${ghostBtn} mt-3`} onClick={() => setOpen({ kind: "saveInvestigation" })}>{inc.investigation.at ? "Edit the findings" : "Record the findings"}</button>
          )}
          {is("saveInvestigation") && <InvestigationForm inc={inc} run={run} onCancel={close} />}
        </Disclosure>
      ) : (
        <Card className="px-5 py-3.5 text-sm text-slate-400 flex items-center gap-2"><Lock size={14} /> Investigation findings and notes are visible to the case team only.</Card>
      )}

      <Disclosure key={`act-${user.name}-${inc.status}`} title="Actions" icon={<ListChecks size={16} />} defaultOpen={can.has("saveAction") || can.has("acceptAction")}
        sub={`Corrective actions fix what happened. Preventive actions stop it happening again. The person doing an action reports its status and evidence; the ${responsibleTeam(inc.stream)} checks the evidence and closes it.`}
        badge={<>
          <Tag tone="grey">{inc.actions.length} {inc.actions.length === 1 ? "action" : "actions"}</Tag>
          {openActions.length > 0 && <Tag tone={followUps.length ? "sand" : "blue"}>{followUps.length ? `${followUps.length} follow-up ${followUps.length === 1 ? "action" : "actions"} open after closure` : `${openActions.length} ${openActions.length === 1 ? "action" : "actions"} still open`}</Tag>}
          {overdue.length > 0 && <Tag tone="clay">{overdue.length} {overdue.length === 1 ? "action" : "actions"} overdue</Tag>}
        </>}>
        {inc.actions.length === 0 && <p className="text-sm text-slate-400">No actions have been recorded yet.</p>}
        <div className="space-y-2">
          {inc.actions.map((x) => {
            const late = actionOverdue(x, today());
            const rights = actionRights(inc, x, user);
            const editable = rights.update;
            const editing = open?.kind === "action" && open.ref === x.ref;
            const accepting = open?.kind === "acceptAction" && open.ref === x.ref;
            return (
              <div key={x.ref} className="rounded-xl border border-line bg-inset p-3" data-action={x.ref}>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[11px] text-slate-500">{x.ref}</span>
                  <span className="text-sm font-medium text-slate-100 flex-1 min-w-[12rem]">{x.title}</span>
                  <Tag tone={x.type === "Corrective Action" ? "blue" : "grey"}>{x.type}</Tag>
                  {x.critical && <Tag tone="rose">Critical</Tag>}
                  <Tag tone={actionDone(x) ? "green" : x.status === "Blocked" ? "clay" : "sand"}>{x.status}</Tag>
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                  <span>Owner: {x.owner}</span>
                  <span style={late ? { color: "#884623", fontWeight: 600 } : undefined}>Due {when(x.due)}{late ? " (overdue)" : ""}</span>
                  <span>{x.progress}% done</span>
                  {x.note && <span>Note: {x.note}</span>}
                  {x.blocker && <span>Blocked by: {x.blocker}</span>}
                  {x.evidence && <span>Evidence: {x.evidence}</span>}
                  {x.verified && <span>Evidence checked and action closed by {x.verified.by}, {when(x.verified.at)}</span>}
                  {x.acceptance && <span>Accepted as open by {x.acceptance.by}: {x.acceptance.reason}</span>}
                </div>
                {!editing && !accepting && (editable || (can.has("acceptAction") && x.critical && !actionDone(x) && !x.acceptance)) && (
                  <div className="mt-2 flex gap-3">
                    {editable && <button type="button" className={linkBtn} data-act="update-action" onClick={() => setOpen({ kind: "action", ref: x.ref })}>Update this action</button>}
                    {can.has("acceptAction") && x.critical && !actionDone(x) && !x.acceptance && (
                      <button type="button" className={linkBtn} onClick={() => setOpen({ kind: "acceptAction", ref: x.ref })}>Accept closing with this still open</button>
                    )}
                  </div>
                )}
                {editing && <ActionForm inc={inc} action={x} rights={rights} run={run} onCancel={close} />}
                {accepting && <ReasonForm title={`Accept closing with ${x.ref} still open`} label="Reason" hint="Your name, the time and this reason are recorded on the action." cta="Accept" onCancel={close} onSubmit={(reason) => run({ type: "acceptAction", ref: x.ref, reason }, "Acceptance recorded.")} />}
              </div>
            );
          })}
        </div>
        {newAction.manage && !(open?.kind === "action" && open.ref === null) && (
          <button type="button" data-act="add-action" className={`${ghostBtn} mt-3`} onClick={() => setOpen({ kind: "action", ref: null })}><Plus size={14} /> Add an action</button>
        )}
        {open?.kind === "action" && open.ref === null && <ActionForm inc={inc} action={null} rights={newAction} run={run} onCancel={close} />}
      </Disclosure>

      {review && (
        <Disclosure title="Linked risk review" icon={<Link2 size={16} />} defaultOpen={reviewOpen}
          sub="A review of what this HSE event means for the organisation’s risks. It is a task under the same reference, not a second incident."
          badge={<Tag tone={reviewOpen ? "sand" : "green"}>{review.status}</Tag>}>
          <dl>
            <Line label="Requested by">{`${review.requestedBy}, ${when(review.requestedAt)}`}</Line>
            <Line label="Why">{review.reason}</Line>
            <Line label="Outcome">{review.outcome}</Line>
            <Line label="Linked risk">{review.riskId ? `${review.riskId}${linkedRisk ? ` · ${linkedRisk.title}` : ""}` : ""}</Line>
            {review.completedBy && <Line label="Finished by">{`${review.completedBy}, ${when(review.completedAt)}`}</Line>}
          </dl>
        </Disclosure>
      )}

      <Disclosure title="Evidence" icon={<Paperclip size={16} />} sub="Files attached to the case. Only the file names are kept here, not the files. A restricted file stays restricted if the case moves to the other type."
        badge={<Tag tone="grey">{inc.evidence.length} {inc.evidence.length === 1 ? "file" : "files"}</Tag>}>
        {evidence.length === 0 && hiddenEvidence === 0 && <p className="text-sm text-slate-400">No files were attached.</p>}
        <ul className="space-y-1.5">
          {evidence.map((e) => (
            <li key={e.name + e.at} className="text-sm text-slate-200 flex flex-wrap items-center gap-2">
              <Paperclip size={13} className="text-slate-500" /> {e.name}
              <span className="text-xs text-slate-500">{e.sizeKb >= 1024 ? `${(e.sizeKb / 1024).toFixed(1)} MB` : `${e.sizeKb} KB`} · added by {e.by}, {when(e.at)}</span>
              {e.restricted && <Tag tone="clay"><Lock size={11} /> Restricted</Tag>}
            </li>
          ))}
        </ul>
        {hiddenEvidence > 0 && <p className="text-sm text-slate-400 mt-2 flex items-center gap-1.5"><Lock size={13} /> {hiddenEvidence} restricted {hiddenEvidence === 1 ? "file is" : "files are"} visible to the HSE team only.</p>}
      </Disclosure>

      <Disclosure title="Notices" icon={<Bell size={16} />} sub="Who is told about each step. A notice appears in the portal for that person: nothing is sent by email or to a phone."
        badge={<Tag tone="grey">{notifications.length} {notifications.length === 1 ? "notice" : "notices"}</Tag>}>
        {notifications.length === 0 ? <p className="text-sm text-slate-400">No notices to show.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-xs text-slate-500"><th className="py-1.5 pr-3 font-medium">When</th><th className="py-1.5 pr-3 font-medium">Notice</th><th className="py-1.5 font-medium">Shown in the portal to</th></tr></thead>
              <tbody>
                {notifications.map((n, i) => (
                  <tr key={i} className="border-t border-line align-top">
                    <td className="py-1.5 pr-3 text-xs text-slate-500 whitespace-nowrap">{when(n.at)}</td>
                    <td className="py-1.5 pr-3 text-slate-100">{n.event}</td>
                    <td className="py-1.5 text-slate-300">{n.to}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Disclosure>

      <Disclosure title="History" icon={<History size={16} />} sub="Every decision on the case: who, when, why, and the values before and after. It cannot be edited."
        badge={<Tag tone="grey">{history.length} {history.length === 1 ? "entry" : "entries"}</Tag>}>
        <ChangeHistory entries={toChangeEntries(history)} empty="Nothing has been recorded on this case yet." limit={8} />
      </Disclosure>

      <Disclosure title="Comments" icon={<MessageSquare size={16} />} sub="Messages between the people on the case."
        badge={<Tag tone="grey">{comments.length} {comments.length === 1 ? "comment" : "comments"}</Tag>}>
        <div className="space-y-2">
          {comments.map((c, i) => (
            <div key={i} className="rounded-xl bg-inset border border-line px-3 py-2">
              <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2">{c.by} · {when(c.at)} {c.restricted && <Tag tone="grey"><Lock size={11} /> Investigation note</Tag>}</div>
              <div className="text-sm text-slate-100 mt-0.5 whitespace-pre-line">{c.text}</div>
            </div>
          ))}
        </div>
        {can.has("comment") && (
          <div className="mt-3">
            <textarea className={inputCls} rows={2} placeholder="Write a comment" aria-label="Write a comment" value={comment.text} onChange={(e) => setComment({ ...comment, text: e.target.value })} />
            <div className="mt-2 flex flex-wrap items-center gap-3 justify-between">
              {team ? (
                <label className="text-xs text-slate-400 flex items-center gap-2">
                  <input type="checkbox" checked={comment.restricted} onChange={(e) => setComment({ ...comment, restricted: e.target.checked })} />
                  Investigation note (hidden from the reporter)
                </label>
              ) : <span />}
              <button type="button" className={ghostBtn} onClick={() => { const res = incidentCommand(inc.id, { type: "comment", ...comment }); if (!res.ok) return toast(res.error, "error"); setComment({ text: "", restricted: false }); }}>Post comment</button>
            </div>
          </div>
        )}
      </Disclosure>
    </div>
  );
};

const NotAcceptedForm = ({ run, onCancel }: { run: (c: Command, done: string) => void; onCancel: () => void }) => {
  const [as, setAs] = useState<"IT request" | "No risk relevance">("No risk relevance");
  return (
    <ReasonForm title="Do not accept this as a risk incident" label="Reason" hint="The reporter is told the reason. The report is kept as a record." cta="Record as not accepted" onCancel={onCancel}
      onSubmit={(reason) => run({ type: "notAccepted", as, reason }, as === "IT request" ? "Recorded as an IT request. The reporter is asked to use the IT service desk." : "Recorded as not accepted.")}>
      <Field label="Why is it not a risk incident?" className="mb-3">
        <select className={selectCls} data-f="notAcceptedAs" value={as} onChange={(e) => setAs(e.target.value as typeof as)}>
          <option value="No risk relevance">It has no link to a risk or a control</option>
          <option value="IT request">It is an everyday IT request (for the IT service desk)</option>
        </select>
      </Field>
    </ReasonForm>
  );
};
