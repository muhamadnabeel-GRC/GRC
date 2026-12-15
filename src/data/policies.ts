/**
 * Sample policy and procedure documents with illustrative suggested risks, so
 * the Policies & Procedures module and Identify a Risk are not empty on first
 * use. These reviews are marked "sample": they were written by hand as demo
 * data, not produced by the AI service.
 *
 * Two of the documents carry a sample approval record and one is an imported
 * document that has not been approved here, so each state of the library can
 * be seen. Their approvals and history lines are labelled "sample record".
 */
import { ORG_WIDE } from "@/lib/policyReview";
import type { PolicyDoc, PolicyDraft, PolicyRiskSuggestion } from "@/types/domain";

const doc = (d: Omit<PolicyDoc, "chars">): PolicyDoc => ({ ...d, chars: d.text.length });

export const POLICY_DOCS: PolicyDoc[] = [
  doc({
    id: "POL-001",
    title: "Supplier Selection and Payment Procedure",
    type: "Procedure",
    dept: "Finance",
    owner: "Head of Finance",
    version: "2.0",
    reviewDate: "2027-01-15",
    added: "2025-01-15",
    approvedBy: "Head of Finance; Amira Hassan, GRC Director",
    approvedOn: "2026-01-15",
    versions: [
      { version: "1.0", date: "2025-01-15", approvedBy: "Head of Finance; Amira Hassan, GRC Director", summary: "First version (sample record)" },
      { version: "2.0", date: "2026-01-15", approvedBy: "Head of Finance; Amira Hassan, GRC Director", summary: "Quotation threshold raised and cover for payment release added (sample record)" },
    ],
    history: [
      { at: "2025-01-15T10:00", by: "Amira Hassan", role: "GRC Director", action: "Version 1.0 approved and published. First version (sample record)", to: "Approved, version 1.0" },
      { at: "2026-01-15T11:20", by: "Amira Hassan", role: "GRC Director", action: "Version 2.0 approved and published. Quotation threshold raised and cover for payment release added (sample record)", from: "Approved, version 1.0", to: "Approved, version 2.0" },
    ],
    text: `1. Purpose
This procedure sets out how the organization selects suppliers and pays them.

2. Selecting a supplier
2.1 Purchases above AED 50,000 require three written quotations. For urgent purchases the requesting department may proceed with one quotation.
2.2 The requesting department evaluates quotations and recommends a supplier.
2.3 New suppliers are added to the supplier list by the Accounts Payable officer on receipt of a trade licence and bank details.

3. Paying a supplier
3.1 Invoices are matched to the purchase order by the Accounts Payable officer, who also prepares the payment batch.
3.2 Payments are released by the Finance Manager. When the Finance Manager is on leave, the Accounts Payable officer may release payments up to AED 100,000.
3.3 Changes to supplier bank details are accepted by email from the supplier.

4. Records
Purchase orders, quotations and invoices are kept for five years.`,
    review: {
      at: "2026-05-04T10:20",
      engine: "sample",
      summary: "Covers how suppliers are chosen, added to the supplier list and paid. It sets a quotation threshold and names who prepares and who releases payments.",
      gaps: ["No one is named as owner of the supplier list.", "\"Urgent\" purchases are not defined, so the one-quotation exception can be used freely.", "No review cycle is stated."],
    },
  }),
  doc({
    id: "POL-002",
    title: "Examination Delivery Procedure",
    type: "Procedure",
    dept: "Operations",
    owner: "Head of Operations",
    version: "1.3",
    reviewDate: "2026-11-30",
    added: "2026-04-18",
    fileName: "Examination Delivery Procedure v1.3.docx",
    importedBy: "Operations Champion, Risk / BCM Champion · Operations",
    importedOn: "2026-04-18",
    versions: [{ version: "1.3", date: "2026-04-18", approvedBy: "Not approved in this system (imported)", summary: "Brought in as an existing document (sample record)" }],
    history: [{ at: "2026-04-18T13:50", by: "Operations Champion", role: "Risk / BCM Champion · Operations", action: "Imported as an existing document (sample record)", to: "Imported: not approved in this system" }],
    text: `1. Scope
This procedure covers the delivery of scheduled examinations at approved test centres.

2. Before the examination
2.1 Examination papers are printed by the contracted print supplier and delivered to test centres two working days before the examination.
2.2 The Examinations Coordinator confirms invigilators for each centre. Invigilators are drawn from the approved invigilator list.
2.3 Candidate lists are exported from the Examination Management System and emailed to centre managers.

3. On the day
3.1 The centre manager checks candidate identity against the candidate list.
3.2 If the Examination Management System is unavailable, the centre manager contacts the Examinations Coordinator by phone for instructions.

4. After the examination
4.1 Completed scripts are couriered to head office within 24 hours.
4.2 Results are released within 10 working days.`,
    review: {
      at: "2026-04-18T14:05",
      engine: "sample",
      summary: "Describes how examinations are prepared, run at test centres and closed out, including printing, invigilation, identity checks and the return of scripts.",
      gaps: ["There is no fallback if the Examinations Coordinator cannot be reached on the day.", "It does not say how examination papers are kept secure between printing and the examination."],
    },
  }),
  doc({
    id: "POL-003",
    title: "Acceptable Use of Information Systems Policy",
    type: "Policy",
    dept: ORG_WIDE,
    owner: "CISO",
    version: "3.1",
    reviewDate: "2027-03-01",
    added: "2026-03-09",
    approvedBy: "Amira Hassan, GRC Director; Risk Committee Chair, Risk Management Committee",
    approvedOn: "2026-03-09",
    versions: [{ version: "3.1", date: "2026-03-09", approvedBy: "Amira Hassan, GRC Director; Risk Committee Chair, Risk Management Committee", summary: "Approved version (sample record)" }],
    history: [{ at: "2026-03-09T09:30", by: "Risk Committee Chair", role: "Risk Management Committee", action: "Version 3.1 approved and published (sample record)", to: "Approved, version 3.1" }],
    text: `1. Policy statement
All staff, contractors and temporary workers must use the organization's information systems responsibly.

2. Accounts and passwords
2.1 Each user is given a personal account. Passwords must not be shared.
2.2 Line managers must tell IT when a member of staff leaves so that the account can be closed.

3. Devices and data
3.1 Organization data may be accessed from personal mobile phones for email.
3.2 Confidential information must not be sent to personal email accounts.
3.3 Removable media may be used where there is a business need.

4. Reporting
Staff must report suspected security incidents to the IT Service Desk.

5. Compliance
Breaches of this policy may lead to disciplinary action.`,
    review: {
      at: "2026-03-09T09:40",
      engine: "sample",
      summary: "Sets the rules everyone must follow when using the organization's systems: personal accounts, handling of confidential information, use of personal phones and removable media, and reporting of incidents.",
      gaps: ["No time limit is given for closing a leaver's account.", "\"Business need\" for removable media is not defined and no approval is required."],
    },
  }),
];

