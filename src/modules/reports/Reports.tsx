// @ts-nocheck
import { useState } from "react";
import { ArrowRight, BarChart3, ChevronRight, Clock, FileText, Sparkles } from "lucide-react";
import { KeystoneMark } from "@/components/brand/KeystoneMark";
import { Card } from "@/components/ui/Card";
import { SectionTitle } from "@/components/ui/SectionTitle";
import { ACTIONS } from "@/data/actions";
import { SOA } from "@/data/assets";
import { BIA_ROWS } from "@/data/bia";
import { STANDARDS } from "@/data/constants";
import { KRIS, seedRisks } from "@/data/risks";
import { callAI } from "@/lib/ai";
import { riskInherent, riskResidual } from "@/lib/methodology";
import { toast } from "@/lib/toast";
import { integratedCompliance, standardCompliance, systemCompliance } from "@/lib/compliance";
import { RATE_COLORS, RES_COLORS } from "@/styles/theme";
import { gradCss } from "@/components/charts/gradients";

/* ════════════════════════ REPORTS MODULE ════════════════════════ */
export const Reports = ({ risks, navigate }) => {
  const [view, setView] = useState("catalog");
  const [narrative, setNarrative] = useState("");
  const [busy, setBusy] = useState(false);
  const enriched = (risks || seedRisks).map(r => ({ ...r, res: riskResidual(r), rating: riskInherent(r), score: r.L + r.I }));
  // Compliance figures are worked out from the requirements on record (see lib/compliance).
  const compSystems = systemCompliance(STANDARDS);
  const compAvg = integratedCompliance(compSystems);
  const stdPct = (id) => standardCompliance(STANDARDS.find(s => s.id === id)).pct;
  const am = enriched.filter(r => r.res === "Active Management");
  const cr = enriched.filter(r => r.res === "Continuous Review");
  const top = [...enriched].sort((a, b) => b.score - a.score).slice(0, 8);
  const overdue = ACTIONS.filter(a => a.status === "Overdue");
  const critProc = BIA_ROWS.filter(b => b.critical);
  const SEV = { "Active Management": 10, "Continuous Review": 7, "Periodic Monitoring": 4, "No Major Concern": 1 };
  const rmScore = Math.max(0, Math.round(100 - (am.length * 14 + cr.length * 6)));
  const today = new Date().toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });

  const genNarrative = async () => {
    setBusy(true); setNarrative("");
    const prompt = `You are a Chief Risk Officer writing the executive summary for a board risk & resilience committee pack. Write 3 short paragraphs (max ~140 words total), measured and professional, no markdown headings. Cover: overall posture, the most pressing exposures and what is being done, and assurance/forward look. Use these figures: Risk management score ${rmScore}%, ${am.length} risks under Active Management, ${cr.length} under Continuous Review; integrated compliance ${compAvg}% (${compSystems.map(s => `${s.name} ${s.pct}%`).join(", ")}); ${critProc.length} time-critical processes, BCM readiness 71%; ${overdue.length} overdue corrective actions; top risk: ${top[0].id} ${top[0].title} (${top[0].rating}). Refer to the organization generically as "the organization".`;
    try { setNarrative(await callAI(prompt, 500)); } catch (e) { setNarrative(`Could not generate the narrative — ${e?.code === "not_configured" ? "the AI service is not connected yet" : "the AI service was unreachable"}. The figures in the pack remain accurate; you can write the summary manually.`); }
    setBusy(false);
  };

  if (view === "board") {
    return (
      <div>
        <div className="flex items-center justify-between mb-4 print:hidden">
          <button onClick={() => setView("catalog")} className="text-sm text-teal-300 font-medium flex items-center gap-1 hover:underline"><ChevronRight size={14} className="rotate-180" /> All reports</button>
          <div className="flex gap-2">
            <button onClick={genNarrative} disabled={busy} className="text-sm font-semibold text-white bg-violet-600 hover:bg-violet-700 disabled:opacity-50 rounded-xl px-4 py-2 flex items-center gap-1.5 transition-colors">{busy ? <><Clock size={14} className="animate-spin" /> Drafting…</> : <><Sparkles size={14} /> Draft narrative with AI</>}</button>
            <button onClick={() => window.print()} className="text-sm font-semibold text-white btn-primary rounded-xl px-4 py-2 flex items-center gap-1.5 transition-colors"><FileText size={14} /> Export / Print PDF</button>
          </div>
        </div>

        <div className="bg-slate-800 rounded-2xl border border-slate-700 print:border-0 max-w-3xl mx-auto" id="board-pack">
          <div className="p-8 border-b border-slate-700">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <KeystoneMark size={44} />
                <div><div className="font-bold text-slate-100 text-lg leading-tight">Risk & Resilience Committee Pack</div><div className="text-sm text-slate-500">Demo Organization · {today}</div></div>
              </div>
              <div className="text-right text-xs text-slate-400">Keystone GRC<br />Confidential — Board use</div>
            </div>
          </div>

          <div className="p-8 space-y-7">
            <section>
              <div className="text-xs font-bold uppercase tracking-wider text-teal-300 mb-2">Executive summary</div>
              {narrative ? <div className="text-sm text-slate-200 leading-relaxed whitespace-pre-line">{narrative}</div>
                : <div className="text-sm text-slate-400 italic">Click "Draft narrative with AI" to generate a board-ready executive summary from the live figures, or write your own. The data sections below populate automatically.</div>}
            </section>

            <section>
              <div className="text-xs font-bold uppercase tracking-wider text-teal-300 mb-3">Posture at a glance</div>
              <div className="grid grid-cols-4 gap-3">
                {[["Risk management", rmScore + "%"], ["Compliance", compAvg + "%"], ["BCM readiness", "71%"], ["InfoSec posture", Math.round((SOA.filter(s => s.impl === "Implemented").length / SOA.length) * 100) + "%"]].map(([l, v]) => (
                  <div key={l} className="rounded-xl bg-inset-2 p-3 text-center"><div className="text-2xl font-bold text-slate-100">{v}</div><div className="text-xs text-slate-500 mt-0.5">{l}</div></div>
                ))}
              </div>
            </section>

            <section>
              <div className="text-xs font-bold uppercase tracking-wider text-teal-300 mb-3">Top risks</div>
              <table className="w-full text-sm">
                <thead><tr className="text-left text-xs text-slate-400 border-b border-slate-700">{["Risk", "Title", "Rating", "Residual"].map(h => <th key={h} className="py-2 font-medium">{h}</th>)}</tr></thead>
                <tbody>
                  {top.slice(0, 6).map(r => (
                    <tr key={r.id} className="border-b border-line">
                      <td className="py-2 font-mono text-xs text-slate-500">{r.id}</td>
                      <td className="py-2 text-slate-200">{r.title}</td>
                      <td className="py-2"><span className="text-xs font-semibold" style={{ color: RATE_COLORS[r.rating].text }}>{r.rating}</span></td>
                      <td className="py-2"><span className="text-xs font-medium" style={{ color: RES_COLORS[r.res].text }}>{r.res}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>

            <div className="grid grid-cols-2 gap-6">
              <section>
                <div className="text-xs font-bold uppercase tracking-wider text-teal-300 mb-2">Compliance by standard</div>
                {STANDARDS.map(s => (
                  <div key={s.id} className="mb-2"><div className="flex justify-between text-xs mb-1"><span className="text-slate-300">{s.name}</span><span className="font-semibold text-slate-100">{stdPct(s.id)}%</span></div><div className="h-1.5 bg-inset-2 rounded-full overflow-hidden"><div className="h-full rounded-full" style={{ width: stdPct(s.id) + "%", background: gradCss("#4a57a8") }} /></div></div>
                ))}
                <div className="text-[11px] text-slate-500 mt-2">Integrated compliance {compAvg}%: the average of risk management, business continuity and information security. A requirement counts in full when met and half when partly met.</div>
              </section>
              <section>
                <div className="text-xs font-bold uppercase tracking-wider text-teal-300 mb-2">Attention required</div>
                <ul className="text-sm text-slate-200 space-y-1.5">
                  <li className="flex justify-between"><span>Risks under Active Management</span><span className="font-semibold">{am.length}</span></li>
                  <li className="flex justify-between"><span>Continuous Review</span><span className="font-semibold">{cr.length}</span></li>
                  <li className="flex justify-between"><span>Overdue corrective actions</span><span className="font-semibold text-rose-300">{overdue.length}</span></li>
                  <li className="flex justify-between"><span>Time-critical processes</span><span className="font-semibold">{critProc.length}</span></li>
                  <li className="flex justify-between"><span>KRI breaches (red)</span><span className="font-semibold text-rose-300">{KRIS.filter(k => k.status === "Red").length}</span></li>
                </ul>
              </section>
            </div>

            <section>
              <div className="text-xs font-bold uppercase tracking-wider text-teal-300 mb-2">Recommendation</div>
              <p className="text-sm text-slate-200 leading-relaxed">The committee is asked to note the posture above, endorse continued treatment of the {am.length} Active-Management risks, and direct closure of the {overdue.length} overdue corrective actions within 30 days. No change to risk appetite is proposed this period.</p>
            </section>
          </div>
          <div className="px-8 py-4 border-t border-slate-700 text-xs text-slate-400 flex justify-between"><span>Generated by Keystone GRC · {today}</span><span>All figures illustrative</span></div>
        </div>
        <style>{`@media print{body *{visibility:hidden}#board-pack,#board-pack *{visibility:visible}#board-pack{position:absolute;left:0;top:0;width:100%}}`}</style>
      </div>
    );
  }

  return (
    <div>
      <SectionTitle icon={BarChart3} title="Reports & Analytics" sub="Generate board-ready packs and standard reports. The executive pack composes live figures into a print-ready PDF with an AI-drafted narrative." />
      <Card className="p-5 mb-4" onClick={() => setView("board")}>
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-teal-700 flex items-center justify-center flex-shrink-0"><FileText size={22} className="text-white" /></div>
          <div className="flex-1">
            <div className="font-semibold text-slate-100">Executive Risk & Resilience Committee Pack</div>
            <p className="text-sm text-slate-500 mt-0.5">Posture, top risks, compliance, attention items and recommendation — composed live, with an AI executive summary and one-click PDF export.</p>
          </div>
          <div className="flex items-center gap-1.5 text-sm font-semibold text-teal-300"><Sparkles size={15} /> Open <ArrowRight size={15} /></div>
        </div>
      </Card>
      <div className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2 px-1">Standard reports</div>
      <div className="grid md:grid-cols-3 gap-3">
        {[
          { t: "Department risk profile", d: "Per-department register extract, treatment status, KRIs, champion compliance.", a: "Department heads · monthly" },
          { t: "BCM readiness report", d: "BIA coverage, critical processes, RTO/MTPD gaps, test results, vendor continuity.", a: "BCM Specialist · quarterly" },
          { t: "InfoSec posture report", d: "Risk by CIA, SoA status, vulnerability exposure, incidents, treatment progress.", a: "CISO · monthly" },
          { t: "Compliance evidence pack", d: "Clause-by-clause status with evidence index per standard — audit-ready.", a: "Internal Audit · on demand" },
          { t: "Corrective action ageing", d: "Open/overdue actions by source, owner and priority with escalation flags.", a: "GRC Owner · weekly" },
          { t: "KRI trend report", d: "Indicator movement, breaches and forecast against thresholds.", a: "Risk Committee · monthly" },
        ].map(r => (
          <Card key={r.t} className="p-5">
            <FileText size={18} className="text-teal-300 mb-2" />
            <div className="font-semibold text-slate-100 text-sm">{r.t}</div>
            <p className="text-sm text-slate-500 mt-1">{r.d}</p>
            <div className="text-xs text-slate-400 mt-2">{r.a}</div>
            <div className="flex gap-2 mt-3">
              <button onClick={() => toast(`${r.t} exported to Excel (demo)`, "success")} className="text-xs font-medium text-teal-300 bg-teal-900 hover:bg-teal-900 rounded-lg px-2.5 py-1.5 transition-colors">Export Excel</button>
              <button onClick={() => toast(`${r.t} exported to PDF (demo)`, "success")} className="text-xs font-medium text-slate-300 bg-inset-2 hover:bg-slate-600 rounded-lg px-2.5 py-1.5 transition-colors">Export PDF</button>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
};
