"use client";
import { Fragment, useState } from "react";
import { ArrowRight, ChevronDown, ChevronRight, Gavel, Plus, Wrench } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { BandEmpty, CardBand } from "@/components/ui/CardBand";
import { ChangeHistory } from "@/components/workflow/ChangeHistory";
import { DECISION_STATUSES, PRIORITIES, decisionOverdue, type ActionInput, type DecisionInput } from "@/lib/assurance";
import { addMonths } from "@/lib/settings";
import { toast } from "@/lib/toast";
import { Dialog, Refusal, SampleTag, areaCls } from "@/modules/admin/parts";
import { Field, ghostBtn, inputCls, primaryBtn, selectCls } from "@/modules/erm/parts";
import { useAssurance } from "@/store/assurance";
import { useGrc } from "@/store/grc";
import type { ActionPriority, CorrectiveAction, GovDecision, GovDecisionStatus, Navigate } from "@/types/domain";

const CHIP: Record<GovDecisionStatus, string> = { Open: "bg-amber-900 text-amber-300", "In progress": "bg-teal-900 text-teal-200", Completed: "bg-emerald-900 text-emerald-300", Withdrawn: "bg-inset-2 text-slate-400" };
const notOpen = (a: CorrectiveAction | undefined) => !a || ["closed", "cancelled"].includes(String(a.status).toLowerCase());

/* ─────────────────────────── Forms ─────────────────────────── */

const NewDecision = ({ today, onClose }: { today: string; onClose: () => void }) => {
  const [input, setInput] = useState<DecisionInput>({ date: today, decision: "", owner: "", due: addMonths(today, 1), linked: "" });
  const [error, setError] = useState("");
  const save = () => {
    const res = useAssurance.getState().addDecision(input);
    if (!res.ok) return setError(res.error ?? "The decision was refused.");
    toast(`Decision ${res.id} recorded.`, "success");
    onClose();
  };
  return (
    <Dialog wide title="Record a decision" sub="The wording of a decision cannot be changed once it is saved. Its owner, due date and status can." onClose={onClose}>
      <div className="space-y-3">
        <Field label="Decision"><textarea rows={3} value={input.decision} onChange={(e) => setInput({ ...input, decision: e.target.value })} placeholder="What was decided, in one or two sentences" className={areaCls} /></Field>
        <div className="grid sm:grid-cols-3 gap-3">
          <Field label="Date decided"><input type="date" max={today} value={input.date} onChange={(e) => setInput({ ...input, date: e.target.value })} className={inputCls} /></Field>
          <Field label="Owner"><input value={input.owner} onChange={(e) => setInput({ ...input, owner: e.target.value })} placeholder="Name" className={inputCls} /></Field>
          <Field label="Due date"><input type="date" value={input.due} onChange={(e) => setInput({ ...input, due: e.target.value })} className={inputCls} /></Field>
        </div>
        <Field label="Linked record (optional)" tip="Free text: the meeting, risk, policy or requirement the decision concerns. It is not checked against other records."><input value={input.linked} onChange={(e) => setInput({ ...input, linked: e.target.value })} placeholder="For example: Risk Committee meeting, second half · ERM-004" className={inputCls} /></Field>
      </div>
      <Refusal>{error}</Refusal>
      <div className="flex justify-end gap-2 mt-4">
        <button type="button" onClick={onClose} className={ghostBtn}>Cancel</button>
        <button type="button" onClick={save} className={primaryBtn}>Record the decision</button>
      </div>
    </Dialog>
  );
};

