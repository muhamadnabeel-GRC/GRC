// @ts-nocheck
import React, { useState } from "react";
import { ArrowRight, BookOpen, CheckCircle2, ChevronDown, ChevronRight, Clock, FileText, PenLine, Plus, Sparkles } from "lucide-react";
import { AiTextAssist } from "@/components/ai/AiTextAssist";
import { Card } from "@/components/ui/Card";
import { Pill } from "@/components/ui/Pill";
import { TabBar } from "@/components/ui/TabBar";
import { BIA_FULL } from "@/data/bia";
import { DEPTS } from "@/data/org";
import { AI_MODEL, parseJSON } from "@/lib/ai";
import { BIA_IMPACT_CATS, BIA_MATRIX_DEFS, BIA_TF, EMPTY_IMPACTS, RTO_PRIORITIZATION, calcMTPD, calcRTO, catMTPD, catRTO, critFromRTO, inherentRating, rtoPriority, tfLabel } from "@/lib/methodology";
import { toast } from "@/lib/toast";
import { RATE_COLORS } from "@/styles/theme";

export const BIAModule = ({ deptScope, navigate, openRisk, risks, addRisk }) => {
  const [docs, setDocs] = useState(BIA_FULL);
  const [selId, setSelId] = useState(null);
  const [biaTab, setBiaTab] = useState("Impact Assessment");
  const [wizard, setWizard] = useState(false);
  const [wiz, setWiz] = useState({ division: "", department: deptScope || "", champion: "", approver: "", approverTitle: "", nature: "Initial BIA" });
  const [addProc, setAddProc] = useState(false);
  const [proc, setProc] = useState({ dept: "", title: "", desc: "", location: "", frequency: "Daily", hours: "08:00–16:00", peak: "", personnel: "", impacts: EMPTY_IMPACTS(), justification: "" });
  const [showMatrix, setShowMatrix] = useState(false);
  const [editProcNo, setEditProcNo] = useState(null);
  const [addItDep, setAddItDep] = useState(false);
  const [itDepForm, setItDepForm] = useState({ name: "", desc: "", managedBy: "", poc: "", bizRPO: "", appRPO: "", criticality: "High", appRTO: "" });
  const [addResDep, setAddResDep] = useState(false);
  const [resDepForm, setResDepForm] = useState({ type: "People", desc: "", bau: "", minRecovery: "", criticality: "High", recovery: "" });
  const [addBiaRisk, setAddBiaRisk] = useState(false);
  const [biaRiskForm, setBiaRiskForm] = useState({ process: "", category: "Business Continuity", title: "", desc: "", likelihood: 3, impact: 4, treatment: "", owner: "", target: "", status: "Open" });

  const saveItDep = () => { setDocs(ds => ds.map(d => d.id !== selId ? d : { ...d, itDeps: [...d.itDeps, { no: d.itDeps.length + 1, ...itDepForm }] })); setItDepForm({ name: "", desc: "", managedBy: "", poc: "", bizRPO: "", appRPO: "", criticality: "High", appRTO: "" }); setAddItDep(false); toast("IT dependency added", "success"); };
  const saveResDep = () => { setDocs(ds => ds.map(d => d.id !== selId ? d : { ...d, resDeps: [...d.resDeps, { no: d.resDeps.length + 1, ...resDepForm }] })); setResDepForm({ type: "People", desc: "", bau: "", minRecovery: "", criticality: "High", recovery: "" }); setAddResDep(false); toast("Resource dependency added", "success"); };
  const saveBiaRisk = () => { setDocs(ds => ds.map(d => d.id !== selId ? d : { ...d, risks: [...d.risks, { ...biaRiskForm, erm: null }] })); setBiaRiskForm({ process: "", category: "Business Continuity", title: "", desc: "", likelihood: 3, impact: 4, treatment: "", owner: "", target: "", status: "Open" }); setAddBiaRisk(false); toast("Continuity risk added — reflected under BCMS risks", "success"); };
  const [extracting, setExtracting] = useState(false);
  const [extracted, setExtracted] = useState(null);
  const [extractErr, setExtractErr] = useState("");
  const [docName, setDocName] = useState("");

  const extractProcesses = async (file) => {
    setExtracting(true); setExtractErr(""); setExtracted(null); setDocName(file.name);
    const prompt = `You are a business continuity analyst. Read this functional/operational document for the "${(sel && sel.control.department) || "department"}" department and extract the distinct business processes it performs. For each process give a short title, a one-line description, and a best-guess operating frequency (Continuous/Daily/Weekly/Monthly/Quarterly/Annually). Return ONLY JSON, no markdown: {"processes":[{"title":"...","desc":"...","frequency":"..."}]}. Limit to the 12 most important processes.`;
    try {
      const readAs = (f, how) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; how === "data" ? r.readAsDataURL(f) : r.readAsText(f); });
      let content;
      if (file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")) {
        const b64 = (await readAs(file, "data")).split(",")[1];
        content = [{ type: "document", source: { type: "base64", media_type: "application/pdf", data: b64 } }, { type: "text", text: prompt }];
      } else if (file.type.startsWith("image/")) {
        const b64 = (await readAs(file, "data")).split(",")[1];
        content = [{ type: "image", source: { type: "base64", media_type: file.type, data: b64 } }, { type: "text", text: prompt }];
      } else {
        const txt = (await readAs(file, "text")).slice(0, 60000);
        content = [{ type: "text", text: prompt + "\n\nDOCUMENT:\n" + txt }];
      }
      const res = await fetch("https://api.anthropic.com/v1/messages", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ model: AI_MODEL, max_tokens: 1500, messages: [{ role: "user", content }] }) });
      const data = await res.json();
      const text = (data.content || []).map(c => c.text || "").join("").trim();
      const j = parseJSON(text);
      if (j && Array.isArray(j.processes) && j.processes.length) setExtracted(j.processes);
      else setExtractErr("Couldn't identify processes in that document — try a clearer functional document, or add processes manually.");
    } catch (e) { setExtractErr("Couldn't read or analyze that file. Supported: PDF, image, or text. You can also add processes manually."); }
    setExtracting(false);
  };
  const loadExtractedIntoForm = (p) => {
    setProc({ dept: sel.control.department, title: p.title, desc: p.desc || "", location: "", frequency: p.frequency || "Daily", hours: "08:00–16:00", peak: "", personnel: "", impacts: EMPTY_IMPACTS(), justification: "" });
    setAddProc(true);
    setExtracted(ex => ex.filter(x => x !== p));
  };

  const list = docs.filter(b => !deptScope || b.control.department === deptScope);
  const sel = docs.find(b => b.id === selId);
  const statusTone = (s) => s === "Approved" ? "bg-emerald-900 text-emerald-300" : s === "Under Review" ? "bg-amber-900 text-amber-300" : s === "Not Started" ? "bg-slate-700 text-slate-500" : "bg-cyan-900 text-cyan-300";
  const impColor = (v) => v === 3 ? "#efb7b3" : v === 2 ? "#f4e3b8" : v === 1 ? "#cfe8dd" : "#f8fafc";
  const critTone = (c) => c === "Critical" ? "bg-rose-900 text-rose-300" : c === "High" ? "bg-orange-900 text-orange-300" : "bg-slate-700 text-slate-300";

  const createBia = () => {
    const dep = wiz.department || "New Department";
    const id = `BIA-${dep.split(/\s+/).map(w => w[0]).join("").toUpperCase().slice(0, 3)}-${String(docs.length + 1).padStart(2, "0")}`;
    const today = new Date().toISOString().slice(0, 10);
    const rec = {
      id, status: "Draft", version: "0.1",
      control: { division: wiz.division || "—", department: dep, champion: wiz.champion || "—", owner: "Lena Kovac", reviewer: "Lena Kovac", approver: wiz.approver || "—", approverTitle: wiz.approverTitle || "—", created: today, reviewed: "—", nextReview: "—", nature: wiz.nature },
      workflow: [
        { stage: "Drafted by champion", who: wiz.champion || "—", done: true, date: today },
        { stage: "Dependencies validated", who: dep, done: false, date: null },
        { stage: "Reviewed by BCM Specialist", who: "Lena Kovac", done: false, date: null },
        { stage: "Approved", who: wiz.approver || "—", done: false, date: null },
      ],
      processes: [], itDeps: [], resDeps: [], risks: [],
    };
    setDocs(d => [...d, rec]);
    setWizard(false);
    setWiz({ division: "", department: deptScope || "", champion: "", approver: "", approverTitle: "", nature: "Initial BIA" });
    setSelId(id); setBiaTab("Impact Assessment"); setAddProc(true);
  };

  const saveProcess = () => {
    const rto = calcRTO(proc.impacts), mtpd = calcMTPD(proc.impacts);
    setDocs(ds => ds.map(d => {
      if (d.id !== selId) return d;
      const fields = { dept: proc.dept || d.control.department, title: proc.title || "Untitled process", desc: proc.desc, bau: proc.frequency, location: proc.location, frequency: proc.frequency, hours: proc.hours, peak: proc.peak, personnel: proc.personnel || "—", impacts: proc.impacts, mtpd, rto, justification: proc.justification };
      if (editProcNo != null) return { ...d, processes: d.processes.map(p => p.no === editProcNo ? { ...p, ...fields } : p) };
      return { ...d, processes: [...d.processes, { no: d.processes.length + 1, ...fields }] };
    }));
    toast(editProcNo != null ? "Process updated" : "Process added", "success");
    setProc({ dept: "", title: "", desc: "", location: "", frequency: "Daily", hours: "08:00–16:00", peak: "", personnel: "", impacts: EMPTY_IMPACTS(), justification: "" });
    setAddProc(false); setEditProcNo(null);
  };
  const editProcess = (p) => { setProc({ dept: p.dept, title: p.title, desc: p.desc || "", location: p.location || "", frequency: p.frequency || "Daily", hours: p.hours || "", peak: p.peak || "", personnel: p.personnel || "", impacts: JSON.parse(JSON.stringify(p.impacts || EMPTY_IMPACTS())), justification: p.justification || "" }); setEditProcNo(p.no); setAddProc(true); };

  const ImpactMatrixCard = () => (
    <Card className="overflow-hidden border-teal-700">
      <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 bg-teal-50/40">
        <div className="flex items-center gap-2">
          <BookOpen size={15} className="text-teal-300" />
          <span className="text-sm font-semibold text-slate-100">Impact rating guide</span>
          <span className="hidden sm:inline text-xs text-slate-400">— how to score each level</span>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 text-xs">
            <span className="flex items-center gap-1"><span className="w-3 h-3 rounded" style={{ background: "#cfe8dd" }} /> 1 Low</span>
            <span className="flex items-center gap-1"><span className="w-3 h-3 rounded" style={{ background: "#f4e3b8" }} /> 2 Medium</span>
            <span className="flex items-center gap-1"><span className="w-3 h-3 rounded" style={{ background: "#efb7b3" }} /> 3 High</span>
          </div>
          <button onClick={() => setShowMatrix(v => !v)} className="text-xs font-semibold text-teal-300 hover:text-teal-900 flex items-center gap-1 whitespace-nowrap">{showMatrix ? "Hide" : "View"} definitions <ChevronDown size={13} className={`transition-transform ${showMatrix ? "rotate-180" : ""}`} /></button>
        </div>
      </div>
      {showMatrix && (
        <div className="overflow-x-auto border-t border-slate-700">
          <table className="w-full text-xs">
            <thead><tr className="text-left text-slate-400 uppercase tracking-wide bg-slate-700">
              <th className="px-4 py-2.5 font-medium">Impact Category</th>
              <th className="px-4 py-2.5 font-medium" style={{ color: "#34d399" }}>1 · Low</th>
              <th className="px-4 py-2.5 font-medium" style={{ color: "#a16207" }}>2 · Medium</th>
              <th className="px-4 py-2.5 font-medium" style={{ color: "#b02a26" }}>3 · High</th>
            </tr></thead>
            <tbody>
              {BIA_IMPACT_CATS.map(cat => (
                <tr key={cat} className="border-t border-slate-700 align-top">
                  <td className="px-4 py-2.5 font-medium text-slate-200 whitespace-nowrap">{cat}</td>
                  {BIA_MATRIX_DEFS[cat].map((d, i) => <td key={i} className="px-4 py-2.5 text-slate-500" style={{ background: ["#f2f9f6", "#fdf9ee", "#fdf3f2"][i] }}>{d}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );

  /* ─── LIST VIEW ─── */
  if (!sel) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="text-sm text-slate-500">{list.length} BIA record(s){deptScope ? ` · ${deptScope}` : " across the organization"}. Open one to view all sections, or start a new analysis.</div>
          <button onClick={() => setWizard(v => !v)} className="bg-gradient-to-b from-teal-500 to-teal-700 hover:from-teal-400 hover:to-teal-600 shadow-md text-white rounded-xl px-4 py-2 text-sm font-semibold flex items-center gap-1.5 transition-colors"><Plus size={14} /> Initiate BIA</button>
        </div>

        {wizard && (
          <Card className="p-6">
            <div className="font-semibold text-slate-100 mb-1">Initiate Business Impact Analysis</div>
            <p className="text-sm text-slate-500 mb-4">Registers Document Control and starts the approval workflow at "Drafted by champion". You'll add processes and their impact assessment next.</p>
            <div className="grid md:grid-cols-3 gap-3">
              <div><label className="text-xs font-medium text-slate-500">Division name</label><input value={wiz.division} onChange={e => setWiz(w => ({ ...w, division: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-3 py-2 text-sm focus:outline-none focus:border-teal-400" placeholder="e.g. Corporate Services" /></div>
              <div><label className="text-xs font-medium text-slate-500">Department name</label>
                {deptScope ? <input value={deptScope} disabled className="mt-1 w-full rounded-xl border border-slate-700 px-3 py-2 text-sm bg-slate-700" />
                  : <select value={wiz.department} onChange={e => setWiz(w => ({ ...w, department: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-2.5 py-2 text-sm bg-slate-800"><option value="">Select…</option>{DEPTS.map(d => <option key={d}>{d}</option>)}</select>}
              </div>
              <div><label className="text-xs font-medium text-slate-500">Updated by (BCM Champion name)</label><input value={wiz.champion} onChange={e => setWiz(w => ({ ...w, champion: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-3 py-2 text-sm" /></div>
              <div><label className="text-xs font-medium text-slate-500">Approver name</label><input value={wiz.approver} onChange={e => setWiz(w => ({ ...w, approver: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-3 py-2 text-sm" /></div>
              <div><label className="text-xs font-medium text-slate-500">Approver title</label><input value={wiz.approverTitle} onChange={e => setWiz(w => ({ ...w, approverTitle: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-3 py-2 text-sm" placeholder="e.g. Director General" /></div>
              <div><label className="text-xs font-medium text-slate-500">Nature of change</label><input value={wiz.nature} onChange={e => setWiz(w => ({ ...w, nature: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-3 py-2 text-sm" /></div>
            </div>
            <div className="flex justify-end gap-2 mt-4">
              <button onClick={() => setWizard(false)} className="rounded-xl px-4 py-2 text-sm font-medium text-slate-300 border border-slate-700 hover:border-slate-600">Cancel</button>
              <button onClick={createBia} disabled={!(wiz.department || deptScope)} className="bg-gradient-to-b from-teal-500 to-teal-700 hover:from-teal-400 hover:to-teal-600 shadow-md disabled:opacity-40 text-white rounded-xl px-5 py-2 text-sm font-semibold flex items-center gap-1.5 transition-colors"><ArrowRight size={14} /> Create & add processes</button>
            </div>
          </Card>
        )}

        <div className="grid md:grid-cols-2 gap-3">
          {list.map(b => {
            const rtos = b.processes.map(p => p.rto).filter(x => x != null);
            const minRto = rtos.length ? Math.min(...rtos) : null;
            const tier = rtoPriority(minRto);
            const critCount = b.processes.filter(p => critFromRTO(p.rto) === "Critical").length;
            const wfDone = b.workflow.filter(w => w.done).length;
            return (
              <Card key={b.id} className="p-5" onClick={() => { setSelId(b.id); setBiaTab("Document Control"); }}>
                <div className="flex items-start justify-between">
                  <div><div className="text-xs font-mono text-slate-400">{b.id} · v{b.version}</div><div className="font-semibold text-slate-100 mt-0.5">{b.control.department}</div></div>
                  <span className={`text-xs rounded-full px-2 py-0.5 font-medium ${statusTone(b.status)}`}>{b.status}</span>
                </div>
                <div className="text-sm text-slate-500 mt-1">{b.processes.length} process(es) · champion {b.control.champion}</div>
                <div className="flex flex-wrap gap-1.5 mt-3">
                  {critCount > 0 && <span className="text-xs rounded-full px-2 py-0.5 font-medium bg-rose-900 text-rose-300">{critCount} Critical</span>}
                  {tier && <span className="text-xs rounded-full px-2 py-0.5 font-medium text-white" style={{ background: tier.c }}>{tier.t}</span>}
                  {minRto != null && <span className="text-xs bg-slate-700 rounded-full px-2 py-0.5 text-slate-300">Fastest RTO {tfLabel(minRto)}</span>}
                </div>
                <div className="mt-3 flex items-center gap-2">
                  <div className="flex-1 h-1.5 bg-slate-700 rounded-full overflow-hidden"><div className="h-full bg-teal-600 rounded-full" style={{ width: `${(wfDone / b.workflow.length) * 100}%` }} /></div>
                  <span className="text-xs text-slate-400">{wfDone}/{b.workflow.length} approvals</span>
                </div>
              </Card>
            );
          })}
        </div>
      </div>
    );
  }

  /* ─── DETAIL VIEW ─── */
  const biaTabs = ["Document Control", "Impact Assessment", "Critical Processes Prioritization", "IT Dependencies", "Resource Dependencies", "Risk Assessment"];
  const wfDone = sel.workflow.filter(w => w.done).length;
  return (
    <div>
      <button onClick={() => { setSelId(null); setAddProc(false); }} className="text-sm text-teal-300 font-medium flex items-center gap-1 mb-3 hover:underline"><ChevronRight size={14} className="rotate-180" /> All BIA records</button>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div><div className="text-xs font-mono text-slate-400">{sel.id} · v{sel.version}</div><h2 className="text-lg font-semibold text-slate-100">{sel.control.department} — Business Impact Analysis</h2></div>
        <div className="flex items-center gap-2">
          <span className={`text-xs rounded-full px-2.5 py-1 font-medium ${statusTone(sel.status)}`}>{sel.status}</span>
          <div className="flex items-center gap-1.5 text-xs text-slate-500"><div className="w-20 h-1.5 bg-slate-700 rounded-full overflow-hidden"><div className="h-full bg-teal-600 rounded-full" style={{ width: `${(wfDone / sel.workflow.length) * 100}%` }} /></div>{wfDone}/{sel.workflow.length}</div>
        </div>
      </div>

      <Card className="p-4 mb-4">
        <div className="flex items-center gap-1 overflow-x-auto">
          {sel.workflow.map((w, i) => (
            <React.Fragment key={i}>
              <div className="flex items-center gap-2 flex-shrink-0">
                <span className={`w-6 h-6 rounded-full text-xs font-semibold flex items-center justify-center ${w.done ? "bg-emerald-500 text-white" : "bg-slate-700 text-slate-400"}`}>{w.done ? <CheckCircle2 size={13} /> : i + 1}</span>
                <div><div className="text-xs font-medium text-slate-200 whitespace-nowrap">{w.stage}</div><div className="text-xs text-slate-400 whitespace-nowrap">{w.who}{w.date ? ` · ${w.date}` : " · pending"}</div></div>
              </div>
              {i < sel.workflow.length - 1 && <div className="flex-1 h-px bg-slate-600 min-w-6" />}
            </React.Fragment>
          ))}
        </div>
      </Card>

      <TabBar tabs={biaTabs} active={biaTab} onChange={setBiaTab} />

      {biaTab === "Document Control" && (
        <div className="grid md:grid-cols-2 gap-4">
          <Card className="p-5">
            <div className="font-semibold text-slate-100 text-sm mb-3">BIA document control details</div>
            {[["Division name", sel.control.division], ["Department name", sel.control.department], ["Updated by (BCM Champion)", sel.control.champion], ["Document owner", sel.control.owner], ["Nature of change", sel.control.nature], ["Date created", sel.control.created], ["Date of review", sel.control.reviewed], ["Next review", sel.control.nextReview], ["Version no.", sel.version]].map(([k, v]) => (
              <div key={k} className="flex justify-between border-b border-slate-50 py-1.5 text-sm"><span className="text-slate-400">{k}</span><span className="text-slate-200 font-medium text-right">{v}</span></div>
            ))}
          </Card>
          <Card className="p-5">
            <div className="font-semibold text-slate-100 text-sm mb-3">Approval</div>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between border-b border-slate-50 py-1.5"><span className="text-slate-400">Approver name</span><span className="text-slate-200 font-medium">{sel.control.approver}</span></div>
              <div className="flex justify-between border-b border-slate-50 py-1.5"><span className="text-slate-400">Approver title</span><span className="text-slate-200 font-medium">{sel.control.approverTitle}</span></div>
              <div className="flex justify-between border-b border-slate-50 py-1.5"><span className="text-slate-400">e-Signature</span><span className="text-slate-200 font-medium">{sel.status === "Approved" ? "✓ Signed" : "Awaiting"}</span></div>
            </div>
            {sel.status !== "Approved" && (
              <div className="mt-4 rounded-xl bg-amber-900 border border-amber-700 p-3 text-xs text-amber-300">This BIA is at "{sel.status}". Next workflow step: <strong>{(sel.workflow.find(w => !w.done) || {}).stage}</strong> by {(sel.workflow.find(w => !w.done) || {}).who}.</div>
            )}
          </Card>
        </div>
      )}

      {biaTab === "Impact Assessment" && (
        <div className="space-y-4">
          <ImpactMatrixCard />

          <Card className="p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-violet-900 flex items-center justify-center flex-shrink-0"><Sparkles size={16} className="text-violet-300" /></div>
                <div>
                  <div className="font-semibold text-slate-100 text-sm">Build processes from a document — AI extraction</div>
                  <p className="text-sm text-slate-500 mt-0.5 max-w-xl">Upload a functional document, SOP, or org chart for {sel.control.department}. The AI agent reads it and proposes the department's processes — review each, then run it through the impact assessment. Manual entry is always available too.</p>
                </div>
              </div>
              <label className={`rounded-xl px-4 py-2 text-sm font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${extracting ? "bg-slate-600 text-slate-500" : "bg-violet-600 hover:bg-violet-700 text-white"}`}>
                {extracting ? <><Clock size={14} className="animate-spin" /> Reading…</> : <><FileText size={14} /> Upload document</>}
                <input type="file" accept=".pdf,.txt,.md,.csv,.doc,.docx,image/*" disabled={extracting} className="hidden" onChange={e => { const f = e.target.files[0]; if (f) extractProcesses(f); e.target.value = ""; }} />
              </label>
            </div>
            {extractErr && <div className="mt-3 text-xs text-rose-300 bg-rose-900 rounded-lg px-3 py-2">{extractErr}</div>}
            {extracted && (
              <div className="mt-4">
                <div className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Extracted from {docName} — {extracted.length} process(es). Add the ones you want to assess.</div>
                <div className="grid md:grid-cols-2 gap-2">
                  {extracted.map((p, i) => (
                    <div key={i} className="rounded-xl border border-violet-800 bg-violet-50/50 p-3 flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-slate-100">{p.title}</div>
                        <div className="text-xs text-slate-500">{p.desc}</div>
                        <div className="text-xs text-violet-300 mt-0.5">{p.frequency}</div>
                      </div>
                      <button onClick={() => loadExtractedIntoForm(p)} className="text-xs font-semibold text-white bg-gradient-to-b from-teal-500 to-teal-700 hover:from-teal-400 hover:to-teal-600 shadow-md rounded-lg px-2.5 py-1.5 whitespace-nowrap transition-colors flex items-center gap-1 flex-shrink-0"><Plus size={11} /> Assess</button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </Card>

          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-500">Select impact level (1/2/3) per category at each timeframe. Per category, <strong className="text-slate-200">RTO</strong> = first hour impact reaches ≥ 2 and <strong className="text-slate-200">MTPD</strong> = first hour it reaches 3. Calculated RTO = minimum across categories; criticality derives from it.</p>
            <button onClick={() => setAddProc(v => !v)} className="bg-gradient-to-b from-teal-500 to-teal-700 hover:from-teal-400 hover:to-teal-600 shadow-md text-white rounded-xl px-4 py-2 text-sm font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap"><Plus size={14} /> Add process manually</button>
          </div>

          {addProc && (() => {
            const rto = calcRTO(proc.impacts), mtpd = calcMTPD(proc.impacts);
            const crit = critFromRTO(rto), tier = rtoPriority(rto);
            return (
              <Card className="p-6">
                <div className="font-semibold text-slate-100 mb-3">{editProcNo != null ? "Edit process — impact assessment" : "New process — impact assessment"}</div>
                <div className="grid md:grid-cols-3 gap-3 mb-4">
                  <div><label className="text-xs font-medium text-slate-500">Process title</label><input value={proc.title} onChange={e => setProc(p => ({ ...p, title: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-3 py-2 text-sm focus:outline-none focus:border-teal-400" /></div>
                  <div><label className="text-xs font-medium text-slate-500">Department</label><input value={proc.dept || sel.control.department} onChange={e => setProc(p => ({ ...p, dept: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-3 py-2 text-sm" /></div>
                  <div><label className="text-xs font-medium text-slate-500">Frequency</label>
                    <select value={proc.frequency} onChange={e => setProc(p => ({ ...p, frequency: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-2.5 py-2 text-sm bg-slate-800">{["Continuous", "Daily", "Weekly", "Monthly", "Quarterly", "Annually"].map(f => <option key={f}>{f}</option>)}</select></div>
                  <div className="md:col-span-3"><label className="text-xs font-medium text-slate-500">Process description</label><input value={proc.desc} onChange={e => setProc(p => ({ ...p, desc: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-3 py-2 text-sm" /></div>
                  <div><label className="text-xs font-medium text-slate-500">Location</label><input value={proc.location} onChange={e => setProc(p => ({ ...p, location: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-3 py-2 text-sm" /></div>
                  <div><label className="text-xs font-medium text-slate-500">Normal / peak hours</label><input value={proc.hours} onChange={e => setProc(p => ({ ...p, hours: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-3 py-2 text-sm" /></div>
                  <div><label className="text-xs font-medium text-slate-500">Total personnel</label><input value={proc.personnel} onChange={e => setProc(p => ({ ...p, personnel: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-3 py-2 text-sm" /></div>
                </div>

                <div className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Select impact level based on hours — click a cell to cycle NA → 1 → 2 → 3</div>
                <div className="overflow-x-auto">
                  <table className="text-xs w-full">
                    <thead><tr><th className="text-left text-slate-400 font-medium pr-4 pb-2">Impact category</th>{BIA_TF.map(t => <th key={t} className="text-slate-400 font-medium pb-2 px-2">{tfLabel(t)}</th>)}<th className="text-slate-400 font-medium pb-2 px-2">RTO/cat</th><th className="text-slate-400 font-medium pb-2 px-2">MTPD/cat</th></tr></thead>
                    <tbody>
                      {BIA_IMPACT_CATS.map(cat => {
                        const vals = proc.impacts[cat] || {};
                        return (
                          <tr key={cat}>
                            <td className="pr-4 py-1 text-slate-300 whitespace-nowrap">{cat}</td>
                            {BIA_TF.map(t => {
                              const v = vals[t];
                              return <td key={t} className="px-2 py-1">
                                <button onClick={() => setProc(p => { const nv = v == null ? 1 : v === 3 ? null : v + 1; const imp = { ...p.impacts, [cat]: { ...p.impacts[cat] } }; if (nv == null) delete imp[cat][t]; else imp[cat][t] = nv; return { ...p, impacts: imp }; })}
                                  className="w-9 h-7 rounded-md mx-auto flex items-center justify-center font-semibold text-slate-200 border border-transparent hover:border-teal-500 transition-colors" style={{ background: impColor(v) }}>{v || "NA"}</button>
                              </td>;
                            })}
                            <td className="px-2 py-1 text-center font-semibold text-slate-200">{catRTO(vals) ? tfLabel(catRTO(vals)) : "NIL"}</td>
                            <td className="px-2 py-1 text-center font-semibold text-slate-200">{catMTPD(vals) ? tfLabel(catMTPD(vals)) : "NIL"}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="grid grid-cols-4 gap-2 mt-4">
                  <div className="bg-slate-700 rounded-xl p-2.5 text-center"><div className="text-xs text-slate-400">Calculated RTO</div><div className="text-sm font-semibold text-slate-100">{rto ? tfLabel(rto) : "—"}</div></div>
                  <div className="bg-slate-700 rounded-xl p-2.5 text-center"><div className="text-xs text-slate-400">MTPD</div><div className="text-sm font-semibold text-slate-100">{mtpd ? tfLabel(mtpd) : "—"}</div></div>
                  <div className="bg-slate-700 rounded-xl p-2.5 text-center"><div className="text-xs text-slate-400">Criticality</div><div className="text-sm font-semibold" style={{ color: crit === "Critical" ? "#b02a26" : crit === "High" ? "#fb923c" : "#475569" }}>{crit}</div></div>
                  <div className="bg-slate-700 rounded-xl p-2.5 text-center"><div className="text-xs text-slate-400">RTO prioritization</div><div className="text-sm font-semibold" style={{ color: tier?.c }}>{tier?.t || "—"}</div></div>
                </div>
                {(crit === "Critical" || crit === "High") && (
                  <div className="mt-3"><label className="text-xs font-medium text-slate-500">RTO justification (required for Critical or High)</label><textarea value={proc.justification} onChange={e => setProc(p => ({ ...p, justification: e.target.value }))} rows={2} className="mt-1 w-full rounded-xl border border-slate-700 px-3 py-2 text-sm" /></div>
                )}
                <div className="flex justify-end gap-2 mt-4">
                  <button onClick={() => { setAddProc(false); setEditProcNo(null); }} className="rounded-xl px-4 py-2 text-sm font-medium text-slate-300 border border-slate-700">Cancel</button>
                  <button onClick={saveProcess} disabled={!proc.title || ((crit === "Critical" || crit === "High") && !proc.justification)} className="bg-gradient-to-b from-teal-500 to-teal-700 hover:from-teal-400 hover:to-teal-600 shadow-md disabled:opacity-40 text-white rounded-xl px-5 py-2 text-sm font-semibold transition-colors">{editProcNo != null ? "Update process" : "Save process"}</button>
                </div>
              </Card>
            );
          })()}

          {sel.processes.length === 0 && !addProc && <Card className="p-6 text-sm text-slate-400">No processes captured yet — use "Add process" to begin the impact assessment.</Card>}
          {sel.processes.map(p => {
            const rto = p.rto ?? calcRTO(p.impacts), mtpd = p.mtpd ?? calcMTPD(p.impacts);
            const crit = critFromRTO(rto), tier = rtoPriority(rto);
            return (
              <Card key={p.no} className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
                  <div>
                    <div className="font-semibold text-slate-100">{p.no}. {p.title}</div>
                    <div className="text-xs text-slate-500 mt-0.5">{p.desc}</div>
                    <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-slate-400 mt-1.5">
                      <span>BAU: {p.bau}</span><span>Location: {p.location}</span><span>Hours: {p.hours}</span>{p.peak && <span>Peak: {p.peak}</span>}<span>Personnel: {p.personnel}</span>
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <span className={`text-xs rounded-full px-2 py-0.5 font-medium ${critTone(crit)}`}>{crit}</span>
                    {tier && <span className="text-xs rounded-full px-2 py-0.5 font-medium text-white" style={{ background: tier.c }}>{tier.t}</span>}
                    <button onClick={() => editProcess(p)} className="text-xs font-medium text-teal-300 hover:underline flex items-center gap-1 mt-1"><PenLine size={11} /> Edit assessment</button>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="text-xs w-full">
                    <thead><tr><th className="text-left text-slate-400 font-medium pr-4 pb-2">Impact category</th>{BIA_TF.map(t => <th key={t} className="text-slate-400 font-medium pb-2 px-2">{tfLabel(t)}</th>)}<th className="text-slate-400 font-medium pb-2 px-2">RTO/cat</th><th className="text-slate-400 font-medium pb-2 px-2">MTPD/cat</th></tr></thead>
                    <tbody>
                      {BIA_IMPACT_CATS.map(cat => {
                        const vals = p.impacts[cat] || {};
                        return (
                          <tr key={cat}>
                            <td className="pr-4 py-1 text-slate-300 whitespace-nowrap">{cat}</td>
                            {BIA_TF.map(t => { const v = vals[t]; return <td key={t} className="px-2 py-1"><div className="w-9 h-7 rounded-md mx-auto flex items-center justify-center font-semibold text-slate-200" style={{ background: impColor(v) }}>{v || "NA"}</div></td>; })}
                            <td className="px-2 py-1 text-center font-semibold text-slate-200">{catRTO(vals) ? tfLabel(catRTO(vals)) : "NIL"}</td>
                            <td className="px-2 py-1 text-center font-semibold text-slate-200">{catMTPD(vals) ? tfLabel(catMTPD(vals)) : "NIL"}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <div className="grid grid-cols-4 gap-2 mt-3">
                  <div className="bg-slate-700 rounded-xl p-2.5 text-center"><div className="text-xs text-slate-400">Calculated RTO</div><div className="text-sm font-semibold text-slate-100">{rto ? tfLabel(rto) : "—"}</div></div>
                  <div className="bg-slate-700 rounded-xl p-2.5 text-center"><div className="text-xs text-slate-400">MTPD</div><div className="text-sm font-semibold text-slate-100">{mtpd ? tfLabel(mtpd) : "—"}</div></div>
                  <div className="bg-slate-700 rounded-xl p-2.5 text-center"><div className="text-xs text-slate-400">Criticality</div><div className="text-sm font-semibold" style={{ color: crit === "Critical" ? "#b02a26" : crit === "High" ? "#fb923c" : "#475569" }}>{crit}</div></div>
                  <div className="bg-slate-700 rounded-xl p-2.5 text-center"><div className="text-xs text-slate-400">RTO prioritization</div><div className="text-sm font-semibold" style={{ color: tier?.c }}>{tier?.t || "—"}</div></div>
                </div>
                {p.justification && <div className="mt-2 text-xs text-slate-500 bg-slate-700 rounded-lg px-3 py-2"><strong>RTO justification:</strong> {p.justification}</div>}
              </Card>
            );
          })}
        </div>
      )}

      {biaTab === "Critical Processes Prioritization" && (
        <div className="space-y-4">
          <Card className="p-5">
            <div className="font-semibold text-slate-100 text-sm mb-1">Recovery prioritization</div>
            <p className="text-sm text-slate-500 mb-4">Processes ranked by their calculated RTO into recovery tiers — this is the sequence in which they are recovered after a disruption, and what the BCP resources against first.</p>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {RTO_PRIORITIZATION.map(tierDef => {
                const inTier = sel.processes.filter(p => { const t = rtoPriority(p.rto ?? calcRTO(p.impacts)); return t && t.t === tierDef.t; });
                return (
                  <div key={tierDef.t} className="rounded-2xl border border-slate-700 overflow-hidden">
                    <div className="px-3 py-2 text-white text-xs font-semibold flex items-center justify-between" style={{ background: tierDef.c }}><span>{tierDef.t}</span><span className="opacity-90">{inTier.length}</span></div>
                    <div className="p-2.5 space-y-1.5 min-h-[60px]">
                      <div className="text-xs text-slate-400">{tierDef.label.split(" - ")[1]}</div>
                      {inTier.map(p => <div key={p.no} className="text-xs text-slate-200 bg-slate-700 rounded-lg px-2 py-1 truncate" title={p.title}>{p.title}</div>)}
                      {inTier.length === 0 && <div className="text-xs text-slate-300">—</div>}
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>
        <div className="grid lg:grid-cols-3 gap-4">
          <Card className="overflow-x-auto lg:col-span-2">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-xs text-slate-400 uppercase tracking-wide">{["No.", "Department / Unit", "Process Title", "Criticality", "RTO Prioritization (hrs)"].map(h => <th key={h} className="px-4 py-3 font-medium">{h}</th>)}</tr></thead>
              <tbody>
                {sel.processes.length === 0 && <tr><td colSpan={5} className="px-4 py-4 text-slate-400 text-sm">Auto-populates from the impact assessment.</td></tr>}
                {sel.processes.map(p => {
                  const rto = p.rto ?? calcRTO(p.impacts);
                  const crit = critFromRTO(rto), tier = rtoPriority(rto);
                  return (
                    <tr key={p.no} className="border-t border-slate-700">
                      <td className="px-4 py-3 text-slate-400">{p.no}</td>
                      <td className="px-4 py-3 text-slate-300">{p.dept}</td>
                      <td className="px-4 py-3 font-medium text-slate-100">{p.title}</td>
                      <td className="px-4 py-3"><span className={`text-xs rounded-full px-2 py-0.5 font-medium ${critTone(crit)}`}>{crit}</span></td>
                      <td className="px-4 py-3">{tier && <span className="text-xs rounded-full px-2 py-0.5 font-medium text-white whitespace-nowrap" style={{ background: tier.c }}>{tier.label}</span>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Card>
          <Card className="p-5">
            <div className="font-semibold text-slate-100 text-sm mb-3">RTO Prioritization legend</div>
            {RTO_PRIORITIZATION.map(p => (
              <div key={p.t} className="flex items-center gap-2.5 mb-2.5">
                <span className="w-3 h-3 rounded-full flex-shrink-0" style={{ background: p.c }} />
                <span className="text-sm text-slate-300">{p.label}</span>
              </div>
            ))}
            <p className="text-xs text-slate-400 mt-3">Auto-populates from the calculated RTO in the impact assessment — these tiers drive the recovery sequence in the BCP.</p>
          </Card>
        </div>
        </div>
      )}

      {biaTab === "IT Dependencies" && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-500 max-w-2xl">IT services and applications the critical processes depend on. App RPO/RTO are compared against business-desired values; shortfalls become continuity risks. IT services cross-link to InfoSec assets.</p>
            <button onClick={() => setAddItDep(v => !v)} className="bg-gradient-to-b from-teal-500 to-teal-700 hover:from-teal-400 hover:to-teal-600 shadow-md text-white rounded-xl px-4 py-2 text-sm font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap"><Plus size={14} /> Add IT dependency</button>
          </div>
          {addItDep && (
            <Card className="p-5">
              <div className="font-semibold text-slate-100 mb-3 text-sm">New IT dependency</div>
              <div className="grid md:grid-cols-3 gap-3">
                <div><label className="text-xs font-medium text-slate-500">Service / application</label><input value={itDepForm.name} onChange={e => setItDepForm(f => ({ ...f, name: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-3 py-2 text-sm" /></div>
                <div className="md:col-span-2"><label className="text-xs font-medium text-slate-500">Description</label><input value={itDepForm.desc} onChange={e => setItDepForm(f => ({ ...f, desc: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-3 py-2 text-sm" /></div>
                <div><label className="text-xs font-medium text-slate-500">Managed by</label><input value={itDepForm.managedBy} onChange={e => setItDepForm(f => ({ ...f, managedBy: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-3 py-2 text-sm" /></div>
                <div><label className="text-xs font-medium text-slate-500">Point of contact</label><input value={itDepForm.poc} onChange={e => setItDepForm(f => ({ ...f, poc: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-3 py-2 text-sm" /></div>
                <div><label className="text-xs font-medium text-slate-500">Criticality</label><select value={itDepForm.criticality} onChange={e => setItDepForm(f => ({ ...f, criticality: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-2.5 py-2 text-sm bg-slate-800">{["High", "Medium", "Low"].map(c => <option key={c}>{c}</option>)}</select></div>
                <div><label className="text-xs font-medium text-slate-500">Business RPO</label><input value={itDepForm.bizRPO} onChange={e => setItDepForm(f => ({ ...f, bizRPO: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-3 py-2 text-sm" placeholder="e.g. 01:00" /></div>
                <div><label className="text-xs font-medium text-slate-500">Application RPO</label><input value={itDepForm.appRPO} onChange={e => setItDepForm(f => ({ ...f, appRPO: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-3 py-2 text-sm" /></div>
                <div><label className="text-xs font-medium text-slate-500">Application RTO</label><input value={itDepForm.appRTO} onChange={e => setItDepForm(f => ({ ...f, appRTO: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-3 py-2 text-sm" placeholder="e.g. 4h" /></div>
              </div>
              <div className="flex justify-end gap-2 mt-4"><button onClick={() => setAddItDep(false)} className="rounded-xl px-4 py-2 text-sm font-medium text-slate-300 border border-slate-700">Cancel</button><button onClick={saveItDep} disabled={!itDepForm.name} className="bg-gradient-to-b from-teal-500 to-teal-700 hover:from-teal-400 hover:to-teal-600 shadow-md disabled:opacity-40 text-white rounded-xl px-5 py-2 text-sm font-semibold transition-colors">Add dependency</button></div>
            </Card>
          )}
          <Card className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-xs text-slate-400 uppercase tracking-wide">{["No.", "IT Service / Application", "Description", "Managed by", "POC", "Biz RPO", "App RPO", "Criticality", "App RTO"].map(h => <th key={h} className="px-4 py-3 font-medium whitespace-nowrap">{h}</th>)}</tr></thead>
              <tbody>
                {sel.itDeps.length === 0 && <tr><td colSpan={9} className="px-4 py-4 text-slate-400">No IT dependencies recorded — add the systems the critical processes rely on.</td></tr>}
                {sel.itDeps.map(d => (
                  <tr key={d.no} className="border-t border-slate-700">
                    <td className="px-4 py-3 text-slate-400">{d.no}</td>
                    <td className="px-4 py-3 font-medium text-slate-100">{d.name}</td>
                    <td className="px-4 py-3 text-slate-500">{d.desc}</td>
                    <td className="px-4 py-3 text-slate-500 whitespace-nowrap">{d.managedBy}</td>
                    <td className="px-4 py-3 text-slate-500 whitespace-nowrap">{d.poc}</td>
                    <td className="px-4 py-3 text-slate-300">{d.bizRPO}</td>
                    <td className="px-4 py-3 text-slate-300">{d.appRPO}</td>
                    <td className="px-4 py-3"><span className={`text-xs rounded-full px-2 py-0.5 font-medium ${d.criticality === "High" ? "bg-rose-900 text-rose-300" : "bg-amber-900 text-amber-300"}`}>{d.criticality}</span></td>
                    <td className="px-4 py-3 text-slate-200 font-semibold">{d.appRTO}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </div>
      )}

      {biaTab === "Resource Dependencies" && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-500 max-w-2xl">People, facilities, equipment, vital records and vendors the critical processes need. The minimum recovery requirement drives BCP resourcing.</p>
            <button onClick={() => setAddResDep(v => !v)} className="bg-gradient-to-b from-teal-500 to-teal-700 hover:from-teal-400 hover:to-teal-600 shadow-md text-white rounded-xl px-4 py-2 text-sm font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap"><Plus size={14} /> Add resource dependency</button>
          </div>
          {addResDep && (
            <Card className="p-5">
              <div className="font-semibold text-slate-100 mb-3 text-sm">New resource dependency</div>
              <div className="grid md:grid-cols-3 gap-3">
                <div><label className="text-xs font-medium text-slate-500">Dependency type</label><select value={resDepForm.type} onChange={e => setResDepForm(f => ({ ...f, type: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-2.5 py-2 text-sm bg-slate-800">{["People", "Facility", "Equipment", "Vital Records", "Vendor / Supplier"].map(t => <option key={t}>{t}</option>)}</select></div>
                <div className="md:col-span-2"><label className="text-xs font-medium text-slate-500">Description</label><input value={resDepForm.desc} onChange={e => setResDepForm(f => ({ ...f, desc: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-3 py-2 text-sm" /></div>
                <div><label className="text-xs font-medium text-slate-500">BAU number</label><input value={resDepForm.bau} onChange={e => setResDepForm(f => ({ ...f, bau: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-3 py-2 text-sm" /></div>
                <div><label className="text-xs font-medium text-slate-500">Minimum at recovery</label><input value={resDepForm.minRecovery} onChange={e => setResDepForm(f => ({ ...f, minRecovery: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-3 py-2 text-sm" /></div>
                <div><label className="text-xs font-medium text-slate-500">Criticality</label><select value={resDepForm.criticality} onChange={e => setResDepForm(f => ({ ...f, criticality: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-2.5 py-2 text-sm bg-slate-800">{["High", "Medium", "Low"].map(c => <option key={c}>{c}</option>)}</select></div>
                <div className="md:col-span-3"><label className="text-xs font-medium text-slate-500">Recovery strategy</label><input value={resDepForm.recovery} onChange={e => setResDepForm(f => ({ ...f, recovery: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-3 py-2 text-sm" /></div>
              </div>
              <div className="flex justify-end gap-2 mt-4"><button onClick={() => setAddResDep(false)} className="rounded-xl px-4 py-2 text-sm font-medium text-slate-300 border border-slate-700">Cancel</button><button onClick={saveResDep} disabled={!resDepForm.desc} className="bg-gradient-to-b from-teal-500 to-teal-700 hover:from-teal-400 hover:to-teal-600 shadow-md disabled:opacity-40 text-white rounded-xl px-5 py-2 text-sm font-semibold transition-colors">Add dependency</button></div>
            </Card>
          )}
          <Card className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-xs text-slate-400 uppercase tracking-wide">{["No.", "Dependency type", "Description", "BAU number", "Min recovery", "Criticality", "Recovery strategy"].map(h => <th key={h} className="px-4 py-3 font-medium whitespace-nowrap">{h}</th>)}</tr></thead>
              <tbody>
                {sel.resDeps.length === 0 && <tr><td colSpan={7} className="px-4 py-4 text-slate-400">No resource dependencies recorded.</td></tr>}
                {sel.resDeps.map(d => (
                  <tr key={d.no} className="border-t border-slate-700">
                    <td className="px-4 py-3 text-slate-400">{d.no}</td>
                    <td className="px-4 py-3"><span className="text-xs bg-slate-700 rounded-full px-2 py-0.5 text-slate-300">{d.type}</span></td>
                    <td className="px-4 py-3 font-medium text-slate-100">{d.desc}</td>
                    <td className="px-4 py-3 text-slate-300">{d.bau}</td>
                    <td className="px-4 py-3 text-slate-300">{d.minRecovery}</td>
                    <td className="px-4 py-3"><span className={`text-xs rounded-full px-2 py-0.5 font-medium ${d.criticality === "High" ? "bg-rose-900 text-rose-300" : "bg-amber-900 text-amber-300"}`}>{d.criticality}</span></td>
                    <td className="px-4 py-3 text-slate-500 max-w-xs">{d.recovery}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </div>
      )}

      {biaTab === "Risk Assessment" && (() => {
        const critProcs = sel.processes.filter(p => critFromRTO(p.rto ?? calcRTO(p.impacts)) !== "Non-Critical");
        const catTone = (c) => c === "Disaster Recovery" ? "bg-violet-900 text-violet-300" : "bg-cyan-900 text-cyan-300";
        return (
          <div className="space-y-4">
            <Card className="p-4 text-sm text-slate-500">Continuity risks are assessed against the <strong className="text-slate-200">critical processes</strong> identified in this BIA. Each is categorized by best-practice taxonomy — <strong className="text-slate-200">Business Continuity</strong> or <strong className="text-slate-200">Disaster Recovery</strong> — so it rolls up under BCMS risks, and carries its own treatment and tracking just like the enterprise register.</Card>

            <Card className="p-5">
              <div className="flex items-center justify-between mb-3">
                <div className="font-semibold text-slate-100 text-sm">Critical processes in scope <span className="font-normal text-slate-400">({critProcs.length})</span></div>
                <button onClick={() => setAddBiaRisk(v => !v)} className="bg-gradient-to-b from-teal-500 to-teal-700 hover:from-teal-400 hover:to-teal-600 shadow-md text-white rounded-xl px-4 py-2 text-sm font-semibold flex items-center gap-1.5 transition-colors"><Plus size={14} /> Assess a continuity risk</button>
              </div>
              {critProcs.length === 0 && <div className="text-sm text-slate-400">No critical processes yet — complete the impact assessment first.</div>}
              <div className="grid md:grid-cols-2 gap-2">
                {critProcs.map(p => {
                  const linked = sel.risks.filter(r => r.process === p.title);
                  return (
                    <div key={p.no} className="rounded-xl border border-slate-700 p-3">
                      <div className="flex items-center justify-between"><span className="text-sm font-medium text-slate-100">{p.title}</span><span className="text-xs rounded-full px-2 py-0.5 font-medium text-white" style={{ background: (rtoPriority(p.rto ?? calcRTO(p.impacts)) || {}).c }}>{(rtoPriority(p.rto ?? calcRTO(p.impacts)) || {}).t}</span></div>
                      <div className="text-xs text-slate-400 mt-0.5">{linked.length} risk(s) assessed</div>
                      <button onClick={() => { setBiaRiskForm(f => ({ ...f, process: p.title })); setAddBiaRisk(true); }} className="text-xs text-teal-300 font-medium hover:underline mt-1">+ Assess risk for this process</button>
                    </div>
                  );
                })}
              </div>
            </Card>

            {addBiaRisk && (
              <Card className="p-5">
                <div className="font-semibold text-slate-100 mb-3 text-sm">Assess a continuity risk</div>
                <div className="grid md:grid-cols-2 gap-3">
                  <div><label className="text-xs font-medium text-slate-500">Critical process</label><select value={biaRiskForm.process} onChange={e => setBiaRiskForm(f => ({ ...f, process: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-2.5 py-2 text-sm bg-slate-800"><option value="">Select process…</option>{critProcs.map(p => <option key={p.no} value={p.title}>{p.title}</option>)}</select></div>
                  <div><label className="text-xs font-medium text-slate-500">Category (taxonomy)</label><select value={biaRiskForm.category} onChange={e => setBiaRiskForm(f => ({ ...f, category: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-2.5 py-2 text-sm bg-slate-800"><option>Business Continuity</option><option>Disaster Recovery</option></select></div>
                  <div className="md:col-span-2"><label className="text-xs font-medium text-slate-500">Risk title</label><input value={biaRiskForm.title} onChange={e => setBiaRiskForm(f => ({ ...f, title: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-3 py-2 text-sm" /></div>
                  <div className="md:col-span-2"><label className="text-xs font-medium text-slate-500">Description</label>
                    <textarea value={biaRiskForm.desc} onChange={e => setBiaRiskForm(f => ({ ...f, desc: e.target.value }))} rows={2} className="mt-1 w-full rounded-xl border border-slate-700 px-3 py-2 text-sm" />
                    <AiTextAssist kind="treatment" draft={biaRiskForm.desc} context={`continuity risk for process ${biaRiskForm.process}`} onApply={t => setBiaRiskForm(f => ({ ...f, desc: t }))} />
                  </div>
                  <div><label className="text-xs font-medium text-slate-500">Likelihood (1–5): {biaRiskForm.likelihood}</label><input type="range" min={1} max={5} value={biaRiskForm.likelihood} onChange={e => setBiaRiskForm(f => ({ ...f, likelihood: +e.target.value }))} className="mt-2 w-full accent-teal-700" /></div>
                  <div><label className="text-xs font-medium text-slate-500">Impact (1–5): {biaRiskForm.impact}</label><input type="range" min={1} max={5} value={biaRiskForm.impact} onChange={e => setBiaRiskForm(f => ({ ...f, impact: +e.target.value }))} className="mt-2 w-full accent-teal-700" /></div>
                  <div className="md:col-span-2"><label className="text-xs font-medium text-slate-500">Treatment / mitigation</label><textarea value={biaRiskForm.treatment} onChange={e => setBiaRiskForm(f => ({ ...f, treatment: e.target.value }))} rows={2} className="mt-1 w-full rounded-xl border border-slate-700 px-3 py-2 text-sm" /></div>
                  <div><label className="text-xs font-medium text-slate-500">Treatment owner</label><input value={biaRiskForm.owner} onChange={e => setBiaRiskForm(f => ({ ...f, owner: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-3 py-2 text-sm" /></div>
                  <div><label className="text-xs font-medium text-slate-500">Target date</label><input type="date" value={biaRiskForm.target} onChange={e => setBiaRiskForm(f => ({ ...f, target: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-3 py-2 text-sm" /></div>
                </div>
                <div className="flex items-center justify-between mt-3">
                  <div className="text-xs text-slate-500">Inherent: <strong style={{ color: RATE_COLORS[inherentRating(biaRiskForm.likelihood + biaRiskForm.impact)].text }}>{biaRiskForm.likelihood + biaRiskForm.impact} · {inherentRating(biaRiskForm.likelihood + biaRiskForm.impact)}</strong> · category <strong>{biaRiskForm.category}</strong> → reflects under BCMS risks</div>
                  <div className="flex gap-2"><button onClick={() => setAddBiaRisk(false)} className="rounded-xl px-4 py-2 text-sm font-medium text-slate-300 border border-slate-700">Cancel</button><button onClick={saveBiaRisk} disabled={!biaRiskForm.title || !biaRiskForm.process} className="bg-gradient-to-b from-teal-500 to-teal-700 hover:from-teal-400 hover:to-teal-600 shadow-md disabled:opacity-40 text-white rounded-xl px-5 py-2 text-sm font-semibold transition-colors">Save risk</button></div>
                </div>
              </Card>
            )}

            <div className="space-y-2">
              {sel.risks.length === 0 && <Card className="p-6 text-sm text-slate-400">No continuity risks logged yet — assess the critical processes above.</Card>}
              {sel.risks.map((r, i) => (
                <Card key={i} className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-medium text-slate-100 text-sm">{r.title}</span>
                        <span className={`text-xs rounded-full px-2 py-0.5 font-medium ${catTone(r.category)}`}>{r.category}</span>
                        {r.likelihood && <Pill map={RATE_COLORS} label={inherentRating(r.likelihood + r.impact)} />}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">{r.desc}</div>
                      {r.process && <div className="text-xs text-slate-400 mt-0.5">Process: {r.process}{r.treatment ? ` · Treatment: ${r.treatment}` : ""}{r.owner ? ` · ${r.owner}` : ""}{r.target ? ` · ${r.target}` : ""}</div>}
                    </div>
                    {r.erm ? (
                      <button onClick={() => { const er = risks.find(x => x.id === r.erm); if (er) openRisk(er); }} className="text-xs text-teal-300 font-semibold hover:underline whitespace-nowrap flex items-center gap-1 flex-shrink-0">{r.erm} <ArrowRight size={11} /></button>
                    ) : <button onClick={() => {
                      const newId = `ERM-${String(100 + (risks.length) + 1)}`;
                      const cat = r.category === "Disaster Recovery" ? "Disaster Recovery Risk" : "Business Continuity Risk";
                      addRisk && addRisk({ id: newId, title: r.title, statement: r.desc || r.title, dept: sel.control.department, process: r.process || "—", category: cat, owner: r.owner || "To be assigned", controlOwner: "To be assigned", mitOwner: r.owner || "To be assigned", L: r.likelihood || 3, I: r.impact || 4, ctrl: 5, lifecycle: "Submitted", treatment: r.treatment || "—", kri: "—", tier: 2, sharedWith: [], links: { incidents: 0, bia: sel.id, assets: 0, assetIds: [], infosec: [] }, review: r.target || "—" });
                      setDocs(ds => ds.map(d => d.id !== selId ? d : { ...d, risks: d.risks.map(x => x === r ? { ...x, erm: newId } : x) }));
                      toast(`${r.title} promoted to the register as ${newId} (${cat})`, "success");
                    }} className="text-xs text-white bg-gradient-to-b from-teal-500 to-teal-700 hover:from-teal-400 hover:to-teal-600 shadow-md rounded-lg px-2.5 py-1.5 font-medium whitespace-nowrap transition-colors flex-shrink-0">Promote to register</button>}
                  </div>
                </Card>
              ))}
            </div>
          </div>
        );
      })()}
    </div>
  );
};
