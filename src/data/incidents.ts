/**
 * Demo incidents for the incident portal. Invented for demonstration: people,
 * places and events are not taken from any real register.
 *
 * Owners use the demo persona names ("Operations Champion", "Head of Finance")
 * so that switching role at the top right lets you act as them.
 */
import { blankIncident, blankInvestigation } from "@/lib/incidents";
import type { HistoryEntry, IncidentAction, IncidentEvent, NotificationRecord, ResponseLevelRecord } from "@/types/incident";

type Seed = Partial<Omit<IncidentEvent, "risk" | "hse" | "investigation">> & {
  risk?: Partial<IncidentEvent["risk"]>;
  hse?: Partial<IncidentEvent["hse"]>;
  investigation?: Partial<IncidentEvent["investigation"]>;
};

const mk = (ref: string | null, s: Seed): IncidentEvent => {
  const base = blankIncident(s.stream ?? "Risk", { name: s.reporter ?? "Alex Morgan", title: "", role: "Normal Staff", dept: s.dept ?? "Operations" }, ref ?? "DRAFT-001", { email: "", mobile: "" });
  return {
    ...base,
    ...s,
    ref,
    reporterEmail: s.reporterEmail ?? `${(s.reporter ?? "Alex Morgan").toLowerCase().replace(/[^a-z]+/g, ".")}@demo-organization.example`,
    reporterMobile: s.reporterMobile ?? "+971 50 000 0000",
    risk: { ...base.risk, ...s.risk },
    hse: { ...base.hse, ...s.hse },
    investigation: { ...blankInvestigation(), ...s.investigation },
  };
};

const h = (at: string, by: string, role: string, action: string, extra: Partial<HistoryEntry> = {}): HistoryEntry => ({ at, by, role, action, ...extra });
/** A notice shown in the portal. Nothing is emailed or sent to a phone. */
const n = (at: string, event: string, to: string): NotificationRecord => ({ at, event, to, channels: ["Portal"], delivery: "Shown in the portal" });
const level = (lvl: ResponseLevelRecord["level"], by: string, at: string, reason = ""): ResponseLevelRecord => ({ level: lvl, reason, by, at });
const act = (a: Partial<IncidentAction> & Pick<IncidentAction, "ref" | "title" | "owner" | "due">): IncidentAction => ({
  type: "Corrective Action", details: "", status: "Open", progress: 0, blocker: "", evidence: "", critical: false, ...a,
});

