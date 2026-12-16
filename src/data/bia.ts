/**
 * Business continuity sample records: one set of impact analyses, continuity
 * plans, exercises and one plan invocation. The continuity store opens with
 * these, and the older shapes other modules read (BIA_ROWS, BIA_FULL, BCPS,
 * BIA_RISK_LINKS) are worked out from the same records, so they cannot disagree.
 *
 * Recovery times are never typed in here: they are calculated from the impact
 * ratings by the method in `lib/methodology.ts`. "Today" in the demonstration
 * is mid-December 2026.
 */
import { toBcps, toBiaDocuments, toBiaRows, toRiskLinks } from "@/lib/continuity";
import type {
  Bcp, BiaDocument, BiaRow, ChangeEntry, ContinuityExercise, DependenceMap, ContinuityItDependency, ContinuityPlan, ContinuityProcess, ContinuityRisk, ImpactAnalysis, ImpactMatrix, PlanInvocation,
} from "@/types/domain";

const REP = "Publicity & Reputational", SVC = "Service & Operational", FIN = "Financial Loss", LEG = "Legal/Regulatory & Compliance", HS = "Health & Safety";
type Series = Partial<Record<number, number>>;
const impacts = (rep: Series, svc: Series, fin: Series = {}, leg: Series = {}): ImpactMatrix => ({ [REP]: rep, [SVC]: svc, [FIN]: fin, [LEG]: leg, [HS]: {} });

const SPECIALIST = "Amira Hassan", SPECIALIST_ROLE = "GRC Director";
const line = (at: string, by: string, role: string, action: string, extra: Partial<ChangeEntry> = {}): ChangeEntry => ({ at, by, role, action, ...extra });
const champion = (dept: string) => ({ by: `${dept} Champion`, role: `Risk / BCM Champion · ${dept}` });
const head = (dept: string) => ({ by: `Head of ${dept}`, role: `Head of ${dept}` });

const proc = (no: number, title: string, desc: string, owner: string, o: Pick<ContinuityProcess, "impacts" | "rpo" | "justification"> & Partial<ContinuityProcess>): ContinuityProcess => ({
  no, title, desc, owner, location: "Head office", frequency: "Daily", hours: "08:00–15:00", peak: "—", personnel: 2, gap: null, ...o,
});
const it = (no: number, name: string, desc: string, managedBy: string, poc: string, criticality: ContinuityItDependency["criticality"], need: [number, number], can: [number | null, number | null], uses: DependenceMap = {}, workaround?: string): ContinuityItDependency => ({
  no, name, desc, managedBy, poc, criticality, needRto: need[0], needRpo: need[1], canRto: can[0], canRpo: can[1], uses, workaround,
});
const H = "High", M = "Medium", L = "Low";
const risk = (id: string, process: string, title: string, desc: string, likelihood: number, impact: number, ctrl: number, erm: string | null, o: Partial<ContinuityRisk> = {}): ContinuityRisk => ({
  id, process, category: "Business Continuity", title, desc, likelihood, impact, ctrl, treatment: "", owner: "", target: "", erm, ...o,
});

const IT = "Information Technology", OPS = "Operations", FINANCE = "Finance", HC = "Human Capital";

