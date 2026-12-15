"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, BadgeCheck, CheckCircle2, ChevronDown, FileText, Loader2, PenLine, Plus, RefreshCw, ScrollText, Search, Sparkles, Trash2, Upload, X } from "lucide-react";
import { SuggestionCard } from "@/components/policies/SuggestionCard";
import { Card } from "@/components/ui/Card";
import { GuideNote } from "@/components/ui/InfoTip";
import { DEPTS } from "@/data/org";
import { aiConnected, aiErrorText, extractDocumentText, reviewPolicy } from "@/lib/ai";
import { bumpVersion, canSee, needsMe } from "@/lib/policyDraft";
import { MAX_DOC_CHARS, MAX_STORED_CHARS, ORG_WIDE } from "@/lib/policyReview";
import { toast } from "@/lib/toast";
import { DraftStudio, type StudioView } from "@/modules/policies/DraftStudio";
import { useGrc } from "@/store/grc";
import type { DeptScope, Navigate, PolicyDoc, PolicyDocType, PolicyReviewEngine, Risk } from "@/types/domain";
import { CardBand } from "@/components/ui/CardBand";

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
  sample: { text: "Sample review (demo data)", cls: "bg-slate-600/40 text-slate-300" },
};

const field = "mt-1 w-full rounded-xl border border-slate-700 bg-slate-900/40 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-teal-400";
const label = "text-xs font-medium text-slate-400";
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
  const { addPolicy, removePolicy, setPolicyReview, setSuggestionStatus, setDraftSuggestion, log } = useGrc.getState();

  const [today] = useState(() => new Date().toISOString().slice(0, 10));
  const [connected, setConnected] = useState<boolean | null>(null);
  useEffect(() => {
    let on = true;
    aiConnected().then((c) => on && setConnected(c));
    return () => { on = false; };
  }, []);

  const [dept, setDept] = useState<string>("All");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState(() => blank(deptScope ?? ORG_WIDE));
  const [reading, setReading] = useState(false);
  const [formErr, setFormErr] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // A department sees its own documents plus those that apply to everyone.
  const inScope = (d: string) => !deptScope || d === deptScope || d === ORG_WIDE;
  const docs = useMemo(
    () => policies.filter((d) => inScope(d.dept) && (dept === "All" || d.dept === dept) && (!q.trim() || `${d.title} ${d.owner}`.toLowerCase().includes(q.trim().toLowerCase()))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [policies, dept, q, deptScope],
  );
  const scopedSug = suggestions.filter((s) => inScope(s.dept) && policies.some((d) => d.id === s.docId && inScope(d.dept)));
  const tiles = [
    { n: policies.filter((d) => inScope(d.dept)).length, l: "Documents", c: "#27645d" },
    { n: policies.filter((d) => inScope(d.dept) && d.review).length, l: "Reviewed", c: "#86495f" },
    { n: scopedSug.filter((s) => s.status === "new").length, l: "Suggested risks to look at", c: "#885d29" },
    { n: scopedSug.filter((s) => s.status === "added").length, l: "Added to the risk register", c: "#2f775a" },
  ];

  const review = async (doc: PolicyDoc) => {
    setBusy(doc.id);
    setErrors((e) => ({ ...e, [doc.id]: "" }));
    setOpen(doc.id);
    try {
      const existing = risks.filter((r) => doc.dept === ORG_WIDE || r.dept === doc.dept || r.tier === 1).map((r) => r.title);
      const { engine, result } = await reviewPolicy({ title: doc.title, type: doc.type, dept: doc.dept, text: doc.text }, DEPTS, existing);
      setPolicyReview(doc.id, engine, result);
      log({ action: "reviewed", object: doc.id, module: "Policies & Procedures", category: "Assessment", dept: doc.dept === ORG_WIDE ? undefined : doc.dept, detail: `${engine === "ai" ? "AI review" : "Basic keyword scan"} of "${doc.title}" suggested ${result.risks.length} risk${result.risks.length === 1 ? "" : "s"}` });
      toast(engine === "ai" ? `Review finished: ${result.risks.length} suggested risk${result.risks.length === 1 ? "" : "s"}` : "AI is not connected, so a basic keyword scan was used", engine === "ai" ? "success" : "info");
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
      if (truncated) setFormErr("This is a long document. Only the first part will be reviewed; split it into parts to cover the rest.");
    } catch (e) {
      setFormErr(aiErrorText(e));
    }
    setReading(false);
    if (fileRef.current) fileRef.current.value = "";
  };

  const save = () => {
    const text = form.text.trim();
    if (!form.title.trim()) return setFormErr("Give the document a title.");
    if (text.length < 80) return setFormErr("Add the document's text: upload the file or paste it in. A sentence or two is not enough to review.");
    const n = Math.max(0, ...policies.map((d) => parseInt(d.id.replace(/\D/g, ""), 10) || 0)) + 1;
    const doc: PolicyDoc = {
      id: `POL-${String(n).padStart(3, "0")}`,
      title: form.title.trim(),
      type: form.type,
      dept: deptScope ?? form.dept,
      owner: form.owner.trim() || "To be assigned",
      version: form.version.trim() || "1.0",
      reviewDate: form.reviewDate,
      fileName: form.fileName || undefined,
      text: text.slice(0, MAX_STORED_CHARS),
      chars: text.length,
      added: today,
    };
    addPolicy(doc);
    log({ action: "added", object: doc.id, module: "Policies & Procedures", category: "Record created", dept: doc.dept === ORG_WIDE ? undefined : doc.dept, detail: `Added ${doc.type.toLowerCase()} "${doc.title}"` });
    setAdding(false);
    setForm(blank(deptScope ?? ORG_WIDE));
    setFormErr("");
    void review(doc);
  };

  // Drafts that need this person: approvals to give, and drafts sent back to them.
  const waiting = drafts.filter((d) => needsMe(d, user)).length;
  const inProgress = drafts.filter((d) => canSee(d, user) && d.status !== "Published").length;

  const startDraft = (seed?: StudioView & { kind: "new" }) => {
    setAdding(false);
    setStudio(seed ?? { kind: "new" });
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
  const openInLibrary = (id: string) => {
    setDept("All");
    setQ("");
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
            <p className="text-sm text-slate-400 mt-0.5 max-w-2xl">Draft, approve and keep your policies and procedures here. Each one is read for the risks it creates, and those risks are offered to the right department when it identifies risks.</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {connected !== null && (
            <span className={`text-xs rounded-full px-2.5 py-1 flex items-center gap-1.5 ${connected ? "bg-violet-500/15 text-violet-200" : "bg-amber-500/15 text-amber-200"}`} title={connected ? "Documents are read by the AI service." : "Until the AI service is connected, documents get a basic keyword scan only."}>
              <Sparkles size={12} /> {connected ? "AI review is on" : "AI not connected · basic scan only"}
            </span>
          )}
          <button onClick={() => startDraft()} className="bg-violet-600 hover:bg-violet-700 shadow-sm text-white rounded-xl px-4 py-2 text-sm font-semibold transition-colors flex items-center gap-2" data-draft-with-ai><Sparkles size={15} /> Draft with AI</button>
          <button onClick={() => { setTab("Document library"); setAdding((v) => !v); setFormErr(""); }} className="btn-primary text-white rounded-xl px-4 py-2 text-sm font-semibold transition-colors flex items-center gap-2"><Plus size={15} /> Add a document</button>
        </div>
      </div>

      <div data-tabbar role="tablist" className="flex gap-1 flex-wrap rounded-2xl p-1 w-fit max-w-full bg-inset-2 border border-line shadow-[inset_0_1px_2px_rgba(44, 46, 58,0.08)]">
        {POLICY_TABS.map((t) => {
          const count = t === "Document library" ? policies.filter((d) => inScope(d.dept)).length : inProgress;
          const on = tab === t;
          return (
            <button key={t} role="tab" aria-selected={on} onClick={() => setTab(t)} className={`px-3.5 py-1.5 rounded-xl text-sm font-medium flex items-center gap-2 ${on ? "btn-primary" : "text-slate-400"}`}>
              {t}
              <span className={`text-[11px] rounded-full px-1.5 py-0.5 ${on ? "bg-white/20 text-white" : "bg-inset-2 text-slate-300"}`}>{count}</span>
              {t === "Drafting & approvals" && waiting > 0 && <span className="text-[11px] rounded-full px-1.5 py-0.5 font-semibold" style={{ background: "#e8c879", color: "#372b10" }}>{waiting} waiting for your action</span>}
            </button>
          );
        })}
      </div>

      {tab === "Drafting & approvals" && (
        <DraftStudio deptScope={deptScope} connected={connected} view={studio} setView={setStudio} onPublished={(doc) => void review(doc)} openInLibrary={openInLibrary} />
      )}

      {tab === "Document library" && (<>

      <div className="grid md:grid-cols-3 gap-3">
        <GuideNote icon={<span className="w-5 h-5 rounded-full bg-teal-600 text-white text-[11px] font-bold flex items-center justify-center">1</span>} title="Add the document">Upload a PDF or Word file, or paste the text. Say which department it belongs to.</GuideNote>
        <GuideNote tone="violet" icon={<span className="w-5 h-5 rounded-full bg-violet-600 text-white text-[11px] font-bold flex items-center justify-center">2</span>} title="It is read for risks">The AI studies what the document requires and where it is weak, then suggests risks with the clause each one comes from.</GuideNote>
        <GuideNote tone="amber" icon={<span className="w-5 h-5 rounded-full bg-amber-500 text-ink text-[11px] font-bold flex items-center justify-center">3</span>} title="You decide">Suggestions wait here and on Enterprise Risk → Identify a Risk. Nothing joins the risk register until someone accepts it.</GuideNote>
      </div>

      {adding && (
        <Card className="p-5">
          <div className="flex items-center justify-between mb-4">
            <div className="font-semibold text-slate-100">Add a policy or procedure</div>
            <button onClick={() => setAdding(false)} className="text-slate-400 hover:text-slate-200" aria-label="Close"><X size={16} /></button>
          </div>
          <div className="grid lg:grid-cols-2 gap-5">
            <div className="space-y-3">
              <div>
                <label className={label}>Title</label>
                <input value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} className={field} placeholder="e.g. Leave and Attendance Procedure" />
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
                  <label className={label}>Belongs to</label>
                  <select value={deptScope ?? form.dept} disabled={!!deptScope} onChange={(e) => setForm((f) => ({ ...f, dept: e.target.value }))} className={`${field} disabled:text-slate-500`}>
                    {(deptScope ? [deptScope] : [ORG_WIDE, ...DEPTS]).map((d) => <option key={d} value={d}>{deptLabel(d)}</option>)}
                  </select>
                  <div className="text-[11px] text-slate-500 mt-1">Suggested risks go to this department.</div>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div><label className={label}>Owner</label><input value={form.owner} onChange={(e) => setForm((f) => ({ ...f, owner: e.target.value }))} className={field} placeholder="e.g. Head of Finance" /></div>
                <div><label className={label}>Version</label><input value={form.version} onChange={(e) => setForm((f) => ({ ...f, version: e.target.value }))} className={field} /></div>
                <div><label className={label}>Next review date</label><input type="date" value={form.reviewDate} onChange={(e) => setForm((f) => ({ ...f, reviewDate: e.target.value }))} className={field} /></div>
              </div>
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
              <textarea value={form.text} onChange={(e) => setForm((f) => ({ ...f, text: e.target.value }))} rows={7} className={`${field} mt-2 font-mono text-xs leading-relaxed`} placeholder="…or paste the text of the document here" />
            </div>
          </div>
          {formErr && <div className="mt-3 text-sm text-amber-200 bg-amber-500/10 border border-amber-400/20 rounded-xl px-3 py-2 flex items-start gap-2"><AlertTriangle size={15} className="mt-0.5 flex-shrink-0" /> {formErr}</div>}
          <div className="mt-4 flex items-center gap-3">
            <button onClick={save} disabled={reading} className="btn-primary text-white rounded-xl px-5 py-2.5 text-sm font-semibold flex items-center gap-2 disabled:opacity-60"><Sparkles size={14} /> Add and review for risks</button>
            <span className="text-xs text-slate-500">The text is saved in this browser and sent to the AI service only to be reviewed.</span>
          </div>
        </Card>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {tiles.map((t) => (
          <Card key={t.l} className="px-4 py-3">
            <div className="text-2xl font-semibold" style={{ color: t.c }}>{t.n}</div>
            <div className="text-xs text-slate-400 mt-0.5">{t.l}</div>
          </Card>
        ))}
      </div>

      <Card className="p-5">
        <CardBand icon={ScrollText} tone="teal" title="Document library" hint="Every approved policy and procedure. Open one to see the risks it raises." count={docs.length} right={
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 rounded-xl border border-slate-700 bg-white/70 px-3 py-1.5">
            <Search size={14} className="text-slate-500" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a document" className="bg-transparent text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none w-40" />
          </div>
          {!deptScope && (
            <select value={dept} onChange={(e) => setDept(e.target.value)} className="rounded-xl border border-slate-700 bg-slate-900/40 px-3 py-1.5 text-sm text-slate-100">
              <option value="All">Every department</option>
              {[ORG_WIDE, ...DEPTS].map((d) => <option key={d} value={d}>{deptLabel(d)}</option>)}
            </select>
          )}
        </div>
        } />

        {docs.length === 0 && (
          <div className="text-center py-10">
            <FileText size={26} className="mx-auto text-slate-500" />
            <div className="text-sm text-slate-300 mt-2">No documents here yet</div>
            <div className="text-xs text-slate-500 mt-1">Add a policy or procedure and it will be reviewed for risks.</div>
          </div>
        )}

        <div className="space-y-2.5">
          {docs.map((d) => {
            const sug = suggestions.filter((s) => s.docId === d.id);
            const waiting = sug.filter((s) => s.status === "new").length;
            const isOpen = open === d.id;
            const isBusy = busy === d.id;
            const overdue = !!d.reviewDate && d.reviewDate < today;
            return (
              <div key={d.id} className={`rounded-xl border transition-colors ${isOpen ? "border-teal-400/40 bg-white/70" : "list-row hover:!border-slate-500"}`}>
                <button onClick={() => setOpen(isOpen ? null : d.id)} aria-expanded={isOpen} className="w-full text-left px-4 py-3 flex flex-wrap items-center gap-x-4 gap-y-2">
                  <FileText size={18} className={d.type === "Policy" ? "text-teal-300" : "text-sky-300"} />
                  <div className="flex-1 min-w-[220px]">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-slate-100">{d.title}</span>
                      <span className={`text-[11px] rounded-full px-2 py-0.5 font-medium ${d.type === "Policy" ? "bg-teal-500/15 text-teal-200" : "bg-sky-500/15 text-sky-200"}`}>{d.type}</span>
                    </div>
                    <div className="text-xs text-slate-400 mt-0.5">
                      {deptLabel(d.dept)} · {d.owner} · v{d.version}
                      {d.reviewDate && <span className={overdue ? "text-rose-300 font-medium" : ""}> · {overdue ? "review overdue since" : "next review"} {d.reviewDate}</span>}
                    </div>
                    {d.approvedOn && <div className="text-xs text-emerald-300 mt-0.5 flex items-center gap-1"><BadgeCheck size={12} /> Approved {d.approvedOn} by {d.approvedBy}{d.standards?.length ? ` · follows ${d.standards.join(", ")}` : ""}</div>}
                  </div>
                  <div className="flex items-center gap-3">
                    {isBusy ? (
                      <span className="text-xs text-violet-200 flex items-center gap-1.5"><Loader2 size={13} className="animate-spin" /> Reading…</span>
                    ) : !d.review ? (
                      <span className="text-xs rounded-full px-2.5 py-1 bg-inset text-slate-300">Not reviewed yet</span>
                    ) : waiting > 0 ? (
                      <span className="text-xs rounded-full px-2.5 py-1 font-semibold" style={{ background: "#d5a34a", color: "#372b10" }}>{waiting} suggested risk{waiting === 1 ? "" : "s"} to look at</span>
                    ) : (
                      <span className="text-xs text-emerald-300 flex items-center gap-1"><CheckCircle2 size={13} /> All suggestions handled</span>
                    )}
                    <ChevronDown size={16} className={`text-slate-400 transition-transform ${isOpen ? "rotate-180" : ""}`} />
                  </div>
                </button>

                {isOpen && (
                  <div className="px-4 pb-4 pt-1 space-y-3 border-t border-slate-700/60">
                    {errors[d.id] && <div className="mt-3 text-sm text-rose-200 bg-rose-500/10 border border-rose-400/20 rounded-xl px-3 py-2 flex items-start gap-2"><AlertTriangle size={15} className="mt-0.5 flex-shrink-0" /> {errors[d.id]}</div>}

                    {isBusy && <div className="mt-3 rounded-xl border border-violet-400/20 bg-violet-500/[0.05] px-4 py-5 text-sm text-violet-100 flex items-center gap-3"><Loader2 size={18} className="animate-spin" /> Reading the document and working out the risks. A long document can take a minute or two.</div>}

                    {d.review && !isBusy && (
                      <div className="grid lg:grid-cols-2 gap-3 mt-3">
                        <div className="rounded-xl border border-slate-700/70 bg-slate-900/30 p-3.5">
                          <div className="flex flex-wrap items-center gap-2 mb-1.5">
                            <span className="text-xs font-semibold text-slate-200 uppercase tracking-wide">What it covers</span>
                            <span className={`text-[11px] rounded-full px-2 py-0.5 ${ENGINE_LABEL[d.review.engine].cls}`}>{ENGINE_LABEL[d.review.engine].text}</span>
                          </div>
                          <p className="text-sm text-slate-300 leading-relaxed">{d.review.summary}</p>
                        </div>
                        <div className="rounded-xl border border-slate-700/70 bg-slate-900/30 p-3.5">
                          <div className="text-xs font-semibold text-slate-200 uppercase tracking-wide mb-1.5">Weak spots in the document</div>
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
                        <div className="text-xs font-semibold text-slate-200 uppercase tracking-wide mb-2">Suggested risks ({sug.length})</div>
                        {sug.length === 0 && <p className="text-sm text-slate-400">No risks were suggested from this document.</p>}
                        <div className="space-y-2">
                          {[...sug].sort((a, b) => (a.status === "new" ? 0 : 1) - (b.status === "new" ? 0 : 1)).map((s) => (
                            <SuggestionCard
                              key={s.id}
                              s={s}
                              onUse={() => takeSuggestion(s.id)}
                              onDismiss={() => setSuggestionStatus(s.id, "dismissed")}
                              onRestore={() => setSuggestionStatus(s.id, "new")}
                              onOpenRisk={(() => { const r = risks.find((x) => x.id === s.riskId); return r ? () => openRisk(r) : undefined; })()}
                            />
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button onClick={() => review(d)} disabled={isBusy} className="text-xs font-semibold text-violet-100 bg-violet-600 hover:bg-violet-500 disabled:opacity-50 rounded-lg px-3 py-1.5 flex items-center gap-1.5 transition-colors">
                        {d.review ? <><RefreshCw size={13} /> Review again</> : <><Sparkles size={13} /> Review for risks</>}
                      </button>
                      <button onClick={() => revise(d)} className="text-xs font-semibold text-slate-100 border border-slate-600 hover:border-violet-400 rounded-lg px-3 py-1.5 flex items-center gap-1.5 transition-colors" title="Draft a new version from this text, then send it for approval"><PenLine size={13} /> Revise with AI</button>
                      {confirmRemove === d.id ? (
                        <span className="text-xs text-slate-300 flex items-center gap-2">
                          Remove this document and its open suggestions?
                          <button onClick={() => { removePolicy(d.id); setConfirmRemove(null); log({ action: "removed", object: d.id, module: "Policies & Procedures", category: "Configuration", detail: `Removed "${d.title}"` }); }} className="font-semibold text-rose-300 hover:text-rose-200">Yes, remove</button>
                          <button onClick={() => setConfirmRemove(null)} className="text-slate-400 hover:text-slate-200">Cancel</button>
                        </span>
                      ) : (
                        <button onClick={() => setConfirmRemove(d.id)} className="text-xs text-slate-400 hover:text-rose-300 flex items-center gap-1.5 px-2 py-1.5"><Trash2 size={13} /> Remove</button>
                      )}
                      <span className="text-[11px] text-slate-500 ml-auto">{d.fileName ? `${d.fileName} · ` : ""}{d.chars.toLocaleString()} characters · added {d.added}{d.review ? ` · reviewed ${d.review.at.replace("T", " ")}` : ""}</span>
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
