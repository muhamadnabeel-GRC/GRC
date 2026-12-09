"use client";

/**
 * Policies & Procedures → Drafting & approvals.
 *
 *   1 Request → 2 Draft → 3 Finalize → 4 Approval → 5 Published
 *
 * One list of drafts, and one workspace per draft that shows the screen for
 * the step it is on. The rules live in lib/policyDraft.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { AlertTriangle, ArrowDown, ArrowLeft, ArrowUp, Check, CheckCircle2, ChevronRight, Clock, Download, FileText, Loader2, PenLine, Plus, RefreshCw, Send, Sparkles, Trash2, Undo2, Upload, X } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { DEPTS, deptHead } from "@/data/org";
import { aiErrorText, draftPolicy, extractDocumentText, reviseSection } from "@/lib/ai";
import { ACTIONS, DRAFT_STEPS, ENGINE_TEXT, QUICK_STARTS, STANDARDS, applyResult, approvalStages, canDecide, canEdit, canSee, draftStep, draftWordHtml, needsMe, newDraft, readiness, returnNote, starterDraft, type Actor, type DraftRequest } from "@/lib/policyDraft";
import { ORG_WIDE } from "@/lib/policyReview";
import { toast } from "@/lib/toast";
import { useGrc } from "@/store/grc";
import type { DeptScope, PolicyDoc, PolicyDraft, PolicyDraftEngine, PolicyDraftSection, PolicyDraftStatus } from "@/types/domain";

export type StudioView = { kind: "list" } | { kind: "new"; seed?: Partial<DraftRequest> } | { kind: "draft"; id: string };

interface Props {
  deptScope: DeptScope;
  /** Whether the AI service is switched on; null while that is being checked. */
  connected: boolean | null;
  view: StudioView;
  setView: (v: StudioView) => void;
  onPublished: (doc: PolicyDoc) => void;
  openInLibrary: (docId: string) => void;
}

const field = "mt-1 w-full rounded-xl border border-slate-700 bg-slate-900/40 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-teal-400";
const label = "text-xs font-medium text-slate-400";
const primary = "bg-gradient-to-b from-teal-500 to-teal-700 hover:from-teal-400 hover:to-teal-600 text-white rounded-xl px-4 py-2 text-sm font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-50 disabled:cursor-not-allowed";
const ghost = "rounded-xl border border-slate-700 hover:border-teal-400 px-3 py-2 text-sm font-medium text-slate-200 flex items-center justify-center gap-2 transition-colors disabled:opacity-50";
const boxTitle = "text-xs font-semibold text-slate-200 uppercase tracking-wide";

const PASTED = "Pasted text";
const nowIso = () => new Date().toISOString().slice(0, 16);
const deptLabel = (d: string) => (d === ORG_WIDE ? "All departments" : d);
const day = (iso: string) => iso.slice(0, 10);

const STATUS_CLS: Record<PolicyDraftStatus, string> = {
  Drafting: "bg-sky-500/15 text-sky-200",
  "Department review": "bg-amber-500/15 text-amber-200",
  "Final approval": "bg-violet-500/15 text-violet-200",
  "Changes requested": "bg-rose-500/15 text-rose-200",
  Published: "bg-emerald-500/15 text-emerald-200",
};
const ENGINE_CLS: Record<PolicyDraftEngine, string> = {
  ai: "bg-violet-500/15 text-violet-200",
  template: "bg-amber-500/15 text-amber-200",
  sample: "bg-slate-600/40 text-slate-300",
};

/** Who a stage is waiting for, in words. */
const approver = (stage: "Department review" | "Final approval", dept: string) => {
  if (stage === "Final approval") return "the GRC Director";
  const head = deptHead(dept);
  return head ? `${head}, head of ${dept}` : `the head of ${dept}`;
};

const nextText = (d: PolicyDraft): string => {
  if (d.status === "Published") return `In the library as ${d.publishedId ?? "a document"}`;
  if (d.status === "Department review" || d.status === "Final approval") return `Waiting for ${approver(d.status, d.dept)}`;
  if (!d.sections.length) return "The draft has not been written yet";
  if (d.status === "Changes requested") return "Sent back with comments";
  const open = d.checks.filter((c) => !c.done).length;
  return open ? `${open} point${open === 1 ? "" : "s"} to confirm before it can be sent` : "Ready to send for approval";
};

const Box = ({ title, right, children, className = "" }: { title: ReactNode; right?: ReactNode; children: ReactNode; className?: string }) => (
  <div className={`rounded-2xl border border-slate-700/70 bg-slate-900/30 p-4 ${className}`}>
    <div className="flex items-center justify-between gap-2 mb-2.5">
      <div className={boxTitle}>{title}</div>
      {right}
    </div>
    {children}
  </div>
);

/** The five steps, with the current one lit. */
const Flow = ({ current }: { current: number | null }) => (
  <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
    {DRAFT_STEPS.map((s) => {
      const state = current === null ? "idle" : s.n < current ? "done" : s.n === current ? "now" : "todo";
      return (
        <div key={s.n} data-step={s.n} data-state={state}
          className={`rounded-xl border px-3 py-2.5 ${state === "now" ? "border-teal-400/60 bg-teal-500/10" : state === "done" ? "border-emerald-400/20 bg-emerald-500/[0.04]" : "border-slate-700/70 bg-slate-900/20"}`}>
          <div className="flex items-center gap-2">
            <span className={`w-5 h-5 rounded-full text-[11px] font-bold flex items-center justify-center flex-shrink-0 ${state === "now" ? "bg-teal-500 text-white" : state === "done" ? "bg-emerald-600/70 text-white" : "bg-slate-700 text-slate-300"}`}>
              {state === "done" ? <Check size={12} /> : s.n}
            </span>
            <span className={`text-sm font-semibold ${state === "now" ? "text-teal-200" : "text-slate-100"}`}>{s.label}</span>
          </div>
          <div className="text-xs text-slate-400 mt-1 leading-snug">{s.text}</div>
        </div>
      );
    })}
  </div>
);