const s = (x: Omit<PolicyRiskSuggestion, "status">): PolicyRiskSuggestion => ({ ...x, status: "new" });

export const POLICY_SUGGESTIONS: PolicyRiskSuggestion[] = [
  s({ id: "SUG-001", docId: "POL-001", dept: "Finance", tier: 2, category: "Compliance - Business Conduct", title: "Payment diverted through a false change of bank details", cause: "supplier bank details being changed on the strength of an email alone", event: "a payment being sent to a fraudster's account", impact: "financial loss that is unlikely to be recovered", source: "Clause 3.3 — bank detail changes accepted by email", why: "Email impersonation of suppliers is one of the most common payment frauds and the procedure has no call-back check." }),
  s({ id: "SUG-002", docId: "POL-001", dept: "Finance", tier: 2, category: "Operational - Process", title: "One person can both prepare and release a payment", cause: "the Accounts Payable officer preparing the batch and also releasing payments when the Finance Manager is on leave", event: "an incorrect or fraudulent payment being released without a second check", impact: "financial loss and an audit finding on segregation of duties", source: "Clauses 3.1 and 3.2", why: "The cover arrangement removes the only independent check on payments up to AED 100,000." }),
  s({ id: "SUG-003", docId: "POL-001", dept: "Finance", tier: 2, category: "Compliance - Regulatory", title: "Competition bypassed by calling a purchase urgent", cause: "\"urgent\" purchases not being defined or approved", event: "large purchases being made on a single quotation", impact: "poor value for money and challenge from auditors", source: "Clause 2.1 — urgent purchases may proceed with one quotation", why: "Without a definition, the exception can become the normal route." }),
  s({ id: "SUG-004", docId: "POL-002", dept: "Operations", tier: 2, category: "Operational - Process", title: "Examination papers arrive late or not at all", cause: "reliance on a single print supplier delivering only two working days before the examination", event: "papers not reaching a test centre in time", impact: "examinations postponed and candidates unable to sit", source: "Clause 2.1", why: "There is no alternative supplier or contingency in the procedure and very little time to recover." }),
  s({ id: "SUG-005", docId: "POL-002", dept: "Operations", tier: 2, category: "Operational - Information Technology", title: "Candidate personal data exposed by email", cause: "candidate lists being exported and emailed to centre managers", event: "a list being sent to the wrong person or left in an unprotected mailbox", impact: "a personal data breach and complaints from candidates", source: "Clause 2.3", why: "Lists contain identity details and are sent outside the Examination Management System's access controls." }),
  s({ id: "SUG-006", docId: "POL-002", dept: "Operations", tier: 2, category: "Operational - Business Continuity", title: "Examination day depends on one person answering the phone", cause: "the only fallback for a system outage being a phone call to the Examinations Coordinator", event: "centres being unable to verify candidates during an outage", impact: "examinations delayed or cancelled across several centres", source: "Clause 3.2", why: "A single contact with no deputy and no written manual process is a single point of failure." }),
  s({ id: "SUG-007", docId: "POL-003", dept: "Information Technology", tier: 2, category: "Operational - Information Technology", title: "Former staff keep access after they leave", cause: "account closure depending on line managers remembering to tell IT, with no time limit", event: "a leaver's account staying active", impact: "unauthorized access to systems and information", source: "Clause 2.2", why: "The policy gives IT no trigger from Human Capital and no deadline." }),
  s({ id: "SUG-008", docId: "POL-003", dept: "Human Capital", tier: 2, category: "Operational - Process", title: "Leavers not notified to IT", cause: "the leaver process not including a step to inform IT", event: "departures being processed without system access being withdrawn", impact: "accounts left open and accountability gaps", source: "Clause 2.2", why: "Human Capital holds the leaver date, yet the policy places the duty on individual line managers." }),
  s({ id: "SUG-009", docId: "POL-003", dept: ORG_WIDE, tier: 1, category: "Operational - Information Technology", title: "Confidential information lost on personal devices or removable media", cause: "organization data being allowed on personal phones and removable media without stated safeguards", event: "a device or memory stick holding confidential information being lost or stolen", impact: "disclosure of confidential information and regulatory exposure", source: "Clauses 3.1 and 3.3", why: "The policy permits both without requiring encryption, approval or remote wipe." }),
];

