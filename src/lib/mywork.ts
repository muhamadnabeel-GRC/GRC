/**
 * My Work: one list of what is waiting for one person, built from the live records.
 *
 * Nothing here is typed in by hand. Each module's rules say what is waiting for
 * a person (an approval that is theirs to give, work they own, something overdue),
 * and this file only gathers those lists into one, most urgent first.
 */
import { actionTasks } from "@/lib/actions";
import { competenceTasks, type CompetenceState } from "@/lib/competence";
import { continuityTasks, type ContinuityState } from "@/lib/continuity";
import { needsMe as incidentNeedsMe } from "@/lib/incidents";
import { ismsTasks } from "@/lib/isms";
import { contextTasks, type OrgContextRecord } from "@/lib/orgContext";
import { policyTasks } from "@/lib/policyDraft";
import { riskTasks } from "@/lib/riskWorkflow";
import type { Asset, CorrectiveAction, GrcSettings, InfosecRisk, PolicyDoc, PolicyDraft, Risk, Role } from "@/types/domain";
import type { IncidentEvent } from "@/types/incident";
import type { SoaStatement } from "@/lib/isms";

export type WorkSeverity = "high" | "med" | "low";

export interface WorkItem {
  /** Unique in the list */
  key: string;
  /** The record the work is on: ERM-004, CA-029, INC-012 */
  id: string;
  /** The kind of work, used for the filter chips */
  kind: "Risk" | "Corrective action" | "Incident" | "Policy" | "Continuity" | "Information security" | "Governance" | "Training";
  /** The record's title */
  title: string;
  /** What this person is asked to do */
  what: string;
  due?: string;
  overdue: boolean;
  sev: WorkSeverity;
  /** Where the work is done */
  go: { module: string; tab?: string; focus?: string; view?: string };
}

export interface WorkInput {
  /** The person the list is for */
  user: { name: string; title: string; role: Role; dept: string };
  today: string;
  settings: GrcSettings;
  risks: Risk[];
  actions: CorrectiveAction[];
  incidents: IncidentEvent[];
  policies: PolicyDoc[];
  drafts: PolicyDraft[];
  continuity: ContinuityState;
  assets: Asset[];
  ismsRisks: InfosecRisk[];
  soa?: SoaStatement;
  /** The context of the organization, when it is held */
  orgContext?: OrgContextRecord;
  /** Champion roles, training, quizzes and assessments, when they are held */
  competence?: CompetenceState;
}

const RISK_TAB: Record<string, string> = { approvals: "Approvals & Reviews", assess: "Assessment Workshop", controls: "Controls & Reassessment", treatment: "Treatment" };
const ORDER: Record<WorkSeverity, number> = { high: 0, med: 1, low: 2 };

/** What an incident is waiting for, in plain words, by its status. */
const INCIDENT_ASK: Record<string, string> = {
  Draft: "Finish and submit the report",
  Returned: "Answer what was asked and send it back",
  Submitted: "Check the report and start triage",
  "Pending risk verification": "Verify the report and assign an owner",
  "HSE triage": "Triage the report and assign an investigator",
  "Verified and assigned": "Acknowledge the case and start work",
  "Assigned and acknowledged": "Acknowledge the case and start the investigation",
  "Closure requested": "Decide whether the case can close",
  "Head approved": "Review the root cause and close the case",
  "HSE review": "Review the investigation and close the case",
  "On hold": "Resume the case when the hold ends",
  Reopened: "Pick the reopened case up again",
};
const incidentAsk = (inc: IncidentEvent): string => INCIDENT_ASK[inc.status] ?? `Take the next step (${inc.status.toLowerCase()})`;

export const buildMyWork = (i: WorkInput): WorkItem[] => {
  const out: WorkItem[] = [];
  const { user, today } = i;

  for (const t of riskTasks(i.risks, user, i.settings, today))
    out.push({ key: `risk:${t.riskId}:${t.what}`, id: t.riskId, kind: "Risk", title: t.title, what: t.what, due: t.due, overdue: t.overdue, sev: t.sev, go: { module: "Enterprise Risk", tab: RISK_TAB[t.tab] ?? "Approvals & Reviews", focus: t.riskId } });

  for (const t of actionTasks(i.actions, user, today))
    out.push({ key: `action:${t.id}:${t.what}`, id: t.id, kind: "Corrective action", title: t.title, what: t.what, due: t.due, overdue: t.overdue, sev: t.sev, go: { module: "Corrective Actions", focus: t.id } });

  for (const inc of i.incidents) {
    if (!incidentNeedsMe(inc, user)) continue;
    const urgent = inc.urgent || inc.priority === "Immediate" || inc.priority === "High" || inc.severity === "Critical" || inc.severity === "High";
    out.push({ key: `incident:${inc.id}`, id: inc.ref ?? "Draft report", kind: "Incident", title: inc.title || "Untitled report", what: incidentAsk(inc), overdue: false, sev: urgent ? "high" : "med", go: { module: "Incidents & Issues", focus: inc.id } });
  }

  for (const t of policyTasks(i.policies, i.drafts, user, today))
    out.push({ key: `policy:${t.id}:${t.what}`, id: t.id, kind: "Policy", title: t.title, what: t.what, due: t.due, overdue: t.overdue, sev: t.sev, go: { module: "Policies & Procedures", tab: t.id.startsWith("DRF") ? "Drafting & approvals" : "Document library" } });

  for (const t of continuityTasks(i.continuity, user, today))
    out.push({ key: `bcm:${t.id}:${t.what}`, id: t.id, kind: "Continuity", title: t.title, what: t.what, due: t.due, overdue: t.overdue, sev: t.sev, go: { module: "Business Continuity", tab: t.tab, focus: t.id } });

  for (const t of ismsTasks({ assets: i.assets, ismsRisks: i.ismsRisks, settings: i.settings, soa: i.soa }, user, today))
    out.push({ key: `isms:${t.id}`, id: t.id.split(":")[0], kind: "Information security", title: t.title, what: t.what, due: t.due, overdue: t.overdue, sev: t.sev, go: { module: "Information Security", tab: t.tab } });

  if (i.orgContext)
    for (const t of contextTasks(i.orgContext, user, today, i.risks.map((r) => r.id)))
      out.push({ key: `context:${t.id}:${t.what}`, id: "Context", kind: "Governance", title: t.title, what: t.what, due: t.due, overdue: t.overdue, sev: t.sev, go: { module: "Governance", tab: "Organization context" } });

  if (i.competence) {
    const isChampion = user.role === "Risk / BCM Champion";
    for (const t of competenceTasks(i.competence, user, today))
      out.push({
        key: `competence:${t.id}:${t.what}`, id: t.id, kind: "Training", title: t.title, what: t.what, due: t.due, overdue: t.overdue, sev: t.sev,
        // A champion does their own training in Learning & Development. Everyone else works in Governance.
        go: isChampion && t.area === "training" ? { module: "Learning & Development" } : { module: "Governance", tab: "Champions & competence", view: t.area, focus: t.id },
      });
  }

  return out.sort((a, b) => Number(b.overdue) - Number(a.overdue) || ORDER[a.sev] - ORDER[b.sev] || (a.due ?? "9999").localeCompare(b.due ?? "9999"));
};

/** The three groups My Work is shown in. */
export const groupWork = (items: WorkItem[]) => ({
  late: items.filter((x) => x.overdue),
  high: items.filter((x) => !x.overdue && x.sev === "high"),
  rest: items.filter((x) => !x.overdue && x.sev !== "high"),
});
