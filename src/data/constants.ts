import type { ActivityEntry, LearnGuide, ModuleDef, ModuleName, NavTarget, Role, Standard } from "@/types/domain";
import type { LucideIcon } from "lucide-react";
import { Activity, AlertTriangle, BarChart3, BookOpen, FileText, GitBranch, GraduationCap, Landmark, LifeBuoy, ListChecks, Lock, Network, ScrollText, Settings, Shield, ShieldCheck, Target, Wrench } from "lucide-react";

export const STANDARDS: Standard[] = [
  { id: "iso31000", name: "ISO 31000:2018", scope: "Enterprise Risk Management", score: 78, clauses: [
    { ref: "5.4.2", req: "Articulating risk management commitment", linked: "ERM Policy · Governance module", role: "GRC Owner", status: "Compliant", evidence: "Current", next: "2026-12-01" },
    { ref: "6.3.4", req: "Defining risk criteria", linked: "ERM Settings · scoring methodology", role: "GRC Owner", status: "Compliant", evidence: "Current", next: "2026-12-01" },
    { ref: "6.4", req: "Risk assessment (identification, analysis, evaluation)", linked: "ERM · Assessment workflow", role: "GRC Owner", status: "Compliant", evidence: "Current", next: "2026-09-01" },
    { ref: "6.5", req: "Risk treatment", linked: "ERM · Treatment plans", role: "Dept Heads", status: "Partial", evidence: "Pending", next: "2026-07-15" },
    { ref: "6.6", req: "Monitoring and review", linked: "KRI Monitoring · review cycles", role: "GRC Owner", status: "Partial", evidence: "Pending", next: "2026-07-01" },
  ]},
  { id: "iso22301", name: "ISO 22301:2019", scope: "Business Continuity", score: 71, clauses: [
    { ref: "8.2.2", req: "Business impact analysis", linked: "BCM · BIA module", role: "BCM Specialist", status: "Compliant", evidence: "Current", next: "2026-10-01" },
    { ref: "8.2.3", req: "Risk assessment (continuity)", linked: "BCM ↔ ERM integration", role: "BCM Specialist", status: "Compliant", evidence: "Current", next: "2026-10-01" },
    { ref: "8.3", req: "Business continuity strategies and solutions", linked: "BCM · Recovery strategies", role: "BCM Specialist", status: "Partial", evidence: "Pending", next: "2026-08-01" },
    { ref: "8.4.4", req: "Business continuity plans", linked: "BCM · BCP module", role: "Dept Heads", status: "Partial", evidence: "Pending", next: "2026-08-01" },
    { ref: "8.5", req: "Exercise programme", linked: "BCM · Testing & exercises", role: "BCM Specialist", status: "Gap", evidence: "Missing", next: "2026-06-20" },
  ]},
  { id: "iso27001", name: "ISO/IEC 27001:2022", scope: "Information Security", score: 66, clauses: [
    { ref: "6.1.2", req: "Information security risk assessment", linked: "InfoSec · Risk assessment", role: "CISO", status: "Compliant", evidence: "Current", next: "2026-09-01" },
    { ref: "6.1.3", req: "Risk treatment & Statement of Applicability", linked: "InfoSec · SoA", role: "CISO", status: "Partial", evidence: "Pending", next: "2026-07-01" },
    { ref: "8.1", req: "Operational planning and control", linked: "InfoSec controls library", role: "CISO", status: "Partial", evidence: "Pending", next: "2026-08-15" },
    { ref: "A.8.8", req: "Management of technical vulnerabilities", linked: "IS-01 treatment plan", role: "IT Champion", status: "Gap", evidence: "Expired", next: "2026-06-25" },
  ]},
  { id: "ncema", name: "NCEMA 7000:2021", scope: "National BCM Standard", score: 74, clauses: [
    { ref: "6.2", req: "BCM programme management", linked: "BCM annual plan", role: "BCM Specialist", status: "Compliant", evidence: "Current", next: "2026-11-01" },
    { ref: "7.4", req: "Communication during disruption", linked: "BCP · Communication flows", role: "BCM Specialist", status: "Partial", evidence: "Pending", next: "2026-08-01" },
  ]},
];

