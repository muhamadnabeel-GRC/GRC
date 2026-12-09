// @ts-nocheck
import { useState } from "react";
import { BookOpen } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { SectionTitle } from "@/components/ui/SectionTitle";
import { STANDARDS } from "@/data/constants";

/* ════════════════════════ COMPLIANCE MODULE ════════════════════════ */
export const Compliance = () => {
  const [std, setStd] = useState(STANDARDS[0].id);
  const cur = STANDARDS.find(s => s.id === std);
  const stColor = (s) => s === "Compliant" ? "bg-emerald-900 text-emerald-300" : s === "Partial" ? "bg-amber-900 text-amber-300" : "bg-rose-900 text-rose-300";
  return (
    <div>
      <SectionTitle icon={BookOpen} title="Compliance Mapping" sub="Clauses map to live operational records — registers, BIAs, SoA, controls — never to a static checklist." />
      <div className="grid md:grid-cols-4 gap-3 mb-5">
        {STANDARDS.map(s => (
          <Card key={s.id} className={`p-4 ${std === s.id ? "border-teal-600 ring-1 ring-teal-600" : ""}`} onClick={() => setStd(s.id)}>
            <div className="flex justify-between items-start"><div className="font-semibold text-slate-100">{s.name}</div><span className="text-lg font-semibold" style={{ color: s.score >= 75 ? "#1a7a52" : "#a16207" }}>{s.score}%</span></div>
            <div className="text-xs text-slate-400">{s.scope}</div>
            <div className="h-1.5 bg-slate-700 rounded-full overflow-hidden mt-2"><div className="h-full rounded-full" style={{ width: s.score + "%", background: "#2dd4bf" }} /></div>
          </Card>
        ))}
      </div>
      <Card className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr className="text-left text-xs text-slate-400 uppercase tracking-wide">{["Clause", "Requirement", "Linked operational record", "Responsible role", "Status", "Evidence", "Next review"].map(h => <th key={h} className="px-4 py-3 font-medium whitespace-nowrap">{h}</th>)}</tr></thead>
          <tbody>
            {cur.clauses.map(c => (
              <tr key={c.ref} className="border-t border-slate-700">
                <td className="px-4 py-3 font-mono text-xs text-slate-500">{c.ref}</td>
                <td className="px-4 py-3 text-slate-100 max-w-xs">{c.req}</td>
                <td className="px-4 py-3 text-xs text-teal-300">{c.linked}</td>
                <td className="px-4 py-3 text-slate-500 whitespace-nowrap">{c.role}</td>
                <td className="px-4 py-3"><span className={`text-xs rounded-full px-2 py-0.5 font-medium ${stColor(c.status)}`}>{c.status}</span></td>
                <td className="px-4 py-3"><span className={`text-xs rounded-full px-2 py-0.5 ${c.evidence === "Current" ? "bg-emerald-900 text-emerald-300" : c.evidence === "Missing" ? "bg-rose-900 text-rose-300" : "bg-slate-700 text-slate-500"}`}>{c.evidence}</span></td>
                <td className="px-4 py-3 text-xs text-slate-500">{c.next}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="px-4 py-3 text-xs text-slate-400 border-t border-slate-700">Gaps automatically raise corrective actions (e.g. ISO 22301 8.5 → CA-028) with an accountable owner and approval route. New standards can be added by the administrator and mapped the same way.</div>
      </Card>
    </div>
  );
};
