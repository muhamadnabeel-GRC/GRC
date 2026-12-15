/**
 * Demonstration risk register.
 *
 * Every risk here is illustrative. The structure follows the organization's
 * register template: identification and inherent rating, current controls,
 * and risk treatment (additional controls).
 */
import { sectionCode } from "@/data/org";
import { averageControlRating, NO_CONTROL_RATING } from "@/lib/methodology";
import { apply, wfOf } from "@/lib/riskWorkflow";
import type { Actor, Command } from "@/lib/riskWorkflow";
import { DEFAULT_SETTINGS } from "@/lib/settings";
import type { ControlAutomation, ControlFrequency, ControlType, Kri, Risk, RiskControl, RiskCycle, RiskTier, RiskTreatment, TreatmentApproval, TreatmentEffectiveness, TreatmentStatus, Vote } from "@/types/domain";

type C = Omit<RiskControl, "ref">;
type T = Omit<RiskTreatment, "ref">;

const c = (name: string, description: string, rating: number, type: ControlType = "Preventive", automation: ControlAutomation = "Manual", frequency: ControlFrequency = "Yearly", owner?: string): C => ({ name, description, type, automation, frequency, rating, owner });
/** Sample evidence files on an action: name, size, who uploaded it, when, and the completion reported with it. */
const withFiles = (x: T, files: [string, number, string, string, number][]): T => ({ ...x, evidenceFiles: files.map(([name, sizeKb, by, at, completion]) => ({ name, sizeKb, by, at, completion })) });
const t = (name: string, description: string, owner: string, start: string, end: string, status: TreatmentStatus, completion: number, rating: number | null, approval: TreatmentApproval = "Approved", cost = "Not estimated", effectiveness: TreatmentEffectiveness = "Not assessed", remarks?: string): T => ({ name, description, owner, start, end, cost, approval, status, completion, effectiveness, rating, remarks });

interface Seed {
  id: string;
  title: string;
  statement: string;
  dept: string;
  section: string;
  process: string;
  category: string;
  owner: string;
  L: number;
  I: number;
  controls: C[];
  treatments?: T[];
  lifecycle?: string;
  treatment?: string;
  kri?: string;
  review?: string;
  tier?: RiskTier;
  sharedWith?: string[];
  remarks?: string;
  links?: Risk["links"];
  controlOwner?: string;
  mitOwner?: string;
}

