"use client";
import { useRef, useState, type ReactNode } from "react";
import { ArrowRight, CheckCircle2, Lock, Paperclip, PhoneCall, Save, Send, X } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { NextHint, Reveal, StartHere } from "@/components/ui/Reveal";
import { DEPTS } from "@/data/org";
import {
  EMERGENCY_GUIDANCE, EVIDENCE_MAX_KB, EVIDENCE_TYPES, HSE_EVENT_TYPES, IMPACT_RATINGS, PRIORITIES, RISK_OUTCOMES, SEVERITIES, STREAMS,
  AFTER_SUBMIT, blankIncident, evidenceProblem, hseFields, reportProblems, responsibleTeam, streamLabel, suggestPriority, waitingFor,
} from "@/lib/incidents";
import { RISK_CATEGORIES } from "@/lib/riskTaxonomy";
import { toast } from "@/lib/toast";
import { useGrc } from "@/store/grc";
import type { Amount, ImpactRating, IncidentEvent, IncidentSeverity, IncidentStream, ResponsePriority, YesNoUnknown } from "@/types/incident";
import { Choice, Field, STREAM_COLOR, StreamChip, StreamIcon, ghostBtn, inputCls, nowLocal, primaryBtn, selectCls, when } from "./ui";

const SEVERITY_HELP: Record<IncidentSeverity, string> = {
  Low: "Minor. Handled within the normal working day.",
  Medium: "A noticeable effect on a service, on people or on cost.",
  High: "Serious harm, loss or disruption.",
  Critical: "A threat to life, or to a critical service.",
};

/** Which answers belong to which step, so each step can check its own. */
const STEP_FIELDS: Record<number, string[]> = {
  1: ["title", "narrative", "dept", "location"],
  2: ["occurred", "discovered"],
  3: ["severity", "priority"],
  4: ["outcomeType", "category", "affectedActivity", "impact", "relevance", "riskLink", "eventType", "personsAffected", "injurySummary", "firstAid"],
  5: ["immediateAction", "reporterMobile"],
};
const LAST = 5;
let draftSeq = 0;
/** A private id for a new draft. The public reference is issued only on submission. */
const draftId = () => `INCD-${Date.now().toString(36)}${draftSeq++}`;
const emailFor = (name: string) => `${name.toLowerCase().replace(/[^a-z]+/g, ".")}@demo-organization.example`;

const StepCard = ({ n, title, sub, children }: { n: number; title: string; sub?: string; children: ReactNode }) => (
  <Card className="p-5">
    <div className="flex items-start gap-3 mb-4">
      <span className="w-7 h-7 rounded-full bg-teal-900 text-teal-300 text-sm font-semibold flex items-center justify-center flex-shrink-0">{n}</span>
      <div>
        <h3 className="text-sm font-semibold text-slate-100">{title}</h3>
        {sub && <p className="text-xs text-slate-400 mt-0.5">{sub}</p>}
      </div>
    </div>
    {children}
  </Card>
);

const AmountField = ({ label, hint, value, onChange }: { label: string; hint: string; value: Amount; onChange: (a: Amount) => void }) => (
  <Field label={label} hint={hint}>
    <div className="flex gap-2">
      <select className={`${selectCls} max-w-[11rem]`} value={value.kind} onChange={(e) => onChange({ kind: e.target.value as Amount["kind"], value: e.target.value === "Unknown" ? undefined : value.value })}>
        <option value="Unknown">Not known yet</option>
        <option value="Estimated">Estimated amount</option>
        <option value="Known">Confirmed amount</option>
      </select>
      {value.kind !== "Unknown" && (
        <input type="number" min={0} className={inputCls} placeholder="Amount in AED" aria-label={`${label} in AED`} value={value.value ?? ""} onChange={(e) => onChange({ ...value, value: e.target.value === "" ? undefined : Number(e.target.value) })} />
      )}
    </div>
  </Field>
);

interface Props {
  /** A draft or a returned report to continue. Null starts a new report. */
  editId: string | null;
  /** Leave the report being edited and start with an empty form. */
  startNew: () => void;
  /** Open a submitted report. */
  openCase: (id: string) => void;
  showMyReports: () => void;
}