/** Impact analyses, one per department. */
export const SEED_ANALYSES: ImpactAnalysis[] = [
  {
    id: "BIA-IT", dept: IT, division: "Technology & Security", stage: "Approved", version: 2, nature: "Yearly review", createdAt: "2025-10-06", preparedBy: `${IT} Champion`,
    submittedBy: `${IT} Champion`, submittedAt: "2026-05-11T10:15", headApprovedBy: `Head of ${IT}`, headApprovedAt: "2026-05-15T14:00", nextReview: "2027-05-22",
    versions: [
      { version: 1, approvedAt: "2025-11-20", approvedBy: SPECIALIST, headApprovedBy: `Head of ${IT}`, note: "Initial analysis" },
      { version: 2, approvedAt: "2026-05-22", approvedBy: SPECIALIST, headApprovedBy: `Head of ${IT}`, note: "Yearly review" },
    ],
    processes: [
      proc(1, "Service Desk & Technical Support", "First-line support for all staff systems and devices.", "Jin Park", { unit: "Infrastructure & Operations",
        personnel: 3, peak: "08:00–11:00", impacts: impacts({ 8: 1, 24: 2, 168: 3 }, { 4: 1, 8: 1, 24: 2, 48: 3 }), rpo: 4,
        justification: "Staff can work around a missing service desk for a day; after that unresolved faults stop other departments.",
      }),
      proc(2, "Email & Collaboration Services", "Official electronic communication and document collaboration.", "Jin Park", { unit: "Applications",
        frequency: "Continuous", hours: "24×7", peak: "08:00–15:00", impacts: impacts({ 8: 1, 24: 2, 48: 3 }, { 2: 1, 4: 1, 8: 2, 24: 3 }, { 48: 1 }, { 48: 1, 168: 2 }), rpo: 0.25,
        justification: "Official correspondence and approvals run on email; a full working day without it stops decisions.",
      }),
      proc(3, "Network Services (LAN/WAN)", "Connectivity to all published systems and external services.", "Jin Park", { unit: "Infrastructure & Operations",
        frequency: "Continuous", hours: "24×7", peak: "08:00–15:00", impacts: impacts({ 4: 1, 8: 2, 24: 3 }, { 2: 2, 4: 3 }, { 24: 1, 48: 2 }, { 48: 1 }), rpo: 0,
        justification: "Every other service depends on the network; without it nothing else can be recovered.",
      }),
      proc(4, "Core Service Platform (ERP/CRM)", "Core business application holding service and customer records.", "Jin Park", { unit: "Applications",
        peak: "08:00–12:00", impacts: impacts({ 2: 1, 4: 1, 8: 2, 24: 3 }, { 2: 1, 4: 2, 8: 3 }, { 24: 2, 48: 3 }, { 48: 2 }), rpo: 1,
        justification: "The platform carries all customer-facing services; more than four hours without it breaches the service level.",
        gap: "Failover of the identity service to the recovery site was last tested in November 2025 (linked to ERM-010).",
      }),
      proc(5, "Security Operations", "Monitoring, detection and response for security events.", "Omar Velasquez", { unit: "Information Security",
        frequency: "Continuous", hours: "24×7", impacts: impacts({ 8: 2, 24: 3 }, { 2: 2, 4: 3 }, { 24: 2 }, { 24: 2, 48: 3 }), rpo: 0,
        justification: "An attack that is not seen within hours can spread to every service.",
      }),
    ],
    itDeps: [
      it(1, "Internet service provider", "Primary connectivity provider", "IT", "Network team", "High", [2, 0], [2, 0], { 3: H, 2: H, 4: H, 5: M, 1: M }, "Mobile data routers for the priority teams"),
      it(2, "Email platform", "Calendar, mail and collaboration back end", "Managed service", "IT service desk", "High", [8, 0.25], [4, 0.25], { 2: H, 1: M }, "Phone and the approved messaging app for urgent approvals"),
      it(3, "Identity and access directory", "Sign-in and permissions for users and devices", "IT", "Identity team", "High", [2, 0], [2, 0], { 4: H, 2: H, 5: H, 1: M }, "Cached sign-in for people already signed in; emergency local administrator accounts"),
      it(4, "Firewall and perimeter", "Monitors and controls network traffic", "IT", "Network team", "High", [2, 0.25], [2, 0.25], { 3: H, 5: H }, "Switch to the standby firewall with the last approved rule set"),
      it(5, "Core database cluster", "Stores the platform's transaction data", "IT", "Database team", "High", [4, 1], [4, 4], { 4: H }, "Record requests on the offline form and enter them after recovery"),
      it(6, "Primary data centre hosting", "Hosting for the network core and the platform", "IT", "Infrastructure team", "High", [2, 0], [8, 0], { 3: H, 4: H, 5: M }, "Fail over to the recovery site"),
    ],
    resDeps: [
      { no: 1, type: "People", desc: "Platform engineers (on-call roster)", bau: 6, minRecovery: 2, criticality: "High", recovery: "Cross-trained backup roster and supplier support", uses: { 4: H, 3: H, 5: M }, staged: { 2: 2, 4: 2, 8: 3, 24: 4, 48: 6, 168: 6 } },
      { no: 2, type: "Facility", desc: "Primary data centre", bau: 1, minRecovery: 1, criticality: "High", recovery: "Fail over to the recovery site", uses: { 3: H, 4: H } },
      { no: 3, type: "Equipment", desc: "Secure administration workstations", bau: 8, minRecovery: 3, criticality: "Medium", recovery: "Prepared spares at the recovery site", uses: { 5: H, 4: M, 1: L } },
      { no: 4, type: "Vendor / Supplier", desc: "Power and cooling maintenance supplier", bau: 2, minRecovery: 1, criticality: "Medium", recovery: "Call-out agreement with a four-hour response", uses: { 3: M, 4: M } },
    ],
    risks: [
      risk("BIA-IT-R1", "Core Service Platform (ERP/CRM)", "Data centre outage exceeding recovery objectives", "Failover to the recovery site is untested for two applications, so an outage may last longer than the recovery time objective.", 2, 5, 6, "ERM-010", { category: "Disaster Recovery", treatment: "Test the failover end to end and correct the plan", owner: "Jin Park", target: "2027-03-31" }),
      risk("BIA-IT-R2", "Security Operations", "Critical digital services disruption from cyber compromise", "An attack on critical applications could take several services down at once.", 4, 5, 6, "ERM-001", { treatment: "Covered by the enterprise risk's mitigation plan", owner: "Omar Velasquez" }),
    ],
    history: [
      line("2025-10-06T09:00", champion(IT).by, champion(IT).role, "Impact analysis started", { to: "Draft", reason: "Initial analysis" }),
      line("2025-11-20T11:30", SPECIALIST, SPECIALIST_ROLE, "Approved as version 1. Next review is due 2026-11-20.", { from: "With Risk Specialist", to: "Approved" }),
      line("2026-04-27T09:20", champion(IT).by, champion(IT).role, "Version 2 opened as a draft. Version 1 stays in force until the new one is approved", { from: "Approved", to: "Draft", reason: "Yearly review" }),
      line("2026-05-11T10:15", champion(IT).by, champion(IT).role, "Sent to the Department Head to sign off.", { from: "Draft", to: "With Department Head" }),
      line("2026-05-15T14:00", head(IT).by, head(IT).role, "Signed off by the Department Head; sent to the Risk Specialist to review.", { from: "With Department Head", to: "With Risk Specialist" }),
      line("2026-05-22T16:10", SPECIALIST, SPECIALIST_ROLE, "Approved as version 2. Next review is due 2027-05-22.", { from: "With Risk Specialist", to: "Approved", changes: [{ field: "Next review", before: "2026-11-20", after: "2027-05-22" }] }),
    ],
  },
  {
    id: "BIA-OPS", dept: OPS, division: "Operations & Delivery", stage: "Approved", version: 1, nature: "Initial analysis", createdAt: "2025-11-03", preparedBy: `${OPS} Champion`,
    submittedBy: `${OPS} Champion`, submittedAt: "2025-12-08T09:40", headApprovedBy: `Head of ${OPS}`, headApprovedAt: "2025-12-12T13:20", nextReview: "2026-12-20",
    versions: [{ version: 1, approvedAt: "2025-12-20", approvedBy: SPECIALIST, headApprovedBy: `Head of ${OPS}`, note: "Initial analysis" }],
    processes: [
      proc(1, "Customer Service Delivery", "Front-line customer service across all channels.", "Khalid Rahman", { unit: "Customer Service",
        personnel: 12, peak: "09:00–13:00", impacts: impacts({ 8: 2, 24: 3 }, { 8: 2, 24: 3 }, { 48: 2 }), rpo: 4,
        justification: "Customers cannot be served; a full day without service damages confidence and breaches the service level.",
        gap: "No alternate workspace agreement for the call centre yet (corrective action CA-031, linked to ERM-005).",
      }),
      proc(2, "Complaint Handling", "Receipt, triage and resolution of complaints within the service level.", "Khalid Rahman", { unit: "Customer Service",
        personnel: 4, impacts: impacts({ 48: 2, 168: 3 }, { 48: 2 }, {}, { 168: 2 }), rpo: 24,
        justification: "Complaints must be acknowledged within one working day.",
        override: { rto: 24, justification: "The service charter promises an acknowledgement within one working day, so complaints cannot wait 48 hours.", by: `Head of ${OPS}`, at: "2025-12-12T13:10" },
      }),
    ],
    itDeps: [
      it(1, "CRM system", "Customer interaction records and queues", "Supplier", "IT service desk", "High", [8, 1], [8, 4], { 1: H, 2: H }, "Paper call log, keyed in after recovery"),
      it(2, "Telephony and call routing", "Inbound call distribution", "IT", "Network team", "High", [8, 0.25], [4, 0.25], { 1: H, 2: L }, "Divert the main number to mobile soft-phones"),
    ],
    resDeps: [
      { no: 1, type: "People", desc: "Customer service agents", bau: 18, minRecovery: 6, criticality: "High", recovery: "Reduced service, priority queue only", uses: { 1: H, 2: M }, staged: { 8: 6, 24: 9, 48: 12, 168: 18 } },
      { no: 2, type: "Facility", desc: "Service centre floor", bau: 1, minRecovery: 1, criticality: "High", recovery: "Divert calls to mobile soft-phones; alternate room within eight hours", uses: { 1: H, 2: M } },
      { no: 3, type: "Equipment", desc: "Agent workstations and headsets", bau: 14, minRecovery: 6, criticality: "Medium", recovery: "Laptops kept ready in the alternate room", uses: { 1: H, 2: M } },
    ],
    risks: [
      risk("BIA-OPS-R1", "Customer Service Delivery", "Loss of key personnel in critical processes", "Critical processes depend on single people without a trained stand-in.", 3, 4, 5, "ERM-005", { treatment: "Cross-train a stand-in for each key role", owner: "Khalid Rahman", target: "2027-02-26" }),
    ],
    history: [
      line("2025-11-03T09:00", champion(OPS).by, champion(OPS).role, "Impact analysis started", { to: "Draft", reason: "Initial analysis" }),
      line("2025-12-08T09:40", champion(OPS).by, champion(OPS).role, "Sent to the Department Head to sign off.", { from: "Draft", to: "With Department Head" }),
      line("2025-12-12T13:10", head(OPS).by, head(OPS).role, "Department Head changed the calculated values for Complaint Handling", {
        reason: "The service charter promises an acknowledgement within one working day, so complaints cannot wait 48 hours.",
        changes: [{ field: "Recovery time objective", before: "48h (calculated)", after: "24h" }, { field: "Criticality", before: "Non-Critical (calculated)", after: "High" }],
      }),
      line("2025-12-12T13:20", head(OPS).by, head(OPS).role, "Signed off by the Department Head; sent to the Risk Specialist to review.", { from: "With Department Head", to: "With Risk Specialist" }),
      line("2025-12-20T10:45", SPECIALIST, SPECIALIST_ROLE, "Approved as version 1. Next review is due 2026-12-20.", { from: "With Risk Specialist", to: "Approved", changes: [{ field: "Next review", before: "—", after: "2026-12-20" }] }),
    ],
  },
  {
    id: "BIA-FIN", dept: FINANCE, division: "Corporate Services", stage: "With Department Head", version: 1, nature: "Initial analysis", createdAt: "2026-11-16", preparedBy: `${FINANCE} Champion`,
    submittedBy: `${FINANCE} Champion`, submittedAt: "2026-12-08T11:05", versions: [],
    processes: [
      proc(1, "Payroll Processing", "Monthly payroll calculation and bank submission.", "Noor Aldin", { unit: "Payroll & Treasury",
        frequency: "Monthly", personnel: 3, peak: "Month-end", impacts: impacts({ 48: 2 }, { 48: 2 }, { 24: 1, 48: 2 }, { 24: 2, 48: 3 }), rpo: 24,
        justification: "Salaries are a legal obligation; a missed pay date has to be reported and corrected within two days.",
        gap: "The manual payroll run is written down but has never been exercised.",
      }),
      proc(2, "Supplier Payments", "Invoice verification and payment runs.", "Noor Aldin", { unit: "Procurement & Vendor", source: { kind: "procedure", docId: "POL-001", title: "Supplier Selection and Payment Procedure" },
        frequency: "Weekly", impacts: impacts({ 168: 1 }, { 168: 1 }, { 48: 2, 168: 3 }, { 168: 2 }), rpo: 24, justification: "",
      }),
    ],
    itDeps: [
      it(1, "ERP core (finance modules)", "General ledger, payroll and payments", "IT", "IT service desk", "High", [24, 24], [4, 1], { 1: H }, "Manual payroll run from the last approved pay file"),
      it(2, "Bank integration gateway", "Secure exchange of payment files", "Supplier", "Treasury officer", "High", [24, 24], [null, null], { 1: H }, "Deliver the signed payment file to the bank by the agreed manual route"),
    ],
    resDeps: [
      { no: 1, type: "People", desc: "Payroll officers", bau: 3, minRecovery: 1, criticality: "High", recovery: "Second officer trained on the bank authorisation", uses: { 1: H } },
      { no: 2, type: "Vital Records", desc: "Signed payroll authorisation list", bau: 1, minRecovery: 1, criticality: "High", recovery: "Copy held by the Head of Finance", uses: { 1: H } },
    ],
    risks: [
      risk("BIA-FIN-R1", "Payroll Processing", "Manual payroll run fails when it is needed", "The manual payroll procedure has never been tried, so a system outage at month-end may delay salaries.", 3, 4, 8, null, { treatment: "Exercise the manual run once before the next year-end", owner: "Noor Aldin", target: "2027-03-31" }),
    ],
    history: [
      line("2026-11-16T09:30", champion(FINANCE).by, champion(FINANCE).role, "Impact analysis started", { to: "Draft", reason: "Initial analysis" }),
      line("2026-11-24T14:10", champion(FINANCE).by, champion(FINANCE).role, "Process added: Payroll Processing", { changes: [{ field: "Calculated recovery time", before: "—", after: "24h" }, { field: "Maximum tolerable period", before: "—", after: "48h" }, { field: "Calculated criticality", before: "—", after: "High" }] }),
      line("2026-11-24T14:40", champion(FINANCE).by, champion(FINANCE).role, "Process added: Supplier Payments", { changes: [{ field: "Calculated recovery time", before: "—", after: "48h" }, { field: "Maximum tolerable period", before: "—", after: "1 wk" }, { field: "Calculated criticality", before: "—", after: "Non-Critical" }] }),
      line("2026-12-08T11:05", champion(FINANCE).by, champion(FINANCE).role, "Sent to the Department Head to sign off.", { from: "Draft", to: "With Department Head" }),
    ],
  },
  {
    id: "BIA-HC", dept: HC, division: "Corporate Services", stage: "Draft", version: 1, nature: "Initial analysis", createdAt: "2026-12-01", preparedBy: `${HC} Champion`, versions: [],
    processes: [], itDeps: [], resDeps: [], risks: [],
    history: [line("2026-12-01T10:00", champion(HC).by, champion(HC).role, "Impact analysis started", { to: "Draft", reason: "Initial analysis" })],
  },
];