const UpdateDecision = ({ d, onClose }: { d: GovDecision; onClose: () => void }) => {
  const [status, setStatus] = useState<GovDecisionStatus>(d.status);
  const [owner, setOwner] = useState(d.owner);
  const [due, setDue] = useState(d.due);
  const [linked, setLinked] = useState(d.linked);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const live = (s: GovDecisionStatus) => s === "Open" || s === "In progress";
  const reasonNeeded = (status === "Withdrawn" && d.status !== "Withdrawn") || (!live(d.status) && live(status)) || due > d.due;
  const save = () => {
    const res = useAssurance.getState().updateDecision(d.id, { status, owner, due, linked }, reason);
    if (!res.ok) return setError(res.error ?? "The change was refused.");
    toast(`Decision ${d.id} updated.`, "success");
    onClose();
  };
  return (
    <Dialog wide title={`Update decision ${d.id}`} sub={d.decision} onClose={onClose}>
      <div className="grid sm:grid-cols-3 gap-3">
        <Field label="Status"><select value={status} onChange={(e) => setStatus(e.target.value as GovDecisionStatus)} className={selectCls}>{DECISION_STATUSES.map((s) => <option key={s}>{s}</option>)}</select></Field>
        <Field label="Owner"><input value={owner} onChange={(e) => setOwner(e.target.value)} className={inputCls} /></Field>
        <Field label="Due date"><input type="date" value={due} onChange={(e) => setDue(e.target.value)} className={inputCls} /></Field>
      </div>
      <Field label="Linked record" className="mt-3"><input value={linked} onChange={(e) => setLinked(e.target.value)} className={inputCls} /></Field>
      <Field label={reasonNeeded ? "Reason (required for withdrawing, reopening or a later due date)" : "Reason (optional)"} className="mt-3"><textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} className={areaCls} /></Field>
      <Refusal>{error}</Refusal>
      <div className="flex justify-end gap-2 mt-4">
        <button type="button" onClick={onClose} className={ghostBtn}>Cancel</button>
        <button type="button" onClick={save} className={primaryBtn}>Save the change</button>
      </div>
    </Dialog>
  );
};

const RaiseAction = ({ d, today, onClose }: { d: GovDecision; today: string; onClose: () => void }) => {
  const [act, setAct] = useState<ActionInput>({ desc: d.decision, owner: d.owner, target: d.due >= today ? d.due : addMonths(today, 1), priority: "Medium" });
  const [error, setError] = useState("");
  const save = () => {
    const res = useAssurance.getState().raiseDecisionAction(d.id, act);
    if (!res.ok) return setError(res.error ?? "The action was refused.");
    toast(`Corrective action ${res.id} raised. It is now in Corrective Actions.`, "success");
    onClose();
  };
  return (
    <Dialog wide title={`Raise a corrective action for decision ${d.id}`} sub="The action is added to Corrective Actions with the source “Management review”. The owner gives closure evidence there and the Risk Specialist verifies it." onClose={onClose}>
      <div className="space-y-3">
        <Field label="What has to be done"><textarea rows={3} value={act.desc} onChange={(e) => setAct({ ...act, desc: e.target.value })} className={areaCls} /></Field>
        <div className="grid sm:grid-cols-3 gap-3">
          <Field label="Owner"><input value={act.owner} onChange={(e) => setAct({ ...act, owner: e.target.value })} className={inputCls} /></Field>
          <Field label="Target date"><input type="date" min={today} value={act.target} onChange={(e) => setAct({ ...act, target: e.target.value })} className={inputCls} /></Field>
          <Field label="Priority"><select value={act.priority} onChange={(e) => setAct({ ...act, priority: e.target.value as ActionPriority })} className={selectCls}>{PRIORITIES.map((p) => <option key={p}>{p}</option>)}</select></Field>
        </div>
      </div>
      <Refusal>{error}</Refusal>
      <div className="flex justify-end gap-2 mt-4">
        <button type="button" onClick={onClose} className={ghostBtn}>Cancel</button>
        <button type="button" onClick={save} className={primaryBtn}>Raise the action</button>
      </div>
    </Dialog>
  );
};

/* ─────────────────────────── The log ─────────────────────────── */

type Form = { type: "new" } | { type: "update" | "action"; id: string };

