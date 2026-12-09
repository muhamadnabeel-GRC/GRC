/**
 * Aurora Glass / Command Centre design tokens (handover §6).
 *
 * The same tokens are exposed to Tailwind in src/app/globals.css (@theme),
 * so static styling should use Tailwind classes (bg-canvas, text-teal, the
 * glass-card utility, …). Import from here only for values that are chosen at
 * runtime — colours keyed by data, chart props, SVG fills.
 */
import type { LucideIcon } from "lucide-react";
import { Activity, AlertTriangle, CheckCircle2, ListChecks, PenLine, Plus, Send, ShieldAlert, Wrench } from "lucide-react";
import type { InherentRating, ResidualClass } from "@/types/domain";

export const colors = {
  canvas: "#08161b",
  panel: "#0e2329",
  teal: "#2dd4bf",
  cyan: "#22d3ee",
  textPrimary: "#f1f5f9",
  textSecondary: "#94a3b8",
  textDim: "#64748b",
  cardBorder: "rgba(125,211,212,0.14)",
  field: "rgba(10,30,34,0.66)",
  tabActive: "rgba(45,212,191,0.16)",
} as const;

export const gradients = {
  sidebar: "linear-gradient(180deg, #0d2329, #08161b)",
  card: "linear-gradient(180deg, rgba(24,52,58,0.62), rgba(13,32,38,0.66))",
} as const;

export const shadows = {
  card: "inset 0 1px 0 rgba(180,235,235,0.10), 0 10px 26px rgba(0,0,0,0.34)",
  navActive: "inset 2px 0 0 #2dd4bf",
  glow: "drop-shadow(0 0 8px #2dd4bf)",
} as const;

export const fonts = {
  display: "Poppins, Nunito, system-ui, sans-serif",
  body: "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif",
} as const;

/** Frosted-glass card style — mirrors the .glass-card utility for places that need it as an object. */
export const cardStyle = {
  background: gradients.card,
  backdropFilter: "blur(10px)",
  border: `1px solid ${colors.cardBorder}`,
  boxShadow: shadows.card,
} as const;

export interface BadgeColor {
  bg: string;
  text: string;
  dot?: string;
}

export const RES_COLORS: Record<ResidualClass, Required<BadgeColor>> = {
  "No Major Concern": { bg: "rgba(45,212,191,0.14)", text: "#5eead4", dot: "#2dd4bf" },
  "Periodic Monitoring": { bg: "rgba(250,204,21,0.14)", text: "#fde68a", dot: "#facc15" },
  "Continuous Review": { bg: "rgba(251,146,60,0.16)", text: "#fdba74", dot: "#fb923c" },
  "Active Management": { bg: "rgba(248,113,113,0.16)", text: "#fca5a5", dot: "#f87171" },
};

export const RATE_COLORS: Record<InherentRating, BadgeColor> = {
  Low: { bg: "rgba(45,212,191,0.14)", text: "#5eead4" },
  Moderate: { bg: "rgba(250,204,21,0.14)", text: "#fde68a" },
  Significant: { bg: "rgba(251,146,60,0.16)", text: "#fdba74" },
  Extreme: { bg: "rgba(248,113,113,0.16)", text: "#fca5a5" },
};

export const LIFE_COLORS: Record<string, string> = {
  Draft: "#94a3b8",
  Submitted: "#7c8cc4",
  "Under Review": "#fbbf24",
  Approved: "#34d399",
  Monitoring: "#2dd4bf",
  "Treatment In Progress": "#fb923c",
  Escalated: "#f87171",
  Closed: "#64748b",
  Accepted: "#3b82c4",
};

export const ACT_CAT_STYLE: Record<string, [string, LucideIcon]> = {
  Approval: ["#34d399", CheckCircle2],
  "Record created": ["#2dd4bf", Plus],
  Configuration: ["#3b82c4", PenLine],
  Assessment: ["#22d3ee", ListChecks],
  Treatment: ["#fb923c", Wrench],
  Submission: ["#a16207", Send],
  Alert: ["#b02a26", AlertTriangle],
  Exercise: ["#2dd4bf", Activity],
  Override: ["#fbbf24", ShieldAlert],
};

/* ─────────────────────────── charts ─────────────────────────── */

/** Chart palette, in order (the prototype's CC array). */
export const CC = ["#2dd4bf", "#22d3ee", "#3b82c4", "#34d399", "#5eead4", "#67b8e3", "#0ea5a5", "#7dd3c0", "#94a3b8", "#fbbf24", "#f87171"] as const;

export const chart = {
  grid: "rgba(255,255,255,0.06)",
  axisTick: { fill: "#94a3b8", fontSize: 11 },
  tooltip: { fontSize: 12, borderRadius: 10, background: "#0e2329", border: "1px solid rgba(125,211,212,0.25)", color: "#e2e8f0" },
  font: fonts.display,
} as const;

/** PDCA palette: Plan teal · Do cyan · Check blue-teal · Act sea-green. */
export const PDCA_COLORS = { Plan: "#1f9e8f", Do: "#1aa3bd", Check: "#2f80b0", Act: "#2fa07f" } as const;

/**
 * Score chips for the dark theme: a saturated fill with dark text, so the
 * number is always readable. Used for CIA ratings, BIA impact levels and the heatmap.
 */
export const SCORE_CHIP = {
  none: { bg: "rgba(148,163,184,0.14)", fg: "#94a3b8" },
  low: { bg: "#34d399", fg: "#04261c" },
  mid: { bg: "#fbbf24", fg: "#3a2a02" },
  high: { bg: "#fb923c", fg: "#3d1a02" },
  severe: { bg: "#f87171", fg: "#3f0a0a" },
} as const;
export type ScoreLevel = keyof typeof SCORE_CHIP;

/** CIA rating 1–5 → chip level. */
export const ciaLevel = (v: number): ScoreLevel => (v >= 5 ? "severe" : v === 4 ? "high" : v === 3 ? "mid" : "low");
/** BIA impact 0–3 → chip level. */
export const impactLevel = (v: number): ScoreLevel => (v === 3 ? "severe" : v === 2 ? "mid" : v === 1 ? "low" : "none");

/**
 * Chart fills for the four risk levels, stepped apart so neighbouring
 * segments stay distinguishable (checked for colour-vision deficiency on the
 * dark surface). Always shown with a legend or label, never colour alone.
 */
export const LEVEL_FILL = { Extreme: "#ef4470", Significant: "#f5822a", Moderate: "#f7d038", Low: "#2dd4bf" } as const;
/** The same four steps for management attention levels. */
export const ATTENTION_FILL: Record<ResidualClass, string> = {
  "Active Management": LEVEL_FILL.Extreme,
  "Continuous Review": LEVEL_FILL.Significant,
  "Periodic Monitoring": LEVEL_FILL.Moderate,
  "No Major Concern": LEVEL_FILL.Low,
};
/** Categorical hues in fixed order (departments, measures). */
export const SERIES = ["#2dd4bf", "#a78bfa", "#fbbf24", "#38bdf8", "#fb7185", "#a3e635", "#e879f9"] as const;
/** One hue, dim → bright, for review cycles from oldest to newest. */
export const CYCLE_RAMP = ["#1f5f63", "#1f8f8a", "#25b8ab", "#7af0dd"] as const;
/** Surface colour used for the 2px gap between touching marks. */
export const CHART_SURFACE = "#11272d";
