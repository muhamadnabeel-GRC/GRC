import { INCIDENT_EVENTS } from "@/data/incidents";
import { isCounted, toLinkedIncident } from "@/lib/incidents";
import type { CorrectiveAction, Incident } from "@/types/domain";

/** Accepted incidents in the short form other modules use; the full records live in the incident portal. */
export const INCIDENTS: Incident[] = INCIDENT_EVENTS.filter(isCounted).map(toLinkedIncident);

export const ACTIONS: CorrectiveAction[] = [
  { id: "CA-031", source: "BCP Test Finding", desc: "Establish alternate workspace agreement for call centre", risk: "ERM-005", owner: "Khalid Rahman", target: "2026-07-10", priority: "High", status: "In Progress", clause: "ISO 22301 · 8.3" },
  { id: "CA-030", source: "Incident RCA", desc: "Enforce MFA on legacy admin paths", risk: "ERM-001", owner: "Omar Velasquez", target: "2026-06-15", priority: "Critical", status: "Overdue", clause: "ISO 27001 · A.8.5" },
  { id: "CA-029", source: "Control Testing", desc: "Patch middleware and validate vulnerability scanning cadence", risk: "ERM-001", owner: "Jin Park", target: "2026-06-30", priority: "Critical", status: "In Progress", clause: "ISO 27001 · A.8.8" },
  { id: "CA-028", source: "Compliance Gap", desc: "Schedule and document 2026 exercise programme", risk: null, owner: "Lena Kovac", target: "2026-06-20", priority: "High", status: "In Progress", clause: "ISO 22301 · 8.5" },
  { id: "CA-027", source: "KRI Breach", desc: "Negotiate secondary vendor for CRM portability", risk: "ERM-007", owner: "Jin Park", target: "2026-08-01", priority: "High", status: "Open", clause: "ISO 27001 · A.5.19" },
  { id: "CA-025", source: "Audit Finding", desc: "Finalize and approve departmental procedures (L&A)", risk: "ERM-004", owner: "Head of L&A", target: "2026-05-30", priority: "Medium", status: "Overdue", clause: "ISO 31000 · 6.5" },
];
