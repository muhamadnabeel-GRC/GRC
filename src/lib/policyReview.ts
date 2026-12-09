/**
 * Policies & procedures → suggested risks.
 *
 * The real review is done by the AI service (see /api/ai/policy-risks). When
 * that service is not connected, `basicReview` gives a clearly-labelled
 * keyword scan so the feature still does something useful.
 */
import { RISK_CATEGORIES, type RiskCategory } from "@/lib/riskTaxonomy";
import type { RiskTier } from "@/types/domain";

export { RISK_CATEGORIES };
export type { RiskCategory };

/** Department value for a document that applies to everyone. */
export const ORG_WIDE = "Organization-wide";

/** Roughly 30,000 words: plenty for a policy, and keeps one review affordable. */
export const MAX_DOC_CHARS = 120_000;
/** What we keep in the browser so a document can be reviewed again later. */
export const MAX_STORED_CHARS = 60_000;

export interface ReviewRisk {
  title: string;
  cause: string;
  event: string;
  impact: string;
  category: string;
  tier: RiskTier;
  /** Owning department, or ORG_WIDE. */
  dept: string;
  /** Where in the document this comes from. */
  source: string;
  why: string;
}

export interface PolicyReviewResult {
  summary: string;
  /** Weaknesses in the document itself (no owner, no review cycle, …). */
  gaps: string[];
  risks: ReviewRisk[];
}

export interface ReviewInput {
  title: string;
  type: string;
  dept: string;
  text: string;
}

export const riskStatement = (r: Pick<ReviewRisk, "cause" | "event" | "impact">) => `Because of ${r.cause}, ${r.event} may occur, resulting in ${r.impact}.`;

interface Rule {
  topic: string;
  re: RegExp;
  category: RiskCategory;
  title: string;
  cause: string;
  event: string;
  impact: string;
}

const RULES: Rule[] = [
  { topic: "access and passwords", re: /\b(password|access rights?|access control|authenticat\w*|user accounts?|privileged?)\b/gi, category: "Operational - Information Technology", title: "Unauthorized access to systems or information", cause: "access rules not being applied consistently (shared accounts, leavers not removed, weak passwords)", event: "someone gaining access they should not have", impact: "exposure or alteration of sensitive information" },
  { topic: "backup and recovery", re: /\b(back-?ups?|restor\w+|recovery|disaster)\b/gi, category: "Operational - Business Continuity", title: "Data or service cannot be recovered when needed", cause: "backups or recovery steps not being tested as the document requires", event: "a failed restore after an outage or data loss", impact: "prolonged disruption of services and permanent loss of records" },
  { topic: "suppliers and outsourcing", re: /\b(suppliers?|vendors?|third[- ]part(y|ies)|outsourc\w+|contractors?|service providers?)\b/gi, category: "Strategic - Stakeholders", title: "Supplier fails to deliver what the organization depends on", cause: "reliance on external providers without regular performance and risk checks", event: "a supplier failing, underperforming or breaching its obligations", impact: "interrupted services, extra cost and contractual disputes" },
  { topic: "purchasing", re: /\b(procure\w*|purchas\w+|tenders?|quotations?|bids?)\b/gi, category: "Financial - Accounting & Reporting", title: "Purchases made outside the approved process", cause: "purchasing steps or thresholds being bypassed under time pressure", event: "a purchase being made without competition or proper approval", impact: "poor value for money, fraud exposure and audit findings" },
  { topic: "payments and money handling", re: /\b(payments?|invoices?|payroll|petty cash|reimburse\w*|bank (account|transfer)s?|budget)\b/gi, category: "Financial - Accounting & Reporting", title: "Incorrect or fraudulent payment", cause: "weak checks between who requests, approves and releases money", event: "a duplicate, incorrect or fraudulent payment being released", impact: "financial loss and misstated accounts" },
  { topic: "personal and confidential data", re: /\b(personal (data|information)|privacy|confidential\w*|data protection|sensitive (data|information))\b/gi, category: "Compliance - Regulatory", title: "Personal or confidential information disclosed", cause: "information being handled, shared or stored outside the rules in this document", event: "confidential or personal data being disclosed to the wrong people", impact: "regulatory penalties, complaints and loss of trust" },
  { topic: "approvals and authority", re: /\b(approv\w+|authori[sz]\w+|delegat\w+|sign[- ]?off|segregation of duties)\b/gi, category: "Operational - Process", title: "Decisions taken without the required approval", cause: "unclear or unenforced approval limits", event: "an action being taken by someone without the authority to do so", impact: "unrecoverable commitments, rework and accountability gaps" },
  { topic: "training and awareness", re: /\b(training|awareness|competen\w+|induction|qualified)\b/gi, category: "Operational - Process", title: "Staff unaware of what the document requires", cause: "people not being trained on this document or its updates", event: "staff carrying out the work incorrectly", impact: "errors, repeat incidents and non-compliance" },
  { topic: "people processes", re: /\b(recruit\w+|onboarding|termination|resignation|leavers?|disciplinary|key (staff|person\w*))\b/gi, category: "Operational - Process", title: "Loss of key staff or knowledge", cause: "dependence on a small number of people without cover or handover", event: "a key person being unavailable or leaving at short notice", impact: "delays to critical work and loss of know-how" },
  { topic: "incident and emergency response", re: /\b(incidents?|emergenc\w+|evacuat\w+|escalat\w+|crisis)\b/gi, category: "Operational - Business Continuity", title: "Incident not escalated or handled in time", cause: "unclear escalation routes or contact details that are out of date", event: "an incident being reported late or handled inconsistently", impact: "greater harm, longer disruption and regulatory exposure" },
  { topic: "records and retention", re: /\b(records?|retention|archiv\w+|document control|filing)\b/gi, category: "Compliance - Regulatory", title: "Required records missing or incomplete", cause: "records not being kept, kept too briefly, or not retrievable", event: "evidence being unavailable when an auditor or regulator asks for it", impact: "audit findings and inability to defend decisions" },
  { topic: "regulatory obligations", re: /\b(regulat\w+|licen[cs]\w+|accreditation|legislation|statutory|comply|compliance)\b/gi, category: "Compliance - Regulatory", title: "Regulatory or licensing requirement missed", cause: "obligations in this document not being tracked to an owner and a date", event: "a legal, licensing or accreditation requirement being missed", impact: "sanctions, loss of licence or accreditation, and reputational damage" },
  { topic: "health and safety", re: /\b(health and safety|safety|hazards?|injur\w+|first aid|fire)\b/gi, category: "Operational - People", title: "Injury to staff or visitors", cause: "safety precautions in this document not being followed or checked", event: "an accident or unsafe condition on the premises", impact: "harm to people, liability and service interruption" },
  { topic: "changes to systems", re: /\b(change (management|requests?|control)|releases?|patch\w*|upgrades?|deployment)\b/gi, category: "Operational - Information Technology", title: "System change causes an outage", cause: "changes being released without testing, approval or a way back", event: "a failed change taking a live service down", impact: "service outage and emergency recovery effort" },
  { topic: "use of AI tools", re: /\b(artificial intelligence|AI (tools?|assistants?|systems?|models?)|chatbots?|generative|machine learning|automated decisions?)\b/gi, category: "Artificial Intelligence", title: "AI tools used without clear rules", cause: "AI tools being used without stated limits on what data may be entered or how output is checked", event: "confidential information being entered into an AI tool, or wrong output being relied on", impact: "disclosure of information, poor decisions and unclear accountability" },
  { topic: "deadlines and service levels", re: /\b(deadlines?|within \d+ (working )?(days?|hours?)|service levels?|SLAs?|turnaround)\b/gi, category: "Operational - Process", title: "Service deadlines missed", cause: "time limits in this document not being monitored", event: "work being completed later than the committed time", impact: "customer complaints and breach of service commitments" },
];

