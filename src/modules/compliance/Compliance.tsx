// @ts-nocheck
import { useState } from "react";
import { BookOpen, ListChecks } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { SectionTitle } from "@/components/ui/SectionTitle";
import { InfoTip } from "@/components/ui/InfoTip";
import { STANDARDS } from "@/data/constants";
import { STATE_LABEL, requirementState, standardCompliance } from "@/lib/compliance";
import { REQUIREMENT_COLORS } from "@/styles/theme";
import { CardBand } from "@/components/ui/CardBand";

/* ════════════════════════ COMPLIANCE MODULE ════════════════════════ */
export const Compliance = () => {
  const [std, setStd] = useState(STANDARDS[0].id);
  const cur = STANDARDS.find(s => s.id === std);
  return (
    <div>
      <SectionTitle icon={BookOpen} title="Compliance Mapping" sub="Clauses map to live operational records — registers, BIAs, SoA, controls — never to a static checklist." />
      <p className="text-xs text-slate-400 mb-3 flex items-center gap-1.5">Each percentage is worked out from the requirements listed below it: met counts in full, partly met counts half, not met counts nothing. <InfoTip k="compliancePct" /></p>
      <div className="grid md:grid-cols-4 gap-3 mb-5">
        {STANDARDS.map(s => {
          const c = standardCompliance(s);
          return (
            <Card key={s.id} className={`p-4 ${std === s.id ? "border-teal-600 ring-1 ring-teal-600" : ""}`} onClick={() => setStd(s.id)}>
              <div className="flex justify-between items-start"><div className="font-semibold text-slate-100">{s.name}</div><span className="text-lg font-semibold text-slate-50 tabular-nums">{c.pct}%</span></div>
              <div className="text-xs text-slate-400">{s.scope}</div>
              <div className="flex h-1.5 gap-[2px] mt-2.5">
                {["met", "partly", "notMet"].filter(k => c[k] > 0).map(k => <span key={k} className="h-full rounded-full" style={{ flexGrow: c[k], flexBasis: 0, background: REQUIREMENT_COLORS[k].fill }} />)}
              </div>
              <div className="text-[11px] text-slate-500 mt-1.5">{c.met} met · {c.partly} partly met · {c.notMet} not met</div>
            </Card>
          );
        })}
      </div>
      <Card className="overflow-hidden">
        <CardBand pad={0} flush icon={ListChecks} tone="teal" title={<>Requirements of {cur.name}</>} hint="Each requirement, the record that shows it is met, and who is responsible. Choose another standard above to switch." count={cur.clauses.length} />
        <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr className="text-left text-xs text-slate-400 uppercase tracking-wide">{["Clause", "Requirement", "Linked operational record", "Responsible role", "Status", "Evidence", "Next review"].map(h => <th key={h} className="px-4 py-3 font-medium whitespace-nowrap">{h}</th>)}</tr></thead>
          <tbody>
            {cur.clauses.map(c => (
              <tr key={c.ref} className="border-t border-slate-700">
                <td className="px-4 py-3 font-mono text-xs text-slate-500">{c.ref}</td>
                <td className="px-4 py-3 text-slate-100 max-w-xs">{c.req}</td>
                <td className="px-4 py-3 text-xs text-teal-300">{c.linked}</td>
                <td className="px-4 py-3 text-slate-500 whitespace-nowrap">{c.role}</td>
                <td className="px-4 py-3"><span className="text-xs rounded-full px-2 py-0.5 font-medium whitespace-nowrap" style={{ background: REQUIREMENT_COLORS[requirementState(c.status)].bg, color: REQUIREMENT_COLORS[requirementState(c.status)].text }}>{STATE_LABEL[requirementState(c.status)]}</span></td>
                <td className="px-4 py-3"><span className={`text-xs rounded-full px-2 py-0.5 ${c.evidence === "Current" ? "bg-emerald-900 text-emerald-300" : c.evidence === "Missing" ? "bg-rose-900 text-rose-300" : "bg-inset-2 text-slate-500"}`}>{c.evidence}</span></td>
                <td className="px-4 py-3 text-xs text-slate-500">{c.next}</td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
        <div className="px-4 py-3 text-xs text-slate-400 border-t border-slate-700">Gaps automatically raise corrective actions (e.g. ISO 22301 8.5 → CA-028) with an accountable owner and approval route. New standards can be added by the administrator and mapped the same way.</div>
      </Card>
    </div>
  );
};