/** Continuity plans. Each names the processes it recovers by their id (analysis id + "-P" + number). */
export const SEED_PLANS: ContinuityPlan[] = [
  {
    id: "BCP-IT-01", dept: IT, analysisId: "BIA-IT", riskId: "ERM-010", title: "Network and core platform recovery", covers: ["BIA-IT-P3", "BIA-IT-P4"],
    invokers: [`Head of ${IT}`, "Risk Specialist"], team: ["Jin Park (lead)", "Omar Velasquez", "Three recovery engineers"],
    scenarios: ["Technology unavailable — fail over to the recovery site and call on the supplier agreement", "Premises unavailable — run operations remotely over the secure connection", "People unavailable — cross-trained backup roster and supplier support"],
    steps: [
      { no: 1, action: "Confirm the outage and call the recovery team", owner: "Jin Park", minutes: 15 },
      { no: 2, action: "Fail the network core over to the recovery site", owner: "Network team", minutes: 45 },
      { no: 3, action: "Start the identity service at the recovery site", owner: "Omar Velasquez", minutes: 30 },
      { no: 4, action: "Start the core platform and check the data", owner: "Database team", minutes: 45 },
      { no: 5, action: "Confirm service with two departments and tell all staff", owner: "Jin Park", minutes: 15 },
    ],
    stage: "Approved", version: 1, createdAt: "2025-09-08", preparedBy: `${IT} Champion`, submittedBy: `${IT} Champion`, submittedAt: "2025-10-06T10:00", headApprovedBy: `Head of ${IT}`, headApprovedAt: "2025-10-10T15:30", nextReview: "2026-10-17",
    versions: [{ version: 1, approvedAt: "2025-10-17", approvedBy: SPECIALIST, headApprovedBy: `Head of ${IT}` }],
    history: [
      line("2025-09-08T09:00", champion(IT).by, champion(IT).role, "Plan started", { to: "Draft" }),
      line("2025-10-06T10:00", champion(IT).by, champion(IT).role, "Sent to the Department Head to sign off. Warning on record: The recovery steps add up to 2h 30m, which is longer than the recovery time objective of 2h.", { from: "Draft", to: "With Department Head" }),
      line("2025-10-10T15:30", head(IT).by, head(IT).role, "Signed off by the Department Head; sent to the Risk Specialist to review. Warning on record: The recovery steps add up to 2h 30m, which is longer than the recovery time objective of 2h.", { from: "With Department Head", to: "With Risk Specialist" }),
      line("2025-10-17T11:00", SPECIALIST, SPECIALIST_ROLE, "Approved as version 1. Next review is due 2026-10-17. Warning on record: The recovery steps add up to 2h 30m, which is longer than the recovery time objective of 2h.", { from: "With Risk Specialist", to: "Approved", reason: "Approved so there is a plan in force; the network steps are to be shortened at the next review." }),
    ],
  },
  {
    id: "BCP-IT-02", dept: IT, analysisId: "BIA-IT", riskId: null, title: "Workplace IT services recovery", covers: ["BIA-IT-P1", "BIA-IT-P2"],
    invokers: [`Head of ${IT}`, "Risk Specialist"], team: ["Jin Park (lead)", "Two service desk analysts"],
    scenarios: ["Email unavailable — switch to the standby mail route and tell staff by text message", "Service desk unavailable — divert calls to mobile phones and log requests on paper"],
    steps: [
      { no: 1, action: "Confirm the outage and tell the Head of IT", owner: "Jin Park", minutes: 20 },
      { no: 2, action: "Switch email to the standby route", owner: "Managed service", minutes: 120 },
      { no: 3, action: "Divert the service desk line to mobile phones", owner: "Service desk lead", minutes: 30 },
      { no: 4, action: "Tell all staff how to reach support", owner: "Jin Park", minutes: 20 },
    ],
    stage: "Approved", version: 1, createdAt: "2026-02-16", preparedBy: `${IT} Champion`, submittedBy: `${IT} Champion`, submittedAt: "2026-03-23T09:30", headApprovedBy: `Head of ${IT}`, headApprovedAt: "2026-03-27T12:00", nextReview: "2027-04-02",
    versions: [{ version: 1, approvedAt: "2026-04-02", approvedBy: SPECIALIST, headApprovedBy: `Head of ${IT}` }],
    history: [
      line("2026-02-16T09:00", champion(IT).by, champion(IT).role, "Plan started", { to: "Draft" }),
      line("2026-03-23T09:30", champion(IT).by, champion(IT).role, "Sent to the Department Head to sign off.", { from: "Draft", to: "With Department Head" }),
      line("2026-03-27T12:00", head(IT).by, head(IT).role, "Signed off by the Department Head; sent to the Risk Specialist to review.", { from: "With Department Head", to: "With Risk Specialist" }),
      line("2026-04-02T10:20", SPECIALIST, SPECIALIST_ROLE, "Approved as version 1. Next review is due 2027-04-02.", { from: "With Risk Specialist", to: "Approved" }),
    ],
  },
  {
    id: "BCP-OPS-01", dept: OPS, analysisId: "BIA-OPS", riskId: "ERM-005", title: "Customer service and complaints recovery", covers: ["BIA-OPS-P1", "BIA-OPS-P2"],
    invokers: [`Head of ${OPS}`, "Risk Specialist"], team: ["Khalid Rahman (lead)", "Two shift supervisors", "Operations Champion"],
    scenarios: ["Premises unavailable — divert calls to mobile soft-phones and move the priority team to the alternate room", "People unavailable — reduced service, priority queue only", "Technology unavailable — log requests by hand and clear the backlog within a day"],
    steps: [
      { no: 1, action: "Confirm the disruption and call the recovery team", owner: `Head of ${OPS}`, minutes: 20 },
      { no: 2, action: "Divert calls to mobile soft-phones", owner: "Shift supervisor", minutes: 60 },
      { no: 3, action: "Move the priority queue team to the alternate room", owner: "Shift supervisor", minutes: 120 },
      { no: 4, action: "Tell customers on the website and the recorded message", owner: `${OPS} Champion`, minutes: 30 },
      { no: 5, action: "Confirm reduced service is running and tell the Risk Specialist", owner: `Head of ${OPS}`, minutes: 30 },
    ],
    stage: "Approved", version: 1, createdAt: "2025-12-22", preparedBy: `${OPS} Champion`, submittedBy: `${OPS} Champion`, submittedAt: "2026-01-12T10:00", headApprovedBy: `Head of ${OPS}`, headApprovedAt: "2026-01-14T09:15", nextReview: "2027-01-19",
    versions: [{ version: 1, approvedAt: "2026-01-19", approvedBy: SPECIALIST, headApprovedBy: `Head of ${OPS}` }],
    history: [
      line("2025-12-22T09:00", champion(OPS).by, champion(OPS).role, "Plan started", { to: "Draft" }),
      line("2026-01-12T10:00", champion(OPS).by, champion(OPS).role, "Sent to the Department Head to sign off.", { from: "Draft", to: "With Department Head" }),
      line("2026-01-14T09:15", head(OPS).by, head(OPS).role, "Signed off by the Department Head; sent to the Risk Specialist to review.", { from: "With Department Head", to: "With Risk Specialist" }),
      line("2026-01-19T14:30", SPECIALIST, SPECIALIST_ROLE, "Approved as version 1. Next review is due 2027-01-19.", { from: "With Risk Specialist", to: "Approved" }),
    ],
  },
  {
    id: "BCP-FIN-01", dept: FINANCE, analysisId: "BIA-FIN", riskId: null, title: "Payroll recovery", covers: ["BIA-FIN-P1"],
    invokers: [`Head of ${FINANCE}`], team: ["Noor Aldin (lead)", "Sara Lin"],
    scenarios: ["Technology unavailable — manual payroll run from the last verified extract", "People unavailable — second officer uses the bank authorisation list"],
    steps: [
      { no: 1, action: "Confirm the outage and decide on the manual run", owner: "Noor Aldin", minutes: 60 },
      { no: 2, action: "Prepare the payment file from the last verified extract", owner: "Sara Lin", minutes: 240 },
    ],
    stage: "Draft", version: 1, createdAt: "2026-12-02", preparedBy: `${FINANCE} Champion`, versions: [],
    history: [line("2026-12-02T10:30", champion(FINANCE).by, champion(FINANCE).role, "Plan started", { to: "Draft" })],
  },
];

