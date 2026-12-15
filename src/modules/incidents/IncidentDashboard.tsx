"use client";
import { useState } from "react";
import { Activity, Archive, Banknote, Building2, Gauge, Shapes, type LucideIcon } from "lucide-react";
import { Donut } from "@/components/charts/Donut";
import { Card } from "@/components/ui/Card";
import { InfoTip, MoreInfo } from "@/components/ui/InfoTip";
import { ScoreTile } from "@/components/ui/ScoreTile";
import { SEVERITIES, canSee, incidentStats, isCounted, isHseTeam, isNearMiss, isSpecialist } from "@/lib/incidents";
import { useGrc } from "@/store/grc";
import type { IncidentSeverity } from "@/types/incident";
import { gradCss } from "@/components/charts/gradients";
import { BandEmpty, CardBand } from "@/components/ui/CardBand";

type View = "All incidents" | "Risk incidents" | "HSE incidents";
const SEVERITY_FILL: Record<IncidentSeverity, string> = { Low: "#3d9674", Medium: "#d1b24e", High: "#be6736", Critical: "#882c4c" };
const BAR = "#3073b4";

type BarRow = { label: string; value: number; color?: string };
const plural = (unit: string) => (unit.endsWith("s") ? `${unit}es` : `${unit}s`);

const Bars = ({ rows, unit, max }: { rows: BarRow[]; unit: string; max: number }) => (
  <dl className="space-y-2">
    {rows.map((r) => (
      <div key={r.label} className="grid grid-cols-[minmax(0,11rem)_1fr_2rem] items-center gap-3" title={`${r.label}: ${r.value} ${r.value === 1 ? unit : plural(unit)}`}>
        <dt className="text-xs text-slate-300 truncate">{r.label}</dt>
        <div className="h-2.5 rounded-full bg-inset-2 overflow-hidden" aria-hidden>
          <div className="h-full rounded-full" style={{ width: `${(r.value / max) * 100}%`, background: gradCss(r.color ?? BAR), minWidth: r.value ? 6 : 0 }} />
        </div>
        <dd className="text-sm font-semibold text-slate-100 text-right tabular-nums">{r.value}</dd>
      </div>
    ))}
  </dl>
);

/**
 * A ranked list of counts with a bar for each: readable as a chart and as a table.
 * With `groups`, the list is split under labelled headings that share one scale.
 */
const BarList = ({ title, sub, icon, rows = [], unit, groups }: { title: string; sub?: string; icon: LucideIcon; rows?: BarRow[]; unit: string; groups?: { label: string; rows: BarRow[]; unit?: string; empty?: string }[] }) => {
  const all = groups ? groups.flatMap((g) => g.rows) : rows;
  const max = Math.max(1, ...all.map((r) => r.value));
  return (
    <Card className="p-5 h-full">
      <CardBand title={title} hint={sub} icon={icon} />
      {groups ? (
        <div className="space-y-4">
          {groups.map((g) => (
            <div key={g.label} data-bar-group={g.label}>
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400 mb-2">{g.label}</div>
              {g.rows.length === 0 ? <p className="text-xs text-slate-500">{g.empty ?? "Nothing to show yet."}</p> : <Bars rows={g.rows} unit={g.unit ?? unit} max={max} />}
            </div>
          ))}
        </div>
      ) : rows.length === 0 ? (
        <BandEmpty>Nothing to show yet.</BandEmpty>
      ) : (
        <Bars rows={rows} unit={unit} max={max} />
      )}
    </Card>
  );
};

const sorted = (m: Record<string, number>) => Object.entries(m).map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);

