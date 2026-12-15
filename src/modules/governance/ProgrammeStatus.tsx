"use client";
import { Fragment, useMemo, useState } from "react";
import { ArrowRight, ChevronDown, ChevronRight, Download, ListChecks } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { CardBand } from "@/components/ui/CardBand";
import { MoreInfo } from "@/components/ui/InfoTip";
import { DEPTS } from "@/data/org";
import { programmeCsv, programmeStatus, programmeTotals, type CellTone, type DeptStatus, type StatusCell } from "@/lib/programme";
import { toast } from "@/lib/toast";
import { ghostBtn } from "@/modules/erm/parts";
import { downloadCsv } from "@/modules/reports/download";
import { useBcm } from "@/store/bcm";
import { useGrc } from "@/store/grc";
import { SYSTEM_COLORS } from "@/styles/theme";
import type { Navigate } from "@/types/domain";

const TONE: Record<CellTone, string> = { ok: "bg-emerald-900 text-emerald-300", warn: "bg-amber-900 text-amber-300", bad: "bg-rose-900 text-rose-300", muted: "bg-inset-2 text-slate-400" };
const COLUMNS: { key: keyof Pick<DeptStatus, "register" | "analysis" | "critical" | "plans" | "exercise" | "recoveryTest">; label: string; system: "erm" | "bcms" }[] = [
  { key: "register", label: "Risk register", system: "erm" },
  { key: "analysis", label: "Impact analysis", system: "bcms" },
  { key: "critical", label: "Critical processes", system: "bcms" },
  { key: "plans", label: "Continuity plans", system: "bcms" },
  { key: "exercise", label: "Plan exercise", system: "bcms" },
  { key: "recoveryTest", label: "Recovery test", system: "bcms" },
];

const Chip = ({ c }: { c: StatusCell }) => (
  <span title={c.detail} className="inline-flex flex-col items-start gap-0.5">
    <span className={`text-[11px] font-medium rounded-full px-2 py-0.5 whitespace-nowrap ${TONE[c.tone]}`}>{c.text}</span>
    {c.when && <span className="text-[10px] text-slate-500 pl-2">{c.when}</span>}
  </span>
);

/**
 * Where each department stands, in one table. It takes the place of a tracker
 * kept by hand: every cell is read from the records, and pointing at a cell
 * shows the figures behind it.
 */