/* ════════════════════════ AI ASSISTANT ════════════════════════ */
export const INTENTS: { match: RegExp; label: string; action: NavTarget }[] = [
  { match: /report.*(risk)/i, label: "Open the risk identification form", action: { module: "Enterprise Risk", tab: "Identify a Risk" } },
  { match: /overdue.*(mitigation|action|treatment)/i, label: "Show overdue corrective & treatment actions", action: { module: "Corrective Actions" } },
  { match: /bia/i, label: "Open Business Impact Analysis", action: { module: "Business Continuity", tab: "Business Impact Analysis" } },
  { match: /(infosec|information security|asset).*(risk|add)/i, label: "Open InfoSec risk assessment", action: { module: "Information Security", tab: "Risk Assessment" } },
  { match: /27001|soa|statement of applicability/i, label: "Open ISO 27001 Statement of Applicability", action: { module: "Information Security", tab: "Statement of Applicability" } },
  { match: /(bcp.*test|test.*bcp|exercise)/i, label: "Open BCP testing & exercises", action: { module: "Business Continuity", tab: "Testing & Exercises" } },
  { match: /approval|awaiting/i, label: "Show items awaiting approval", action: { module: "Dashboard" } },
  { match: /incident/i, label: "Report or review incidents", action: { module: "Incidents & Issues" } },
  { match: /kri/i, label: "Open KRI monitoring", action: { module: "Enterprise Risk", tab: "KRI Monitoring" } },
  { match: /heatmap|register/i, label: "Open the enterprise risk register", action: { module: "Enterprise Risk", tab: "Risk Register" } },
];

export const ERM_STEPS: { n: number; label: string; tab: string; d: string }[] = [
  { n: 1, label: "Identify", tab: "Identify a Risk", d: "Capture as cause → event → impact, submit for approval" },
  { n: 2, label: "Assess", tab: "Assessment Workshop", d: "Score impact and likelihood; the matrix gives the inherent rating" },
  { n: 3, label: "Control & Reassess", tab: "Controls & Reassessment", d: "Record and rate current controls → residual level" },
  { n: 4, label: "Treat", tab: "Treatment", d: "Plan additional controls → final (target) level" },
  { n: 5, label: "Monitor", tab: "KRI Monitoring", d: "KRIs, review cycles & escalation" },
];

/* ════════════════════ LANDING HUB ════════════════════ */
export const LEARN: Record<string, LearnGuide> = {
  bia: { title: "Business Impact Analysis", steps: ["Identify each process and its business-as-usual profile", "Rate impact (1 Low – 3 High) across the 5 impact categories over time (2h → 1wk)", "Derive MTPD, then set RTO inside it; the system assigns Platinum/Gold/Silver/Bronze", "Capture IT and resource dependencies with their own recovery requirements", "Log any continuity risks — they auto-link to the enterprise register"], go: { module: "Business Continuity", tab: "Business Impact Analysis" } },
  risk: { title: "Enterprise Risk (ISO 31000)", steps: ["Identify the risk as cause → event → impact", "Assess likelihood and impact with an SME voting workshop", "Capture controls and rate adequacy (1–10) to derive residual class", "Treat where residual is Continuous Review or Active Management", "Monitor with KRIs and scheduled reviews"], go: { module: "Enterprise Risk", tab: "Overview" } },
  bcp: { title: "Business Continuity Plans", steps: ["Start from an approved BIA and its critical processes", "Define recovery strategies for people, premise, technology, vendors", "Document step-by-step recovery actions with owners and timings", "Validate cumulative recovery time against the RTO", "Test through exercises; feed gaps to corrective actions"], go: { module: "Business Continuity", tab: "Business Continuity Plans" } },
  infosec: { title: "Information Security (ISO 27001)", steps: ["Inventory assets and rate Confidentiality, Integrity, Availability", "Assess risk as asset × threat × vulnerability × CIA", "Map Annex A controls and maintain the Statement of Applicability", "Treat residual risk and track evidence", "Roll asset-level risk up into the enterprise register"], go: { module: "Information Security", tab: "Asset Inventory" } },
  incident: { title: "Incident Reporting", steps: ["Choose the kind: a Risk Incident or an HSE Incident", "Describe what happened, when, where and how serious it is", "Send it: the report gets one reference that never changes", "The Risk Specialist or HSE Coordinator assigns an owner, who investigates and records actions", "The case closes after review, and the lessons feed the risk register"], go: { module: "Incidents & Issues", tab: "Report an incident" } },
  compliance: { title: "Compliance Mapping", steps: ["Pick a standard (ISO 31000/22301/27001, NCEMA)", "Each clause maps to a live operational record", "Track status, evidence and next review per clause", "Gaps raise corrective actions automatically", "Export an audit-ready evidence pack"], go: { module: "Compliance Mapping" } },
};
export const HUB_DEST: { kw: string[]; label: string; go: NavTarget; icon: LucideIcon }[] = [
  { kw: ["bia", "business impact", "impact analysis"], label: "Business Impact Analysis", go: { module: "Business Continuity", tab: "Business Impact Analysis" }, icon: Activity },
  { kw: ["bcp", "continuity plan", "recovery plan"], label: "Business Continuity Plans", go: { module: "Business Continuity", tab: "Business Continuity Plans" }, icon: Activity },
  { kw: ["risk", "erm", "register", "heatmap"], label: "Enterprise Risk Management", go: { module: "Enterprise Risk", tab: "Overview" }, icon: Shield },
  { kw: ["assess", "workshop", "voting"], label: "Risk Assessment Workshop", go: { module: "Enterprise Risk", tab: "Assessment Workshop" }, icon: Shield },
  { kw: ["kri", "indicator"], label: "KRI Monitoring", go: { module: "Enterprise Risk", tab: "KRI Monitoring" }, icon: Shield },
  { kw: ["asset", "infosec", "information security", "27001", "soa", "cia"], label: "Information Security", go: { module: "Information Security", tab: "Asset Inventory" }, icon: Lock },
  { kw: ["incident", "issue", "breach"], label: "Incidents & Issues", go: { module: "Incidents & Issues" }, icon: AlertTriangle },
  { kw: ["corrective", "action", "ncca", "finding"], label: "Corrective Actions", go: { module: "Corrective Actions" }, icon: Wrench },
  { kw: ["compliance", "clause", "standard", "evidence"], label: "Compliance Mapping", go: { module: "Compliance Mapping" }, icon: BookOpen },
  { kw: ["governance", "org", "structure", "accountability", "who owns"], label: "Governance & Org Structure", go: { module: "Governance" }, icon: Network },
  { kw: ["report", "dashboard", "analytics"], label: "Reports & Analytics", go: { module: "Reports & Analytics" }, icon: BarChart3 },
];

