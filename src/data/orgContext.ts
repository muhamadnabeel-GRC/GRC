/**
 * Sample context of the organization the demonstration opens with.
 *
 * The wording is invented for the demonstration organization (an examinations,
 * qualifications and licensing body). It is not taken from any real document.
 */
import type { ContextContent, OrgContextRecord } from "@/lib/orgContext";
import type { ChangeEntry } from "@/types/domain";

const sample = (at: string, by: string, role: string, action: string, extra: Partial<ChangeEntry> = {}): ChangeEntry => ({ at, by, role, action: `${action} (sample record)`, ...extra });

const CONTENT: ContextContent = {
  mandate:
    "The organization sets and safeguards national standards for qualifications. It runs examinations, issues certificates, and licenses and accredits the training providers that prepare candidates for them.",
  activities: [
    "Develop and maintain qualification standards",
    "Run national examinations and issue results",
    "License and accredit training providers",
    "Issue and verify certificates",
    "Handle customer enquiries and complaints",
  ],
  services: ["Examination registration and sittings", "Results and certificate services", "Provider licensing and renewal", "Certificate verification for employers", "Customer contact centre"],
  locations: ["Head office", "Customer service centre", "Primary data centre and recovery site"],
  departments: ["Operations", "Finance", "Information Technology", "Human Capital", "Quality Assurance", "Licensing & Accreditation", "Legal"],
  people: "All employees, and contracted staff who work on the organization's premises or systems.",
  exclusions: [
    { id: "EX-01", what: "Licensed training providers' own operations", why: "They are separate legal entities. The organization oversees them through licence conditions and inspection, not through its own management system." },
    { id: "EX-02", what: "Hired examination venues", why: "Venues are used under short-term hire. The organization controls its own activity there, not the venue's facilities." },
    { id: "EX-03", what: "Suppliers' premises and staff", why: "Suppliers are managed through contracts and service levels. Their sites and people stay under their own management systems." },
    { id: "EX-04", what: "Cloud applications hosted by third parties", why: "The provider runs the platform. The organization's use of it, the data placed in it and the access to it remain in scope." },
  ],
  parties: [
    { id: "IP-01", side: "Internal", name: "Board and senior management", needs: ["Objectives delivered within the approved risk appetite", "Timely, honest reporting of risks and incidents", "Compliance with the law and the mandate"] },
    { id: "IP-02", side: "Internal", name: "Employees", needs: ["A safe place to work", "Clear roles, training and guidance", "Their personal information kept confidential"] },
    { id: "IP-03", side: "External", name: "Candidates and certificate holders", needs: ["Examinations held on the published dates", "Accurate results and certificates", "Personal data protected", "Prompt answers to enquiries and complaints"] },
    { id: "IP-04", side: "External", name: "Licensed training providers", needs: ["Fair and consistent licensing decisions", "Renewals processed before expiry", "Clear, stable requirements"] },
    { id: "IP-05", side: "External", name: "Government and regulators", needs: ["Compliance with laws and national standards", "Continuity of essential services", "Prompt reporting of significant incidents"] },
    { id: "IP-06", side: "External", name: "Suppliers and service partners", needs: ["Clear requirements and service levels", "Payment on time", "Named contacts during a disruption"] },
    { id: "IP-07", side: "External", name: "Employers and the public", needs: ["Certificates they can trust and verify", "Open information about standards and decisions"] },
  ],
  issues: [
    { id: "IS-01", side: "Internal", theme: "People and skills", text: "Critical processes depend on a small number of experienced people, with little succession cover.", systems: ["ERM", "BCMS"] },
    { id: "IS-02", side: "Internal", theme: "Technology and data", text: "Core services run on ageing applications that are hard to change and to recover.", systems: ["ERM", "BCMS", "ISMS"] },
    { id: "IS-03", side: "Internal", theme: "Strategy and governance", text: "Several policies and procedures are still in draft or overdue for review.", systems: ["ERM", "ISMS"] },
    { id: "IS-04", side: "Internal", theme: "Technology and data", text: "Staff are starting to use AI tools for everyday work before guidance is in place.", systems: ["ERM", "ISMS"] },
    { id: "IS-05", side: "Internal", theme: "Finance and resources", text: "The transformation programme competes with day-to-day work for budget and people.", systems: ["ERM"] },
    { id: "IS-06", side: "External", theme: "Technology and data", text: "Cyber attacks on public bodies are growing in number and sophistication.", systems: ["ERM", "BCMS", "ISMS"] },
    { id: "IS-07", side: "External", theme: "Suppliers and partners", text: "A few suppliers provide services that cannot be replaced quickly: printing and delivery of examination papers, and hosting of critical applications.", systems: ["ERM", "BCMS", "ISMS"] },
    { id: "IS-08", side: "External", theme: "Legal and regulatory", text: "Qualification regulations and data protection law change often, at short notice.", systems: ["ERM", "ISMS"] },
    { id: "IS-09", side: "External", theme: "Customers and reputation", text: "Demand peaks sharply around registration and results days, and service failures are quickly public.", systems: ["ERM", "BCMS"] },
    { id: "IS-10", side: "External", theme: "Premises and environment", text: "Severe weather or a local emergency can close examination venues or the head office at short notice.", systems: ["BCMS"] },
    { id: "IS-11", side: "External", theme: "Strategy and governance", text: "National priorities for skills and employment may change the organization's mandate.", systems: ["ERM"] },
    { id: "IS-12", side: "Internal", theme: "Premises and environment", text: "The head office lease ends within three years.", systems: ["ERM"] },
  ],
  requirements: [
    { id: "RQ-01", kind: "Law", name: "Founding decree and mandate", applies: "Sets what the organization must deliver and to whom it answers.", owner: "Legal" },
    { id: "RQ-02", kind: "Law", name: "Personal data protection law", applies: "Candidate, employee and provider records, wherever they are held.", owner: "Information Technology" },
    { id: "RQ-03", kind: "Regulation", name: "National qualifications regulations", applies: "How qualifications are set, examined and certified.", owner: "Quality Assurance" },
    { id: "RQ-04", kind: "Regulation", name: "Government information security regulation", applies: "Systems and information of public bodies.", owner: "Information Technology" },
    { id: "RQ-05", kind: "Regulation", name: "Public procurement and financial regulations", applies: "Contracts, payments and the annual accounts.", owner: "Finance" },
    { id: "RQ-06", kind: "Law", name: "Labour law and workplace health and safety regulations", applies: "All employees and everyone working on the premises.", owner: "Human Capital" },
    { id: "RQ-07", kind: "Standard", name: "ISO 31000:2018", applies: "The risk management framework and process.", owner: "Risk Specialist" },
    { id: "RQ-08", kind: "Standard", name: "ISO 22301:2019 and NCEMA 7000:2021", applies: "The business continuity management system.", owner: "Risk Specialist" },
    { id: "RQ-09", kind: "Standard", name: "ISO/IEC 27001:2022", applies: "The information security management system.", owner: "Information Technology" },
    { id: "RQ-10", kind: "Contract", name: "Service level agreements with critical suppliers", applies: "Hosting, examination printing and delivery, venue hire.", owner: "Operations" },
  ],
  riskAttitude:
    "The organization takes a cautious view of risk. It accepts measured risk to improve its services, and has no appetite for breaches of the law, harm to people, or loss of trust in its examinations and certificates.",
  sourceRef: "Context of the Organization, document GRC-CTX-01",
};

