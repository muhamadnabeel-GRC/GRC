/**
 * Plain-language definitions shown in "?" tips across the app.
 * Keep each one short: what it is, and why it matters to the user.
 */
export const GLOSSARY = {
  integratedCompliance: {
    term: "Integrated compliance",
    text: "One figure for the whole organization: the average of the risk management, business continuity and information security compliance scores. It shows at a glance how far the three management systems meet their standards.",
  },
  compliancePct: {
    term: "Compliance %",
    text: "How much of a standard the organization meets. Each requirement is reviewed as met (counts in full), partly met (counts half) or not met (counts nothing). The percentage is that total divided by the number of requirements reviewed.",
  },
  tier1: {
    term: "Tier 1 · Organizational",
    text: "A risk that threatens the organization as a whole or crosses departments. Owned at executive level and overseen by the Risk & Resilience Committee.",
  },
  tier2: {
    term: "Tier 2 · Departmental",
    text: "A risk that sits within one department or section and is managed there. It is escalated to Tier 1 when it breaches appetite or starts affecting other departments.",
  },
  tier: {
    term: "Risk tier",
    text: "Tier 1 risks are organizational (executive level). Tier 2 risks are departmental or sectional (managed locally, escalated when they grow).",
  },
  ismsRisk: {
    term: "Asset risk (ISMS)",
    text: "An ISO 27001 risk assessed on a single information asset: a threat exploiting a vulnerability, affecting confidentiality, integrity or availability.",
  },
  rollUp: {
    term: "Rolls up to ERM",
    text: "Each asset risk is linked to the enterprise risk it contributes to — usually a Tier 2 IT risk, or a Tier 1 risk when the impact is organization-wide. Specialists keep the detail; management sees one risk register.",
  },
  cia: {
    term: "CIA rating",
    text: "How much damage a loss of Confidentiality, Integrity or Availability would cause, from 1 (minor) to 5 (severe).",
  },
  C: { term: "Confidentiality", text: "Harm if the information were seen by people who shouldn't see it." },
  I: { term: "Integrity", text: "Harm if the information were wrong, altered or corrupted." },
  A: { term: "Availability", text: "Harm if the asset were unavailable. Driven by how fast the processes it supports must recover." },
  crit: { term: "Criticality", text: "Overall importance of the asset to the organization: Low, Medium, High or Critical." },
  minimum: {
    term: "Minimum rating",
    text: "ResilAIence works out the lowest rating an asset can have from what depends on it — critical processes, recovery times and enterprise risks. Going lower needs a written reason, which is logged.",
  },
  rto: { term: "RTO · Recovery Time Objective", text: "The time you aim to have a process or system working again after a disruption. It must be shorter than the MTPD." },
  mtpd: { term: "MTPD · Maximum Tolerable Period of Disruption", text: "The longest a process can be down before the harm to the organization becomes unacceptable. The RTO is set inside this limit." },
  mbco: { term: "MBCO · Minimum Business Continuity Objective", text: "The minimum level of service that is acceptable while you are recovering, for example 50% of normal capacity." },
  rpo: { term: "RPO · Recovery Point Objective", text: "How much data, measured in time, can be lost — i.e. how recent the last good backup must be." },
  inherent: { term: "Inherent rating", text: "How serious the risk is before any controls. Impact and likelihood are read off the matrix, where impact counts for more." },
  residual: { term: "Management attention level", text: "What the risk still needs after current controls: No Major Concern, Periodic Monitoring, Continuous Review or Active Management. It stands for the residual risk level (Low to Extreme)." },
  reaches: {
    term: "Reaches",
    text: "Which management systems this risk touches: ERM (risk register), ISMS (information assets) and BCMS (critical processes). A dashed red chip means a link is expected but missing.",
  },
  finding: {
    term: "Integrated finding",
    text: "A gap that only shows when the risk, asset and continuity registers are read together — for example a critical asset with no offline backup.",
  },
  override: {
    term: "Rating override",
    text: "A rating kept below the system minimum. It needs a justification and consent, and is recorded in the audit trail.",
  },
} as const;

export type GlossaryKey = keyof typeof GLOSSARY;
