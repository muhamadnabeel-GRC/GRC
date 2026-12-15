import type { Asset, AssetClassRecord, AssetRiskWorkflow, ChangeEntry, InfosecRisk, SoaControl } from "@/types/domain";

/* Sample records the demonstration opens with. Their history lines are marked "(sample record)". */

const LEAD = "Amira Hassan", LEAD_ROLE = "GRC Director";
const line = (at: string, by: string, role: string, action: string, extra: Partial<ChangeEntry> = {}): ChangeEntry => ({ at, by, role, action: `${action} (sample record)`, ...extra });
const champion = (dept: string) => ({ by: `${dept} Champion`, role: `Risk / BCM Champion · ${dept}` });
const head = (dept: string) => ({ by: `Head of ${dept}`, role: `Head of ${dept}` });

/** A classification proposed by the department's Champion and confirmed by the information security lead. */
const confirmed = (dept: string, proposedAt: string, confirmedAt: string): AssetClassRecord => {
  const c = champion(dept);
  return {
    status: "Confirmed", proposedBy: c.by, proposedAt, confirmedBy: LEAD, confirmedAt,
    history: [
      line(proposedAt, c.by, c.role, "Classification proposed", { to: "With information security lead" }),
      line(confirmedAt, LEAD, LEAD_ROLE, "Classification confirmed by the information security lead", { from: "With information security lead", to: "Confirmed" }),
    ],
  };
};

export const ASSETS: Asset[] = [
  { id: "AST-01", name: "ERP Core", type: "Application", owner: "Jin Park", dept: "Information Technology", C: 4, I: 5, A: 5, classification: "Confidential", crit: "Critical", bia: "BIA-IT", erm: "ERM-001", rto: "4h", rpo: "1h", supports: ["BIA-IT-P4", "BIA-FIN-P1", "BIA-FIN-P2"], cls: confirmed("Information Technology", "2026-02-09T10:15", "2026-02-12T14:00") },
  { id: "AST-02", name: "Identity & Access Service", type: "Application", owner: "Omar Velasquez", dept: "Information Technology", C: 5, I: 5, A: 5, classification: "Restricted", crit: "Critical", bia: "BIA-IT", erm: "ERM-001", rto: "2h", rpo: "15m", supports: ["BIA-IT-P2", "BIA-IT-P4", "BIA-IT-P5"], cls: confirmed("Information Technology", "2026-02-09T10:40", "2026-02-12T14:10") },
  { id: "AST-03", name: "CRM System", type: "Cloud Service", owner: "Khalid Rahman", dept: "Operations", C: 4, I: 4, A: 4, classification: "Confidential", crit: "High", bia: "BIA-OPS", erm: "ERM-007", rto: "8h", rpo: "4h", supports: ["BIA-OPS-P1", "BIA-OPS-P2", "BIA-IT-P4"], cls: confirmed("Operations", "2026-02-16T09:30", "2026-02-18T11:20") },
  { id: "AST-04", name: "Primary Data Centre", type: "Facility", owner: "Jin Park", dept: "Information Technology", C: 3, I: 4, A: 5, classification: "Internal", crit: "Critical", bia: "BIA-IT", erm: "ERM-010", rto: "8h", rpo: "—", supports: ["BIA-IT-P2", "BIA-IT-P3", "BIA-IT-P4"], cls: confirmed("Information Technology", "2026-02-09T11:05", "2026-02-12T14:20") },
  {
    id: "AST-05", name: "HR Records Database", type: "Database", owner: "Head of HC", dept: "Human Capital", C: 5, I: 4, A: 3, classification: "Restricted", crit: "High", bia: null, erm: null, rto: "24h", rpo: "24h", supports: [],
    // Proposed by the department and still waiting for the information security lead.
    cls: { status: "With information security lead", proposedBy: "Human Capital Champion", proposedAt: "2026-12-07T09:20", history: [line("2026-12-07T09:20", "Human Capital Champion", "Risk / BCM Champion · Human Capital", "Asset registered; classification proposed", { to: "With information security lead" })] },
  },
];