const SEEDS: Seed[] = [
  /* ── Information Technology ── */
  { id: "ERM-001", title: "Critical digital services disruption from cyber compromise", statement: "Because of inadequate cybersecurity controls across critical applications, a cyber attack may compromise or disrupt digital services, resulting in extended service outage, data breach and regulatory penalties.", dept: "Information Technology", section: "Information Security", process: "Digital Service Delivery", category: "Operational - Information Technology", owner: "Omar Velasquez", controlOwner: "Omar Velasquez", mitOwner: "Jin Park", L: 4, I: 5, lifecycle: "Treatment In Progress", kri: "Red", review: "2027-07-15", tier: 1, sharedWith: ["All"], links: { incidents: 2, bia: "BIA-IT", assets: 4, infosec: ["IS-01", "IS-02", "IS-03"], assetIds: ["AST-01", "AST-02", "AST-04"] },
    controls: [
      c("Multi-factor authentication", "MFA is enforced on staff sign-in. Weakness: legacy administrator paths are not yet covered. Control owner: CISO.", 6, "Preventive", "System", "Transactional", "Omar Velasquez"),
      c("Vulnerability scanning and patch cadence", "Weekly scans with patching to an agreed schedule. Weakness: middleware patches are behind schedule.", 5, "Detective", "Combination", "Monthly", "Jin Park"),
      c("Security operations monitoring", "24x7 monitoring with documented response use-cases, reviewed quarterly.", 4, "Detective", "System", "Daily", "Omar Velasquez"),
    ],
    treatments: [
      t("Enforce MFA on legacy administrator paths", "Close the remaining sign-in routes that bypass multi-factor authentication.", "Omar Velasquez", "2026-06-01", "2027-02-28", "In Process", 60, 3, "Approved", "AED 85,000", "Not assessed", "Three of five legacy routes closed; vendor change window booked for the rest."),
      t("Automated patch orchestration", "Introduce tooling to schedule and verify middleware patches without manual steps.", "Jin Park", "2026-11-01", "2027-04-30", "Planned", 10, null, "Proposed", "To be confirmed"),
    ] },
  { id: "ERM-007", title: "Vendor concentration in critical IT services", statement: "Because three critical applications depend on a single vendor, vendor failure may disrupt several services at once, resulting in recovery-time breaches across departments.", dept: "Information Technology", section: "Infrastructure & Operations", process: "Vendor Management", category: "Strategic - Stakeholders", owner: "Khalid Rahman", controlOwner: "Jin Park", mitOwner: "Jin Park", L: 3, I: 5, lifecycle: "Escalated", kri: "Red", review: "2027-06-18", tier: 1, sharedWith: ["Operations", "Finance"], links: { incidents: 1, bia: "BIA-IT", assets: 3, infosec: ["IS-04"], assetIds: ["AST-03"] },
    controls: [c("Vendor service-level and continuity assessment", "Annual review of the vendor's service levels and continuity arrangements. Weakness: no exit or portability clause has been tested.", 6, "Detective", "Manual", "Yearly", "Jin Park")],
    treatments: [t("Qualify a secondary vendor", "Select and contract a second provider able to host the CRM platform at short notice.", "Jin Park", "2026-09-01", "2027-03-31", "In Process", 20, null, "Proposed", "To be confirmed", "Not assessed", "Market sounding complete; business case with Finance.")] },
  { id: "ERM-010", title: "Data centre outage exceeding recovery objectives", statement: "Because disaster-recovery failover is untested for two critical applications, a data centre outage may exceed the recovery time objective, resulting in continuity impact and service-level penalties.", dept: "Information Technology", section: "Infrastructure & Operations", process: "Infrastructure", category: "Operational - Business Continuity", owner: "Omar Velasquez", controlOwner: "Jin Park", mitOwner: "Jin Park", L: 2, I: 5, lifecycle: "Treatment In Progress", kri: "Red", review: "2027-06-25", sharedWith: ["Operations"], links: { incidents: 1, bia: "BIA-IT", assets: 2, infosec: ["IS-02"], assetIds: ["AST-04", "AST-02"] },
    controls: [c("Disaster-recovery failover runbooks", "Documented failover steps for each critical application. Weakness: two applications have never been failed over end to end.", 7, "Preventive", "Manual", "Half-yearly", "Jin Park")],
    treatments: [withFiles(t("Quarterly failover test programme", "Exercise failover for every critical application each quarter and record recovery times.", "Jin Park", "2026-06-01", "2027-01-31", "In Process", 50, 4, "Approved", "AED 40,000"), [["failover-test-report-q3.pdf", 820, "Jin Park", "2026-10-06T09:40", 50]])] },
  { id: "ERM-021", title: "Application change causes a service outage", statement: "Because changes are tested in an environment that differs from production, a release may fail when deployed, resulting in an outage of a customer-facing service.", dept: "Information Technology", section: "Applications", process: "Change and Release", category: "Operational - Information Technology", owner: "Head of IT", L: 3, I: 4, lifecycle: "Treatment In Progress", review: "2027-08-10",
    controls: [
      c("Change advisory board", "Weekly review and approval of planned changes with a rollback plan for each.", 4, "Preventive", "Manual", "Transactional"),
      c("Automated regression tests", "Test suite run before each release. Weakness: coverage of integrations is partial.", 5, "Detective", "System", "Transactional"),
    ],
    treatments: [t("Bring the test environment in line with production", "Rebuild the test environment from the production configuration and refresh it monthly.", "Jin Park", "2026-09-01", "2027-02-15", "In Process", 40, 3)] },
  { id: "ERM-022", title: "Confidential data entered into public AI tools", statement: "Because staff use public AI assistants for everyday work without guidance, confidential or personal information may be entered into them, resulting in disclosure outside the organization and a breach of data-protection duties.", dept: "Information Technology", section: "Information Security", process: "Acceptable Use", category: "Artificial Intelligence", owner: "Omar Velasquez", L: 4, I: 4, lifecycle: "Treatment In Progress", review: "2027-07-30", tier: 1, sharedWith: ["All"],
    controls: [c("Acceptable use policy", "Policy tells staff not to share confidential information with external services. Weakness: it does not mention AI tools and is not monitored.", 6, "Preventive", "Manual", "Yearly", "Omar Velasquez")],
    treatments: [t("Approved AI workspace and data-loss rule", "Provide an enterprise AI workspace with contractual data protection, and block uploads of classified data to public tools.", "Omar Velasquez", "2026-09-15", "2027-03-15", "In Process", 35, 4, "Approved", "AED 120,000")] },
  { id: "ERM-023", title: "AI assistant gives customers wrong guidance", statement: "Because the customer chatbot generates answers that are not checked against current rules, it may give incorrect guidance on eligibility or deadlines, resulting in complaints, rework and reputational damage.", dept: "Information Technology", section: "Applications", process: "Digital Customer Service", category: "Artificial Intelligence", owner: "Head of IT", L: 3, I: 4, lifecycle: "Approved", review: "2027-08-20", sharedWith: ["Operations"],
    controls: [c("Human review of the answer library", "Customer Service reviews the chatbot's source answers each month. Weakness: generated answers outside the library are not sampled.", 5, "Detective", "Manual", "Monthly")],
    treatments: [t("Accuracy testing before each release", "Run a fixed set of test questions before every model or content update and publish the pass rate.", "Jin Park", "2026-12-01", "2027-05-31", "Planned", 10, null, "Proposed", "None")] },
  { id: "ERM-024", title: "Backups cannot be restored when needed", statement: "Because restore tests are infrequent and partial, a backup may prove unusable during recovery, resulting in permanent loss of records and a prolonged outage.", dept: "Information Technology", section: "Infrastructure & Operations", process: "Backup and Recovery", category: "Operational - Business Continuity", owner: "Head of IT", L: 2, I: 5, lifecycle: "Treatment In Progress", review: "2027-09-01", links: { bia: "BIA-IT", assets: 1, assetIds: ["AST-04"] },
    controls: [
      c("Backup job monitoring", "Daily check that every scheduled backup completed, with alerts on failure.", 4, "Detective", "System", "Daily"),
      c("Restore test", "Sample restore each quarter. Weakness: only file-level restores are tested, not full systems.", 5, "Detective", "Manual", "Quarterly"),
    ],
    treatments: [t("Automated restore verification", "Restore each critical system to an isolated environment every month and verify it starts.", "Jin Park", "2026-08-15", "2027-01-20", "In Process", 55, 3)] },
  { id: "ERM-025", title: "Leavers keep system access", statement: "Because IT relies on line managers to report departures, a leaver's account may stay active, resulting in unauthorized access to systems and information.", dept: "Information Technology", section: "Information Security", process: "Identity and Access", category: "Operational - Information Technology", owner: "Omar Velasquez", L: 3, I: 3, lifecycle: "Monitoring", review: "2027-09-15", sharedWith: ["Human Capital"],
    controls: [c("Leaver notification from Human Capital", "Human Capital emails IT on the last working day. Weakness: contractors are not covered.", 5, "Preventive", "Manual", "Transactional")] },

  /* ── Operations ── */
  { id: "ERM-005", title: "Loss of key personnel in critical processes", statement: "Because critical processes depend on single individuals without succession, a departure may halt operations, resulting in service interruption beyond the maximum tolerable period.", dept: "Operations", section: "Customer Service", process: "Core Service Delivery", category: "Operational - Business Continuity", owner: "Khalid Rahman", controlOwner: "Khalid Rahman", mitOwner: "Lena Kovac", L: 3, I: 4, lifecycle: "Approved", kri: "Amber", review: "2027-07-01", tier: 1, sharedWith: ["All"], links: { incidents: 0, bia: "BIA-OPS", assets: 0, infosec: [] },
    controls: [c("Cross-training and succession matrix", "Matrix of who can cover each critical role. Weakness: half the roles have no trained deputy.", 6, "Preventive", "Manual", "Yearly", "Khalid Rahman")],
    treatments: [t("Succession plan for critical roles", "Name and train a deputy for every critical role and record handover notes.", "Lena Kovac", "2026-08-01", "2027-04-15", "In Process", 30, 4)] },
  { id: "ERM-011", title: "Examination papers reach test centres late", statement: "Because printing and delivery rely on one supplier with a two-day window, papers may not reach a test centre in time, resulting in postponed examinations and candidates unable to sit.", dept: "Operations", section: "Examination Delivery", process: "Examination Logistics", category: "Operational - Process", owner: "Head of Operations", L: 3, I: 4, lifecycle: "Approved", review: "2027-08-05",
    controls: [c("Delivery tracking with the print supplier", "Consignments are tracked and confirmed by each centre. Weakness: there is no fallback if a delivery fails.", 5, "Detective", "Combination", "Transactional")],
    treatments: [t("Second print supplier on call", "Contract a standby supplier able to print and deliver within 24 hours.", "Khalid Rahman", "2027-01-05", "2027-06-30", "Planned", 0, null, "Proposed", "To be confirmed")] },
  { id: "ERM-012", title: "Too few invigilators on examination day", statement: "Because invigilators are confirmed late and some withdraw, a centre may be short on the day, resulting in delayed starts and breaches of examination rules.", dept: "Operations", section: "Examination Delivery", process: "Invigilation", category: "Operational - People", owner: "Head of Operations", L: 3, I: 3, lifecycle: "Monitoring", review: "2027-10-01",
    controls: [c("Approved invigilator pool with standby list", "Pool is refreshed each term and two standby invigilators are assigned per centre.", 3, "Preventive", "Manual", "Transactional")] },
  { id: "ERM-013", title: "Test centre unavailable at short notice", statement: "Because centres are hired venues, one may be withdrawn or closed at short notice, resulting in relocated or cancelled sessions.", dept: "Operations", section: "Facilities & Logistics", process: "Venue Management", category: "Operational - Physical Assets", owner: "Head of Operations", L: 2, I: 4, lifecycle: "Monitoring", review: "2027-09-20",
    controls: [c("Alternate venue agreements", "A named alternate venue is agreed for each region and confirmed before every session.", 4, "Preventive", "Manual", "Half-yearly")] },
  { id: "ERM-014", title: "Call centre overwhelmed in peak periods", statement: "Because enquiry volumes triple around results days, the call centre may be unable to answer in time, resulting in abandoned calls and complaints.", dept: "Operations", section: "Customer Service", process: "Enquiry Handling", category: "Operational - Process", owner: "Khalid Rahman", L: 4, I: 3, lifecycle: "Monitoring", review: "2027-08-25",
    controls: [
      c("Seasonal staffing plan", "Temporary agents are trained ahead of each peak using the previous year's volumes.", 4, "Preventive", "Manual", "Yearly"),
      c("Self-service answers by phone and web", "Common questions are answered without an agent; content is reviewed before each peak.", 3, "Preventive", "System", "Daily"),
    ] },
  { id: "ERM-015", title: "Customers receive inconsistent answers", statement: "Because guidance is held in personal notes rather than one source, agents may give different answers to the same question, resulting in complaints and rework.", dept: "Operations", section: "Customer Service", process: "Enquiry Handling", category: "Operational - Knowledge", owner: "Khalid Rahman", L: 3, I: 3, lifecycle: "Monitoring", review: "2027-11-01",
    controls: [c("Shared knowledge base", "Single source of approved answers, reviewed monthly by the service lead.", 4, "Preventive", "Combination", "Monthly")] },

  /* ── Finance ── */
  { id: "ERM-006", title: "Budget overrun on transformation programme", statement: "Because scope changes are not gated by re-approval, programme costs may exceed budget, resulting in financial loss and delayed benefits.", dept: "Finance", section: "Budgeting & Reporting", process: "Programme Finance", category: "Financial - Accounting & Reporting", owner: "Noor Aldin", controlOwner: "Noor Aldin", mitOwner: "Sara Lin", L: 2, I: 4, lifecycle: "Monitoring", kri: "Green", review: "2027-09-15",
    controls: [
      c("Stage-gate budget approval", "Each programme stage needs a re-approved budget before work starts.", 4, "Preventive", "Manual", "Transactional", "Noor Aldin"),
      c("Monthly variance report", "Actuals against budget reported to the programme board each month.", 3, "Detective", "Combination", "Monthly", "Sara Lin"),
    ] },
  { id: "ERM-016", title: "Payroll paid late or incorrectly", statement: "Because unpaid leave and allowances are keyed manually, the payroll file may contain errors or miss the cut-off, resulting in late or wrong salaries and staff grievances.", dept: "Finance", section: "Payroll & Treasury", process: "Payroll", category: "Operational - Process", owner: "Head of Finance", L: 2, I: 4, lifecycle: "Monitoring", review: "2027-10-10", remarks: "Additional control completed in 2025 and judged effective at the last review.",
    controls: [c("Payroll reconciliation", "Payroll totals are reconciled to the HR system and prior month before release.", 3, "Detective", "Combination", "Monthly", "Sara Lin")],
    treatments: [t("Dual approval of the payment file", "A second approver releases the bank file after checking totals and exceptions.", "Sara Lin", "2025-02-01", "2025-06-30", "Completed", 100, 2, "Approved", "None", "Effective", "In place since July 2025; no errors in twelve pay runs.")] },
  { id: "ERM-017", title: "Supplier payment diverted by fraud", statement: "Because supplier bank details can be changed on request without independent checks, a fraudster may redirect a payment, resulting in unrecoverable financial loss.", dept: "Finance", section: "Procurement & Vendor", process: "Supplier Payments", category: "Compliance - Business Conduct", owner: "Head of Finance", L: 3, I: 4, lifecycle: "Treatment In Progress", review: "2027-07-20",
    controls: [c("Supplier record change log", "Changes to supplier records are logged and reviewed monthly. Weakness: the review happens after payment.", 5, "Detective", "Manual", "Monthly")],
    treatments: [withFiles(t("Call-back check for bank detail changes", "Confirm every change by phoning the supplier on a number already held, before the record is updated.", "Noor Aldin", "2026-06-15", "2026-11-30", "In Process", 70, 3), [["callback-procedure-draft-v2.docx", 148, "Noor Aldin", "2026-08-20T10:15", 40], ["callback-log-october.xlsx", 62, "Noor Aldin", "2026-11-04T14:30", 70]])] },
  { id: "ERM-018", title: "Contracts renewed without competition", statement: "Because contract end dates are not tracked centrally, a contract may be extended by default, resulting in poor value for money and audit findings.", dept: "Finance", section: "Procurement & Vendor", process: "Contract Management", category: "Compliance - Regulatory", owner: "Head of Finance", L: 3, I: 3, lifecycle: "Monitoring", review: "2027-11-15",
    controls: [c("Contract expiry register", "Register of all contracts with reminders six months before expiry.", 4, "Preventive", "Combination", "Monthly")] },
  { id: "ERM-019", title: "Year-end accounts misstated", statement: "Because accruals and journals are prepared under time pressure, the accounts may contain material errors, resulting in a qualified audit opinion.", dept: "Finance", section: "Budgeting & Reporting", process: "Financial Close", category: "Financial - Accounting & Reporting", owner: "Head of Finance", L: 2, I: 4, lifecycle: "Monitoring", review: "2027-12-01",
    controls: [c("Month-end close checklist", "Checklist of reconciliations and reviews signed off each month by the finance manager.", 3, "Preventive", "Manual", "Monthly")] },
  { id: "ERM-020", title: "Not enough cash for quarter-end commitments", statement: "Because income arrives unevenly through the year, cash may fall short when large payments are due, resulting in late payment and penalties.", dept: "Finance", section: "Payroll & Treasury", process: "Cash Management", category: "Financial - Liquidity", owner: "Head of Finance", L: 2, I: 3, lifecycle: "Monitoring", review: "2027-10-30",
    controls: [c("Rolling cash forecast", "Thirteen-week forecast updated weekly and reviewed with the head of finance.", 3, "Detective", "Combination", "Monthly")] },

  /* ── Human Capital ── */
  { id: "ERM-008", title: "Staff shortage affecting departmental operations", statement: "Because vacancies remain unfilled, workload may exceed capacity, resulting in operational delays and control lapses.", dept: "Human Capital", section: "Recruitment", process: "Workforce Planning", category: "Strategic - Planning & Resources", owner: "Head of HC", controlOwner: "Head of HC", mitOwner: "Head of HC", L: 3, I: 3, lifecycle: "Monitoring", treatment: "Accept", kri: "Green", review: "2027-10-01",
    controls: [c("Annual workforce plan", "Headcount needs are agreed with each department each year. Weakness: approvals to recruit take several months.", 5, "Preventive", "Manual", "Yearly", "Head of HC")] },
  { id: "ERM-026", title: "Unsuitable candidates hired", statement: "Because screening varies between hiring managers, an unsuitable candidate may be appointed, resulting in poor performance and repeat recruitment.", dept: "Human Capital", section: "Recruitment", process: "Selection", category: "Operational - People", owner: "Head of HC", L: 2, I: 3, lifecycle: "Monitoring", review: "2027-11-20",
    controls: [c("Structured interviews and reference checks", "Standard question sets and two references are required for every appointment.", 3, "Preventive", "Manual", "Transactional")] },
  { id: "ERM-027", title: "Mandatory training not completed", statement: "Because completion is left to individuals, required training may lapse, resulting in staff unaware of their obligations and findings at inspection.", dept: "Human Capital", section: "Learning & Development", process: "Mandatory Training", category: "Compliance - Business Conduct", owner: "Head of HC", L: 3, I: 3, lifecycle: "Monitoring", review: "2027-09-30",
    controls: [c("Completion tracking in the learning system", "Monthly report of overdue training sent to line managers.", 4, "Detective", "System", "Monthly")] },
  { id: "ERM-028", title: "Employee personal records disclosed", statement: "Because personnel files are shared by email during case work, a file may reach the wrong recipient, resulting in a personal data breach.", dept: "Human Capital", section: "Employee Services", process: "Employee Records", category: "Compliance - Legal", owner: "Head of HC", L: 2, I: 4, lifecycle: "Monitoring", review: "2027-10-20",
    controls: [c("Role-based access to personnel files", "Files are held in the HR system with access limited by role and reviewed twice a year.", 3, "Preventive", "System", "Half-yearly")] },
  { id: "ERM-029", title: "Bias in AI-assisted shortlisting", statement: "Because an AI tool ranks applications using past hiring patterns, it may disadvantage some groups, resulting in unfair decisions and legal challenge.", dept: "Human Capital", section: "Recruitment", process: "Selection", category: "Artificial Intelligence", owner: "Head of HC", L: 2, I: 4, lifecycle: "Monitoring", review: "2027-08-15",
    controls: [c("Human decision on every shortlist", "A recruiter reviews the full applicant list and records the reason for each shortlisting decision.", 4, "Preventive", "Manual", "Transactional")] },
  { id: "ERM-030", title: "Timesheets submitted late", statement: "Because timesheets are entered at month end, some may miss the cut-off, resulting in minor pay adjustments the following month.", dept: "Human Capital", section: "Employee Services", process: "Time and Attendance", category: "Operational - Process", owner: "Head of HC", L: 2, I: 2, lifecycle: "Monitoring", review: "2026-12-01",
    controls: [c("Automatic reminders before cut-off", "The HR system reminds staff and managers three days before payroll cut-off.", 4, "Preventive", "System", "Monthly")] },

  /* ── Quality Assurance ── */
  { id: "ERM-002", title: "Inability to address customer complaints in time", statement: "Because complaint volumes exceed handling capacity, complaints may breach the service level, resulting in reputational damage and loss of stakeholder confidence.", dept: "Quality Assurance", section: "Complaints & Feedback", process: "Complaint Management", category: "Operational - Process", owner: "Head of QA", controlOwner: "Head of QA", mitOwner: "Sara Lin", L: 3, I: 4, lifecycle: "Monitoring", kri: "Amber", review: "2027-06-30", links: { incidents: 1, bia: null, assets: 1, infosec: [], assetIds: ["AST-03"] },
    controls: [c("Complaint service-level monitoring", "The CRM flags complaints approaching the deadline and reports breaches weekly.", 4, "Detective", "System", "Daily", "Head of QA")] },
  { id: "ERM-009", title: "Non-compliance with national qualifications regulations", statement: "Because regulatory guidelines change frequently, processes may drift from requirements, resulting in penalties and loss of awarding-body status.", dept: "Quality Assurance", section: "Certification & Compliance", process: "Regulatory Compliance", category: "Compliance - Regulatory", owner: "Head of QA", controlOwner: "Head of QA", mitOwner: "Head of QA", L: 2, I: 4, lifecycle: "Monitoring", kri: "Green", review: "2027-08-30",
    controls: [c("Regulatory change watch", "Changes are logged, assessed for impact and assigned to a process owner within thirty days.", 4, "Detective", "Manual", "Monthly", "Head of QA")] },
  { id: "ERM-031", title: "Annual quality audit plan not completed", statement: "Because the audit team is small and audits overrun, the approved plan may not be finished in the year, resulting in unaudited high-risk areas.", dept: "Quality Assurance", section: "Internal Quality Audit", process: "Audit Planning", category: "Strategic - Planning & Resources", owner: "Head of QA", L: 3, I: 4, lifecycle: "Approved", review: "2027-07-25",
    controls: [c("Risk-based annual audit plan", "Plan is prioritized by risk and progress is reported quarterly. Weakness: there is no contingency for staff absence.", 6, "Preventive", "Manual", "Yearly")],
    treatments: [t("Co-sourced audit support", "Agree a call-off arrangement with an external firm for specialist and overflow audits.", "Layla Ahmed", "2027-01-10", "2027-05-31", "Planned", 0, null, "Proposed", "AED 150,000")] },
  { id: "ERM-032", title: "Certificates issued with errors", statement: "Because certificate data is re-keyed from results files, a certificate may show the wrong name or grade, resulting in reissue costs and loss of confidence.", dept: "Quality Assurance", section: "Certification & Compliance", process: "Certification", category: "Reputational", owner: "Head of QA", L: 2, I: 4, lifecycle: "Monitoring", review: "2027-10-05",
    controls: [c("Two-person check before issue", "A second officer checks each batch against the results file before printing.", 3, "Preventive", "Manual", "Transactional")] },
  { id: "ERM-033", title: "Lessons from complaints not acted on", statement: "Because complaint causes are not analysed across cases, the same problems may recur, resulting in repeat complaints.", dept: "Quality Assurance", section: "Complaints & Feedback", process: "Complaint Management", category: "Operational - Knowledge", owner: "Head of QA", L: 3, I: 2, lifecycle: "Monitoring", review: "2027-11-10",
    controls: [c("Quarterly complaint trend report", "Trends are reported to department heads. Weakness: agreed actions are not tracked to closure.", 5, "Detective", "Manual", "Quarterly")] },

  /* ── Licensing & Accreditation ── */
  { id: "ERM-003", title: "Incompetent registered training providers", statement: "Because of an inadequate inspection process, licences may be granted to unqualified providers, resulting in legal and reputational implications.", dept: "Licensing & Accreditation", section: "Provider Registration", process: "Provider Registration", category: "Compliance - Regulatory", owner: "Head of L&A", controlOwner: "Head of L&A", mitOwner: "Head of L&A", L: 3, I: 4, lifecycle: "Treatment In Progress", kri: "Green", review: "2027-08-01",
    controls: [c("Provider inspection framework", "Inspections follow a standard checklist with evidence requirements and a second-reviewer sign-off.", 4, "Preventive", "Manual", "Transactional", "Head of L&A")] },
  { id: "ERM-004", title: "Absence of approved policies and procedures", statement: "Because departmental procedures remain in draft, tasks may be performed inconsistently, resulting in inefficiency and failure to achieve objectives.", dept: "Licensing & Accreditation", section: "Provider Registration", process: "Governance", category: "Strategic - Governance", owner: "Head of L&A", controlOwner: "Head of L&A", mitOwner: "Amira Hassan", L: 3, I: 4, lifecycle: "Treatment In Progress", kri: "Amber", review: "2027-06-20",
    controls: [c("Draft procedures in use", "Staff follow draft procedures. Weakness: they are unapproved, differ between teams and are not version-controlled.", 6, "Preventive", "Manual", "Yearly", "Head of L&A")],
    treatments: [t("Finalize and approve departmental procedures", "Complete, approve and publish the eight outstanding procedures and brief staff.", "Amira Hassan", "2026-03-01", "2026-10-31", "In Process", 45, 3)] },
  { id: "ERM-034", title: "Accreditation decisions differ between assessors", statement: "Because criteria leave room for interpretation, similar programmes may receive different outcomes, resulting in appeals and loss of credibility.", dept: "Licensing & Accreditation", section: "Programme Accreditation", process: "Programme Accreditation", category: "Strategic - Governance", owner: "Head of L&A", L: 3, I: 3, lifecycle: "Monitoring", review: "2027-10-25",
    controls: [c("Assessor moderation panel", "A panel reviews a sample of decisions each cycle and issues guidance on borderline cases.", 4, "Detective", "Manual", "Quarterly")] },
  { id: "ERM-035", title: "Licence renewals processed after expiry", statement: "Because renewal applications arrive close to the expiry date, a licence may lapse before it is processed, resulting in providers operating unlicensed.", dept: "Licensing & Accreditation", section: "Provider Registration", process: "Licence Renewal", category: "Operational - Process", owner: "Head of L&A", L: 3, I: 3, lifecycle: "Monitoring", review: "2027-11-05",
    controls: [c("Renewal reminders ninety days ahead", "The licensing system notifies providers and case officers ninety, sixty and thirty days before expiry.", 3, "Preventive", "System", "Daily")] },
  { id: "ERM-036", title: "Conflict of interest in provider assessment", statement: "Because assessors may have past links with a provider, an assessment may be influenced, resulting in a challenged decision and reputational harm.", dept: "Licensing & Accreditation", section: "Programme Accreditation", process: "Assessor Management", category: "Compliance - Business Conduct", owner: "Head of L&A", L: 2, I: 4, lifecycle: "Monitoring", review: "2027-09-10",
    controls: [c("Declaration of interests", "Assessors declare interests each year and before every assignment; conflicts are reassigned.", 4, "Preventive", "Manual", "Transactional")] },

  /* ── Legal ── */
  { id: "ERM-037", title: "Contract dispute escalates to litigation", statement: "Because some agreements are signed on supplier terms without legal review, a dispute may not be resolvable under the contract, resulting in litigation costs.", dept: "Legal", section: "Legal Affairs", process: "Contract Review", category: "Compliance - Legal", owner: "Head of Legal", L: 2, I: 4, lifecycle: "Monitoring", review: "2027-10-15",
    controls: [c("Standard clauses with legal sign-off", "Contracts above the approval threshold use standard terms and are signed off by Legal Affairs.", 3, "Preventive", "Manual", "Transactional")] },
  { id: "ERM-038", title: "Board decisions not recorded or followed up", statement: "Because actions from board meetings are tracked informally, a decision may not be implemented, resulting in governance findings.", dept: "Legal", section: "Corporate Governance", process: "Board Secretariat", category: "Strategic - Governance", owner: "Head of Legal", L: 2, I: 3, lifecycle: "Monitoring", review: "2027-12-10",
    controls: [c("Resolution tracker", "Every resolution is logged with an owner and due date and reported at the next meeting.", 3, "Detective", "Manual", "Quarterly")] },
  { id: "ERM-039", title: "Adverse media coverage of a regulatory decision", statement: "Because decisions are announced without prepared explanations, coverage may be critical or inaccurate, resulting in loss of public confidence.", dept: "Legal", section: "Corporate Governance", process: "Public Communication", category: "Reputational", owner: "Head of Legal", L: 3, I: 4, lifecycle: "Monitoring", review: "2027-09-05",
    controls: [c("Media response protocol", "Named spokespeople, pre-approved key messages for major decisions and same-day response targets.", 4, "Preventive", "Manual", "Transactional")] },
  { id: "ERM-040", title: "Strategic initiatives slip without escalation", statement: "Because progress is reported as on track until deadlines pass, delays may surface too late to recover, resulting in strategic objectives being missed.", dept: "Legal", section: "Corporate Governance", process: "Strategy Oversight", category: "Strategic - Business Strategy & Objectives", owner: "Head of Legal", L: 3, I: 4, lifecycle: "Monitoring", review: "2027-08-12",
    controls: [c("Quarterly strategy review", "Each initiative reports milestones, evidence and a forecast date to the executive committee.", 4, "Detective", "Manual", "Quarterly")] },

  /* ── Raised and waiting for approval: not in the register yet ── */
  { id: "ERM-041", title: "Service requests closed before the customer confirms", statement: "Because requests are closed when the officer finishes work, an unresolved request may be marked complete, resulting in repeat contacts and complaints.", dept: "Operations", section: "Customer Service", process: "Core Service Delivery", category: "Operational - Process", owner: "Operations Champion", L: 3, I: 2, lifecycle: "Submitted", controls: [] },
  { id: "ERM-042", title: "Supplier bank details changed without call-back", statement: "Because bank detail changes are accepted by email, a fraudulent change request may be processed, resulting in a payment to the wrong account.", dept: "Finance", section: "Procurement & Vendor", process: "Supplier Payments", category: "Operational - Process", owner: "Sara Lin", L: 2, I: 4, lifecycle: "Under Review", controls: [] },
];

