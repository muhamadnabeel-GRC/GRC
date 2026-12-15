"use client";

/**
 * Policies & Procedures → the document library, and the way into drafting.
 *
 * A document here is approved (it came through the approval route), imported
 * (brought in, not approved in this system yet) or retired. Nothing is deleted.
 * The rules live in lib/policyLibrary and lib/policyDraft; this screen asks the
 * store to apply them and shows the reason when something is refused.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Archive, BadgeCheck, CalendarClock, CheckCircle2, ChevronDown, FileInput, FileText, History, Loader2, PenLine, RefreshCw, ScrollText, Search, Send, Sparkles, Upload, X } from "lucide-react";
import { SuggestionCard } from "@/components/policies/SuggestionCard";
import { Card } from "@/components/ui/Card";
import { CardBand } from "@/components/ui/CardBand";
import { GuideNote, MoreInfo } from "@/components/ui/InfoTip";
import { ChangeHistory } from "@/components/workflow/ChangeHistory";
import { DEPTS } from "@/data/org";
import { aiConnected, aiErrorText, extractDocumentText, reviewPolicy } from "@/lib/ai";
import { approverName, bumpVersion, canSee, canStartDraft, currentApprover, docAllowed, needsMe, openDraftFor, statusLabel } from "@/lib/policyDraft";
import { DOC_STATE_TEXT, REVIEW_DUE_DAYS, canImport, docHistory, docState, isCurrent, isSpecialist, reviewStatus, versionsOf } from "@/lib/policyLibrary";
import { MAX_DOC_CHARS, ORG_WIDE } from "@/lib/policyReview";
import { toast } from "@/lib/toast";
import { DraftStudio, type StudioView } from "@/modules/policies/DraftStudio";
import { useGrc } from "@/store/grc";
import type { DeptScope, Navigate, PolicyDoc, PolicyDocType, PolicyReviewEngine, Risk } from "@/types/domain";

interface Props {
  risks: Risk[];
  deptScope: DeptScope;
  navigate: Navigate;
  openRisk: (r: Risk) => void;
  /** Which of the module's two areas is showing; kept by the app so links can open either. */
  tab?: PolicyTab;
  setTab?: (t: PolicyTab) => void;
}

export const POLICY_TABS = ["Document library", "Drafting & approvals"] as const;
export type PolicyTab = (typeof POLICY_TABS)[number];

const ENGINE_LABEL: Record<PolicyReviewEngine, { text: string; cls: string }> = {
  ai: { text: "Read by AI", cls: "bg-violet-500/15 text-violet-200" },
  basic: { text: "Basic keyword scan · AI not connected", cls: "bg-amber-500/15 text-amber-200" },
  sample: { text: "Sample reading (demo data)", cls: "bg-slate-600/40 text-slate-300" },
};

const STATE_CLS = {
  Approved: "bg-emerald-500/15 text-emerald-200",
  Imported: "bg-amber-500/15 text-amber-200",
  Retired: "bg-slate-600/40 text-slate-300",
} as const;

/** Which documents the list shows. */
const SHOW = ["Current", "Imported, not approved", "Review due or overdue", "Retired"] as const;
type Show = (typeof SHOW)[number];

const field = "mt-1 w-full rounded-xl border border-slate-700 bg-slate-900/40 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-teal-400";
const label = "text-xs font-medium text-slate-400";
const boxTitle = "text-xs font-semibold text-slate-200 uppercase tracking-wide";
const smallBtn = "text-xs font-semibold rounded-lg px-3 py-1.5 flex items-center gap-1.5 transition-colors disabled:opacity-50";
const deptLabel = (d: string) => (d === ORG_WIDE ? "All departments" : d);
const blank = (dept: string) => ({ title: "", type: "Policy" as PolicyDocType, dept, owner: "", version: "1.0", reviewDate: "", text: "", fileName: "" });