/** A risk prepared by the department's Champion and recorded by the information security lead. */
const recorded = (dept: string, sentAt: string, recordedAt: string, appetite: string, rest: Partial<AssetRiskWorkflow> = {}, more: ChangeEntry[] = []): AssetRiskWorkflow => {
  const c = champion(dept);
  return {
    status: "Recorded", preparedBy: c.by, submittedBy: c.by, submittedAt: sentAt, recordedBy: LEAD, recordedAt, ...rest,
    history: [
      line(sentAt, c.by, c.role, "Sent to the information security lead for review", { from: "Draft", to: "With information security lead" }),
      line(recordedAt, LEAD, LEAD_ROLE, "Recorded in the asset risk register", { from: "With information security lead", to: "Recorded", changes: [{ field: "Appetite check", before: "—", after: appetite }] }),
      ...more,
    ],
  };
};

const IT = "Information Technology";

export const INFOSEC_RISKS: InfosecRisk[] = [
  {
    id: "IS-01", erm: "ERM-001", asset: "ERP Core", threat: "Ransomware", vuln: "Unpatched middleware components", C: 4, I: 5, A: 5, inherent: 9, ctrl: 5, treatOwner: "Jin Park", target: "2026-08-15", annex: "A.8.7, A.8.8", linkType: "Child of ERM risk",
    impact: 5, likelihood: 4, affects: ["C", "I", "A"], controls: "Endpoint protection on all servers; monthly patch window; nightly backups",
    // Above appetite and being reduced: its action is in the corrective-action tracker.
    wf: recorded(IT, "2026-05-14T11:00", "2026-05-18T10:30", "Above appetite: a treatment decision is required (actions due by 2027-01-18)", {
      aboveSince: "2026-05-18", treatmentDue: "2027-01-18", nextReview: "2026-11-18",
      treatment: { decision: "Reduce", decidedBy: head(IT).by, decidedAt: "2026-05-25T09:10", controls: ["A.8.7", "A.8.8"], actions: [{ desc: "Patch middleware and validate vulnerability scanning cadence", owner: "Jin Park", due: "2026-12-18", control: "A.8.8", actionId: "CA-029" }] },
    }, [line("2026-05-25T09:10", head(IT).by, head(IT).role, "Treatment decision: reduce. 1 action raised in the corrective-action tracker", { changes: [{ field: "Treatment decision", before: "—", after: "Reduce" }, { field: "Annex A controls", before: "—", after: "A.8.7, A.8.8" }] })]),
  },
  {
    id: "IS-02", erm: "ERM-001", asset: "Identity & Access Service", threat: "Credential theft", vuln: "MFA not enforced on legacy admin paths", C: 5, I: 5, A: 4, inherent: 9, ctrl: 6, treatOwner: "Omar Velasquez", target: "2026-07-01", annex: "A.5.16, A.8.5", linkType: "Child of ERM risk",
    impact: 5, likelihood: 4, affects: ["C", "I"], controls: "Multi-factor sign-in for staff accounts; quarterly access review",
    // Above appetite with no treatment decision yet.
    wf: recorded(IT, "2026-10-08T15:20", "2026-10-12T09:45", "Above appetite: a treatment decision is required (actions due by 2027-06-12)", { aboveSince: "2026-10-12", treatmentDue: "2027-06-12", nextReview: "2027-04-12" }),
  },
  {
    id: "IS-03", erm: "ERM-001", asset: "ERP Core", threat: "Insider data exfiltration", vuln: "Broad export permissions", C: 5, I: 3, A: 2, inherent: 7, ctrl: 4, treatOwner: "Omar Velasquez", target: "2026-09-01", annex: "A.8.3, A.8.12", linkType: "Child of ERM risk",
    impact: 5, likelihood: 2, affects: ["C"], controls: "Role-based access; export logging reviewed monthly",
    // Within appetite: monitoring only.
    wf: recorded(IT, "2026-09-03T10:00", "2026-09-07T13:15", "Within appetite: monitoring only, next review 2027-03-07", { nextReview: "2027-03-07" }),
  },
  {
    id: "IS-04", erm: "ERM-007", asset: "CRM System", threat: "Vendor service failure", vuln: "No exit/portability clause tested", C: 3, I: 3, A: 5, inherent: 8, ctrl: 6, treatOwner: "Jin Park", target: "2026-07-20", annex: "A.5.19, A.5.21", linkType: "Control/asset link",
    impact: 5, likelihood: 3, affects: ["A"], controls: "Service level agreement with the vendor; weekly data export",
    // Accepted above appetite until 30 November 2026: the acceptance has since run out.
    wf: recorded("Operations", "2026-03-12T14:00", "2026-03-16T10:00", "Above appetite: a treatment decision is required (actions due by 2026-11-16)", {
      aboveSince: "2026-03-16", treatmentDue: "2026-11-16", nextReview: "2026-09-16",
      treatment: { decision: "Accept", decidedBy: head("Operations").by, decidedAt: "2026-03-26T11:30", note: "The contract is renegotiated at renewal in November; no alternative vendor can be onboarded sooner." },
      acceptance: {
        status: "Approved", residual: "Continuous Review", justification: "The contract is renegotiated at renewal in November; no alternative vendor can be onboarded sooner.", watch: "Vendor availability each month and the weekly data export",
        expiry: "2026-11-30", requestedBy: champion("Operations").by, requestedAt: "2026-03-23T09:00", acknowledgedBy: head("Operations").by, acknowledgedAt: "2026-03-26T11:30", decidedBy: head("Operations").by, decidedAt: "2026-03-26T11:30",
      },
    }, [
      line("2026-03-23T09:00", champion("Operations").by, champion("Operations").role, "Acceptance of the risk above appetite requested", { to: "With Department Head", reason: "The contract is renegotiated at renewal in November; no alternative vendor can be onboarded sooner." }),
      line("2026-03-26T11:30", head("Operations").by, head("Operations").role, "Risk accepted above appetite by the Department Head until 2026-11-30", { from: "With Department Head", to: "Approved" }),
    ]),
  },
  {
    id: "IS-05", erm: null, asset: "HR Records Database", threat: "Unauthorized access", vuln: "Stale privileged accounts", C: 4, I: 3, A: 2, inherent: 6, ctrl: 4, treatOwner: "Omar Velasquez", target: "2026-08-30", annex: "A.5.18, A.8.2", linkType: "Asset-level only",
    impact: 4, likelihood: 2, affects: ["C"], controls: "Privileged accounts reviewed twice a year; access logged",
    // Sent for review and not recorded yet.
    wf: {
      status: "With information security lead", preparedBy: "Human Capital Champion", submittedBy: "Human Capital Champion", submittedAt: "2026-12-08T10:30",
      history: [
        line("2026-12-07T16:10", "Human Capital Champion", "Risk / BCM Champion · Human Capital", "Asset risk drafted", { to: "Draft" }),
        line("2026-12-08T10:30", "Human Capital Champion", "Risk / BCM Champion · Human Capital", "Sent to the information security lead for review", { from: "Draft", to: "With information security lead" }),
      ],
    },
  },
];

/** The six controls the first version of the screen listed. The full statement (93 controls) is kept in the `useIsms` store. */
export const SOA: SoaControl[] = [
  { clause: "A.5.16", name: "Identity management", status: "Partially Applicable", impl: "In Progress", owner: "Omar Velasquez", risks: ["IS-02"], evidence: "Pending" },
  { clause: "A.5.19", name: "Information security in supplier relationships", status: "Applicable", impl: "Implemented", owner: "Jin Park", risks: ["IS-04"], evidence: "Current" },
  { clause: "A.8.5", name: "Secure authentication", status: "Applicable", impl: "In Progress", owner: "Omar Velasquez", risks: ["IS-02"], evidence: "Pending" },
  { clause: "A.8.7", name: "Protection against malware", status: "Applicable", impl: "Implemented", owner: "Jin Park", risks: ["IS-01"], evidence: "Current" },
  { clause: "A.8.8", name: "Management of technical vulnerabilities", status: "Applicable", impl: "Partially", owner: "Jin Park", risks: ["IS-01"], evidence: "Expired" },
  { clause: "A.8.13", name: "Information backup", status: "Applicable", impl: "Implemented", owner: "Jin Park", risks: ["IS-01"], evidence: "Current" },
];
