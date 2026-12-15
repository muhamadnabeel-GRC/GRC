"use client";
import { useMemo, useState } from "react";
import { CalendarCheck, ClipboardCheck, ShieldAlert } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { CardBand } from "@/components/ui/CardBand";
import { MoreInfo } from "@/components/ui/InfoTip";
import { NextHint, Reveal } from "@/components/ui/Reveal";
import { riskResidual, riskVisible } from "@/lib/methodology";
import { QUEUES, aboveAppetiteList, allowed, appetiteOf, queuesOf, reviewOf, riskTasks, waitingOn, wfOf, type QueueKey } from "@/lib/riskWorkflow";
import { appetiteStatement } from "@/lib/settings";
import { useGrc } from "@/store/grc";
import type { Risk } from "@/types/domain";
import { AttentionPill, StepHeader, ghostBtn, inputCls, primaryBtn } from "./parts";
import { AppetitePill, RiskWorkflowCard, runRisk, todayIso } from "./workflow";

/** Scheduled or triggered review, retirement proposal and review trigger for one risk. */
const ReviewBox = ({ risk }: { risk: Risk }) => {
  const user = useGrc((s) => s.user);
  const settings = useGrc((s) => s.settings);
  const today = todayIso();
  const can = allowed(risk, user, settings, today);
  const rv = reviewOf(risk, today);
  const [mode, setMode] = useState<"review" | "trigger" | "retire" | null>(null);
  const [text, setText] = useState("");
  const close = () => { setMode(null); setText(""); };
  if (!can.has("review") && !can.has("triggerReview") && !can.has("proposeRetire")) return null;
  return (
    <div data-review-box className="rounded-2xl glass-card p-4">
      <div className="flex flex-wrap items-center gap-2">
        <CalendarCheck size={15} className="text-teal-300" />
        <span className="text-sm font-semibold text-slate-100">Review</span>
        <span className="text-xs text-slate-400">{rv.due ? (rv.overdue ? `Was due ${rv.due}` : `Next due ${rv.due}`) : "No date set"}{rv.trigger ? ` · ${rv.trigger}` : ""}</span>
        <span className="ml-auto flex flex-wrap gap-2">
          {can.has("review") && <button data-review onClick={() => setMode("review")} className={ghostBtn}>Record a review</button>}
          {can.has("triggerReview") && <button onClick={() => setMode("trigger")} className={ghostBtn}>Call for a review</button>}
          {can.has("proposeRetire") && <button onClick={() => setMode("retire")} className={ghostBtn}>Propose to retire</button>}
        </span>
      </div>
      {mode && (
        <div className="mt-3 reveal">
          <label className="text-xs font-medium text-slate-400">
            {mode === "review" ? "What was checked and what you found (required)" : mode === "trigger" ? "What triggered the review (required)" : "Why the risk should be retired (required)"}
            <textarea autoFocus rows={2} value={text} onChange={(e) => setText(e.target.value)} className={inputCls} placeholder={mode === "trigger" ? "e.g. Serious incident, control failure, new system, outsourcing change" : ""} />
          </label>
          <div className="flex flex-wrap gap-2 mt-2">
            {mode === "review" && (
              <>
                <button data-review-nochange onClick={() => { if (runRisk(risk.id, { type: "review", outcome: "No change", note: text }, "Review recorded. Next date set")) close(); }} className={primaryBtn}>Nothing has changed</button>
                <button data-review-reassess onClick={() => { if (runRisk(risk.id, { type: "review", outcome: "Reassess", note: text }, "Reassessment opened as a draft")) close(); }} className={ghostBtn}>Something changed: reassess</button>
              </>
            )}
            {mode === "trigger" && <button onClick={() => { if (runRisk(risk.id, { type: "triggerReview", trigger: text }, "Review is now due")) close(); }} className={primaryBtn}>Make the review due now</button>}
            {mode === "retire" && <button onClick={() => { if (runRisk(risk.id, { type: "proposeRetire", reason: text }, "Proposal sent to the Risk Specialist")) close(); }} className={primaryBtn}>Send the proposal</button>}
            <button onClick={close} className={ghostBtn}>Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
};

interface Props {
  risks: Risk[];
  deptScope: string | null;
  /** Risk to open first (arriving from My Work or the overview). */
  preferred: string | null;
  goStep: (tab: string, id: string) => void;
}

/** Queues of risk work by who has it, the above-appetite list, and reviews. */
export const ApprovalsPanel = ({ risks, deptScope, preferred, goStep }: Props) => {
  const user = useGrc((s) => s.user);
  const settings = useGrc((s) => s.settings);
  const today = todayIso();
  const scoped = useMemo(() => risks.filter((r) => riskVisible(r, deptScope)), [risks, deptScope]);
  const mine = useMemo(() => riskTasks(scoped, user, settings, today), [scoped, user, settings, today]);
  const byQueue = useMemo(() => {
    const m = Object.fromEntries(QUEUES.map((q) => [q.key, [] as Risk[]])) as Record<QueueKey, Risk[]>;
    for (const r of scoped) for (const k of queuesOf(r, settings, today)) m[k].push(r);
    return m;
  }, [scoped, settings, today]);
  const above = useMemo(() => aboveAppetiteList(scoped, settings, today), [scoped, settings, today]);
  const [queue, setQueue] = useState<QueueKey | "mine" | null>(preferred ? null : mine.length ? "mine" : null);
  const [open, setOpen] = useState<string | null>(preferred);
  const list: Risk[] = queue === "mine" ? [...new Set(mine.map((t) => t.riskId))].map((id) => scoped.find((r) => r.id === id)!).filter(Boolean) : queue ? byQueue[queue] : [];
  const picked = open ? scoped.find((r) => r.id === open) : null;
  const chip = (k: QueueKey | "mine", label: string, n: number, hint: string, tone = "") => (
    <button key={k} type="button" data-queue={k} title={hint} onClick={() => { setQueue(k); setOpen(null); }} aria-pressed={queue === k}
      className={`rounded-xl border px-3 py-2 text-left transition-colors ${queue === k ? "border-teal-400/70 bg-teal-500/10" : "border-slate-700 bg-slate-800 hover:border-slate-500"}`}>
      <div className={`text-xl font-semibold leading-none ${n ? tone || "text-slate-100" : "text-slate-500"}`}>{n}</div>
      <div className="text-xs text-slate-400 mt-1">{label}</div>
    </button>
  );
  return (
    <div className="space-y-4">
      <StepHeader title="Approvals and reviews — what is waiting, and for whom">
        Every risk that is waiting for someone, sorted by who has it. Pick a queue, open a risk, and take the step that is yours. Nothing here changes the register until the Risk Specialist releases it.
      </StepHeader>

      <Card className="p-5">
        <CardBand icon={ClipboardCheck} title="Queues" hint="The number of risks in each queue. A risk can be in more than one." tone="attention" />
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
          {chip("mine", `Waiting for you (${user.title})`, new Set(mine.map((t) => t.riskId)).size, "Risks where the next step is yours.", "text-teal-300")}
          {QUEUES.map((q) => chip(q.key, q.label, byQueue[q.key].length, q.hint, q.key === "overdue" || q.key === "above" ? "text-rose-300" : ""))}
        </div>
      </Card>

      {!queue && !picked && <NextHint label="The risks in a queue" when="They open once you choose a queue above." />}

      {queue && (
        <Reveal>
          <Card className="overflow-hidden">
            <CardBand pad={0} flush title={queue === "mine" ? "Waiting for you" : QUEUES.find((q) => q.key === queue)!.label} hint={queue === "mine" ? "Open a risk to take your step." : QUEUES.find((q) => q.key === queue)!.hint} count={list.length} />
            {list.length === 0 && <div className="px-5 py-6 text-sm text-slate-400">Nothing in this queue.</div>}
            {list.map((r) => {
              const wait = waitingOn(r, settings, today);
              const ap = appetiteOf(r, settings, today);
              const task = queue === "mine" ? mine.find((t) => t.riskId === r.id) : null;
              return (
                <button key={r.id} data-queue-risk={r.id} onClick={() => setOpen(open === r.id ? null : r.id)} className={`w-full text-left px-5 py-3 border-t border-line flex flex-wrap items-center gap-x-3 gap-y-1 list-row ${open === r.id ? "bg-teal-500/[0.06]" : ""}`}>
                  <span className="text-xs font-mono text-slate-500 w-16">{r.id}</span>
                  <span className="flex-1 min-w-[14rem]">
                    <span className="block text-sm text-slate-100">{r.title}</span>
                    <span className="block text-xs text-slate-400">{task ? task.what : wait ? `With ${wait.who}: ${wait.what}` : wfOf(r).stage}{task?.due ? ` · due ${task.due}` : ""}</span>
                  </span>
                  <span className="text-xs text-slate-500">{r.dept}</span>
                  {ap.code !== "not-assessed" && <AppetitePill state={ap} short />}
                  {task?.overdue && <span className="text-[11px] rounded-full px-2 py-0.5 bg-rose-900 text-rose-300 font-medium">Overdue</span>}
                </button>
              );
            })}
          </Card>
        </Reveal>
      )}

      {picked && (
        <Reveal key={picked.id} className="space-y-3">
          <Card className="p-4">
            <div className="flex flex-wrap items-start gap-3">
              <div className="min-w-0 flex-1">
                <div className="text-xs text-slate-500 font-mono">{picked.id} · {picked.ref} · {picked.category}</div>
                <div className="text-base font-semibold text-slate-100 mt-0.5">{picked.title}</div>
                <div className="text-xs text-slate-500 mt-1">{picked.dept} · {picked.section} · owner {picked.owner}</div>
              </div>
              {wfOf(picked).stage === "Registered" && (
                <div className="flex flex-wrap gap-2">
                  <button onClick={() => goStep("Assessment Workshop", picked.id)} className={ghostBtn}>Open assessment</button>
                  <button onClick={() => goStep("Controls & Reassessment", picked.id)} className={ghostBtn}>Open controls</button>
                  {wfOf(picked).assessment.versions.length > 0 && <button onClick={() => goStep("Treatment", picked.id)} className={ghostBtn}>Open treatment</button>}
                </div>
              )}
            </div>
          </Card>
          <RiskWorkflowCard riskId={picked.id} />
          <ReviewBox risk={picked} />
        </Reveal>
      )}

      <Card className="overflow-hidden">
        <CardBand pad={0} flush icon={ShieldAlert} tone="danger" title="Above appetite: the treatment list" count={above.length}
          hint="Released residual level above the limit. Items needing a decision come first, then the most serious."
          right={<MoreInfo label="The appetite rule">{appetiteStatement(settings)} A projected (target) rating never lowers the current level, and an accepted risk keeps its flag.</MoreInfo>} />
        {above.length === 0 && <div className="px-5 py-6 text-sm text-slate-400">No risk is above appetite.</div>}
        {above.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-xs text-slate-500 border-b border-line">{["Risk", "Department", "Residual level", "Where it stands", "Deadline or expiry", ""].map((h) => <th key={h} className="px-5 py-2.5 font-medium whitespace-nowrap">{h}</th>)}</tr></thead>
              <tbody>
                {above.map(({ risk: r, state }) => (
                  <tr key={r.id} className="border-t border-line align-top">
                    <td className="px-5 py-2.5"><div className="text-slate-100">{r.title}</div><div className="text-[11px] font-mono text-slate-500">{r.id}</div></td>
                    <td className="px-5 py-2.5 text-slate-400 whitespace-nowrap">{r.dept}</td>
                    <td className="px-5 py-2.5"><AttentionPill level={riskResidual(r)} /></td>
                    <td className="px-5 py-2.5"><AppetitePill state={state} /><div className="text-xs text-slate-400 mt-1 max-w-md">{state.detail}</div></td>
                    <td className={`px-5 py-2.5 whitespace-nowrap ${state.due && state.due < today ? "text-rose-300 font-medium" : "text-slate-300"}`}>{state.code === "accepted" ? <span className="text-slate-300 font-normal">accepted until {wfOf(r).acceptance?.expiry}</span> : state.due ?? "—"}{state.code !== "accepted" && state.originalDue && state.originalDue !== state.due ? <div className="text-[10px] text-slate-500">original {state.originalDue}</div> : null}</td>
                    <td className="px-5 py-2.5 text-right"><button onClick={() => goStep("Treatment", r.id)} className="text-xs text-teal-300 font-medium hover:underline whitespace-nowrap">Open treatment</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
};
