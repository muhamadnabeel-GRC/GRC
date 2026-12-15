"use client";
import { Fragment, useState } from "react";
import { ArrowRight, CalendarRange, ChevronDown, ChevronRight, Download } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { CardBand } from "@/components/ui/CardBand";
import { InfoTip, MoreInfo } from "@/components/ui/InfoTip";
import { DEPTS } from "@/data/org";
import { ACTIVITIES, annualCsv, annualProgramme, annualTotals, programmeYears, type ActivityKey, type CycleCell, type CycleTone } from "@/lib/annual";
import { dayText } from "@/lib/competence";
import { toast } from "@/lib/toast";
import { ghostBtn } from "@/modules/erm/parts";
import { downloadCsv } from "@/modules/reports/download";
import { useBcm } from "@/store/bcm";
import { useCompetence } from "@/store/competence";
import { useGrc } from "@/store/grc";
import { SYSTEM_COLORS } from "@/styles/theme";
import type { Navigate, NavTarget } from "@/types/domain";

const TONE: Record<CycleTone, string> = { ok: "bg-emerald-900 text-emerald-300", warn: "bg-amber-900 text-amber-300", bad: "bg-rose-900 text-rose-300", muted: "bg-inset-2 text-slate-400" };
const WHERE: Record<ActivityKey, { to: NavTarget; label: string }> = {
  bia: { to: { module: "Business Continuity", tab: "Business Impact Analysis" }, label: "Open the impact analyses" },
  register: { to: { module: "Enterprise Risk", tab: "Risk Register" }, label: "Open the risk register" },
  champion: { to: { module: "Governance", tab: "Champions & competence" }, label: "Open champions and competence" },
  training: { to: { module: "Governance", tab: "Champions & competence" }, label: "Open the training sessions" },
};

/** One cell of the year: the state in words, and the date it was done or is due. */
export const CycleChip = ({ c }: { c: CycleCell }) => (
  <span title={c.detail} className="inline-flex flex-col items-start gap-0.5">
    <span className={`text-[11px] font-medium rounded-full px-2 py-0.5 whitespace-nowrap ${TONE[c.tone]}`}>{c.text}</span>
    {c.when && <span className="text-[10px] text-slate-500 pl-2 whitespace-nowrap">{c.whenLabel} {dayText(c.when)}</span>}
  </span>
);

/**
 * The programme year by department: the four things every department does
 * once a year, each read from the dated records. Last year stays as it was
 * recorded, this year moves as the work is done, next year shows what is
 * already planned.
 */