/** Exercises and tests of the plans. The result is worked out from the figures, not stored. */
export const SEED_EXERCISES: ContinuityExercise[] = [
  {
    id: "EX-2025-01", planId: "BCP-IT-01", dept: IT, type: "Technical recovery test", scope: "Failover of the network core and the core platform to the recovery site", date: "2025-11-12", lead: "Jin Park", capacityTarget: 80,
    status: "Closed", scheduledBy: `${IT} Champion`, carriedOutOn: "2025-11-12",
    measures: [
      { processId: "BIA-IT-P3", process: "Network Services (LAN/WAN)", rto: 2, actualRto: 1.5, rpo: 0, actualRpo: 0, capacityReached: 100 },
      { processId: "BIA-IT-P4", process: "Core Service Platform (ERP/CRM)", rto: 4, actualRto: 3.5, rpo: 1, actualRpo: 1, capacityReached: 90 },
    ],
    findings: [],
    history: [
      line("2025-10-20T09:00", champion(IT).by, champion(IT).role, "Technical recovery test scheduled for 2025-11-12", { to: "Scheduled" }),
      line("2025-11-12T17:30", "Jin Park", "Exercise lead", "Exercise carried out. Result: Passed", { from: "Scheduled", to: "Carried out" }),
      line("2025-11-14T10:00", SPECIALIST, SPECIALIST_ROLE, "Exercise closed: every finding has a corrective action", { from: "Carried out", to: "Closed", reason: "No findings." }),
    ],
  },
  {
    id: "EX-2026-01", planId: "BCP-IT-02", dept: IT, type: "Simulation", scope: "Loss of email and the service desk line for one working day", date: "2026-09-15", lead: "Jin Park", capacityTarget: 60,
    status: "Closed", scheduledBy: `${IT} Champion`, carriedOutOn: "2026-09-15",
    measures: [
      { processId: "BIA-IT-P1", process: "Service Desk & Technical Support", rto: 24, actualRto: 6, rpo: 4, actualRpo: 2, capacityReached: 80 },
      { processId: "BIA-IT-P2", process: "Email & Collaboration Services", rto: 8, actualRto: 5, rpo: 0.25, actualRpo: 0.25, capacityReached: 100 },
    ],
    findings: [],
    history: [
      line("2026-08-10T09:00", champion(IT).by, champion(IT).role, "Simulation scheduled for 2026-09-15", { to: "Scheduled" }),
      line("2026-09-15T16:45", "Jin Park", "Exercise lead", "Exercise carried out. Result: Passed", { from: "Scheduled", to: "Carried out" }),
      line("2026-09-17T09:30", SPECIALIST, SPECIALIST_ROLE, "Exercise closed: every finding has a corrective action", { from: "Carried out", to: "Closed", reason: "No findings." }),
    ],
  },
  {
    id: "EX-2026-02", planId: "BCP-OPS-01", dept: OPS, type: "Simulation", scope: "Service centre floor unavailable: calls diverted and the priority team moved to the alternate room", date: "2026-11-18", lead: "Khalid Rahman", capacityTarget: 50,
    status: "Carried out", scheduledBy: `${OPS} Champion`, carriedOutOn: "2026-11-18", notes: "The priority queue ran from the alternate room for the afternoon.",
    measures: [
      { processId: "BIA-OPS-P1", process: "Customer Service Delivery", rto: 8, actualRto: 6, rpo: 4, actualRpo: 4, capacityReached: 60 },
      { processId: "BIA-OPS-P2", process: "Complaint Handling", rto: 24, actualRto: 10, rpo: 24, actualRpo: 4, capacityReached: 60 },
    ],
    findings: [{ id: "F01", text: "The call-tree contact details were out of date for 4 of 20 people, so the recovery team was complete 40 minutes late.", owner: "Khalid Rahman", due: "2027-01-29" }],
    history: [
      line("2026-10-19T09:00", champion(OPS).by, champion(OPS).role, "Simulation scheduled for 2026-11-18", { to: "Scheduled" }),
      line("2026-11-18T16:20", "Khalid Rahman", "Exercise lead", "Exercise carried out. Result: Passed", { from: "Scheduled", to: "Carried out", changes: [{ field: "Customer Service Delivery", before: "objective 8h", after: "recovered in 6h, 60% capacity" }, { field: "Complaint Handling", before: "objective 24h", after: "recovered in 10h, 60% capacity" }] }),
      line("2026-11-19T10:05", champion(OPS).by, champion(OPS).role, "Finding recorded: The call-tree contact details were out of date for 4 of 20 people, so the recovery team was complete 40 minutes late.", { changes: [{ field: "Owner and due date", before: "—", after: "Khalid Rahman, 2027-01-29" }] }),
    ],
  },
  {
    id: "EX-2026-03", planId: "BCP-IT-01", dept: IT, type: "Technical recovery test", scope: "Yearly failover test of the network core and the core platform", date: "2026-12-17", lead: "Jin Park", capacityTarget: 80,
    status: "Scheduled", scheduledBy: `${IT} Champion`, measures: [], findings: [],
    history: [line("2026-11-23T09:00", champion(IT).by, champion(IT).role, "Technical recovery test scheduled for 2026-12-17", { to: "Scheduled" })],
  },
];