export const IncidentDashboard = () => {
  const user = useGrc((s) => s.user);
  const incidents = useGrc((s) => s.incidents);
  const views: View[] = isHseTeam(user) ? ["HSE incidents"] : ["All incidents", "Risk incidents", "HSE incidents"];
  const [picked, setView] = useState<View>(views[0]);
  const [today] = useState(() => new Date().toISOString().slice(0, 10));
  const view = views.includes(picked) ? picked : views[0];

  const rows = incidents.filter((i) => canSee(i, user) && (view === "All incidents" || (view === "Risk incidents" ? i.stream === "Risk" : i.stream === "HSE")));
  const settings = useGrc((s) => s.settings);
  const st = incidentStats(rows, today, settings);
  // Incidents by type. Near misses are counted apart, so they are not in this list.
  // In the combined view the type names say which kind they belong to ("Risk: Operational Loss", "HSE: Incident or accident").
  const byType = rows.filter((r) => isCounted(r) && !isNearMiss(r)).reduce<Record<string, number>>((m, r) => {
    const type = r.stream === "Risk" ? r.risk.outcomeType || "Unsure" : r.hse.eventType || "Not classified";
    const key = view === "All incidents" ? `${r.stream}: ${type}` : type;
    return { ...m, [key]: (m[key] ?? 0) + 1 };
  }, {});
  const nearMissRows = [
    ...(view !== "HSE incidents" ? [{ label: view === "All incidents" ? "Risk: Near Miss" : "Near Miss", value: st.nearMissByStream.Risk, color: "#b89a3c" }] : []),
    ...(view !== "Risk incidents" ? [{ label: view === "All incidents" ? "HSE: Near miss" : "Near miss", value: st.nearMissByStream.HSE, color: "#b89a3c" }] : []),
  ].filter((r) => r.value > 0);
  const showRisk = view !== "HSE incidents";
  const showHse = view !== "Risk incidents";
  const scope = isSpecialist(user) ? "across the organisation" : isHseTeam(user) ? "in the HSE stream" : `that ${user.name} is involved in or that belong to ${user.dept}`;

  const share = (n: number) => (st.events ? Math.round((n / st.events) * 100) : 0);
  const ofAccepted = `of ${st.events} accepted ${st.events === 1 ? "case" : "cases"}`;
  const kept = [
    ...(showRisk ? [{ label: "Reports awaiting verification", value: st.pending, text: "Sent in, but the Risk Specialist has not confirmed them yet. They are not counted until they are accepted." }] : []),
    { label: "Duplicates", value: st.duplicates, text: "The same event reported twice. Only the first report counts." },
    ...(showRisk ? [
      { label: "Not accepted", value: st.notAccepted, text: "Reviewed and found to have no link to a risk or control." },
      { label: "IT requests", value: st.itRequests, text: "Everyday IT problems, passed to the IT service desk." },
    ] : []),
  ];

  return (
    <div className="space-y-4" data-incident-dashboard>
      <div className="flex flex-wrap items-center gap-3">
        <div className="inline-flex rounded-xl border border-line bg-inset-2 p-1" role="group" aria-label="Which incidents to show">
          {views.map((v) => (
            <button key={v} type="button" aria-pressed={view === v} data-view={v} onClick={() => setView(v)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium ${view === v ? "bg-white text-slate-100 shadow-sm" : "text-slate-400"}`}>{v}</button>
          ))}
        </div>
        <MoreInfo label="What is counted here">
          These figures cover cases {scope}. Each event is counted once, under one reference, whichever team handles it. A report only counts once it has been accepted;
          duplicates, reports that were not accepted and everyday IT requests are kept as records but left out of the totals.
          An accepted case is either an incident (something happened or was found) or a near miss (it almost happened: nothing was lost and nobody was hurt). The two are counted separately.
        </MoreInfo>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <ScoreTile large label="Incidents" value={st.incidents} sub={`${ofAccepted}; near misses not included`} tone="#2e736c" pct={share(st.incidents)} />
        <ScoreTile large label="Near misses" value={st.nearMisses} sub={`${ofAccepted}; counted apart from incidents`} tone="#b89a3c" pct={share(st.nearMisses)} delay={90} />
        <ScoreTile large label="Cases still open" value={st.open} sub={`${ofAccepted}; ${st.closed} closed${st.closedWithFollowUps ? `, ${st.closedWithFollowUps} of them with follow-up actions open` : ""}`} tone="#be6736" pct={share(st.open)} delay={180} />
        <ScoreTile large label="Overdue actions" value={st.overdueActions} sub={`of ${st.openActions} ${st.openActions === 1 ? "action" : "actions"} still open`} tone="#a2433e"
          pct={st.openActions ? Math.round((st.overdueActions / st.openActions) * 100) : 0} delay={270} />
      </div>

      <div className="grid lg:grid-cols-3 gap-4">
        <Card className="p-5 h-full">
          <CardBand title="By severity" hint="How serious the accepted cases are: incidents and near misses" icon={Gauge} />
          <Donut data={[...SEVERITIES].reverse().map((s) => ({ name: s, value: st.bySeverity[s], color: SEVERITY_FILL[s] }))} unit={st.events === 1 ? "accepted case" : "accepted cases"} size={196} />
        </Card>
        <BarList title="By current status" sub="Where each accepted case is in its workflow today" icon={Activity} unit="case" rows={sorted(st.byStatus)} />
        <BarList title="By type" sub={view === "All incidents" ? "Risk outcome types and HSE event types together" : "What kind of event it was"} icon={Shapes} unit="incident"
          groups={[{ label: `Incidents (${st.incidents})`, rows: sorted(byType) }, { label: `Near misses (${st.nearMisses})`, rows: nearMissRows, unit: "near miss", empty: "No near misses accepted yet." }]} />
      </div>

      <div className={`grid gap-4 ${showRisk ? "lg:grid-cols-3" : "lg:grid-cols-2"}`}>
        <BarList title="By department" sub="Where the accepted cases happened: incidents and near misses" icon={Building2} unit="case" rows={sorted(st.byDept)} />
        {showRisk && (
          <Card className="p-5 h-full" data-money-lost>
            <CardBand title="Money lost so far" hint="From accepted risk cases" icon={Banknote} tone="attention" />
            <div className="text-3xl font-semibold text-slate-50 tabular-nums">AED {st.knownLoss.toLocaleString("en-US")}</div>
            <div className="text-xs text-slate-400 mt-1">Known and estimated losses added together</div>
            <div className="list-row rounded-xl px-3 py-2.5 mt-4 flex items-center justify-between gap-3 text-sm">
              <span className="text-slate-300">Risk cases with a loss not known yet</span>
              <span className="font-semibold text-slate-100 tabular-nums">{st.unknownLoss}</span>
            </div>
            <div className="list-row rounded-xl px-3 py-2.5 mt-2 flex items-center justify-between gap-3 text-sm" data-late-reports>
              <span className="text-slate-300 flex items-center gap-2">Incident reports late <InfoTip term="Incident reports late" text={`The incident report is due to the Risk Specialist within ${settings.rcaBusinessDays} working days of discovery. A report counts as late when it has not been sent by then, or was sent after it.`} /></span>
              <span className="font-semibold text-slate-100 tabular-nums">{st.lateReports}</span>
            </div>
          </Card>
        )}
        <Card className="p-5 h-full" data-kept-out>
          <CardBand title="Kept as records, not counted" hint="Left out of every total on this page" icon={Archive} />
          <ul className="space-y-2">
            {kept.map((x) => (
              <li key={x.label} className="list-row rounded-xl px-3 py-2.5 flex items-center gap-2 text-sm">
                <span className="text-slate-300">{x.label}</span>
                <InfoTip term={x.label} text={x.text} />
                <span className="ml-auto font-semibold text-slate-100 tabular-nums">{x.value}</span>
              </li>
            ))}
          </ul>
          {showHse && (
            <p className="text-xs text-slate-400 mt-3 leading-relaxed">
              <b className="text-slate-100">{st.linkedReviews}</b> HSE {st.linkedReviews === 1 ? "case has" : "cases have"} a linked risk review. {st.linkedReviews === 1 ? "It is" : "They are"} counted once, as HSE.
            </p>
          )}
        </Card>
      </div>
    </div>
  );
};
