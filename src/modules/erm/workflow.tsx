"use client";
import { useState, type ReactNode } from "react";
import { CheckCircle2, CornerUpLeft, GitCommitVertical, History, Hourglass, Send, ShieldAlert, ShieldCheck, Undo2, XCircle } from "lucide-react";
import { ChangeHistory } from "@/components/workflow/ChangeHistory";
import { ProgressTrack } from "@/components/workflow/ProgressTrack";
import { InfoTip } from "@/components/ui/InfoTip";
import { Disclosure } from "@/components/ui/Reveal";
import { SECTIONS } from "@/data/org";
import { RESIDUAL_RISK_LEVEL, controlAdequacyLabel, matrixRating, riskFinal, riskResidual } from "@/lib/methodology";
import { RISK_CATEGORIES } from "@/lib/policyReview";
import {
  acceptanceRoute, allowed, appetiteOf, assessmentGaps, identificationGaps, planGaps, planRoute, progressOf, reviewOf, waitingOn, wfOf, workingRisk,
  type AppetiteState, type Command, type CommandType,
} from "@/lib/riskWorkflow";
import { appetiteStatement, isAboveAppetite } from "@/lib/settings";
import { toast } from "@/lib/toast";
import { useGrc } from "@/store/grc";
import type { Risk } from "@/types/domain";
import { AttentionPill, LevelPill, ghostBtn, inputCls, primaryBtn, selectCls } from "./parts";

export const todayIso = () => new Date().toISOString().slice(0, 10);

/** Applies a workflow step as the acting user and says what happened. Returns true when it went through. */
export const runRisk = (id: string, cmd: Command, done?: string): boolean => {
  const res = useGrc.getState().riskCommand(id, cmd);
  if (!res.ok) {
    toast(res.error, "error");
    return false;
  }
  if (done) toast(done, "success");
  return true;
};

const TONE: Record<AppetiteState["tone"], string> = {
  ok: "bg-emerald-900 text-emerald-300",
  warn: "bg-amber-900 text-amber-300",
  bad: "bg-rose-900 text-rose-300",
  muted: "bg-inset-2 text-slate-400",
};

/** The result of the appetite check, as a small labelled chip. */
export const AppetitePill = ({ state, short }: { state: AppetiteState; short?: boolean }) => (
  <span data-appetite={state.code} title={state.detail} className={`inline-flex items-center gap-1 text-[11px] rounded-full px-2 py-0.5 font-medium whitespace-nowrap ${TONE[state.tone]}`}>
    {state.above ? <ShieldAlert size={11} /> : state.code === "within" ? <ShieldCheck size={11} /> : null}
    {short ? (state.above ? "Above appetite" : state.label) : state.label}
  </span>
);

/** Appetite result for a risk, read with the current rules. */
export const useAppetite = (risk: Risk): AppetiteState => {
  const settings = useGrc((s) => s.settings);
  return appetiteOf(risk, settings, todayIso());
};

const Row = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="flex gap-3 text-sm py-1">
    <div className="w-40 flex-shrink-0 text-xs text-slate-500 pt-0.5">{label}</div>
    <div className="text-slate-100 min-w-0 flex-1">{children}</div>
  </div>
);