/** One real use of a plan, recovered and back to normal, with a lesson still waiting for its corrective action. */
export const SEED_INVOCATIONS: PlanInvocation[] = [
  {
    id: "INV-2026-01", planId: "BCP-OPS-01", planVersion: 1, title: "Customer service and complaints recovery", dept: OPS, level: 2, status: "Back to normal",
    reason: "Power failure at the service centre: the floor could not be used.", startedAt: "2026-08-04T07:40", recordedBy: `Head of ${OPS}`, recordedAt: "2026-08-04T08:05",
    authorisations: [{ by: `Head of ${OPS}`, as: "Department Head", at: "2026-08-04T08:05" }, { by: SPECIALIST, as: "Risk Specialist", at: "2026-08-04T08:20" }],
    invokedAt: "2026-08-04T08:20", rto: 8,
    steps: [
      { no: 1, action: "Confirm the disruption and call the recovery team", owner: `Head of ${OPS}`, minutes: 20, doneAt: "2026-08-04T08:10", doneBy: `Head of ${OPS}` },
      { no: 2, action: "Divert calls to mobile soft-phones", owner: "Shift supervisor", minutes: 60, doneAt: "2026-08-04T09:30", doneBy: `${OPS} Champion` },
      { no: 3, action: "Move the priority queue team to the alternate room", owner: "Shift supervisor", minutes: 120, doneAt: "2026-08-04T12:15", doneBy: `${OPS} Champion` },
      { no: 4, action: "Tell customers on the website and the recorded message", owner: `${OPS} Champion`, minutes: 30, doneAt: "2026-08-04T09:50", doneBy: `${OPS} Champion` },
      { no: 5, action: "Confirm reduced service is running and tell the Risk Specialist", owner: `Head of ${OPS}`, minutes: 30, doneAt: "2026-08-04T13:10", doneBy: `Head of ${OPS}` },
    ],
    recoveredAt: "2026-08-04T13:10", standDownNote: "Priority queue answered from the alternate room; other calls on soft-phones.",
    normalAt: "2026-08-05T08:00", normalNote: "Power restored overnight; the full team was back on the floor the next morning.",
    lessons: [{ id: "L01", text: "Soft-phone licences covered 12 of the 18 agents, so six could not take calls.", owner: "Khalid Rahman", due: "2027-01-15" }],
    history: [
      line("2026-08-04T08:05", head(OPS).by, head(OPS).role, "Level 2 invocation recorded and authorised as Department Head", { to: "Awaiting authorisation", reason: "Power failure at the service centre: the floor could not be used." }),
      line("2026-08-04T08:20", SPECIALIST, SPECIALIST_ROLE, "Authorised as Risk Specialist. The plan is invoked", { from: "Awaiting authorisation", to: "Invoked" }),
      line("2026-08-04T13:15", head(OPS).by, head(OPS).role, "Stood down. Recovered in 5h 30m, within the objective of 8h.", { from: "Invoked", to: "Stood down", reason: "Priority queue answered from the alternate room; other calls on soft-phones." }),
      line("2026-08-05T08:30", head(OPS).by, head(OPS).role, "Back to normal working", { from: "Stood down", to: "Back to normal", reason: "Power restored overnight; the full team was back on the floor the next morning." }),
      line("2026-08-06T11:00", champion(OPS).by, champion(OPS).role, "Lesson recorded: Soft-phone licences covered 12 of the 18 agents, so six could not take calls."),
    ],
  },
];

/* ── The older shapes, worked out from the records above (other modules import these) ── */

/** Impact analyses in the document shape. */
export const BIA_FULL: BiaDocument[] = toBiaDocuments(SEED_ANALYSES);

/** One row per process: feeds dashboards, reports and the critical-process views. */
export const BIA_ROWS: BiaRow[] = toBiaRows(SEED_ANALYSES);

/** Enterprise risks raised against a process in an impact analysis (process id → risk id). */
export const BIA_RISK_LINKS: { processId: string; riskId: string }[] = toRiskLinks(SEED_ANALYSES);

export const BCPS: Bcp[] = toBcps({ plans: SEED_PLANS, exercises: SEED_EXERCISES });
