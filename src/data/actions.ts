import type { CorrectiveAction, Incident } from "@/types/domain";

export const INCIDENTS: Incident[] = [
  { id: "INC-014", title: "Phishing campaign — 3 credentials compromised", level: 2, type: "Information security incident", dept: "Information Technology", date: "2026-06-02", status: "Open", risk: "ERM-001", bcp: false, rca: true, owner: "Omar Velasquez" },
  { id: "INC-013", title: "CRM vendor outage — 5h service degradation", level: 2, type: "Business continuity disruption", dept: "Operations", date: "2026-05-21", status: "RCA In Progress", risk: "ERM-007", bcp: true, rca: true, owner: "Khalid Rahman" },
  { id: "INC-012", title: "Payment file rejected — recovered same day", level: 1, type: "Rapidly recovered loss", dept: "Finance", date: "2026-05-12", status: "Closed", risk: "ERM-006", bcp: false, rca: false, owner: "Noor Aldin" },
  { id: "INC-011", title: "Near miss — backup job silently failing 9 days", level: 1, type: "Near miss", dept: "Information Technology", date: "2026-04-28", status: "Closed", risk: "ERM-010", bcp: false, rca: true, owner: "Jin Park" },
];

export const ACTIONS: CorrectiveAction[] = [
  { id: "CA-031", source: "BCP Test Finding", desc: "Establish alternate workspace agreement for call centre", risk: "ERM-005", owner: "Khalid Rahman", target: "2026-07-10", priority: "High", status: "In Progress", clause: "ISO 22301 · 8.3" },
  { id: "CA-030", source: "Incident RCA", desc: "Enforce MFA on legacy admin paths", risk: "ERM-001", owner: "Omar Velasquez", target: "2026-06-15", priority: "Critical", status: "Overdue", clause: "ISO 27001 · A.8.5" },
  { id: "CA-029", source: "Control Testing", desc: "Patch middleware and validate vulnerability scanning cadence", risk: "ERM-001", owner: "Jin Park", target: "2026-06-30", priority: "Critical", status: "In Progress", clause: "ISO 27001 · A.8.8" },
  { id: "CA-028", source: "Compliance Gap", desc: "Schedule and document 2026 exercise programme", risk: null, owner: "Lena Kovac", target: "2026-06-20", priority: "High", status: "In Progress", clause: "ISO 22301 · 8.5" },
  { id: "CA-027", source: "KRI Breach", desc: "Negotiate secondary vendor for CRM portability", risk: "ERM-007", owner: "Jin Park", target: "2026-08-01", priority: "High", status: "Open", clause: "ISO 27001 · A.5.19" },
  { id: "CA-025", source: "Audit Finding", desc: "Finalize and approve departmental procedures (L&A)", risk: "ERM-004", owner: "Head of L&A", target: "2026-05-30", priority: "Medium", status: "Overdue", clause: "ISO 31000 · 6.5" },
];
