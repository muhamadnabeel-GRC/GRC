"use client";
import { useState } from "react";
import { Card } from "@/components/ui/Card";
import { Stat } from "@/components/ui/Stat";
import { SEVERITIES, canSee, incidentStats, isCounted, isHseTeam, isSpecialist } from "@/lib/incidents";
import { useGrc } from "@/store/grc";
import type { IncidentSeverity } from "@/types/incident";
import { gradCss } from "@/components/charts/gradients";

type View = "All incidents" | "Risk incidents" | "HSE incidents";
const SEVERITY_FILL: Record<IncidentSeverity, string> = { Low: "#3d9674", Medium: "#d1b24e", High: "#be6736", Critical: "#882c4c" };
const BAR = "#3073b4";

/** A ranked list of counts with a bar for each: readable as a chart and as a table. */
const BarList = ({ title, sub, rows, unit }: { title: string; sub?: string; rows: { label: string; value: number; color?: string }[]; unit: string }) => {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <Card className="p-5">
      <h3 className="text-sm font-semibold text-slate-100">{title}</h3>
      {sub && <p className="text-xs text-slate-500 mt-0.5">{sub}</p>}
      {rows.length === 0 ? (
        <p className="text-sm text-slate-400 mt-3">Nothing to show yet.</p>
      ) : (
        <dl className="mt-3 space-y-2">
          {rows.map((r) => (
            <div key={r.label} className="grid grid-cols-[minmax(0,11rem)_1fr_2rem] items-center gap-3" title={`${r.label}: ${r.value} ${r.value === 1 ? unit : `${unit}s`}`}>
              <dt className="text-xs text-slate-300 truncate">{r.label}</dt>
              <div className="h-2.5 rounded-full bg-inset-2 overflow-hidden" aria-hidden>
                <div className="h-full rounded-full" style={{ width: `${(r.value / max) * 100}%`, background: gradCss(r.color ?? BAR), minWidth: r.value ? 6 : 0 }} />
              </div>
              <dd className="text-sm font-semibold text-slate-100 text-right tabular-nums">{r.value}</dd>
            </div>
          ))}
        </dl>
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
  const st = incidentStats(rows, today);
  // In the combined view the type names say which kind they belong to ("Risk: Near Miss", "HSE: Near miss").
  const byType = rows.filter(isCounted).reduce<Record<string, number>>((m, r) => {
    const type = r.stream === "Risk" ? r.risk.outcomeType || "Unsure" : r.hse.eventType || "Not classified";
    const key = view === "All incidents" ? `${r.stream}: ${type}` : type;
    return { ...m, [key]: (m[key] ?? 0) + 1 };
  }, {});
  const showRisk = view !== "HSE incidents";
  const showHse = view !== "Risk incidents";
  const scope = isSpecialist(user) ? "across the organisation" : isHseTeam(user) ? "in the HSE stream" : `that ${user.name} is involved in or that belong to ${user.dept}`;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="inline-flex rounded-xl border border-line bg-inset-2 p-1" role="group" aria-label="Which incidents to show">
          {views.map((v) => (
            <button key={v} type="button" aria-pressed={view === v} data-view={v} onClick={() => setView(v)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium ${view === v ? "bg-white text-slate-100 shadow-sm" : "text-slate-400"}`}>{v}</button>
          ))}
        </div>
        <p className="text-xs text-slate-500">Showing incidents {scope}. Each event is counted once, under one reference, whichever team handles it.</p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
        <Stat label="Accepted incidents" value={st.events} sub="Each event counted once" />
        <Stat label="Incidents still open" value={st.open} sub={`of the ${st.events} accepted`} tone={st.open ? "#884623" : undefined} />
        <Stat label="Incidents closed" value={st.closed} sub={`of the ${st.events} accepted`} tone="#26634d" />
        <Stat label="Actions still open" value={st.openActions} sub={st.overdueActions ? `${st.overdueActions} of them overdue` : "None overdue"} tone={st.overdueActions ? "#884623" : undefined} />
        {showRisk && <Stat label="Reports awaiting verification" value={st.pending} sub="Not counted until accepted" />}
        {showRisk && <Stat label="Money lost so far" value={`AED ${st.knownLoss.toLocaleString("en-US")}`} sub={st.unknownLoss ? `Known and estimated. ${st.unknownLoss} ${st.unknownLoss === 1 ? "incident has" : "incidents have"} a loss not known yet` : "Known and estimated amounts"} />}
      </div>

      <div className="grid lg:grid-cols-2 gap-4">
        <BarList title="Accepted incidents by severity" unit="incident" rows={SEVERITIES.map((s) => ({ label: s, value: st.bySeverity[s], color: SEVERITY_FILL[s] })).reverse()} />
        <BarList title="Accepted incidents by current status" sub="Where each case is in its workflow today." unit="incident" rows={sorted(st.byStatus)} />
        <BarList title="Accepted incidents by department" unit="incident" rows={sorted(st.byDept)} />
        <BarList title="Accepted incidents by type" sub={view === "All incidents" ? "Risk outcome types and HSE event types together." : undefined} unit="incident" rows={sorted(byType)} />
      </div>

      <Card className="p-5">
        <h3 className="text-sm font-semibold text-slate-100">Kept as records, but left out of the totals above</h3>
        <div className="mt-3 grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            ...(showRisk ? [{ label: "Reports awaiting verification", value: st.pending, text: "Sent in, but the Risk Specialist has not confirmed them yet." }] : []),
            { label: "Duplicates", value: st.duplicates, text: "The same event reported twice. Only the first report counts." },
            ...(showRisk ? [
              { label: "Not accepted", value: st.notAccepted, text: "Reviewed and found to have no link to a risk or control." },
              { label: "IT requests", value: st.itRequests, text: "Everyday IT problems, passed to the IT service desk." },
            ] : []),
          ].map((x) => (
            <div key={x.label} className="rounded-xl bg-inset border border-line p-3">
              <div className="text-xl font-semibold text-slate-100">{x.value}</div>
              <div className="text-xs font-medium text-slate-300">{x.label}</div>
              <div className="text-xs text-slate-500 mt-1">{x.text}</div>
            </div>
          ))}
        </div>
        {showHse && (
          <p className="text-sm text-slate-300 mt-4">
            <b>{st.linkedReviews}</b> HSE {st.linkedReviews === 1 ? "incident has" : "incidents have"} a linked risk review. {st.linkedReviews === 1 ? "It is" : "They are"} part of the HSE count above and never added a second time.
          </p>
        )}
      </Card>
    </div>
  );
};
