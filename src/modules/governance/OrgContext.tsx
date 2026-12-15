"use client";
import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { BookOpenCheck, Check, ChevronDown, ChevronRight, Compass, Crosshair, FileText, Flag, History, Link2, Pencil, Plus, Scale, Send, ShieldAlert, Target, Undo2, Users, X } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { BandEmpty, CardBand } from "@/components/ui/CardBand";
import { MoreInfo } from "@/components/ui/InfoTip";
import { Disclosure } from "@/components/ui/Reveal";
import { ChangeHistory } from "@/components/workflow/ChangeHistory";
import { ProgressTrack } from "@/components/workflow/ProgressTrack";
import {
  REVIEW_MONTHS, SYSTEMS, SYSTEM_NAME, allowed, contextSummary, inForce, issueCover, progressSteps, sectionChecks,
  type ContextContent, type ContextExclusion, type ContextIssue, type ContextParty, type ContextRequirement, type IssueCover, type SectionCheck, type Side, type SystemTag,
} from "@/lib/orgContext";
import { appetiteOf, appetiteSummary } from "@/lib/riskWorkflow";
import { appetiteStatement } from "@/lib/settings";
import { toast } from "@/lib/toast";
import { ReadOnlyNote } from "@/modules/admin/parts";
import { ghostBtn, primaryBtn } from "@/modules/erm/parts";
import { ApproveStep, AttitudeForm, ExclusionForm, IssueForm, LinkRiskStep, MandateForm, PartyForm, RaiseRiskStep, ReasonStep, RequirementForm, ScopeForm } from "@/modules/governance/context/forms";
import { useGrc } from "@/store/grc";
import { useOrgContext } from "@/store/orgContext";
import { SYSTEM_COLORS } from "@/styles/theme";
import type { Navigate, Risk } from "@/types/domain";

type SectionKey = SectionCheck["key"];
const SECTION_ICON: Record<SectionKey, LucideIcon> = { mandate: Compass, scope: Crosshair, parties: Users, issues: Flag, requirements: Scale, attitude: Target };
const SECTION_HINT: Record<SectionKey, string> = {
  mandate: "Who the organization is and what it exists to do.",
  scope: "What the three management systems cover, and what is deliberately left out.",
  parties: "Who has a stake in the organization, and what each expects of it.",
  issues: "What could help or hinder the organization, inside and out. Each issue points at the risks that answer it.",
  requirements: "The laws, regulations, standards and contracts the organization must meet.",
  attitude: "How the organization regards risk, and the limit it has set.",
};
const SYS_COLOR: Record<SystemTag, { ink: string; tint: string }> = { ERM: SYSTEM_COLORS.erm, BCMS: SYSTEM_COLORS.bcms, ISMS: SYSTEM_COLORS.isms };
const COVER: Record<IssueCover, { label: string; cls: string }> = {
  linked: { label: "Answered by a risk", cls: "bg-emerald-900 text-emerald-300" },
  "none-needed": { label: "No risk needed", cls: "bg-inset-2 text-slate-300" },
  open: { label: "To decide", cls: "bg-amber-900 text-amber-300" },
};

type Dialog =
  | { kind: "mandate" | "scope" | "attitude" | "revise" | "confirm" | "sendBack" | "approve" }
  | { kind: "exclusion"; item?: ContextExclusion }
  | { kind: "party"; item?: ContextParty }
  | { kind: "issue"; item?: ContextIssue }
  | { kind: "requirement"; item?: ContextRequirement }
  | { kind: "link" | "raise" | "noRisk"; issue: ContextIssue };

const Label = ({ children }: { children: ReactNode }) => <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">{children}</div>;
const Bullets = ({ items, empty }: { items: string[]; empty: string }) =>
  items.length ? <ul className="mt-1.5 space-y-1 text-sm text-slate-100 list-disc pl-4">{items.map((x) => <li key={x}>{x}</li>)}</ul> : <p className="mt-1.5 text-sm text-slate-500">{empty}</p>;
