"use client";
import { CardBand } from "@/components/ui/CardBand";
import { useState, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, Bell, Check, ClipboardList, FileSearch, FileText, History, Link2, ListChecks, Lock, MessageSquare, Paperclip, Plus, UserRound } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Disclosure, Reveal } from "@/components/ui/Reveal";
import { DEPTS } from "@/data/org";
import {
  ACTION_STATUSES, ACTION_TYPES, HSE_EVENT_TYPES, HSE_PATH, PRIORITIES, RISK_OUTCOMES, RISK_PATH, SEVERITIES,
  actionDone, actionOverdue, ackOverdue, allowed, canSee, canSeeInvestigation, canSeeRestricted, closureGaps, hseFields, isEnded, isHseTeam, isOwner,
  isReporter, isSpecialist, needsMe, nextActor, responsibleTeam, waitingFor,
  type Command, type CommandType,
} from "@/lib/incidents";
import { RISK_CATEGORIES } from "@/lib/riskTaxonomy";
import { toast } from "@/lib/toast";
import { useGrc } from "@/store/grc";
import type { NavTarget, Risk, Role } from "@/types/domain";
import type { Amount, HseEventType, IncidentAction, IncidentEvent, IncidentSeverity, Investigation, ResponsePriority, RiskOutcomeType } from "@/types/incident";
import { Field, Line, PriorityPill, SeverityPill, StatusPill, StreamChip, Tag, eventTime, ghostBtn, inputCls, linkBtn, nowLocal, primaryBtn, selectCls, when } from "./ui";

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
    <Field label="Response priority" hint="Sets how long the owner has to acknowledge.">
      <select className={selectCls} value={priority} onChange={(e) => set({ priority: e.target.value as ResponsePriority })}>{PRIORITIES.map((s) => <option key={s}>{s}</option>)}</select>
    </Field>
  </>
);