export const INCIDENT_EVENTS: IncidentEvent[] = [
  mk("INC-020", {
    stream: "Risk", status: "Returned", returnedTo: "reporter", reporter: "Alex Morgan", dept: "Operations", section: "Customer Service", location: "Head office, finance counter",
    title: "Supplier invoice almost paid twice", narrative: "The same supplier invoice arrived by email and by post and both copies were entered for payment. The second was noticed at the approval step.",
    occurred: { at: "2026-12-03T10:15" }, discovered: { at: "2026-12-03T14:40" }, immediateAction: "Second entry cancelled before payment.",
    severity: "Medium", priority: "Normal", submittedAt: "2026-12-03T15:05",
    risk: { outcomeType: "Near Miss", category: "Operational - Process", affectedActivity: "Supplier payments", impact: "A duplicate payment of about AED 18,000 was avoided.", relevance: "Unsure", proposedRisk: "Duplicate supplier payments are not caught before approval" },
    decisionReason: "Please add the invoice number and say which system the two entries were made in, so we can check the duplicate control.",
    history: [
      h("2026-12-03T15:05", "Alex Morgan", "Officer · Operations", "Submitted", { after: "Pending risk verification" }),
      h("2026-12-04T09:20", "Amira Hassan", "GRC Director", "Returned to the reporter for clarification", { before: "Pending risk verification", after: "Returned", reason: "Please add the invoice number and say which system the two entries were made in, so we can check the duplicate control." }),
    ],
    notifications: [n("2026-12-03T15:05", "Report received", "Alex Morgan"), n("2026-12-03T15:05", "Risk concern submitted", "Risk Specialist"), n("2026-12-04T09:20", "Your report was returned for clarification", "Alex Morgan")],
  }),
  mk("INC-019", {
    stream: "HSE", status: "Submitted", reporter: "Mariam Saleh", dept: "Finance", section: "Payroll & Treasury", location: "Head office, 3rd floor east corridor",
    title: "Fire exit blocked by delivery boxes", narrative: "About fifteen boxes of printer paper were left in front of the east fire exit after a delivery. The door cannot be opened fully.",
    occurred: { at: "2026-12-08T08:30" }, discovered: { at: "2026-12-08T08:45" }, immediateAction: "Told the floor warden and moved the two boxes nearest the door.",
    severity: "High", priority: "High", submittedAt: "2026-12-08T09:02",
    hse: { eventType: "Unsafe condition or act" },
    evidence: [{ name: "east-exit-boxes.jpg", sizeKb: 2140, by: "Mariam Saleh", at: "2026-12-08T09:02" }],
    history: [h("2026-12-08T09:02", "Mariam Saleh", "Treasury Officer", "Submitted", { after: "Submitted" })],
    notifications: [n("2026-12-08T09:02", "Report received", "Mariam Saleh"), n("2026-12-08T09:02", "HSE report submitted", "HSE Coordinator")],
  }),
  mk("INC-018", {
    stream: "Risk", status: "Pending risk verification", reporter: "Alex Morgan", dept: "Operations", section: "Examination Delivery", location: "Northern test centre",
    title: "Examination papers delivered to the wrong test centre", narrative: "The courier delivered the morning session papers to the southern centre. They reached the right centre 50 minutes after the planned start.",
    occurred: { at: "2026-12-07T07:10" }, discovered: { at: "2026-12-07T07:55" }, immediateAction: "Session start delayed by one hour; candidates informed on site.",
    urgent: false, severity: "High", priority: "High", submittedAt: "2026-12-07T11:30",
    risk: { outcomeType: "Operational Loss", category: "Operational - Process", affectedActivity: "Examination delivery", impact: "64 candidates started late; two asked to resit.", relevance: "The delivery check at dispatch did not catch the wrong address label.", riskId: "ERM-011", impacts: { financial: "Low", reputational: "High", disruption: "Medium", staff: "Low" }, loss: { kind: "Estimated", value: 6500 } },
    evidence: [{ name: "courier-delivery-note.pdf", sizeKb: 310, by: "Alex Morgan", at: "2026-12-07T11:30" }],
    history: [h("2026-12-07T11:30", "Alex Morgan", "Officer · Operations", "Submitted", { after: "Pending risk verification" })],
    notifications: [n("2026-12-07T11:30", "Report received", "Alex Morgan"), n("2026-12-07T11:30", "Risk concern submitted", "Risk Specialist"), n("2026-12-07T11:30", "For information: a report from your department", "Head of Operations")],
  }),
  mk("INC-017", {
    stream: "Risk", status: "Not accepted", notAcceptedAs: "IT request", reporter: "Sara Lin", dept: "Finance", section: "Payroll & Treasury", location: "Head office, 3rd floor",
    title: "Laptop will not connect to the floor printer", narrative: "Since Monday my laptop cannot find the printer on the third floor.",
    occurred: { at: "2026-11-30T09:00" }, discovered: { at: "2026-11-30T09:00" }, immediateAction: "None",
    severity: "Low", priority: "Low", submittedAt: "2026-11-30T09:20",
    risk: { outcomeType: "Unsure", category: "Unsure", affectedActivity: "Printing", impact: "Cannot print payroll reports locally.", relevance: "Unsure", proposedRisk: "Printing unavailable" },
    decisionReason: "This is a routine IT request, not a risk incident. Please raise it with the IT service desk.",
    history: [
      h("2026-11-30T09:20", "Sara Lin", "Risk Champion · Finance", "Submitted", { after: "Pending risk verification" }),
      h("2026-11-30T11:05", "Amira Hassan", "GRC Director", "Not accepted (IT request)", { before: "Pending risk verification", after: "Not accepted", reason: "This is a routine IT request, not a risk incident. Please raise it with the IT service desk." }),
    ],
    notifications: [n("2026-11-30T11:05", "Not accepted: this is an IT request. Please raise it with the IT service desk", "Sara Lin")],
  }),
  mk("INC-016", {
    stream: "HSE", status: "Investigation and actions", reporter: "Hana Yusuf", dept: "Operations", section: "Facilities & Logistics", location: "Archive room, 2nd floor",
    title: "Hand cut on a broken storage shelf", narrative: "A metal shelf bracket had snapped and left a sharp edge. A colleague cut a hand while lifting an archive box from it.",
    occurred: { at: "2026-11-24T13:20" }, discovered: { at: "2026-11-24T13:20" }, immediateAction: "First aid given on site; the shelf was taped off.",
    severity: "Medium", priority: "High", submittedAt: "2026-11-24T14:00",
    hse: { eventType: "Incident or accident", personsAffected: "Yes", injurySummary: "Cut to the left palm, about 3 cm. Cleaned and dressed; no stitches needed.", firstAid: "Treated by the floor first-aider; the colleague returned to work the same day.", propertyDamage: "One shelf unit to be replaced.", environmentalImpact: "" },
    evidence: [{ name: "broken-bracket.jpg", sizeKb: 1820, by: "Hana Yusuf", at: "2026-11-24T14:00" }, { name: "first-aid-record.pdf", sizeKb: 140, by: "Rana Saeed", at: "2026-11-25T09:10", restricted: true }],
    owner: "Operations Champion", ackDue: "2026-11-24T19:30", acknowledgedAt: "2026-11-24T16:10",
    responseLevel: level(1, "Rana Saeed", "2026-11-24T15:30"),
    investigation: { findings: "The bracket failed where it had been bent during an earlier move. Shelves in the archive have not been inspected since installation.", rootCause: "No routine inspection of storage shelving.", by: "Operations Champion", at: "2026-11-27T10:00" },
    actions: [
      act({ ref: "INC-016-A1", title: "Replace the damaged shelf unit", owner: "Operations Champion", due: "2026-12-05", status: "In progress", progress: 60, critical: true }),
      act({ ref: "INC-016-A2", type: "Preventive Action", title: "Inspect all archive shelving every six months", owner: "Head of Operations", due: "2027-01-31", status: "Open" }),
    ],
    riskReview: { requestedBy: "Rana Saeed", requestedAt: "2026-11-27T11:30", reason: "Third storage-related injury this year: this may point to a wider facilities risk.", status: "Requested", riskId: null, outcome: "" },
    history: [
      h("2026-11-24T14:00", "Hana Yusuf", "Head of Human Capital", "Submitted", { after: "Submitted" }),
      h("2026-11-24T15:30", "Rana Saeed", "HSE Coordinator", "Triaged and assigned", { before: "Submitted", after: "Assigned to Operations Champion", changes: [{ field: "Response priority", before: "Normal", after: "High" }, { field: "Response level", before: "Not set", after: "Level 1" }] }),
      h("2026-11-24T16:10", "Operations Champion", "Risk / BCM Champion · Operations", "Assignment acknowledged", { before: "HSE triage", after: "Assigned and acknowledged", changes: [{ field: "Acknowledgement", before: "Due by 2026-11-24 19:30", after: "In time" }] }),
      h("2026-11-27T10:00", "Operations Champion", "Risk / BCM Champion · Operations", "Investigation findings saved"),
      h("2026-11-27T11:30", "Rana Saeed", "HSE Coordinator", "Linked risk review requested (same reference, no second incident)", { reason: "Third storage-related injury this year: this may point to a wider facilities risk." }),
    ],
    notifications: [
      n("2026-11-24T14:00", "HSE report submitted", "HSE Coordinator"),
      n("2026-11-24T15:30", "Case assigned to you", "Operations Champion"),
      n("2026-11-27T11:30", "Risk review requested for an HSE event", "Risk Specialist"),
    ],
    comments: [{ at: "2026-11-26T09:00", by: "Operations Champion", text: "Supplier can deliver the replacement unit on 4 December.", restricted: false }],
  }),
  mk("INC-015", {
    stream: "HSE", status: "Closed", reporter: "Layla Ahmed", dept: "Quality Assurance", section: "Internal Quality Audit", location: "Main entrance lobby",
    title: "Wet floor at the main entrance: visitor nearly slipped", narrative: "The floor had just been mopped and there was no warning sign. A visitor slipped but kept their balance.",
    occurred: { at: "2026-10-19T08:10" }, discovered: { at: "2026-10-19T08:10" }, immediateAction: "Asked the cleaner to put out a sign straight away.",
    severity: "Low", priority: "Normal", submittedAt: "2026-10-19T08:40",
    hse: { eventType: "Near miss" },
    owner: "Operations Champion", ackDue: "2026-10-20T10:00", acknowledgedAt: "2026-10-19T11:00",
    responseLevel: level(1, "Rana Saeed", "2026-10-19T10:00"),
    investigation: { findings: "The contractor's morning shift had no warning signs on the trolley.", rootCause: "Signs were not part of the cleaning trolley checklist.", lessons: "Near misses reported early are cheap to fix: one checklist line removed the hazard.", by: "Operations Champion", at: "2026-10-22T12:00" },
    actions: [act({ ref: "INC-015-A1", title: "Add warning signs to the cleaning trolley checklist", owner: "Operations Champion", due: "2026-10-30", status: "Completed with evidence", progress: 100, evidence: "Updated checklist signed by the contractor on 27 October." })],
    history: [
      h("2026-10-19T08:40", "Layla Ahmed", "Head of QA", "Submitted", { after: "Submitted" }),
      h("2026-10-19T10:00", "Rana Saeed", "HSE Coordinator", "Triaged and assigned", { before: "Submitted", after: "Assigned to Operations Champion" }),
      h("2026-10-28T09:00", "Operations Champion", "Risk / BCM Champion · Operations", "Sent for HSE review", { before: "Investigation and actions", after: "HSE review" }),
      h("2026-10-29T14:15", "Rana Saeed", "HSE Coordinator", "Evidence verified and case closed", { before: "HSE review", after: "Closed" }),
    ],
    notifications: [n("2026-10-29T14:15", "Case closed", "Layla Ahmed")],
  }),
  mk("INC-014", {
    stream: "Risk", status: "Closure requested", reporter: "Omar Velasquez", dept: "Information Technology", section: "Information Security", location: "Head office",
    title: "Phishing campaign: three staff sign-ins compromised", narrative: "A targeted email imitating the HR portal collected three staff passwords. Two accounts were used to send further phishing emails internally.",
    occurred: { at: "2026-06-02T08:50" }, discovered: { at: "2026-06-02T10:30" }, immediateAction: "Passwords reset, sessions revoked and the sender domain blocked.",
    urgent: true, severity: "High", priority: "Immediate", submittedAt: "2026-06-02T11:00",
    risk: { outcomeType: "Operational Loss", category: "Operational - Information Technology", affectedActivity: "Email and staff accounts", impact: "Three accounts compromised for about 100 minutes; no evidence of data leaving the organisation.", relevance: "Sign-in on two older administration routes does not ask for a second factor.", riskId: "ERM-001", itCase: "SD-48213", impacts: { financial: "Low", reputational: "Medium", disruption: "Medium", staff: "Low" }, loss: { kind: "Unknown" } },
    owner: "Information Technology Champion", ackDue: "2026-06-02T12:30", acknowledgedAt: "2026-06-02T11:40",
    responseLevel: level(2, "Amira Hassan", "2026-06-02T11:20", "Staff accounts were being used to send further phishing emails: the account lock-down part of the continuity plan was started."),
    rcaDue: "2026-06-11", rca: { status: "Approved", sentBy: "Information Technology Champion", sentAt: "2026-12-01T16:02", decidedBy: "Amira Hassan", decidedAt: "2026-12-01T16:08" },
    investigation: { findings: "No data was taken. The two accounts used for onward emails were contained within the first hour.", controlFindings: "Multi-factor sign-in is not enforced on legacy administration routes; phishing awareness training was 11 months old.", rootCause: "Legacy sign-in routes bypass multi-factor authentication.", lessons: "Close legacy routes before the next awareness cycle, and rehearse the account lock-down runbook.", riskReviewOutcome: "ERM-001 stays at its current rating; the legacy-route weakness is recorded against its controls.", by: "Information Technology Champion", at: "2026-12-01T16:00" },
    actions: [
      act({ ref: "INC-014-A1", title: "Reset passwords and revoke sessions for affected staff", owner: "Information Technology Champion", due: "2026-06-03", status: "Completed with evidence", progress: 100, evidence: "Identity service audit log, 2 June." }),
      act({ ref: "INC-014-A2", type: "Preventive Action", title: "Run a phishing awareness refresher for all staff", owner: "Head of Information Technology", due: "2027-02-15", status: "In progress", progress: 40 }),
    ],
    history: [
      h("2026-06-02T11:00", "Omar Velasquez", "CISO", "Submitted", { after: "Pending risk verification" }),
      h("2026-06-02T11:20", "Amira Hassan", "GRC Director", "Verified as a risk incident and assigned", { before: "Pending risk verification", after: "Assigned to Information Technology Champion", reason: "Level 2: Staff accounts were being used to send further phishing emails: the account lock-down part of the continuity plan was started.", changes: [{ field: "Response level", before: "Not set", after: "Level 2" }] }),
      h("2026-06-02T11:40", "Information Technology Champion", "Risk / BCM Champion · Information Technology", "Assignment acknowledged", { before: "Verified and assigned", after: "In progress" }),
      h("2026-12-01T16:02", "Information Technology Champion", "Risk / BCM Champion · Information Technology", "Incident report and root cause sent for review", { before: "Not sent", after: "Sent", changes: [{ field: "Report due", before: "2026-06-11", after: "Sent late, on 2026-12-01" }] }),
      h("2026-12-01T16:08", "Amira Hassan", "GRC Director", "Incident report and root cause approved", { before: "Sent", after: "Approved" }),
      h("2026-12-01T16:10", "Information Technology Champion", "Risk / BCM Champion · Information Technology", "Closure requested", { before: "In progress", after: "Closure requested" }),
    ],
    notifications: [n("2026-06-02T11:00", "Urgent: Risk concern submitted", "Risk Specialist"), n("2026-12-01T16:10", "Closure requested", "Head of Information Technology")],
  }),
  mk("INC-013", {
    stream: "Risk", status: "In progress", reporter: "Khalid Rahman", dept: "Operations", section: "Customer Service", location: "Contact centre",
    title: "CRM vendor outage: five hours of degraded service", narrative: "The customer relationship system was unavailable from mid-morning. Agents worked from paper forms and calls took about twice as long.",
    occurred: { at: "2026-05-21T10:05" }, discovered: { at: "2026-05-21T10:10" }, immediateAction: "Switched to the manual call log and posted a service notice.",
    severity: "High", priority: "High", submittedAt: "2026-05-21T10:40",
    risk: { outcomeType: "Operational Loss", category: "Operational - Business Continuity", affectedActivity: "Customer service", impact: "About 420 calls handled manually; 37 abandoned.", relevance: "The service depends on one vendor with no agreed fallback.", riskId: "ERM-007", impacts: { financial: "Low", reputational: "Medium", disruption: "High", staff: "Medium" }, loss: { kind: "Estimated", value: 22000 }, recovery: { kind: "Known", value: 9000 } },
    owner: "Operations Champion", ackDue: "2026-05-21T15:00", acknowledgedAt: "2026-05-21T11:30",
    responseLevel: level(2, "Amira Hassan", "2026-05-21T11:00", "The contact centre switched to its manual call-handling fallback."), rcaDue: "2026-06-01",
    investigation: { findings: "The vendor's regional data centre lost network connectivity. Service credits of AED 9,000 were recovered.", controlFindings: "The contract has no recovery-time commitment and the manual fallback had never been rehearsed.", by: "Operations Champion", at: "2026-06-10T09:00" },
    actions: [
      act({ ref: "INC-013-A1", title: "Agree a recovery-time commitment with the vendor", owner: "Head of Operations", due: "2026-09-30", status: "In progress", progress: 50, critical: true }),
      act({ ref: "INC-013-A2", title: "Rehearse the manual call-handling fallback", owner: "Operations Champion", due: "2026-08-15", status: "Open", progress: 0 }),
    ],
    history: [
      h("2026-05-21T10:40", "Khalid Rahman", "Head of Operations", "Submitted", { after: "Pending risk verification" }),
      h("2026-05-21T11:00", "Amira Hassan", "GRC Director", "Verified as a risk incident and assigned", { before: "Pending risk verification", after: "Assigned to Operations Champion", reason: "Level 2: The contact centre switched to its manual call-handling fallback.", changes: [{ field: "Response level", before: "Not set", after: "Level 2" }] }),
      h("2026-05-21T11:30", "Operations Champion", "Risk / BCM Champion · Operations", "Assignment acknowledged", { before: "Verified and assigned", after: "In progress" }),
    ],
  }),
  mk("INC-012", {
    stream: "Risk", status: "Closed", reporter: "Noor Aldin", dept: "Finance", section: "Payroll & Treasury", location: "Head office",
    title: "Payment file rejected by the bank and recovered the same day", narrative: "The monthly supplier payment file was rejected because of a format change at the bank. It was corrected and accepted before the cut-off.",
    occurred: { at: "2026-05-12T09:30" }, discovered: { at: "2026-05-12T09:45" }, immediateAction: "File regenerated in the new format and resubmitted.",
    severity: "Low", priority: "Normal", submittedAt: "2026-05-12T10:15",
    risk: { outcomeType: "Rapidly Recovered Loss", category: "Financial - Liquidity", affectedActivity: "Supplier payments", impact: "No supplier was paid late.", relevance: "Bank format changes are not tracked by anyone.", riskId: "ERM-006", impacts: { financial: "Very Low", reputational: "Not Applicable", disruption: "Low", staff: "Not Applicable" }, loss: { kind: "Known", value: 0 } },
    owner: "Finance Champion", ackDue: "2026-05-13T10:30", acknowledgedAt: "2026-05-12T10:50",
    responseLevel: level(1, "Amira Hassan", "2026-05-12T10:30"),
    rcaDue: "2026-05-21", rca: { status: "Approved", sentBy: "Finance Champion", sentAt: "2026-05-14T11:05", decidedBy: "Amira Hassan", decidedAt: "2026-05-15T09:30" },
    investigation: { findings: "No loss.", controlFindings: "The bank's change notice went to a mailbox nobody reads.", rootCause: "No owner for bank technical notices.", lessons: "Route bank notices to the treasury team mailbox.", riskReviewOutcome: "No change to the risk rating.", by: "Finance Champion", at: "2026-05-14T11:00" },
    actions: [act({ ref: "INC-012-A1", title: "Redirect bank technical notices to the treasury mailbox", owner: "Finance Champion", due: "2026-05-20", status: "Completed with evidence", progress: 100, evidence: "Bank confirmation of the new contact, 18 May." })],
    history: [h("2026-05-12T10:15", "Noor Aldin", "Head of Finance", "Submitted", { after: "Pending risk verification" }), h("2026-05-22T09:00", "Amira Hassan", "GRC Director", "Verified and closed", { before: "Head approved", after: "Closed" })],
  }),
  mk("INC-011", {
    stream: "Risk", status: "Closed", reporter: "Jin Park", dept: "Information Technology", section: "Infrastructure & Operations", location: "Primary data centre",
    title: "Backup job failed silently for nine days", narrative: "The nightly backup of the file servers reported success but wrote empty archives. It was found during a routine restore test.",
    occurred: { at: "2026-04-19T01:00" }, discovered: { at: "2026-04-28T14:00" }, immediateAction: "Full backup run by hand and verified.",
    severity: "Medium", priority: "High", submittedAt: "2026-04-28T15:10",
    risk: { outcomeType: "Near Miss", category: "Operational - Information Technology", affectedActivity: "File server backup", impact: "Nine days without a usable backup; nothing was lost.", relevance: "Backup success is judged from the job status, not from a test restore.", riskId: "ERM-010", itCase: "SD-47102", impacts: { financial: "Not Applicable", reputational: "Not Applicable", disruption: "Low", staff: "Not Applicable" }, loss: { kind: "Known", value: 0 } },
    owner: "Information Technology Champion", ackDue: "2026-04-28T19:30", acknowledgedAt: "2026-04-28T15:40",
    responseLevel: level(1, "Amira Hassan", "2026-04-28T15:30"),
    rcaDue: "2026-05-07", rca: { status: "Approved", sentBy: "Information Technology Champion", sentAt: "2026-05-05T10:10", decidedBy: "Amira Hassan", decidedAt: "2026-05-06T09:00" },
    investigation: { findings: "No data was lost.", controlFindings: "Monitoring checked that the job ran, not that the archive could be read.", rootCause: "A storage credential expired and the job did not treat it as an error.", lessons: "A backup is only proven by a restore.", riskReviewOutcome: "Control weakness recorded against ERM-010.", by: "Information Technology Champion", at: "2026-05-05T10:00" },
    actions: [
      act({ ref: "INC-011-A1", title: "Add a weekly automated test restore", owner: "Information Technology Champion", due: "2026-05-30", status: "Completed with evidence", progress: 100, evidence: "Restore report, week 22." }),
      act({ ref: "INC-011-A2", type: "Preventive Action", title: "Alert when a backup archive is much smaller than the one before", owner: "Head of Information Technology", due: "2027-01-31", status: "In progress", progress: 30 }),
    ],
    history: [
      h("2026-04-28T15:10", "Jin Park", "BCM Champion · IT", "Submitted", { after: "Pending risk verification" }),
      h("2026-06-03T10:00", "Amira Hassan", "GRC Director", "Verified and closed with 1 follow-up action open", { before: "Head approved", after: "Closed", changes: [{ field: "Follow-up INC-011-A2", before: "In progress", after: "Stays open with Head of Information Technology, due 2027-01-31" }] }),
    ],
  }),
  mk(null, {
    id: "DRAFT-001", stream: "HSE", status: "Draft", reporter: "Alex Morgan", dept: "Operations", location: "Meeting room 2B",
    title: "Loose cable across the doorway", narrative: "", occurred: { at: "2026-12-09T15:00" }, discovered: { at: "" },
    hse: { eventType: "Hazard observation" },
  }),
];
