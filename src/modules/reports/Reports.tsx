"use client";
import { useState } from "react";
import { Activity, ArrowRight, BarChart3, BookOpen, ChevronRight, Clock, Download, FileText, Lock, Printer, Scale, Shield, Sparkles, TrendingUp, Wrench } from "lucide-react";
import { KeystoneMark } from "@/components/brand/KeystoneMark";
import { PRODUCT_NAME, Wordmark } from "@/components/brand/Wordmark";
import { FeatureTile } from "@/components/ui/FeatureTile";
import { SectionTitle } from "@/components/ui/SectionTitle";
import { continuityReadiness, toBiaRows } from "@/lib/continuity";
import { soaCounts, soaInForce } from "@/lib/isms";
import { useBcm } from "@/store/bcm";
import { useIsms } from "@/store/isms";
import { STANDARDS } from "@/data/constants";
import { KRIS, seedRisks } from "@/data/risks";
import { dueDate, isOverdue, statusOf, trackerRows, trackerSummary } from "@/lib/actions";
import { callAI } from "@/lib/ai";
import { actionsCsv, complianceCsv } from "@/lib/assurance";
import { riskInherent, riskResidual } from "@/lib/methodology";
import { registerCsv, registerRows } from "@/lib/riskRegister";
import { appetiteSummary, officialRisks } from "@/lib/riskWorkflow";
import { appetiteStatement } from "@/lib/settings";
import { toast } from "@/lib/toast";
import { integratedCompliance, standardCompliance, systemCompliance } from "@/lib/compliance";
import { AppetiteReport } from "@/modules/reports/AppetiteReport";
import { downloadCsv } from "@/modules/reports/download";
import { useAssessedStandards, useAssurance } from "@/store/assurance";
import { useGrc } from "@/store/grc";
import { RATE_COLORS, RES_COLORS } from "@/styles/theme";
import { gradCss } from "@/components/charts/gradients";
import type { Navigate, Risk } from "@/types/domain";

type View = "catalog" | "board" | "appetite";

/** Prints only the report on screen, without the menu and the buttons around it. */
const printOnly = (id: string) => `@media print{body *{visibility:hidden}#${id},#${id} *{visibility:visible}#${id}{position:absolute;left:0;top:0;width:100%}}`;
const pillBtn = "inline-flex items-center gap-1.5 text-xs font-semibold rounded-full border border-line bg-white px-3 py-1.5 text-slate-100 hover:border-slate-500 transition-colors";

