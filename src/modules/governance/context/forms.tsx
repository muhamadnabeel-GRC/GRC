"use client";
import { useState } from "react";
import type { ReactNode } from "react";
import { Trash2 } from "lucide-react";
import { DEPTS, SECTIONS } from "@/data/org";
import {
  ISSUE_THEMES, REQUIREMENT_KINDS, REVIEW_MONTHS, SIDES, SYSTEMS, SYSTEM_NAME, addMonths, nextItemId,
  type Command, type ContextContent, type ContextExclusion, type ContextIssue, type ContextParty, type ContextRequirement, type RequirementKind, type Side, type SystemTag,
} from "@/lib/orgContext";
import { RISK_CATEGORIES } from "@/lib/riskTaxonomy";
import { toast } from "@/lib/toast";
import { Dialog, Refusal, areaCls } from "@/modules/admin/parts";
import { Field, ghostBtn, inputCls, primaryBtn, selectCls } from "@/modules/erm/parts";
import { useOrgContext } from "@/store/orgContext";
import type { Risk } from "@/types/domain";

const toLines = (s: string) => s.split("\n");
const fromLines = (xs: string[]) => xs.join("\n");

/** Save a change to the draft wording. Returns the refusal, or nothing when it was saved. */
const saveContent = (content: ContextContent): string | undefined => {
  const res = useOrgContext.getState().command({ type: "edit", content });
  return res.ok ? undefined : res.error ?? "The change was refused.";
};

const Buttons = ({ onClose, onSave, label, onRemove }: { onClose: () => void; onSave: () => void; label: string; onRemove?: () => void }) => (
  <div className="flex items-center gap-2 mt-4">
    {onRemove && <button type="button" onClick={onRemove} className="text-sm text-rose-300 hover:underline inline-flex items-center gap-1.5"><Trash2 size={14} /> Remove</button>}
    <span className="flex-1" />
    <button type="button" onClick={onClose} className={ghostBtn}>Cancel</button>
    <button type="button" onClick={onSave} className={primaryBtn}>{label}</button>
  </div>
);

const ListArea = ({ label, value, onChange, rows = 4, hint = "One per line" }: { label: string; value: string; onChange: (v: string) => void; rows?: number; hint?: string }) => (
  <Field label={`${label} · ${hint.toLowerCase()}`}><textarea rows={rows} value={value} onChange={(e) => onChange(e.target.value)} className={areaCls} /></Field>
);

/** Shared shell: a form over the draft that shows the rule's refusal and closes once saved. */
const useSave = (onClose: () => void, done: string) => {
  const [error, setError] = useState("");
  const save = (content: ContextContent) => {
    const problem = saveContent(content);
    if (problem) return setError(problem);
    toast(done, "success");
    onClose();
  };
  return { error, setError, save };
};

export const MandateForm = ({ content, onClose }: { content: ContextContent; onClose: () => void }) => {
  const [mandate, setMandate] = useState(content.mandate);
  const [activities, setActivities] = useState(fromLines(content.activities));
  const [services, setServices] = useState(fromLines(content.services));
  const [sourceRef, setSourceRef] = useState(content.sourceRef);
  const { error, save } = useSave(onClose, "Mandate and core activities updated in the draft.");
  return (
    <Dialog wide title="Mandate and core activities" sub="Who the organization is, what it exists to do, and the services it provides." onClose={onClose}>
      <div className="space-y-3">
        <Field label="Mandate"><textarea rows={3} value={mandate} onChange={(e) => setMandate(e.target.value)} placeholder="What the organization was set up to do, and for whom" className={areaCls} /></Field>
        <div className="grid sm:grid-cols-2 gap-3">
          <ListArea label="Core activities" value={activities} onChange={setActivities} rows={6} />
          <ListArea label="Services" value={services} onChange={setServices} rows={6} />
        </div>
        <Field label="Source document, if this record was taken from one"><input value={sourceRef} onChange={(e) => setSourceRef(e.target.value)} placeholder="Title and reference of the signed document" className={inputCls} /></Field>
      </div>
      <Refusal>{error}</Refusal>
      <Buttons onClose={onClose} label="Save to the draft" onSave={() => save({ ...content, mandate, activities: toLines(activities), services: toLines(services), sourceRef })} />
    </Dialog>
  );
};

