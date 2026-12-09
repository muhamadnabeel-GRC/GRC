/**
 * Sample policy and procedure documents with illustrative suggested risks, so
 * the Policies & Procedures module and Identify a Risk are not empty on first
 * use. These reviews are marked "sample": they were written by hand as demo
 * data, not produced by the AI service.
 */
import { ORG_WIDE } from "@/lib/policyReview";
import type { PolicyDoc, PolicyRiskSuggestion } from "@/types/domain";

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
    added: "2026-05-04",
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