const VerifyForm = ({ inc, risks, run, onCancel }: { inc: IncidentEvent; risks: Risk[]; run: (c: Command, done: string) => void; onCancel: () => void }) => {
  const [v, setV] = useState({
    owner: `${inc.dept} Champion`,
    category: inc.risk.category === "Unsure" ? "" : inc.risk.category,
    outcomeType: (inc.risk.outcomeType || "Unsure") as RiskOutcomeType,
    severity: (inc.severity || "Medium") as IncidentSeverity,
    priority: (inc.priority || "Normal") as ResponsePriority,
    riskId: inc.risk.riskId ?? "",
    note: "",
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
        <Field label="Outcome type (confirmed)">
          <select className={selectCls} value={v.outcomeType} onChange={(e) => set({ outcomeType: e.target.value as RiskOutcomeType })}>{RISK_OUTCOMES.map((o) => <option key={o.id}>{o.id}</option>)}</select>
        </Field>
        <Field label="Linked risk in the register" hint={inc.risk.proposedRisk ? "The reporter proposed a new risk. Link an existing one, or keep the proposal." : undefined}>
          <select className={selectCls} data-f="riskId" value={v.riskId} onChange={(e) => set({ riskId: e.target.value })}>
            <option value="">{inc.risk.proposedRisk ? "Keep the proposed new risk" : "Choose…"}</option>
            {risks.filter((r) => r.dept === inc.dept).map((r) => <option key={r.id} value={r.id}>{r.id} · {r.title}</option>)}
          </select>
        </Field>
        <SeverityPriority severity={v.severity} priority={v.priority} set={set} />
        <Field label="Note for the owner (optional)" className="sm:col-span-2">
          <input className={inputCls} value={v.note} onChange={(e) => set({ note: e.target.value })} />
        </Field>
      </div>
      <FormButtons cta="Verify and assign" onCancel={onCancel} onSubmit={() => run({ type: "verify", ...v, riskId: v.riskId || null }, `Verified and assigned to ${v.owner}.`)} />
    </FormBox>
  );
};

const TriageForm = ({ inc, run, onCancel }: { inc: IncidentEvent; run: (c: Command, done: string) => void; onCancel: () => void }) => {
  const [v, setV] = useState({
    owner: inc.owner ?? `${inc.dept} Champion`,
    severity: (inc.severity || "Medium") as IncidentSeverity,
    priority: (inc.priority || "Normal") as ResponsePriority,
    eventType: (inc.hse.eventType || "Hazard observation") as HseEventType,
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
      </div>
      <FormButtons cta="Triage and assign" onCancel={onCancel} onSubmit={() => run({ type: "triage", ...v }, `Triaged and assigned to ${v.owner}.`)} />
    </FormBox>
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

const ActionForm = ({ inc, action, caseOwner, run, onCancel }: { inc: IncidentEvent; action: IncidentAction | null; caseOwner: boolean; run: (c: Command, done: string) => void; onCancel: () => void }) => {
  const [v, setV] = useState<IncidentAction>(
    action ?? { ref: "", type: "Corrective Action", title: "", details: "", owner: inc.owner ?? "", due: "", status: "Open", progress: 0, blocker: "", evidence: "", critical: false },
  );
  const set = (p: Partial<IncidentAction>) => setV((c) => ({ ...c, ...p }));
  return (
    <FormBox title={action ? `Update action ${action.ref}` : "Add an action"}>
      <div className="grid sm:grid-cols-2 gap-4">
        {caseOwner && (
          <>
            <Field label="Type" hint="Corrective fixes what happened. Preventive stops it happening again.">
              <select className={selectCls} value={v.type} onChange={(e) => set({ type: e.target.value as IncidentAction["type"] })}>{ACTION_TYPES.map((t) => <option key={t}>{t}</option>)}</select>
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
        <Field label="Status">
          <select className={selectCls} data-f="actionStatus" value={v.status}
            onChange={(e) => { const status = e.target.value as IncidentAction["status"]; set({ status, progress: status === "Completed with evidence" || status === "Closed" ? 100 : v.progress }); }}>
            {ACTION_STATUSES.map((s) => <option key={s}>{s}</option>)}
          </select>
        </Field>
        <Field label="Progress (0 to 100%)">
          <input type="number" min={0} max={100} step={10} className={inputCls} value={v.progress} onChange={(e) => set({ progress: Math.max(0, Math.min(100, Number(e.target.value) || 0)) })} />
        </Field>
        {v.status === "Blocked" && (
          <Field label="What is blocking it?" className="sm:col-span-2">
            <input className={inputCls} value={v.blocker} onChange={(e) => set({ blocker: e.target.value })} />
          </Field>
        )}
        {(v.status === "Completed with evidence" || v.status === "Closed") && (
          <Field label="Completion evidence" hint="What proves it is done: a document, a log, a signed checklist." className="sm:col-span-2">
            <input className={inputCls} data-f="actionEvidence" value={v.evidence} onChange={(e) => set({ evidence: e.target.value })} />
          </Field>
        )}
        {caseOwner && (
          <label className="sm:col-span-2 flex items-start gap-2 text-sm text-slate-200">
            <input type="checkbox" className="mt-1" checked={v.critical} onChange={(e) => set({ critical: e.target.checked })} />
            <span>Critical action <span className="block text-xs text-slate-400">The case cannot close while a critical action is open, unless the approver accepts it with a reason.</span></span>
          </label>
        )}
      </div>
      <FormButtons cta={action ? "Save action" : "Add action"} onCancel={onCancel} onSubmit={() => run({ type: "saveAction", action: v }, action ? `Action ${action.ref} updated.` : "Action added.")} />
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

/* ─────────────────────────── Progress strip ─────────────────────────── */

const pathPosition = (inc: IncidentEvent): number => {
  const path = inc.stream === "Risk" ? RISK_PATH : HSE_PATH;
  const at = (s: IncidentEvent["status"] | undefined) => (s ? path.indexOf(s) : -1);
  const working = inc.stream === "Risk" ? 2 : 3;
  if (at(inc.status) >= 0) return at(inc.status);
  if (inc.status === "On hold") return Math.max(at(inc.heldFrom), 0);
  if (inc.status === "Reopened" || (inc.status === "Returned" && inc.returnedTo === "owner")) return working;
  return 0;
};

const Progress = ({ inc }: { inc: IncidentEvent }) => {
  const path = inc.stream === "Risk" ? RISK_PATH : HSE_PATH;
  const pos = pathPosition(inc);
  const offPath = !path.includes(inc.status);
  return (
    <div>
      <ol className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2" aria-label="Progress of the case">
        {path.map((s, i) => {
          const done = i < pos || inc.status === "Closed";
          const current = i === pos && inc.status !== "Closed";
          return (
            <li key={s} aria-current={current ? "step" : undefined}
              className={`rounded-xl border px-3 py-2 ${current ? "border-teal-400/70 bg-teal-500/10" : done ? "border-line bg-inset" : "border-dashed border-slate-600"}`}>
              <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                <span className={`w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-semibold ${done ? "text-white" : current ? "bg-teal-900 text-teal-300" : "bg-inset-2 text-slate-500"}`} style={done ? { background: "#3d9674" } : undefined}>
                  {done ? <Check size={10} /> : i + 1}
                </span>
                {done ? "Done" : current ? (offPath ? inc.status : "Now") : "To come"}
              </div>
              <div className={`text-xs font-medium mt-1 ${current || done ? "text-slate-100" : "text-slate-500"}`}>{s}</div>
            </li>
          );
        })}
      </ol>
    </div>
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
  const history = team || isSpecialist(user) || isHseTeam(user) ? inc.history : inc.history.filter((h) => !/^(Action |Investigation )/.test(h.action));
  const comments = inc.comments.filter((c) => !c.restricted || team);
  const notifications = team || isSpecialist(user) || isHseTeam(user) ? inc.notifications : inc.notifications.filter((n) => n.to === user.name);
  const evidence = inc.evidence.filter((e) => !e.restricted || restricted);
  const hiddenEvidence = inc.evidence.length - evidence.length;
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
            <StatusPill status={inc.status} />
            <SeverityPill level={inc.severity} />
            <PriorityPill level={inc.priority} />
            {inc.urgent && <Tag tone="rose">Urgent help requested</Tag>}
            {ackOverdue(inc, now) && <Tag tone="clay">Acknowledgement overdue</Tag>}
          </div>
          <h2 className="text-lg font-semibold text-slate-50 mt-2">{inc.title}</h2>
          <div className="text-xs text-slate-500 mt-1 flex flex-wrap gap-x-4 gap-y-1">
            <span>Reported by {inc.reporter}</span>
            <span>{inc.dept}{inc.section ? ` · ${inc.section}` : ""}</span>
            <span>Happened {eventTime(inc.occurred)}</span>
            <span>Handled by the {responsibleTeam(inc.stream)}</span>
            <span>Owner: {inc.owner ?? "not assigned yet"}</span>
          </div>
          <div className="mt-4"><Progress inc={inc} /></div>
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
                <p className="text-xs text-slate-500 mt-2">Record findings under “Investigation” and actions under “Actions”, further down this page.</p>
              </div>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              {mainBtn("submit", "Correct and send again", () => edit(inc.id))}
              {mainBtn("verify", "Verify and assign")}
              {!inc.owner && mainBtn("triage", "Triage and assign")}
              {mainBtn("acknowledge", "Acknowledge the assignment", () => run({ type: "acknowledge" }, "Assignment acknowledged. The case is now yours to investigate."))}
              {can.has("requestClosure") && (
                <button type="button" data-cmd="requestClosure" disabled={gaps.length > 0} className={primaryBtn} onClick={() => run({ type: "requestClosure" }, risk ? "Closure requested. The Department Head has been alerted." : "Sent for HSE review.")}>
                  {risk ? "Request closure" : "Send for HSE review"} <ArrowRight size={14} />
                </button>
              )}
              {mainBtn("approve", "Approve the closure", () => run({ type: "approve" }, "Closure approved. The Risk Specialist will verify and close."))}
              {mainBtn("close", risk ? "Verify and close" : "Verify evidence and close", () => run({ type: "close" }, `${inc.ref} is closed.`))}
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
                  <button type="button" className={`${linkBtn} !text-sm !whitespace-normal text-left`} onClick={() => navigate({ module: "Enterprise Risk", tab: "Risk Register" })}>{linkedRisk.id} · {linkedRisk.title}</button>
                ) : inc.risk.proposedRisk ? `New risk proposed: ${inc.risk.proposedRisk}` : ""}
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
        sub="Corrective actions fix what happened. Preventive actions stop it happening again."
        badge={<>
          <Tag tone="grey">{inc.actions.length} {inc.actions.length === 1 ? "action" : "actions"}</Tag>
          {openActions.length > 0 && <Tag tone="blue">{openActions.length} still open</Tag>}
          {overdue.length > 0 && <Tag tone="clay">{overdue.length} overdue</Tag>}
        </>}>
        {inc.actions.length === 0 && <p className="text-sm text-slate-400">No actions have been recorded yet.</p>}
        <div className="space-y-2">
          {inc.actions.map((x) => {
            const late = actionOverdue(x, today());
            const editable = can.has("saveAction") && (isOwner(inc, user) || x.owner === user.name);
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
                  {x.blocker && <span>Blocked by: {x.blocker}</span>}
                  {x.evidence && <span>Evidence: {x.evidence}</span>}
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
                {editing && <ActionForm inc={inc} action={x} caseOwner={isOwner(inc, user)} run={run} onCancel={close} />}
                {accepting && <ReasonForm title={`Accept closing with ${x.ref} still open`} label="Reason" hint="Your name, the time and this reason are recorded on the action." cta="Accept" onCancel={close} onSubmit={(reason) => run({ type: "acceptAction", ref: x.ref, reason }, "Acceptance recorded.")} />}
              </div>
            );
          })}
        </div>
        {can.has("saveAction") && isOwner(inc, user) && !(open?.kind === "action" && open.ref === null) && (
          <button type="button" data-act="add-action" className={`${ghostBtn} mt-3`} onClick={() => setOpen({ kind: "action", ref: null })}><Plus size={14} /> Add an action</button>
        )}
        {open?.kind === "action" && open.ref === null && <ActionForm inc={inc} action={null} caseOwner run={run} onCancel={close} />}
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

      <Disclosure title="Evidence" icon={<Paperclip size={16} />} sub="Files attached to the case. In this demo only the file names are kept."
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

      <Disclosure title="Alerts sent" icon={<Bell size={16} />} sub="Who was told, and how. In this demo alerts are recorded here, not actually sent."
        badge={<Tag tone="grey">{notifications.length} {notifications.length === 1 ? "alert" : "alerts"}</Tag>}>
        {notifications.length === 0 ? <p className="text-sm text-slate-400">No alerts to show.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-xs text-slate-500"><th className="py-1.5 pr-3 font-medium">When</th><th className="py-1.5 pr-3 font-medium">Alert</th><th className="py-1.5 pr-3 font-medium">Sent to</th><th className="py-1.5 pr-3 font-medium">Sent by</th><th className="py-1.5 font-medium">Delivery</th></tr></thead>
              <tbody>
                {notifications.map((n, i) => (
                  <tr key={i} className="border-t border-line align-top">
                    <td className="py-1.5 pr-3 text-xs text-slate-500 whitespace-nowrap">{when(n.at)}</td>
                    <td className="py-1.5 pr-3 text-slate-100">{n.event}</td>
                    <td className="py-1.5 pr-3 text-slate-300">{n.to}</td>
                    <td className="py-1.5 pr-3 text-xs text-slate-400">{n.channels.join(", ")}</td>
                    <td className="py-1.5 text-xs"><Tag tone={n.delivery === "Delivered" ? "green" : "clay"}>{n.delivery}</Tag>{n.note && <div className="text-slate-500 mt-1 max-w-xs">{n.note}</div>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Disclosure>

      <Disclosure title="History" icon={<History size={16} />} sub="Every decision on the case: who, when and why. It cannot be edited."
        badge={<Tag tone="grey">{history.length} {history.length === 1 ? "entry" : "entries"}</Tag>}>
        <ol className="space-y-2.5">
          {[...history].reverse().map((h, i) => (
            <li key={i} className="flex gap-3">
              <span className="w-2 h-2 rounded-full mt-1.5 flex-shrink-0" style={{ background: "#3073b4" }} />
              <div className="min-w-0">
                <div className="text-sm text-slate-100">{h.action}</div>
                <div className="text-xs text-slate-500">{h.by} ({h.role}) · {when(h.at)}{h.before || h.after ? ` · ${[h.before, h.after].filter(Boolean).join(" → ")}` : ""}</div>
                {h.reason && <div className="text-xs text-slate-300 mt-0.5">Reason: {h.reason}</div>}
              </div>
            </li>
          ))}
        </ol>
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
