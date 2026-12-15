"use client";
import { useState, type ReactNode } from "react";
import { CheckCircle2, ChevronDown, CornerUpLeft, History, PenLine, Search, Send, Trash2, Undo2 } from "lucide-react";
import { ChangeHistory } from "@/components/workflow/ChangeHistory";
import { ProgressTrack } from "@/components/workflow/ProgressTrack";
import { Card } from "@/components/ui/Card";
import { InfoTip, MoreInfo } from "@/components/ui/InfoTip";
import { Disclosure, Reveal } from "@/components/ui/Reveal";
import {
  ANNEX_A, LEAD, SOA_STATUSES, SOA_THEMES, allowedSoa, controlRisks, soaChangedControls, soaCountText, soaCounts, soaGaps, soaInForce, soaOpen, soaProgress,
  type AnnexControl, type SoaEntry, type SoaImplStatus, type SoaTheme, type SoaVersion,
} from "@/lib/isms";
import { ghostBtn, inputCls, primaryBtn, selectCls } from "@/modules/erm/parts";
import { useGrc } from "@/store/grc";
import { useIsms } from "@/store/isms";
import type { InfosecRisk } from "@/types/domain";
import { TonePill, runSoa, type Tone } from "./shared";

const field = inputCls.replace("mt-1 ", "");
const pick = selectCls.replace("mt-1 ", "");

type Filter = "All" | SoaImplStatus | "Excluded";
const STATUS_TONE: Record<SoaImplStatus, Tone> = { Implemented: "ok", "Partly implemented": "warn", Planned: "info", "Not implemented": "bad" };
const matches = (e: SoaEntry, f: Filter) => f === "All" || (f === "Excluded" ? !e.applicable : e.applicable && e.status === f);

/** Asks for a reason before a step that needs one. */
const WithReason = ({ label, icon, placeholder, confirm, onConfirm }: { label: string; icon: ReactNode; placeholder: string; confirm: string; onConfirm: (reason: string) => boolean }) => {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  if (!open) return <button type="button" onClick={() => setOpen(true)} className={ghostBtn}>{icon}{label}</button>;
  return (
    <div className="reveal w-full max-w-xl rounded-xl border border-line bg-inset p-3">
      <textarea value={text} onChange={(e) => setText(e.target.value)} rows={2} autoFocus placeholder={placeholder} aria-label={placeholder} className={field} />
      <div className="flex gap-2 mt-2">
        <button type="button" disabled={!text.trim()} onClick={() => { if (onConfirm(text)) { setOpen(false); setText(""); } }} className={primaryBtn}>{confirm}</button>
        <button type="button" onClick={() => setOpen(false)} className={ghostBtn}>Cancel</button>
      </div>
    </div>
  );
};

/** Edit one control in place. Excluding it needs a justification. */
const EditRow = ({ control, entry, firstEdit, inForceVersion, close }: { control: AnnexControl; entry: SoaEntry; firstEdit: boolean; inForceVersion?: number; close: () => void }) => {
  const [e, setE] = useState<SoaEntry>(entry);
  const needsWhy = !e.applicable && !e.justification.trim();
  const save = () => {
    const ok = runSoa({ type: "edit", control: control.id, patch: e }, firstEdit && inForceVersion ? `A new draft version is open. Version ${inForceVersion} stays in force until the Risk Committee approves the new one` : `${control.id} saved in the draft`);
    if (ok) close();
  };
  return (
    <tr className="bg-inset">
      <td colSpan={6} className="px-4 py-3">
        <div className="reveal grid md:grid-cols-[10rem_12rem_12rem_1fr] gap-3 items-start">
          <div>
            <div className="text-xs font-medium text-slate-400 mb-1">Does it apply?</div>
            <select value={e.applicable ? "yes" : "no"} onChange={(ev) => setE({ ...e, applicable: ev.target.value === "yes" })} className={pick} aria-label={`${control.id}: does it apply`}>
              <option value="yes">Applies</option>
              <option value="no">Excluded</option>
            </select>
          </div>
          {e.applicable && (
            <>
              <div>
                <div className="text-xs font-medium text-slate-400 mb-1">Implementation</div>
                <select value={e.status} onChange={(ev) => setE({ ...e, status: ev.target.value as SoaImplStatus })} className={pick} aria-label={`${control.id}: implementation`}>
                  {SOA_STATUSES.map((s) => <option key={s}>{s}</option>)}
                </select>
              </div>
              <div>
                <div className="text-xs font-medium text-slate-400 mb-1">Owner</div>
                <input value={e.owner} onChange={(ev) => setE({ ...e, owner: ev.target.value })} className={field} aria-label={`${control.id}: owner`} />
              </div>
            </>
          )}
          <div className={e.applicable ? "" : "md:col-span-3"}>
            <div className="text-xs font-medium text-slate-400 mb-1">{e.applicable ? "Justification (optional)" : "Why does it not apply? (required)"}</div>
            <input value={e.justification} onChange={(ev) => setE({ ...e, justification: ev.target.value })} className={field} aria-label={`${control.id}: justification`} placeholder={e.applicable ? "Why the control is needed" : "For example: no software is developed in-house"} />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 mt-3">
          <button type="button" disabled={needsWhy} onClick={save} className={primaryBtn}><CheckCircle2 size={14} /> Save</button>
          <button type="button" onClick={close} className={ghostBtn}>Cancel</button>
          {firstEdit && inForceVersion && <span className="text-xs text-slate-500">Saving opens a new draft version. Version {inForceVersion} stays in force until the Risk Committee approves the new one.</span>}
        </div>
      </td>
    </tr>
  );
};

