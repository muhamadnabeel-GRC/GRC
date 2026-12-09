import type { Kri, Risk, RiskControl, RiskTier, Vote } from "@/types/domain";

const RAW_RISKS: Omit<Risk, "tier" | "sharedWith">[] = [
  { id: "ERM-001", title: "Critical digital services disruption from cyber compromise", statement: "Because of inadequate cybersecurity controls across critical applications, a cyber attack may compromise or disrupt digital services, resulting in extended service outage, data breach and regulatory penalties.", dept: "Information Technology", process: "Digital Service Delivery", category: "Information Security Risk", owner: "Omar Velasquez", controlOwner: "Omar Velasquez", mitOwner: "Jin Park", L: 4, I: 5, ctrl: 5, lifecycle: "Treatment In Progress", treatment: "Reduce", kri: "Red", links: { incidents: 2, bia: "BIA-IT", assets: 4, infosec: ["IS-01", "IS-02", "IS-03"] }, review: "2026-07-15" },
  { id: "ERM-002", title: "Inability to address customer complaints in time", statement: "Because complaint volumes exceed handling capacity, complaints may breach SLA, resulting in reputational damage and loss of stakeholder confidence.", dept: "Quality Assurance", process: "Complaint Management", category: "Operational Risk", owner: "Head of QA", controlOwner: "Head of QA", mitOwner: "Sara Lin", L: 3, I: 4, ctrl: 4, lifecycle: "Monitoring", treatment: "Reduce", kri: "Amber", links: { incidents: 1, bia: null, assets: 1, infosec: [] }, review: "2026-06-30" },
  { id: "ERM-003", title: "Incompetent registered training providers", statement: "Because of an inadequate inspection process, licenses may be granted to unqualified providers, resulting in legal and reputational implications.", dept: "Licensing & Accreditation", process: "Provider Registration", category: "Compliance Risk", owner: "Head of L&A", controlOwner: "Head of L&A", mitOwner: "Head of L&A", L: 3, I: 4, ctrl: 4, lifecycle: "Treatment In Progress", treatment: "Reduce", kri: "Green", links: { incidents: 0, bia: null, assets: 0, infosec: [] }, review: "2026-08-01" },
  { id: "ERM-004", title: "Absence of approved policies and procedures", statement: "Because departmental procedures remain in draft, tasks may be performed inconsistently, resulting in inefficiency and failure to achieve objectives.", dept: "Licensing & Accreditation", process: "Governance", category: "Strategic Risk", owner: "Head of L&A", controlOwner: "Head of L&A", mitOwner: "Amira Hassan", L: 3, I: 4, ctrl: 5, lifecycle: "Treatment In Progress", treatment: "Reduce", kri: "Amber", links: { incidents: 0, bia: null, assets: 0, infosec: [] }, review: "2026-06-20" },
  { id: "ERM-005", title: "Loss of key personnel in critical processes", statement: "Because critical processes depend on single individuals without succession, departure may halt operations, resulting in service interruption beyond MTPD.", dept: "Operations", process: "Core Service Delivery", category: "Business Continuity Risk", owner: "Khalid Rahman", controlOwner: "Khalid Rahman", mitOwner: "Lena Kovac", L: 3, I: 4, ctrl: 6, lifecycle: "Approved", treatment: "Reduce", kri: "Amber", links: { incidents: 0, bia: "BIA-OPS", assets: 0, infosec: [] }, review: "2026-07-01" },
  { id: "ERM-006", title: "Budget overrun on transformation programme", statement: "Because scope changes are not gated by re-approval, programme costs may exceed budget, resulting in financial loss and delayed benefits.", dept: "Finance", process: "Programme Finance", category: "Financial Risk", owner: "Noor Aldin", controlOwner: "Noor Aldin", mitOwner: "Sara Lin", L: 2, I: 4, ctrl: 4, lifecycle: "Monitoring", treatment: "Reduce", kri: "Green", links: { incidents: 0, bia: null, assets: 0, infosec: [] }, review: "2026-09-15" },
  { id: "ERM-007", title: "Vendor concentration in critical IT services", statement: "Because three critical applications depend on a single vendor, vendor failure may disrupt several services at once, resulting in RTO breaches across departments.", dept: "Information Technology", process: "Vendor Management", category: "Third-Party Risk", owner: "Khalid Rahman", controlOwner: "Jin Park", mitOwner: "Jin Park", L: 3, I: 5, ctrl: 6, lifecycle: "Escalated", treatment: "Reduce", kri: "Red", links: { incidents: 1, bia: "BIA-IT", assets: 3, infosec: ["IS-04"] }, review: "2026-06-18" },
  { id: "ERM-008", title: "Staff shortage affecting departmental operations", statement: "Because vacancies remain unfilled, workload may exceed capacity, resulting in operational delays and control lapses.", dept: "Human Capital", process: "Workforce Planning", category: "Operational Risk", owner: "Head of HC", controlOwner: "Head of HC", mitOwner: "Head of HC", L: 3, I: 3, ctrl: 5, lifecycle: "Monitoring", treatment: "Accept", kri: "Green", links: { incidents: 0, bia: null, assets: 0, infosec: [] }, review: "2026-10-01" },
  { id: "ERM-009", title: "Non-compliance with national qualifications regulations", statement: "Because regulatory guidelines change frequently, processes may drift from requirements, resulting in penalties and loss of awarding-body status.", dept: "Quality Assurance", process: "Regulatory Compliance", category: "Compliance Risk", owner: "Head of QA", controlOwner: "Head of QA", mitOwner: "Head of QA", L: 2, I: 4, ctrl: 4, lifecycle: "Monitoring", treatment: "Reduce", kri: "Green", links: { incidents: 0, bia: null, assets: 0, infosec: [] }, review: "2026-08-30" },
  { id: "ERM-010", title: "Data centre outage exceeding recovery objectives", statement: "Because DR failover is untested for two critical applications, a data centre outage may exceed RTO, resulting in continuity impact and SLA penalties.", dept: "Information Technology", process: "Infrastructure", category: "Business Continuity Risk", owner: "Omar Velasquez", controlOwner: "Jin Park", mitOwner: "Jin Park", L: 2, I: 5, ctrl: 7, lifecycle: "Treatment In Progress", treatment: "Reduce", kri: "Red", links: { incidents: 1, bia: "BIA-IT", assets: 2, infosec: ["IS-02"] }, review: "2026-06-25" },
];