/** What an approver is being asked to decide, shown beside the buttons. */
const PendingSummary = ({ risk }: { risk: Risk }) => {
  const settings = useGrc((s) => s.settings);
  const w = wfOf(risk, settings);
  const today = todayIso();
  if (["With Department Head", "With Risk Specialist", "With Risk Committee", "Returned", "Draft"].includes(w.stage)) {
    return (
      <div className="rounded-xl border border-line bg-inset p-3">
        <div className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-1">The new risk</div>
        <Row label="Description">{risk.statement}</Row>
        <Row label="Where it belongs">{risk.dept} · {risk.section} · {risk.process}</Row>
        <Row label="Category and tier">{risk.category} · Tier {risk.tier} ({risk.tier === 1 ? "organizational" : "departmental"})</Row>
        <Row label="Proposed risk owner">{risk.owner}</Row>
        <Row label="Raised by">{w.raisedBy}{w.source && w.source !== "Department" ? ` · source: ${w.source}` : ""}</Row>
      </div>
    );
  }
  const blocks: ReactNode[] = [];
  const p = w.assessment.pending;
  if (p && ["With Department Head", "With Risk Specialist", "Returned", "Draft"].includes(w.assessment.status)) {
    const work = workingRisk(risk);
    const scored = p.L > 0 && p.I > 0;
    const residual = scored ? riskResidual(work) : null;
    const released = w.assessment.versions.at(-1);
    blocks.push(
      <div key="a" className="rounded-xl border border-line bg-inset p-3">
        <div className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-1">The assessment {w.assessment.status === "Draft" || w.assessment.status === "Returned" ? "being prepared" : "to decide"} · {p.trigger}</div>
        <Row label="Inherent">{scored ? <span className="inline-flex items-center gap-2 flex-wrap"><LevelPill level={matrixRating(p.L, p.I)} /> impact {p.I}, likelihood {p.L}</span> : "Not scored yet"}</Row>
        <Row label="Reasons">{p.rationale || <span className="text-slate-500">Not given yet</span>}</Row>
        <Row label="Current controls">{p.controls.length ? `${p.controls.length} recorded, average rating ${controlAdequacyLabel(work.ctrl)}` : "None recorded (counted as weak)"}</Row>
        {residual && <Row label="Residual if released"><span className="inline-flex items-center gap-2 flex-wrap"><AttentionPill level={residual} /> {RESIDUAL_RISK_LEVEL[residual]} · {isAboveAppetite(residual, settings) ? <b className="text-rose-300 font-semibold">above appetite: a plan or acceptance will be required</b> : "within appetite"}</span></Row>}
        <Row label="On the register now">{released ? <span className="inline-flex items-center gap-2 flex-wrap"><AttentionPill level={released.residual} /> version {released.version}</span> : "Nothing released yet"}</Row>
      </div>,
    );
  }
  if (["With Department Head", "With Risk Specialist", "With Risk Committee"].includes(w.plan.status)) {
    const final = riskFinal(risk);
    blocks.push(
      <div key="p" className="rounded-xl border border-line bg-inset p-3">
        <div className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-1">The mitigation plan to decide</div>
        {(risk.treatments ?? []).map((t) => (
          <Row key={t.ref} label={t.ref}>{t.name}<div className="text-xs text-slate-400">{t.owner || "No owner"} · {t.start || "—"} → {t.end || "—"} · cost {t.cost || "—"}</div></Row>
        ))}
        <Row label="Level once complete"><span className="inline-flex items-center gap-2 flex-wrap"><AttentionPill level={final} /> {isAboveAppetite(final, settings) ? <b className="text-rose-300 font-semibold">still above appetite</b> : "within appetite"}</span></Row>
        <Row label="Deadline">{appetiteOf(risk, settings, today).due ?? "—"}</Row>
        <Row label="Approval route">{planRoute(riskResidual(risk)).join(" → ")}</Row>
      </div>,
    );
  }
  const acc = w.acceptance;
  if (acc && (acc.status === "With Department Head" || acc.status === "With Risk Committee")) {
    blocks.push(
      <div key="c" className="rounded-xl border border-line bg-inset p-3">
        <div className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-1">The acceptance to decide</div>
        <Row label="Level being accepted"><AttentionPill level={acc.residual} /></Row>
        <Row label="Why accept it">{acc.justification}</Row>
        {acc.alternatives && <Row label="Alternatives rejected">{acc.alternatives}</Row>}
        {acc.compensating && <Row label="Compensating controls">{acc.compensating}</Row>}
        <Row label="What could happen">{acc.consequences}</Row>
        <Row label="What will be watched">{acc.indicators}</Row>
        <Row label="Review / expiry date">{acc.expiry}</Row>
        <Row label="Decision route">{acceptanceRoute(acc.residual).join(" → ")}{acc.acknowledgedBy ? ` · acknowledged by ${acc.acknowledgedBy}` : ""}</Row>
      </div>,
    );
  }
  if (w.extension?.status === "Requested") {
    blocks.push(
      <div key="x" className="rounded-xl border border-line bg-inset p-3">
        <div className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-1">The extension to decide</div>
        <Row label="Deadline">{w.treatmentDue} → {w.extension.newDate}</Row>
        <Row label="Reason">{w.extension.reason}</Row>
        <Row label="Requested by">{w.extension.requestedBy}</Row>
      </div>,
    );
  }
  if (w.retire) {
    blocks.push(
      <div key="r" className="rounded-xl border border-line bg-inset p-3">
        <div className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-1">Proposal to retire the risk</div>
        <Row label="Reason">{w.retire.reason}</Row>
        <Row label="Proposed by">{w.retire.proposedBy}</Row>
      </div>,
    );
  }
  return blocks.length ? <div className="space-y-2">{blocks}</div> : null;
};

