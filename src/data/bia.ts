import type { Bcp, BiaDocument, BiaRow, ImpactMatrix } from "@/types/domain";
import { BIA_STAGES } from "@/lib/methodology";

export const BIA_FULL: BiaDocument[] = [
  {
    id: "BIA-IT-01", status: "Approved", version: "2.1",
    control: { division: "Technology & Security", department: "Information Technology", champion: "Jin Park", owner: "Lena Kovac", reviewer: "Lena Kovac", approver: "Daniel Okafor", approverTitle: "Director General", created: "2025-09-01", reviewed: "2026-03-15", nextReview: "2026-09-15", nature: "Annual review + DR test update" },
    workflow: [
      { stage: "Drafted by champion", who: "Jin Park", done: true, date: "2025-09-01" },
      { stage: "Dependencies validated", who: "IT & Vendors", done: true, date: "2025-09-20" },
      { stage: "Reviewed by BCM Specialist", who: "Lena Kovac", done: true, date: "2026-03-10" },
      { stage: "Approved by DG", who: "Daniel Okafor", done: true, date: "2026-03-15" },
    ],
    processes: [
      { no: 1, dept: "Information Technology", title: "Core Service Platform Operations", desc: "Operation and availability of the central digital service platform.", bau: "24×7", location: "Primary Data Centre", frequency: "Continuous", hours: "24×7", peak: "08:00–16:00", personnel: 12,
        impacts: { "Publicity & Reputational": { 8: 2, 24: 3 }, "Service & Operational": { 4: 2, 8: 3 }, "Financial Loss": { 24: 2, 48: 3 }, "Legal/Regulatory & Compliance": { 48: 2 }, "Health & Safety": {} },
        mtpd: 8, rto: 4, justification: "Platform underpins all citizen-facing digital services; outage beyond 4h breaches SLA." },
      { no: 2, dept: "Information Technology", title: "Identity & Access Management", desc: "Authentication and authorization for all internal and external systems.", bau: "24×7", location: "Primary Data Centre", frequency: "Continuous", hours: "24×7", peak: "08:00–16:00", personnel: 4,
        impacts: { "Publicity & Reputational": { 8: 2 }, "Service & Operational": { 2: 2, 4: 3 }, "Financial Loss": { 24: 2 }, "Legal/Regulatory & Compliance": { 8: 2 }, "Health & Safety": {} },
        mtpd: 4, rto: 2, justification: "All systems depend on IAM; failure cascades to every service within hours." },
    ],
    itDeps: [
      { no: 1, name: "ERP Core", desc: "Central enterprise resource platform", managedBy: "IT Infrastructure", poc: "Jin Park", email: "jin.park@org", bizRPO: "01:00", appRPO: "01:00", criticality: "High", appRTO: "4h" },
      { no: 2, name: "Identity Service", desc: "SSO / MFA broker", managedBy: "InfoSec", poc: "Omar Velasquez", email: "omar.v@org", bizRPO: "00:15", appRPO: "00:15", criticality: "High", appRTO: "2h" },
      { no: 3, name: "Primary Data Centre", desc: "On-prem hosting facility", managedBy: "IT Infrastructure", poc: "Jin Park", email: "jin.park@org", bizRPO: "—", appRPO: "—", criticality: "High", appRTO: "8h" },
    ],
    resDeps: [
      { no: 1, type: "People", desc: "Platform engineers (on-call roster)", bau: 6, minRecovery: 2, criticality: "High", recovery: "Cross-trained backup roster + vendor surge" },
      { no: 2, type: "Facility", desc: "Network Operations Centre", bau: 1, minRecovery: 1, criticality: "Medium", recovery: "Relocate to DR NOC within 4h" },
      { no: 3, type: "Equipment", desc: "Secure admin workstations", bau: 8, minRecovery: 3, criticality: "Medium", recovery: "Pre-imaged spares in DR site" },
    ],
    risks: [
      { title: "DR failover untested for Identity Service", desc: "Failover for IAM has never been exercised end-to-end.", erm: "ERM-010" },
      { title: "Single-vendor dependency for hosting", desc: "Critical apps concentrated on one cloud vendor.", erm: "ERM-007" },
    ],
  },
  {
    id: "BIA-OPS-01", status: "Approved", version: "1.4",
    control: { division: "Operations & Delivery", department: "Operations", champion: "Khalid Rahman", owner: "Lena Kovac", reviewer: "Lena Kovac", approver: "Daniel Okafor", approverTitle: "Director General", created: "2025-08-10", reviewed: "2025-11-20", nextReview: "2026-08-10", nature: "Post-exercise update" },
    workflow: [
      { stage: "Drafted by champion", who: "Khalid Rahman", done: true, date: "2025-08-10" },
      { stage: "Dependencies validated", who: "Operations", done: true, date: "2025-09-05" },
      { stage: "Reviewed by BCM Specialist", who: "Lena Kovac", done: true, date: "2025-11-15" },
      { stage: "Approved by DG", who: "Daniel Okafor", done: true, date: "2025-11-20" },
    ],
    processes: [
      { no: 1, dept: "Operations", title: "Customer Service Delivery", desc: "Front-line customer enquiry and complaint handling.", bau: "Daily", location: "Service Centre", frequency: "Daily", hours: "08:00–20:00", peak: "10:00–14:00", personnel: 18,
        impacts: { "Publicity & Reputational": { 8: 2, 24: 3 }, "Service & Operational": { 8: 2, 24: 3 }, "Financial Loss": { 48: 2 }, "Legal/Regulatory & Compliance": {}, "Health & Safety": {} },
        mtpd: 24, rto: 8, justification: "Customer-facing; prolonged outage damages reputation and SLA compliance." },
    ],
    itDeps: [
      { no: 1, name: "CRM System", desc: "Customer relationship platform", managedBy: "IT", poc: "Jin Park", email: "jin.park@org", bizRPO: "04:00", appRPO: "04:00", criticality: "High", appRTO: "8h" },
    ],
    resDeps: [
      { no: 1, type: "People", desc: "Customer service agents", bau: 18, minRecovery: 6, criticality: "High", recovery: "Reduced-service mode, priority queue only" },
      { no: 2, type: "Facility", desc: "Service Centre / call centre", bau: 1, minRecovery: 1, criticality: "High", recovery: "Divert to mobile soft-phones; alternate site 8h" },
    ],
    risks: [{ title: "No alternate workspace agreement", desc: "No pre-arranged recovery site for call centre.", erm: "ERM-005" }],
  },
  {
    id: "BIA-FIN-01", status: "Under Review", version: "1.0-draft",
    control: { division: "Corporate Services", department: "Finance", champion: "Sara Lin", owner: "Lena Kovac", reviewer: "Lena Kovac", approver: "Noor Aldin", approverTitle: "Head of Finance", created: "2026-05-02", reviewed: "—", nextReview: "2026-08-01", nature: "Initial BIA" },
    workflow: [
      { stage: "Drafted by champion", who: "Sara Lin", done: true, date: "2026-05-02" },
      { stage: "Dependencies validated", who: "Finance", done: true, date: "2026-05-20" },
      { stage: "Reviewed by BCM Specialist", who: "Lena Kovac", done: false, date: null },
      { stage: "Approved by Head of Finance", who: "Noor Aldin", done: false, date: null },
    ],
    processes: [
      { no: 1, dept: "Finance", title: "Payroll Processing", desc: "Monthly salary calculation and disbursement.", bau: "Monthly", location: "Finance Office", frequency: "Monthly + ad-hoc", hours: "08:00–16:00", peak: "Month-end", personnel: 5,
        impacts: { "Publicity & Reputational": { 48: 2 }, "Service & Operational": { 48: 2 }, "Financial Loss": { 24: 1, 48: 2 }, "Legal/Regulatory & Compliance": { 48: 2, 168: 3 }, "Health & Safety": {} },
        mtpd: 48, rto: 24, justification: "Statutory salary obligations; delay beyond a week triggers legal exposure." },
    ],
    itDeps: [
      { no: 1, name: "ERP Core (Payroll module)", desc: "Payroll engine", managedBy: "IT", poc: "Jin Park", email: "jin.park@org", bizRPO: "24:00", appRPO: "24:00", criticality: "Medium", appRTO: "24h" },
      { no: 2, name: "Bank Integration", desc: "Payment file gateway", managedBy: "Finance/IT", poc: "Sara Lin", email: "sara.lin@org", bizRPO: "24:00", appRPO: "24:00", criticality: "High", appRTO: "24h" },
    ],
    resDeps: [
      { no: 1, type: "People", desc: "Payroll officers", bau: 3, minRecovery: 1, criticality: "High", recovery: "Delegated bank authorization matrix" },
      { no: 2, type: "Vital Records", desc: "Employee master data & bank details", bau: 1, minRecovery: 1, criticality: "High", recovery: "Manual run from last verified extract" },
    ],
    risks: [{ title: "Manual workaround never exercised", desc: "Documented manual payroll process has not been tested.", erm: null }],
  },
  {
    id: "BIA-HC-01", status: "Not Started", version: "—",
    control: { division: "Corporate Services", department: "Human Capital", champion: "Hana Yusuf", owner: "Lena Kovac", reviewer: "—", approver: "—", approverTitle: "—", created: "—", reviewed: "—", nextReview: "2026-07-05", nature: "—" },
    workflow: [
      { stage: "Drafted by champion", who: "Hana Yusuf", done: false, date: null },
      { stage: "Dependencies validated", who: "Human Capital", done: false, date: null },
      { stage: "Reviewed by BCM Specialist", who: "Lena Kovac", done: false, date: null },
      { stage: "Approved", who: "—", done: false, date: null },
    ],
    processes: [], itDeps: [], resDeps: [], risks: [],
  },
];