/* ════════════════════════ APP SHELL ════════════════════════ */
export const MODULES: ModuleDef[] = [
  { name: "Home", icon: Target },
  { name: "Dashboard", icon: BarChart3 },
  { name: "My Work", icon: ListChecks },
  { name: "Governance", icon: Network },
  { name: "Enterprise Risk", icon: Shield },
  { name: "Business Continuity", icon: Activity },
  { name: "Information Security", icon: Lock },
  { name: "Relationship Graph", icon: GitBranch },
  { name: "Policies & Procedures", icon: ScrollText },
  { name: "Compliance Mapping", icon: BookOpen },
  { name: "Incidents & Issues", icon: AlertTriangle },
  { name: "Corrective Actions", icon: Wrench },
  { name: "Reports & Analytics", icon: FileText },
  { name: "Learning & Development", icon: GraduationCap },
  { name: "Activity Log", icon: GitBranch },
  { name: "Administration", icon: Settings },
];
/** Menu sections: modules that belong together sit under one title in the side menu. */
export interface NavGroup {
  title: string;
  icon: LucideIcon;
  /** One line shown under the title on hover, saying what the section holds. */
  hint: string;
  items: ModuleName[];
}
export const NAV_GROUPS: NavGroup[] = [
  { title: "Governance & Compliance", icon: Landmark, hint: "Who decides, the rules they set, and the standards those rules are checked against", items: ["Governance", "Policies & Procedures", "Compliance Mapping"] },
  { title: "Resilience", icon: ShieldCheck, hint: "Risk, continuity and information security, and how they link", items: ["Enterprise Risk", "Business Continuity", "Information Security", "Relationship Graph"] },
  { title: "Incidents & Improvement", icon: LifeBuoy, hint: "What went wrong, and the actions that fix it", items: ["Incidents & Issues", "Corrective Actions"] },
];
export const ROLES: Role[] = ["GRC Administrator", "Department Head", "Risk / BCM Champion", "HSE Coordinator", "Normal Staff"];