const ThemeSection = ({ theme, clause, text, version, compare, filter, query, canEdit, firstEdit, inForceVersion, isRisks, openRiskId }: {
  theme: SoaTheme; clause: string; text: string; version: SoaVersion; compare: SoaVersion | null; filter: Filter; query: string; canEdit: boolean; firstEdit: boolean; inForceVersion?: number; isRisks: InfosecRisk[]; openRiskId: (id: string) => void;
}) => {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const controls = ANNEX_A.filter((c) => c.theme === theme);
  const q = query.trim().toLowerCase();
  const rows = controls.filter((c) => matches(version.entries[c.id], filter) && (!q || `${c.id} ${c.title} ${version.entries[c.id].owner}`.toLowerCase().includes(q)));
  const counts = soaCounts(version, theme);
  const narrowed = filter !== "All" || !!q;
  const changed = compare ? new Set(soaChangedControls(compare, version)) : new Set<string>();
  const nChanged = controls.filter((c) => changed.has(c.id)).length;
  return (
    <section className="rounded-2xl glass-card overflow-hidden" data-soa-theme={theme}>
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="disclosure-head w-full text-left px-5 py-3 flex items-center gap-3">
        <span className="w-9 h-9 rounded-xl bg-teal-900 text-teal-200 text-xs font-semibold flex items-center justify-center flex-shrink-0">{clause}</span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2">
            <span className="text-[15px] font-semibold text-slate-50 leading-tight">{theme} controls</span>
            {nChanged > 0 && <TonePill tone="warn">{nChanged} changed in this draft</TonePill>}
          </span>
          <span className="block text-xs text-slate-400 mt-0.5">{soaCountText(counts)}{narrowed ? ` · ${rows.length} ${rows.length === 1 ? "matches" : "match"} the filter` : ""}</span>
        </span>
        <span className="text-xs font-medium text-slate-400 flex items-center gap-1 flex-shrink-0">{open ? "Hide" : "Show"}<ChevronDown size={14} className={`transition-transform ${open ? "rotate-180" : ""}`} /></span>
      </button>
      {open && (
        <div className="reveal border-t border-line overflow-x-auto">
          <div className="px-5 pt-3 text-xs text-slate-500">{text}</div>
          <table className="w-full text-sm mt-1">
            <thead>
              <tr className="text-left text-xs text-slate-400 uppercase tracking-wide">
                {["Control", "Applies", "Implementation", "Owner", "Asset risks it treats", ""].map((h) => <th key={h} className="px-4 py-2.5 font-medium whitespace-nowrap">{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && <tr><td colSpan={6} className="px-4 py-6 text-center text-sm text-slate-500">No {theme.toLowerCase()} controls match the filter.</td></tr>}
              {rows.map((c) => {
                const e = version.entries[c.id];
                const treats = controlRisks(c.id, isRisks);
                if (editing === c.id) return <EditRow key={c.id} control={c} entry={e} firstEdit={firstEdit} inForceVersion={inForceVersion} close={() => setEditing(null)} />;
                return (
                  <tr key={c.id} className="border-t border-slate-700 align-top" data-soa-control={c.id}>
                    <td className="px-4 py-2.5"><div className="text-slate-100"><span className="font-mono text-xs text-slate-500 mr-2">{c.id}</span>{c.title}{changed.has(c.id) && <span className="ml-2 align-middle"><TonePill tone="warn">Changed</TonePill></span>}</div>{e.justification && <div className="text-xs text-slate-500 mt-0.5">{e.applicable ? "" : "Excluded: "}{e.justification}</div>}</td>
                    <td className="px-4 py-2.5 text-xs whitespace-nowrap">{e.applicable ? <span className="text-slate-300">Applies</span> : <TonePill tone="muted">Excluded</TonePill>}</td>
                    <td className="px-4 py-2.5 whitespace-nowrap">{e.applicable ? <TonePill tone={STATUS_TONE[e.status]}>{e.status}</TonePill> : <span className="text-xs text-slate-500">—</span>}</td>
                    <td className="px-4 py-2.5 text-slate-400 text-xs whitespace-nowrap">{e.applicable ? e.owner || <span className="text-rose-300">No owner</span> : "—"}</td>
                    <td className="px-4 py-2.5">{treats.length ? treats.map((r) => <button key={r.id} type="button" title={`${r.threat} on ${r.asset}`} onClick={() => openRiskId(r.id)} className="text-xs bg-inset-2 rounded-full px-2 py-0.5 mr-1 text-teal-300 hover:underline">{r.id}</button>) : <span className="text-xs text-slate-500">—</span>}</td>
                    <td className="px-4 py-2.5 text-right">{canEdit && <button type="button" onClick={() => setEditing(c.id)} className="text-xs text-teal-300 font-medium hover:underline inline-flex items-center gap-1" aria-label={`Edit ${c.id}`}><PenLine size={12} /> Edit</button>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};

/** The Statement of Applicability: the 93 Annex A controls by theme, in versions the Risk Committee approves. */
export const SoaTab = ({ isRisks, openRiskId }: { isRisks: InfosecRisk[]; openRiskId: (id: string) => void }) => {
  const soa = useIsms((s) => s.soa);
  const user = useGrc((s) => s.user);
  const can = allowedSoa(soa, user);
  const inForce = soaInForce(soa);
  const open = soaOpen(soa);
  const [showDraft, setShowDraft] = useState(true);
  const [filter, setFilter] = useState<Filter>("All");
  const [query, setQuery] = useState("");
  const version = open && showDraft ? open : inForce ?? open;
  if (!version) return <Card className="p-5 text-sm text-slate-400">No statement has been started yet.</Card>;
  const viewingDraft = version === open;
  const counts = soaCounts(version);
  const nChanged = open && inForce ? soaChangedControls(inForce, open).length : 0;
  const gaps = open ? soaGaps(open) : [];
  const filters: { id: Filter; n: number }[] = [
    { id: "All", n: counts.total }, { id: "Implemented", n: counts.implemented }, { id: "Partly implemented", n: counts.partly }, { id: "Planned", n: counts.planned }, { id: "Not implemented", n: counts.notImplemented }, { id: "Excluded", n: counts.excluded },
  ];
  // Editing is possible on the draft, or on the approved version when no draft is open (the first edit opens one).
  const canEdit = can.has("edit") && (viewingDraft || !open);

  return (
    <div className="space-y-4">
      {/* Version banner */}
      <Card className="p-5">
        <div className="flex flex-wrap items-start gap-x-6 gap-y-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-[15px] font-semibold text-slate-50">Statement of Applicability</h3>
              <InfoTip term="Statement of Applicability" text="The list of all 93 security controls in Annex A of ISO/IEC 27001:2022. For each one it says whether it applies to the organisation and why, how far it is implemented and who owns it." />
              {inForce ? <TonePill tone="ok">Version {inForce.version} in force</TonePill> : <TonePill tone="muted">No approved version yet</TonePill>}
              {open && <TonePill tone={open.status === "Returned" ? "bad" : "warn"}>Version {open.version} · {open.status === "Draft" ? "draft" : open.status === "Returned" ? "sent back" : "with the Risk Committee"}</TonePill>}
            </div>
            <p className="text-sm text-slate-400 mt-1">
              {inForce ? <>Version {inForce.version} was approved by {inForce.approvedBy} on {inForce.approvedAt?.slice(0, 10)}.{inForce.version === 1 && " It is sample starting data."} </> : null}
              {open ? <>Version {open.version} was opened by {open.openedBy} on {open.openedAt.slice(0, 10)}{inForce ? ` and differs from version ${inForce.version} in ${nChanged} ${nChanged === 1 ? "control" : "controls"}` : ""}. {inForce ? `Version ${inForce.version} stays in force until the Risk Committee approves it.` : ""}</> : "No change is being prepared."}
            </p>
          </div>
          <MoreInfo label="How changes are approved">
            The {LEAD} edits the statement. The first edit after an approval opens the next version as a draft, and the approved version stays in force. The draft goes to the Risk Committee, which approves it or sends it back with a reason. Every change is kept in the history below.
          </MoreInfo>
        </div>
        {open && <div className="mt-4"><ProgressTrack steps={soaProgress(soa)} label="Progress of the open version" /></div>}

        <div className="flex flex-wrap items-start gap-2 mt-4">
          {open && inForce && (
            <div className="inline-flex rounded-xl border border-slate-600 overflow-hidden text-sm" role="group" aria-label="Version shown">
              <button type="button" aria-pressed={viewingDraft} onClick={() => setShowDraft(true)} className={`px-3 py-2 ${viewingDraft ? "bg-teal-900 text-teal-200 font-medium" : "text-slate-300"}`}>Show version {open.version} ({open.status === "With Risk Committee" ? "for approval" : "draft"})</button>
              <button type="button" aria-pressed={!viewingDraft} onClick={() => setShowDraft(false)} className={`px-3 py-2 border-l border-slate-600 ${!viewingDraft ? "bg-teal-900 text-teal-200 font-medium" : "text-slate-300"}`}>Show version {inForce.version} (in force)</button>
            </div>
          )}
          {can.has("submit") && <button type="button" disabled={gaps.length > 0} title={gaps.length ? `Still needed: ${gaps.join("; ")}` : undefined} onClick={() => runSoa({ type: "submit" }, `Version ${open?.version} sent to the Risk Committee`)} className={primaryBtn}><Send size={14} /> Send version {open?.version} to the Risk Committee</button>}
          {can.has("withdraw") && <button type="button" onClick={() => runSoa({ type: "withdraw" }, "Taken back to edit")} className={ghostBtn}><Undo2 size={14} /> Take back to edit</button>}
          {can.has("approve") && <button type="button" onClick={() => runSoa({ type: "approve" }, `Version ${open?.version} approved. It is now in force`)} className={primaryBtn}><CheckCircle2 size={14} /> Approve version {open?.version}</button>}
          {can.has("return") && <WithReason label="Send back" icon={<CornerUpLeft size={14} />} placeholder="What needs to change" confirm="Send back" onConfirm={(reason) => runSoa({ type: "return", reason }, "Sent back to the information security lead")} />}
          {can.has("discard") && <WithReason label="Discard the draft" icon={<Trash2 size={14} />} placeholder="Why the draft is being discarded" confirm="Discard the draft" onConfirm={(reason) => runSoa({ type: "discard", reason }, "Draft discarded. The approved version stays in force")} />}
        </div>
        {can.has("submit") && gaps.length > 0 && <div className="text-xs text-rose-300 mt-2">Before it can be sent: {gaps.join("; ")}.</div>}
        {open?.status === "With Risk Committee" && !can.has("approve") && <div className="text-xs text-slate-500 mt-2">Waiting for the Risk Committee to approve version {open.version} or send it back.</div>}
        {!can.has("edit") && !can.has("approve") && !open && <div className="text-xs text-slate-500 mt-2">Only the {LEAD} can change the statement. Changes take effect when the Risk Committee approves them.</div>}
      </Card>

      {/* Filter */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1" role="group" aria-label="Filter by implementation status">
          {filters.map((f) => (
            <button key={f.id} type="button" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)} className={`text-xs rounded-lg px-2.5 py-1.5 font-medium transition-colors ${filter === f.id ? "bg-teal-900 text-teal-200" : "text-slate-400 hover:text-slate-200"}`}>
              {f.id === "All" ? "All controls" : f.id} <span className="tabular-nums opacity-80">· {f.n}</span>
            </button>
          ))}
        </div>
        <div className="relative ml-auto">
          <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find a control or an owner" aria-label="Find a control or an owner" className="rounded-lg border border-slate-700 pl-8 pr-2 py-1.5 text-xs w-56 focus:outline-none focus:border-teal-400" />
        </div>
      </div>
      <div className="text-xs text-slate-500 -mt-2">Showing version {version.version}{viewingDraft ? " (not in force yet)" : " (in force)"} · {soaCountText(counts)}. Open a theme to see its controls.</div>

      {SOA_THEMES.map((t) => (
        <ThemeSection key={t.theme} {...t} version={version} compare={viewingDraft ? inForce : null} filter={filter} query={query} canEdit={canEdit} firstEdit={!open} inForceVersion={inForce?.version} isRisks={isRisks} openRiskId={openRiskId} />
      ))}

      <Reveal>
        <Disclosure title="Version and change history" sub="Every version, edit, approval and return, newest first." icon={<History />}>
          <div className="flex flex-wrap gap-2 mb-4">
            {soa.versions.map((v) => <TonePill key={v.version} tone={v.status === "Approved" ? "ok" : v.status === "Superseded" ? "muted" : "warn"}>Version {v.version} · {v.status === "Approved" ? `in force since ${v.approvedAt?.slice(0, 10)}` : v.status === "Superseded" ? `replaced (approved ${v.approvedAt?.slice(0, 10)})` : v.status.toLowerCase()}</TonePill>)}
          </div>
          <ChangeHistory entries={soa.history} limit={8} />
        </Disclosure>
      </Reveal>
    </div>
  );
};
