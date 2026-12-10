/**
 * Soft Glass design tokens: a light, matte theme with white frosted cards,
 * navy ink and muted accents.
 *
 * The same tokens are exposed to Tailwind in src/app/globals.css (@theme),
 * so static styling should use Tailwind classes (text-slate-100, bg-inset, the
 * glass-card utility, …). Import from here only for values that are chosen at
 * runtime — colours keyed by data, chart props, SVG fills.
 */
import type { LucideIcon } from "lucide-react";
import { Activity, AlertTriangle, CheckCircle2, ListChecks, PenLine, Plus, Send, ShieldAlert, Wrench } from "lucide-react";
import type { InherentRating, ResidualClass } from "@/types/domain";

export const colors = {
  canvas: "#efeef2",
  panel: "#ffffff",
  navy: "#232c47",
  teal: "#557e79",
  cyan: "#58818e",
  violet: "#8d6b75",
  textPrimary: "#1b2236",
  textSecondary: "#56607a",
  textDim: "#68728a",
  line: "rgba(40,52,90,0.11)",
  cardBorder: "rgba(255,255,255,0.95)",
  field: "#ffffff",
  tabActive: "#232c47",
} as const;

export const gradients = {
  sidebar: "linear-gradient(180deg, rgba(255,255,255,0.82), rgba(255,255,255,0.62))",
  card: "linear-gradient(180deg, rgba(255,255,255,0.86), rgba(255,255,255,0.70))",
  primary: "linear-gradient(180deg, #2c3657, #1f2843)",
} as const;

export const shadows = {
  card: "0 0 0 1px rgba(40,52,90,0.05), 0 1px 2px rgba(40,52,90,0.05), 0 14px 34px -16px rgba(59,66,92,0.22)",
  navActive: "0 6px 14px -6px rgba(31,40,67,0.55)",
  glow: "drop-shadow(0 4px 10px rgba(85,126,121,0.28))",
} as const;

export const fonts = {
  display: "'Google Sans', ui-sans-serif, system-ui, sans-serif",
  body: "'Google Sans', ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif",
} as const;

/** Frosted-glass card style — mirrors the .glass-card utility for places that need it as an object. */
export const cardStyle = {
  background: gradients.card,
  backdropFilter: "blur(16px) saturate(1.15)",
  border: `1px solid ${colors.cardBorder}`,
  boxShadow: shadows.card,
} as const;

export interface BadgeColor {
  bg: string;
  text: string;
  dot?: string;
}

/** Badges: a pale tint with dark text of the same hue, plus a mid-tone dot. */
export const RES_COLORS: Record<ResidualClass, Required<BadgeColor>> = {
  "No Major Concern": { bg: "rgba(90,144,121,0.18)", text: "#35604f", dot: "#5a9079" },
  "Periodic Monitoring": { bg: "rgba(201,179,112,0.28)", text: "#655430", dot: "#c9b370" },
  "Continuous Review": { bg: "rgba(174,113,81,0.20)", text: "#7d4d35", dot: "#ae7151" },
  "Active Management": { bg: "rgba(123,59,78,0.16)", text: "#6f3446", dot: "#7b3b4e" },
};

export const RATE_COLORS: Record<InherentRating, BadgeColor> = {
  Low: { bg: "rgba(90,144,121,0.18)", text: "#35604f" },
  Moderate: { bg: "rgba(201,179,112,0.28)", text: "#655430" },
  Significant: { bg: "rgba(174,113,81,0.20)", text: "#7d4d35" },
  Extreme: { bg: "rgba(123,59,78,0.16)", text: "#6f3446" },
};

export const LIFE_COLORS: Record<string, string> = {
  Draft: "#7c869c",
  Submitted: "#666f91",
  "Under Review": "#a1825e",
  Approved: "#547f6c",
  Monitoring: "#557e79",
  "Treatment In Progress": "#b1775e",
  Escalated: "#a0615c",
  Closed: "#68728a",
  Accepted: "#5971a2",
};