interface Decision {
  cmd: CommandType;
  label: string;
  kind: "go" | "back" | "stop";
  /** Asks for text before it is applied */
  ask?: { label: string; required: boolean; placeholder?: string };
  /** A box that must be ticked first */
  tick?: string;
  build: (text: string) => Command;
  done: string;
}

const decisionsFor = (risk: Risk, can: Set<CommandType>): Decision[] => {
  const w = wfOf(risk);
  const note = { label: "Note (optional)", required: false };
  const reason = (label = "Reason (required)") => ({ label, required: true });
  const all: Decision[] = [
    { cmd: "submit", label: w.stage === "Returned" ? "Send again for confirmation" : "Send for confirmation", kind: "go", build: () => ({ type: "submit" }), done: "Sent for confirmation" },
    { cmd: "withdraw", label: "Take back to edit", kind: "back", build: () => ({ type: "withdraw" }), done: "Back with you as a draft" },
    { cmd: "confirm", label: "Confirm the risk", kind: "go", ask: note, build: (t) => ({ type: "confirm", note: t }), done: "Confirmed. It is now with the Risk Specialist" },
    { cmd: "register", label: risk.tier === 1 ? "Approve and send to the Risk Committee" : "Approve into the register", kind: "go", ask: note, build: (t) => ({ type: "register", note: t }), done: risk.tier === 1 ? "Sent to the Risk Committee to endorse" : "In the register. Its assessment is now due" },
    { cmd: "endorse", label: "Endorse as a Tier 1 risk", kind: "go", ask: note, build: (t) => ({ type: "endorse", note: t }), done: "Endorsed. Its assessment is now due" },
    { cmd: "return", label: "Send back for changes", kind: "back", ask: reason(), build: (t) => ({ type: "return", reason: t }), done: "Sent back with your reason" },
    { cmd: "reject", label: "Do not accept this risk", kind: "stop", ask: reason(), build: (t) => ({ type: "reject", reason: t }), done: "Recorded as not accepted" },
    { cmd: "submitAssessment", label: "Send the assessment for approval", kind: "go", build: () => ({ type: "submitAssessment" }), done: "Assessment sent for approval" },
    { cmd: "approveAssessment", label: "Approve the assessment", kind: "go", ask: note, build: (t) => ({ type: "approveAssessment", note: t }), done: "Approved. It is now with the Risk Specialist" },
    { cmd: "releaseAssessment", label: "Validate and release to the register", kind: "go", ask: note, build: (t) => ({ type: "releaseAssessment", note: t }), done: "Released. The register and dashboards now show this assessment" },
    { cmd: "returnAssessment", label: "Send the assessment back", kind: "back", ask: reason(), build: (t) => ({ type: "returnAssessment", reason: t }), done: "Assessment sent back with your reason" },
    { cmd: "discardAssessment", label: "Discard the draft", kind: "stop", build: () => ({ type: "discardAssessment" }), done: "Draft discarded. The released assessment stands" },
    { cmd: "submitPlan", label: "Send the plan for approval", kind: "go", build: () => ({ type: "submitPlan" }), done: "Mitigation plan sent for approval" },
    { cmd: "approvePlan", label: "Approve the mitigation plan", kind: "go", ask: note, build: (t) => ({ type: "approvePlan", note: t }), done: "Plan approved at your step" },
    { cmd: "returnPlan", label: "Send the plan back", kind: "back", ask: reason(), build: (t) => ({ type: "returnPlan", reason: t }), done: "Plan sent back with your reason" },
    { cmd: "closePlan", label: "Validate the completed treatment", kind: "go", ask: note, build: (t) => ({ type: "closePlan", note: t }), done: "Validated. A reassessment is now due" },
    { cmd: "acknowledgeAcceptance", label: w.acceptance?.residual === "Active Management" ? "Acknowledge and send to the Risk Committee" : "Acknowledge and accept the risk", kind: "go", ask: note, tick: "I acknowledge that this risk stays above appetite and I take responsibility for the exception.", build: (t) => ({ type: "acknowledgeAcceptance", acknowledged: true, note: t }), done: "Acknowledgement recorded" },
    { cmd: "decideAcceptance", label: "Approve the acceptance", kind: "go", ask: reason("Decision note (required)"), build: (t) => ({ type: "decideAcceptance", approve: true, note: t }), done: "Acceptance approved" },
    { cmd: "decideAcceptance", label: "Decline the acceptance", kind: "stop", ask: reason(), build: (t) => ({ type: "decideAcceptance", approve: false, note: t }), done: "Acceptance declined. Mitigation is required" },
    { cmd: "decideExtension", label: "Approve the extension", kind: "go", ask: reason("Decision note (required)"), build: (t) => ({ type: "decideExtension", approve: true, note: t }), done: "Extension approved. The original date stays on record" },
    { cmd: "decideExtension", label: "Decline the extension", kind: "stop", ask: reason(), build: (t) => ({ type: "decideExtension", approve: false, note: t }), done: "Extension declined" },
    { cmd: "retire", label: "Retire the risk", kind: "go", ask: reason("Decision note (required)"), build: (t) => ({ type: "retire", approve: true, note: t }), done: "Risk retired from the register" },
    { cmd: "retire", label: "Keep the risk", kind: "back", ask: reason(), build: (t) => ({ type: "retire", approve: false, note: t }), done: "Proposal declined. The risk stays" },
  ];
  return all.filter((d) => can.has(d.cmd));
};

