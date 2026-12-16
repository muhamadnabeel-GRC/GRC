/**
 * Rules an administrator can change: the risk appetite limit, the time allowed
 * for treatment, how long an acceptance can run and how often risks are
 * reviewed. Every change is versioned and kept in the settings history.
 */
import { ORG } from "@/data/org";
import { ATTENTION_LEVELS } from "@/lib/methodology";
import type { ChangeEntry, GrcSettings, ResidualClass } from "@/types/domain";

/** The opening list of divisions: the ones on the organization chart. */
export const DEFAULT_DIVISIONS: string[] = ORG.filter((n) => n.type === "Division").map((n) => n.name);

export const DEFAULT_SETTINGS: GrcSettings = {
  appetiteLimit: "Periodic Monitoring",
  noAcceptanceGroups: ["Compliance"],
  treatmentMonths: 8,
  acceptanceMaxMonths: 12,
  reviewMonths: { "Active Management": 6, "Continuous Review": 6, "Periodic Monitoring": 6, "No Major Concern": 12 },
  headReminderDays: 3,
  rcaBusinessDays: 7,
  divisions: DEFAULT_DIVISIONS,
  version: 1,
  history: [],
};

/** Residual levels from most to least serious. */
const rank = (c: ResidualClass) => ATTENTION_LEVELS.length - ATTENTION_LEVELS.indexOf(c);

/** True when a residual level is more serious than the appetite limit. */
export const isAboveAppetite = (residual: ResidualClass, s: Pick<GrcSettings, "appetiteLimit">): boolean => rank(residual) > rank(s.appetiteLimit);

/** The residual levels that are above the limit, most serious first. */
export const levelsAboveAppetite = (s: Pick<GrcSettings, "appetiteLimit">): ResidualClass[] => ATTENTION_LEVELS.filter((c) => isAboveAppetite(c, s));

/** Plain-language statement of the appetite rule. */
export const appetiteStatement = (s: Pick<GrcSettings, "appetiteLimit" | "treatmentMonths">): string => {
  const above = levelsAboveAppetite(s);
  if (!above.length) return "Every residual level is within appetite.";
  return `A risk is above appetite when its residual level is ${above.join(" or ")}. It then needs an approved mitigation plan, due within ${s.treatmentMonths} months, or an approved acceptance.`;
};