const Box = ({ title, children, right }: { title: string; children: ReactNode; right?: ReactNode }) => (
  <div className="rounded-xl bg-inset px-4 py-3">
    <div className="flex items-center justify-between gap-2"><Label>{title}</Label>{right}</div>
    {children}
  </div>
);
const SystemChip = ({ s }: { s: SystemTag }) => (
  <span title={SYSTEM_NAME[s]} className="text-[10px] font-semibold rounded-full px-1.5 py-0.5 whitespace-nowrap" style={{ color: SYS_COLOR[s].ink, background: SYS_COLOR[s].tint }}>{s}</span>
);
const EditBtn = ({ onClick, label = "Change" }: { onClick: () => void; label?: string }) => (
  <button type="button" onClick={onClick} className="text-xs font-medium text-teal-300 hover:underline inline-flex items-center gap-1"><Pencil size={12} /> {label}</button>
);
const AddBtn = ({ onClick, label }: { onClick: () => void; label: string }) => (
  <button type="button" onClick={onClick} className={ghostBtn}><Plus size={14} /> {label}</button>
);

/** The context of the organization: a living, versioned record that the risk, continuity and security work starts from. */
export const OrgContext = ({ openRisk, navigate }: { openRisk?: (r: Risk) => void; navigate: Navigate }) => {
  const record = useOrgContext((s) => s.record);
  const user = useGrc((s) => s.user);
  const risks = useGrc((s) => s.risks);
  const settings = useGrc((s) => s.settings);
  const today = new Date().toISOString().slice(0, 10);

  const [section, setSection] = useState<SectionKey>("mandate");
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [openIssue, setOpenIssue] = useState<string | null>(null);
  const [issueFilter, setIssueFilter] = useState<"All" | Side | SystemTag | "To decide">("All");

  const current = inForce(record);
  const isSpecialist = user.role === "GRC Administrator", isCommittee = user.role === "Risk Committee";
  // The people who work on a draft read the draft. Everyone else reads the wording in force.
  const readsDraft = isSpecialist || isCommittee || !current;
  const content: ContextContent = readsDraft ? record.content : current.content;
  const showing = readsDraft ? record.version : current.version;
  const canEdit = allowed(record, user, "edit");
  const canLink = allowed(record, user, "link");
  const riskIds = useMemo(() => risks.map((r) => r.id), [risks]);
  const sum = useMemo(() => contextSummary(record, today, riskIds), [record, today, riskIds]);
  const checks = sectionChecks(content);
  const appetite = useMemo(() => appetiteSummary(risks, settings, today), [risks, settings, today]);
  const close = () => setDialog(null);
  const riskOf = (id: string) => risks.find((r) => r.id === id);

  const countLine: Record<SectionKey, string> = {
    mandate: `${content.activities.length} core activities · ${content.services.length} services`,
    scope: `${content.locations.length + content.departments.length} in scope · ${content.exclusions.length} excluded`,
    parties: `${content.parties.filter((p) => p.side === "Internal").length} internal · ${content.parties.filter((p) => p.side === "External").length} external`,
    issues: `${content.issues.length} issues${sum.issuesOpen ? ` · ${sum.issuesOpen} to decide` : ""}`,
    requirements: `${content.requirements.length} requirements`,
    attitude: `Limit: ${settings.appetiteLimit}`,
  };

  const review = sum.review;
  const reviewChip = review.state === "overdue" ? { cls: "bg-rose-900 text-rose-300", text: `Review was due ${review.due}` }
    : review.state === "due soon" ? { cls: "bg-amber-900 text-amber-300", text: `Review due ${review.due}, in ${review.days} days` }
    : review.state === "current" ? { cls: "bg-emerald-900 text-emerald-300", text: `Next review ${review.due}` } : null;

  const issues = content.issues.filter((i) =>
    issueFilter === "All" ? true : issueFilter === "To decide" ? issueCover(record, i.id, riskIds) === "open" : issueFilter === "Internal" || issueFilter === "External" ? i.side === issueFilter : i.systems.includes(issueFilter));

  return (
    <div className="space-y-4" data-org-context>
      {/* ── The record and where it stands ── */}
      <Card className="p-5">
        <CardBand icon={BookOpenCheck} tone="neutral" title="Context of the organization" hint="Who we are, what is in scope, who has a stake, the issues we face and the rules we must meet. Risk, continuity and security work all start from here."
          right={
            <div className="flex flex-wrap items-center gap-3">
              <MoreInfo label="Which standards ask for this">
                <p>Each standard asks the organization to understand its context before it assesses anything.</p>
                <ul className="mt-1.5 space-y-1 list-disc pl-4">
                  <li>ISO 31000: clause 5.4.1, and 6.3 for scope and risk criteria</li>
                  <li>ISO 22301 and NCEMA 7000: clauses 4.1 to 4.3</li>
                  <li>ISO/IEC 27001: clauses 4.1 to 4.3</li>
                </ul>
                <p className="mt-1.5">One record answers all three, so the three systems work from the same picture.</p>
              </MoreInfo>
              <MoreInfo label="Who does what">
                <ul className="space-y-1 list-disc pl-4">
                  <li>The Risk Specialist writes and maintains the context.</li>
                  <li>The Risk Committee approves each version.</li>
                  <li>It is reviewed at least every {REVIEW_MONTHS} months, and sooner after a significant change.</li>
                  <li>Everyone can read the version in force.</li>
                </ul>
              </MoreInfo>
            </div>
          } />

        <div className="grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] gap-5 items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-lg font-semibold text-slate-50">{current ? `Version ${current.version} in force` : "No approved version yet"}</span>
              {reviewChip && <span className={`text-xs font-medium rounded-full px-2 py-0.5 ${reviewChip.cls}`}>{reviewChip.text}</span>}
            </div>
            {current && <p className="text-sm text-slate-400 mt-1">Approved {current.approvedAt} by {current.approvedBy}{record.confirmed ? ` · reviewed with no change ${record.confirmed.at}` : ""}</p>}
            {record.status !== "Approved" && (
              <p className="text-sm text-slate-200 mt-2">
                <span className="font-semibold">Version {record.version} is {record.status === "Draft" ? "being drafted" : "with the Risk Committee"}.</span>{" "}
                {current ? `Version ${current.version} stays in force until it is approved.` : ""}{record.revisionReason ? ` Opened because: ${record.revisionReason}` : ""}
              </p>
            )}
            {record.status === "Draft" && record.returned && (
              <div className="mt-2 rounded-xl bg-rose-900 text-rose-300 px-3 py-2 text-sm"><span className="font-semibold">Sent back by {record.returned.by}:</span> {record.returned.reason}</div>
            )}
            <div className="flex flex-wrap gap-2 mt-3" data-context-steps>
              {allowed(record, user, "revise") && <button type="button" onClick={() => setDialog({ kind: "revise" })} className={primaryBtn}><Pencil size={14} /> Open a new version</button>}
              {allowed(record, user, "confirm") && <button type="button" onClick={() => setDialog({ kind: "confirm" })} className={ghostBtn}><Check size={14} /> Record a review with no change</button>}
              {allowed(record, user, "submit") && (
                <button type="button" className={primaryBtn} onClick={() => {
                  const res = useOrgContext.getState().command({ type: "submit" });
                  toast(res.ok ? `Version ${record.version} sent to the Risk Committee.` : res.error ?? "The draft could not be sent.", res.ok ? "success" : "error");
                }}><Send size={14} /> Send for approval</button>
              )}
              {allowed(record, user, "discard") && (
                <button type="button" className={ghostBtn} onClick={() => {
                  const res = useOrgContext.getState().command({ type: "discard" });
                  toast(res.ok ? "Draft discarded. The approved version is unchanged." : res.error ?? "The draft could not be discarded.", res.ok ? "success" : "error");
                }}><Undo2 size={14} /> Discard the draft</button>
              )}
              {allowed(record, user, "approve") && <button type="button" onClick={() => setDialog({ kind: "approve" })} className={primaryBtn}><Check size={14} /> Approve version {record.version}</button>}
              {allowed(record, user, "sendBack") && <button type="button" onClick={() => setDialog({ kind: "sendBack" })} className={ghostBtn}><Undo2 size={14} /> Send back</button>}
            </div>
          </div>
          <ProgressTrack label="Where the context stands" steps={progressSteps(record)} />
        </div>

        {!isSpecialist && !isCommittee && <div className="mt-4"><ReadOnlyNote>You are reading version {showing}, the wording in force. The Risk Specialist maintains it and the Risk Committee approves each version.</ReadOnlyNote></div>}
        {canEdit && <div className="mt-4"><ReadOnlyNote>You are editing draft version {record.version}. Pick a section below, change it, then send the draft for approval. Every change is kept in the history.</ReadOnlyNote></div>}
      </Card>

      {/* ── How the context feeds the three systems ── */}
      <div className="grid sm:grid-cols-3 gap-3" data-context-systems>
        {SYSTEMS.map((s) => {
          const mine = content.issues.filter((i) => i.systems.includes(s));
          const open = mine.filter((i) => issueCover(record, i.id, riskIds) === "open").length;
          return (
            <button key={s} type="button" onClick={() => { setSection("issues"); setIssueFilter(s); }} className="glass-card rounded-2xl px-4 py-3 text-left hover:ring-1 hover:ring-teal-400/50 transition" style={{ borderLeft: `3px solid ${SYS_COLOR[s].ink}` }}>
              <div className="text-xs font-semibold" style={{ color: SYS_COLOR[s].ink }}>{SYSTEM_NAME[s]} · {s}</div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-xl font-semibold text-slate-50 leading-none">{mine.length}</span>
                <span className="text-xs text-slate-400">context {mine.length === 1 ? "issue bears" : "issues bear"} on it{open ? ` · ${open} to decide` : ""}</span>
              </div>
            </button>
          );
        })}
      </div>

      {/* ── Sections: pick one on the left, read or change it on the right ── */}
      <div className="grid lg:grid-cols-[17rem_minmax(0,1fr)] gap-4 items-start">
        <Card className="p-2" data-context-sections>
          {checks.map((c, i) => {
            const Icon = SECTION_ICON[c.key], on = section === c.key;
            return (
              <button key={c.key} type="button" onClick={() => setSection(c.key)} aria-current={on ? "true" : undefined} title={c.done ? undefined : c.need}
                className={`w-full text-left rounded-xl px-3 py-2.5 flex items-center gap-3 transition-colors ${on ? "bg-teal-900 ring-1 ring-teal-400/50" : "hover:bg-inset"}`}>
                <span className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 ${c.done ? "bg-emerald-900 text-emerald-300" : "bg-amber-900 text-amber-300"}`}><Icon size={15} /></span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium text-slate-100 leading-snug">{i + 1}. {c.label}</span>
                  <span className="block text-[11px] text-slate-500 mt-0.5">{c.done ? countLine[c.key] : "Not complete yet"}</span>
                </span>
                <ChevronRight size={14} className={on ? "text-teal-300" : "text-slate-500"} />
              </button>
            );
          })}
        </Card>

        <Card className="p-5" data-context-section={section}>
          {(() => {
            const c = checks.find((x) => x.key === section)!;
            const clauses = <MoreInfo label="Clauses this answers"><ul className="space-y-1 list-disc pl-4">{c.clauses.map((x) => <li key={x}>{x}</li>)}</ul></MoreInfo>;
            const band = (right?: ReactNode) => <CardBand icon={SECTION_ICON[section]} tone={c.done ? "teal" : "attention"} title={c.label} hint={SECTION_HINT[section]} right={<div className="flex flex-wrap items-center gap-3">{clauses}{right}</div>} />;

            if (section === "mandate") return (
              <>
                {band(canEdit && <EditBtn onClick={() => setDialog({ kind: "mandate" })} />)}
                <p className="text-[15px] leading-relaxed text-slate-100">{content.mandate || <span className="text-slate-500">The mandate has not been written yet.</span>}</p>
                <div className="grid md:grid-cols-2 gap-3 mt-4">
                  <Box title="Core activities"><Bullets items={content.activities} empty="None listed yet." /></Box>
                  <Box title="Services"><Bullets items={content.services} empty="None listed yet." /></Box>
                </div>
                {content.sourceRef && <p className="mt-3 text-xs text-slate-500 inline-flex items-center gap-1.5"><FileText size={12} /> Taken from: {content.sourceRef}</p>}
              </>
            );

            if (section === "scope") return (
              <>
                {band(canEdit && <EditBtn onClick={() => setDialog({ kind: "scope" })} label="Change what is in scope" />)}
                <div className="grid md:grid-cols-3 gap-3">
                  <Box title="Locations in scope"><Bullets items={content.locations} empty="None listed yet." /></Box>
                  <Box title="Departments in scope"><Bullets items={content.departments} empty="None listed yet." /></Box>
                  <Box title="People in scope"><p className="mt-1.5 text-sm text-slate-100">{content.people || <span className="text-slate-500">Not stated yet.</span>}</p></Box>
                </div>
                <div className="flex items-center justify-between gap-2 mt-5 mb-2">
                  <Label>Left out of scope, and why</Label>
                  {canEdit && <AddBtn onClick={() => setDialog({ kind: "exclusion" })} label="Add an exclusion" />}
                </div>
                {content.exclusions.length === 0 && <BandEmpty>Nothing is excluded.</BandEmpty>}
                <div className="space-y-2">
                  {content.exclusions.map((x) => (
                    <div key={x.id} className="list-row rounded-xl px-4 py-2.5 flex items-start gap-3">
                      <ShieldAlert size={15} className="text-slate-400 flex-shrink-0 mt-0.5" />
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-medium text-slate-100">{x.what}</div>
                        <div className="text-sm text-slate-400 mt-0.5">{x.why}</div>
                      </div>
                      {canEdit && <EditBtn onClick={() => setDialog({ kind: "exclusion", item: x })} />}
                    </div>
                  ))}
                </div>
              </>
            );

            if (section === "parties") return (
              <>
                {band(canEdit && <AddBtn onClick={() => setDialog({ kind: "party" })} label="Add a party" />)}
                <div className="grid md:grid-cols-2 gap-4">
                  {(["Internal", "External"] as const).map((side) => (
                    <div key={side}>
                      <Label>{side === "Internal" ? "Inside the organization" : "Outside the organization"}</Label>
                      <div className="space-y-2 mt-2">
                        {content.parties.filter((p) => p.side === side).map((p) => (
                          <div key={p.id} className="rounded-xl bg-inset px-4 py-3">
                            <div className="flex items-center justify-between gap-2">
                              <div className="text-sm font-semibold text-slate-100">{p.name}</div>
                              {canEdit && <EditBtn onClick={() => setDialog({ kind: "party", item: p })} />}
                            </div>
                            <Bullets items={p.needs} empty="No needs recorded yet." />
                          </div>
                        ))}
                        {content.parties.filter((p) => p.side === side).length === 0 && <p className="text-sm text-slate-500">None recorded yet.</p>}
                      </div>
                    </div>
                  ))}
                </div>
              </>
            );

            if (section === "issues") return (
              <>
                {band(canEdit && <AddBtn onClick={() => setDialog({ kind: "issue" })} label="Add an issue" />)}
                <div className="flex flex-wrap items-center gap-1.5 mb-3" data-issue-filter>
                  {(["All", "Internal", "External", ...SYSTEMS, "To decide"] as const).map((f) => (
                    <button key={f} type="button" onClick={() => setIssueFilter(f)} aria-pressed={issueFilter === f}
                      className={`text-xs rounded-full px-2.5 py-1 font-medium border ${issueFilter === f ? "border-teal-400 bg-teal-900 text-teal-200" : "border-line text-slate-400 hover:text-slate-200"}`}>
                      {f}{f === "To decide" && sum.issuesOpen ? ` ${sum.issuesOpen}` : ""}
                    </button>
                  ))}
                  <span className="ml-auto"><MoreInfo label="How issues and risks connect">
                    <p>An issue is a condition the organization lives with. A risk is what could go wrong because of it.</p>
                    <p className="mt-1.5">Each issue is either answered by one or more risks in the register, or recorded as needing none, with the reason. Until one of the two is done it shows as “To decide”.</p>
                    <p className="mt-1.5">Links can be changed at any time without a new version, because the register changes more often than the context does.</p>
                  </MoreInfo></span>
                </div>
                {issues.length === 0 && <BandEmpty>No issue matches this filter.</BandEmpty>}
                <div className="space-y-2" data-issues>
                  {issues.map((i) => {
                    const cover = issueCover(record, i.id, riskIds), open = openIssue === i.id;
                    const linked = (record.links[i.id] ?? []).map(riskOf).filter((r): r is Risk => !!r);
                    return (
                      <div key={i.id} data-issue={i.id} className={`rounded-xl border ${open ? "border-teal-400/60 bg-white" : "border-line list-row"}`}>
                        <button type="button" onClick={() => setOpenIssue(open ? null : i.id)} aria-expanded={open} className="w-full text-left px-4 py-2.5 flex items-start gap-3">
                          {open ? <ChevronDown size={15} className="text-teal-300 flex-shrink-0 mt-0.5" /> : <ChevronRight size={15} className="text-slate-500 flex-shrink-0 mt-0.5" />}
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm text-slate-100">{i.text}</span>
                            <span className="flex flex-wrap items-center gap-1.5 mt-1.5">
                              <span className="text-[11px] text-slate-500">{i.id} · {i.side} · {i.theme}</span>
                              {i.systems.map((s) => <SystemChip key={s} s={s} />)}
                            </span>
                          </span>
                          <span className={`text-[11px] font-medium rounded-full px-2 py-0.5 whitespace-nowrap ${COVER[cover].cls}`}>{COVER[cover].label}{cover === "linked" ? ` · ${linked.length}` : ""}</span>
                        </button>
                        {open && (
                          <div className="px-4 pb-3 pl-11 reveal">
                            {linked.length > 0 && (
                              <div className="space-y-1.5">
                                {linked.map((r) => {
                                  const ap = r.wf && r.wf.stage !== "Registered" ? null : appetiteOf(r, settings, today);
                                  return (
                                    <div key={r.id} className="flex items-center gap-2 rounded-lg bg-inset px-3 py-1.5">
                                      <Link2 size={13} className="text-slate-400 flex-shrink-0" />
                                      <button type="button" onClick={() => openRisk?.(r)} className="text-sm text-left text-slate-100 hover:text-teal-300 min-w-0 flex-1 truncate"><span className="font-semibold">{r.id}</span> · {r.title}</button>
                                      <span className="text-[11px] text-slate-500 whitespace-nowrap hidden sm:inline">{r.dept}</span>
                                      <span className={`text-[11px] font-medium rounded-full px-2 py-0.5 whitespace-nowrap ${!ap ? "bg-inset-2 text-slate-300" : ap.above ? "bg-rose-900 text-rose-300" : "bg-emerald-900 text-emerald-300"}`}>{ap ? ap.label : "Draft, not yet in the register"}</span>
                                      {canLink && <button type="button" aria-label={`Remove the link to ${r.id}`} title="Remove this link" className="text-slate-500 hover:text-rose-300"
                                        onClick={() => { const res = useOrgContext.getState().command({ type: "unlink", issueId: i.id, riskId: r.id }); toast(res.ok ? `Link to ${r.id} removed.` : res.error ?? "The link could not be removed.", res.ok ? "success" : "error"); }}><X size={14} /></button>}
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                            {cover === "none-needed" && <p className="text-sm text-slate-300"><span className="text-slate-500">Why no risk is needed: </span>{record.noRisk[i.id]}</p>}
                            {cover === "open" && <p className="text-sm text-slate-400">No risk answers this issue yet, and nobody has recorded that none is needed.</p>}
                            {(canLink || canEdit) && (
                              <div className="flex flex-wrap gap-2 mt-3">
                                {canLink && <button type="button" onClick={() => setDialog({ kind: "link", issue: i })} className={ghostBtn}><Link2 size={14} /> Link a risk</button>}
                                {canLink && <button type="button" onClick={() => setDialog({ kind: "raise", issue: i })} className={ghostBtn}><Plus size={14} /> Raise a draft risk</button>}
                                {canLink && cover === "open" && <button type="button" onClick={() => setDialog({ kind: "noRisk", issue: i })} className={ghostBtn}>No risk needed</button>}
                                {canEdit && <button type="button" onClick={() => setDialog({ kind: "issue", item: i })} className={ghostBtn}><Pencil size={14} /> Change the wording</button>}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </>
            );

            if (section === "requirements") return (
              <>
                {band(canEdit && <AddBtn onClick={() => setDialog({ kind: "requirement" })} label="Add a requirement" />)}
                {content.requirements.length === 0 && <BandEmpty>No requirement has been listed yet.</BandEmpty>}
                <div className="space-y-2">
                  {content.requirements.map((q) => (
                    <div key={q.id} className="list-row rounded-xl px-4 py-2.5 flex items-start gap-3">
                      <span className="text-[10px] font-semibold uppercase tracking-wide rounded-full px-2 py-0.5 bg-inset-2 text-slate-300 w-[5.5rem] text-center flex-shrink-0 mt-0.5">{q.kind}</span>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-medium text-slate-100">{q.name}</div>
                        <div className="text-sm text-slate-400 mt-0.5">{q.applies}</div>
                      </div>
                      {q.owner && <span className="text-xs text-slate-500 whitespace-nowrap hidden md:inline">Looked after by {q.owner}</span>}
                      {canEdit && <EditBtn onClick={() => setDialog({ kind: "requirement", item: q })} />}
                    </div>
                  ))}
                </div>
                <button type="button" onClick={() => navigate({ module: "Compliance Mapping" })} className="mt-3 text-xs font-medium text-teal-300 hover:underline">See how far each standard is met in Compliance Mapping</button>
              </>
            );

            return (
              <>
                {band(canEdit && <EditBtn onClick={() => setDialog({ kind: "attitude" })} />)}
                <p className="text-[15px] leading-relaxed text-slate-100">{content.riskAttitude || <span className="text-slate-500">Not written yet.</span>}</p>
                <div className="grid md:grid-cols-2 gap-3 mt-4">
                  <Box title="The limit in force" right={<MoreInfo label="Where this comes from"><p>The appetite limit is set in Administration by the Risk Specialist, with a reason, and every change is kept. It is shown here live, so the context never states a different limit from the one the system applies.</p></MoreInfo>}>
                    <p className="mt-1.5 text-sm text-slate-100">{appetiteStatement(settings)}</p>
                  </Box>
                  <Box title="Where the register stands today">
                    <dl className="mt-2 grid grid-cols-3 gap-2 text-center">
                      {([["Risks assessed", appetite.assessed, "text-slate-100"], ["Within appetite", appetite.within, "text-emerald-300"], ["Above appetite", appetite.above, appetite.above ? "text-rose-300" : "text-slate-500"]] as const).map(([l, v, cls]) => (
                        <div key={l}><dd className={`text-lg font-semibold leading-none ${cls}`}>{v}</dd><dt className="text-[11px] text-slate-500 mt-1">{l}</dt></div>
                      ))}
                    </dl>
                  </Box>
                </div>
              </>
            );
          })()}
        </Card>
      </div>

      {/* ── Versions and history ── */}
      <Disclosure icon={<History size={16} className="text-slate-400" />} title="Versions and change history" sub={`${record.versions.length} approved ${record.versions.length === 1 ? "version" : "versions"} · ${record.history.length} entries in the history`}>
        <div className="grid lg:grid-cols-2 gap-5">
          <div>
            <Label>Approved versions</Label>
            {record.versions.length === 0 && <p className="mt-2 text-sm text-slate-500">No version has been approved yet.</p>}
            <div className="space-y-2 mt-2">
              {[...record.versions].reverse().map((v, i) => (
                <div key={v.version} className="rounded-xl bg-inset px-4 py-2.5">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-slate-100">Version {v.version}</span>
                    {i === 0 && <span className="text-[11px] font-medium rounded-full px-2 py-0.5 bg-emerald-900 text-emerald-300">In force</span>}
                  </div>
                  <div className="text-xs text-slate-400 mt-0.5">Approved {v.approvedAt} by {v.approvedBy}{v.reason ? ` · ${v.reason}` : ""}</div>
                  <div className="text-xs text-slate-500 mt-0.5">{v.content.issues.length} issues · {v.content.parties.length} interested parties · {v.content.requirements.length} requirements</div>
                </div>
              ))}
            </div>
          </div>
          <div>
            <Label>Change history</Label>
            <div className="mt-2"><ChangeHistory entries={record.history} limit={5} /></div>
          </div>
        </div>
      </Disclosure>

      {/* ── Forms ── */}
      {dialog?.kind === "mandate" && <MandateForm content={record.content} onClose={close} />}
      {dialog?.kind === "scope" && <ScopeForm content={record.content} onClose={close} />}
      {dialog?.kind === "attitude" && <AttitudeForm content={record.content} onClose={close} />}
      {dialog?.kind === "exclusion" && <ExclusionForm content={record.content} item={dialog.item} onClose={close} />}
      {dialog?.kind === "party" && <PartyForm content={record.content} item={dialog.item} onClose={close} />}
      {dialog?.kind === "issue" && <IssueForm content={record.content} item={dialog.item} onClose={close} />}
      {dialog?.kind === "requirement" && <RequirementForm content={record.content} item={dialog.item} onClose={close} />}
      {dialog?.kind === "approve" && <ApproveStep version={record.version} today={today} onClose={close} />}
      {dialog?.kind === "revise" && (
        <ReasonStep title={`Open version ${record.version + 1}`} sub={`Version ${record.version} stays in force while the new one is drafted and approved.`} label="Why a new version is needed" placeholder="For example: the two-yearly review, a restructure, a new regulation"
          button="Open the draft" done={`Version ${record.version + 1} opened as a draft.`} command={(reason) => ({ type: "revise", reason })} onClose={close} />
      )}
      {dialog?.kind === "confirm" && (
        <ReasonStep title="Record a review with no change" sub={`Use this when the context was reviewed and still holds. The next review moves ${REVIEW_MONTHS} months on from today.`} label="What was looked at, and why no change is needed"
          button="Record the review" done="Review recorded. The next review date has moved on." command={(note) => ({ type: "confirm", note })} onClose={close} />
      )}
      {dialog?.kind === "sendBack" && (
        <ReasonStep title={`Send version ${record.version} back`} sub="The draft returns to the Risk Specialist with your comments." label="What needs to change" button="Send back" done="Sent back to the Risk Specialist."
          command={(reason) => ({ type: "sendBack", reason })} onClose={close} />
      )}
      {dialog?.kind === "noRisk" && (
        <ReasonStep title={`No risk needed for issue ${dialog.issue.id}`} sub={dialog.issue.text} label="Why no risk is needed" placeholder="For example: already covered by a control, or watched elsewhere"
          button="Record the decision" done={`Issue ${dialog.issue.id} recorded as needing no risk.`} command={(reason) => ({ type: "noRisk", issueId: dialog.issue.id, reason })} onClose={close} />
      )}
      {dialog?.kind === "link" && <LinkRiskStep issue={dialog.issue} risks={risks} linked={record.links[dialog.issue.id] ?? []} onClose={close} />}
      {dialog?.kind === "raise" && <RaiseRiskStep issue={dialog.issue} onClose={close} />}
    </div>
  );
};