/** The document as it will read, with its control details. */
const DocPreview = ({ d }: { d: PolicyDraft }) => (
  <div className="rounded-2xl border border-slate-700/70 bg-[#0c1f24] p-6" data-preview>
    <div className="text-xs text-slate-400 uppercase tracking-wide">{d.type}</div>
    <h2 className="text-xl font-semibold text-white mt-0.5">{d.title}</h2>
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-px mt-4 rounded-xl overflow-hidden border border-slate-700/70 bg-slate-700/70">
      {([["Applies to", deptLabel(d.dept)], ["Owner", d.owner || "To be assigned"], ["Version", d.version], ["Next review", d.reviewDate || "Not set"]] as const).map(([k, v]) => (
        <div key={k} className="bg-[#0c1f24] px-3 py-2">
          <div className="text-[11px] text-slate-500">{k}</div>
          <div className="text-sm text-slate-100">{v}</div>
        </div>
      ))}
    </div>
    <div className="mt-5 space-y-5">
      {d.sections.map((s, i) => (
        <div key={s.id}>
          <h3 className="text-sm font-semibold text-teal-200">{i + 1}. {s.heading}</h3>
          <p className="text-sm text-slate-200 leading-relaxed whitespace-pre-wrap mt-1.5">{s.body}</p>
        </div>
      ))}
    </div>
  </div>
);

const HistoryList = ({ d }: { d: PolicyDraft }) => (
  <ol className="space-y-2.5">
    {[...d.history].reverse().map((h, i) => (
      <li key={i} className="flex gap-2.5">
        <span className={`w-2 h-2 rounded-full mt-1.5 flex-shrink-0 ${h.action === ACTIONS.returned ? "bg-rose-400" : h.action === ACTIONS.published || h.action === ACTIONS.finalApproved || h.action === ACTIONS.deptApproved ? "bg-emerald-400" : "bg-slate-500"}`} />
        <div className="min-w-0">
          <div className="text-sm text-slate-100">{h.action}</div>
          <div className="text-xs text-slate-400">{h.by} · {h.at.replace("T", " ")}</div>
          {h.note && <div className="text-xs text-slate-300 mt-0.5">{h.note}</div>}
        </div>
      </li>
    ))}
  </ol>
);

const References = ({ d }: { d: PolicyDraft }) => (
  <Box title="Standards it follows">
    {d.standards.length === 0 ? (
      <p className="text-sm text-slate-400">No standard was chosen. The draft follows general good practice.</p>
    ) : (
      <>
        <div className="flex flex-wrap gap-1.5 mb-2">{d.standards.map((s) => <span key={s} className="text-[11px] rounded-full px-2 py-0.5 bg-teal-500/15 text-teal-200">{s}</span>)}</div>
        {d.references.length === 0 ? (
          <p className="text-xs text-slate-400">No clauses have been mapped. {d.engine === "template" ? "The starter template does not map the document to a standard." : ""}</p>
        ) : (
          <ul className="space-y-2">
            {d.references.map((r, i) => (
              <li key={i} className="text-xs">
                <div className="text-slate-100 font-medium">{r.standard} · {r.clause}</div>
                <div className="text-slate-400">{r.covers}</div>
              </li>
            ))}
          </ul>
        )}
        {d.references.length > 0 && <p className="text-[11px] text-slate-500 mt-2.5">Check clause numbers against your own copy of the standard before relying on them.</p>}
      </>
    )}
  </Box>
);