export const AnnualProgramme = ({ navigate }: { navigate: Navigate }) => {
  const risks = useGrc((s) => s.risks);
  const user = useGrc((s) => s.user);
  const analyses = useBcm((s) => s.analyses);
  const people = useCompetence((s) => s.people);
  const roles = useCompetence((s) => s.roles);
  const sessions = useCompetence((s) => s.sessions);
  const assignments = useCompetence((s) => s.assignments);
  const assessments = useCompetence((s) => s.assessments);
  const today = new Date().toISOString().slice(0, 10);
  const years = programmeYears(today);
  const [year, setYear] = useState(years[1]);
  const [open, setOpen] = useState<string | null>(null);

  const rows = annualProgramme({ depts: DEPTS, risks, continuity: { analyses }, competence: { people, roles, sessions, assignments, assessments } }, year, today);
  const totals = annualTotals(rows);
  const mine = user.role === "Department Head" || user.role === "Risk / BCM Champion" ? user.dept : null;
  const current = year === years[1];
  const daysLeft = Math.max(0, Math.round((Date.parse(`${year}-12-31T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000));

  return (
    <Card className="p-5" data-annual-programme={year}>
        <CardBand icon={CalendarRange} tone="teal" title={`Annual programme ${year}`} flush
          hint={current ? `What every department does once a year, and where each stands. ${daysLeft} ${daysLeft === 1 ? "day" : "days"} left in ${year}.` : year < years[1] ? `How ${year} ended, from the dated records. A past year is not changed afterwards.` : `What is already planned for ${year}.`}
          tip={<InfoTip term="Annual programme" text="The risk and continuity programme runs in yearly cycles. Each department completes four things in every calendar year: its impact analysis is reviewed and approved again, every risk in its register is reviewed, its champions are assessed for competency, and they attend the year's training. Each cell is worked out from the dated records, so nothing is typed in here." />}
          right={
            <div className="flex flex-wrap items-center gap-2">
              <div role="group" aria-label="Programme year" data-year-switch className="inline-flex rounded-xl border border-line overflow-hidden text-xs">
                {years.map((y, i) => <button key={y} type="button" data-year={y} aria-pressed={y === year} onClick={() => { setYear(y); setOpen(null); }} className={`px-3 py-1.5 font-medium border-l border-line first:border-l-0 transition-colors ${y === year ? "btn-primary text-white" : "text-slate-300 hover:bg-inset"}`}>{y}<span className={`ml-1 font-normal ${y === year ? "text-white/80" : "text-slate-500"}`}>{["last year", "this year", "next year"][i]}</span></button>)}
              </div>
              <button type="button" className={ghostBtn} onClick={() => { downloadCsv(`annual-programme-${year}.csv`, annualCsv(rows, year)); toast(`Annual programme ${year} downloaded: ${rows.length} departments.`, "success"); }}><Download size={14} /> Download</button>
            </div>
          } />

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 mt-4" data-annual-totals>
          {totals.map((t) => {
            const a = ACTIVITIES.find((x) => x.key === t.key)!;
            return (
              <div key={t.key} className="rounded-xl bg-inset px-3 py-2.5">
                <div className="text-xs font-medium inline-flex items-center gap-1" style={{ color: SYSTEM_COLORS[a.system].ink }}>{a.label} <InfoTip term={a.label} text={a.rule} /></div>
                <div className="flex items-baseline gap-1.5 mt-1"><span className="text-xl font-semibold text-slate-100 leading-none">{t.completed}</span><span className="text-xs text-slate-400">of {t.of} departments completed</span></div>
                <div className="h-1.5 rounded-full bg-inset-2 overflow-hidden mt-2 flex">
                  <div className="h-full bg-emerald-500/70" style={{ width: `${(t.completed / Math.max(1, t.of)) * 100}%` }} />
                  <div className="h-full bg-amber-400/70" style={{ width: `${(t.inProgress / Math.max(1, t.of)) * 100}%` }} />
                </div>
                {current && t.completed < t.of && <div className="text-[11px] text-slate-500 mt-1" data-total-rest>{[t.inProgress ? `${t.inProgress} in progress` : "", t.due ? `${t.due} due` : "", t.overdue ? `${t.overdue} overdue` : "", t.notStarted ? `${t.notStarted} not started` : ""].filter(Boolean).join(" · ")}</div>}
              </div>
            );
          })}
        </div>

        <div className="overflow-x-auto -mx-5 mt-3">
          <table className="w-full text-sm min-w-[52rem]">
            <thead>
              <tr className="text-[11px] text-slate-500 border-b border-line">
                <th className="text-left font-semibold uppercase tracking-wide text-slate-400 px-5 py-2">Department</th>
                {ACTIVITIES.map((a) => <th key={a.key} className="text-left font-medium px-2 py-2" style={{ color: SYSTEM_COLORS[a.system].ink }}>{a.short}</th>)}
                <th className="text-left font-medium px-2 py-2 pr-5">Done in {year}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const on = open === r.dept;
                return (
                  <Fragment key={r.dept}>
                    <tr data-annual-row={r.dept} onClick={() => setOpen(on ? null : r.dept)} className={`border-b border-line cursor-pointer hover:bg-inset ${on ? "bg-inset" : ""} ${mine === r.dept ? "outline outline-1 -outline-offset-1 outline-teal-400/50" : ""}`}>
                      <td className="px-5 py-2.5">
                        <button type="button" aria-expanded={on} className="inline-flex items-center gap-2 text-left font-medium text-slate-100">
                          {on ? <ChevronDown size={14} className="text-teal-300" /> : <ChevronRight size={14} className="text-slate-500" />}{r.dept}
                          {mine === r.dept && <span className="text-[10px] font-semibold uppercase tracking-wide rounded-full px-1.5 py-0.5 bg-teal-900 text-teal-200">yours</span>}
                        </button>
                      </td>
                      {ACTIVITIES.map((a) => <td key={a.key} data-annual-cell={a.key} className="px-2 py-2.5"><CycleChip c={r[a.key]} /></td>)}
                      <td className="px-2 py-2.5 pr-5">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="inline-flex gap-0.5" aria-hidden="true">{ACTIVITIES.map((a) => <span key={a.key} className={`w-2 h-2 rounded-full ${r[a.key].state === "Completed" ? "bg-emerald-500" : "bg-inset-2 border border-line"}`} />)}</span>
                          <span className={`text-xs font-medium ${r.done === 4 ? "text-emerald-300" : "text-slate-300"}`}>{r.done} of 4</span>
                        </span>
                      </td>
                    </tr>
                    {on && (
                      <tr className="border-b border-line bg-inset">
                        <td colSpan={ACTIVITIES.length + 2} className="px-5 pb-4 pt-1">
                          <dl className="grid md:grid-cols-2 gap-x-6 gap-y-3 reveal">
                            {ACTIVITIES.map((a) => (
                              <div key={a.key}>
                                <dt className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: SYSTEM_COLORS[a.system].ink }}>{a.label}</dt>
                                <dd className="text-sm text-slate-200 mt-0.5">{r[a.key].detail}</dd>
                                <dd className="mt-1"><button type="button" className="text-xs text-teal-300 font-medium hover:underline" onClick={(e) => { e.stopPropagation(); navigate(WHERE[a.key].to); }}>{WHERE[a.key].label} <ArrowRight size={11} className="inline" /></button></dd>
                              </div>
                            ))}
                          </dl>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="mt-3">
          <MoreInfo label="How each column is worked out">
            <ul className="space-y-1 list-disc pl-4">
              {ACTIVITIES.map((a) => <li key={a.key}><span className="font-semibold">{a.label}:</span> {a.rule}</li>)}
            </ul>
            <p className="mt-1.5">Completed means the record is dated in {year}. Click a department to see the records behind each cell.</p>
          </MoreInfo>
        </div>
    </Card>
  );
};