interface SeedBiaProcess {
  no: number; title: string; desc: string; location: string; frequency: string; bau: string;
  hoursNormal: string; hoursPeak: string; personnel: number; owner: string; impacts: ImpactMatrix;
  mtpd: number; rto: number; rpo: string; criticality: string; gap: string | null;
}
interface SeedBiaDoc {
  id: string; division: string; dept: string; champion: string; version: string; natureOfChange: string;
  updated: string; stageIndex: number; approver: string; approverTitle: string; eSignature: string; nextReview: string;
  processes: SeedBiaProcess[];
  itDeps: { name: string; desc: string; managedBy: string; poc: string; desiredRpo: string; serviceRpo: string; crit: Record<string, string>; gap?: boolean }[];
  resDeps: { type: string; desc: string; bau: number; minReq: number; incr: Record<number, number> }[];
  risks: { proc: string; risk: string; title: string }[];
}

/** Critical-process source documents behind the dashboard summary rows (BIA_ROWS). */
const SEED_BIA_DOCS: SeedBiaDoc[] = [
  {
    id: "BIA-IT", division: "Technology Division", dept: "Information Technology", champion: "Jin Park",
    version: "1.2", natureOfChange: "Annual BIA review", updated: "2026-05-20", stageIndex: 3,
    approver: "Omar Velasquez", approverTitle: "Acting Head of IT", eSignature: "E-Approved 2026-05-22", nextReview: "2027-05-20",
    processes: [
      { no: 1, title: "Service Desk & Technical Support", desc: "First-line support for all staff systems and devices.", location: "HQ Campus", frequency: "Daily", bau: "Yes", hoursNormal: "08:00–15:00", hoursPeak: "08:00–11:00", personnel: 3, owner: "Jin Park",
        impacts: { "Reputation": { 8: 1, 24: 2, 48: 2, 168: 3 }, "Service & Operations": { 2: 1, 4: 1, 8: 2, 24: 2, 48: 3, 168: 3 }, "Financial Loss": {}, "Legal, Audit, Regulatory & Compliance": {}, "Health & Safety": {} },
        mtpd: 48, rto: 24, rpo: "4h", criticality: "High", gap: null },
      { no: 2, title: "Email & Collaboration Services", desc: "Official electronic communication and document collaboration.", location: "HQ Campus", frequency: "Continuous", bau: "Yes", hoursNormal: "24×7", hoursPeak: "08:00–15:00", personnel: 2, owner: "Jin Park",
        impacts: { "Reputation": { 8: 1, 24: 2, 48: 3 }, "Service & Operations": { 2: 1, 4: 2, 8: 3 }, "Financial Loss": { 48: 1 }, "Legal, Audit, Regulatory & Compliance": { 48: 1, 168: 2 }, "Health & Safety": {} },
        mtpd: 8, rto: 8, rpo: "15m", criticality: "Critical", gap: null },
      { no: 3, title: "Network Services (LAN/WAN)", desc: "Connectivity to all published systems and external services.", location: "HQ Campus", frequency: "Continuous", bau: "Yes", hoursNormal: "24×7", hoursPeak: "08:00–15:00", personnel: 2, owner: "Jin Park",
        impacts: { "Reputation": { 4: 1, 8: 2, 24: 3 }, "Service & Operations": { 2: 2, 4: 3 }, "Financial Loss": { 24: 1, 48: 2 }, "Legal, Audit, Regulatory & Compliance": { 48: 1 }, "Health & Safety": {} },
        mtpd: 4, rto: 2, rpo: "0", criticality: "Critical", gap: null },
      { no: 4, title: "Core Service Platform (ERP/CRM)", desc: "Core business application holding service and customer records.", location: "HQ Campus", frequency: "Daily", bau: "Yes", hoursNormal: "08:00–15:00", hoursPeak: "08:00–12:00", personnel: 2, owner: "Jin Park",
        impacts: { "Reputation": { 2: 1, 4: 1, 8: 2, 24: 3 }, "Service & Operations": { 2: 1, 4: 2, 8: 3 }, "Financial Loss": { 24: 2, 48: 3 }, "Legal, Audit, Regulatory & Compliance": { 48: 2 }, "Health & Safety": {} },
        mtpd: 8, rto: 4, rpo: "1h", criticality: "Critical", gap: "DR failover for identity service untested (→ ERM-010)" },
      { no: 5, title: "Security Operations", desc: "Monitoring, detection and response for security events.", location: "HQ Campus", frequency: "Continuous", bau: "Yes", hoursNormal: "24×7", hoursPeak: "—", personnel: 2, owner: "Omar Velasquez",
        impacts: { "Reputation": { 8: 2, 24: 3 }, "Service & Operations": { 2: 2, 4: 3 }, "Financial Loss": { 24: 2 }, "Legal, Audit, Regulatory & Compliance": { 24: 2, 48: 3 }, "Health & Safety": {} },
        mtpd: 4, rto: 2, rpo: "0", criticality: "Critical", gap: null },
    ],
    itDeps: [
      { name: "Internet Service Provider", desc: "Primary connectivity provider", managedBy: "IT", poc: "noc@provider.example", desiredRpo: "0", serviceRpo: "0", crit: { "Service Desk & Technical Support": "High", "Email & Collaboration Services": "High", "Network Services (LAN/WAN)": "High", "Core Service Platform (ERP/CRM)": "High" } },
      { name: "Email / Exchange Platform", desc: "Calendaring, mail and collaboration backend", managedBy: "Managed Service", poc: "servicedesk@msp.example", desiredRpo: "0–15 min", serviceRpo: "0–15 min", crit: { "Service Desk & Technical Support": "High", "Email & Collaboration Services": "High", "Core Service Platform (ERP/CRM)": "Low" } },
      { name: "Identity & Access Directory", desc: "Authentication and permissions for users and devices", managedBy: "IT", poc: "iam@org.example", desiredRpo: "0", serviceRpo: "0", crit: { "Service Desk & Technical Support": "High", "Email & Collaboration Services": "High", "Network Services (LAN/WAN)": "Medium", "Core Service Platform (ERP/CRM)": "Medium" } },
      { name: "Firewall & Perimeter", desc: "Monitors and controls network traffic", managedBy: "IT", poc: "netteam@org.example", desiredRpo: "0–15 min", serviceRpo: "0–15 min", crit: { "Network Services (LAN/WAN)": "High", "Core Service Platform (ERP/CRM)": "High" } },
      { name: "Core Database Cluster", desc: "Stores platform transactional data", managedBy: "IT", poc: "dba@org.example", desiredRpo: "1 hr", serviceRpo: "2–4 hr", crit: { "Core Service Platform (ERP/CRM)": "High" }, gap: true },
    ],
    resDeps: [
      { type: "Staff", desc: "Head of IT / CISO", bau: 2, minReq: 1, incr: { 2: 0, 4: 0, 8: 0, 24: 1, 48: 1, 168: 1 } },
      { type: "Staff", desc: "Support staff", bau: 20, minReq: 12, incr: { 2: 1, 4: 1, 8: 2, 24: 2, 48: 3, 168: 3 } },
      { type: "Premises", desc: "Primary data centre", bau: 1, minReq: 1, incr: { 2: 1, 4: 1, 8: 1, 24: 1, 48: 1, 168: 1 } },
      { type: "Supplier", desc: "UPS & power maintenance vendor", bau: 2, minReq: 1, incr: { 2: 1, 4: 1, 8: 2, 24: 2, 48: 3, 168: 3 } },
      { type: "Interdepartment", desc: "Security Operations Centre (shared)", bau: 1, minReq: 1, incr: { 2: 0, 4: 1, 8: 1, 24: 2, 48: 2, 168: 3 } },
    ],
    risks: [
      { proc: "Core Service Platform (ERP/CRM)", risk: "ERM-010", title: "Data centre outage exceeding recovery objectives" },
      { proc: "Security Operations", risk: "ERM-001", title: "Critical digital services disruption from cyber compromise" },
    ],
  },
  {
    id: "BIA-OPS", division: "Operations Division", dept: "Operations", champion: "Khalid Rahman",
    version: "2.0", natureOfChange: "Post-incident review update", updated: "2026-04-12", stageIndex: 3,
    approver: "Khalid Rahman", approverTitle: "Head of Operations", eSignature: "E-Approved 2026-04-15", nextReview: "2027-04-12",
    processes: [
      { no: 1, title: "Customer Service Delivery", desc: "Front-line customer service across channels.", location: "HQ Campus", frequency: "Daily", bau: "Yes", hoursNormal: "08:00–15:00", hoursPeak: "09:00–13:00", personnel: 12, owner: "Khalid Rahman",
        impacts: { "Reputation": { 8: 2, 24: 3 }, "Service & Operations": { 8: 2, 24: 3 }, "Financial Loss": { 48: 2 }, "Legal, Audit, Regulatory & Compliance": {}, "Health & Safety": {} },
        mtpd: 24, rto: 8, rpo: "4h", criticality: "Critical", gap: "No alternate workspace agreement (→ ERM-005, CA-031)" },
      { no: 2, title: "Complaint Handling", desc: "Receipt, triage and resolution of complaints within SLA.", location: "HQ Campus", frequency: "Daily", bau: "Yes", hoursNormal: "08:00–15:00", hoursPeak: "—", personnel: 4, owner: "Khalid Rahman",
        impacts: { "Reputation": { 24: 2, 48: 3 }, "Service & Operations": { 24: 2, 48: 2 }, "Financial Loss": {}, "Legal, Audit, Regulatory & Compliance": { 168: 2 }, "Health & Safety": {} },
        mtpd: 48, rto: 24, rpo: "24h", criticality: "High", gap: null },
    ],
    itDeps: [
      { name: "CRM System", desc: "Customer interaction records and queues", managedBy: "Vendor", poc: "support@crmvendor.example", desiredRpo: "1 hr", serviceRpo: "4 hr", crit: { "Customer Service Delivery": "High", "Complaint Handling": "High" }, gap: true },
      { name: "Telephony / Call Routing", desc: "Inbound call distribution", managedBy: "IT", poc: "netteam@org.example", desiredRpo: "0–15 min", serviceRpo: "0–15 min", crit: { "Customer Service Delivery": "High" } },
    ],
    resDeps: [
      { type: "Staff", desc: "Service agents", bau: 12, minReq: 6, incr: { 2: 2, 4: 3, 8: 4, 24: 6, 48: 6, 168: 8 } },
      { type: "Premises", desc: "Call centre floor", bau: 1, minReq: 1, incr: { 2: 0, 4: 0, 8: 1, 24: 1, 48: 1, 168: 1 } },
      { type: "Equipment", desc: "Agent workstations & headsets", bau: 14, minReq: 6, incr: { 2: 2, 4: 3, 8: 6, 24: 6, 48: 8, 168: 10 } },
    ],
    risks: [{ proc: "Customer Service Delivery", risk: "ERM-005", title: "Loss of key personnel in critical processes" }],
  },
  {
    id: "BIA-FIN", division: "Corporate Services", dept: "Finance", champion: "Sara Lin",
    version: "1.0", natureOfChange: "Initial BIA", updated: "2026-06-01", stageIndex: 2,
    approver: "Noor Aldin", approverTitle: "Head of Finance", eSignature: "Pending", nextReview: "—",
    processes: [
      { no: 1, title: "Payroll Processing", desc: "Monthly payroll computation and bank submission.", location: "HQ Campus", frequency: "Monthly", bau: "Yes", hoursNormal: "08:00–15:00", hoursPeak: "Month-end", personnel: 3, owner: "Noor Aldin",
        impacts: { "Reputation": { 48: 2 }, "Service & Operations": { 48: 2 }, "Financial Loss": { 24: 1, 48: 2 }, "Legal, Audit, Regulatory & Compliance": { 48: 2, 168: 3 }, "Health & Safety": {} },
        mtpd: 48, rto: 24, rpo: "24h", criticality: "Critical", gap: "Manual workaround documented but never exercised" },
      { no: 2, title: "Supplier Payments", desc: "Invoice verification and payment runs.", location: "HQ Campus", frequency: "Weekly", bau: "Yes", hoursNormal: "08:00–15:00", hoursPeak: "—", personnel: 2, owner: "Noor Aldin",
        impacts: { "Reputation": { 168: 1 }, "Service & Operations": { 168: 1 }, "Financial Loss": { 168: 2 }, "Legal, Audit, Regulatory & Compliance": { 168: 2 }, "Health & Safety": {} },
        mtpd: 168, rto: 48, rpo: "24h", criticality: "High", gap: null },
    ],
    itDeps: [{ name: "ERP Core (Finance modules)", desc: "GL, payroll and payments", managedBy: "IT", poc: "erp@org.example", desiredRpo: "1 hr", serviceRpo: "1 hr", crit: { "Payroll Processing": "High", "Supplier Payments": "High" } },
      { name: "Bank Integration Gateway", desc: "Secure payment file exchange", managedBy: "Vendor", poc: "support@bankgw.example", desiredRpo: "4 hr", serviceRpo: "4 hr", crit: { "Payroll Processing": "High", "Supplier Payments": "Medium" } }],
    resDeps: [{ type: "Staff", desc: "Payroll officers", bau: 3, minReq: 1, incr: { 2: 0, 4: 0, 8: 0, 24: 1, 48: 1, 168: 2 } },
      { type: "Vital Records", desc: "Signed payroll authorization matrix", bau: 1, minReq: 1, incr: { 2: 0, 4: 0, 8: 0, 24: 1, 48: 1, 168: 1 } }],
    risks: [],
  },
  {
    id: "BIA-HC", division: "Corporate Services", dept: "Human Capital", champion: "—",
    version: "0.1", natureOfChange: "Not started", updated: "—", stageIndex: 0,
    approver: "—", approverTitle: "Head of Human Capital", eSignature: "—", nextReview: "—",
    processes: [], itDeps: [], resDeps: [], risks: [],
  },
];