const download = (d: PolicyDraft) => {
  const url = URL.createObjectURL(new Blob(["﻿", draftWordHtml(d, deptLabel(d.dept))], { type: "application/msword" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `${d.title.replace(/[^\w\- ]+/g, "").trim() || "document"} v${d.version}.doc`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

/* ─────────────────────────── Step 1 · Request ─────────────────────────── */

const RequestForm = ({ seed, deptScope, connected, onCancel, onCreate }: { seed?: Partial<DraftRequest>; deptScope: DeptScope; connected: boolean | null; onCancel: () => void; onCreate: (r: DraftRequest) => void }) => {
  const [f, setF] = useState<DraftRequest>(() => ({ title: "", type: "Policy", dept: deptScope ?? ORG_WIDE, owner: "", purpose: "", standards: [], context: "", ...seed, ...(deptScope ? { dept: deptScope } : {}) }));
  const [reading, setReading] = useState(false);
  const [err, setErr] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const set = (patch: Partial<DraftRequest>) => setF((x) => ({ ...x, ...patch }));

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setReading(true);
    setErr("");
    try {
      const { text, truncated } = await extractDocumentText(file);
      set({ sourceText: text, sourceName: file.name });
      if (truncated) setErr("This is a long document. Only the first part will be used.");
    } catch (e) {
      setErr(aiErrorText(e));
    }
    setReading(false);
    if (fileRef.current) fileRef.current.value = "";
  };

  const create = () => {
    if (!f.title.trim()) return setErr("Give the document a title.");
    if (f.purpose.trim().length < 15 && (f.sourceText ?? "").trim().length < 80) return setErr("Say what the document should cover (a sentence or two), or add an existing document to build on.");
    onCreate(f);
  };

  return (
    <Card className="p-5" >
      <div className="flex items-start justify-between gap-3 mb-4">
        <div>
          <div className="font-semibold text-slate-100">{f.replacesId ? `Revise ${f.replacesId}` : "Request a new policy or procedure"}</div>
          <p className="text-sm text-slate-400 mt-0.5">
            {f.replacesId ? `A new version (${f.version}) will be drafted from the current text. The current version stays in the library until the new one is approved.` : "Three short questions. The more you say, the less you will have to fix in the draft."}
          </p>
        </div>
        <button onClick={onCancel} className="text-slate-400 hover:text-slate-200" aria-label="Close"><X size={16} /></button>
      </div>

      {!f.replacesId && (
        <div className="mb-4">
          <div className={label}>Popular requests</div>
          <div className="flex flex-wrap gap-1.5 mt-1.5">
            {QUICK_STARTS.map((q) => (
              <button key={q.title} type="button" onClick={() => set({ title: q.title, type: q.type, standards: q.standards, purpose: q.purpose })}
                className={`text-xs rounded-full px-2.5 py-1 border transition-colors ${f.title === q.title ? "border-teal-400 bg-teal-500/15 text-teal-100" : "border-slate-700 text-slate-300 hover:border-teal-400"}`}>{q.title}</button>
            ))}
          </div>
        </div>
      )}

      <div className="grid lg:grid-cols-3 gap-4">
        <Box title="1 · What do you need?">
          <div className="space-y-3">
            <div>
              <label className={label}>What is it?</label>
              <div className="mt-1 grid grid-cols-2 gap-1 rounded-xl border border-slate-700 p-1">
                {(["Policy", "Procedure"] as const).map((t) => (
                  <button key={t} type="button" onClick={() => set({ type: t })} className={`rounded-lg py-1.5 text-sm font-medium transition-colors ${f.type === t ? "bg-teal-600 text-white" : "text-slate-300 hover:text-white"}`}>{t}</button>
                ))}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">{f.type === "Policy" ? "A policy says what must be done and why." : "A procedure says how the work is done, step by step."}</div>
            </div>
            <div>
              <label className={label} htmlFor="drf-title">Title</label>
              <input id="drf-title" value={f.title} onChange={(e) => set({ title: e.target.value })} className={field} placeholder="e.g. Use of AI Tools Policy" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={label} htmlFor="drf-dept">Belongs to</label>
                <select id="drf-dept" value={f.dept} disabled={!!deptScope || !!f.replacesId} onChange={(e) => set({ dept: e.target.value })} className={`${field} disabled:text-slate-500`}>
                  {(deptScope ? [deptScope] : [ORG_WIDE, ...DEPTS]).map((d) => <option key={d} value={d}>{deptLabel(d)}</option>)}
                </select>
              </div>
              <div>
                <label className={label} htmlFor="drf-owner">Owner (role)</label>
                <input id="drf-owner" value={f.owner} onChange={(e) => set({ owner: e.target.value })} className={field} placeholder="e.g. CISO" />
              </div>
            </div>
            <div>
              <label className={label} htmlFor="drf-purpose">What should it achieve or cover?</label>
              <textarea id="drf-purpose" value={f.purpose} onChange={(e) => set({ purpose: e.target.value })} rows={5} className={field} placeholder="e.g. Set the rules for working from home: who is eligible, how it is approved, and how information is kept secure." />
            </div>
          </div>
        </Box>

        <Box title="2 · Which standards should it follow?">
          <p className="text-xs text-slate-400 mb-2.5">Choose any that apply. The draft is written to match what they expect, and lists the clauses it covers. Leave all unticked for general good practice.</p>
          <div className="space-y-1.5">
            {STANDARDS.map((s) => {
              const on = f.standards.includes(s.id);
              return (
                <label key={s.id} className={`flex items-center gap-2.5 rounded-xl border px-3 py-2 cursor-pointer transition-colors ${on ? "border-teal-400/60 bg-teal-500/10" : "border-slate-700 hover:border-slate-500"}`}>
                  <input type="checkbox" checked={on} onChange={() => set({ standards: on ? f.standards.filter((x) => x !== s.id) : [...f.standards, s.id] })} className="accent-teal-500" />
                  <span className="text-sm text-slate-100 font-medium">{s.id}</span>
                  <span className="text-xs text-slate-400 ml-auto text-right">{s.about}</span>
                </label>
              );
            })}
          </div>
        </Box>

        <Box title="3 · Anything to build on? (optional)">
          <label className={label}>An existing document</label>
          <input ref={fileRef} type="file" accept=".pdf,.docx,.txt,.md" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
          {f.sourceText && f.sourceName !== PASTED ? (
            <div className="mt-1 rounded-xl border border-teal-400/30 bg-teal-500/[0.06] px-3 py-2 flex items-center gap-2 text-sm text-slate-200">
              <FileText size={15} className="text-teal-300 flex-shrink-0" />
              <span className="truncate flex-1">{f.sourceName || "Existing document"} · {f.sourceText.length.toLocaleString()} characters</span>
              {!f.replacesId && <button onClick={() => set({ sourceText: undefined, sourceName: undefined })} className="text-slate-400 hover:text-rose-300" aria-label="Remove the existing document"><X size={14} /></button>}
            </div>
          ) : (
            <>
              <button type="button" onClick={() => fileRef.current?.click()} disabled={reading} className="mt-1 w-full rounded-xl border border-dashed border-slate-600 hover:border-teal-400 px-3 py-3 text-sm text-slate-300 flex items-center justify-center gap-2 transition-colors disabled:opacity-60">
                {reading ? <><Loader2 size={15} className="animate-spin" /> Reading the file…</> : <><Upload size={15} /> Upload a file (PDF, Word .docx or text)</>}
              </button>
              <textarea value={f.sourceText ?? ""} onChange={(e) => set(e.target.value ? { sourceText: e.target.value, sourceName: PASTED } : { sourceText: undefined, sourceName: undefined })} rows={f.sourceText ? 5 : 2} className={`${field} mt-2 text-xs`} placeholder="…or paste the text here" aria-label="Paste an existing document" />
            </>
          )}
          <label className={`${label} block mt-3`} htmlFor="drf-context">Notes for the writer</label>
          <textarea id="drf-context" value={f.context} onChange={(e) => set({ context: e.target.value })} rows={5} className={field} placeholder="How it works today, limits, time frames, tools, who approves what. Anything the draft should get right." />
        </Box>
      </div>

      {err && <div className="mt-3 text-sm text-amber-200 bg-amber-500/10 border border-amber-400/20 rounded-xl px-3 py-2 flex items-start gap-2"><AlertTriangle size={15} className="mt-0.5 flex-shrink-0" /> {err}</div>}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button onClick={create} disabled={reading} className={primary} data-create><Sparkles size={14} /> {connected === false ? "Create a starter draft" : "Write the draft"}</button>
        <span className="text-xs text-slate-500 flex-1 min-w-[240px]">
          {connected === false
            ? "AI is not connected, so you will get a starter template to fill in rather than a written draft."
            : "What you enter is sent to the AI service only to write this draft. It is a first draft: the owner still checks and approves it."}
        </span>
      </div>
    </Card>
  );
};

/* ─────────────────────────── Step 3 · Finalize ─────────────────────────── */

const rowsFor = (t: string) => Math.min(22, Math.max(3, t.split("\n").length + Math.floor(t.length / 110)));

const SectionEditor = ({ s, n, last, doc, aiOn, onChange, onMove, onRemove }: { s: PolicyDraftSection; n: number; last: boolean; doc: PolicyDraft; aiOn: boolean; onChange: (patch: Partial<PolicyDraftSection>) => void; onMove: (dir: -1 | 1) => void; onRemove: () => void }) => {
  const [asking, setAsking] = useState(false);
  const [ask, setAsk] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [before, setBefore] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);

  const improve = async (instruction: string) => {
    if (!instruction.trim() || !s.body.trim()) return;
    setBusy(true);
    setErr("");
    try {
      const text = await reviseSection({ title: doc.title, type: doc.type }, s.heading, s.body, instruction.trim());
      setBefore(s.body);
      onChange({ body: text });
      setAsking(false);
      setAsk("");
    } catch (e) {
      setErr(aiErrorText(e));
    }
    setBusy(false);
  };

  return (
    <div className="rounded-2xl border border-slate-700/70 bg-slate-900/30 p-3.5" data-section={s.id}>
      <div className="flex items-center gap-2">
        <span className="w-6 h-6 rounded-lg bg-teal-500/15 text-teal-200 text-xs font-bold flex items-center justify-center flex-shrink-0">{n}</span>
        <input value={s.heading} onChange={(e) => onChange({ heading: e.target.value })} aria-label={`Heading of section ${n}`} placeholder="Section heading" className="flex-1 min-w-0 bg-transparent text-sm font-semibold text-slate-100 placeholder:text-slate-500 focus:outline-none border-b border-transparent focus:border-teal-400 py-1" />
        <button onClick={() => onMove(-1)} disabled={n === 1} className="text-slate-400 hover:text-slate-100 disabled:opacity-30 p-1" aria-label="Move section up"><ArrowUp size={14} /></button>
        <button onClick={() => onMove(1)} disabled={last} className="text-slate-400 hover:text-slate-100 disabled:opacity-30 p-1" aria-label="Move section down"><ArrowDown size={14} /></button>
        {confirm ? (
          <span className="text-xs text-slate-300 flex items-center gap-2">Remove? <button onClick={onRemove} className="font-semibold text-rose-300">Yes</button><button onClick={() => setConfirm(false)} className="text-slate-400">No</button></span>
        ) : (
          <button onClick={() => setConfirm(true)} className="text-slate-400 hover:text-rose-300 p-1" aria-label="Remove section"><Trash2 size={14} /></button>
        )}
      </div>
      <textarea value={s.body} onChange={(e) => onChange({ body: e.target.value })} rows={rowsFor(s.body)} aria-label={`Text of section ${n}`} placeholder="Write this section" className={`${field} leading-relaxed`} />
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {!asking && (
          <button onClick={() => setAsking(true)} disabled={!aiOn || !s.body.trim()} title={aiOn ? "Ask the AI to rewrite this section" : "AI is not connected"} className="text-xs font-medium text-violet-200 hover:text-violet-100 disabled:text-slate-500 flex items-center gap-1.5">
            <Sparkles size={12} /> Improve this section with AI
          </button>
        )}
        {before !== null && !asking && (
          <button onClick={() => { onChange({ body: before }); setBefore(null); }} className="text-xs text-slate-300 hover:text-white flex items-center gap-1.5"><Undo2 size={12} /> Undo the AI change</button>
        )}
      </div>
      {asking && (
        <div className="mt-1 rounded-xl border border-violet-400/20 bg-violet-500/[0.05] p-2.5">
          <div className="flex flex-wrap gap-1.5 mb-2">
            {["Make it shorter", "Make it clearer", "Add more detail", "Turn it into numbered steps"].map((q) => (
              <button key={q} onClick={() => improve(q)} disabled={busy} className="text-xs rounded-full px-2.5 py-1 border border-violet-400/30 text-violet-100 hover:bg-violet-500/15 disabled:opacity-50">{q}</button>
            ))}
          </div>
          <div className="flex gap-2">
            <input value={ask} onChange={(e) => setAsk(e.target.value)} onKeyDown={(e) => e.key === "Enter" && improve(ask)} placeholder="Or say what should change" aria-label="What should change in this section" className="flex-1 min-w-0 rounded-lg border border-slate-700 bg-slate-900/40 px-2.5 py-1.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-violet-400" />
            <button onClick={() => improve(ask)} disabled={busy || !ask.trim()} className="rounded-lg bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white text-xs font-semibold px-3 flex items-center gap-1.5">{busy ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />} Rewrite</button>
            <button onClick={() => { setAsking(false); setErr(""); }} className="text-slate-400 hover:text-slate-200 px-1" aria-label="Cancel"><X size={14} /></button>
          </div>
          {err && <div className="text-xs text-rose-200 mt-1.5">{err}</div>}
        </div>
      )}
    </div>
  );
};

const Editor = ({ draft, user, aiOn, busy, onSave, onSubmit, onRedraft, onRemove }: { draft: PolicyDraft; user: Actor; aiOn: boolean; busy: boolean; onSave: (d: PolicyDraft) => void; onSubmit: (d: PolicyDraft) => void; onRedraft: (d: PolicyDraft) => void; onRemove: () => void }) => {
  // A working copy, saved shortly after each change so typing stays quick.
  const [w, setW] = useState(draft);
  const latest = useRef(w);
  const dirty = useRef(false);
  const saveRef = useRef(onSave);
  useEffect(() => { saveRef.current = onSave; });
  const flush = () => {
    if (!dirty.current) return;
    dirty.current = false;
    saveRef.current({ ...latest.current, updated: nowIso() });
  };
  const change = (patch: Partial<PolicyDraft>) => {
    const next = { ...latest.current, ...patch };
    latest.current = next;
    dirty.current = true;
    setW(next);
  };
  useEffect(() => {
    const t = setTimeout(flush, 500);
    return () => clearTimeout(t);
  }, [w]);
  useEffect(() => flush, []);

  const [confirm, setConfirm] = useState<"redraft" | "remove" | null>(null);
  const sent = returnNote(w);
  const { blockers, warnings } = readiness(w);
  const setSection = (id: string, patch: Partial<PolicyDraftSection>) => change({ sections: w.sections.map((s) => (s.id === id ? { ...s, ...patch } : s)) });
  const move = (i: number, dir: -1 | 1) => {
    const list = [...w.sections];
    [list[i], list[i + dir]] = [list[i + dir], list[i]];
    change({ sections: list });
  };
  const addSection = () => change({ sections: [...w.sections, { id: `s${Math.max(0, ...w.sections.map((s) => parseInt(s.id.slice(1), 10) || 0)) + 1}`, heading: "", body: "" }] });
  const willSkip = w.dept === ORG_WIDE || (user.role === "Department Head" && user.dept === w.dept);

  return (
    <div className="grid lg:grid-cols-3 gap-4 items-start">
      <div className="lg:col-span-2 space-y-3">
        {sent && (
          <div className="rounded-2xl border border-rose-400/30 bg-rose-500/[0.07] px-4 py-3" data-returned>
            <div className="text-sm font-semibold text-rose-100 flex items-center gap-2"><AlertTriangle size={15} /> Sent back for changes by {sent.by}</div>
            <p className="text-sm text-slate-200 mt-1">{sent.note}</p>
            <p className="text-xs text-slate-400 mt-1.5">Make the changes below, then send it for approval again.</p>
          </div>
        )}
        {w.summary && (
          <div className="rounded-2xl border border-violet-400/20 bg-violet-500/[0.05] px-4 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className={boxTitle}>About this draft</span>
              {w.engine && <span className={`text-[11px] rounded-full px-2 py-0.5 ${ENGINE_CLS[w.engine]}`}>{ENGINE_TEXT[w.engine]}</span>}
            </div>
            <p className="text-sm text-slate-300 mt-1.5 leading-relaxed">{w.summary}</p>
          </div>
        )}
        <Box title="Document details">
          <div className="grid sm:grid-cols-4 gap-3">
            <div className="sm:col-span-4"><label className={label} htmlFor="ed-title">Title</label><input id="ed-title" value={w.title} onChange={(e) => change({ title: e.target.value })} className={field} /></div>
            <div className="sm:col-span-2"><label className={label} htmlFor="ed-owner">Owner (role)</label><input id="ed-owner" value={w.owner} onChange={(e) => change({ owner: e.target.value })} className={field} placeholder="e.g. Head of Finance" /></div>
            <div><label className={label} htmlFor="ed-version">Version</label><input id="ed-version" value={w.version} onChange={(e) => change({ version: e.target.value })} className={field} /></div>
            <div><label className={label} htmlFor="ed-review">Next review</label><input id="ed-review" type="date" value={w.reviewDate} onChange={(e) => change({ reviewDate: e.target.value })} className={field} /></div>
          </div>
        </Box>
        {w.sections.map((s, i) => (
          <SectionEditor key={s.id} s={s} n={i + 1} last={i === w.sections.length - 1} doc={w} aiOn={aiOn} onChange={(p) => setSection(s.id, p)} onMove={(dir) => move(i, dir)} onRemove={() => change({ sections: w.sections.filter((x) => x.id !== s.id) })} />
        ))}
        <button onClick={addSection} className={`${ghost} w-full border-dashed`}><Plus size={14} /> Add a section</button>
      </div>

      <div className="space-y-3 lg:sticky lg:top-3">
        <Box title={`Points to confirm (${w.checks.filter((c) => c.done).length}/${w.checks.length})`}>
          {w.checks.length === 0 ? (
            <p className="text-sm text-slate-400">Nothing was flagged. Read the draft through before you send it.</p>
          ) : (
            <>
              <p className="text-xs text-slate-400 mb-2">Things the writer could not know or had to assume. Settle each one in the text, then tick it.</p>
              <div className="space-y-1.5">
                {w.checks.map((c) => (
                  <label key={c.id} className={`flex items-start gap-2.5 rounded-xl border px-3 py-2 cursor-pointer transition-colors ${c.done ? "border-emerald-400/25 bg-emerald-500/[0.05]" : "border-amber-400/30 bg-amber-500/[0.05]"}`}>
                    <input type="checkbox" checked={c.done} onChange={() => change({ checks: w.checks.map((x) => (x.id === c.id ? { ...x, done: !x.done } : x)) })} className="accent-teal-500 mt-0.5" />
                    <span className={`text-sm ${c.done ? "text-slate-400" : "text-slate-100"}`}>{c.text}</span>
                  </label>
                ))}
              </div>
            </>
          )}
        </Box>

        <Box title="Send for approval">
          {blockers.length === 0 ? (
            <div className="text-sm text-emerald-300 flex items-center gap-2"><CheckCircle2 size={15} /> Ready to send.</div>
          ) : (
            <ul className="space-y-1.5" data-blockers>
              {blockers.map((b) => <li key={b} className="text-sm text-slate-200 flex gap-2"><AlertTriangle size={14} className="text-amber-300 mt-0.5 flex-shrink-0" /> {b}</li>)}
            </ul>
          )}
          {warnings.map((x) => <div key={x} className="text-xs text-amber-200 mt-2">Check: {x}</div>)}
          <p className="text-xs text-slate-400 mt-2.5">
            {willSkip
              ? w.dept === ORG_WIDE
                ? "This applies to every department, so it goes straight to the GRC Director for final approval."
                : "You are the department head, so it goes straight to the GRC Director for final approval."
              : `It goes first to ${approver("Department review", w.dept)}, then to the GRC Director for final approval.`}
          </p>
          <button onClick={() => { dirty.current = false; onSubmit({ ...latest.current, updated: nowIso() }); }} disabled={blockers.length > 0 || busy} className={`${primary} w-full mt-3`} data-submit><Send size={14} /> Send for approval</button>
          <button onClick={() => download(w)} className={`${ghost} w-full mt-2`}><Download size={14} /> Download for Word</button>
        </Box>

        <References d={w} />

        <Box title="History"><HistoryList d={w} /></Box>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-1 text-xs">
          {confirm === "redraft" ? (
            <span className="text-slate-300 flex items-center gap-2">Replace the text with a new draft? Your edits will be lost. <button onClick={() => { dirty.current = false; setConfirm(null); onRedraft(latest.current); }} className="font-semibold text-violet-200">Yes, write it again</button><button onClick={() => setConfirm(null)} className="text-slate-400">Cancel</button></span>
          ) : confirm === "remove" ? (
            <span className="text-slate-300 flex items-center gap-2">Remove this draft for good? <button onClick={() => { dirty.current = false; onRemove(); }} className="font-semibold text-rose-300">Yes, remove</button><button onClick={() => setConfirm(null)} className="text-slate-400">Cancel</button></span>
          ) : (
            <>
              <button onClick={() => setConfirm("redraft")} disabled={busy} className="text-slate-400 hover:text-violet-200 flex items-center gap-1.5"><RefreshCw size={12} /> Write it again</button>
              <button onClick={() => setConfirm("remove")} className="text-slate-400 hover:text-rose-300 flex items-center gap-1.5"><Trash2 size={12} /> Remove this draft</button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

/* ─────────────────────────── Step 4 · Approval ─────────────────────────── */

const Route = ({ d }: { d: PolicyDraft }) => (
  <ol className="space-y-2" data-route>
    {approvalStages(d).map((st, i) => (
      <li key={st.key} data-stage={st.key} data-state={st.state}
        className={`rounded-xl border px-3 py-2.5 ${st.state === "current" ? "border-amber-400/40 bg-amber-500/[0.07]" : st.state === "done" ? "border-emerald-400/25 bg-emerald-500/[0.05]" : "border-slate-700/70"}`}>
        <div className="flex items-center gap-2">
          <span className={`w-5 h-5 rounded-full text-[11px] font-bold flex items-center justify-center flex-shrink-0 ${st.state === "done" ? "bg-emerald-600/80 text-white" : st.state === "current" ? "bg-amber-400 text-slate-900" : "bg-slate-700 text-slate-300"}`}>
            {st.state === "done" ? <Check size={12} /> : i + 1}
          </span>
          <span className="text-sm font-semibold text-slate-100">{st.key}</span>
          <span className={`ml-auto text-[11px] rounded-full px-2 py-0.5 ${st.state === "done" ? "bg-emerald-500/15 text-emerald-200" : st.state === "current" ? "bg-amber-500/20 text-amber-100" : "bg-slate-700/60 text-slate-300"}`}>
            {st.state === "done" ? "Approved" : st.state === "current" ? "Waiting" : st.state === "skipped" ? "Not needed" : "Next"}
          </span>
        </div>
        <div className="text-xs text-slate-400 mt-1 pl-7">
          {st.state === "done" && st.event ? `${st.event.by} · ${day(st.event.at)}` : st.state === "skipped" ? (d.dept === ORG_WIDE ? "Applies to every department" : "Sent by the department head") : `By ${approver(st.key, d.dept)}`}
        </div>
      </li>
    ))}
  </ol>
);

const Approval = ({ d, user, onDecide, onWithdraw }: { d: PolicyDraft; user: Actor; onDecide: (decision: "approve" | "return", note: string) => void; onWithdraw: () => void }) => {
  const [note, setNote] = useState("");
  const [err, setErr] = useState("");
  const who = canDecide(d, user);
  const stage = d.status as "Department review" | "Final approval";
  const mayWithdraw = user.role === "GRC Administrator" || user.dept === d.dept;
  const sendBack = () => {
    if (!note.trim()) return setErr("Say what needs to change, so the author knows what to do.");
    onDecide("return", note);
  };
  return (
    <div className="grid lg:grid-cols-3 gap-4 items-start">
      <div className="lg:col-span-2 space-y-3">
        {d.summary && <div className="rounded-2xl border border-slate-700/70 bg-slate-900/30 px-4 py-3"><div className={boxTitle}>In short</div><p className="text-sm text-slate-300 mt-1.5 leading-relaxed">{d.summary}</p></div>}
        <DocPreview d={d} />
      </div>
      <div className="space-y-3 lg:sticky lg:top-3">
        <Box title="Approval route"><Route d={d} /></Box>
        {who ? (
          <Box title="Your decision" className="border-teal-400/40">
            <p className="text-xs text-slate-400 mb-2">
              {who.onBehalf ? `This is waiting for ${approver(stage, d.dept)}. As GRC administrator you can decide on their behalf; that is recorded in the history.` : stage === "Final approval" ? "Approving publishes this document to the library." : "Approving sends this on to the GRC Director for final approval."}
            </p>
            <label className={label} htmlFor="ap-note">Comment (needed if you send it back)</label>
            <textarea id="ap-note" value={note} onChange={(e) => { setNote(e.target.value); setErr(""); }} rows={3} className={field} placeholder="e.g. Please add who approves exceptions." />
            {err && <div className="text-xs text-amber-200 mt-1.5">{err}</div>}
            <button onClick={() => onDecide("approve", note)} className={`${primary} w-full mt-3`} data-approve><CheckCircle2 size={14} /> {stage === "Final approval" ? "Approve and publish" : who.onBehalf ? "Approve on their behalf" : "Approve"}</button>
            <button onClick={sendBack} className={`${ghost} w-full mt-2 hover:border-rose-400`} data-return><Undo2 size={14} /> Send back for changes</button>
          </Box>
        ) : (
          <Box title="Waiting for a decision">
            <div className="text-sm text-slate-200 flex items-start gap-2"><Clock size={15} className="text-amber-300 mt-0.5 flex-shrink-0" /> With {approver(stage, d.dept)}.</div>
            <p className="text-xs text-slate-500 mt-2">In this demo you can act as them: use the role selector at the top right ({stage === "Final approval" ? "GRC Administrator" : `Department Head, then ${d.dept}`}).</p>
          </Box>
        )}
        <Box title="History"><HistoryList d={d} /></Box>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => download(d)} className={`${ghost} flex-1`}><Download size={14} /> Download for Word</button>
          {mayWithdraw && <button onClick={onWithdraw} className={`${ghost} flex-1`} data-withdraw><PenLine size={14} /> Withdraw to edit</button>}
        </div>
        <References d={d} />
      </div>
    </div>
  );
};

/* ─────────────────────────── Studio ─────────────────────────── */

export const DraftStudio = ({ deptScope, connected, view, setView, onPublished, openInLibrary }: Props) => {
  const drafts = useGrc((s) => s.policyDrafts);
  const user = useGrc((s) => s.user);
  const { saveDraft, removeDraft, submitDraft, withdrawDraft, decideDraft, log } = useGrc.getState();
  const [busy, setBusy] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const visible = drafts.filter((d) => canSee(d, user));
  const draft = view.kind === "draft" ? visible.find((d) => d.id === view.id) : undefined;
  const logDraft = (d: PolicyDraft, action: string, category: string, detail: string) => log({ action, object: d.id, module: "Policies & Procedures", category, dept: d.dept === ORG_WIDE ? undefined : d.dept, detail });

  const write = async (d: PolicyDraft, templateOnly = false) => {
    setBusy(d.id);
    setErrors((e) => ({ ...e, [d.id]: "" }));
    const req: DraftRequest = { title: d.title, type: d.type, dept: d.dept, owner: d.owner, purpose: d.purpose, standards: d.standards, context: d.context, sourceName: d.sourceName, sourceText: d.sourceText };
    try {
      const { engine, result } = templateOnly ? { engine: "template" as const, result: starterDraft(req) } : await draftPolicy(req);
      // The request may have been edited or removed while the draft was being written.
      const current = useGrc.getState().policyDrafts.find((x) => x.id === d.id);
      if (current) {
        const next = applyResult(current, engine, result, useGrc.getState().user, nowIso());
        saveDraft(next);
        logDraft(next, "drafted", "Record created", `${engine === "ai" ? "AI wrote" : "Starter template created for"} the ${d.type.toLowerCase()} "${d.title}"`);
        toast(engine === "ai" ? "The draft is ready to finalize" : "AI is not connected, so a starter template was created", engine === "ai" ? "success" : "info");
      }
    } catch (e) {
      setErrors((x) => ({ ...x, [d.id]: aiErrorText(e) }));
    }
    setBusy(null);
  };

  const create = (req: DraftRequest) => {
    const d = newDraft(req, drafts, user, nowIso());
    saveDraft(d);
    logDraft(d, "requested", "Record created", `Requested the ${d.type.toLowerCase()} "${d.title}"${d.replacesId ? ` (revision of ${d.replacesId})` : ""}`);
    setView({ kind: "draft", id: d.id });
    void write(d);
  };

  const send = (d: PolicyDraft) => {
    saveDraft(d);
    const next = submitDraft(d.id);
    if (!next || next.status === d.status) return;
    logDraft(next, "submitted", "Approval", `Sent "${next.title}" for ${next.status.toLowerCase()}`);
    toast(`Sent for approval. It is now with ${approver(next.status as "Department review" | "Final approval", next.dept)}.`);
  };

  const decideOn = (d: PolicyDraft, decision: "approve" | "return", note: string) => {
    const { draft: next, published } = decideDraft(d.id, decision, note);
    if (!next || next === d) return;
    if (published) {
      logDraft(next, "approved", "Approval", `Approved and published "${next.title}" as ${published.id} v${published.version}`);
      toast(`Approved and published to the library as ${published.id}`);
      onPublished(published);
    } else if (decision === "return") {
      logDraft(next, "returned", "Approval", `Sent "${next.title}" back for changes`);
      toast("Sent back to the author with your comment", "info");
    } else {
      logDraft(next, "approved", "Approval", `Department review of "${next.title}" approved`);
      toast("Approved. It is now with the GRC Director for final approval.");
    }
  };

  /* ── One draft ── */
  if (view.kind === "draft" && draft) {
    const step = draftStep(draft);
    const isBusy = busy === draft.id;
    const editable = canEdit(draft, user);
    return (
      <div className="space-y-4" data-draft={draft.id}>
        <button onClick={() => setView({ kind: "list" })} className="text-sm text-teal-300 hover:text-teal-200 flex items-center gap-1.5"><ArrowLeft size={14} /> All drafts</button>
        <Card className="p-5">
          <div className="flex flex-wrap items-start gap-3 mb-4">
            <div className="flex-1 min-w-[240px]">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs text-slate-400">{draft.id}</span>
                <span className={`text-[11px] rounded-full px-2 py-0.5 font-medium ${draft.type === "Policy" ? "bg-teal-500/15 text-teal-200" : "bg-sky-500/15 text-sky-200"}`}>{draft.type}</span>
                <span className={`text-[11px] rounded-full px-2 py-0.5 font-medium ${STATUS_CLS[draft.status]}`} data-status>{draft.status}</span>
              </div>
              <h2 className="text-lg font-semibold text-white mt-1">{draft.title}</h2>
              <div className="text-xs text-slate-400 mt-0.5">{deptLabel(draft.dept)} · requested by {draft.requestedBy} on {day(draft.created)}{draft.replacesId ? ` · revises ${draft.replacesId}` : ""}</div>
            </div>
            <div className="text-sm text-slate-300 flex items-center gap-2"><ChevronRight size={14} className="text-teal-300" /> {isBusy ? "Writing the draft…" : nextText(draft)}</div>
          </div>
          <Flow current={step} />
        </Card>

        {step === 2 && (
          <Card className="p-6">
            {isBusy ? (
              <div className="flex items-center gap-3 text-violet-100"><Loader2 size={20} className="animate-spin" /><div><div className="font-semibold">Writing the draft…</div><div className="text-sm text-slate-400">This usually takes a minute or two. You can leave this page and come back.</div></div></div>
            ) : (
              <div>
                <div className="font-semibold text-slate-100">The draft has not been written yet</div>
                {errors[draft.id] ? <div className="mt-2 text-sm text-rose-200 bg-rose-500/10 border border-rose-400/20 rounded-xl px-3 py-2 flex items-start gap-2"><AlertTriangle size={15} className="mt-0.5 flex-shrink-0" /> {errors[draft.id]}</div> : <p className="text-sm text-slate-400 mt-1">The request is saved. Write the draft when you are ready.</p>}
                {editable && (
                  <div className="flex flex-wrap gap-2 mt-4">
                    <button onClick={() => write(draft)} className={primary}><Sparkles size={14} /> {errors[draft.id] ? "Try again" : "Write the draft"}</button>
                    <button onClick={() => write(draft, true)} className={ghost}>Use a starter template instead</button>
                    <button onClick={() => { removeDraft(draft.id); setView({ kind: "list" }); }} className={`${ghost} hover:border-rose-400`}><Trash2 size={14} /> Remove this request</button>
                  </div>
                )}
              </div>
            )}
          </Card>
        )}

        {step === 3 && (editable ? (
          isBusy ? (
            <Card className="p-6 flex items-center gap-3 text-violet-100"><Loader2 size={20} className="animate-spin" /><div><div className="font-semibold">Writing it again…</div><div className="text-sm text-slate-400">This usually takes a minute or two.</div></div></Card>
          ) : (
            <>
              {errors[draft.id] && <div className="text-sm text-rose-200 bg-rose-500/10 border border-rose-400/20 rounded-xl px-3 py-2 flex items-start gap-2"><AlertTriangle size={15} className="mt-0.5 flex-shrink-0" /> {errors[draft.id]}</div>}
              <Editor
                key={`${draft.id}:${draft.history.length}`}
                draft={draft}
                user={user}
                aiOn={connected === true}
                busy={isBusy}
                onSave={saveDraft}
                onSubmit={send}
                onRedraft={(d) => { saveDraft(d); void write(d); }}
                onRemove={() => { removeDraft(draft.id); logDraft(draft, "removed", "Configuration", `Removed the draft "${draft.title}"`); setView({ kind: "list" }); }}
              />
            </>
          )
        ) : (
          <DocPreview d={draft} />
        ))}

        {step === 4 && (
          <Approval
            key={`${draft.id}:${draft.status}`}
            d={draft}
            user={user}
            onDecide={(decision, note) => decideOn(draft, decision, note)}
            onWithdraw={() => { withdrawDraft(draft.id); logDraft(draft, "withdrawn", "Approval", `Withdrew "${draft.title}" from approval to edit it`); toast("Withdrawn. You can edit it and send it again.", "info"); }}
          />
        )}

        {step === 5 && (
          <div className="grid lg:grid-cols-3 gap-4 items-start">
            <div className="lg:col-span-2 space-y-3">
              <div className="rounded-2xl border border-emerald-400/30 bg-emerald-500/[0.07] px-4 py-3 flex flex-wrap items-center gap-3" data-published>
                <CheckCircle2 size={18} className="text-emerald-300" />
                <div className="flex-1 min-w-[220px]">
                  <div className="text-sm font-semibold text-emerald-100">Approved and published as {draft.publishedId} · version {draft.version}</div>
                  <div className="text-xs text-slate-300">It is in the document library, where it is read for the risks it creates.</div>
                </div>
                {draft.publishedId && <button onClick={() => openInLibrary(draft.publishedId!)} className={ghost}>Open in the library</button>}
              </div>
              <DocPreview d={draft} />
            </div>
            <div className="space-y-3">
              <Box title="Approval route"><Route d={draft} /></Box>
              <Box title="History"><HistoryList d={draft} /></Box>
              <button onClick={() => download(draft)} className={`${ghost} w-full`}><Download size={14} /> Download for Word</button>
              <References d={draft} />
            </div>
          </div>
        )}
      </div>
    );
  }

  /* ── New request ── */
  if (view.kind === "new") {
    return (
      <div className="space-y-4">
        <button onClick={() => setView({ kind: "list" })} className="text-sm text-teal-300 hover:text-teal-200 flex items-center gap-1.5"><ArrowLeft size={14} /> All drafts</button>
        <Flow current={1} />
        <RequestForm seed={view.seed} deptScope={deptScope} connected={connected} onCancel={() => setView({ kind: "list" })} onCreate={create} />
      </div>
    );
  }

  /* ── All drafts ── */
  const mine = visible.filter((d) => needsMe(d, user));
  const groups: { title: string; hint: string; rows: PolicyDraft[] }[] = [
    { title: "Waiting for you", hint: "Approvals to give, and drafts sent back to you.", rows: mine },
    { title: "In progress", hint: "Being written, finalized or with an approver.", rows: visible.filter((d) => d.status !== "Published" && !mine.includes(d)) },
    { title: "Published", hint: "Approved and now in the document library.", rows: visible.filter((d) => d.status === "Published") },
  ];

  return (
    <div className="space-y-4">
      <Card className="p-5">
        <div className="flex flex-wrap items-center gap-4 mb-4">
          <div className="w-11 h-11 rounded-2xl flex items-center justify-center flex-shrink-0" style={{ background: "rgba(167,139,250,.14)", color: "#c4b5fd" }}><Sparkles size={20} /></div>
          <div className="flex-1 min-w-[260px]">
            <div className="font-semibold text-slate-100">Need a new policy or procedure?</div>
            <p className="text-sm text-slate-400 mt-0.5">Say what you need and the AI assistant writes a first draft based on good practice and the standards you choose. You finalize it, and it is approved here before it joins the library.</p>
          </div>
          <button onClick={() => setView({ kind: "new" })} className={primary} data-start><Plus size={15} /> Start a new document</button>
        </div>
        <Flow current={null} />
        {connected === false && <p className="text-xs text-amber-200 mt-3">AI is not connected on this site yet, so new requests start from a template to fill in. The rest of the workflow works the same.</p>}
      </Card>

      {groups.map((g) => (
        <Card key={g.title} className="p-5" >
          <div className="flex items-baseline gap-2 mb-3">
            <div className="font-semibold text-slate-100">{g.title}</div>
            <span className="text-xs rounded-full px-2 py-0.5 bg-slate-700/60 text-slate-300">{g.rows.length}</span>
            <span className="text-xs text-slate-500">{g.hint}</span>
          </div>
          {g.rows.length === 0 ? (
            <div className="text-sm text-slate-500">{g.title === "Waiting for you" ? "Nothing needs your attention." : "Nothing here yet."}</div>
          ) : (
            <div className="space-y-2" data-group={g.title}>
              {g.rows.map((d) => (
                <button key={d.id} onClick={() => setView({ kind: "draft", id: d.id })} data-draft-row={d.id} className="w-full text-left rounded-xl border border-slate-700 hover:border-teal-400/60 px-4 py-3 flex flex-wrap items-center gap-x-4 gap-y-2 transition-colors">
                  <FileText size={18} className={d.type === "Policy" ? "text-teal-300" : "text-sky-300"} />
                  <div className="flex-1 min-w-[220px]">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-slate-100">{d.title}</span>
                      <span className={`text-[11px] rounded-full px-2 py-0.5 font-medium ${d.type === "Policy" ? "bg-teal-500/15 text-teal-200" : "bg-sky-500/15 text-sky-200"}`}>{d.type}</span>
                    </div>
                    <div className="text-xs text-slate-400 mt-0.5">{d.id} · {deptLabel(d.dept)} · requested by {d.requestedBy}</div>
                  </div>
                  <div className="text-right">
                    <span className={`text-[11px] rounded-full px-2 py-0.5 font-medium ${STATUS_CLS[d.status]}`}>{d.status}</span>
                    <div className="text-xs text-slate-400 mt-1">{busy === d.id ? "Writing the draft…" : nextText(d)}</div>
                  </div>
                  <div className="hidden md:flex items-center gap-1" aria-label={`Step ${draftStep(d)} of 5`}>
                    {DRAFT_STEPS.map((s) => <span key={s.n} className={`w-5 h-1.5 rounded-full ${s.n <= draftStep(d) ? (d.status === "Published" ? "bg-emerald-400" : "bg-teal-400") : "bg-slate-700"}`} />)}
                  </div>
                  <ChevronRight size={16} className="text-slate-500" />
                </button>
              ))}
            </div>
          )}
        </Card>
      ))}
    </div>
  );
};