/* ════════════════════════ REPORTS MODULE ════════════════════════ */
export const Reports = ({ risks, navigate }: { risks: Risk[]; navigate: Navigate }) => {
  const [view, setView] = useState<View>("catalog");
  const [narrative, setNarrative] = useState("");
  const [busy, setBusy] = useState(false);
  const actions = useGrc((s) => s.actions);
  const incidents = useGrc((s) => s.incidents);
  const settings = useGrc((s) => s.settings);
  // Continuity readiness and the security control figure are worked out from the live records.
  const analyses = useBcm((b) => b.analyses);
  const plans = useBcm((b) => b.plans);
  const exercises = useBcm((b) => b.exercises);
  const soa = useIsms((i) => i.soa);
  const readiness = continuityReadiness({ analyses, plans, exercises }, new Date().toISOString().slice(0, 10));
  const sc = soaCounts(soaInForce(soa));
  const secPct = sc.applicable ? Math.round((sc.implemented / sc.applicable) * 100) : 0;
  const assessments = useAssurance((s) => s.assessments);
  // Compliance figures are worked out from the requirements as assessed (see lib/compliance).
  const standards = useAssessedStandards();

  /** The reporting date: every figure on this page is the position on this day. */
  const todayIso = new Date().toISOString().slice(0, 10);
  const today = new Date().toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });

  // Only risks with a released assessment are reported; drafts and work in progress are left out.
  const official = officialRisks(risks || seedRisks);
  const enriched = official.map((r) => ({ ...r, res: riskResidual(r), rating: riskInherent(r), score: r.L + r.I }));
  const compSystems = systemCompliance(standards);
  const compAvg = integratedCompliance(compSystems);
  const stdPct = (id: string) => { const s = standards.find((x) => x.id === id); return s ? standardCompliance(s).pct : 0; };
  const am = enriched.filter((r) => r.res === "Active Management");
  const cr = enriched.filter((r) => r.res === "Continuous Review");
  const top = [...enriched].sort((a, b) => b.score - a.score).slice(0, 8);
  // Counted from the same list as the Corrective Actions tracker: actions raised there, in incident cases and in treatment plans.
  const tracker = trackerSummary(trackerRows(actions, incidents, risks || seedRisks, todayIso), todayIso.slice(0, 4));
  const overdue = { length: tracker.overdue };
  const critProc = toBiaRows(analyses).filter((b) => b.critical);
  const appetite = appetiteSummary(risks || seedRisks, settings, todayIso);
  // Share of assessed risks that are within the appetite limit.
  const rmScore = appetite.assessed ? Math.round((appetite.within / appetite.assessed) * 100) : 0;

  const genNarrative = async () => {
    setBusy(true); setNarrative("");
    const prompt = `You are a Chief Risk Officer writing the executive summary for a board risk & resilience committee pack. Write 3 short paragraphs (max ~140 words total), measured and professional, no markdown headings. Cover: overall posture, the most pressing exposures and what is being done, and assurance/forward look. Use these figures: Risk management score ${rmScore}%, ${am.length} risks under Active Management, ${cr.length} under Continuous Review; ${appetite.above} risks above appetite of which ${appetite.noPlan} have no approved plan, ${appetite.overdue} have overdue treatment and ${appetite.accepted} are accepted; integrated compliance ${compAvg}% (${compSystems.map(s => `${s.name} ${s.pct}%`).join(", ")}); ${critProc.length} time-critical processes, continuity readiness ${readiness.pct}% (${readiness.ready} of ${readiness.total} critical and high processes have an approved impact analysis, an approved plan and a passed exercise in the last 12 months); ${overdue.length} overdue corrective actions${top[0] ? `; top risk: ${top[0].id} ${top[0].title} (${top[0].rating})` : ""}. Refer to the organization generically as "the organization".`;
    try { setNarrative(await callAI(prompt, 500)); } catch (e) { setNarrative(`The summary could not be drafted: ${(e as { code?: string })?.code === "not_configured" ? "the AI service is not connected" : "the AI service could not be reached"}. The figures in the pack are not affected; the summary can be written by hand.`); }
    setBusy(false);
  };

  const exportRegister = () => {
    downloadCsv(`risk-register-${todayIso}.csv`, registerCsv(registerRows(official)));
    toast(`Risk register downloaded: ${official.length} risks with a released assessment, as at ${todayIso}.`, "success");
  };
  const exportActions = () => {
    downloadCsv(`corrective-actions-${todayIso}.csv`, actionsCsv(actions, (a) => ({ status: statusOf(a), due: dueDate(a), overdue: isOverdue(a, todayIso) })));
    toast(`Corrective actions downloaded: ${actions.length} actions, as at ${todayIso}.`, "success");
  };
  const exportCompliance = () => {
    downloadCsv(`compliance-status-${todayIso}.csv`, complianceCsv(STANDARDS, assessments));
    toast(`Compliance status downloaded: ${STANDARDS.reduce((n, s) => n + s.clauses.length, 0)} requirements, as at ${todayIso}.`, "success");
  };

  const back = <button onClick={() => setView("catalog")} className="text-sm text-teal-300 font-medium flex items-center gap-1 hover:underline"><ChevronRight size={14} className="rotate-180" /> All reports</button>;
  const printBtn = <button onClick={() => window.print()} className="text-sm font-semibold text-white btn-primary rounded-xl px-4 py-2 flex items-center gap-1.5 transition-colors"><Printer size={14} /> Print or save as PDF</button>;

  if (view === "appetite") {
    return (
      <div>
        <div className="flex items-center justify-between mb-4 print:hidden">{back}{printBtn}</div>
        <div className="bg-slate-800 rounded-2xl border border-slate-700 print:border-0 max-w-4xl mx-auto" id="appetite-pack">
          <div className="p-8 border-b border-slate-700 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <KeystoneMark size={44} />
              <div><div className="font-bold text-slate-100 text-lg leading-tight">Risk appetite report</div><div className="text-sm text-slate-500">Demo Organization · position as at {today}</div></div>
            </div>
            <div className="text-right text-xs text-slate-400"><Wordmark className="font-semibold text-slate-100" /><br />Reporting date {todayIso}</div>
          </div>
          <div className="p-8"><AppetiteReport risks={risks || seedRisks} settings={settings} today={todayIso} /></div>
          <div className="px-8 py-4 border-t border-slate-700 text-xs text-slate-400 flex justify-between gap-4"><span>Worked out by {PRODUCT_NAME} on {today} from the risk register</span><span>The register in this prototype includes sample data</span></div>
        </div>
        <style>{printOnly("appetite-pack")}</style>
      </div>
    );
  }

  if (view === "board") {
    return (
      <div>
        <div className="flex items-center justify-between mb-4 print:hidden">
          {back}
          <div className="flex gap-2">
            <button onClick={genNarrative} disabled={busy} className="text-sm font-semibold text-white bg-violet-600 hover:bg-violet-700 disabled:opacity-50 rounded-xl px-4 py-2 flex items-center gap-1.5 transition-colors">{busy ? <><Clock size={14} className="animate-spin" /> Drafting…</> : <><Sparkles size={14} /> Draft narrative with AI</>}</button>
            {printBtn}
          </div>
        </div>

        <div className="bg-slate-800 rounded-2xl border border-slate-700 print:border-0 max-w-3xl mx-auto" id="board-pack">
          <div className="p-8 border-b border-slate-700">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <KeystoneMark size={44} />
                <div><div className="font-bold text-slate-100 text-lg leading-tight">Risk & Resilience Committee Pack</div><div className="text-sm text-slate-500">Demo Organization · position as at {today}</div></div>
              </div>
              <div className="text-right text-xs text-slate-400"><Wordmark className="font-semibold text-slate-100" /><br />Confidential — Board use</div>
            </div>
          </div>

          <div className="p-8 space-y-7">
            <section>
              <div className="text-xs font-bold uppercase tracking-wider text-teal-300 mb-2">Executive summary</div>
              {narrative ? <div className="text-sm text-slate-200 leading-relaxed whitespace-pre-line">{narrative}</div>
                : <div className="text-sm text-slate-400 italic">No summary yet. Choose “Draft narrative with AI” to have one drafted from the figures below (it needs the AI service to be connected), or write your own after printing. The sections below are filled in from the records.</div>}
            </section>

            <section>
              <div className="text-xs font-bold uppercase tracking-wider text-teal-300 mb-3">Posture at a glance</div>
              <div className="grid grid-cols-4 gap-3">
                {[["Risks within appetite", rmScore + "%"], ["Compliance", compAvg + "%"], ["Continuity readiness", readiness.pct + "%"], ["Security controls implemented", secPct + "%"]].map(([l, v]) => (
                  <div key={l} className="rounded-xl bg-inset-2 p-3 text-center"><div className="text-2xl font-bold text-slate-100">{v}</div><div className="text-xs text-slate-500 mt-0.5">{l}</div></div>
                ))}
              </div>
            </section>

            <section data-pack-appetite>
              <div className="text-xs font-bold uppercase tracking-wider text-teal-300 mb-2">Risk appetite</div>
              <p className="text-sm text-slate-200">{appetiteStatement(settings)}</p>
              <ul className="text-sm text-slate-200 space-y-1.5 mt-3">
                <li className="flex justify-between"><span>Risks with a released assessment</span><span className="font-semibold">{appetite.assessed}</span></li>
                <li className="flex justify-between"><span>Within appetite</span><span className="font-semibold">{appetite.within}</span></li>
                <li className="flex justify-between"><span>Above appetite, approved plan in progress or completed</span><span className="font-semibold">{appetite.treating}</span></li>
                <li className="flex justify-between"><span>Above appetite, no approved plan</span><span className="font-semibold text-rose-300">{appetite.noPlan}</span></li>
                <li className="flex justify-between"><span>Above appetite, treatment overdue</span><span className="font-semibold text-rose-300">{appetite.overdue}</span></li>
                <li className="flex justify-between"><span>Above appetite, accepted and not expired</span><span className="font-semibold">{appetite.accepted}</span></li>
              </ul>
              <div className="text-[11px] text-slate-500 mt-2">Position as at {todayIso}, rules version {settings.version}. Each risk above appetite, with its deadline, is listed in the Risk appetite report.</div>
            </section>

            <section>
              <div className="text-xs font-bold uppercase tracking-wider text-teal-300 mb-3">Top risks</div>
              <table className="w-full text-sm">
                <thead><tr className="text-left text-xs text-slate-400 border-b border-slate-700">{["Risk", "Title", "Inherent rating", "Residual level"].map(h => <th key={h} className="py-2 font-medium">{h}</th>)}</tr></thead>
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
              <div className="text-[11px] text-slate-500 mt-2">The six risks with the highest inherent score (impact plus likelihood), from released assessments only.</div>
            </section>

            <div className="grid grid-cols-2 gap-6">
              <section>
                <div className="text-xs font-bold uppercase tracking-wider text-teal-300 mb-2">Compliance by standard</div>
                {standards.map(s => (
                  <div key={s.id} className="mb-2"><div className="flex justify-between text-xs mb-1"><span className="text-slate-300">{s.name}</span><span className="font-semibold text-slate-100">{stdPct(s.id)}%</span></div><div className="h-1.5 bg-inset-2 rounded-full overflow-hidden"><div className="h-full rounded-full" style={{ width: stdPct(s.id) + "%", background: gradCss("#4a57a8") }} /></div></div>
                ))}
                <div className="text-[11px] text-slate-500 mt-2">Integrated compliance {compAvg}%: the average of risk management, business continuity and information security. A requirement counts in full when met and half when partly met.</div>
              </section>
              <section>
                <div className="text-xs font-bold uppercase tracking-wider text-teal-300 mb-2">Attention required</div>
                <ul className="text-sm text-slate-200 space-y-1.5">
                  <li className="flex justify-between"><span>Risks under Active Management</span><span className="font-semibold">{am.length}</span></li>
                  <li className="flex justify-between"><span>Risks under Continuous Review</span><span className="font-semibold">{cr.length}</span></li>
                  <li className="flex justify-between"><span>Actions overdue (all sources)</span><span className="font-semibold text-rose-300">{overdue.length}</span></li>
                  <li className="flex justify-between"><span>Time-critical processes</span><span className="font-semibold">{critProc.length}</span></li>
                  <li className="flex justify-between"><span>Risk indicators in breach (sample)</span><span className="font-semibold text-rose-300">{KRIS.filter(k => k.status === "Red").length}</span></li>
                </ul>
              </section>
            </div>

            <section>
              <div className="text-xs font-bold uppercase tracking-wider text-teal-300 mb-2">For the committee</div>
              <p className="text-sm text-slate-200 leading-relaxed">The committee is asked to note the position above: {am.length} {am.length === 1 ? "risk" : "risks"} under Active Management, {appetite.noPlan} above appetite with no approved plan, {appetite.overdue} with overdue treatment and {overdue.length} overdue corrective {overdue.length === 1 ? "action" : "actions"}. Decisions taken are recorded under Governance, Decisions.</p>
            </section>
          </div>
          <div className="px-8 py-4 border-t border-slate-700 text-xs text-slate-400 flex justify-between gap-4"><span>Worked out by {PRODUCT_NAME} on {today}</span><span>The records in this prototype include sample data</span></div>
        </div>
        <style>{printOnly("board-pack")}</style>
      </div>
    );
  }

  return (
    <div>
      <SectionTitle icon={BarChart3} title="Reports & Analytics" sub={`The board pack, the risk appetite report and downloads of the registers. Every figure is the position as at ${today}.`} />
      <button type="button" data-open-pack onClick={() => setView("board")} className="tile-link glass-card relative w-full text-left rounded-2xl overflow-hidden mb-5">
        <span className="absolute inset-0 pointer-events-none" style={{ background: "linear-gradient(100deg, rgba(40,161,145,0.13), rgba(96,104,188,0.08) 45%, rgba(255,255,255,0) 75%)" }} />
        <span className="relative flex flex-wrap items-center gap-4 p-5">
          <span className="w-14 h-14 rounded-2xl flex items-center justify-center text-white flex-shrink-0" style={{ background: "linear-gradient(135deg, #52c1ad, #1f6f78 55%, #1f2a52)", boxShadow: "0 12px 20px -12px rgba(31,42,82,0.8)" }}><FileText size={24} /></span>
          <span className="min-w-[14rem] flex-1">
            <span className="block text-[11px] font-semibold tracking-[0.18em] uppercase" style={{ color: "#00655d" }}>Board pack</span>
            <span className="block text-lg font-semibold text-slate-50 leading-tight mt-0.5">Executive Risk & Resilience Committee Pack</span>
            <span className="block text-sm text-slate-400 mt-1">Posture, risk appetite, top risks, compliance and what needs attention, worked out from the records and ready to print or save as PDF.</span>
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold text-white btn-primary"><Sparkles size={15} /> Open the pack <ArrowRight size={15} className="tile-link-arrow" /></span>
        </span>
      </button>

      <div className="flex items-center gap-3 mb-3">
        <span className="text-xs font-semibold uppercase tracking-[0.08em] text-slate-400">Reports and downloads</span>
        <span className="h-px flex-1 bg-inset-2" />
        <span className="text-xs text-slate-500">as at {todayIso}</span>
      </div>
      <div className="grid md:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
        <FeatureTile icon={Scale} tone="teal" title="Risk appetite report" text="The appetite rule, the counts, every risk above appetite with its deadline, accepted risks and overdue reviews."
          meta={`${appetite.above} above appetite · ${appetite.noPlan} with no approved plan · ${appetite.overdue} with overdue treatment`} cta="Open the report" onClick={() => setView("appetite")} />
        <FeatureTile icon={Shield} tone="progress" title="Risk register" text="Every risk with a released assessment, with all the register columns." meta={`${official.length} risks · drafts and unreleased assessments are left out`}>
          <button onClick={exportRegister} data-export="register" className={pillBtn}><Download size={12} /> Download CSV</button>
        </FeatureTile>
        <FeatureTile icon={Wrench} tone="attention" title="Corrective actions" text="Every corrective action with its source, owner, dates, status, evidence and verification." meta={`${actions.length} actions raised in the tracker · ${actions.filter((a) => isOverdue(a, todayIso)).length} overdue`}>
          <button onClick={exportActions} data-export="actions" className={pillBtn}><Download size={12} /> Download CSV</button>
        </FeatureTile>
        <FeatureTile icon={BookOpen} tone="neutral" title="Compliance status" text="Each requirement of the four standards with its status, evidence reference, assessor and next review." meta={`Integrated compliance ${compAvg}%`}>
          <button onClick={exportCompliance} data-export="compliance" className={pillBtn}><Download size={12} /> Download CSV</button>
        </FeatureTile>
      </div>
      <p className="text-xs text-slate-500 mb-6 -mt-3">A CSV file opens in any spreadsheet program. To get a PDF, open a report and choose “Print or save as PDF”, then pick “Save as PDF” as the printer.</p>

      <div className="flex items-center gap-3 mb-3">
        <span className="text-xs font-semibold uppercase tracking-[0.08em] text-slate-400">On screen only</span>
        <span className="h-px flex-1 bg-inset-2" />
        <span className="text-xs text-slate-500">no export in this prototype</span>
      </div>
      <div className="grid md:grid-cols-3 gap-4">
        <FeatureTile icon={Activity} tone="progress" title="Business continuity readiness" text="Impact analysis coverage, critical processes, recovery gaps and test results." cta="Open the continuity dashboard" onClick={() => navigate({ module: "Dashboard", tab: "Business Continuity" })} />
        <FeatureTile icon={Lock} tone="plum" title="Information security posture" text="Asset risk, control status and treatment progress." cta="Open the security dashboard" onClick={() => navigate({ module: "Dashboard", tab: "Information Security" })} />
        <FeatureTile icon={TrendingUp} tone="done" title="Risk indicator trends" text="How each indicator is moving against its thresholds." cta="Open indicator monitoring" onClick={() => navigate({ module: "Enterprise Risk", tab: "KRI Monitoring" })} />
      </div>
    </div>
  );
};