/** Date `months` after `date` (YYYY-MM-DD), keeping the day where the month allows it. */
export const addMonths = (date: string, months: number): string => {
  const [y, m, d] = date.slice(0, 10).split("-").map(Number);
  const first = new Date(Date.UTC(y, m - 1 + months, 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  first.setUTCDate(Math.min(d, last));
  return first.toISOString().slice(0, 10);
};

/** Date `days` after `date`. */
export const addDays = (date: string, days: number): string => {
  const d = new Date(`${date.slice(0, 10)}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

/** Date `days` working days (Monday to Friday) after `date`. */
export const addBusinessDays = (date: string, days: number): string => {
  const d = new Date(`${date.slice(0, 10)}T00:00:00Z`);
  let left = days;
  while (left > 0) {
    d.setUTCDate(d.getUTCDate() + 1);
    const wd = d.getUTCDay();
    if (wd !== 0 && wd !== 6) left--;
  }
  return d.toISOString().slice(0, 10);
};

/** Whole days from `from` to `to` (negative when `to` is earlier). */
export const daysBetween = (from: string, to: string): number =>
  Math.round((Date.parse(`${to.slice(0, 10)}T00:00:00Z`) - Date.parse(`${from.slice(0, 10)}T00:00:00Z`)) / 86400000);

export type SettingsPatch = Partial<Pick<GrcSettings, "appetiteLimit" | "noAcceptanceGroups" | "treatmentMonths" | "acceptanceMaxMonths" | "reviewMonths" | "headReminderDays" | "rcaBusinessDays">>;

const show = (v: unknown): string => (Array.isArray(v) ? v.join(", ") || "none" : typeof v === "object" && v ? Object.entries(v).map(([k, x]) => `${k}: ${x}`).join("; ") : String(v));

const LABELS: Record<keyof SettingsPatch, string> = {
  appetiteLimit: "Appetite limit",
  noAcceptanceGroups: "Categories that cannot be accepted",
  treatmentMonths: "Months allowed for treatment",
  acceptanceMaxMonths: "Longest acceptance (months)",
  reviewMonths: "Months between reviews",
  headReminderDays: "Days before a Department Head is reminded",
  rcaBusinessDays: "Working days for the incident report and root cause",
};

/**
 * Applies a change to the rules. Only an administrator can change them and a
 * reason is required; the change is added to the history with the old and new values.
 */
export const changeSettings = (
  s: GrcSettings,
  patch: SettingsPatch,
  actor: { name: string; title: string; role: string },
  reason: string,
  now: string,
): { ok: true; settings: GrcSettings } | { ok: false; error: string } => {
  if (actor.role !== "GRC Administrator") return { ok: false, error: "Only the Risk Specialist (administrator) can change these rules." };
  if (!reason.trim()) return { ok: false, error: "Give the reason for the change, for example the committee decision it follows." };
  const nums: (keyof SettingsPatch)[] = ["treatmentMonths", "acceptanceMaxMonths", "headReminderDays", "rcaBusinessDays"];
  for (const k of nums) {
    const v = patch[k];
    if (v !== undefined && (!Number.isInteger(v) || (v as number) < 1 || (v as number) > 60)) return { ok: false, error: `${LABELS[k]} must be a whole number from 1 to 60.` };
  }
  if (patch.reviewMonths) for (const v of Object.values(patch.reviewMonths)) if (!Number.isInteger(v) || v < 1 || v > 36) return { ok: false, error: "Months between reviews must be whole numbers from 1 to 36." };
  const changes = (Object.keys(patch) as (keyof SettingsPatch)[])
    .filter((k) => patch[k] !== undefined && show(patch[k]) !== show(s[k]))
    .map((k) => ({ field: LABELS[k], before: show(s[k]), after: show(patch[k]) }));
  if (!changes.length) return { ok: false, error: "Nothing was changed." };
  const entry: ChangeEntry = { at: now, by: actor.name, role: actor.title, action: "Rules changed", reason: reason.trim(), changes, from: `Version ${s.version}`, to: `Version ${s.version + 1}` };
  return { ok: true, settings: { ...s, ...patch, version: s.version + 1, history: [...s.history, entry] } };
};

/* ─────────────────────────── Divisions ─────────────────────────── */

/** The divisions to offer in a drop-down. */
export const divisionsOf = (s: Pick<GrcSettings, "divisions">): string[] => (s.divisions?.length ? s.divisions : DEFAULT_DIVISIONS);

/** The division a department sits under on the organization chart, to pre-select it. */
export const divisionOfDept = (dept: string): string | undefined =>
  ORG.find((d) => d.type === "Division" && d.children?.some((c) => c.dept === dept || c.name === dept))?.name;

export type DivisionCommand = { type: "add"; name: string } | { type: "rename"; from: string; to: string } | { type: "remove"; name: string };

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * Adds, renames or removes a division. Only the administrator keeps the list.
 * A name cannot be blank or used twice, the last division cannot be removed,
 * and a division that records still use cannot be removed (rename it instead).
 */
export const changeDivisions = (
  s: GrcSettings,
  cmd: DivisionCommand,
  actor: { name: string; title: string; role: string },
  now: string,
  inUse: string[] = [],
): { ok: true; settings: GrcSettings } | { ok: false; error: string } => {
  if (actor.role !== "GRC Administrator") return { ok: false, error: "Only the Risk Specialist (administrator) keeps the list of divisions." };
  const list = divisionsOf(s);
  let next: string[];
  let action: string;
  if (cmd.type === "add") {
    const name = cmd.name.trim();
    if (!name) return { ok: false, error: "Enter the name of the division." };
    if (list.some((d) => same(d, name))) return { ok: false, error: `“${name}” is already on the list.` };
    next = [...list, name];
    action = `Division added: ${name}`;
  } else if (cmd.type === "rename") {
    const to = cmd.to.trim();
    if (!list.includes(cmd.from)) return { ok: false, error: "That division is no longer on the list." };
    if (!to) return { ok: false, error: "Enter the new name of the division." };
    if (to === cmd.from) return { ok: false, error: "Nothing was changed." };
    if (list.some((d) => d !== cmd.from && same(d, to))) return { ok: false, error: `“${to}” is already on the list.` };
    next = list.map((d) => (d === cmd.from ? to : d));
    action = `Division renamed: ${cmd.from} to ${to}`;
  } else {
    if (!list.includes(cmd.name)) return { ok: false, error: "That division is no longer on the list." };
    if (list.length === 1) return { ok: false, error: "At least one division has to stay on the list." };
    if (inUse.includes(cmd.name)) return { ok: false, error: `“${cmd.name}” is used by existing records, so it cannot be removed. Rename it instead.` };
    next = list.filter((d) => d !== cmd.name);
    action = `Division removed: ${cmd.name}`;
  }
  const entry: ChangeEntry = { at: now, by: actor.name, role: actor.title, action, changes: [{ field: "Divisions", before: list.join(", "), after: next.join(", ") }] };
  return { ok: true, settings: { ...s, divisions: next, history: [...s.history, entry] } };
};