/** Assigns the department risk reference and control references the way the register does (SEC_R1, SEC_C1.2). */
const build = (seeds: Seed[]): Risk[] => {
  const n: Record<string, number> = {};
  return [...seeds]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((s) => {
      const code = sectionCode(s.section);
      const k = (n[code] = (n[code] || 0) + 1);
      const controls: RiskControl[] = s.controls.map((x, i) => ({ ...x, ref: `${code}_C${k}${s.controls.length > 1 ? `.${i + 1}` : ""}` }));
      const treatments: RiskTreatment[] = (s.treatments || []).map((x, i, all) => ({ ...x, ref: `${code}_AC${k}${all.length > 1 ? `.${i + 1}` : ""}` }));
      return {
        id: s.id, ref: `${code}_R${k}`, title: s.title, statement: s.statement, dept: s.dept, section: s.section, process: s.process, category: s.category,
        owner: s.owner, controlOwner: s.controlOwner ?? controls[0]?.owner ?? s.owner, mitOwner: s.mitOwner ?? treatments[0]?.owner ?? s.owner,
        L: s.L, I: s.I, ctrl: averageControlRating(controls.map((x) => x.rating)) ?? NO_CONTROL_RATING, controls, treatments,
        remarks: s.remarks, lifecycle: s.lifecycle ?? "Monitoring", treatment: s.treatment ?? (treatments.length ? "Reduce" : "Accept"),
        kri: s.kri ?? "—", review: s.review ?? "—", tier: s.tier ?? 2, sharedWith: s.sharedWith ?? [],
        links: { incidents: 0, bia: null, assets: 0, infosec: [], assetIds: [], ...s.links },
      };
    });
};