export const Policies = ({ risks, deptScope, navigate, openRisk, tab: tabProp, setTab: setTabProp }: Props) => {
  const [ownTab, setOwnTab] = useState<PolicyTab>("Document library");
  const tab = tabProp ?? ownTab;
  const setTab = setTabProp ?? setOwnTab;
  const [studio, setStudio] = useState<StudioView>({ kind: "list" });
  const drafts = useGrc((s) => s.policyDrafts);
  const user = useGrc((s) => s.user);
  const policies = useGrc((s) => s.policies);
  const suggestions = useGrc((s) => s.policySuggestions);
  const { importPolicy, retirePolicy, draftFromPolicy, setPolicyReview, setSuggestionStatus, setDraftSuggestion, log } = useGrc.getState();

  const [today] = useState(() => new Date().toISOString().slice(0, 10));
  const [connected, setConnected] = useState<boolean | null>(null);
  useEffect(() => {
    let on = true;
    aiConnected().then((c) => on && setConnected(c));
    return () => { on = false; };
  }, []);

  // Who may bring a document in, and for which department.
  const mayImport = canImport(user);
  const importDepts = isSpecialist(user) ? [ORG_WIDE, ...DEPTS] : [user.dept];
  const mayDraft = canStartDraft(user);

  const [dept, setDept] = useState<string>("All");
  const [show, setShow] = useState<Show>("Current");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState(() => blank(importDepts[0]));
  const [reading, setReading] = useState(false);
  const [formErr, setFormErr] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [retiring, setRetiring] = useState<{ id: string; reason: string; error: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // A department sees its own documents plus those that apply to everyone.
  const inScope = (d: string) => !deptScope || d === deptScope || d === ORG_WIDE;
  const scoped = policies.filter((d) => inScope(d.dept));
  const current = scoped.filter(isCurrent);
  const count: Record<Show, number> = {
    Current: current.length,
    "Imported, not approved": current.filter((d) => docState(d) === "Imported").length,
    "Review due or overdue": current.filter((d) => ["due", "overdue"].includes(reviewStatus(d, today).state)).length,
    Retired: scoped.length - current.length,
  };
  const overdue = current.filter((d) => reviewStatus(d, today).state === "overdue").length;
  const shows = (d: PolicyDoc) =>
    show === "Retired" ? !isCurrent(d) : isCurrent(d) && (show === "Current" || (show === "Imported, not approved" ? docState(d) === "Imported" : ["due", "overdue"].includes(reviewStatus(d, today).state)));
  const docs = useMemo(
    () => policies.filter((d) => inScope(d.dept) && shows(d) && (dept === "All" || d.dept === dept) && (!q.trim() || `${d.title} ${d.owner} ${d.id}`.toLowerCase().includes(q.trim().toLowerCase()))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [policies, dept, q, deptScope, show, today],
  );
  const scopedSug = suggestions.filter((s) => inScope(s.dept) && current.some((d) => d.id === s.docId));
  const tiles: { n: number; l: string; c: string; go?: Show }[] = [
    { n: count.Current, l: "Current documents", c: "#27645d", go: "Current" },
    { n: count["Imported, not approved"], l: "Imported, not approved here", c: "#885d29", go: "Imported, not approved" },
    { n: overdue, l: overdue === 1 ? "Review overdue" : "Reviews overdue", c: "#a04a4a", go: "Review due or overdue" },
    { n: scopedSug.filter((s) => s.status === "new").length, l: "Suggested risks to look at", c: "#86495f" },
    { n: scopedSug.filter((s) => s.status === "added").length, l: "Added to the risk register", c: "#2f775a" },
  ];

  /** Have the document's text read for the risks it raises (by the AI service, or a keyword scan when that is not connected). */
  const review = async (doc: PolicyDoc) => {
    setBusy(doc.id);
    setErrors((e) => ({ ...e, [doc.id]: "" }));
    setOpen(doc.id);
    try {
      const existing = risks.filter((r) => doc.dept === ORG_WIDE || r.dept === doc.dept || r.tier === 1).map((r) => r.title);
      const { engine, result } = await reviewPolicy({ title: doc.title, type: doc.type, dept: doc.dept, text: doc.text }, DEPTS, existing);
      setPolicyReview(doc.id, engine, result);
      log({ action: "read for risks", object: doc.id, module: "Policies & Procedures", category: "Assessment", dept: doc.dept === ORG_WIDE ? undefined : doc.dept, detail: `${engine === "ai" ? "AI reading" : "Basic keyword scan"} of "${doc.title}" suggested ${result.risks.length} risk${result.risks.length === 1 ? "" : "s"}` });
      toast(engine === "ai" ? `Reading finished: ${result.risks.length} suggested risk${result.risks.length === 1 ? "" : "s"}` : "AI is not connected, so a basic keyword scan was used", engine === "ai" ? "success" : "info");
    } catch (e) {
      setErrors((x) => ({ ...x, [doc.id]: aiErrorText(e) }));
    }
    setBusy(null);
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setReading(true);
    setFormErr("");
    try {
      const { text, truncated } = await extractDocumentText(file);
      setForm((f) => ({ ...f, text, fileName: file.name, title: f.title || file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ") }));
      if (truncated) setFormErr("This is a long document. Only the first part is kept; split it into parts to cover the rest.");
    } catch (e) {
      setFormErr(aiErrorText(e));
    }
    setReading(false);
    if (fileRef.current) fileRef.current.value = "";
  };

  const save = () => {
    const res = importPolicy({ title: form.title, type: form.type, dept: importDepts.includes(form.dept) ? form.dept : importDepts[0], owner: form.owner, version: form.version, reviewDate: form.reviewDate, text: form.text, fileName: form.fileName || undefined });
    if (!res.ok) return setFormErr(res.error);
    setAdding(false);
    setForm(blank(importDepts[0]));
    setFormErr("");
    setShow("Current");
    toast(`Imported as ${res.doc.id}. It is marked as not approved in this system until it is sent for approval here.`, "info");
    void review(res.doc);
  };

  // Drafts that need this person: approvals to give, and drafts sent back to them.
  const waiting = drafts.filter((d) => needsMe(d, user)).length;
  const inProgress = drafts.filter((d) => canSee(d, user) && d.status !== "Published").length;

  const startDraft = (seed?: StudioView & { kind: "new" }) => {
    setAdding(false);
    setStudio(seed ?? { kind: "new" });
    setTab("Drafting & approvals");
  };
  const openDraft = (id: string) => {
    setAdding(false);
    setStudio({ kind: "draft", id });
    setTab("Drafting & approvals");
  };
  const revise = (d: PolicyDoc) =>
    startDraft({
      kind: "new",
      seed: {
        title: d.title,
        type: d.type,
        dept: d.dept,
        owner: d.owner,
        purpose: "Review and update this document: improve its structure and wording, and fill any gaps against good practice.",
        standards: d.standards ?? [],
        sourceName: d.fileName ?? `${d.id} · current version ${d.version}`,
        sourceText: d.text,
        replacesId: d.id,
        version: bumpVersion(d.version),
      },
    });
  /** Start a draft from the document with its text unchanged, ready to go along the approval route. */
  const sendAsIs = (d: PolicyDoc) => {
    const res = draftFromPolicy(d.id);
    if (!res.ok) return toast(res.error, "error");
    toast(`${res.draft.id} started with the text unchanged. Check it, then send it for approval.`, "info");
    openDraft(res.draft.id);
  };
  const retire = () => {
    if (!retiring) return;
    const res = retirePolicy(retiring.id, retiring.reason);
    if (!res.ok) return setRetiring({ ...retiring, error: res.error });
    setRetiring(null);
    toast(`${res.doc.id} retired. It stays in the library under "Retired".`, "info");
  };
  const openInLibrary = (id: string) => {
    setDept("All");
    setQ("");
    setShow(policies.find((d) => d.id === id)?.retired ? "Retired" : "Current");
    setOpen(id);
    setTab("Document library");
  };

  const takeSuggestion = (id: string) => {
    setDraftSuggestion(id);
    navigate({ module: "Enterprise Risk", tab: "Identify a Risk" });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start gap-4">
        <div className="flex items-start gap-3 flex-1 min-w-[260px]">
          <div className="w-11 h-11 rounded-2xl flex items-center justify-center flex-shrink-0" style={{ background: "rgba(65,155,144,0.12)", color: "#27645d" }}><ScrollText size={20} /></div>
          <div>
            <h1 className="text-xl font-semibold text-slate-100">Policies &amp; Procedures</h1>
            <p className="text-sm text-slate-400 mt-0.5 max-w-2xl">Draft, approve and keep your policies and procedures here. Each one is read for the risks it raises, and those risks are offered to the right department when it identifies risks.</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {connected !== null && (
            <span className={`text-xs rounded-full px-2.5 py-1 flex items-center gap-1.5 ${connected ? "bg-violet-500/15 text-violet-200" : "bg-amber-500/15 text-amber-200"}`} title={connected ? "Documents are read by the AI service." : "Until the AI service is connected, documents get a basic keyword scan only."}>
              <Sparkles size={12} /> {connected ? "AI reading is on" : "AI not connected · basic scan only"}
            </span>
          )}
          {mayDraft && <button onClick={() => startDraft()} className="bg-violet-600 hover:bg-violet-700 shadow-sm text-white rounded-xl px-4 py-2 text-sm font-semibold transition-colors flex items-center gap-2" data-draft-with-ai><Sparkles size={15} /> Draft with AI</button>}
          {mayImport && <button onClick={() => { setTab("Document library"); setAdding((v) => !v); setFormErr(""); }} className="btn-primary text-white rounded-xl px-4 py-2 text-sm font-semibold transition-colors flex items-center gap-2" data-import><FileInput size={15} /> Import a document</button>}
        </div>
      </div>

      <div data-tabbar role="tablist" className="flex gap-1 flex-wrap rounded-2xl p-1 w-fit max-w-full bg-inset-2 border border-line shadow-[inset_0_1px_2px_rgba(44, 46, 58,0.08)]">
        {POLICY_TABS.map((t) => {
          const n = t === "Document library" ? count.Current : inProgress;
          const on = tab === t;
          return (
            <button key={t} role="tab" aria-selected={on} onClick={() => setTab(t)} className={`px-3.5 py-1.5 rounded-xl text-sm font-medium flex items-center gap-2 ${on ? "btn-primary" : "text-slate-400"}`}>
              {t}
              <span className={`text-[11px] rounded-full px-1.5 py-0.5 ${on ? "bg-white/20 text-white" : "bg-inset-2 text-slate-300"}`} title={t === "Document library" ? "Current documents" : "Drafts in progress"}>{n}</span>
              {t === "Drafting & approvals" && waiting > 0 && <span className="text-[11px] rounded-full px-1.5 py-0.5 font-semibold" style={{ background: "#e8c879", color: "#372b10" }}>{waiting} waiting for your action</span>}
            </button>
          );
        })}
      </div>

      {tab === "Drafting & approvals" && (
        <DraftStudio deptScope={deptScope} connected={connected} view={studio} setView={setStudio} onPublished={(doc) => { if (!doc.review) void review(doc); }} openInLibrary={openInLibrary} />
      )}

      {tab === "Document library" && (<>

      <div className="grid md:grid-cols-3 gap-3">
        <GuideNote icon={<span className="w-5 h-5 rounded-full bg-teal-600 text-white text-[11px] font-bold flex items-center justify-center">1</span>} title="Write it or bring it in">Draft a new document, or import one you already have. An imported document is marked as not approved here until it is sent for approval.</GuideNote>
        <GuideNote tone="violet" icon={<span className="w-5 h-5 rounded-full bg-violet-600 text-white text-[11px] font-bold flex items-center justify-center">2</span>} title="Approved by someone else">Each document follows its approval route. Whoever wrote or sent it cannot approve it.</GuideNote>
        <GuideNote tone="amber" icon={<span className="w-5 h-5 rounded-full bg-amber-500 text-ink text-[11px] font-bold flex items-center justify-center">3</span>} title="Read for risks, and you decide">The text is read for the risks it raises. Nothing joins the risk register until someone accepts a suggestion.</GuideNote>
      </div>

      {adding && mayImport && (
        <Card className="p-5">
          <div className="flex items-start justify-between gap-3 mb-4">
            <div>
              <div className="font-semibold text-slate-100">Import an existing policy or procedure</div>
              <p className="text-sm text-slate-400 mt-0.5 max-w-3xl">Use this for a document that already exists. It is kept as <span className="text-amber-200 font-medium">{DOC_STATE_TEXT.Imported}</span>, with your name and today&apos;s date, until it is sent for approval here.</p>
            </div>
            <button onClick={() => setAdding(false)} className="text-slate-400 hover:text-slate-200" aria-label="Close"><X size={16} /></button>
          </div>
          <div className="grid lg:grid-cols-2 gap-5">
            <div className="space-y-3">
              <div>
                <label className={label} htmlFor="imp-title">Title</label>
                <input id="imp-title" value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} className={field} placeholder="e.g. Leave and Attendance Procedure" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={label}>What is it?</label>
                  <div className="mt-1 grid grid-cols-2 gap-1 rounded-xl border border-slate-700 p-1">
                    {(["Policy", "Procedure"] as const).map((t) => (
                      <button key={t} type="button" onClick={() => setForm((f) => ({ ...f, type: t }))} className={`rounded-lg py-1.5 text-sm font-medium transition-colors ${form.type === t ? "bg-teal-600 text-white" : "text-slate-300 hover:text-slate-50"}`}>{t}</button>
                    ))}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">{form.type === "Policy" ? "A policy says what must be done and why." : "A procedure says how the work is done, step by step."}</div>
                </div>
                <div>
                  <label className={label} htmlFor="imp-dept">Belongs to</label>
                  <select id="imp-dept" value={importDepts.includes(form.dept) ? form.dept : importDepts[0]} disabled={importDepts.length === 1} onChange={(e) => setForm((f) => ({ ...f, dept: e.target.value }))} className={`${field} disabled:text-slate-500`}>
                    {importDepts.map((d) => <option key={d} value={d}>{deptLabel(d)}</option>)}
                  </select>
                  <div className="text-[11px] text-slate-500 mt-1">{importDepts.length === 1 ? "You can import for your own department." : "Suggested risks go to this department."}</div>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div><label className={label} htmlFor="imp-owner">Owner (role)</label><input id="imp-owner" value={form.owner} onChange={(e) => setForm((f) => ({ ...f, owner: e.target.value }))} className={field} placeholder="e.g. Head of Finance" /></div>
                <div><label className={label} htmlFor="imp-version">Version</label><input id="imp-version" value={form.version} onChange={(e) => setForm((f) => ({ ...f, version: e.target.value }))} className={field} /></div>
                <div><label className={label} htmlFor="imp-review">Next review date</label><input id="imp-review" type="date" value={form.reviewDate} onChange={(e) => setForm((f) => ({ ...f, reviewDate: e.target.value }))} className={field} /></div>
              </div>
              <MoreInfo label="If you leave the review date empty">A policy is reviewed every two years and a procedure every year, counted from today. Enter a date only if this document sets a different one.</MoreInfo>
            </div>
            <div>
              <div className="flex items-center justify-between">
                <label className={label}>Document text</label>
                <span className="text-[11px] text-slate-500">{form.text.length.toLocaleString()} characters{form.text.length > MAX_DOC_CHARS ? " · too long, will be cut" : ""}</span>
              </div>
              <input ref={fileRef} type="file" accept=".pdf,.docx,.txt,.md" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
              <button type="button" onClick={() => fileRef.current?.click()} disabled={reading} className="mt-1 w-full rounded-xl border border-dashed border-slate-600 hover:border-teal-400 px-3 py-3 text-sm text-slate-300 flex items-center justify-center gap-2 transition-colors disabled:opacity-60">
                {reading ? <><Loader2 size={15} className="animate-spin" /> Reading the file…</> : <><Upload size={15} /> {form.fileName ? `${form.fileName} · choose another file` : "Upload a file (PDF, Word .docx or text, up to 4 MB)"}</>}
              </button>
              <textarea value={form.text} onChange={(e) => setForm((f) => ({ ...f, text: e.target.value }))} rows={7} className={`${field} mt-2 font-mono text-xs leading-relaxed`} placeholder="…or paste the text of the document here" aria-label="Document text" />
            </div>
          </div>
          {formErr && <div className="mt-3 text-sm text-amber-200 bg-amber-500/10 border border-amber-400/20 rounded-xl px-3 py-2 flex items-start gap-2" data-import-error><AlertTriangle size={15} className="mt-0.5 flex-shrink-0" /> {formErr}</div>}
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button onClick={save} disabled={reading} className="btn-primary text-white rounded-xl px-5 py-2.5 text-sm font-semibold flex items-center gap-2 disabled:opacity-60" data-import-save><FileInput size={14} /> Import and read for risks</button>
            <span className="text-xs text-slate-500 flex-1 min-w-[240px]">The text is saved in this browser. {connected === false ? "AI is not connected, so it gets a basic keyword scan only." : "It is sent to the AI service only to be read for risks."}</span>
          </div>
        </Card>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {tiles.map((t) => (
          <Card key={t.l} className={`px-4 py-3 ${t.go ? "cursor-pointer" : ""}`} onClick={t.go ? () => setShow(t.go!) : undefined}>
            <div className="text-2xl font-semibold" style={{ color: t.c }}>{t.n}</div>
            <div className="text-xs text-slate-400 mt-0.5">{t.l}</div>
          </Card>
        ))}
      </div>

      <Card className="p-5">
        <CardBand icon={ScrollText} tone="teal" title="Document library" hint="Approved and imported documents. Open one for its versions, its history and the risks it raises." count={docs.length} right={
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 rounded-xl border border-slate-700 bg-white/70 px-3 py-1.5">
            <Search size={14} className="text-slate-500" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a document" aria-label="Find a document" className="bg-transparent text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none w-40" />
          </div>
          {!deptScope && (
            <select value={dept} onChange={(e) => setDept(e.target.value)} aria-label="Department" className="rounded-xl border border-slate-700 bg-slate-900/40 px-3 py-1.5 text-sm text-slate-100">
              <option value="All">Every department</option>
              {[ORG_WIDE, ...DEPTS].map((d) => <option key={d} value={d}>{deptLabel(d)}</option>)}
            </select>
          )}
        </div>
        } />

        <div className="flex flex-wrap gap-1.5 mb-3" role="group" aria-label="Which documents to show" data-show>
          {SHOW.map((f) => (
            <button key={f} onClick={() => setShow(f)} aria-pressed={show === f} className={`text-xs rounded-full px-3 py-1 border transition-colors ${show === f ? "border-teal-400 bg-teal-500/15 text-teal-100 font-semibold" : "border-slate-700 text-slate-300 hover:border-teal-400"}`}>
              {f} <span className="text-slate-400 font-normal">{count[f]}</span>
            </button>
          ))}
        </div>

        {docs.length === 0 && (
          <div className="text-center py-10">
            <FileText size={26} className="mx-auto text-slate-500" />
            <div className="text-sm text-slate-300 mt-2">
              {show === "Retired" ? "No retired documents" : show === "Imported, not approved" ? "No imported documents are waiting for approval" : show === "Review due or overdue" ? `No reviews are overdue or due in the next ${REVIEW_DUE_DAYS} days` : "No documents here yet"}
            </div>
            {show === "Current" && <div className="text-xs text-slate-500 mt-1">{mayImport ? "Draft a new document, or import one you already have." : "Draft a new document to get started."}</div>}
          </div>
        )}

        <div className="space-y-2.5">
          {docs.map((d) => {
            const sug = suggestions.filter((s) => s.docId === d.id);
            const toLook = sug.filter((s) => s.status === "new").length;
            const isOpen = open === d.id;
            const isBusy = busy === d.id;
            const state = docState(d);
            const due = reviewStatus(d, today);
            const may = docAllowed(d, user, drafts);
            const inFlight = openDraftFor(d.id, drafts);
            const inFlightWith = inFlight ? currentApprover(inFlight) : null;
            const versions = versionsOf(d);
            return (
              <div key={d.id} data-doc={d.id} data-state={state} className={`rounded-xl border transition-colors ${isOpen ? "border-teal-400/40 bg-white/70" : "list-row hover:!border-slate-500"}`}>
                <button onClick={() => { setOpen(isOpen ? null : d.id); setRetiring(null); }} aria-expanded={isOpen} className="w-full text-left px-4 py-3 flex flex-wrap items-center gap-x-4 gap-y-2">
                  <FileText size={18} className={state === "Retired" ? "text-slate-500" : d.type === "Policy" ? "text-teal-300" : "text-sky-300"} />
                  <div className="flex-1 min-w-[220px]">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`text-sm font-semibold ${state === "Retired" ? "text-slate-400" : "text-slate-100"}`}>{d.title}</span>
                      <span className={`text-[11px] rounded-full px-2 py-0.5 font-medium ${d.type === "Policy" ? "bg-teal-500/15 text-teal-200" : "bg-sky-500/15 text-sky-200"}`}>{d.type}</span>
                      <span className={`text-[11px] rounded-full px-2 py-0.5 font-medium ${STATE_CLS[state]}`} data-doc-state>{DOC_STATE_TEXT[state]}</span>
                    </div>
                    <div className="text-xs text-slate-400 mt-0.5">
                      {d.id} · {deptLabel(d.dept)} · {d.owner} · v{d.version}
                      {due.state === "overdue" && <span className="text-rose-300 font-medium"> · {due.label} (was due {due.date})</span>}
                      {due.state === "due" && <span className="text-amber-200 font-medium"> · {due.label} ({due.date})</span>}
                      {due.state === "ok" && <span> · next review {due.date}</span>}
                    </div>
                    {state === "Approved" && <div className="text-xs text-emerald-300 mt-0.5 flex items-center gap-1"><BadgeCheck size={12} className="flex-shrink-0" /> Approved {d.approvedOn} by {d.approvedBy}{d.standards?.length ? ` · follows ${d.standards.join(", ")}` : ""}</div>}
                    {state === "Imported" && <div className="text-xs text-amber-200 mt-0.5 flex items-center gap-1"><FileInput size={12} className="flex-shrink-0" /> {d.importedOn ? `Imported ${d.importedOn}${d.importedBy ? ` by ${d.importedBy}` : ""}` : `Added ${d.added}, before imports were recorded`}{inFlight ? ` · ${inFlight.id} is in progress` : ""}</div>}
                    {d.retired && <div className="text-xs text-slate-400 mt-0.5 flex items-center gap-1"><Archive size={12} className="flex-shrink-0" /> Retired {d.retired.on} by {d.retired.by}: {d.retired.reason}</div>}
                  </div>
                  <div className="flex items-center gap-3">
                    {state === "Retired" ? null : isBusy ? (
                      <span className="text-xs text-violet-200 flex items-center gap-1.5"><Loader2 size={13} className="animate-spin" /> Reading…</span>
                    ) : !d.review ? (
                      <span className="text-xs rounded-full px-2.5 py-1 bg-inset text-slate-300">Not read for risks yet</span>
                    ) : toLook > 0 ? (
                      <span className="text-xs rounded-full px-2.5 py-1 font-semibold" style={{ background: "#d5a34a", color: "#372b10" }}>{toLook} suggested risk{toLook === 1 ? "" : "s"} to look at</span>
                    ) : (
                      <span className="text-xs text-emerald-300 flex items-center gap-1"><CheckCircle2 size={13} /> All suggestions handled</span>
                    )}
                    <ChevronDown size={16} className={`text-slate-400 transition-transform ${isOpen ? "rotate-180" : ""}`} />
                  </div>
                </button>

                {isOpen && (
                  <div className="px-4 pb-4 pt-1 space-y-3 border-t border-slate-700/60">
                    {state === "Imported" && (
                      <div className="mt-3 rounded-xl border border-amber-400/30 bg-amber-500/[0.07] px-4 py-3 flex flex-wrap items-center gap-3" data-imported-note>
                        <FileInput size={17} className="text-amber-300 flex-shrink-0" />
                        <div className="flex-1 min-w-[240px]">
                          <div className="text-sm font-semibold text-slate-100">{DOC_STATE_TEXT.Imported}</div>
                          <div className="text-xs text-slate-300 mt-0.5">
                            {inFlight
                              ? `${inFlight.id} is in progress for this document (${statusLabel(inFlight.status).toLowerCase()}${inFlightWith ? `, with the ${approverName(inFlightWith, inFlight.dept)}` : ""}).`
                              : "It was brought in as it is. Send it for approval to put it through the normal approval route with its text unchanged."}
                          </div>
                        </div>
                        {inFlight ? (
                          <button onClick={() => openDraft(inFlight.id)} className={`${smallBtn} text-slate-100 border border-slate-600 hover:border-teal-400`}>Open {inFlight.id}</button>
                        ) : may.has("approve") ? (
                          <button onClick={() => sendAsIs(d)} className={`${smallBtn} btn-primary text-white`} data-send-for-approval><Send size={13} /> Send for approval</button>
                        ) : null}
                      </div>
                    )}
                    {d.retired && (
                      <div className="mt-3 rounded-xl border border-slate-700/70 bg-inset px-4 py-3" data-retired-note>
                        <div className="text-sm font-semibold text-slate-100 flex items-center gap-2"><Archive size={15} /> Retired on {d.retired.on} by {d.retired.by}{d.retired.role && d.retired.role !== d.retired.by ? `, ${d.retired.role}` : ""}</div>
                        <div className="text-sm text-slate-300 mt-1"><span className="text-slate-500">Reason: </span>{d.retired.reason}</div>
                        <div className="text-xs text-slate-500 mt-1">Kept for the record. It is no longer counted as a current document and its open risk suggestions were closed.</div>
                      </div>
                    )}
                    {state === "Approved" && inFlight && (
                      <div className="mt-3 rounded-xl border border-slate-700/70 bg-inset px-4 py-2.5 flex flex-wrap items-center gap-3 text-sm text-slate-200">
                        <span className="flex-1 min-w-[220px]">{inFlight.id} is in progress for this document ({statusLabel(inFlight.status).toLowerCase()}{inFlightWith ? `, with the ${approverName(inFlightWith, inFlight.dept)}` : ""}). This version stays in use until it is approved.</span>
                        <button onClick={() => openDraft(inFlight.id)} className={`${smallBtn} text-slate-100 border border-slate-600 hover:border-teal-400`}>Open {inFlight.id}</button>
                      </div>
                    )}

                    {errors[d.id] && <div className="mt-3 text-sm text-rose-200 bg-rose-500/10 border border-rose-400/20 rounded-xl px-3 py-2 flex items-start gap-2"><AlertTriangle size={15} className="mt-0.5 flex-shrink-0" /> {errors[d.id]}</div>}

                    <div className="grid lg:grid-cols-2 gap-3 mt-3">
                      <div className="rounded-xl border border-slate-700/70 bg-slate-900/30 p-3.5" data-versions>
                        <div className={`${boxTitle} mb-2 flex items-center gap-1.5`}><History size={13} /> Version history</div>
                        <ol className="space-y-2">
                          {[...versions].reverse().map((v, i) => (
                            <li key={`${v.version}-${v.date}-${i}`} className="text-sm">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-semibold text-slate-100">Version {v.version}</span>
                                <span className="text-xs text-slate-400">{v.date}</span>
                                {i === 0 && !d.retired && <span className="text-[11px] rounded-full px-2 py-0.5 bg-teal-500/15 text-teal-200">In the library now</span>}
                              </div>
                              <div className="text-xs text-slate-400 mt-0.5">{/^Not approved/.test(v.approvedBy) ? v.approvedBy : `Approved by ${v.approvedBy}`}</div>
                              <div className="text-xs text-slate-300 mt-0.5">{v.summary}</div>
                            </li>
                          ))}
                        </ol>
                        {versions.length > 1 && <div className="text-[11px] text-slate-500 mt-2">The text of earlier versions is not kept here, only this record of them.</div>}
                      </div>
                      <div className="rounded-xl border border-slate-700/70 bg-slate-900/30 p-3.5">
                        <div className={`${boxTitle} mb-2 flex items-center gap-1.5`}><CalendarClock size={13} /> Change history</div>
                        <ChangeHistory entries={docHistory(d)} limit={3} />
                      </div>
                    </div>

                    {isBusy && <div className="rounded-xl border border-violet-400/20 bg-violet-500/[0.05] px-4 py-5 text-sm text-violet-100 flex items-center gap-3"><Loader2 size={18} className="animate-spin" /> Reading the document and working out the risks. A long document can take a minute or two.</div>}

                    {d.review && !isBusy && (
                      <div className="grid lg:grid-cols-2 gap-3">
                        <div className="rounded-xl border border-slate-700/70 bg-slate-900/30 p-3.5">
                          <div className="flex flex-wrap items-center gap-2 mb-1.5">
                            <span className={boxTitle}>What it covers</span>
                            <span className={`text-[11px] rounded-full px-2 py-0.5 ${ENGINE_LABEL[d.review.engine].cls}`}>{ENGINE_LABEL[d.review.engine].text}</span>
                          </div>
                          <p className="text-sm text-slate-300 leading-relaxed">{d.review.summary}</p>
                        </div>
                        <div className="rounded-xl border border-slate-700/70 bg-slate-900/30 p-3.5">
                          <div className={`${boxTitle} mb-1.5`}>Weak spots in the document</div>
                          {d.review.gaps.length === 0 ? (
                            <p className="text-sm text-slate-400">None found.</p>
                          ) : (
                            <ul className="space-y-1">
                              {d.review.gaps.map((g) => <li key={g} className="text-sm text-slate-300 flex gap-2"><AlertTriangle size={13} className="text-amber-300 mt-1 flex-shrink-0" /> {g}</li>)}
                            </ul>
                          )}
                        </div>
                      </div>
                    )}

                    {d.review && !isBusy && (
                      <div>
                        <div className={`${boxTitle} mb-2`}>Suggested risks ({sug.length})</div>
                        {sug.length === 0 && <p className="text-sm text-slate-400">No risks were suggested from this document.</p>}
                        {d.retired && sug.length > 0 && <p className="text-xs text-slate-500 mb-2">Closed when the document was retired. Risks already added to the register stay there.</p>}
                        <div className="space-y-2">
                          {[...sug].sort((a, b) => (a.status === "new" ? 0 : 1) - (b.status === "new" ? 0 : 1)).map((s) => (
                            <SuggestionCard
                              key={s.id}
                              s={s}
                              onUse={() => takeSuggestion(s.id)}
                              onDismiss={() => setSuggestionStatus(s.id, "dismissed")}
                              onRestore={d.retired ? undefined : () => setSuggestionStatus(s.id, "new")}
                              onOpenRisk={(() => { const r = risks.find((x) => x.id === s.riskId); return r ? () => openRisk(r) : undefined; })()}
                            />
                          ))}
                        </div>
                      </div>
                    )}

                    {retiring?.id === d.id && (
                      <div className="rounded-xl border border-rose-400/30 bg-rose-500/[0.06] p-3.5" data-retire-form>
                        <div className="text-sm font-semibold text-slate-100">Retire {d.id}</div>
                        <p className="text-xs text-slate-400 mt-0.5">The document stays in the library under &quot;Retired&quot;, with your name, today&apos;s date and this reason. It stops counting as current and its open risk suggestions are closed. This cannot be undone here.</p>
                        <label className={`${label} block mt-2`} htmlFor="retire-reason">Why is it being retired?</label>
                        <textarea id="retire-reason" value={retiring.reason} onChange={(e) => setRetiring({ ...retiring, reason: e.target.value, error: "" })} rows={2} className={field} placeholder="e.g. Replaced by the Travel and Expenses Policy." />
                        {retiring.error && <div className="text-xs text-amber-200 mt-1.5" data-retire-error>{retiring.error}</div>}
                        <div className="flex flex-wrap gap-2 mt-2.5">
                          <button onClick={retire} className={`${smallBtn} text-white bg-rose-600 hover:bg-rose-500`} data-retire-confirm><Archive size={13} /> Retire this document</button>
                          <button onClick={() => setRetiring(null)} className={`${smallBtn} text-slate-300 border border-slate-600 hover:border-slate-400`}>Cancel</button>
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {may.has("read") && (
                        <button onClick={() => review(d)} disabled={isBusy} className={`${smallBtn} text-violet-100 bg-violet-600 hover:bg-violet-500`}>
                          {d.review ? <><RefreshCw size={13} /> Read for risks again</> : <><Sparkles size={13} /> Read for risks</>}
                        </button>
                      )}
                      {may.has("review") && <button onClick={() => sendAsIs(d)} className={`${smallBtn} text-slate-100 border border-slate-600 hover:border-teal-400`} title="Confirm the document is still right, with its text as it is, and send it along the approval route" data-periodic-review><CalendarClock size={13} /> Start the periodic review</button>}
                      {may.has("revise") && <button onClick={() => revise(d)} className={`${smallBtn} text-slate-100 border border-slate-600 hover:border-violet-400`} title="Draft a new version from this text, then send it for approval"><PenLine size={13} /> Revise with AI</button>}
                      {may.has("retire") && retiring?.id !== d.id && <button onClick={() => setRetiring({ id: d.id, reason: "", error: "" })} className="text-xs text-slate-400 hover:text-rose-300 flex items-center gap-1.5 px-2 py-1.5" data-retire><Archive size={13} /> Retire</button>}
                      <span className="text-[11px] text-slate-500 ml-auto">{d.fileName ? `${d.fileName} · ` : ""}{d.chars.toLocaleString()} characters · in the library since {d.added}{d.review ? ` · read for risks ${d.review.at.replace("T", " ")}` : ""}</span>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </Card>
      </>)}
    </div>
  );
};
