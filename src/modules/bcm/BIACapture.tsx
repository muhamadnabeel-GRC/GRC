"use client";
import { useState, type ReactNode } from "react";
import { ArrowRight, BookOpen, Clock, FileText, FileUp, MousePointerClick, PenLine, Plus } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { CardBand } from "@/components/ui/CardBand";
import { InfoTip, MoreInfo } from "@/components/ui/InfoTip";
import { SECTIONS } from "@/data/org";
import { callAI, parseJSON } from "@/lib/ai";
import { BAU_FREQUENCIES, BAU_LOCATIONS, bauGaps, effectiveCriticality, effectiveRto, isAssessed, sourceText, type AnalysisCommand, type ProcessInput } from "@/lib/continuity";
import { EMPTY_IMPACTS } from "@/lib/methodology";
import { Chip, CritPill, Field, ReasonBox, ghostBtn, hoursText, inputCls, linkBtn, primaryBtn, selectCls, smallBtn, useActor } from "@/modules/bcm/ui";
import { useGrc } from "@/store/grc";
import type { ImpactAnalysis, ProcessSource } from "@/types/domain";

type Run = (c: AnalysisCommand, done?: string) => boolean;

/** What to do in the step that is open: one sentence in view, the detail behind the bulb, the main action on the right. */
export const StepGuide = ({ children, more, action }: { children: ReactNode; more?: ReactNode; action?: ReactNode }) => (
  <div data-step-guide className="rounded-2xl border border-line bg-inset px-4 py-3 flex flex-wrap items-center justify-between gap-3">
    <div className="min-w-0 flex items-start gap-3 flex-1">
      <span className="w-7 h-7 rounded-full bg-teal-900 text-teal-300 flex items-center justify-center flex-shrink-0 mt-0.5"><MousePointerClick size={14} /></span>
      <div className="min-w-0">
        <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">What to do in this step</div>
        <div className="text-sm text-slate-200 max-w-3xl">{children}</div>
        {more && <div className="mt-1.5">{more}</div>}
      </div>
    </div>
    {action && <div className="flex-shrink-0">{action}</div>}
  </div>
);

/** The way on to the next step, with what is still open in this one. */
export const NextStep = ({ note, label, onNext, warn = false }: { note: string; label: string; onNext: () => void; warn?: boolean }) => (
  <div data-next-step className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-dashed border-line px-4 py-3">
    <span className={`text-sm ${warn ? "text-amber-300" : "text-slate-400"}`}>{note}</span>
    <button type="button" data-cmd="nextStep" onClick={onNext} className={ghostBtn}>{label} <ArrowRight size={14} /></button>
  </div>
);

const blankProcess = (owner: string): ProcessInput => ({ title: "", desc: "", owner, unit: "", location: "Head office", frequency: "Daily", hours: "08:00–15:00", peak: "", personnel: 1, impacts: EMPTY_IMPACTS(), rpo: null, justification: "", gap: null });
const withCurrent = (list: readonly string[], current: string) => (current && !list.includes(current) ? [...list, current] : [...list]);