/* ── Two-tier model & information scoping ──
   Tier 1: enterprise-level risks owned at executive level, overseen by the
   Risk & Resilience Committee, visible to the departments they are shared with.
   Tier 2: departmental/operational risks, managed locally; they escalate to
   Tier 1 when appetite is breached or impact crosses department boundaries.
   sharedWith: ["All"] = enterprise-shared; otherwise an explicit dept list.   */
const RISK_SCOPE: Record<string, { tier: RiskTier; sharedWith: string[] }> = {
  "ERM-001": { tier: 1, sharedWith: ["All"] },
  "ERM-005": { tier: 1, sharedWith: ["All"] },
  "ERM-007": { tier: 1, sharedWith: ["Operations", "Finance"] },
  "ERM-010": { tier: 2, sharedWith: ["Operations"] },
};
const ASSET_LINKS: Record<string, string[]> = {
  "ERM-001": ["AST-01", "AST-02", "AST-04"],
  "ERM-002": ["AST-03"],
  "ERM-007": ["AST-03"],
  "ERM-010": ["AST-04", "AST-02"],
};
export const seedRisks: Risk[] = RAW_RISKS.map((r) => ({
  ...r,
  ...(RISK_SCOPE[r.id] || { tier: 2, sharedWith: [] }),
  links: { ...r.links, assetIds: ASSET_LINKS[r.id] || [] },
}));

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

/* ════════════════════════ ERM MODULE — ISO 31000 story flow ════════════════════════ */

/* Controls are captured per risk after first assessment, then drive re-assessment. */
export const RISK_CONTROLS: Record<string, RiskControl[]> = {
  "ERM-001": [
    { id: "CTL-101", n: "Multi-factor authentication", type: "Preventive", nature: "Automated", owner: "Omar Velasquez", rating: 6, std: "ISO 27001 A.8.5", next: "2026-07-01" },
    { id: "CTL-102", n: "Vulnerability scanning & patch cadence", type: "Detective", nature: "Semi-automated", owner: "Jin Park", rating: 5, std: "ISO 27001 A.8.8", next: "2026-06-25" },
    { id: "CTL-107", n: "SOC monitoring & response use-cases", type: "Detective", nature: "Automated", owner: "Omar Velasquez", rating: 4, std: "ISO 27001 A.8.16", next: "2026-08-01" },
  ],
  "ERM-002": [{ id: "CTL-103", n: "Complaint SLA monitoring (CRM)", type: "Detective", nature: "Automated", owner: "Head of QA", rating: 4, std: "ISO 31000 6.6", next: "2026-09-01" }],
  "ERM-003": [{ id: "CTL-104", n: "Provider inspection framework", type: "Preventive", nature: "Manual", owner: "Head of L&A", rating: 4, std: "—", next: "2026-08-15" }],
  "ERM-007": [{ id: "CTL-106", n: "Vendor SLA & continuity assessment", type: "Directive", nature: "Manual", owner: "Jin Park", rating: 6, std: "ISO 27001 A.5.19", next: "2026-08-01" }],
  "ERM-010": [{ id: "CTL-105", n: "DR failover runbooks", type: "Corrective", nature: "Manual", owner: "Jin Park", rating: 7, std: "ISO 22301 8.4", next: "2026-07-30" }],
  "ERM-005": [{ id: "CTL-108", n: "Cross-training & succession matrix", type: "Preventive", nature: "Manual", owner: "Khalid Rahman", rating: 6, std: "—", next: "2026-09-01" }],
};
