"use client";
import type { ReactNode } from "react";
import { HardHat, ShieldAlert } from "lucide-react";
import { closedLabel, followUpActions, responseLead, streamLabel, type ReportState } from "@/lib/incidents";
import type { IncidentEvent, IncidentSeverity, IncidentStatus, IncidentStream, ResponsePriority } from "@/types/incident";

export const inputCls = "mt-1 w-full rounded-xl border border-slate-700 px-3 py-2 text-sm focus:outline-none focus:border-teal-400";
export const selectCls = "mt-1 w-full rounded-xl border border-slate-700 px-2.5 py-2 text-sm bg-slate-800 focus:outline-none focus:border-teal-400";
export const primaryBtn = "btn-primary text-white rounded-xl px-4 py-2 text-sm font-semibold transition-colors inline-flex items-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed";
export const ghostBtn = "rounded-xl border border-slate-600 px-3 py-2 text-sm text-slate-200 hover:border-teal-400 hover:text-teal-200 transition-colors inline-flex items-center gap-2";
export const linkBtn = "text-xs text-teal-300 font-medium hover:underline whitespace-nowrap";

/** Matte tints shared by the pills below. */
const TINT = {
  green: { bg: "rgba(61,150,116,0.18)", text: "#26634d" },
  sand: { bg: "rgba(209,178,78,0.28)", text: "#695321" },
  clay: { bg: "rgba(190,103,54,0.20)", text: "#884623" },
  rose: { bg: "rgba(136,44,76,0.16)", text: "#782b45" },
  blue: { bg: "rgba(48,115,180,0.16)", text: "#1e4f80" },
  grey: { bg: "rgba(44, 46, 58,0.08)", text: "#414b66" },
};
type Tint = (typeof TINT)[keyof typeof TINT];

const Chip = ({ tint, children, title }: { tint: Tint; children: ReactNode; title?: string }) => (
  <span title={title} className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap" style={{ background: tint.bg, color: tint.text }}>
    {children}
  </span>
);

const SEVERITY_TINT: Record<IncidentSeverity, Tint> = { Low: TINT.green, Medium: TINT.sand, High: TINT.clay, Critical: TINT.rose };
const PRIORITY_TINT: Record<ResponsePriority, Tint> = { Low: TINT.grey, Normal: TINT.blue, High: TINT.clay, Immediate: TINT.rose };

export const SeverityPill = ({ level }: { level: IncidentSeverity | "" }) => (level ? <Chip tint={SEVERITY_TINT[level]}>{level} severity</Chip> : <Chip tint={TINT.grey}>Severity not set</Chip>);
export const PriorityPill = ({ level }: { level: ResponsePriority | "" }) => (level ? <Chip tint={PRIORITY_TINT[level]}>{level} priority</Chip> : null);

const statusTint = (s: IncidentStatus): Tint => {
  if (s === "Closed") return TINT.green;
  if (s === "Draft" || s === "Duplicate" || s === "Not accepted" || s === "On hold") return TINT.grey;
  if (s === "Returned" || s === "Reopened") return TINT.clay;
  if (s === "Pending risk verification" || s === "Submitted" || s === "HSE triage") return TINT.sand;
  return TINT.blue;
};
export const StatusPill = ({ status }: { status: IncidentStatus }) => <Chip tint={statusTint(status)}>{status}</Chip>;
/** The status of a case. A closed case with follow-up actions still open says so. */
export const CaseStatusPill = ({ inc }: { inc: IncidentEvent }) =>
  followUpActions(inc).length ? <Chip tint={TINT.sand}>{closedLabel(inc)}</Chip> : <StatusPill status={inc.status} />;

/** The response level and who leads. Nothing is shown until the level is set at triage. */
export const LevelPill = ({ inc, withLead = false }: { inc: IncidentEvent; withLead?: boolean }) => {
  const lead = responseLead(inc);
  if (!lead) return null;
  return (
    <Chip tint={lead.level === 3 ? TINT.rose : lead.level === 2 ? TINT.clay : TINT.grey} title={`${lead.text} Led by: ${lead.lead}.`}>
      {lead.label}{withLead ? ` · led by ${lead.lead}` : ""}
    </Chip>
  );
};

