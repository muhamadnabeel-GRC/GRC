"use client";
import type { ReactNode } from "react";
import { riskResidual } from "@/lib/methodology";
import { aboveAppetiteList, appetiteSummary, officialRisks, reviewOf, wfOf } from "@/lib/riskWorkflow";
import { appetiteStatement, daysBetween } from "@/lib/settings";
import { AttentionPill } from "@/modules/erm/parts";
import type { GrcSettings, Risk } from "@/types/domain";

const Head = ({ children }: { children: ReactNode }) => <div className="text-xs font-bold uppercase tracking-wider text-teal-300 mb-2">{children}</div>;
const Th = ({ children }: { children: ReactNode }) => <th className="py-2 pr-3 font-medium">{children}</th>;
const Empty = ({ children }: { children: ReactNode }) => <p className="text-sm text-slate-400">{children}</p>;
const RiskCell = ({ r }: { r: Risk }) => (
  <td className="py-2 pr-3 align-top">
    <div className="text-slate-100">{r.title}</div>
    <div className="text-xs text-slate-500"><span className="font-mono">{r.id}</span> · {r.dept}</div>
  </td>
);
const TONE = { ok: "text-emerald-300", warn: "text-amber-300", bad: "text-rose-300", muted: "text-slate-400" } as const;

/**
 * The position against risk appetite on one date: the rule, the counts, every
 * risk above appetite with what stands now, the accepted risks and the reviews
 * that are overdue. Only risks with a released assessment are counted.
 */
export const AppetiteReport = ({ risks, settings, today }: { risks: Risk[]; settings: GrcSettings; today: string }) => {
  const sum = appetiteSummary(risks, settings, today);
  const above = aboveAppetiteList(risks, settings, today);
  const official = officialRisks(risks);
  const accepted = official
    .map((r) => ({ r, a: wfOf(r, settings).acceptance }))
    .filter((x) => x.a?.status === "Approved")
    .sort((x, y) => (x.a?.expiry ?? "").localeCompare(y.a?.expiry ?? ""));
  const lateReviews = official
    .map((r) => ({ r, rev: reviewOf(r, today) }))
    .filter((x) => x.rev.overdue)
    .sort((x, y) => (x.rev.due ?? "").localeCompare(y.rev.due ?? ""));

  const figures: [string, number, string?][] = [
    ["Risks with a released assessment", sum.assessed],
    ["Within appetite", sum.within],
    ["Above appetite", sum.above],
    ["Above appetite, approved plan in progress or completed", sum.treating],
    ["Above appetite, no approved plan", sum.noPlan, "Includes plans awaiting approval and acceptances requested or expired"],
    ["Above appetite, treatment overdue", sum.overdue],
    ["Above appetite, accepted and not expired", sum.accepted],
  ];

  return (
    <div className="space-y-7" data-appetite-report>
      <section>
        <Head>The rule</Head>
        <p className="text-sm text-slate-100">{appetiteStatement(settings)}</p>
        <p className="text-xs text-slate-500 mt-1">Appetite limit: {settings.appetiteLimit} · rules version {settings.version} · figures as at {today}</p>
      </section>

      <section>
        <Head>Position as at {today}</Head>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {figures.map(([label, value, note]) => (
            <div key={label} className="rounded-xl bg-inset-2 p-3" data-figure={label}>
              <div className="text-2xl font-bold text-slate-100 tabular-nums">{value}</div>
              <div className="text-xs text-slate-400 mt-0.5 leading-snug">{label}</div>
              {note && <div className="text-[10px] text-slate-500 mt-0.5 leading-snug">{note}</div>}
            </div>
          ))}
        </div>
        <p className="text-[11px] text-slate-500 mt-2">Only risks with a released assessment are counted. Drafts and assessments waiting for release are left out. The four “above appetite” groups add up to the above-appetite total.</p>
      </section>

      <section>
        <Head>Risks above appetite ({above.length})</Head>
        {above.length === 0 ? <Empty>No risk is above appetite on {today}.</Empty> : (
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs text-slate-400 border-b border-slate-700"><Th>Risk</Th><Th>Residual level</Th><Th>What stands now</Th><Th>Treatment deadline</Th></tr></thead>
            <tbody>
              {above.map(({ risk, state, residual }) => (
                <tr key={risk.id} className="border-b border-line">
                  <RiskCell r={risk} />
                  <td className="py-2 pr-3 align-top"><AttentionPill level={residual} /></td>
                  <td className="py-2 pr-3 align-top"><div className={`text-xs font-semibold ${TONE[state.tone]}`}>{state.label.replace(/^Above appetite · /, "")}</div><div className="text-xs text-slate-400">{state.detail}</div></td>
                  <td className="py-2 align-top text-xs whitespace-nowrap">
                    {state.due ? <span className={state.code === "overdue" ? "text-rose-300 font-semibold" : "text-slate-200"}>{state.due}</span> : <span className="text-slate-500">Not set</span>}
                    {state.originalDue && state.due && state.originalDue !== state.due && <div className="text-slate-500">extended from {state.originalDue}</div>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section>
        <Head>Accepted risks ({accepted.length})</Head>
        {accepted.length === 0 ? <Empty>No risk above appetite has an approved acceptance.</Empty> : (
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs text-slate-400 border-b border-slate-700"><Th>Risk</Th><Th>Residual level</Th><Th>Accepted by</Th><Th>Acceptance expires</Th></tr></thead>
            <tbody>
              {accepted.map(({ r, a }) => {
                const expired = !!a && a.expiry < today;
                return (
                  <tr key={r.id} className="border-b border-line">
                    <RiskCell r={r} />
                    <td className="py-2 pr-3 align-top"><AttentionPill level={riskResidual(r)} /></td>
                    <td className="py-2 pr-3 align-top text-xs text-slate-300">{a?.decidedBy ?? "Not recorded"}{a?.decidedAt ? ` on ${a.decidedAt.slice(0, 10)}` : ""}</td>
                    <td className="py-2 align-top text-xs whitespace-nowrap"><span className={expired ? "text-rose-300 font-semibold" : "text-slate-200"}>{a?.expiry}</span>{expired && <div className="text-rose-300">expired: a plan or a new acceptance is needed</div>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>

      <section>
        <Head>Risk reviews overdue ({lateReviews.length})</Head>
        {lateReviews.length === 0 ? <Empty>No risk review is overdue on {today}.</Empty> : (
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs text-slate-400 border-b border-slate-700"><Th>Risk</Th><Th>Residual level</Th><Th>Review was due</Th><Th>Days overdue</Th></tr></thead>
            <tbody>
              {lateReviews.map(({ r, rev }) => (
                <tr key={r.id} className="border-b border-line">
                  <RiskCell r={r} />
                  <td className="py-2 pr-3 align-top"><AttentionPill level={riskResidual(r)} /></td>
                  <td className="py-2 pr-3 align-top text-xs text-slate-200 whitespace-nowrap">{rev.due}{rev.trigger ? <div className="text-slate-500 whitespace-normal">{rev.trigger}</div> : null}</td>
                  <td className="py-2 align-top text-xs font-semibold text-rose-300 tabular-nums">{rev.due ? daysBetween(rev.due, today) : ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
};