/** Step 1 form: what the process is and how it runs on a normal day. No ratings here. */
const CaptureForm = ({ a, initial, onSave, onCancel }: { a: ImpactAnalysis; initial: ProcessInput; onSave: (p: ProcessInput) => boolean; onCancel: () => void }) => {
  const [p, setP] = useState<ProcessInput>(initial);
  const set = <K extends keyof ProcessInput>(k: K, v: ProcessInput[K]) => setP((x) => ({ ...x, [k]: v }));
  const units = withCurrent(SECTIONS[a.dept] ?? [], p.unit ?? "");
  const src = sourceText(p);
  return (
    <Card className="p-5">
      <div data-capture-form>
        <CardBand title={initial.no != null ? `Change process ${initial.no}` : "New process"} icon={PenLine} tone="teal"
          hint="Describe the process and how it runs on a normal day. Its impact is rated in step 2."
          right={src ? <Chip tone="teal">{src}</Chip> : undefined} />
        <div className="grid md:grid-cols-3 gap-3">
          <Field label="Process title" className="md:col-span-2"><input value={p.title} onChange={(e) => set("title", e.target.value)} className={inputCls} placeholder="For example: Payroll processing" /></Field>
          <Field label="Section or unit"><select value={p.unit ?? ""} onChange={(e) => set("unit", e.target.value)} className={selectCls}><option value="">Whole department</option>{units.map((u) => <option key={u}>{u}</option>)}</select></Field>
          <Field label="Process description" className="md:col-span-2"><input value={p.desc} onChange={(e) => set("desc", e.target.value)} className={inputCls} placeholder="What the process does, in one line" /></Field>
          <Field label="Process owner"><input value={p.owner} onChange={(e) => set("owner", e.target.value)} className={inputCls} /></Field>
        </div>
        <div data-bau-box className="rounded-xl border border-line bg-inset p-3 mt-3">
          <div className="text-xs font-semibold text-slate-200 inline-flex items-center gap-1">Business as usual <InfoTip term="Business as usual (BAU)" text="How the process runs on a normal working day: where it is done, how often, during which hours, when it is busiest and how many people run it. These figures are the baseline that recovery is measured against, and they tell the continuity plan how many people and which hours to plan for." /></div>
          <div className="text-[11px] text-slate-500">How the process runs on a normal day.</div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3 mt-2">
            <Field label="Location"><select value={p.location} onChange={(e) => set("location", e.target.value)} className={selectCls}>{withCurrent(BAU_LOCATIONS, p.location).map((x) => <option key={x}>{x}</option>)}</select></Field>
            <Field label="Frequency"><select value={p.frequency} onChange={(e) => set("frequency", e.target.value)} className={selectCls}>{withCurrent(BAU_FREQUENCIES, p.frequency).map((x) => <option key={x}>{x}</option>)}</select></Field>
            <Field label="Normal working hours"><input value={p.hours} onChange={(e) => set("hours", e.target.value)} className={inputCls} placeholder="08:00–15:00" /></Field>
            <Field label="Peak working hours"><input value={p.peak === "—" ? "" : p.peak} onChange={(e) => set("peak", e.target.value)} className={inputCls} placeholder="09:00–11:00, or month-end" /></Field>
            <Field label="Total personnel"><input type="number" min={0} aria-label="Total personnel" value={p.personnel} onChange={(e) => set("personnel", Math.max(0, Number(e.target.value)))} className={inputCls} /></Field>
          </div>
        </div>
        <div className="flex justify-end gap-2 mt-4">
          <button type="button" onClick={onCancel} className={ghostBtn}>Cancel</button>
          <button type="button" data-cmd="saveProcess" disabled={!p.title.trim()} onClick={() => { if (onSave(p)) onCancel(); }} className={primaryBtn}>{initial.no != null ? "Save changes" : "Add the process"}</button>
        </div>
      </div>
    </Card>
  );
};

interface ExtractedProcess { title: string; desc?: string; frequency?: string }

