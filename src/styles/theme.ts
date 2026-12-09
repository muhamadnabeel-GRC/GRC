// @ts-nocheck
import { Activity, AlertTriangle, CheckCircle2, ListChecks, PenLine, Plus, Send, Wrench } from "lucide-react";

export const RES_COLORS = {
  "No Major Concern": { bg: "rgba(45,212,191,0.14)", text: "#5eead4", dot: "#2dd4bf" },
  "Periodic Monitoring": { bg: "rgba(250,204,21,0.14)", text: "#fde68a", dot: "#facc15" },
  "Continuous Review": { bg: "rgba(251,146,60,0.16)", text: "#fdba74", dot: "#fb923c" },
  "Active Management": { bg: "rgba(248,113,113,0.16)", text: "#fca5a5", dot: "#f87171" },
};
export const RATE_COLORS = {
  Low: { bg: "rgba(45,212,191,0.14)", text: "#5eead4" },
  Moderate: { bg: "rgba(250,204,21,0.14)", text: "#fde68a" },
  Significant: { bg: "rgba(251,146,60,0.16)", text: "#fdba74" },
  Extreme: { bg: "rgba(248,113,113,0.16)", text: "#fca5a5" },
};
export const LIFE_COLORS = {
  Draft: "#94a3b8", Submitted: "#7c8cc4", "Under Review": "#fbbf24",
  Approved: "#34d399", Monitoring: "#2dd4bf", "Treatment In Progress": "#fb923c",
  Escalated: "#f87171", Closed: "#64748b", Accepted: "#3b82c4",
};
export const ACT_CAT_STYLE = {
  "Approval": ["#34d399", CheckCircle2], "Record created": ["#2dd4bf", Plus], "Configuration": ["#3b82c4", PenLine],
  "Assessment": ["#22d3ee", ListChecks], "Treatment": ["#fb923c", Wrench], "Submission": ["#a16207", Send],
  "Alert": ["#b02a26", AlertTriangle], "Exercise": ["#2dd4bf", Activity],
};
