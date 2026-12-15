import { INCIDENT_EVENTS } from "@/data/incidents";
import { isCounted, toLinkedIncident } from "@/lib/incidents";
import type { ChangeEntry, CorrectiveAction, Incident } from "@/types/domain";

/** Accepted incidents in the short form other modules use; the full records live in the incident portal. */
export const INCIDENTS: Incident[] = INCIDENT_EVENTS.filter(isCounted).map(toLinkedIncident);

/** One line of a seeded action's history. */
const h = (at: string, by: string, role: string, action: string, extra: Partial<ChangeEntry> = {}): ChangeEntry => ({ at, by, role, action, ...extra });
const SPECIALIST = ["Amira Hassan", "GRC Director"] as const;
const raised = (at: string, source: string, by: readonly [string, string] = SPECIALIST) => h(at, by[0], by[1], "Raised", { to: "Open", reason: `Source: ${source}` });
const started = (at: string, by: string, role: string) => h(at, by, role, "Work started", { from: "Open", to: "In progress" });

/**
 * Sample corrective actions. None carries a hand-set "Overdue": each has a real status and
 * the screens work out what is overdue from the target date (or the approved extension).
 */
export const ACTIONS: CorrectiveAction[] = [
  {
    id: "CA-031", source: "Exercise or test finding", desc: "Establish alternate workspace agreement for call centre", risk: "ERM-005", owner: "Khalid Rahman", target: "2027-01-29", priority: "High", status: "In progress", clause: "ISO 22301 · 8.3",
    dept: "Operations", note: "The October relocation exercise found no agreed site for call-centre staff.", raisedBy: "Amira Hassan", raisedAt: "2026-10-12T10:00",
    rootCause: "The previous workspace arrangement lapsed when the lease changed and nobody owned its renewal.",
    lastUpdate: { at: "2026-12-03T14:20", by: "Operations Champion", note: "Two sites shortlisted; draft agreement with Legal." },
    history: [
      raised("2026-10-12T10:00", "Exercise or test finding"),
      started("2026-10-20T09:15", "Operations Champion", "Risk / BCM Champion · Operations"),
      h("2026-10-22T11:00", "Operations Champion", "Risk / BCM Champion · Operations", "Root cause recorded", { changes: [{ field: "Root cause", before: "—", after: "The previous workspace arrangement lapsed when the lease changed and nobody owned its renewal." }] }),
      h("2026-12-03T14:20", "Operations Champion", "Risk / BCM Champion · Operations", "Progress updated", { reason: "Two sites shortlisted; draft agreement with Legal." }),
    ],
  },
  {
    id: "CA-030", source: "Incident root cause", desc: "Enforce MFA on legacy admin paths", risk: "ERM-001", owner: "Omar Velasquez", target: "2026-11-30", priority: "Critical", status: "In progress", clause: "ISO 27001 · A.8.5",
    dept: "Information Technology", note: "Raised after the phishing incident: two legacy admin consoles still accept a password alone.", raisedBy: "Amira Hassan", raisedAt: "2026-06-10T09:30",
    rootCause: "Legacy admin consoles were left out of the sign-in policy when it was rolled out.",
    lastUpdate: { at: "2026-11-18T16:00", by: "Information Technology Champion", note: "One of two consoles migrated; the second needs a vendor patch." },
    history: [
      raised("2026-06-10T09:30", "Incident root cause"),
      started("2026-06-15T08:45", "Information Technology Champion", "Risk / BCM Champion · Information Technology"),
      h("2026-06-18T10:10", "Information Technology Champion", "Risk / BCM Champion · Information Technology", "Root cause recorded", { changes: [{ field: "Root cause", before: "—", after: "Legacy admin consoles were left out of the sign-in policy when it was rolled out." }] }),
      h("2026-11-18T16:00", "Information Technology Champion", "Risk / BCM Champion · Information Technology", "Progress updated", { reason: "One of two consoles migrated; the second needs a vendor patch." }),
    ],
  },
  {
    id: "CA-029", source: "Control testing", desc: "Patch middleware and validate vulnerability scanning cadence", risk: "ERM-001", owner: "Jin Park", target: "2026-12-18", priority: "Critical", status: "Awaiting verification", clause: "ISO 27001 · A.8.8",
    dept: "Information Technology", raisedBy: "Amira Hassan", raisedAt: "2026-09-07T11:00",
    rootCause: "Middleware servers were not in the scanner's asset list, so missing patches were never reported.",
    evidence: "Patch report PR-2026-118 and the weekly scan schedule export dated 8 December", evidenceBy: "Information Technology Champion", evidenceAt: "2026-12-09T10:30",
    history: [
      raised("2026-09-07T11:00", "Control testing"),
      started("2026-09-14T09:00", "Information Technology Champion", "Risk / BCM Champion · Information Technology"),
      h("2026-12-09T10:30", "Information Technology Champion", "Risk / BCM Champion · Information Technology", "Closure evidence submitted. Sent to the Risk Specialist to verify", {
        from: "In progress", to: "Awaiting verification",
        changes: [
          { field: "Closure evidence", before: "—", after: "Patch report PR-2026-118 and the weekly scan schedule export dated 8 December" },
          { field: "Root cause", before: "—", after: "Middleware servers were not in the scanner's asset list, so missing patches were never reported." },
        ],
      }),
    ],
  },
  {
    id: "CA-028", source: "Compliance gap", desc: "Schedule and document the 2027 exercise programme", risk: null, owner: "Lena Kovac", target: "2026-10-31", priority: "High", status: "In progress", clause: "ISO 22301 · 8.5",
    dept: "Operations", raisedBy: "Amira Hassan", raisedAt: "2026-08-17T13:00",
    extension: { status: "Approved", newDate: "2027-01-15", reason: "Department exercise dates depend on the examination calendar, published in December.", requestedBy: "Operations Champion", requestedAt: "2026-10-20T10:00", decidedBy: "Amira Hassan", decidedAt: "2026-10-21T09:10", note: "Agreed: the calendar is outside the department's control." },
    history: [
      raised("2026-08-17T13:00", "Compliance gap"),
      started("2026-09-01T09:00", "Operations Champion", "Risk / BCM Champion · Operations"),
      h("2026-10-20T10:00", "Operations Champion", "Risk / BCM Champion · Operations", "Extension requested from the Risk Specialist", { reason: "Department exercise dates depend on the examination calendar, published in December.", changes: [{ field: "Target date", before: "2026-10-31", after: "2027-01-15 (requested)" }] }),
      h("2026-10-21T09:10", "Amira Hassan", "GRC Director", "Extension approved by the Risk Specialist", { reason: "Agreed: the calendar is outside the department's control.", changes: [{ field: "Target date", before: "2026-10-31", after: "2027-01-15 (original 2026-10-31 kept on record)" }] }),
    ],
  },
  {
    id: "CA-027", source: "Indicator breach", desc: "Negotiate secondary vendor for CRM portability", risk: "ERM-007", owner: "Jin Park", target: "2027-02-26", priority: "Medium", status: "Open", clause: "ISO 27001 · A.5.19",
    dept: "Information Technology", raisedBy: "Head of Information Technology", raisedAt: "2026-11-24T15:00",
    history: [raised("2026-11-24T15:00", "Indicator breach", ["Head of Information Technology", "Head of Information Technology"])],
  },
  {
    id: "CA-023", source: "Management review", desc: "Update the call-centre escalation contact list and test it once", risk: "ERM-014", owner: "Operations Champion", target: "2026-12-22", priority: "Medium", status: "Open", clause: "ISO 22301 · 8.4",
    dept: "Operations", raisedBy: "Head of Operations", raisedAt: "2026-12-01T09:30",
    history: [raised("2026-12-01T09:30", "Management review", ["Head of Operations", "Head of Operations"])],
  },
  {
    id: "CA-025", source: "Audit finding", desc: "Finalize and approve departmental procedures (L&A)", risk: "ERM-004", owner: "Head of Licensing & Accreditation", target: "2026-10-30", priority: "Medium", status: "Open", clause: "ISO 31000 · 6.5",
    dept: "Licensing & Accreditation", note: "The internal audit found four procedures in use without approval.", raisedBy: "Amira Hassan", raisedAt: "2026-07-06T10:00",
    extension: { status: "Requested", newDate: "2027-01-31", reason: "Two procedures are waiting for the revised accreditation guidelines.", requestedBy: "Licensing & Accreditation Champion", requestedAt: "2026-12-08T11:40" },
    history: [
      raised("2026-07-06T10:00", "Audit finding"),
      h("2026-12-08T11:40", "Licensing & Accreditation Champion", "Risk / BCM Champion · Licensing & Accreditation", "Extension requested from the Risk Specialist", { reason: "Two procedures are waiting for the revised accreditation guidelines.", changes: [{ field: "Target date", before: "2026-10-30", after: "2027-01-31 (requested)" }] }),
    ],
  },
  {
    id: "CA-024", source: "Audit finding", desc: "Add an independent call-back check to supplier bank-detail changes", risk: "ERM-017", owner: "Finance Champion", target: "2026-09-30", priority: "High", status: "Closed", clause: "ISO 31000 · 6.5",
    dept: "Finance", raisedBy: "Amira Hassan", raisedAt: "2026-06-22T10:00",
    rootCause: "Bank details could be changed on an emailed request with no second check.",
    evidence: "Procedure FIN-PR-07 version 3 and the September call-back log", evidenceBy: "Finance Champion", evidenceAt: "2026-09-21T15:00",
    verification: { by: "Amira Hassan", date: "2026-09-24", note: "Sampled ten September changes: each has a recorded call-back by a second person." },
    history: [
      raised("2026-06-22T10:00", "Audit finding"),
      started("2026-07-01T09:00", "Finance Champion", "Risk / BCM Champion · Finance"),
      h("2026-09-21T15:00", "Finance Champion", "Risk / BCM Champion · Finance", "Closure evidence submitted. Sent to the Risk Specialist to verify", {
        from: "In progress", to: "Awaiting verification",
        changes: [
          { field: "Closure evidence", before: "—", after: "Procedure FIN-PR-07 version 3 and the September call-back log" },
          { field: "Root cause", before: "—", after: "Bank details could be changed on an emailed request with no second check." },
        ],
      }),
      h("2026-09-24T11:20", "Amira Hassan", "GRC Director", "Verified: the action addressed the cause. Closed", { from: "Awaiting verification", to: "Closed", reason: "Sampled ten September changes: each has a recorded call-back by a second person.", changes: [{ field: "Verification date", before: "—", after: "2026-09-24" }] }),
    ],
  },
];
