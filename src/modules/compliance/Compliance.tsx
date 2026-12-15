"use client";
import { useState } from "react";
import { ArrowRight, BookOpen, ChevronRight, ClipboardCheck, ListChecks, Wrench, X } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { CardBand } from "@/components/ui/CardBand";
import { InfoTip, MoreInfo } from "@/components/ui/InfoTip";
import { Reveal } from "@/components/ui/Reveal";
import { SectionTitle } from "@/components/ui/SectionTitle";
import { SidePanelSurface } from "@/components/ui/SidePanel";
import { ChangeHistory } from "@/components/workflow/ChangeHistory";
import { STANDARDS } from "@/data/constants";
import { PRIORITIES, canAssess, isAssessed, type ActionInput, type AssessInput } from "@/lib/assurance";
import { CLAUSE_STATUSES, clauseKey, currentStatus, isGap, notApplicableCount, standardCompliance, type RequirementState } from "@/lib/compliance";
import { addMonths } from "@/lib/settings";
import { toast } from "@/lib/toast";
import { ReadOnlyNote, Refusal, SampleTag, areaCls } from "@/modules/admin/parts";
import { Fact, Field, ghostBtn, inputCls, primaryBtn, selectCls } from "@/modules/erm/parts";
import { useAssurance } from "@/store/assurance";
import { useGrc } from "@/store/grc";
import { REQUIREMENT_COLORS } from "@/styles/theme";
import type { ActionPriority, ClauseAssessment, ClauseStatus, CorrectiveAction, Navigate, Standard, StandardClause } from "@/types/domain";

const STATE_OF: Record<Exclude<ClauseStatus, "Not applicable">, RequirementState> = { Met: "met", "Partly met": "partly", "Not met": "notMet" };
const BAR: RequirementState[] = ["met", "partly", "notMet"];

const StatusChip = ({ status }: { status: ClauseStatus }) => {
  if (status === "Not applicable") return <span className="text-xs rounded-full px-2 py-0.5 font-medium whitespace-nowrap bg-inset-2 text-slate-400">Not applicable</span>;
  const c = REQUIREMENT_COLORS[STATE_OF[status]];
  return <span className="text-xs rounded-full px-2 py-0.5 font-medium whitespace-nowrap" style={{ background: c.bg, color: c.text }}>{status}</span>;
};

const day = (iso: string) => iso.slice(0, 10);

/** The corrective action linked to a requirement, as it stands in the action register now. */
const LinkedAction = ({ id, actions }: { id: string; actions: CorrectiveAction[] }) => {
  const a = actions.find((x) => x.id === id);
  return (
    <span className="inline-flex items-center gap-1.5 text-xs whitespace-nowrap" data-linked-action={id}>
      <span className="font-mono font-semibold text-slate-100">{id}</span>
      <span className="rounded-full px-2 py-0.5 bg-inset-2 text-slate-300">{a ? a.status : "no longer in the register"}</span>
    </span>
  );
};

/* ─────────────────────────── One requirement, opened ─────────────────────────── */

interface DetailProps {
  standard: Standard;
  clause: StandardClause;
  record: ClauseAssessment | undefined;
  actions: CorrectiveAction[];
  canEdit: boolean;
  today: string;
  navigate?: Navigate;
  onClose: () => void;
}