/* ─────────────────────────── Sample drafts ───────────────────────────
   Three documents at different points of the drafting and approval
   workflow. Written by hand as demo data and marked "sample". */

const sec = (rows: [string, string][]) => rows.map(([heading, body], i) => ({ id: `s${i + 1}`, heading, body }));
const chk = (rows: [string, boolean][]) => rows.map(([text, done], i) => ({ id: `c${i + 1}`, text, done }));

export const POLICY_DRAFTS: PolicyDraft[] = [
  {
    id: "DRF-001",
    title: "Business Continuity Policy",
    type: "Policy",
    dept: ORG_WIDE,
    owner: "BCM Specialist",
    purpose: "Commit the organization to keeping its critical services running through a disruption, and set out who is responsible for plans, exercises and review.",
    standards: ["ISO 22301", "NCEMA 7000"],
    context: "Critical services are examination delivery, licensing and the customer contact centre. Plans are exercised once a year.",
    engine: "sample",
    summary: "States the organization's commitment to continuity of its critical services, the responsibilities at each level, and the yearly cycle of impact analysis, planning, exercising and review.",
    sections: sec([
      ["Purpose", "This policy commits the organization to keeping its critical services running during a disruption and to restoring them within agreed times. It sets out the responsibilities and the yearly cycle that make this possible."],
      ["Scope", "This policy applies to every department, to all staff and contractors, and to the suppliers that critical services depend on.\n\nThe critical services are examination delivery, licensing and the customer contact centre."],
      ["Policy statements", "1. Every department must complete a business impact analysis for its processes at least once a year and after any significant change.\n2. Every critical service must have a business continuity plan with a named owner and an agreed recovery time.\n3. Every plan must be exercised at least once a year, and the lessons recorded and acted on.\n4. Suppliers that a critical service depends on must show that they can keep supplying during a disruption.\n5. Staff must know their role in the plan that covers their work."],
      ["Roles and responsibilities", "- Director General: approves this policy and makes sure it is resourced.\n- BCM Specialist: runs the business continuity programme, supports departments and reports on readiness.\n- Department heads: own the impact analysis and the plans for their services, and take part in exercises.\n- All staff: know what to do in a disruption and report anything that could cause one."],
      ["Activating a plan", "A plan is activated by the head of the affected department or, out of hours, by the duty manager. The Director General is informed within one hour of any activation that affects a critical service."],
      ["Compliance and monitoring", "Readiness is reported to the Risk & Resilience Committee every quarter: impact analyses completed, plans in date, exercises held and actions still open."],
      ["Review", "This policy is reviewed once a year by the BCM Specialist, and sooner after a major disruption or a significant change to the organization."],
    ]),
    checks: chk([
      ["Confirm the list of critical services with the Director General.", true],
      ["Confirm that one hour is the right time for informing the Director General.", true],
    ]),
    references: [
      { standard: "ISO 22301", clause: "5.2 Policy", covers: "Management's commitment and the purpose of the programme are stated." },
      { standard: "ISO 22301", clause: "5.3 Roles, responsibilities and authorities", covers: "Responsibilities are set at each level." },
      { standard: "ISO 22301", clause: "8.2 Business impact analysis and risk assessment", covers: "A yearly impact analysis is required of every department." },
      { standard: "ISO 22301", clause: "8.5 Exercise programme", covers: "Every plan is exercised at least once a year." },
    ],
    version: "1.0",
    reviewDate: "2028-12-01",
    status: "Risk Specialist review",
    requestedBy: "Lena Kovac",
    authors: [{ name: "Lena Kovac" }],
    created: "2026-11-24T09:10",
    updated: "2026-12-02T11:30",
    history: [
      { at: "2026-11-24T09:10", by: "Lena Kovac", role: "BCM Specialist", action: "Requested" },
      { at: "2026-11-24T09:12", by: "Lena Kovac", role: "BCM Specialist", action: "Draft written", note: "Sample draft" },
      { at: "2026-12-02T11:30", by: "Lena Kovac", role: "BCM Specialist", action: "Sent for approval", from: "Drafting", to: "Risk Specialist review" },
    ],
  },
  {
    id: "DRF-002",
    title: "Use of AI Tools Policy",
    type: "Policy",
    dept: "Information Technology",
    owner: "CISO",
    purpose: "Set the rules for using AI tools at work: which tools are allowed, what information must never be entered, who approves new tools, and how AI-produced work is checked before it is relied on.",
    standards: ["ISO/IEC 42001", "ISO 27001"],
    context: "Staff already use public chat assistants for drafting. There is no approved list yet.",
    engine: "sample",
    summary: "Sets out which AI tools staff may use, what must never be entered into them, how new tools are approved and how AI-produced work is checked. Two points still need a decision from the owner.",
    sections: sec([
      ["Purpose", "This policy lets staff benefit from AI tools while protecting the organization's information, its customers and the quality of its decisions."],
      ["Scope", "This policy applies to all staff and contractors, and to any AI tool used for the organization's work, whether provided by the organization or not."],
      ["Definitions", "AI tool: any software that produces text, images, code, summaries or decisions from a prompt or from data, including chat assistants and AI features built into other software.\n\nApproved list: the list of AI tools that staff may use, kept by the Information Technology department."],
      ["Policy statements", "1. Staff must only use AI tools that are on the approved list.\n2. Confidential information, personal data and examination content must not be entered into any AI tool unless the approved list says that tool may hold it.\n3. Anything produced by an AI tool must be checked by a person who understands the subject before it is used or sent outside the organization.\n4. AI tools must not be used to make a decision about a person, such as a licensing or recruitment decision, without a person reviewing and owning that decision.\n5. A request to add a tool to the approved list goes to the CISO, who assesses its security, where data is held and how the supplier uses it. The CISO decides within [10 working days].\n6. Staff must report any suspected leak of information through an AI tool to the IT Service Desk straight away."],
      ["Roles and responsibilities", "- CISO: owns this policy, keeps the approved list and assesses new tools.\n- Department heads: make sure their staff know the approved list and follow this policy.\n- All staff: use only approved tools, protect information and check what the tools produce."],
      ["Compliance and monitoring", "The Information Technology department reviews the use of AI tools [every six months]. Breaches are reported to the CISO and may be handled under the disciplinary procedure."],
      ["Review", "This policy is reviewed once a year by the CISO, and sooner when AI tools or regulations change significantly."],
    ]),
    checks: chk([
      ["Decide how long the CISO has to assess a new tool (suggested: 10 working days).", false],
      ["Decide how often the use of AI tools is reviewed (suggested: every six months).", false],
      ["Confirm that examination content is to be treated like confidential information.", true],
    ]),
    references: [
      { standard: "ISO/IEC 42001", clause: "5.2 AI policy", covers: "The organization's rules for the use of AI are set out and owned." },
      { standard: "ISO/IEC 42001", clause: "A.9 Use of AI systems", covers: "Approved tools, human checking and limits on automated decisions." },
      { standard: "ISO 27001", clause: "A.5.10 Acceptable use of information and other associated assets", covers: "What information may and may not be entered into AI tools." },
      { standard: "ISO 27001", clause: "A.5.34 Privacy and protection of PII", covers: "Personal data is kept out of tools that are not approved to hold it." },
    ],
    version: "1.0",
    reviewDate: "2028-12-01",
    status: "Changes requested",
    requestedBy: "Information Technology Champion",
    authors: [{ name: "Information Technology Champion", role: "Risk / BCM Champion", dept: "Information Technology" }],
    created: "2026-11-30T13:40",
    updated: "2026-12-04T10:05",
    history: [
      { at: "2026-11-30T13:40", by: "Information Technology Champion", role: "Risk / BCM Champion · Information Technology", action: "Requested" },
      { at: "2026-11-30T13:42", by: "Information Technology Champion", role: "Risk / BCM Champion · Information Technology", action: "Draft written", note: "Sample draft" },
      { at: "2026-12-03T09:15", by: "Information Technology Champion", role: "Risk / BCM Champion · Information Technology", action: "Sent for approval", from: "Drafting", to: "Department review" },
      { at: "2026-12-04T10:05", by: "Jin Park", role: "Head of Information Technology", action: "Sent back for changes", from: "Department review", to: "Changes requested", stage: "Department Head", note: "Good start. Please settle the two time frames with the CISO before this goes further, and add a line on AI features built into software we already use." },
    ],
  },
  {
    id: "DRF-003",
    title: "Complaint Handling Procedure",
    type: "Procedure",
    dept: "Quality Assurance",
    owner: "Head of Quality Assurance",
    purpose: "Describe step by step how a complaint is received, recorded, investigated and answered, and how lessons are fed back.",
    standards: ["ISO 9001"],
    context: "Complaints arrive by email, phone and the website form. The target is to answer within 10 working days.",
    engine: "sample",
    summary: "Describes how complaints are received, recorded, investigated and answered within ten working days, and how recurring causes are passed on for corrective action.",
    sections: sec([
      ["Purpose", "This procedure makes sure every complaint is recorded, investigated fairly and answered on time, and that the organization learns from it."],
      ["Scope", "This procedure covers complaints from customers, candidates and providers about any service of the organization. It starts when a complaint is received and ends when the complainant has been answered and the record is closed."],
      ["Roles and responsibilities", "- Complaints Officer: records each complaint, keeps the complainant informed and closes the record.\n- Head of the department concerned: investigates and proposes the answer.\n- Head of QA: owns this procedure, approves answers to serious complaints and reports on trends."],
      ["Steps", "1. The Complaints Officer records the complaint in the complaints register on the day it is received, whatever the channel.\n2. The Complaints Officer acknowledges the complaint to the complainant within two working days.\n3. The Complaints Officer sends the complaint to the head of the department concerned.\n4. The head of department investigates and sends a proposed answer to the Complaints Officer within seven working days.\n5. For a serious complaint, the Head of QA approves the answer before it is sent.\n6. The Complaints Officer answers the complainant within ten working days of receipt and records the outcome.\n7. Every month the Head of QA reviews the register and raises a corrective action for any cause that keeps recurring."],
      ["Records to keep", "- The complaints register, kept by the Complaints Officer.\n- The investigation notes and the answer sent, kept with the register entry for three years."],
      ["Exceptions and escalation", "If an answer cannot be given within ten working days, the Complaints Officer tells the complainant why and when to expect it, and informs the Head of QA."],
      ["Review", "This procedure is reviewed once a year by the Head of QA."],
    ]),
    checks: chk([
      ["Define what counts as a serious complaint.", false],
      ["Confirm that records are kept for three years.", false],
    ]),
    references: [
      { standard: "ISO 9001", clause: "8.2.1 Customer communication", covers: "How customer feedback and complaints are received and handled." },
      { standard: "ISO 9001", clause: "9.1.2 Customer satisfaction", covers: "The monthly review of the register for trends." },
      { standard: "ISO 9001", clause: "10.2 Nonconformity and corrective action", covers: "Recurring causes are passed on for corrective action." },
    ],
    version: "1.0",
    reviewDate: "2027-12-08",
    status: "Drafting",
    requestedBy: "Quality Assurance Champion",
    authors: [{ name: "Quality Assurance Champion", role: "Risk / BCM Champion", dept: "Quality Assurance" }],
    created: "2026-12-08T08:50",
    updated: "2026-12-08T08:52",
    history: [
      { at: "2026-12-08T08:50", by: "Quality Assurance Champion", role: "Risk / BCM Champion · Quality Assurance", action: "Requested" },
      { at: "2026-12-08T08:52", by: "Quality Assurance Champion", role: "Risk / BCM Champion · Quality Assurance", action: "Draft written", note: "Sample draft" },
    ],
  },
];