/* Summary rows derived from BIA documents — feed dashboards & critical-process views */
export const BIA_ROWS: BiaRow[] = SEED_BIA_DOCS.flatMap(doc => doc.processes.map(p => ({
  id: `${doc.id}-P${p.no}`, docId: doc.id, dept: doc.dept, process: p.title, owner: p.owner,
  mtpd: p.mtpd, rto: p.rto, rpo: p.rpo, critical: p.criticality === "Critical",
  status: BIA_STAGES[doc.stageIndex] === "BCM Review" ? "Under Review" : doc.stageIndex === 0 ? "Not Started" : BIA_STAGES[doc.stageIndex],
  gap: p.gap, deps: [], impacts: p.impacts,
})));

/** ERM risks raised against a specific critical process in the BIA (process id → risk id). */
export const BIA_RISK_LINKS: { processId: string; riskId: string }[] = SEED_BIA_DOCS.flatMap((doc) =>
  doc.risks.flatMap((r) => {
    const p = doc.processes.find((x) => x.title === r.proc);
    return p ? [{ processId: `${doc.id}-P${p.no}`, riskId: r.risk }] : [];
  }),
);

export const BCPS: Bcp[] = [
  { id: "BCP-IT-01", dept: "Information Technology", process: "Core Service Platform Operations", bia: "BIA-IT", invoker: "Department Head or BCM Specialist (Silver) · Director General (Gold)", team: ["Jin Park (Lead)", "Omar Velasquez", "3 recovery specialists"], status: "Approved", stageIndex: 3, lastTest: "2026-03-10", nextTest: "2026-09-10", testResult: "2 gaps", scenarios: ["Technology unavailability — failover to DR site, invoke vendor SLA, comms within 30 min", "Premise unavailability — remote ops via secure VPN, NOC relocation in 4h", "People unavailability — cross-trained backup roster, vendor surge support"], covers: ["BIA-IT-P4"] },
  { id: "BCP-OPS-01", dept: "Operations", process: "Customer Service Delivery", bia: "BIA-OPS", invoker: "Department Head", team: ["Khalid Rahman (Lead)", "2 shift supervisors"], status: "Approved", stageIndex: 3, lastTest: "2025-11-20", nextTest: "2026-06-20", testResult: "1 gap", scenarios: ["Premise unavailability — divert calls to mobile soft-phones, alternate site within 8h", "People unavailability — reduced-service mode, priority queue only", "Technology unavailability — manual log and 24h backlog recovery"], covers: ["BIA-OPS-P1"] },
  { id: "BCP-FIN-01", dept: "Finance", process: "Payroll Processing", bia: "BIA-FIN", invoker: "Head of Finance", team: ["Noor Aldin (Lead)", "Sara Lin"], status: "Draft", stageIndex: 0, lastTest: null, nextTest: "2026-08-01", testResult: "—", scenarios: ["Technology unavailability — manual payroll run from last verified extract", "People unavailability — delegated bank authorization matrix"], covers: ["BIA-FIN-P1"] },
];