const ClauseDetail = ({ standard, clause, record, actions, canEdit, today, navigate, onClose }: DetailProps) => {
  const status = currentStatus(standard.id, clause, record ? { [clauseKey(standard.id, clause.ref)]: record } : undefined);
  const assessed = isAssessed(record);
  const linked = record?.actionId ? actions.find((x) => x.id === record.actionId) : undefined;
  const linkedOpen = !!record?.actionId && !!linked && !["closed", "cancelled"].includes(String(linked.status).toLowerCase());
  const nextReview = record?.nextReview || clause.next;

  const [mode, setMode] = useState<"view" | "assess" | "action">("view");
  const [error, setError] = useState("");
  const [form, setForm] = useState<AssessInput>({ status, evidenceRef: record?.evidenceRef ?? "", note: "", nextReview: nextReview >= today ? nextReview : addMonths(today, 6) });
  const [act, setAct] = useState<ActionInput>({ desc: `Close the gap: ${clause.req}`, owner: "", target: addMonths(today, 3), priority: status === "Not met" ? "High" : "Medium" });

  const open = (m: "assess" | "action") => { setError(""); setMode(m); };
  const changed = form.status !== status;
  const needsEvidence = form.status === "Met" || form.status === "Partly met";

  const saveAssessment = () => {
    const res = useAssurance.getState().assess(standard.id, clause.ref, form);
    if (!res.ok) return setError(res.error ?? "The assessment was refused.");
    toast(`${standard.name} · ${clause.ref} recorded as ${form.status.toLowerCase()}. The percentages are updated.`, "success");
    setForm((f) => ({ ...f, note: "" }));
    setMode("view");
  };
  const raise = () => {
    const res = useAssurance.getState().raiseGapAction(standard.id, clause.ref, act);
    if (!res.ok) return setError(res.error ?? "The action was refused.");
    toast(`Corrective action ${res.id} raised. It is now in Corrective Actions, with the Risk Specialist to verify once the owner gives evidence.`, "success");
    setMode("view");
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end" onClick={onClose}>
      <div className="absolute inset-0 bg-[rgba(27,34,54,0.34)] backdrop-blur-[3px]" />
      <SidePanelSurface width="max-w-xl" className="bg-white p-6 overflow-y-auto">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs text-slate-400">{standard.name} · clause <span className="font-mono">{clause.ref}</span></div>
            <h3 className="text-lg font-semibold text-slate-50 leading-snug mt-0.5">{clause.req}</h3>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="text-slate-400 hover:text-slate-200 flex-shrink-0"><X size={18} /></button>
        </div>

        <div className="flex flex-wrap items-center gap-2 mt-3">
          <StatusChip status={status} />
          {record?.sample && <SampleTag />}
          {!assessed && <span className="text-xs text-slate-400">Opening status from the sample data. Not assessed in this system yet.</span>}
        </div>

        <div className="grid sm:grid-cols-2 gap-2 mt-4">
          <Fact label="Evidence reference">{record?.evidenceRef || <span className="text-slate-400">None recorded</span>}</Fact>
          <Fact label="Next review">
            {nextReview || "Not set"}
            {assessed && status !== "Not applicable" && nextReview && nextReview < today && <span className="ml-1.5 text-xs font-medium text-rose-300">review overdue</span>}
            {!assessed && <span className="ml-1.5 text-xs text-slate-500">sample date</span>}
          </Fact>
          <Fact label="Assessed by">{assessed ? `${record.assessedBy} on ${day(record.assessedAt)}` : <span className="text-slate-400">Nobody yet</span>}</Fact>
          <Fact label="Responsible role">{clause.role}</Fact>
          {record?.note && <Fact label="Note" wide>{record.note}</Fact>}
          <Fact label="Where it is managed (sample mapping)" wide>{clause.linked}</Fact>
        </div>

        {/* The gap and its corrective action */}
        {isGap(status) && (
          <div className="mt-4 rounded-xl border border-line px-4 py-3" data-gap-action>
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-100"><Wrench size={14} className="text-amber-300" /> Corrective action for this gap</div>
            {record?.actionId ? (
              <div className="mt-2 text-sm text-slate-300">
                <LinkedAction id={record.actionId} actions={actions} />
                {linked && <div className="text-xs text-slate-400 mt-1.5">{linked.desc} · owner {linked.owner} · target {linked.target || "not set"}</div>}
                {linkedOpen && <div className="text-xs text-slate-400 mt-1.5">A second action cannot be raised while this one is open.</div>}
                {navigate && <button type="button" onClick={() => navigate({ module: "Corrective Actions" })} className="mt-2 text-xs font-semibold text-teal-300 hover:underline inline-flex items-center gap-1">Open Corrective Actions <ArrowRight size={12} /></button>}
              </div>
            ) : (
              <p className="text-sm text-slate-400 mt-1">None raised yet. A gap does not raise an action by itself.</p>
            )}
            {!linkedOpen && mode === "view" && (canEdit
              ? <button type="button" onClick={() => open("action")} className={`${primaryBtn} mt-3`} data-raise-action><Wrench size={14} /> Raise corrective action</button>
              : <p className="text-xs text-slate-500 mt-2">Only the Risk Specialist can raise the corrective action.</p>)}
            {mode === "action" && (
              <Reveal className="mt-3 space-y-3">
                <Field label="What has to be done"><textarea rows={2} value={act.desc} onChange={(e) => setAct({ ...act, desc: e.target.value })} className={areaCls} /></Field>
                <div className="grid sm:grid-cols-3 gap-3">
                  <Field label="Owner" className="sm:col-span-1"><input value={act.owner} onChange={(e) => setAct({ ...act, owner: e.target.value })} placeholder="Name" className={inputCls} /></Field>
                  <Field label="Target date"><input type="date" min={today} value={act.target} onChange={(e) => setAct({ ...act, target: e.target.value })} className={inputCls} /></Field>
                  <Field label="Priority"><select value={act.priority} onChange={(e) => setAct({ ...act, priority: e.target.value as ActionPriority })} className={selectCls}>{PRIORITIES.map((p) => <option key={p}>{p}</option>)}</select></Field>
                </div>
                <p className="text-xs text-slate-500">The action is added to Corrective Actions with “{standard.name} · {clause.ref}” as its reference. The owner gives closure evidence there and the Risk Specialist verifies it.</p>
                <Refusal>{error}</Refusal>
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => setMode("view")} className={ghostBtn}>Cancel</button>
                  <button type="button" onClick={raise} className={primaryBtn}>Raise the action</button>
                </div>
              </Reveal>
            )}
          </div>
        )}

        {/* Assessing */}
        <div className="mt-4">
          {mode === "view" && (canEdit
            ? <button type="button" onClick={() => open("assess")} className={ghostBtn} data-assess><ClipboardCheck size={14} /> {assessed ? "Reassess this requirement" : "Assess this requirement"}</button>
            : <ReadOnlyNote>Only the Risk Specialist can assess a requirement. You can read the status, the evidence and the history.</ReadOnlyNote>)}
          {mode === "assess" && (
            <Reveal className="rounded-xl border border-line px-4 py-3 space-y-3">
              <div className="text-sm font-semibold text-slate-100">{assessed ? "Reassess this requirement" : "Assess this requirement"}</div>
              <div role="radiogroup" aria-label="Status" className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {CLAUSE_STATUSES.map((s) => (
                  <button key={s} type="button" role="radio" aria-checked={form.status === s} onClick={() => setForm({ ...form, status: s })}
                    className={`rounded-xl border px-2 py-2 text-sm transition-colors ${form.status === s ? "border-teal-600 bg-teal-900 text-teal-200 font-semibold" : "border-slate-700 text-slate-300 hover:border-teal-400"}`}>{s}</button>
                ))}
              </div>
              {form.status !== "Not applicable" && (
                <Field label={needsEvidence ? "Evidence reference (required)" : "Evidence reference (optional)"} tip="Where the evidence can be found: a document title and version, a record number or a folder. The file itself is not stored here.">
                  <input value={form.evidenceRef} onChange={(e) => setForm({ ...form, evidenceRef: e.target.value })} placeholder="For example: Exercise report, version 2, quality records" className={inputCls} />
                </Field>
              )}
              <Field label={changed ? `Note (required: the status changes from ${status} to ${form.status})` : form.status === "Not applicable" ? "Note (required: why it does not apply)" : "Note (optional)"}>
                <textarea rows={2} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} className={areaCls} />
              </Field>
              {form.status !== "Not applicable" && (
                <Field label="Next review date"><input type="date" min={today} value={form.nextReview} onChange={(e) => setForm({ ...form, nextReview: e.target.value })} className={`${inputCls} max-w-[12rem]`} /></Field>
              )}
              <Refusal>{error}</Refusal>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setMode("view")} className={ghostBtn}>Cancel</button>
                <button type="button" onClick={saveAssessment} className={primaryBtn}>Save the assessment</button>
              </div>
            </Reveal>
          )}
        </div>

        <div className="mt-6">
          <div className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-2">Change history</div>
          <ChangeHistory entries={record?.history ?? []} empty="Nothing recorded yet. The history starts with the first assessment." />
        </div>
      </SidePanelSurface>
    </div>
  );
};