export const ReportForm = ({ editId, startNew, openCase, showMyReports }: Props) => {
  const user = useGrc((s) => s.user);
  const incidents = useGrc((s) => s.incidents);
  const risks = useGrc((s) => s.risks);
  const saveIncident = useGrc((s) => s.saveIncident);
  const incidentCommand = useGrc((s) => s.incidentCommand);

  const [inc, setInc] = useState<IncidentEvent | null>(() => (editId ? (incidents.find((x) => x.id === editId) ?? null) : null));
  const [step, setStep] = useState(editId ? LAST : 1);
  const [checked, setChecked] = useState<number[]>(() => (editId && inc?.status === "Returned" ? [1, 2, 3, 4, 5] : []));
  const [newRisk, setNewRisk] = useState(() => !!inc && !inc.risk.riskId && !!inc.risk.proposedRisk);
  const [receiptId, setReceiptId] = useState<string | null>(null);
  const [maxAt] = useState(nowLocal);
  const fileRef = useRef<HTMLInputElement>(null);

  /* ── Receipt ── */
  const receipt = receiptId ? incidents.find((x) => x.id === receiptId) : null;
  if (receipt) {
    return (
      <Reveal className="max-w-3xl">
        <Card className="p-6">
          <div className="flex items-start gap-3">
            <CheckCircle2 size={26} style={{ color: "#5a9079" }} className="flex-shrink-0 mt-0.5" />
            <div className="min-w-0">
              <h3 className="text-base font-semibold text-slate-100">Your report was received</h3>
              <p className="text-sm text-slate-400 mt-0.5">Keep this reference. It stays the same until the case is closed.</p>
            </div>
          </div>
          <div className="mt-4 rounded-2xl bg-inset border border-line p-4 grid sm:grid-cols-3 gap-4" data-receipt>
            <div>
              <div className="text-xs text-slate-500">Reference</div>
              <div className="text-xl font-semibold text-slate-100 font-mono" data-receipt-ref>{receipt.ref}</div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Type of incident</div>
              <div className="mt-1"><StreamChip stream={receipt.stream} /></div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Handled by</div>
              <div className="text-sm font-medium text-slate-100 mt-1">{responsibleTeam(receipt.stream)}</div>
            </div>
          </div>
          <div className="mt-4">
            <div className="text-xs font-semibold text-slate-300 uppercase tracking-wide">What happens next</div>
            <p className="text-sm text-slate-200 mt-1">This report is now waiting for: {waitingFor(receipt)}</p>
            <p className="text-xs text-slate-500 mt-2">
              Alerts recorded: {receipt.notifications.map((x) => `${x.event} → ${x.to}`).join(" · ")}. In this demo alerts are recorded on the case, not actually sent.
            </p>
          </div>
          <div className="mt-5 flex flex-wrap gap-2">
            <button type="button" className={primaryBtn} onClick={() => openCase(receipt.id)}>Open my report <ArrowRight size={14} /></button>
            <button type="button" className={ghostBtn} onClick={showMyReports}>See all my reports</button>
            <button type="button" className={ghostBtn} onClick={startNew}>Report another incident</button>
          </div>
        </Card>
      </Reveal>
    );
  }

  /* ── Step 0: which kind ── */
  const choose = (stream: IncidentStream) => {
    if (inc) return setInc({ ...inc, stream });
    setInc(blankIncident(stream, user, draftId(), { email: emailFor(user.name), mobile: "+971 50 000 0000" }));
  };
  const returned = inc?.status === "Returned";

  const chooser = !returned && (
    <div>
      {!inc && <StartHere>What kind of incident is it? Choose one to open its form.</StartHere>}
      <div className="grid sm:grid-cols-2 gap-3">
        {STREAMS.map((s) => {
          const on = inc?.stream === s.id;
          return (
            <button key={s.id} type="button" data-stream={s.id} aria-pressed={on} onClick={() => choose(s.id)}
              className={`text-left rounded-2xl border p-4 transition-colors ${on ? "border-teal-400/70 bg-teal-500/10" : inc ? "border-slate-700 bg-slate-800 opacity-70 hover:opacity-100" : "glass-card border-transparent hover:border-teal-400/60"}`}>
              <div className="flex items-center gap-2">
                <span className="w-9 h-9 rounded-xl flex items-center justify-center text-white flex-shrink-0" style={{ background: STREAM_COLOR[s.id] }}><StreamIcon stream={s.id} size={18} /></span>
                <div>
                  <div className="text-sm font-semibold text-slate-100">{s.label}</div>
                  <div className="text-[11px] text-slate-500">Handled by the {s.team}</div>
                </div>
                {on && <CheckCircle2 size={16} className="ml-auto text-teal-300" />}
              </div>
              {(!inc || on) && (
                <>
                  <p className="text-sm text-slate-300 mt-3">{s.text}</p>
                  <p className="text-xs text-slate-500 mt-1.5">For example: {s.examples}</p>
                </>
              )}
            </button>
          );
        })}
      </div>
      {!inc && (
        <p className="text-xs text-slate-500 mt-3">
          Not sure which one? Choose the closest. The team can move a report to the other type and the reference stays the same. An everyday IT problem (password, laptop, printer) goes to the IT service desk, not here.
        </p>
      )}
    </div>
  );

  const emergency = (
    <div className="rounded-2xl border px-4 py-3 flex items-start gap-3 text-sm" style={{ background: "rgba(174,113,81,0.10)", borderColor: "rgba(174,113,81,0.35)", color: "#6b4230" }}>
      <PhoneCall size={16} className="flex-shrink-0 mt-0.5" />
      <span><b>Emergency?</b> {EMERGENCY_GUIDANCE}</span>
    </div>
  );

  if (!inc) {
    return (
      <div className="max-w-3xl space-y-4">
        {emergency}
        {chooser}
        <NextHint label="The report form" when="It opens once you choose the kind of incident, and it is filled in one short step at a time." />
      </div>
    );
  }

  /* ── The form ── */
  const patch = (p: Partial<IncidentEvent>) => setInc((c) => (c ? { ...c, ...p } : c));
  const patchRisk = (p: Partial<IncidentEvent["risk"]>) => setInc((c) => (c ? { ...c, risk: { ...c.risk, ...p } } : c));
  const patchHse = (p: Partial<IncidentEvent["hse"]>) => setInc((c) => (c ? { ...c, hse: { ...c.hse, ...p } } : c));

  const problems = reportProblems(inc);
  const stepOf = (field: string) => Number(Object.keys(STEP_FIELDS).find((k) => STEP_FIELDS[Number(k)].includes(field)) ?? LAST);
  const err = (field: string) => (checked.includes(stepOf(field)) ? problems.find((p) => p.field === field)?.message : undefined);
  const cont = (n: number) => {
    setChecked((c) => (c.includes(n) ? c : [...c, n]));
    if (!problems.some((p) => STEP_FIELDS[n].includes(p.field))) setStep((s) => Math.max(s, n + 1));
  };
  const continueBtn = (n: number) =>
    step === n ? (
      <div className="mt-4 flex justify-end">
        <button type="button" data-continue={n} className={primaryBtn} onClick={() => cont(n)}>Continue <ArrowRight size={14} /></button>
      </div>
    ) : null;

  const suggested = suggestPriority(inc.severity, inc.urgent);
  const setSeverity = (severity: IncidentSeverity | "", urgent: boolean) =>
    setInc((c) => {
      if (!c) return c;
      const now = suggestPriority(severity, urgent);
      const follows = !c.priority || c.priority === suggestPriority(c.severity, c.urgent);
      const priority = follows ? now : c.priority;
      return { ...c, severity, urgent, priority, priorityOverride: priority && now && priority !== now ? { suggested: now, reason: c.priorityOverride?.reason ?? "" } : undefined };
    });
  const setPriority = (priority: ResponsePriority) =>
    patch({ priority, priorityOverride: suggested && priority !== suggested ? { suggested, reason: inc.priorityOverride?.reason ?? "" } : undefined });

  const addFiles = (files: FileList | null) => {
    if (!files) return;
    const added: IncidentEvent["evidence"] = [];
    for (const f of Array.from(files)) {
      const sizeKb = Math.max(1, Math.ceil(f.size / 1024));
      const problem = evidenceProblem(f.name, sizeKb);
      if (problem) toast(problem, "error");
      else added.push({ name: f.name, sizeKb, by: user.name, at: nowLocal() });
    }
    if (added.length) patch({ evidence: [...inc.evidence, ...added] });
    if (fileRef.current) fileRef.current.value = "";
  };

  const saveDraft = () => {
    saveIncident(inc);
    toast(returned ? "Changes saved. The report is still waiting for you to send it again." : "Draft saved. Only you can see it, under My reports.");
  };
  const submit = () => {
    setChecked([1, 2, 3, 4, 5]);
    if (problems.length) return toast(`${problems.length} ${problems.length === 1 ? "answer is" : "answers are"} still needed before this can be sent.`, "error");
    saveIncident(inc);
    const res = incidentCommand(inc.id, { type: "submit" });
    if (!res.ok) return toast(res.error, "error");
    setReceiptId(inc.id);
  };

  const f = hseFields(inc);
  const deptRisks = risks.filter((r) => r.dept === inc.dept);
  const time = (key: "occurred" | "discovered", label: string, hint: string) => {
    const t = inc[key];
    return (
      <Field label={label} hint={hint} error={err(key)}>
        {t.unknown ? (
          <input className={inputCls} placeholder="Why is the date not known?" aria-label={`Why the ${key} date is not known`} value={t.unknownReason ?? ""} onChange={(e) => patch({ [key]: { ...t, unknownReason: e.target.value } })} />
        ) : (
          <input type="datetime-local" max={maxAt} className={inputCls} aria-label={label} data-time={key} value={t.at} onChange={(e) => patch({ [key]: { at: e.target.value } })} />
        )}
        <label className="mt-1.5 flex items-center gap-2 text-xs text-slate-400">
          <input type="checkbox" checked={!!t.unknown} onChange={(e) => patch({ [key]: e.target.checked ? { at: "", unknown: true, unknownReason: "" } : { at: "" } })} />
          I do not know the date and time
        </label>
      </Field>
    );
  };

  const guide = (
    <aside className="xl:sticky xl:top-2 space-y-3" aria-label="Guidance">
      <Card className="p-5">
        <div className="text-xs font-semibold uppercase tracking-wide text-slate-300">After you send a {streamLabel(inc.stream)}</div>
        <ol className="mt-3 space-y-3">
          {AFTER_SUBMIT[inc.stream].map((t, i) => (
            <li key={t} className="flex gap-3 text-sm text-slate-300">
              <span className="w-5 h-5 rounded-full bg-inset-2 text-slate-400 text-[11px] font-semibold flex items-center justify-center flex-shrink-0 mt-0.5">{i + 1}</span>
              <span>{t}</span>
            </li>
          ))}
        </ol>
      </Card>
      <Card className="p-5">
        <div className="text-xs font-semibold uppercase tracking-wide text-slate-300">Good to know</div>
        <ul className="mt-3 space-y-2 text-sm text-slate-300 list-disc ml-4">
          <li>You get one reference when you send the report. It never changes, even if the report is moved to the other type.</li>
          <li>You can follow progress at any time under <b>My reports</b>.</li>
          <li>If you do not know an answer, say so. “Not known” is better than a guess.</li>
          {inc.stream === "HSE"
            ? <li>Injury and health details are restricted to the HSE team and the investigator.</li>
            : <li>The investigation notes are seen only by the people working on the case.</li>}
        </ul>
      </Card>
    </aside>
  );

  return (
    <div className="grid xl:grid-cols-[minmax(0,48rem)_minmax(0,21rem)] gap-6 items-start">
    <div className="space-y-4 min-w-0">
      {emergency}
      {returned ? (
        <Card className="p-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs text-slate-400">{inc.ref}</span>
            <StreamChip stream={inc.stream} />
            <span className="text-sm font-semibold text-slate-100">Correct and send again</span>
          </div>
          <p className="text-sm text-slate-300 mt-2"><b>What the {responsibleTeam(inc.stream)} asked for:</b> {inc.decisionReason || "No reason was recorded."}</p>
        </Card>
      ) : (
        chooser
      )}

      <Reveal key={inc.stream} className="space-y-4">
        <StepCard n={1} title="What happened" sub="Plain words are best. You do not need to know the cause.">
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Short title" error={err("title")} className="sm:col-span-2">
              <input className={inputCls} data-f="title" maxLength={120} placeholder={inc.stream === "Risk" ? "e.g. Supplier paid twice for the same invoice" : "e.g. Slipped on a wet floor near the lift"} value={inc.title} onChange={(e) => patch({ title: e.target.value })} />
            </Field>
            <Field label="Describe what happened" hint="What you saw, who or what was involved, and what the effect was." error={err("narrative")} className="sm:col-span-2">
              <textarea className={inputCls} data-f="narrative" rows={4} value={inc.narrative} onChange={(e) => patch({ narrative: e.target.value })} />
            </Field>
            <Field label="Department" error={err("dept")}>
              <select className={selectCls} data-f="dept" value={inc.dept} onChange={(e) => { patch({ dept: e.target.value }); patchRisk({ riskId: null }); }}>
                {!DEPTS.includes(inc.dept) && <option value={inc.dept}>{inc.dept}</option>}
                {DEPTS.map((d) => <option key={d}>{d}</option>)}
              </select>
            </Field>
            <Field label="Section or team (optional)">
              <input className={inputCls} value={inc.section} onChange={(e) => patch({ section: e.target.value })} />
            </Field>
            <Field label="Where it happened" hint="Building, floor, room, system or site." error={err("location")} className="sm:col-span-2">
              <input className={inputCls} data-f="location" value={inc.location} onChange={(e) => patch({ location: e.target.value })} />
            </Field>
          </div>
          {continueBtn(1)}
        </StepCard>

        {step < 2 && <NextHint label="When it happened" when="Appears after you continue from step 1." />}
        {step >= 2 && (
          <Reveal>
            <StepCard n={2} title="When it happened" sub="If you do not know a date, say so and give the reason. A guess is worse than “not known”.">
              <div className="grid sm:grid-cols-2 gap-4">
                {time("occurred", "When did it happen?", "The date and time of the event itself.")}
                {time("discovered", "When was it discovered?", "Often the same. It cannot be earlier than when it happened.")}
              </div>
              {continueBtn(2)}
            </StepCard>
          </Reveal>
        )}

        {step === 2 && <NextHint label="How serious it is" when="Appears after you continue from step 2." />}
        {step >= 3 && (
          <Reveal>
            <StepCard n={3} title="How serious it is" sub="Your best judgement. The team can change it when they review the report.">
              <Field label="Severity" error={err("severity")}>
                <Choice name="severity" cols="sm:grid-cols-4" value={inc.severity} onChange={(v) => setSeverity(v, inc.urgent)} options={SEVERITIES.map((s) => ({ id: s, text: SEVERITY_HELP[s] }))} />
              </Field>
              <label className="mt-4 flex items-start gap-2.5 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2.5 cursor-pointer">
                <input type="checkbox" className="mt-0.5" data-f="urgent" checked={inc.urgent} onChange={(e) => setSeverity(inc.severity, e.target.checked)} />
                <span>
                  <span className="text-sm font-medium text-slate-100">Urgent help is needed right now</span>
                  <span className="block text-xs text-slate-400">Tick this if someone must act within the hour. The emergency contacts are then alerted by portal, email and mobile.</span>
                </span>
              </label>
              {inc.severity && (
                <Reveal className="mt-4 grid sm:grid-cols-2 gap-4">
                  <Field label="Response priority" hint={`Suggested from your answers: ${suggested}.`} error={err("priority")}>
                    <select className={selectCls} data-f="priority" value={inc.priority} onChange={(e) => setPriority(e.target.value as ResponsePriority)}>
                      {PRIORITIES.map((p) => <option key={p} value={p}>{p}{p === suggested ? " (suggested)" : ""}</option>)}
                    </select>
                  </Field>
                  {inc.priorityOverride && (
                    <Field label={`Why ${inc.priority} instead of ${inc.priorityOverride.suggested}?`} hint="A reason is recorded whenever the suggestion is changed.">
                      <input className={inputCls} data-f="priorityReason" value={inc.priorityOverride.reason} onChange={(e) => patch({ priorityOverride: { ...inc.priorityOverride!, reason: e.target.value } })} />
                    </Field>
                  )}
                </Reveal>
              )}
              {continueBtn(3)}
            </StepCard>
          </Reveal>
        )}

        {step === 3 && <NextHint label={inc.stream === "Risk" ? "The risk details" : "The health, safety and environment details"} when="Appears after you continue from step 3." />}
        {step >= 4 && inc.stream === "Risk" && (
          <Reveal>
            <StepCard n={4} title="The risk details" sub="These answers let the Risk Specialist confirm the report and link it to the risk register.">
              <Field label="What was the outcome?" error={err("outcomeType")}>
                <Choice name="outcome" cols="sm:grid-cols-2 lg:grid-cols-3" value={inc.risk.outcomeType} onChange={(v) => patchRisk({ outcomeType: v })} options={RISK_OUTCOMES} />
              </Field>
              {inc.risk.outcomeType && (
                <Reveal className="mt-4 grid sm:grid-cols-2 gap-4">
                  <Field label="Risk category" hint="Choose Unsure if you do not know." error={err("category")}>
                    <select className={selectCls} data-f="category" value={inc.risk.category} onChange={(e) => patchRisk({ category: e.target.value })}>
                      <option value="">Choose…</option>
                      <option>Unsure</option>
                      {RISK_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
                    </select>
                  </Field>
                  <Field label="Activity or service affected" error={err("affectedActivity")}>
                    <input className={inputCls} data-f="affectedActivity" placeholder="e.g. Supplier payments" value={inc.risk.affectedActivity} onChange={(e) => patchRisk({ affectedActivity: e.target.value })} />
                  </Field>
                  <Field label="Actual or possible impact" hint="What was lost or disrupted, or what could have been." error={err("impact")} className="sm:col-span-2">
                    <textarea className={inputCls} data-f="impact" rows={2} value={inc.risk.impact} onChange={(e) => patchRisk({ impact: e.target.value })} />
                  </Field>
                  <Field label="Why is this a risk matter?" hint="Which risk happened, or which control did not work. Write “Unsure” if you do not know." error={err("relevance")} className="sm:col-span-2">
                    <textarea className={inputCls} data-f="relevance" rows={2} value={inc.risk.relevance} onChange={(e) => patchRisk({ relevance: e.target.value })} />
                  </Field>
                  <Field label={`Which risk in the ${inc.dept} register does this relate to?`} hint="The link is what updates the risk register after the case closes." error={err("riskLink")} className="sm:col-span-2">
                    <select className={selectCls} data-f="riskLink" value={newRisk ? "__new" : (inc.risk.riskId ?? "")}
                      onChange={(e) => {
                        const v = e.target.value;
                        setNewRisk(v === "__new");
                        patchRisk({ riskId: v && v !== "__new" ? v : null, proposedRisk: v === "__new" ? inc.risk.proposedRisk : "" });
                      }}>
                      <option value="">Choose…</option>
                      {deptRisks.map((r) => <option key={r.id} value={r.id}>{r.id} · {r.title}</option>)}
                      <option value="__new">None of these: describe a new risk</option>
                    </select>
                  </Field>
                  {newRisk && (
                    <Field label="Describe the new risk" hint="One or two sentences. The Risk Specialist decides whether it joins the register." className="sm:col-span-2">
                      <textarea className={inputCls} data-f="proposedRisk" rows={2} value={inc.risk.proposedRisk} onChange={(e) => patchRisk({ proposedRisk: e.target.value })} />
                    </Field>
                  )}
                  <div className="sm:col-span-2 rounded-2xl bg-inset border border-line p-4">
                    <div className="text-xs font-semibold text-slate-300 uppercase tracking-wide">If you know them (optional)</div>
                    <div className="grid sm:grid-cols-4 gap-3 mt-2">
                      {([["financial", "Financial impact"], ["reputational", "Reputation impact"], ["disruption", "Service disruption"], ["staff", "Impact on staff"]] as const).map(([k, label]) => (
                        <Field key={k} label={label}>
                          <select className={selectCls} value={inc.risk.impacts[k]} onChange={(e) => patchRisk({ impacts: { ...inc.risk.impacts, [k]: e.target.value as ImpactRating | "" } })}>
                            <option value="">Not rated</option>
                            {IMPACT_RATINGS.map((r) => <option key={r}>{r}</option>)}
                          </select>
                        </Field>
                      ))}
                    </div>
                    <div className="grid sm:grid-cols-2 gap-3 mt-3">
                      <AmountField label="Money lost" hint="“Not known yet” is never counted as zero." value={inc.risk.loss} onChange={(loss) => patchRisk({ loss })} />
                      <AmountField label="Money recovered" hint="For example a payment that was returned." value={inc.risk.recovery} onChange={(recovery) => patchRisk({ recovery })} />
                    </div>
                    <Field label="IT service desk case number" hint="Only if IT was involved and a case was raised." className="mt-3">
                      <input className={inputCls} placeholder="e.g. SD-12345" value={inc.risk.itCase} onChange={(e) => patchRisk({ itCase: e.target.value })} />
                    </Field>
                  </div>
                </Reveal>
              )}
              {continueBtn(4)}
            </StepCard>
          </Reveal>
        )}
        {step >= 4 && inc.stream === "HSE" && (
          <Reveal>
            <StepCard n={4} title="The health, safety and environment details" sub="Only the questions that apply to your answer are shown.">
              <Field label="What kind of event was it?" error={err("eventType")}>
                <Choice name="eventType" cols="sm:grid-cols-2 lg:grid-cols-3" value={inc.hse.eventType} onChange={(v) => patchHse({ eventType: v })} options={HSE_EVENT_TYPES} />
              </Field>
              {f.persons && (
                <Reveal className="mt-4">
                  <Field label="Was anyone hurt or affected?" error={err("personsAffected")}>
                    <Choice name="persons" cols="grid-cols-3" value={inc.hse.personsAffected} onChange={(v: YesNoUnknown) => patchHse({ personsAffected: v })} options={[{ id: "Yes" }, { id: "No" }, { id: "Unknown", label: "Not known" }]} />
                  </Field>
                </Reveal>
              )}
              {f.health && (
                <Reveal className="mt-4 rounded-2xl border border-line bg-inset p-4">
                  <div className="flex items-center gap-2 text-xs font-medium" style={{ color: "#7d4d35" }}>
                    <Lock size={13} /> Restricted: only the HSE team and the investigator can read these two answers.
                  </div>
                  <div className="grid sm:grid-cols-2 gap-4 mt-3">
                    <Field label="Injury or illness" hint="A short summary. Do not name the person here." error={err("injurySummary")}>
                      <textarea className={inputCls} data-f="injurySummary" rows={2} value={inc.hse.injurySummary} onChange={(e) => patchHse({ injurySummary: e.target.value })} />
                    </Field>
                    <Field label="First aid or response given" hint="“Not known” is accepted." error={err("firstAid")}>
                      <textarea className={inputCls} data-f="firstAid" rows={2} value={inc.hse.firstAid} onChange={(e) => patchHse({ firstAid: e.target.value })} />
                    </Field>
                  </div>
                </Reveal>
              )}
              {f.damage && (
                <Reveal className="mt-4 grid sm:grid-cols-2 gap-4">
                  <Field label="Damage to property or equipment (optional)">
                    <textarea className={inputCls} rows={2} value={inc.hse.propertyDamage} onChange={(e) => patchHse({ propertyDamage: e.target.value })} />
                  </Field>
                  <Field label="Effect on the environment (optional)">
                    <textarea className={inputCls} rows={2} value={inc.hse.environmentalImpact} onChange={(e) => patchHse({ environmentalImpact: e.target.value })} />
                  </Field>
                </Reveal>
              )}
              {continueBtn(4)}
            </StepCard>
          </Reveal>
        )}

        {step === 4 && <NextHint label="What was done, evidence and your contact details" when="Appears after you continue from step 4." />}
        {step >= 5 && (
          <Reveal>
            <StepCard n={5} title="What was done, evidence and your contact details" sub="The last step before sending.">
              <div className="grid sm:grid-cols-2 gap-4">
                <Field label="What was done straight away?" hint="Write “None” if nothing was done." error={err("immediateAction")} className="sm:col-span-2">
                  <textarea className={inputCls} data-f="immediateAction" rows={2} value={inc.immediateAction} onChange={(e) => patch({ immediateAction: e.target.value })} />
                </Field>
                <div className="sm:col-span-2">
                  <div className="text-xs font-medium text-slate-300">Photos or documents (optional)</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Accepted: {EVIDENCE_TYPES.join(", ")}, up to {EVIDENCE_MAX_KB / 1024} MB each. In this demo only the file name is recorded; the file itself is not stored.
                  </div>
                  <input ref={fileRef} type="file" multiple hidden data-f="files" onChange={(e) => addFiles(e.target.files)} />
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <button type="button" className={ghostBtn} onClick={() => fileRef.current?.click()}><Paperclip size={14} /> Attach a file</button>
                    {inc.evidence.map((ev, i) => (
                      <span key={`${ev.name}-${i}`} className="inline-flex items-center gap-1.5 rounded-full bg-inset border border-line px-2.5 py-1 text-xs text-slate-200">
                        {ev.name} <span className="text-slate-500">{ev.sizeKb >= 1024 ? `${(ev.sizeKb / 1024).toFixed(1)} MB` : `${ev.sizeKb} KB`}</span>
                        <button type="button" aria-label={`Remove ${ev.name}`} className="text-slate-500 hover:text-slate-100" onClick={() => patch({ evidence: inc.evidence.filter((_, j) => j !== i) })}><X size={12} /></button>
                      </span>
                    ))}
                  </div>
                </div>
                <Field label="Your name" hint="From your account."><input className={`${inputCls} bg-inset text-slate-400`} readOnly value={inc.reporter} /></Field>
                <Field label="Your email" hint="From your account."><input className={`${inputCls} bg-inset text-slate-400`} readOnly value={inc.reporterEmail} /></Field>
                <Field label="Your mobile number" hint="So the team can reach you quickly." error={err("reporterMobile")}>
                  <input className={inputCls} data-f="mobile" value={inc.reporterMobile} onChange={(e) => patch({ reporterMobile: e.target.value })} />
                </Field>
              </div>
            </StepCard>
          </Reveal>
        )}

        <Card className="p-4">
          {step >= LAST && checked.length === 5 && problems.length > 0 && (
            <div role="alert" className="mb-3 rounded-xl px-3 py-2 text-sm" style={{ background: "rgba(143,63,78,0.08)", color: "#7a3443" }}>
              <b>Still needed before sending:</b>
              <ul className="list-disc ml-5 mt-1 space-y-0.5">{problems.map((p) => <li key={p.field + p.message}>Step {stepOf(p.field)}: {p.message}</li>)}</ul>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <div className="text-xs text-slate-500 flex-1 min-w-[14rem]">
              {step < LAST
                ? `Step ${step} of ${LAST}. You can save a draft at any point and finish later; nobody else sees a draft.`
                : returned
                  ? `First sent ${when(inc.submittedAt)}. Sending again keeps the reference ${inc.ref} and returns it to the ${responsibleTeam(inc.stream)}.`
                  : `Sending gives the report its reference and alerts the ${responsibleTeam(inc.stream)}.`}
            </div>
            <button type="button" className={ghostBtn} data-act="save-draft" onClick={saveDraft}><Save size={14} /> {returned ? "Save changes" : "Save as draft"}</button>
            {step >= LAST && <button type="button" className={primaryBtn} data-act="submit" onClick={submit}><Send size={14} /> {returned ? "Send again" : "Submit report"}</button>}
          </div>
        </Card>
      </Reveal>
    </div>
    {guide}
    </div>
  );
};