export const ProgrammeStatus = ({ navigate }: { navigate: Navigate }) => {
  const risks = useGrc((s) => s.risks);
  const settings = useGrc((s) => s.settings);
  const user = useGrc((s) => s.user);
  const analyses = useBcm((s) => s.analyses);
  const plans = useBcm((s) => s.plans);
  const exercises = useBcm((s) => s.exercises);
  const today = new Date().toISOString().slice(0, 10);
  const [open, setOpen] = useState<string | null>(null);

  const rows = useMemo(() => programmeStatus({ depts: DEPTS, risks, settings, continuity: { analyses, plans, exercises } }, today), [risks, settings, analyses, plans, exercises, today]);
  const t = programmeTotals(rows);
  const mine = user.role === "Department Head" || user.role === "Risk / BCM Champion" ? user.dept : null;

  const tiles = [
    { label: "Risk registers up to date", value: t.registersCurrent, of: t.depts, color: SYSTEM_COLORS.erm.ink },
    { label: "Impact analyses approved and in date", value: t.analysesApproved, of: t.depts, color: SYSTEM_COLORS.bcms.ink },
    { label: "Departments with every required plan approved", value: t.plansApproved, of: t.plansNeeded, color: SYSTEM_COLORS.bcms.ink },
    { label: "Departments with nothing outstanding", value: t.clear, of: t.depts, color: SYSTEM_COLORS.all.ink },
  ];

  return (
    <div className="space-y-4" data-programme-status>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {tiles.map((x) => (
          <Card key={x.label} className="px-4 py-3" >
            <div className="flex items-baseline gap-1.5">
              <span className="text-2xl font-semibold leading-none" style={{ color: x.color }}>{x.value}</span>
              <span className="text-sm text-slate-400">of {x.of}</span>
            </div>
            <div className="text-xs text-slate-400 mt-1.5 leading-snug">{x.label}</div>
          </Card>
        ))}
      </div>

      <Card className="p-5">
        <CardBand icon={ListChecks} tone="neutral" title="Where each department stands today" hint="Beyond the yearly cycle: plans, exercises and what is next. Worked out from the records; nothing is typed in." flush
          right={
            <div className="flex flex-wrap items-center gap-3">
              <MoreInfo label="How each column is worked out">
                <ul className="space-y-1 list-disc pl-4">
                  <li><span className="font-semibold">Risk register:</span> up to date when the department has registered risks, no review is past its date and nothing above appetite is left without a plan or an acceptance.</li>
                  <li><span className="font-semibold">Impact analysis:</span> the stage of the department&rsquo;s analysis, and whether its yearly review is late.</li>
                  <li><span className="font-semibold">Critical processes:</span> how many processes the analysis rates critical or high.</li>
                  <li><span className="font-semibold">Continuity plans:</span> how many of those processes are covered by an approved plan.</li>
                  <li><span className="font-semibold">Plan exercise and recovery test:</span> the latest one in the last 12 months and its result, or the next one scheduled.</li>
                </ul>
                <p className="mt-1.5">Point at any cell to see the figures behind it.</p>
              </MoreInfo>
              <button type="button" className={ghostBtn} onClick={() => { downloadCsv(`programme-status-${today}.csv`, programmeCsv(rows)); toast(`Programme status downloaded: ${rows.length} departments, as at ${today}.`, "success"); }}><Download size={14} /> Download</button>
            </div>
          } />
        <div className="overflow-x-auto -mx-5">
          <table className="w-full text-sm min-w-[58rem]">
            <thead>
              <tr className="text-[11px] uppercase tracking-wide text-slate-400">
                <th className="text-left font-semibold px-5 pt-3 pb-1" rowSpan={2}>Department</th>
                <th className="text-left font-semibold px-2 pt-3 pb-1" style={{ color: SYSTEM_COLORS.erm.ink }}>Enterprise risk</th>
                <th className="text-left font-semibold px-2 pt-3 pb-1" colSpan={5} style={{ color: SYSTEM_COLORS.bcms.ink }}>Business continuity</th>
                <th className="text-left font-semibold px-2 pt-3 pb-1 pr-5" rowSpan={2}>What is next</th>
              </tr>
              <tr className="text-[11px] text-slate-500 border-b border-line">
                {COLUMNS.map((c) => <th key={c.key} className="text-left font-medium px-2 pb-2" style={{ borderTop: `2px solid ${SYSTEM_COLORS[c.system].ink}33` }}>{c.label}</th>)}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const on = open === r.dept;
                return (
                  <Fragment key={r.dept}>
                    <tr data-dept-row={r.dept} onClick={() => setOpen(on ? null : r.dept)} className={`border-b border-line cursor-pointer hover:bg-inset ${on ? "bg-inset" : ""} ${mine === r.dept ? "outline outline-1 -outline-offset-1 outline-teal-400/50" : ""}`}>
                      <td className="px-5 py-2.5">
                        <button type="button" aria-expanded={on} className="inline-flex items-center gap-2 text-left font-medium text-slate-100">
                          {on ? <ChevronDown size={14} className="text-teal-300" /> : <ChevronRight size={14} className="text-slate-500" />}{r.dept}
                          {mine === r.dept && <span className="text-[10px] font-semibold uppercase tracking-wide rounded-full px-1.5 py-0.5 bg-teal-900 text-teal-200">yours</span>}
                        </button>
                      </td>
                      {COLUMNS.map((c) => <td key={c.key} className="px-2 py-2.5"><Chip c={r[c.key]} /></td>)}
                      <td className="px-2 py-2.5 pr-5 text-slate-300">{r.next || <span className="text-emerald-300 font-medium">Nothing outstanding</span>}</td>
                    </tr>
                    {on && (
                      <tr className="border-b border-line bg-inset">
                        <td colSpan={COLUMNS.length + 2} className="px-5 pb-4 pt-1">
                          <dl className="grid md:grid-cols-2 gap-x-6 gap-y-2 reveal">
                            {COLUMNS.map((c) => (
                              <div key={c.key}>
                                <dt className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: SYSTEM_COLORS[c.system].ink }}>{c.label}</dt>
                                <dd className="text-sm text-slate-200 mt-0.5">{r[c.key].detail}</dd>
                              </div>
                            ))}
                          </dl>
                          <div className="flex flex-wrap gap-2 mt-3">
                            <button type="button" className={ghostBtn} onClick={(e) => { e.stopPropagation(); navigate({ module: "Enterprise Risk", tab: "Risk Register" }); }}>Open the risk register <ArrowRight size={13} /></button>
                            <button type="button" className={ghostBtn} onClick={(e) => { e.stopPropagation(); navigate({ module: "Business Continuity", tab: "Business Impact Analysis" }); }}>Open business continuity <ArrowRight size={13} /></button>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
};