export const ACT_CAT_STYLE: Record<string, [string, LucideIcon]> = {
  Approval: ["#547f6c", CheckCircle2],
  "Record created": ["#557e79", Plus],
  Configuration: ["#5971a2", PenLine],
  Assessment: ["#58818e", ListChecks],
  Treatment: ["#b1775e", Wrench],
  Submission: ["#8b6c4c", Send],
  Alert: ["#8c5049", AlertTriangle],
  Exercise: ["#557e79", Activity],
  Override: ["#a1825e", ShieldAlert],
};

/* ─────────────────────────── charts ─────────────────────────── */

/**
 * General chart palette, in fixed order. The first seven are the validated
 * categorical hues for a light surface; the rest are neutrals and status tones
 * for charts that need more than seven marks.
 */
export const CC = ["#4773a1", "#d39671", "#367354", "#beaa68", "#8e5869", "#8cb88c", "#4f7f8c", "#a9b1c4", "#7a6756", "#c9aab1", "#5d6478"] as const;

export const chart = {
  grid: "rgba(40,52,90,0.09)",
  axisTick: { fill: "#56607a", fontSize: 11 },
  tooltip: { fontSize: 12, borderRadius: 12, background: "#ffffff", border: "1px solid rgba(40,52,90,0.12)", color: "#1b2236", boxShadow: "0 10px 28px -12px rgba(59,66,92,0.35)" },
  font: fonts.display,
} as const;

/** PDCA palette: Plan teal · Do cyan · Check blue-teal · Act sea-green. */
export const PDCA_COLORS = { Plan: "#65948c", Do: "#6a9ba8", Check: "#5b7d95", Act: "#689685" } as const;

/**
 * Score chips: a soft matte fill with dark text of the same hue, so the
 * number is always readable. Used for CIA ratings, BIA impact levels and the heatmap.
 */
export const SCORE_CHIP = {
  none: { bg: "rgba(40,52,90,0.07)", fg: "#68728a" },
  low: { bg: "#cfe3da", fg: "#224439" },
  mid: { bg: "#e9deb8", fg: "#514027" },
  high: { bg: "#e2c5ae", fg: "#58382a" },
  severe: { bg: "#d8aeb0", fg: "#4d282e" },
} as const;
export type ScoreLevel = keyof typeof SCORE_CHIP;

/** CIA rating 1–5 → chip level. */
export const ciaLevel = (v: number): ScoreLevel => (v >= 5 ? "severe" : v === 4 ? "high" : v === 3 ? "mid" : "low");
/** BIA impact 0–3 → chip level. */
export const impactLevel = (v: number): ScoreLevel => (v === 3 ? "severe" : v === 2 ? "mid" : v === 1 ? "low" : "none");

/**
 * Chart fills for the four risk levels, matte but stepped apart in both hue and
 * lightness so neighbouring segments stay distinguishable (checked for
 * colour-vision deficiency on the light surface). Always shown with a legend or label, never colour alone.
 */
export const LEVEL_FILL = { Extreme: "#7b3b4e", Significant: "#ae7151", Moderate: "#c9b370", Low: "#5a9079" } as const;
/** The same four steps for management attention levels. */
export const ATTENTION_FILL: Record<ResidualClass, string> = {
  "Active Management": LEVEL_FILL.Extreme,
  "Continuous Review": LEVEL_FILL.Significant,
  "Periodic Monitoring": LEVEL_FILL.Moderate,
  "No Major Concern": LEVEL_FILL.Low,
};
/** Categorical hues in fixed order (departments, measures), matte, and checked for separation on the light surface. */
export const SERIES = ["#4773a1", "#d39671", "#367354", "#beaa68", "#8e5869", "#8cb88c", "#4f7f8c"] as const;
/** One hue, pale → deep, for review cycles from oldest to newest. */
export const CYCLE_RAMP = ["#c3cdee", "#9da7c5", "#6977a1", "#3e4b72"] as const;
/** Surface colour used for the 2px gap between touching marks. */
export const CHART_SURFACE = "#ffffff";