/* ════════════════════ ACTIVITY / AUDIT TRAIL ════════════════════ */
export const ACTIVITY: ActivityEntry[] = [
  { ts: "2026-06-14T09:12", actor: "Amira Hassan", role: "GRC Director", dept: "GRC", action: "approved", object: "BIA-IT-01", module: "Business Continuity", category: "Approval", detail: "Approved IT Business Impact Analysis v2.1" },
  { ts: "2026-06-14T08:47", actor: "Omar Velasquez", role: "CISO", dept: "Information Technology", action: "updated", object: "SoA A.8.8", module: "Information Security", category: "Configuration", detail: "Marked technical vulnerability management as 'Gap' — evidence expired" },
  { ts: "2026-06-13T17:30", actor: "System", role: "KRI engine", dept: "Quality Assurance", action: "breached", object: "ERM-002", module: "Enterprise Risk", category: "Alert", detail: "Complaint SLA KRI crossed amber threshold — escalation fired" },
  { ts: "2026-06-13T15:05", actor: "Jin Park", role: "IT BCM Champion", dept: "Information Technology", action: "submitted", object: "CA-029", module: "Corrective Actions", category: "Submission", detail: "Middleware patching evidence submitted for review" },
  { ts: "2026-06-13T11:22", actor: "Sara Lin", role: "Finance Champion", dept: "Finance", action: "created", object: "BIA-FIN-01", module: "Business Continuity", category: "Record created", detail: "Initiated Payroll Business Impact Analysis (draft)" },
  { ts: "2026-06-12T16:40", actor: "Lena Kovac", role: "BCM Specialist", dept: "GRC", action: "assessed", object: "ERM-007", module: "Enterprise Risk", category: "Assessment", detail: "Consolidated workshop rating — inherent Significant, residual Active Management" },
  { ts: "2026-06-12T14:18", actor: "Khalid Rahman", role: "Head of Operations", dept: "Operations", action: "accepted", object: "ERM-008", module: "Enterprise Risk", category: "Approval", detail: "Documented risk acceptance with interim workload controls" },
  { ts: "2026-06-12T10:03", actor: "Amira Hassan", role: "GRC Director", dept: "GRC", action: "added", object: "ERM-010", module: "Enterprise Risk", category: "Record created", detail: "Added DR failover risk to enterprise register from BIA-IT-01" },
  { ts: "2026-06-11T16:55", actor: "Omar Velasquez", role: "CISO", dept: "Information Technology", action: "logged", object: "INC-014", module: "Incidents & Issues", category: "Record created", detail: "Phishing incident logged, classified Silver, RCA opened" },
  { ts: "2026-06-11T09:30", actor: "System", role: "Workflow", dept: "Information Technology", action: "escalated", object: "CA-030", module: "Corrective Actions", category: "Alert", detail: "MFA enforcement action overdue — escalated to CISO" },
  { ts: "2026-06-10T13:48", actor: "Noor Aldin", role: "Head of Finance", dept: "Finance", action: "reviewed", object: "ERM-006", module: "Enterprise Risk", category: "Assessment", detail: "Reviewed budget-control risk; requested additional evidence before approval" },
  { ts: "2026-06-10T08:15", actor: "Tariq Nasser", role: "Head of L&A", dept: "Licensing & Accreditation", action: "updated", object: "ERM-004", module: "Enterprise Risk", category: "Treatment", detail: "Treatment in progress — departmental procedures drafting" },
  { ts: "2026-06-09T15:02", actor: "Layla Ahmed", role: "Head of QA", dept: "Quality Assurance", action: "created", object: "CA-026", module: "Corrective Actions", category: "Record created", detail: "Raised corrective action for complaint-handling SLA gap" },
  { ts: "2026-06-09T11:40", actor: "Lena Kovac", role: "BCM Specialist", dept: "GRC", action: "scheduled", object: "BCP-OPS-01", module: "Business Continuity", category: "Exercise", detail: "Scheduled tabletop exercise for Customer Service Delivery" },
  { ts: "2026-05-30T16:20", actor: "Hana Yusuf", role: "Head of HC", dept: "Human Capital", action: "created", object: "BIA-HC-01", module: "Business Continuity", category: "Record created", detail: "Human Capital BIA registered (not started)" },
  { ts: "2026-05-28T10:10", actor: "Omar Velasquez", role: "CISO", dept: "Information Technology", action: "added", object: "AST-04", module: "Information Security", category: "Record created", detail: "Registered new information asset — Primary Data Centre" },
];
