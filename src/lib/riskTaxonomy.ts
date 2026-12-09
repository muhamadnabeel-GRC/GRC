/**
 * Risk categories (the register's "Risk Categories" list). Each is a group
 * and, for most, a sub-category: "Operational - Process".
 */
export const RISK_CATEGORIES = [
  "Strategic - Business Strategy & Objectives",
  "Strategic - Stakeholders",
  "Strategic - Governance",
  "Strategic - Planning & Resources",
  "Strategic - Market Structure",
  "Operational - People",
  "Operational - Physical Assets",
  "Operational - Information Technology",
  "Operational - Process",
  "Operational - Knowledge",
  "Operational - Business Continuity",
  "Financial - Liquidity",
  "Financial - Accounting & Reporting",
  "Financial - Capital Structure",
  "Compliance - Legal",
  "Compliance - Regulatory",
  "Compliance - Business Conduct",
  "Reputational",
  "Artificial Intelligence",
] as const;
export type RiskCategory = (typeof RISK_CATEGORIES)[number];

export const CATEGORY_GROUPS = ["Strategic", "Operational", "Financial", "Compliance", "Reputational", "Artificial Intelligence"] as const;
export type CategoryGroup = (typeof CATEGORY_GROUPS)[number];

/** "Operational - Process" → "Operational". */
export const categoryGroup = (c: string): string => c.split(" - ")[0];
/** "Operational - Process" → "Process"; single-level categories return themselves. */
export const categoryShort = (c: string): string => c.split(" - ")[1] ?? c;

export const CATEGORY_GROUP_COLOR: Record<string, string> = {
  Strategic: "#a78bfa",
  Operational: "#38bdf8",
  Financial: "#fbbf24",
  Compliance: "#2dd4bf",
  Reputational: "#fb7185",
  "Artificial Intelligence": "#e879f9",
};

export const CATEGORY_GUIDE: Record<string, string> = {
  Strategic: "Threats to strategy, objectives, governance, stakeholders, planning and resources.",
  Operational: "People, physical assets, technology, processes, knowledge and the ability to keep operating.",
  Financial: "Liquidity, accounting and reporting, and capital structure.",
  Compliance: "Laws, regulations and standards of business conduct.",
  Reputational: "Damage to public trust and standing.",
  "Artificial Intelligence": "Risks from using or relying on AI: wrong or biased output, data exposure, over-reliance, and unclear accountability.",
};

/** Categories used before the taxonomy was adopted → their closest fit now. */
export const LEGACY_CATEGORY: Record<string, RiskCategory> = {
  "Strategic Risk": "Strategic - Business Strategy & Objectives",
  "Operational Risk": "Operational - Process",
  "Financial Risk": "Financial - Accounting & Reporting",
  "Compliance Risk": "Compliance - Regulatory",
  "Reputational Risk": "Reputational",
  "Business Continuity Risk": "Operational - Business Continuity",
  "Information Security Risk": "Operational - Information Technology",
  "Third-Party Risk": "Strategic - Stakeholders",
  "Technology Risk": "Operational - Information Technology",
  "Health & Safety Risk": "Operational - People",
  "Legal Risk": "Compliance - Legal",
};