export const ScopeForm = ({ content, onClose }: { content: ContextContent; onClose: () => void }) => {
  const [locations, setLocations] = useState(fromLines(content.locations));
  const [departments, setDepartments] = useState(fromLines(content.departments));
  const [people, setPeople] = useState(content.people);
  const { error, save } = useSave(onClose, "Scope updated in the draft.");
  return (
    <Dialog wide title="What is in scope" sub="The locations, departments and people the three management systems cover." onClose={onClose}>
      <div className="space-y-3">
        <div className="grid sm:grid-cols-2 gap-3">
          <ListArea label="Locations" value={locations} onChange={setLocations} rows={5} />
          <ListArea label="Departments" value={departments} onChange={setDepartments} rows={5} />
        </div>
        <Field label="People"><textarea rows={2} value={people} onChange={(e) => setPeople(e.target.value)} placeholder="For example: all employees, and contractors working on the premises" className={areaCls} /></Field>
      </div>
      <Refusal>{error}</Refusal>
      <Buttons onClose={onClose} label="Save to the draft" onSave={() => save({ ...content, locations: toLines(locations), departments: toLines(departments), people })} />
    </Dialog>
  );
};

export const ExclusionForm = ({ content, item, onClose }: { content: ContextContent; item?: ContextExclusion; onClose: () => void }) => {
  const [what, setWhat] = useState(item?.what ?? "");
  const [why, setWhy] = useState(item?.why ?? "");
  const { error, setError, save } = useSave(onClose, item ? "Exclusion updated in the draft." : "Exclusion added to the draft.");
  const submit = () => {
    if (!what.trim() || !why.trim()) return setError("Say what is left out, and why. An exclusion without a reason does not stand up at audit.");
    const next: ContextExclusion = { id: item?.id ?? nextItemId("EX", content.exclusions.map((x) => x.id)), what, why };
    save({ ...content, exclusions: item ? content.exclusions.map((x) => (x.id === item.id ? next : x)) : [...content.exclusions, next] });
  };
  return (
    <Dialog title={item ? "Change an exclusion" : "Add an exclusion"} sub="Something deliberately left outside the scope, with the reason." onClose={onClose}>
      <div className="space-y-3">
        <Field label="What is left out"><input value={what} onChange={(e) => setWhat(e.target.value)} className={inputCls} /></Field>
        <Field label="Why it is left out"><textarea rows={3} value={why} onChange={(e) => setWhy(e.target.value)} className={areaCls} /></Field>
      </div>
      <Refusal>{error}</Refusal>
      <Buttons onClose={onClose} label="Save to the draft" onSave={submit} onRemove={item ? () => save({ ...content, exclusions: content.exclusions.filter((x) => x.id !== item.id) }) : undefined} />
    </Dialog>
  );
};

const SidePick = ({ value, onChange }: { value: Side; onChange: (s: Side) => void }) => (
  <Field label="Inside or outside the organization">
    <select value={value} onChange={(e) => onChange(e.target.value as Side)} className={selectCls}>{SIDES.map((s) => <option key={s}>{s}</option>)}</select>
  </Field>
);