/** Where the incident report stands, without naming it: "Due 18 Dec 2026", "Sent 14 Dec 2026, in time". Empty when there is nothing to say. */
export const reportShort = (r: ReportState, closed = false): string => {
  if (!r.due || (closed && r.status === "Not sent")) return "";
  if (r.status === "Approved") return `Approved${r.late ? " (sent late)" : ""}`;
  if (r.status === "Sent back") return "Sent back for corrections";
  if (r.status === "Sent") return `Sent ${when(r.sentAt?.slice(0, 10))}${r.late ? `, after the due date of ${when(r.due)}` : ", in time"}`;
  return r.late ? `Was due ${when(r.due)}: not sent yet` : `Due ${when(r.due)}`;
};
export const reportName = (r: ReportState) => (r.rcaRequired ? "Incident report and root cause" : "Incident report");
/** The same in one line for lists: "Incident report and root cause: was due 1 Jun 2026: not sent yet". */
export const reportLine = (r: ReportState, closed = false): string => {
  const short = reportShort(r, closed);
  return short ? `${reportName(r)}: ${short.charAt(0).toLowerCase()}${short.slice(1)}` : "";
};

export const STREAM_COLOR: Record<IncidentStream, string> = { Risk: "#3073b4", HSE: "#be6736" };
export const StreamIcon = ({ stream, size = 14 }: { stream: IncidentStream; size?: number }) => (stream === "Risk" ? <ShieldAlert size={size} /> : <HardHat size={size} />);
export const StreamChip = ({ stream }: { stream: IncidentStream }) => (
  <Chip tint={stream === "Risk" ? TINT.blue : TINT.clay}>
    <StreamIcon stream={stream} size={12} /> {streamLabel(stream)}
  </Chip>
);

export const Tag = ({ children, tone = "grey" }: { children: ReactNode; tone?: keyof typeof TINT }) => <Chip tint={TINT[tone]}>{children}</Chip>;

/** A date and time as people read it: 7 Dec 2026, 11:30. */
export const when = (iso: string | null | undefined): string => {
  if (!iso) return "—";
  const [d, t] = iso.split("T");
  const [y, m, day] = d.split("-").map(Number);
  const month = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][m - 1];
  return `${day} ${month} ${y}${t ? `, ${t.slice(0, 5)}` : ""}`;
};
export const eventTime = (t: IncidentEvent["occurred"]): string => (t.unknown ? `Not known (${t.unknownReason || "no reason given"})` : when(t.at));

/** Local date and time for form defaults and comparisons, YYYY-MM-DDTHH:mm. */
export const nowLocal = (): string => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};

/** Form field with its label, an optional hint and its validation message. */
export const Field = ({ label, hint, error, children, className = "" }: { label: ReactNode; hint?: ReactNode; error?: string; children: ReactNode; className?: string }) => (
  <div className={className}>
    <label className="text-xs font-medium text-slate-300 flex items-center gap-1">{label}</label>
    {hint && <div className="text-[11px] text-slate-500 mt-0.5">{hint}</div>}
    {children}
    {error && <div role="alert" className="text-xs mt-1 font-medium" style={{ color: "#96374b" }}>{error}</div>}
  </div>
);

/** One choice out of a few, as large buttons. */
export const Choice = <T extends string>({ options, value, onChange, cols = "sm:grid-cols-2", name }: { options: { id: T; label?: string; text?: string }[]; value: T | ""; onChange: (v: T) => void; cols?: string; name: string }) => (
  <div className={`grid gap-2 mt-1 ${cols}`} role="radiogroup" aria-label={name}>
    {options.map((o) => (
      <button key={o.id} type="button" role="radio" aria-checked={value === o.id} data-choice={`${name}:${o.id}`} onClick={() => onChange(o.id)}
        className={`text-left rounded-xl border px-3 py-2 transition-colors ${value === o.id ? "border-teal-400/70 bg-teal-500/10" : "border-slate-700 bg-slate-800 hover:border-slate-500"}`}>
        <div className="text-sm font-medium text-slate-100">{o.label ?? o.id}</div>
        {o.text && <div className="text-xs text-slate-400 mt-0.5">{o.text}</div>}
      </button>
    ))}
  </div>
);

/** A read-only label and value line. */
export const Line = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="grid grid-cols-[9.5rem_1fr] gap-3 py-1.5 border-b border-line last:border-0">
    <dt className="text-xs text-slate-500 pt-0.5">{label}</dt>
    <dd className="text-sm text-slate-100 break-words whitespace-pre-line">{children || "—"}</dd>
  </div>
);
