"use client";
import { useState } from "react";
import { Plus } from "lucide-react";
import { NextHint, Reveal, StartHere } from "@/components/ui/Reveal";
import { ACTION_PRIORITIES, ACTION_SOURCES, canRetest, isSpecialist, linkedRiskAppetite, needsRootCause, raiseGaps, type Actor } from "@/lib/actions";
import { toast } from "@/lib/toast";
import { Field, ghostBtn, inputCls, primaryBtn, selectCls } from "@/modules/erm/parts";
import { useGrc } from "@/store/grc";
import type { ActionPriority, GrcSettings, Risk } from "@/types/domain";
import { CloseButton, FormError, Note, todayIso } from "./ui";

interface RaiseFormProps {
  user: Actor;
  risks: Risk[];
  settings: GrcSettings;
  /** Departments this person may raise an action for. */
  depts: string[];
  /** Owner names to suggest for a department. */
  ownersFor: (dept: string) => string[];
  onClose: () => void;
  /** Called with the new action's id once it is raised. */
  onRaised: (id: string) => void;
}

/** Raise a corrective action. The second part opens once the finding and its department are given. */
export const RaiseForm = ({ user, risks, settings, depts, ownersFor, onClose, onRaised }: RaiseFormProps) => {
  const today = todayIso();
  const [desc, setDesc] = useState("");
  const [source, setSource] = useState("");
  const [dept, setDept] = useState(depts.length === 1 ? depts[0] : "");
  const [owner, setOwner] = useState("");
  const [target, setTarget] = useState("");
  const [priority, setPriority] = useState<ActionPriority | "">("");
  const [risk, setRisk] = useState("");
  const [clause, setClause] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  const started = desc.trim().length > 0 && !!source && !!dept;
  const deptRisks = risks.filter((r) => r.dept === dept || r.sharedWith?.includes("All") || r.sharedWith?.includes(dept));
  const appetite = risk ? linkedRiskAppetite({ risk, priority, status: "Open" }, risks, settings, today) : null;
  const input = { desc, source, dept, owner, target, priority, risk: risk || null, clause, note };
  const gaps = raiseGaps(input, today);

  const submit = () => {
    const res = useGrc.getState().raiseAction(input);
    if (!res.ok) { setError(res.error); return; }
    toast(`${res.action.id} raised. ${res.action.owner} has the next step.`, "success");
    onRaised(res.action.id);
  };

  return (
    <div data-raise-form>
      <div className="flex items-center justify-between gap-3 mb-4">
        <h3 className="text-lg font-semibold text-slate-100">Raise a corrective action</h3>
        <CloseButton onClose={onClose} />
      </div>

      <StartHere>Say what has to be done and where the finding came from.</StartHere>
      <div className="space-y-3">
        <Field label="What has to be done" tip="One action per record, written so the owner knows when it is finished.">
          <textarea rows={2} value={desc} onChange={(e) => setDesc(e.target.value)} className={`${inputCls} resize-y`} data-f="desc" />
        </Field>
        <div className="grid sm:grid-cols-2 gap-3">
          <Field label="Where the finding came from">
            <select value={source} onChange={(e) => setSource(e.target.value)} className={selectCls} data-f="source">
              <option value="">Choose…</option>
              {ACTION_SOURCES.map((s) => <option key={s}>{s}</option>)}
            </select>
          </Field>
          <Field label="Department" tip="The department that has to fix it. Its Champion and Head can work on the action with the owner.">
            <select value={dept} onChange={(e) => { setDept(e.target.value); setRisk(""); }} disabled={depts.length === 1} className={selectCls} data-f="dept">
              {depts.length !== 1 && <option value="">Choose…</option>}
              {depts.map((d) => <option key={d}>{d}</option>)}
            </select>
          </Field>
        </div>
        {source && (needsRootCause(source) || canRetest(source)) && (
          <p className="text-xs text-slate-400">
            {needsRootCause(source) && "For this kind of finding the owner has to record the root cause before the action can be closed. "}
            {canRetest(source) && "A retest date can be set when it is verified."}
          </p>
        )}
      </div>

      <div className="mt-4">
        {!started ? (
          <NextHint label="Owner, target date and priority" when="Opens once the action, its source and its department are filled in." />
        ) : (
          <Reveal className="space-y-3">
            <div className="grid sm:grid-cols-2 gap-3">
              <Field label="Owner" tip="The person who does the work and supplies the closure evidence. The owner never verifies their own action.">
                <input list="raise-owners" value={owner} onChange={(e) => setOwner(e.target.value)} className={inputCls} data-f="owner" />
                <datalist id="raise-owners">{ownersFor(dept).filter((o) => !(isSpecialist(user) && o === user.name)).map((o) => <option key={o} value={o} />)}</datalist>
              </Field>
              <Field label="Target date" tip="Kept as the original target. More time is asked for separately and never overwrites it.">
                <input type="date" min={today} value={target} onChange={(e) => setTarget(e.target.value)} className={inputCls} data-f="target" />
              </Field>
              <Field label="Linked risk (optional)" tip="The enterprise risk this finding relates to. Its appetite status is checked against the priority you give.">
                <select value={risk} onChange={(e) => setRisk(e.target.value)} className={selectCls} data-f="risk">
                  <option value="">None</option>
                  {deptRisks.map((r) => <option key={r.id} value={r.id}>{r.id} · {r.title}</option>)}
                </select>
              </Field>
              <Field label="Priority">
                <select value={priority} onChange={(e) => setPriority(e.target.value as ActionPriority | "")} className={selectCls} data-f="priority">
                  <option value="">Choose…</option>
                  {ACTION_PRIORITIES.map((p) => <option key={p}>{p}</option>)}
                </select>
              </Field>
            </div>
            {appetite && (
              <div data-appetite={appetite.above ? "above" : "within"}>
                <Note tone={appetite.priorityLow && priority ? "bad" : appetite.above ? "warn" : appetite.state.tone === "muted" ? "muted" : "ok"}>
                  {appetite.above
                    ? priority
                      ? appetite.message
                      : `Linked risk ${appetite.risk.id} is above appetite: consider High or Critical priority.`
                    : appetite.message}
                </Note>
              </div>
            )}
            <div className="grid sm:grid-cols-2 gap-3">
              <Field label="Standard clause (optional)">
                <input value={clause} onChange={(e) => setClause(e.target.value)} className={inputCls} placeholder="e.g. ISO 27001 · A.8.8" data-f="clause" />
              </Field>
              <Field label="Background (optional)">
                <input value={note} onChange={(e) => setNote(e.target.value)} className={inputCls} placeholder="What was found" data-f="note" />
              </Field>
            </div>
            {gaps.length > 0 && <p className="text-xs text-slate-400">Still needed: {gaps.join(", ")}.</p>}
          </Reveal>
        )}
      </div>

      <div className="mt-4"><FormError>{error}</FormError></div>
      <div className="flex justify-end gap-2 mt-4">
        <button type="button" onClick={onClose} className={ghostBtn}>Cancel</button>
        <button type="button" onClick={submit} disabled={!started} data-submit="raise" className={primaryBtn}><Plus size={14} /> Raise the action</button>
      </div>
    </div>
  );
};