/** Decisions of the Risk Committee and governance meetings, each with an owner and a due date, followed until done. */
export const DecisionsLog = ({ canRecord, navigate }: { canRecord: boolean; navigate: Navigate }) => {
  const decisions = useAssurance((s) => s.decisions);
  const actions = useGrc((s) => s.actions);
  const today = new Date().toISOString().slice(0, 10);
  const [openId, setOpenId] = useState<string | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [showAll, setShowAll] = useState(true);

  const rows = [...decisions].sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id)).filter((d) => showAll || d.status === "Open" || d.status === "In progress");
  const overdue = decisions.filter((d) => decisionOverdue(d, today)).length;
  const target = form && form.type !== "new" ? decisions.find((d) => d.id === form.id) : undefined;

  return (
    <Card className="overflow-hidden">
      <CardBand pad={0} flush icon={Gavel} tone="attention" title="Decisions log" count={decisions.length}
        hint={`${overdue} ${overdue === 1 ? "decision is" : "decisions are"} open past the due date. Open a decision to see its history.`}
        right={
          <div className="flex flex-wrap items-center gap-2">
            <label className="text-xs text-slate-400 flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={!showAll} onChange={(e) => setShowAll(!e.target.checked)} /> Only decisions still open</label>
            {canRecord && <button type="button" onClick={() => setForm({ type: "new" })} className={primaryBtn}><Plus size={14} /> Record a decision</button>}
          </div>
        } />
      {rows.length === 0 ? <div className="p-5"><BandEmpty>{decisions.length ? "No decision is open." : "No decision has been recorded yet."}</BandEmpty></div> : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm" data-decisions>
            <thead><tr className="text-left text-xs text-slate-400 uppercase tracking-wide">{["", "Date", "Decision", "Owner", "Due", "Linked record", "Status", "Corrective action"].map((h, i) => <th key={i} className="px-3 py-3 font-medium whitespace-nowrap">{h}</th>)}</tr></thead>
            <tbody>
              {rows.map((d) => {
                const open = openId === d.id;
                const late = decisionOverdue(d, today);
                const linked = d.actionId ? actions.find((x) => x.id === d.actionId) : undefined;
                const live = d.status === "Open" || d.status === "In progress";
                return (
                  <Fragment key={d.id}>
                    <tr data-decision={d.id} tabIndex={0} onClick={() => setOpenId(open ? null : d.id)} onKeyDown={(e) => { if (e.key === "Enter") setOpenId(open ? null : d.id); }}
                      className="border-t border-slate-700 cursor-pointer hover:bg-inset focus:bg-inset focus:outline-none align-top">
                      <td className="pl-4 pr-1 py-3 text-slate-400">{open ? <ChevronDown size={15} /> : <ChevronRight size={15} />}</td>
                      <td className="px-3 py-3 font-mono text-xs text-slate-400 whitespace-nowrap">{d.date}<div className="text-slate-500">{d.id}</div></td>
                      <td className="px-3 py-3 text-slate-100 max-w-sm">{d.decision}{d.sample && <span className="ml-2 align-middle"><SampleTag /></span>}</td>
                      <td className="px-3 py-3 text-slate-300 whitespace-nowrap">{d.owner}</td>
                      <td className="px-3 py-3 text-xs whitespace-nowrap"><span className={late ? "text-rose-300 font-medium" : "text-slate-400"}>{d.due}{late ? " · overdue" : ""}</span></td>
                      <td className="px-3 py-3 text-xs text-slate-400 max-w-[12rem]">{d.linked || "None"}</td>
                      <td className="px-3 py-3"><span className={`text-xs rounded-full px-2 py-0.5 font-medium whitespace-nowrap ${CHIP[d.status]}`}>{d.status}</span></td>
                      <td className="px-3 py-3 text-xs whitespace-nowrap">{d.actionId ? <><span className="font-mono font-semibold text-slate-100">{d.actionId}</span> <span className="rounded-full px-2 py-0.5 bg-inset-2 text-slate-300">{linked ? linked.status : "no longer in the register"}</span></> : <span className="text-slate-500">None</span>}</td>
                    </tr>
                    {open && (
                      <tr className="border-t border-line bg-inset/40">
                        <td />
                        <td colSpan={7} className="px-3 py-4">
                          <div className="flex flex-wrap gap-2">
                            {canRecord && <button type="button" onClick={() => setForm({ type: "update", id: d.id })} className={ghostBtn}>Update status, owner or due date</button>}
                            {canRecord && live && notOpen(linked) && <button type="button" onClick={() => setForm({ type: "action", id: d.id })} className={ghostBtn} data-raise-action><Wrench size={14} /> Raise corrective action</button>}
                            {d.actionId && <button type="button" onClick={() => navigate({ module: "Corrective Actions" })} className="text-xs font-semibold text-teal-300 hover:underline inline-flex items-center gap-1">Open Corrective Actions <ArrowRight size={12} /></button>}
                          </div>
                          {canRecord && live && d.actionId && !notOpen(linked) && <p className="text-xs text-slate-500 mt-2">A second action cannot be raised while {d.actionId} is open.</p>}
                          <div className="text-xs font-semibold text-slate-400 uppercase tracking-wide mt-4 mb-2">Change history</div>
                          <ChangeHistory entries={d.history} limit={4} />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {form?.type === "new" && <NewDecision today={today} onClose={() => setForm(null)} />}
      {form?.type === "update" && target && <UpdateDecision d={target} onClose={() => setForm(null)} />}
      {form?.type === "action" && target && <RaiseAction d={target} today={today} onClose={() => setForm(null)} />}
    </Card>
  );
};