/**
 * Demonstration approval records, so every state of the appetite check can be seen on first use:
 * one accepted risk and one risk waiting for the committee.
 */
const withDemoStates = (risks: Risk[]): Risk[] =>
  risks.map((r) => {
    if (r.id === "ERM-024") {
      const w = wfOf(r, DEFAULT_SETTINGS);
      return {
        ...r,
        wf: {
          ...w,
          acceptance: {
            status: "Approved", residual: "Continuous Review",
            justification: "The restore test programme is under way; the remaining exposure is limited to two legacy systems that are being replaced.",
            alternatives: "Bringing the replacement forward was considered and would cost more than the exposure for the remaining months.",
            compensating: "Weekly manual restore check on the two legacy systems, with results sent to the Head of Information Technology.",
            consequences: "A failed restore on a legacy system could mean up to one working day of re-entered records.",
            indicators: "Restore test pass rate; number of legacy systems still in service.",
            expiry: "2027-06-30", requestedBy: "Information Technology Champion", requestedAt: "2026-10-05T10:15",
            acknowledgedBy: "Head of Information Technology", acknowledgedAt: "2026-10-07T09:30", decidedBy: "Head of Information Technology", decidedAt: "2026-10-07T09:30",
            note: "Accepted until the legacy systems are replaced. Reassess before 30 June 2027.",
          },
          history: [
            { at: "2026-10-05T10:15", by: "Information Technology Champion", role: "Risk / BCM Champion", action: "Asked for the risk to be accepted", reason: "Remaining exposure is limited to two legacy systems being replaced." },
            { at: "2026-10-07T09:30", by: "Head of Information Technology", role: "Department Head", action: "Acknowledged the exposure and approved the acceptance", to: "Accepted until 2027-06-30" },
          ],
        },
      };
    }
    if (r.id === "ERM-007") {
      // A treatment plan that has passed the Department Head and the Risk Specialist and now waits for the Risk Committee.
      const it = "Information Technology";
      return drive(r, [
        [{ type: "submitPlan" }, { name: `${it} Champion`, title: `${it} Champion`, role: "Risk / BCM Champion", dept: it }, "2026-12-08T10:20"],
        [{ type: "approvePlan", note: "Agreed with the plan and its dates." }, { name: `Head of ${it}`, title: `Head of ${it}`, role: "Department Head", dept: it }, "2026-12-09T14:05"],
        [{ type: "approvePlan", note: "Checked against the appetite deadline. For the Risk Committee to decide." }, { name: "Amira Hassan", title: "GRC Director", role: "GRC Administrator", dept: "GRC" }, "2026-12-11T09:40"],
      ]);
    }
    return r;
  });