export const PartyForm = ({ content, item, onClose }: { content: ContextContent; item?: ContextParty; onClose: () => void }) => {
  const [name, setName] = useState(item?.name ?? "");
  const [side, setSide] = useState<Side>(item?.side ?? "External");
  const [needs, setNeeds] = useState(fromLines(item?.needs ?? []));
  const { error, setError, save } = useSave(onClose, item ? "Interested party updated in the draft." : "Interested party added to the draft.");
  const submit = () => {
    if (!name.trim() || !needs.trim()) return setError("Name the party and give at least one need or expectation.");
    const next: ContextParty = { id: item?.id ?? nextItemId("IP", content.parties.map((x) => x.id)), name, side, needs: toLines(needs) };
    save({ ...content, parties: item ? content.parties.map((x) => (x.id === item.id ? next : x)) : [...content.parties, next] });
  };
  return (
    <Dialog title={item ? "Change an interested party" : "Add an interested party"} sub="Anyone who can affect, or is affected by, what the organization does." onClose={onClose}>
      <div className="space-y-3">
        <Field label="Who they are"><input value={name} onChange={(e) => setName(e.target.value)} placeholder="For example: Employees, Regulators, Suppliers" className={inputCls} /></Field>
        <SidePick value={side} onChange={setSide} />
        <ListArea label="What they need and expect" value={needs} onChange={setNeeds} rows={5} />
      </div>
      <Refusal>{error}</Refusal>
      <Buttons onClose={onClose} label="Save to the draft" onSave={submit} onRemove={item ? () => save({ ...content, parties: content.parties.filter((x) => x.id !== item.id) }) : undefined} />
    </Dialog>
  );
};

export const IssueForm = ({ content, item, onClose }: { content: ContextContent; item?: ContextIssue; onClose: () => void }) => {
  const [text, setText] = useState(item?.text ?? "");
  const [side, setSide] = useState<Side>(item?.side ?? "Internal");
  const [theme, setTheme] = useState(item?.theme ?? ISSUE_THEMES[0]);
  const [systems, setSystems] = useState<SystemTag[]>(item?.systems ?? ["ERM"]);
  const { error, setError, save } = useSave(onClose, item ? "Issue updated in the draft." : "Issue added to the draft.");
  const submit = () => {
    if (!text.trim()) return setError("Describe the issue in a sentence.");
    if (!systems.length) return setError("Choose at least one management system the issue bears on.");
    const next: ContextIssue = { id: item?.id ?? nextItemId("IS", content.issues.map((x) => x.id)), text, side, theme, systems };
    save({ ...content, issues: item ? content.issues.map((x) => (x.id === item.id ? next : x)) : [...content.issues, next] });
  };
  return (
    <Dialog title={item ? `Change issue ${item.id}` : "Add an issue"} sub="Something inside or outside the organization that could help or hinder what it is trying to achieve." onClose={onClose}>
      <div className="space-y-3">
        <Field label="The issue"><textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} className={areaCls} /></Field>
        <div className="grid sm:grid-cols-2 gap-3">
          <SidePick value={side} onChange={setSide} />
          <Field label="Subject"><select value={theme} onChange={(e) => setTheme(e.target.value)} className={selectCls}>{ISSUE_THEMES.map((t) => <option key={t}>{t}</option>)}</select></Field>
        </div>
        <fieldset>
          <legend className="text-xs font-medium text-slate-400">Which management systems it bears on</legend>
          <div className="flex flex-wrap gap-2 mt-1.5">
            {SYSTEMS.map((s) => (
              <label key={s} className="inline-flex items-center gap-2 rounded-xl border border-slate-700 px-3 py-1.5 text-sm text-slate-200 cursor-pointer">
                <input type="checkbox" checked={systems.includes(s)} onChange={() => setSystems(systems.includes(s) ? systems.filter((x) => x !== s) : [...systems, s])} />
                {SYSTEM_NAME[s]}
              </label>
            ))}
          </div>
        </fieldset>
      </div>
      <Refusal>{error}</Refusal>
      <Buttons onClose={onClose} label="Save to the draft" onSave={submit} onRemove={item ? () => save({ ...content, issues: content.issues.filter((x) => x.id !== item.id) }) : undefined} />
    </Dialog>
  );
};