/** Reads an uploaded document and proposes the processes it describes. Each one still goes through the capture form. */
const DocumentReader = ({ dept, onPick }: { dept: string; onPick: (p: ExtractedProcess, fileName: string) => void }) => {
  const [busy, setBusy] = useState(false);
  const [found, setFound] = useState<ExtractedProcess[] | null>(null);
  const [err, setErr] = useState("");
  const [name, setName] = useState("");
  const read = async (file: File) => {
    setBusy(true); setErr(""); setFound(null); setName(file.name);
    const prompt = `You are a business continuity analyst. Read this functional or operational document for the "${dept}" department and extract the distinct business processes it performs. For each process give a short title, a one-line description, and a best-guess operating frequency (Continuous/Daily/Weekly/Monthly/Quarterly/Annually). Return ONLY JSON, no markdown: {"processes":[{"title":"...","desc":"...","frequency":"Daily"}]}`;
    try {
      const readAs = (how: "data" | "text") => new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = rej; if (how === "data") r.readAsDataURL(file); else r.readAsText(file); });
      let content: Array<Record<string, unknown>>;
      if (file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")) content = [{ type: "document", source: { type: "base64", media_type: "application/pdf", data: (await readAs("data")).split(",")[1] } }, { type: "text", text: prompt }];
      else if (file.type.startsWith("image/")) content = [{ type: "image", source: { type: "base64", media_type: file.type, data: (await readAs("data")).split(",")[1] } }, { type: "text", text: prompt }];
      else content = [{ type: "text", text: `${prompt}\n\nDOCUMENT:\n${(await readAs("text")).slice(0, 60000)}` }];
      const j = parseJSON(await callAI(content, 1500)) as { processes?: ExtractedProcess[] } | null;
      if (j && Array.isArray(j.processes) && j.processes.length) setFound(j.processes);
      else setErr("No processes could be identified in that document. Try a clearer one, or type the processes in.");
    } catch (e) {
      setErr((e as { code?: string })?.code === "not_configured" ? "The AI service is not connected, so documents cannot be read. Choose a procedure from the library or type the process in." : "That file could not be read. Use a PDF, an image or a text file, or type the process in.");
    }
    setBusy(false);
  };
  return (
    <div data-document-reader>
      <p className="text-xs text-slate-400 mb-2">Upload a procedure or a description of the function. The AI assistant lists the processes it finds, and you confirm each one.</p>
      <label className={`rounded-xl px-4 py-2 text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer ${busy ? "bg-inset-2 text-slate-500" : "btn-primary text-white"}`}>
        {busy ? <><Clock size={14} className="animate-spin" /> Reading…</> : <><FileUp size={14} /> Upload a document</>}
        <input type="file" accept=".pdf,.txt,.md,.csv,image/*" disabled={busy} className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void read(f); e.target.value = ""; }} />
      </label>
      {err && <div className="mt-3 text-xs text-rose-300 bg-rose-950 border border-rose-800 rounded-lg px-3 py-2">{err}</div>}
      {found && (
        <div className="mt-3">
          <div className="text-xs font-semibold text-slate-400 mb-2">{found.length} {found.length === 1 ? "process" : "processes"} proposed from {name}. Choose one to capture.</div>
          <div className="grid md:grid-cols-2 gap-2">
            {found.map((p, i) => (
              <div key={i} className="rounded-xl border border-line bg-white/60 p-3 flex items-start justify-between gap-2">
                <div className="min-w-0"><div className="text-sm font-medium text-slate-100">{p.title}</div><div className="text-xs text-slate-500">{p.desc}</div></div>
                <button type="button" onClick={() => onPick(p, name)} className={smallBtn}><Plus size={11} className="inline" /> Capture it</button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

type Way = "procedure" | "document" | "manual";
const WAYS: { key: Way; title: string; text: string; icon: typeof BookOpen }[] = [
  { key: "procedure", title: "From a procedure in the library", text: "Pick one of the department's procedures in Policies & Procedures.", icon: BookOpen },
  { key: "document", title: "From a document you upload", text: "The AI assistant reads it and proposes the processes.", icon: FileUp },
  { key: "manual", title: "Type it in", text: "The Champion describes the process directly.", icon: PenLine },
];

/**
 * Step 1 of the impact analysis: the department's processes and how each runs
 * on a normal day (business as usual). Nothing is rated here; a process is
 * first captured, then assessed in step 2.
 */
export const CaptureTab = ({ a, can, run, onAssess, autoAdd = false }: { a: ImpactAnalysis; can: Set<string>; run: Run; onAssess: (no?: number) => void; autoAdd?: boolean }) => {
  const me = useActor();
  const policies = useGrc((s) => s.policies);
  const [way, setWay] = useState<Way | "choose" | null>(autoAdd && can.has("saveProcess") ? "choose" : null);
  const [revising, setRevising] = useState(false);
  const [form, setForm] = useState<ProcessInput | null>(null);
  const [remove, setRemove] = useState<number | null>(null);
  const canEdit = can.has("saveProcess");
  const procedures = policies.filter((d) => d.type === "Procedure" && !d.retired && d.dept === a.dept);
  const open = (over: Partial<ProcessInput>, source: ProcessSource) => { setForm({ ...blankProcess(me.name), ...over, source }); setWay(null); };
  const notAssessed = a.processes.filter((p) => !isAssessed(p)).length;
  const incomplete = a.processes.filter((p) => bauGaps(p).length > 0);
  const usedFrom = (docId: string) => a.processes.filter((p) => p.source?.kind === "procedure" && p.source.docId === docId).length;

  return (
    <div className="space-y-4" data-capture>
      <StepGuide
        more={<MoreInfo label="Where the processes come from, and what is recorded">
          A process is something the department does repeatedly to deliver a service, for example paying suppliers or answering customer calls. It can be taken from one of the department&apos;s procedure documents, proposed from a document you upload, or typed in by the Risk / BCM Champion. For each one, record the section that runs it, a one-line description and its business-as-usual details: location, frequency, normal and peak working hours and the number of people. The impact of losing the process is rated afterwards, in step 2.
        </MoreInfo>}
        action={canEdit && !form && way == null ? <button type="button" data-cmd="addProcess" onClick={() => setWay("choose")} className={primaryBtn}><Plus size={14} /> Add a process</button>
          : !canEdit && can.has("revise") && !revising ? <button type="button" data-cmd="updateThis" onClick={() => setRevising(true)} className={primaryBtn}><Plus size={14} /> Add a missed process</button> : undefined}>
        {canEdit
          ? <>List every process the department runs and how each runs on a normal day. No ratings yet: those come in step 2.</>
          : <>These are the department&apos;s processes and how each runs on a normal day. {a.stage === "Draft" ? `${a.preparedBy} captures them.` : "They were captured before the impact was assessed."}</>}
      </StepGuide>

      {revising && can.has("revise") && (
        <div data-revise-here>
          <p className="text-sm text-slate-300 mb-1">Version {a.version} is approved and stays in force. To add a process, a new version is opened as a draft and approved again.</p>
          <ReasonBox label="What is the update for?" placeholder="For example: add a process that was missed" confirm={`Open version ${a.version + 1} for the update`} onCancel={() => setRevising(false)}
            onConfirm={(reason) => { if (run({ type: "revise", reason }, `Version ${a.version + 1} opened as a draft. Version ${a.version} stays in force.`)) { setRevising(false); setWay("choose"); } }} />
        </div>
      )}

      {way != null && !form && (
        <Card className="p-5">
          <div data-source-chooser>
            <CardBand title="Where does the process come from?" hint="Choose one. The details open next." right={<button type="button" onClick={() => setWay(null)} className={linkBtn}>Cancel</button>} />
            <div className="grid md:grid-cols-3 gap-2">
              {WAYS.map((w) => {
                const on = way === w.key;
                return (
                  <button key={w.key} type="button" data-source={w.key} aria-pressed={on} onClick={() => (w.key === "manual" ? open({}, { kind: "manual" }) : setWay(w.key))}
                    className={`text-left rounded-xl border px-3 py-2.5 transition-colors ${on ? "border-teal-400/70 bg-teal-500/[0.09]" : "border-line hover:border-slate-500"}`}>
                    <div className="text-sm font-semibold text-slate-100 inline-flex items-center gap-1.5"><w.icon size={14} className="text-teal-300" /> {w.title}</div>
                    <div className="text-xs text-slate-400 mt-0.5">{w.text}</div>
                  </button>
                );
              })}
            </div>
            {way === "procedure" && (
              <div className="reveal mt-3" data-procedure-list>
                {procedures.length === 0
                  ? <p className="text-sm text-slate-400 rounded-xl bg-inset px-3 py-2.5">No procedure for {a.dept} is in the library yet. Add it under Policies &amp; Procedures, or choose another way above.</p>
                  : (
                    <div className="space-y-1.5">
                      <div className="text-xs text-slate-400">{procedures.length} {procedures.length === 1 ? "procedure" : "procedures"} for {a.dept}. A procedure can hold more than one process: capture each one separately.</div>
                      {procedures.map((d) => {
                        const n = usedFrom(d.id);
                        return (
                          <div key={d.id} className="rounded-xl border border-line bg-white/60 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-sm font-medium text-slate-100"><span className="font-mono text-xs text-slate-400">{d.id}</span> {d.title}</div>
                              <div className="text-xs text-slate-500">Version {d.version} · owner {d.owner}{n ? ` · ${n} ${n === 1 ? "process" : "processes"} already captured from it` : ""}</div>
                            </div>
                            <button type="button" data-use-procedure={d.id} onClick={() => open({ title: n ? "" : d.title.replace(/\s+procedure$/i, ""), desc: n ? "" : (d.review?.summary ?? "").split(". ")[0].slice(0, 160) }, { kind: "procedure", docId: d.id, title: d.title })} className={smallBtn}><Plus size={11} className="inline" /> Capture a process from it</button>
                          </div>
                        );
                      })}
                    </div>
                  )}
              </div>
            )}
            {way === "document" && <div className="reveal mt-3"><DocumentReader dept={a.dept} onPick={(p, fileName) => open({ title: p.title, desc: p.desc ?? "", frequency: p.frequency ?? "Daily" }, { kind: "document", name: fileName })} /></div>}
          </div>
        </Card>
      )}

      {form && <CaptureForm key={form.no ?? "new"} a={a} initial={form} onCancel={() => setForm(null)} onSave={(p) => run({ type: "saveProcess", process: p }, p.no != null ? "Process changed." : "Process captured. Assess its impact in step 2.")} />}

      <Card className="overflow-x-auto">
        <table className="w-full text-sm" data-process-register>
          <thead>
            <tr className="text-left text-xs text-slate-400 align-bottom">
              <th className="px-4 pt-3 font-medium" rowSpan={2}>No.</th>
              <th className="px-3 pt-3 font-medium" rowSpan={2}>Section or unit</th>
              <th className="px-3 pt-3 font-medium" rowSpan={2}>Process</th>
              <th className="px-3 pt-3 pb-1 font-semibold text-slate-300 border-b border-line text-center bg-inset" colSpan={5}>Business as usual</th>
              <th className="px-3 pt-3 font-medium" rowSpan={2}>Impact assessment</th>
              <th rowSpan={2} />
            </tr>
            <tr className="text-left text-xs text-slate-400 align-bottom">
              {["Location", "Frequency", "Normal working hours", "Peak working hours", "Total personnel"].map((h) => <th key={h} className="px-3 py-2 font-medium bg-inset">{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {a.processes.length === 0 && <tr><td colSpan={10} className="px-4 py-5 text-slate-400 border-t border-line">No processes captured yet. {canEdit ? "Use “Add a process” above: from a procedure, from a document, or typed in." : `${a.preparedBy} captures the department's processes.`}</td></tr>}
            {a.processes.map((p) => {
              const gaps = bauGaps(p);
              const src = sourceText(p);
              const cell = (v: string, missing: boolean) => (missing ? <span className="text-amber-300">Missing</span> : v || "—");
              return (
                <tr key={p.no} data-captured={p.no} className="border-t border-line align-top">
                  <td className="px-4 py-3 text-slate-400">{p.no}</td>
                  <td className="px-3 py-3 text-slate-300">{p.unit || <span className="text-slate-500">Whole department</span>}</td>
                  <td className="px-3 py-3 min-w-[14rem]">
                    <div className="font-medium text-slate-100">{p.title}</div>
                    {p.desc && <div className="text-xs text-slate-500 mt-0.5">{p.desc}</div>}
                    <div className="text-[11px] text-slate-500 mt-1">Owner: {p.owner || "—"}{src ? <> · <span className="inline-flex items-center gap-1"><FileText size={10} className="inline" />{src}</span></> : null}</div>
                  </td>
                  <td className="px-3 py-3 text-slate-300">{cell(p.location, gaps.includes("location"))}</td>
                  <td className="px-3 py-3 text-slate-300">{cell(p.frequency, gaps.includes("frequency"))}</td>
                  <td className="px-3 py-3 text-slate-300 whitespace-nowrap">{cell(p.hours, gaps.includes("normal working hours"))}</td>
                  <td className="px-3 py-3 text-slate-300">{p.peak && p.peak !== "—" ? p.peak : <span className="text-slate-500">None stated</span>}</td>
                  <td className="px-3 py-3 text-slate-300">{cell(String(p.personnel), gaps.includes("total personnel"))}</td>
                  <td className="px-3 py-3 whitespace-nowrap">
                    {isAssessed(p)
                      ? <span className="inline-flex items-center gap-1.5"><CritPill level={effectiveCriticality(p)} /><span className="text-xs text-slate-400">RTO {hoursText(effectiveRto(p))}</span></span>
                      : <span className="inline-flex flex-col items-start gap-1"><Chip tone="warn">Not assessed yet</Chip>{canEdit && <button type="button" data-assess={p.no} onClick={() => onAssess(p.no)} className={linkBtn}>Assess in step 2 <ArrowRight size={11} className="inline" /></button>}</span>}
                  </td>
                  <td className="px-3 py-3 text-right whitespace-nowrap">
                    {canEdit && <button type="button" data-edit-process={p.no} onClick={() => { setWay(null); setForm({ ...p }); }} className={linkBtn}>Change</button>}
                    {can.has("removeProcess") && <button type="button" onClick={() => setRemove(p.no)} className={`${linkBtn} ml-3`}>Remove</button>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>
      {remove != null && <ReasonBox label={`Why is “${a.processes.find((p) => p.no === remove)?.title ?? ""}” being removed from the analysis?`} confirm="Remove the process" onCancel={() => setRemove(null)} onConfirm={(reason) => { if (run({ type: "removeProcess", no: remove, reason }, "Process removed.")) setRemove(null); }} />}

      {a.processes.length > 0 && (
        <NextStep warn={incomplete.length > 0 || notAssessed > 0}
          note={incomplete.length ? `${incomplete.length} ${incomplete.length === 1 ? "process has" : "processes have"} business-as-usual details missing.` : notAssessed ? `${notAssessed} of ${a.processes.length} ${a.processes.length === 1 ? "process is" : "processes are"} captured but not assessed yet.` : `All ${a.processes.length} ${a.processes.length === 1 ? "process is" : "processes are"} captured and assessed.`}
          label="Next: step 2, assess the impact" onNext={() => onAssess()} />
      )}
    </div>
  );
};