/** Takes a sample risk through real workflow steps, so its state and history are exactly what the rules produce. A refused step leaves the risk as it was. */
function drive(r: Risk, steps: [Command, Actor, string][]): Risk {
  let cur = r;
  for (const [cmd, actor, now] of steps) {
    const res = apply(cur, cmd, actor, { now, settings: DEFAULT_SETTINGS });
    if (!res.ok) return cur;
    cur = res.risk;
  }
  return cur;
}

export const seedRisks: Risk[] = withDemoStates(build(SEEDS));

/** Label of the review cycle the live register belongs to. */
export const CURRENT_CYCLE = "2026";

/**
 * Earlier review cycles, kept as summaries for the trend charts. Illustrative
 * figures; the current cycle is always calculated from the live register.
 * `heat` keys are "impact_likelihood".
 */
export const RISK_CYCLES: RiskCycle[] = [
  { cycle: "2023", total: 58, active: 41,
    inherent: { Extreme: 5, Significant: 22, Moderate: 27, Low: 4 },
    residual: { "Active Management": 6, "Continuous Review": 13, "Periodic Monitoring": 22, "No Major Concern": 17 },
    byDept: { Operations: 11, Finance: 9, "Information Technology": 12, "Human Capital": 7, "Quality Assurance": 7, "Licensing & Accreditation": 7, Legal: 5 },
    heat: { "4_4": 2, "5_3": 2, "4_5": 1, "4_3": 9, "4_2": 6, "3_4": 4, "5_2": 2, "3_5": 1, "3_3": 14, "3_2": 6, "2_3": 4, "2_4": 2, "3_1": 1, "2_2": 3, "1_2": 1 } },
  { cycle: "2024", total: 49, active: 34,
    inherent: { Extreme: 4, Significant: 19, Moderate: 23, Low: 3 },
    residual: { "Active Management": 5, "Continuous Review": 11, "Periodic Monitoring": 18, "No Major Concern": 15 },
    byDept: { Operations: 9, Finance: 8, "Information Technology": 10, "Human Capital": 6, "Quality Assurance": 6, "Licensing & Accreditation": 6, Legal: 4 },
    heat: { "4_4": 2, "5_3": 1, "4_5": 1, "4_3": 8, "4_2": 5, "3_4": 3, "5_2": 2, "3_5": 1, "3_3": 12, "3_2": 5, "2_3": 4, "2_4": 1, "3_1": 1, "2_2": 2, "1_2": 1 } },
  { cycle: "2025", total: 44, active: 30,
    inherent: { Extreme: 3, Significant: 20, Moderate: 19, Low: 2 },
    residual: { "Active Management": 3, "Continuous Review": 9, "Periodic Monitoring": 18, "No Major Concern": 14 },
    byDept: { Operations: 8, Finance: 7, "Information Technology": 9, "Human Capital": 5, "Quality Assurance": 6, "Licensing & Accreditation": 5, Legal: 4 },
    heat: { "4_4": 1, "5_3": 1, "4_5": 1, "4_3": 9, "4_2": 5, "3_4": 3, "5_2": 2, "3_5": 1, "3_3": 10, "3_2": 4, "2_3": 3, "2_4": 1, "3_1": 1, "2_2": 2 } },
];