const sentences = (text: string) => text.split(/(?<=[.!?])\s+|\n+/).map((s) => s.trim()).filter((s) => s.length > 20);
const clip = (s: string, n = 150) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

/**
 * Offline fallback: looks for common topics and proposes one standard risk per
 * topic found. It matches words; it does not understand the document.
 */
export const basicReview = (doc: ReviewInput): PolicyReviewResult => {
  const text = doc.text.slice(0, MAX_DOC_CHARS);
  const sents = sentences(text);
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;

  const hits = RULES.map((rule) => {
    const count = (text.match(rule.re) || []).length;
    const first = sents.find((s) => new RegExp(rule.re.source, "i").test(s));
    return { rule, count, first };
  })
    .filter((h) => h.count > 0)
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  const risks: ReviewRisk[] = hits.map(({ rule, count, first }) => ({
    title: rule.title,
    cause: rule.cause,
    event: rule.event,
    impact: rule.impact,
    category: rule.category,
    tier: 2,
    dept: doc.dept,
    source: first ? `"${clip(first)}"` : `Mentions ${rule.topic}`,
    why: `The document refers to ${rule.topic} ${count} time${count === 1 ? "" : "s"}.`,
  }));

  const gaps: string[] = [];
  if (words > 0) {
    if (!/\b(owner|responsib\w+|accountab\w+)\b/i.test(text)) gaps.push("No owner or responsible role is named.");
    if (!/\breview(ed)?\b[^.\n]{0,60}\b(annual\w*|year\w*|month\w*|period\w*|every)\b|\b(annual|periodic) review\b/i.test(text)) gaps.push("No review cycle is stated (for example, reviewed every year).");
    if (!/\b(exception|deviation|waiver)s?\b/i.test(text)) gaps.push("It does not say how exceptions are approved.");
    if (!/\b(escalat\w+|report(ed)? to)\b/i.test(text)) gaps.push("It does not say who to escalate problems to.");
  }

  const topics = hits.map((h) => h.rule.topic);
  const summary = !words
    ? "There is no text to review."
    : `Basic keyword scan of about ${words.toLocaleString()} words. ${topics.length ? `Topics found: ${topics.join(", ")}.` : "No common risk topics were found."} This scan matches words only — connect the AI service for a proper reading of the document.`;

  return { summary, gaps, risks };
};