/** The context as the demonstration opens: version 1 approved, with its two-yearly review coming up. */
export const sampleOrgContext = (): OrgContextRecord => ({
  status: "Approved",
  version: 1,
  content: CONTENT,
  versions: [{ version: 1, approvedAt: "2025-02-10", approvedBy: "Risk Committee Chair", reviewDue: "2027-02-10", reason: "First issue", content: CONTENT }],
  links: {
    "IS-01": ["ERM-005", "ERM-008"],
    "IS-02": ["ERM-010", "ERM-021", "ERM-024"],
    "IS-03": ["ERM-004"],
    "IS-04": ["ERM-022", "ERM-023", "ERM-029"],
    "IS-05": ["ERM-006", "ERM-040"],
    "IS-06": ["ERM-001"],
    "IS-07": ["ERM-007", "ERM-011"],
    "IS-08": ["ERM-009"],
    "IS-09": ["ERM-014", "ERM-039"],
    "IS-10": ["ERM-013"],
  },
  noRisk: { "IS-11": "Watched through the strategy review. No risk is raised until a change to the mandate is proposed." },
  history: [
    sample("2025-01-20T10:00", "Amira Hassan", "GRC Director", "Version 1 drafted"),
    sample("2025-01-28T14:30", "Amira Hassan", "GRC Director", "Version 1 sent to the Risk Committee for approval", { from: "Draft", to: "With Risk Committee" }),
    sample("2025-02-10T11:15", "Risk Committee Chair", "Risk Management Committee", "Version 1 approved. Next review due 2027-02-10", { from: "With Risk Committee", to: "Approved" }),
    sample("2026-03-04T09:40", "Amira Hassan", "GRC Director", "Issue IS-11 recorded as needing no risk", { reason: "Watched through the strategy review. No risk is raised until a change to the mandate is proposed." }),
  ],
});
