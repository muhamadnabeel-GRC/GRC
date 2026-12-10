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
  teal: "#1b867d",
  cyan: "#1987a1",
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
  card: "0 0 0 1px rgba(40,52,90,0.05), 0 1px 2px rgba(40,52,90,0.05), 0 14px 34px -16px rgba(52,64,110,0.22)",
  navActive: "0 6px 14px -6px rgba(31,40,67,0.55)",
  glow: "drop-shadow(0 4px 10px rgba(27,134,125,0.28))",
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
  "No Major Concern": { bg: "rgba(42,157,143,0.14)", text: "#12665f", dot: "#2a9d8f" },
  "Periodic Monitoring": { bg: "rgba(227,173,0,0.20)", text: "#7a5200", dot: "#e3ad00" },
  "Continuous Review": { bg: "rgba(230,95,16,0.14)", text: "#a3440f", dot: "#e65f10" },
  "Active Management": { bg: "rgba(173,32,80,0.12)", text: "#9a1c47", dot: "#ad2050" },
};

export const RATE_COLORS: Record<InherentRating, BadgeColor> = {
  Low: { bg: "rgba(42,157,143,0.14)", text: "#12665f" },
  Moderate: { bg: "rgba(227,173,0,0.20)", text: "#7a5200" },
  Significant: { bg: "rgba(230,95,16,0.14)", text: "#a3440f" },
  Extreme: { bg: "rgba(173,32,80,0.12)", text: "#9a1c47" },
};

export const LIFE_COLORS: Record<string, string> = {
  Draft: "#7c869c",
  Submitted: "#5d6bb0",
  "Under Review": "#b7791f",
  Approved: "#148864",
  Monitoring: "#1b867d",
  "Treatment In Progress": "#d45f22",
  Escalated: "#ca3838",
  Closed: "#68728a",
  Accepted: "#396ad7",
};

export const ACT_CAT_STYLE: Record<string, [string, LucideIcon]> = {
  Approval: ["#148864", CheckCircle2],
  "Record created": ["#1b867d", Plus],
  Configuration: ["#396ad7", PenLine],
  Assessment: ["#1987a1", ListChecks],
  Treatment: ["#d45f22", Wrench],
  Submission: ["#a16207", Send],
  Alert: ["#b02a26", AlertTriangle],
  Exercise: ["#1b867d", Activity],
  Override: ["#b7791f", ShieldAlert],
};

/* ─────────────────────────── charts ─────────────────────────── */

/**
 * General chart palette, in fixed order. The first seven are the validated
 * categorical hues for a light surface; the rest are neutrals and status tones
 * for charts that need more than seven marks.
 */
export const CC = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#1987a1", "#8a94ab", "#b7791f", "#ca3838"] as const;

export const chart = {
  grid: "rgba(40,52,90,0.09)",
  axisTick: { fill: "#56607a", fontSize: 11 },
  tooltip: { fontSize: 12, borderRadius: 12, background: "#ffffff", border: "1px solid rgba(40,52,90,0.12)", color: "#1b2236", boxShadow: "0 10px 28px -12px rgba(52,64,110,0.35)" },
  font: fonts.display,
} as const;

/** PDCA palette: Plan teal · Do cyan · Check blue-teal · Act sea-green. */
export const PDCA_COLORS = { Plan: "#1f9e8f", Do: "#1aa3bd", Check: "#2f80b0", Act: "#2fa07f" } as const;

/**
 * Score chips: a soft matte fill with dark text of the same hue, so the
 * number is always readable. Used for CIA ratings, BIA impact levels and the heatmap.
 */
export const SCORE_CHIP = {
  none: { bg: "rgba(40,52,90,0.07)", fg: "#68728a" },
  low: { bg: "#bfe8d8", fg: "#0d4738" },
  mid: { bg: "#f5dd8e", fg: "#5a3d05" },
  high: { bg: "#f8bd8f", fg: "#6b2a08" },
  severe: { bg: "#f2a0a6", fg: "#611226" },
} as const;
export type ScoreLevel = keyof typeof SCORE_CHIP;

/** CIA rating 1–5 → chip level. */
export const ciaLevel = (v: number): ScoreLevel => (v >= 5 ? "severe" : v === 4 ? "high" : v === 3 ? "mid" : "low");
/** BIA impact 0–3 → chip level. */
export const impactLevel = (v: number): ScoreLevel => (v === 3 ? "severe" : v === 2 ? "mid" : v === 1 ? "low" : "none");

/**
 * Chart fills for the four risk levels, stepped apart so neighbouring
 * segments stay distinguishable (checked for colour-vision deficiency on the
 * light surface). Always shown with a legend or label, never colour alone.
 */
export const LEVEL_FILL = { Extreme: "#ad2050", Significant: "#e65f10", Moderate: "#e3ad00", Low: "#2a9d8f" } as const;
/** The same four steps for management attention levels. */
export const ATTENTION_FILL: Record<ResidualClass, string> = {
  "Active Management": LEVEL_FILL.Extreme,
  "Continuous Review": LEVEL_FILL.Significant,
  "Periodic Monitoring": LEVEL_FILL.Moderate,
  "No Major Concern": LEVEL_FILL.Low,
};
/** Categorical hues in fixed order (departments, measures), validated for the light surface. */
export const SERIES = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2"] as const;
/** One hue, pale → deep, for review cycles from oldest to newest. */
export const CYCLE_RAMP = ["#c3cdee", "#93a5e0", "#5a72c8", "#2f4596"] as const;
/** Surface colour used for the 2px gap between touching marks. */
export const CHART_SURFACE = "#ffffff";