export const RequirementForm = ({ content, item, onClose }: { content: ContextContent; item?: ContextRequirement; onClose: () => void }) => {
  const [name, setName] = useState(item?.name ?? "");
  const [kind, setKind] = useState<RequirementKind>(item?.kind ?? "Regulation");
  const [applies, setApplies] = useState(item?.applies ?? "");
  const [owner, setOwner] = useState(item?.owner ?? "");
  const { error, setError, save } = useSave(onClose, item ? "Requirement updated in the draft." : "Requirement added to the draft.");
  const submit = () => {
    if (!name.trim() || !applies.trim()) return setError("Name the requirement and say what it applies to.");
    const next: ContextRequirement = { id: item?.id ?? nextItemId("RQ", content.requirements.map((x) => x.id)), name, kind, applies, owner };
    save({ ...content, requirements: item ? content.requirements.map((x) => (x.id === item.id ? next : x)) : [...content.requirements, next] });
  };
  return (
    <Dialog title={item ? "Change a requirement" : "Add a requirement"} sub="A law, regulation, standard or contract the organization must meet." onClose={onClose}>
      <div className="space-y-3">
        <Field label="Name"><input value={name} onChange={(e) => setName(e.target.value)} className={inputCls} /></Field>
        <div className="grid sm:grid-cols-2 gap-3">
          <Field label="Kind"><select value={kind} onChange={(e) => setKind(e.target.value as RequirementKind)} className={selectCls}>{REQUIREMENT_KINDS.map((k) => <option key={k}>{k}</option>)}</select></Field>
          <Field label="Who looks after it"><input value={owner} onChange={(e) => setOwner(e.target.value)} placeholder="A department or role" className={inputCls} /></Field>
        </div>
        <Field label="What it applies to"><textarea rows={2} value={applies} onChange={(e) => setApplies(e.target.value)} className={areaCls} /></Field>
      </div>
      <Refusal>{error}</Refusal>
      <Buttons onClose={onClose} label="Save to the draft" onSave={submit} onRemove={item ? () => save({ ...content, requirements: content.requirements.filter((x) => x.id !== item.id) }) : undefined} />
    </Dialog>
  );
};

export const AttitudeForm = ({ content, onClose }: { content: ContextContent; onClose: () => void }) => {
  const [text, setText] = useState(content.riskAttitude);
  const { error, save } = useSave(onClose, "Attitude to risk updated in the draft.");
  return (
    <Dialog title="Attitude to risk" sub="How the organization regards risk, in a sentence or two. The appetite limit itself is set in Administration and shown beside this." onClose={onClose}>
      <Field label="Attitude to risk"><textarea rows={4} value={text} onChange={(e) => setText(e.target.value)} className={areaCls} /></Field>
      <Refusal>{error}</Refusal>
      <Buttons onClose={onClose} label="Save to the draft" onSave={() => save({ ...content, riskAttitude: text })} />
    </Dialog>
  );
};

/* ─────────────────────────── Steps on the record itself ─────────────────────────── */

/** One step that needs a reason or a note before it is taken. */
export const ReasonStep = ({ title, sub, label, placeholder, button, done, command, onClose, children }: {
  title: string; sub: string; label: string; placeholder?: string; button: string; done: string; command: (text: string) => Command; onClose: () => void; children?: ReactNode;
}) => {
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const go = () => {
    const res = useOrgContext.getState().command(command(text));
    if (!res.ok) return setError(res.error ?? "The step was refused.");
    toast(done, "success");
    onClose();
  };
  return (
    <Dialog title={title} sub={sub} onClose={onClose}>
      {children}
      <Field label={label}><textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder={placeholder} className={areaCls} /></Field>
      <Refusal>{error}</Refusal>
      <Buttons onClose={onClose} label={button} onSave={go} />
    </Dialog>
  );
};

export const ApproveStep = ({ version, today, onClose }: { version: number; today: string; onClose: () => void }) => {
  const latest = addMonths(today, REVIEW_MONTHS);
  const [reviewDue, setReviewDue] = useState(latest);
  const [error, setError] = useState("");
  const go = () => {
    const res = useOrgContext.getState().command({ type: "approve", reviewDue });
    if (!res.ok) return setError(res.error ?? "The approval was refused.");
    toast(`Version ${version} approved and now in force. Next review due ${reviewDue}.`, "success");
    onClose();
  };
  return (
    <Dialog title={`Approve version ${version}`} sub="Once approved, this wording is in force and the earlier version is kept in the version list." onClose={onClose}>
      <Field label={`Next review, no later than ${latest}`}><input type="date" min={today} max={latest} value={reviewDue} onChange={(e) => setReviewDue(e.target.value)} className={inputCls} /></Field>
      <Refusal>{error}</Refusal>
      <Buttons onClose={onClose} label="Approve" onSave={go} />
    </Dialog>
  );
};

