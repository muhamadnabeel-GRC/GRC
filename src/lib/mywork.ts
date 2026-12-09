// @ts-nocheck
import { ACTIONS } from "@/data/actions";
import { BCPS, BIA_FULL } from "@/data/bia";
import { KRIS, seedRisks } from "@/data/risks";
import { residualClass } from "@/lib/methodology";

/* ════════════════════ MY WORK — unified action center ════════════════════ */
export const buildMyWork = (role, dept) => {
  const items = [];
  const inScope = (d) => !dept || d === dept;
  // corrective actions
  ACTIONS.forEach(a => { if (inScope(a.dept)) items.push({ id: a.id, kind: "Corrective action", title: a.desc, sub: `${a.owner} · target ${a.target}`, due: a.target, sev: a.status === "Overdue" ? "high" : "med", status: a.status, go: { module: "Corrective Actions" } }); });
  // KRI breaches
  KRIS.filter(k => k.status === "Red").forEach(k => items.push({ id: k.risk, kind: "KRI breach", title: k.name, sub: `${k.risk} · owner ${k.owner}`, due: "now", sev: "high", status: "Breach", go: { module: "Enterprise Risk", tab: "KRI Monitoring" } }));
  // mandatory treatments
  seedRisks.map(r => ({ ...r, res: residualClass(r.L + r.I, r.ctrl) })).filter(r => inScope(r.dept) && (r.res === "Active Management" || r.res === "Continuous Review")).forEach(r => items.push({ id: r.id, kind: "Risk treatment", title: r.title, sub: `${r.res} — treatment decision required`, due: r.review || "—", sev: r.res === "Active Management" ? "high" : "med", status: "Open", go: { module: "Enterprise Risk", tab: "Treatment" } }));
  // BIA approvals / drafts
  BIA_FULL.filter(b => inScope(b.control.department) && b.status !== "Approved").forEach(b => { const next = b.workflow.find(w => !w.done); items.push({ id: b.id, kind: "BIA workflow", title: `${b.control.department} BIA — ${b.status}`, sub: next ? `Next: ${next.stage} (${next.who})` : "In progress", due: b.control.nextReview, sev: b.status === "Not Started" ? "med" : "low", status: b.status, go: { module: "Business Continuity", tab: "Business Impact Analysis" } }); });
  // BCP tests due
  BCPS.filter(b => inScope(b.dept) && b.nextTest && b.nextTest <= "2026-06-30").forEach(b => items.push({ id: b.id, kind: "BCP exercise", title: `${b.process} test due`, sub: `Exercise scheduled ${b.nextTest}`, due: b.nextTest, sev: "med", status: "Scheduled", go: { module: "Business Continuity", tab: "Testing & Exercises" } }));
  const order = { high: 0, med: 1, low: 2 };
  return items.sort((a, b) => order[a.sev] - order[b.sev]);
};