export const KRIS: Kri[] = [
  { name: "Critical vulnerabilities open > 30 days", risk: "ERM-001", owner: "Jin Park", green: "< 5", amber: "5–15", red: "> 15", value: 22, status: "Red", trend: [9, 12, 14, 18, 22] },
  { name: "Complaint SLA breach rate", risk: "ERM-002", owner: "Head of QA", green: "< 3%", amber: "3–6%", red: "> 6%", value: 4.2, status: "Amber", trend: [2.1, 2.8, 3.5, 4.0, 4.2] },
  { name: "Single-vendor critical service count", risk: "ERM-007", owner: "Jin Park", green: "0", amber: "1–2", red: "≥ 3", value: 3, status: "Red", trend: [3, 3, 3, 3, 3] },
  { name: "DR tests passed (rolling 12m)", risk: "ERM-010", owner: "Jin Park", green: "100%", amber: "75–99%", red: "< 75%", value: 60, status: "Red", trend: [100, 80, 75, 66, 60] },
  { name: "Vacancy rate in critical roles", risk: "ERM-008", owner: "Head of HC", green: "< 5%", amber: "5–10%", red: "> 10%", value: 6.5, status: "Amber", trend: [9, 8, 7.5, 7, 6.5] },
];

export const VOTES: Vote[] = [
  { who: "Omar Velasquez", L: 4, I: 5, conf: "High", note: "Recent phishing incident confirms exposure; legacy MFA gap is exploitable today." },
  { who: "Jin Park", L: 4, I: 5, conf: "High", note: "Patch backlog growing; vendor dependency compounds blast radius." },
  { who: "Khalid Rahman", L: 3, I: 5, conf: "Medium", note: "Impact undeniable, but SOC detection has matured — likelihood may be 3." },
  { who: "Sara Lin", L: 4, I: 4, conf: "Medium", note: "Financial exposure capped by cyber insurance; regulatory impact remains the driver." },
];