export const LinkRiskStep = ({ issue, risks, linked, onClose }: { issue: ContextIssue; risks: Risk[]; linked: string[]; onClose: () => void }) => {
  const choices = risks.filter((r) => !linked.includes(r.id));
  const [riskId, setRiskId] = useState("");
  const [error, setError] = useState("");
  const go = () => {
    if (!riskId) return setError("Choose the risk that answers this issue.");
    const res = useOrgContext.getState().command({ type: "link", issueId: issue.id, riskId });
    if (!res.ok) return setError(res.error ?? "The link was refused.");
    toast(`${riskId} linked to issue ${issue.id}.`, "success");
    onClose();
  };
  return (
    <Dialog title={`Link a risk to issue ${issue.id}`} sub={issue.text} onClose={onClose}>
      <Field label="Risk in the register">
        <select value={riskId} onChange={(e) => setRiskId(e.target.value)} className={selectCls}>
          <option value="">Choose a risk</option>
          {choices.map((r) => <option key={r.id} value={r.id}>{r.id} · {r.title} ({r.dept})</option>)}
        </select>
      </Field>
      <Refusal>{error}</Refusal>
      <Buttons onClose={onClose} label="Link the risk" onSave={go} />
    </Dialog>
  );
};

export const RaiseRiskStep = ({ issue, onClose }: { issue: ContextIssue; onClose: () => void }) => {
  const [title, setTitle] = useState("");
  const [cause, setCause] = useState(issue.text.replace(/\.$/, ""));
  const [event, setEvent] = useState("");
  const [impact, setImpact] = useState("");
  const [dept, setDept] = useState(DEPTS[0]);
  const [category, setCategory] = useState<string>(RISK_CATEGORIES[0]);
  const [error, setError] = useState("");
  const go = () => {
    if (!title.trim() || !event.trim() || !impact.trim()) return setError("Give the risk a title, and say what could happen and what it would lead to.");
    const res = useOrgContext.getState().raiseRisk(issue.id, { title, cause, event, impact, dept, section: SECTIONS[dept]?.[0] ?? dept, category, tier: 2 });
    if (!res.ok) return setError(res.error ?? "The risk could not be drafted.");
    toast(`${res.id} drafted and linked to issue ${issue.id}. It enters the register once it is approved.`, "success");
    onClose();
  };
  return (
    <Dialog wide title={`Raise a draft risk for issue ${issue.id}`} sub="The risk starts as a draft owned by a department. It follows the usual path: assessment, then approval into the register." onClose={onClose}>
      <div className="space-y-3">
        <Field label="Risk title"><input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="A few words that name the risk" className={inputCls} /></Field>
        <Field label="Because (the cause, taken from the issue)"><textarea rows={2} value={cause} onChange={(e) => setCause(e.target.value)} className={areaCls} /></Field>
        <div className="grid sm:grid-cols-2 gap-3">
          <Field label="What may happen"><textarea rows={2} value={event} onChange={(e) => setEvent(e.target.value)} className={areaCls} /></Field>
          <Field label="Resulting in"><textarea rows={2} value={impact} onChange={(e) => setImpact(e.target.value)} className={areaCls} /></Field>
        </div>
        <div className="grid sm:grid-cols-2 gap-3">
          <Field label="Department that will own it"><select value={dept} onChange={(e) => setDept(e.target.value)} className={selectCls}>{DEPTS.map((d) => <option key={d}>{d}</option>)}</select></Field>
          <Field label="Category"><select value={category} onChange={(e) => setCategory(e.target.value)} className={selectCls}>{RISK_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></Field>
        </div>
      </div>
      <Refusal>{error}</Refusal>
      <Buttons onClose={onClose} label="Draft the risk" onSave={go} />
    </Dialog>
  );
};