/* ════════════════════════ COMPLIANCE MODULE ════════════════════════ */
export const Compliance = ({ navigate }: { navigate?: Navigate }) => {
  const assessments = useAssurance((s) => s.assessments);
  const actions = useGrc((s) => s.actions);
  const user = useGrc((s) => s.user);
  const canEdit = canAssess(user);
  const today = new Date().toISOString().slice(0, 10);
  const [std, setStd] = useState(STANDARDS[0].id);
  const [openRef, setOpenRef] = useState<string | null>(null);
  const cur = STANDARDS.find((s) => s.id === std) ?? STANDARDS[0];
  const openClause = cur.clauses.find((c) => c.ref === openRef);
  const gaps = cur.clauses.filter((c) => isGap(currentStatus(cur.id, c, assessments)));
  const gapsWithoutAction = gaps.filter((c) => !assessments[clauseKey(cur.id, c.ref)]?.actionId).length;

  return (
    <div>
      <SectionTitle icon={BookOpen} title="Compliance Mapping" sub="Each requirement of a standard is assessed against its evidence. A gap can be turned into a corrective action, and the percentages follow the assessments." />
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 mb-3">
        <p className="text-xs text-slate-400 flex items-center gap-1.5">Met counts in full, partly met counts half, not met counts nothing. <InfoTip k="compliancePct" /></p>
        <MoreInfo label="Where the statuses come from">Each requirement starts with an opening status loaded with the sample data. When the Risk Specialist assesses it, the assessment replaces the opening status here, on the dashboard and in the reports. A requirement assessed as not applicable is left out of the percentage.</MoreInfo>
      </div>
      {!canEdit && <div className="mb-4"><ReadOnlyNote>You can read the assessments. Only the Risk Specialist can assess a requirement or raise the corrective action for a gap.</ReadOnlyNote></div>}

      <div className="grid md:grid-cols-4 gap-3 mb-5">
        {STANDARDS.map((s) => {
          const c = standardCompliance(s, assessments);
          const na = notApplicableCount(s, assessments);
          const done = s.clauses.filter((x) => isAssessed(assessments[clauseKey(s.id, x.ref)])).length;
          return (
            <Card key={s.id} className={`p-4 ${std === s.id ? "border-teal-600 ring-1 ring-teal-600" : ""}`} onClick={() => { setStd(s.id); setOpenRef(null); }}>
              <div data-standard={s.id} data-pct={c.pct}>
                <div className="flex justify-between items-start gap-2"><div className="font-semibold text-slate-100">{s.name}</div><span className="text-lg font-semibold text-slate-50 tabular-nums">{c.pct}%</span></div>
                <div className="text-xs text-slate-400">{s.scope}</div>
                <div className="flex h-1.5 gap-[2px] mt-2.5">
                  {BAR.filter((k) => c[k] > 0).map((k) => <span key={k} className="h-full rounded-full" style={{ flexGrow: c[k], flexBasis: 0, background: REQUIREMENT_COLORS[k].fill }} />)}
                </div>
                <div className="text-[11px] text-slate-500 mt-1.5">{c.met} met · {c.partly} partly met · {c.notMet} not met{na > 0 ? ` · ${na} not applicable` : ""}</div>
                <div className="text-[11px] text-slate-500 mt-0.5">{done} of {s.clauses.length} requirements assessed here</div>
              </div>
            </Card>
          );
        })}
      </div>

      <Card className="overflow-hidden">
        <CardBand pad={0} flush icon={ListChecks} tone="teal" title={<>Requirements of {cur.name}</>}
          hint={gaps.length ? `${gaps.length} ${gaps.length === 1 ? "requirement is" : "requirements are"} partly met or not met; ${gapsWithoutAction} of them ${gapsWithoutAction === 1 ? "has" : "have"} no corrective action. Open a requirement to assess it.` : "Every requirement that applies is met. Open a requirement to assess it."}
          count={cur.clauses.length} />
        <div className="overflow-x-auto">
          <table className="w-full text-sm" data-clause-table>
            <thead><tr className="text-left text-xs text-slate-400 uppercase tracking-wide">{["Clause", "Requirement", "Status", "Evidence reference", "Assessed", "Next review", "Corrective action", ""].map((h, i) => <th key={i} className="px-4 py-3 font-medium whitespace-nowrap">{h}</th>)}</tr></thead>
            <tbody>
              {cur.clauses.map((c) => {
                const rec = assessments[clauseKey(cur.id, c.ref)];
                const status = currentStatus(cur.id, c, assessments);
                const next = rec?.nextReview || c.next;
                // Only a date set by an assessment is flagged: the opening dates are sample data.
                const late = isAssessed(rec) && status !== "Not applicable" && !!next && next < today;
                return (
                  <tr key={c.ref} data-clause={c.ref} tabIndex={0} onClick={() => setOpenRef(c.ref)} onKeyDown={(e) => { if (e.key === "Enter") setOpenRef(c.ref); }}
                    className="border-t border-slate-700 cursor-pointer hover:bg-inset focus:bg-inset focus:outline-none">
                    <td className="px-4 py-3 font-mono text-xs text-slate-500">{c.ref}</td>
                    <td className="px-4 py-3 max-w-xs"><div className="text-slate-100">{c.req}</div><div className="text-xs text-slate-500 mt-0.5">{c.role}</div></td>
                    <td className="px-4 py-3"><StatusChip status={status} /></td>
                    <td className="px-4 py-3 text-xs text-slate-300 max-w-[14rem]">{rec?.evidenceRef || <span className="text-slate-500">None recorded</span>}</td>
                    <td className="px-4 py-3 text-xs text-slate-400 whitespace-nowrap">{isAssessed(rec) ? <>{day(rec.assessedAt)}<div className="text-slate-500">{rec.assessedBy}</div></> : <span className="text-slate-500">Not yet: opening status</span>}</td>
                    <td className="px-4 py-3 text-xs whitespace-nowrap"><span className={late ? "text-rose-300 font-medium" : "text-slate-400"}>{next || "Not set"}{late ? " · overdue" : ""}</span></td>
                    <td className="px-4 py-3">{rec?.actionId ? <LinkedAction id={rec.actionId} actions={actions} /> : isGap(status) ? <span className="text-xs text-amber-300">None raised</span> : <span className="text-xs text-slate-500">Not needed</span>}</td>
                    <td className="px-3 py-3 text-slate-500"><ChevronRight size={15} aria-hidden="true" /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="px-4 py-3 text-xs text-slate-400 border-t border-slate-700">
          A gap does not raise a corrective action by itself. Open a requirement that is partly met or not met and choose Raise corrective action: the action is added to Corrective Actions with the clause as its reference, and its number stays on the requirement so it cannot be raised twice. The four standards and their clauses are fixed in this prototype.
        </div>
      </Card>

      {openClause && (
        <ClauseDetail key={`${cur.id}:${openClause.ref}`} standard={cur} clause={openClause} record={assessments[clauseKey(cur.id, openClause.ref)]} actions={actions}
          canEdit={canEdit} today={today} navigate={navigate} onClose={() => setOpenRef(null)} />
      )}
    </div>
  );
};
