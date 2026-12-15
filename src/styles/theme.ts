/**
 * Soft Glass design tokens: a light, matte theme with white frosted cards,
 * navy ink and accents that are soft but clearly coloured.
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
  canvas: "#f5f4f0",
  panel: "#ffffff",
  navy: "#1f2a52",
  teal: "#36837c",
  cyan: "#38859b",
  violet: "#a15e74",
  textPrimary: "#1b2236",
  textSecondary: "#56607a",
  textDim: "#68728a",
  line: "rgba(44, 46, 58,0.11)",
  cardBorder: "rgba(255,255,255,0.95)",
  field: "#ffffff",
  tabActive: "#1f2a52",
} as const;

export const gradients = {
  sidebar: "linear-gradient(180deg, rgba(255,255,255,0.82), rgba(255,255,255,0.62))",
  card: "linear-gradient(180deg, rgba(255,255,255,0.86), rgba(255,255,255,0.70))",
  primary: "linear-gradient(180deg, #273464, #1b264e)",
} as const;

export const shadows = {
  card: "0 0 0 1px rgba(44, 46, 58,0.05), 0 1px 2px rgba(44, 46, 58,0.05), 0 14px 34px -16px rgba(59,66,92,0.22)",
  navActive: "0 6px 14px -6px rgba(27,38,78,0.55)",
  glow: "drop-shadow(0 4px 10px rgba(54,131,124,0.28))",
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
  "No Major Concern": { bg: "rgba(61,150,116,0.18)", text: "#26634d", dot: "#3d9674" },
  "Periodic Monitoring": { bg: "rgba(209,178,78,0.28)", text: "#695321", dot: "#d1b24e" },
  "Continuous Review": { bg: "rgba(190,103,54,0.20)", text: "#884623", dot: "#be6736" },
  "Active Management": { bg: "rgba(136,44,76,0.16)", text: "#782b45", dot: "#882c4c" },
};

export const RATE_COLORS: Record<InherentRating, BadgeColor> = {
  Low: { bg: "rgba(61,150,116,0.18)", text: "#26634d" },
  Moderate: { bg: "rgba(209,178,78,0.28)", text: "#695321" },
  Significant: { bg: "rgba(190,103,54,0.20)", text: "#884623" },
  Extreme: { bg: "rgba(136,44,76,0.16)", text: "#782b45" },
};

export const LIFE_COLORS: Record<string, string> = {
  Draft: "#7c869c",
  Submitted: "#666f91",
  "Under Review": "#b17c39",
  Approved: "#368567",
  Monitoring: "#36837c",
  "Treatment In Progress": "#c66b42",
  Escalated: "#b4524d",
  Closed: "#68728a",
  Accepted: "#4a6ebc",
};

export const ACT_CAT_STYLE: Record<string, [string, LucideIcon]> = {
  Approval: ["#368567", CheckCircle2],
  "Record created": ["#36837c", Plus],
  Configuration: ["#4a6ebc", PenLine],
  Assessment: ["#38859b", ListChecks],
  Treatment: ["#c66b42", Wrench],
  Submission: ["#98672e", Send],
  Alert: ["#9f4038", AlertTriangle],
  Exercise: ["#36837c", Activity],
  Override: ["#b17c39", ShieldAlert],
};

/* ─────────────────────── systems and compliance ─────────────────────── */

/**
 * One hue for each management system, used wherever a system is identified:
 * risk management teal, business continuity blue, information security plum.
 * `from` → `to` is the gradient its gauge is drawn with; `tint` is a pale wash of the same hue.
 */
export const SYSTEM_COLORS = {
  erm: { from: "#52c1ad", to: "#00877a", ink: "#00655d", tint: "rgba(40,161,145,0.11)" },
  bcms: { from: "#4faeec", to: "#2a73b0", ink: "#1f5a8f", tint: "rgba(60,140,203,0.11)" },
  isms: { from: "#e081af", to: "#9e4572", ink: "#852f5d", tint: "rgba(184,94,139,0.11)" },
  /** The three systems read together. */
  all: { from: "#969cec", to: "#344182", ink: "#2a3676", tint: "rgba(96,104,188,0.10)" },
} as const;