const KIND_CLS: Record<Decision["kind"], string> = {
  go: primaryBtn,
  back: ghostBtn,
  stop: "rounded-xl border border-rose-400/50 px-3 py-2 text-sm text-rose-300 hover:bg-rose-900 transition-colors inline-flex items-center gap-2",
};
const KIND_ICON: Record<Decision["kind"], ReactNode> = { go: <CheckCircle2 size={14} />, back: <CornerUpLeft size={14} />, stop: <XCircle size={14} /> };

/** The buttons this person may use now. A step that needs a reason opens a small box first. */
const DecisionBar = ({ risk, only }: { risk: Risk; only?: CommandType[] }) => {
  const user = useGrc((s) => s.user);
  const settings = useGrc((s) => s.settings);
  const can = allowed(risk, user, settings, todayIso());
  const list = decisionsFor(risk, can).filter((d) => !only || only.includes(d.cmd));
  const [open, setOpen] = useState<number | null>(null);
  const [text, setText] = useState("");
  const [ticked, setTicked] = useState(false);
  if (!list.length) return null;
  const act = (d: Decision, i: number) => {
    if ((d.ask || d.tick) && open !== i) { setOpen(i); setText(""); setTicked(false); return; }
    if (d.ask?.required && !text.trim()) { toast(`${d.ask.label.replace(" (required)", "")} is required.`, "error"); return; }
    if (d.tick && !ticked) { toast("Tick the acknowledgement first.", "error"); return; }
    if (runRisk(risk.id, d.build(text.trim()), d.done)) setOpen(null);
  };
  const cur = open === null ? null : list[open];
  return (
    <div data-decisions>
      <div className="flex flex-wrap gap-2">
        {list.map((d, i) => (
          <button key={`${d.cmd}-${d.label}`} type="button" data-cmd={d.cmd} onClick={() => act(d, i)} className={`${KIND_CLS[d.kind]} ${open !== null && open !== i ? "opacity-50" : ""}`}>
            {d.cmd === "submit" || d.cmd === "submitAssessment" || d.cmd === "submitPlan" ? <Send size={14} /> : d.cmd === "withdraw" ? <Undo2 size={14} /> : KIND_ICON[d.kind]} {d.label}
          </button>
        ))}
      </div>
      {cur && (
        <div className="mt-2 rounded-xl border border-teal-400/40 bg-teal-500/[0.05] p-3 reveal">
          {cur.tick && (
            <label className="flex items-start gap-2 text-sm text-slate-100 mb-2 cursor-pointer">
              <input type="checkbox" checked={ticked} onChange={(e) => setTicked(e.target.checked)} className="mt-0.5 accent-teal-500" /> {cur.tick}
            </label>
          )}
          {cur.ask && (
            <>
              <label className="text-xs font-medium text-slate-400">{cur.ask.label}</label>
              <textarea autoFocus value={text} onChange={(e) => setText(e.target.value)} rows={2} className={inputCls} placeholder={cur.ask.placeholder ?? (cur.ask.required ? "Say why, so the next person knows what to change" : "")} />
            </>
          )}
          <div className="flex gap-2 mt-2">
            <button type="button" data-confirm onClick={() => act(cur, open!)} className={primaryBtn}>{cur.label}</button>
            <button type="button" onClick={() => setOpen(null)} className={ghostBtn}>Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
};

/** What still has to be added before the person can send the item on. */
const Gaps = ({ risk }: { risk: Risk }) => {
  const user = useGrc((s) => s.user);
  const settings = useGrc((s) => s.settings);
  const w = wfOf(risk, settings);
  const can = allowed(risk, user, settings, todayIso());
  const gaps = can.has("submit") ? identificationGaps(risk) : can.has("submitAssessment") ? assessmentGaps(w.assessment.pending) : can.has("submitPlan") ? planGaps(risk, w) : [];
  if (!gaps.length) return null;
  return <div className="text-xs text-amber-300 bg-amber-900 rounded-lg px-3 py-2">Still needed before you can send it: {gaps.join("; ")}.</div>;
};

/** Edit the identification details of a draft or returned risk. */
const IdentityEditor = ({ risk, onDone }: { risk: Risk; onDone: () => void }) => {
  const [f, setF] = useState({ title: risk.title, statement: risk.statement, section: risk.section, process: risk.process, category: risk.category, owner: risk.owner === "To be assigned" ? "" : risk.owner, tier: risk.tier });
  const save = () => {
    if (runRisk(risk.id, { type: "edit", patch: { ...f, owner: f.owner.trim() || "To be assigned" } }, "Details saved")) onDone();
  };
  return (
    <div className="rounded-xl border border-teal-400/40 bg-teal-500/[0.05] p-3 space-y-2 reveal">
      <div className="grid md:grid-cols-2 gap-2">
        <label className="text-xs font-medium text-slate-400 md:col-span-2">Risk title<input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} className={inputCls} /></label>
        <label className="text-xs font-medium text-slate-400 md:col-span-2">Description (cause, event, impact)<textarea rows={2} value={f.statement} onChange={(e) => setF({ ...f, statement: e.target.value })} className={inputCls} /></label>
        <label className="text-xs font-medium text-slate-400">Section<select value={f.section} onChange={(e) => setF({ ...f, section: e.target.value })} className={selectCls}>{(SECTIONS[risk.dept] ?? [risk.section]).map((x) => <option key={x}>{x}</option>)}</select></label>
        <label className="text-xs font-medium text-slate-400">Process<input value={f.process} onChange={(e) => setF({ ...f, process: e.target.value })} className={inputCls} /></label>
        <label className="text-xs font-medium text-slate-400">Category<select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} className={selectCls}>{RISK_CATEGORIES.map((x) => <option key={x}>{x}</option>)}</select></label>
        <label className="text-xs font-medium text-slate-400">Risk owner<input value={f.owner} onChange={(e) => setF({ ...f, owner: e.target.value })} className={inputCls} placeholder="Who is accountable" /></label>
        <label className="text-xs font-medium text-slate-400">Tier<select value={f.tier} onChange={(e) => setF({ ...f, tier: Number(e.target.value) as 1 | 2 })} className={selectCls}><option value={2}>Tier 2 · Departmental</option><option value={1}>Tier 1 · Organizational</option></select></label>
      </div>
      <div className="flex gap-2"><button type="button" onClick={save} className={primaryBtn}>Save details</button><button type="button" onClick={onDone} className={ghostBtn}>Cancel</button></div>
    </div>
  );
};

/** Released assessments, newest first. */
export const VersionList = ({ risk }: { risk: Risk }) => {
  const versions = [...wfOf(risk).assessment.versions].reverse();
  if (!versions.length) return <div className="text-sm text-slate-400">No assessment has been released yet.</div>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs">
        <thead><tr className="text-left text-slate-500">{["Version", "Released", "Inherent", "Controls", "Residual", "Appetite check", "Prepared", "Approved", "Released by", "Why"].map((h) => <th key={h} className="pr-3 py-1.5 font-medium whitespace-nowrap">{h}</th>)}</tr></thead>
        <tbody>
          {versions.map((v, i) => (
            <tr key={v.version} className="border-t border-line align-top">
              <td className="pr-3 py-1.5 font-semibold text-slate-100 whitespace-nowrap">{v.version}{i === 0 && <span className="ml-1.5 text-[10px] rounded-full px-1.5 py-0.5 bg-teal-900 text-teal-200">in force</span>}</td>
              <td className="pr-3 py-1.5 text-slate-300 whitespace-nowrap">{v.releasedAt ? v.releasedAt.slice(0, 10) : "Earlier"}</td>
              <td className="pr-3 py-1.5 text-slate-300 whitespace-nowrap">{v.inherent} (I{v.I} · L{v.L})</td>
              <td className="pr-3 py-1.5 text-slate-300 whitespace-nowrap">{v.controlCount ? `${v.controlCount}, avg ${v.ctrl}` : "none"}</td>
              <td className="pr-3 py-1.5"><AttentionPill level={v.residual} /></td>
              <td className={`pr-3 py-1.5 whitespace-nowrap ${v.aboveAppetite ? "text-rose-300 font-medium" : "text-emerald-300"}`}>{v.aboveAppetite ? "Above" : "Within"} <span className="text-slate-500 font-normal">(limit: {v.appetiteLimit})</span></td>
              <td className="pr-3 py-1.5 text-slate-300">{v.preparedBy}</td>
              <td className="pr-3 py-1.5 text-slate-300">{v.approvedBy}</td>
              <td className="pr-3 py-1.5 text-slate-300">{v.releasedBy}</td>
              <td className="py-1.5 text-slate-400 min-w-[10rem]">{v.trigger}{v.rationale ? `: ${v.rationale}` : ""}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

interface CardProps {
  riskId: string;
  /** Leave out the summary of what is being decided (the page already shows it) */
  plain?: boolean;
  /** Show only these buttons (a page that has its own buttons for the rest) */
  only?: CommandType[];
  /** Hide the history and versions (side panel shows them elsewhere) */
  noHistory?: boolean;
}

/**
 * The workflow of one risk: where it stands, who it is waiting for, the
 * appetite result, the steps this person may take, and the full history.
 */
export const RiskWorkflowCard = ({ riskId, plain, only, noHistory }: CardProps) => {
  const risk = useGrc((s) => s.risks.find((r) => r.id === riskId));
  const settings = useGrc((s) => s.settings);
  const user = useGrc((s) => s.user);
  const [editing, setEditing] = useState(false);
  if (!risk) return null;
  const today = todayIso();
  const w = wfOf(risk, settings);
  const ap = appetiteOf(risk, settings, today);
  const waiting = waitingOn(risk, settings, today);
  const can = allowed(risk, user, settings, today);
  const rv = reviewOf(risk, today);
  const closed = w.stage === "Rejected" || w.stage === "Retired";
  return (
    <section data-workflow={risk.id} className="rounded-2xl glass-card overflow-hidden">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-4 py-2.5 border-b border-line bg-inset">
        <GitCommitVertical size={15} className="text-teal-300" />
        <h4 className="text-sm font-semibold text-slate-100">Where this risk stands</h4>
        <InfoTip term="Workflow" text="A risk is raised, confirmed by the Department Head and approved into the register by the Risk Specialist. Its assessment is prepared by the Champion, approved by the Head and released by the Specialist. Only a released assessment changes the register and the dashboards." />
        <span className="ml-auto flex flex-wrap items-center gap-1.5">
          {closed && <span className="text-[11px] rounded-full px-2 py-0.5 bg-inset-2 text-slate-400 font-medium">{w.stage === "Retired" ? "Retired" : "Not accepted"}</span>}
          <AppetitePill state={ap} />
          {rv.due && w.stage === "Registered" && <span className={`text-[11px] rounded-full px-2 py-0.5 font-medium whitespace-nowrap ${rv.overdue ? "bg-rose-900 text-rose-300" : "bg-inset-2 text-slate-400"}`}>{rv.overdue ? `Review was due ${rv.due}` : `Next review ${rv.due}`}</span>}
        </span>
      </header>
      <div className="p-4 space-y-3">
        <ProgressTrack steps={progressOf(risk, settings, today)} label={`Progress of ${risk.id}`} />
        {waiting && (
          <div data-waiting className="flex items-start gap-2 rounded-xl bg-inset px-3 py-2 text-sm">
            <Hourglass size={14} className="text-amber-300 mt-0.5 flex-shrink-0" />
            <span className="text-slate-300"><b className="font-semibold text-slate-100">Now with: {waiting.who}.</b> {waiting.what}.</span>
          </div>
        )}
        {ap.above && <div className={`rounded-xl px-3 py-2 text-xs ${TONE[ap.tone]}`}><b className="font-semibold">Appetite check:</b> {ap.detail}{ap.originalDue && ap.due !== ap.originalDue ? ` Original deadline ${ap.originalDue}.` : ""} <InfoTip term="Risk appetite" text={appetiteStatement(settings)} size={11} /></div>}
        {!plain && <PendingSummary risk={risk} />}
        {editing ? <IdentityEditor risk={risk} onDone={() => setEditing(false)} /> : (
          <>
            <Gaps risk={risk} />
            <div className="flex flex-wrap items-start gap-2">
              <DecisionBar risk={risk} only={only} />
              {can.has("edit") && (!only || only.includes("edit")) && <button type="button" onClick={() => setEditing(true)} className={ghostBtn}>Edit details</button>}
            </div>
          </>
        )}
        {!noHistory && (
          <div className="grid gap-2">
            <Disclosure title="Change history" sub="Every step, who took it and what changed." icon={<History size={15} />} badge={<span className="text-[11px] rounded-full px-2 py-0.5 bg-inset-2 text-slate-400">{w.history.length} {w.history.length === 1 ? "entry" : "entries"}</span>}>
              <ChangeHistory entries={w.history} empty="This risk was carried over from the previous register. Changes made from now on are listed here." />
            </Disclosure>
            <Disclosure title="Released assessments" sub="Each release is kept. The newest is the one in force." badge={<span className="text-[11px] rounded-full px-2 py-0.5 bg-inset-2 text-slate-400">{w.assessment.versions.length} {w.assessment.versions.length === 1 ? "version" : "versions"}</span>}>
              <VersionList risk={risk} />
            </Disclosure>
          </div>
        )}
      </div>
    </section>
  );
};