/** How a requirement stands. Always shown with its words, never colour alone. */
export const REQUIREMENT_COLORS = {
  met: { fill: "#3aa273", bg: "#c7f5db", text: "#156446" },
  partly: { fill: "#dea84d", bg: "#fbe9c6", text: "#6f4a12" },
  notMet: { fill: "#b5414d", bg: "#ffdfe0", text: "#852535" },
} as const;

/**
 * Tones for card headings. A heading says what kind of box it is at a glance:
 * something waiting for the reader, work under way, finished, or plain information.
 * `from` → `to` fills the icon tile; `tint` washes the heading band; `ink` colours small text.
 */
export const TONES = {
  neutral: { from: "#969cec", to: "#4a57a8", tint: "rgba(96,104,188,0.09)", ink: "#2a3676" },
  teal: { from: "#6fd0bf", to: "#1b9486", tint: "rgba(40,161,145,0.10)", ink: "#00655d" },
  progress: { from: "#74c0f0", to: "#2f7fbf", tint: "rgba(60,140,203,0.10)", ink: "#1f5a8f" },
  plum: { from: "#e79cc0", to: "#a85480", tint: "rgba(184,94,139,0.10)", ink: "#852f5d" },
  attention: { from: "#f3d08a", to: "#cf9a38", tint: "rgba(222,168,77,0.16)", ink: "#7a5510" },
  done: { from: "#7fd0a6", to: "#2f9468", tint: "rgba(58,162,115,0.11)", ink: "#156446" },
  danger: { from: "#e89aa0", to: "#b5414d", tint: "rgba(181,65,77,0.10)", ink: "#852535" },
} as const;
export type Tone = keyof typeof TONES;

/* ─────────────────────────── charts ─────────────────────────── */

/**
 * General chart palette, in fixed order. The first seven are the validated
 * categorical hues for a light surface; the rest are neutrals and status tones
 * for charts that need more than seven marks.
 */
export const CC = ["#3073b4", "#e48d55", "#18774e", "#c5a94a", "#a34668", "#74c076", "#1d8ead", "#a9b1c4", "#88623e", "#dda0af", "#5d6478"] as const;

export const chart = {
  grid: "rgba(44, 46, 58,0.09)",
  axisTick: { fill: "#56607a", fontSize: 11 },
  tooltip: { fontSize: 12, borderRadius: 12, background: "#ffffff", border: "1px solid rgba(44, 46, 58,0.12)", color: "#1b2236", boxShadow: "0 10px 28px -12px rgba(59,66,92,0.35)" },
  font: fonts.display,
} as const;

/** PDCA palette: Plan teal · Do cyan · Check blue-teal · Act sea-green. */
export const PDCA_COLORS = { Plan: "#419b8e", Do: "#44a0b6", Check: "#3680ae", Act: "#419e81" } as const;

/**
 * Score chips: a soft matte fill with dark text of the same hue, so the
 * number is always readable. Used for CIA ratings, BIA impact levels and the heatmap.
 */
export const SCORE_CHIP = {
  none: { bg: "rgba(44, 46, 58,0.07)", fg: "#68728a" },
  low: { bg: "#c4e7d8", fg: "#184638" },
  mid: { bg: "#f1de9b", fg: "#563e18" },
  high: { bg: "#f1c098", fg: "#653016" },
  severe: { bg: "#f1a1a6", fg: "#5c1929" },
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
export const LEVEL_FILL = { Extreme: "#882c4c", Significant: "#be6736", Moderate: "#d1b24e", Low: "#3d9674" } as const;
/** The same four steps for management attention levels. */
export const ATTENTION_FILL: Record<ResidualClass, string> = {
  "Active Management": LEVEL_FILL.Extreme,
  "Continuous Review": LEVEL_FILL.Significant,
  "Periodic Monitoring": LEVEL_FILL.Moderate,
  "No Major Concern": LEVEL_FILL.Low,
};
/** Categorical hues in fixed order (departments, measures), matte, and checked for separation on the light surface. */
export const SERIES = ["#3073b4", "#e48d55", "#18774e", "#c5a94a", "#a34668", "#74c076", "#1d8ead"] as const;
/** One hue, pale → deep, for review cycles from oldest to newest. */
export const CYCLE_RAMP = ["#c3cdee", "#9da7c5", "#6977a1", "#3e4b72"] as const;
/** Surface colour used for the 2px gap between touching marks. */
export const CHART_SURFACE = "#ffffff";
