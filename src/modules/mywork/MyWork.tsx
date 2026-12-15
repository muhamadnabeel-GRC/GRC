"use client";
import { useState } from "react";
import { AlertTriangle, ArrowRight, Flag, ListChecks, type LucideIcon } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { BandEmpty, CardBand } from "@/components/ui/CardBand";
import { MoreInfo } from "@/components/ui/InfoTip";
import { SectionTitle } from "@/components/ui/SectionTitle";
import { Stat } from "@/components/ui/Stat";
import { groupWork, type WorkItem } from "@/lib/mywork";
import { useGrc } from "@/store/grc";
import { useMyWork } from "@/store/useMyWork";

interface Props {
  navigate: (go: WorkItem["go"]) => void;
}

const DOT: Record<WorkItem["sev"], string> = { high: "#cb6765", med: "#d67e4a", low: "#d5a34a" };

/** Everything waiting for the person signed in, built from the live records of every module. */
export const MyWork = ({ navigate }: Props) => {
  const user = useGrc((s) => s.user);
  const items = useMyWork();
  const [kind, setKind] = useState<string>("All");
  const kinds = ["All", ...Array.from(new Set(items.map((i) => i.kind)))];
  const shown = items.filter((i) => kind === "All" || i.kind === kind);
  const all = groupWork(items);
  const g = groupWork(shown);
  const groups: { key: string; title: string; hint: string; tone: "danger" | "attention" | "progress"; icon: LucideIcon; rows: WorkItem[]; empty: string }[] = [
    { key: "late", title: "Overdue", hint: "Past the due date. Do these first.", tone: "danger", icon: AlertTriangle, rows: g.late, empty: "Nothing is overdue." },
    { key: "high", title: "High priority, still on time", hint: "Serious items that are still within their date.", tone: "attention", icon: Flag, rows: g.high, empty: "Nothing else is marked high priority." },
    { key: "rest", title: "Open and on track", hint: "Everything else waiting for you, soonest first.", tone: "progress", icon: ListChecks, rows: g.rest, empty: "Nothing else is open." },
  ];
  return (
    <div>
      <SectionTitle icon={ListChecks} title="My Work" sub={`What is waiting for ${user.name} (${user.title}): approvals to give, work you own and anything overdue, across every module.`} />
      <div className="mb-4">
        <MoreInfo label="How this list is built">
          Every line comes from a live record: a risk, a corrective action, an incident, a policy, a continuity record or a security record. A line appears when the next step is yours, and goes when you take it. Change the role at the top of the page to see another person’s list.
        </MoreInfo>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-5">
        <Stat label="Waiting for you" value={items.length} tone="#2e736c" />
        <Stat label="Overdue" value={all.late.length} tone={all.late.length ? "#a2433e" : "#8a94ab"} />
        <Stat label="High priority, on time" value={all.high.length} tone={all.high.length ? "#a3532b" : "#8a94ab"} />
        <Stat label="Open and on track" value={all.rest.length} />
      </div>
      {items.length > 0 && (
        <div className="flex flex-wrap gap-2 mb-4" role="tablist" aria-label="Kind of work">
          {kinds.map((k) => (
            <button key={k} role="tab" aria-selected={kind === k} data-work-kind={k} onClick={() => setKind(k)} className={`text-xs rounded-full px-3 py-1.5 font-medium transition-colors ${kind === k ? "bg-teal-700 text-white" : "bg-slate-800 border border-slate-700 text-slate-300 hover:border-teal-400"}`}>
              {k}
              <span className="ml-1.5 opacity-70">{k === "All" ? items.length : items.filter((i) => i.kind === k).length}</span>
            </button>
          ))}
        </div>
      )}
      {items.length === 0 && <Card className="p-8 text-center text-sm text-slate-400">Nothing is waiting for you. When a step becomes yours it appears here.</Card>}
      <div className="space-y-4">
        {items.length > 0 && groups.map((grp) => (
          <Card key={grp.key} className="p-5">
            <CardBand title={grp.title} hint={grp.hint} icon={grp.icon} tone={grp.tone} count={grp.rows.length} />
            {grp.rows.length === 0 && <BandEmpty>{grp.empty}</BandEmpty>}
            <div className="space-y-2" data-work-group={grp.key}>
              {grp.rows.map((it) => (
                <button key={it.key} data-work={it.id} onClick={() => navigate(it.go)} className="list-row w-full text-left rounded-xl px-4 py-3 flex items-center gap-3.5">
                  <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: DOT[it.sev] }} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2"><span className="text-xs font-medium text-slate-400 bg-inset-2 rounded px-1.5 py-0.5">{it.kind}</span><span className="font-mono text-xs text-slate-400">{it.id}</span></div>
                    <div className="text-sm text-slate-100 font-medium mt-1">{it.what}</div>
                    <div className="text-xs text-slate-500 truncate">{it.title}</div>
                  </div>
                  <div className="text-right flex-shrink-0">
                    {it.due && <div className="text-xs text-slate-400">due {it.due}</div>}
                    {it.overdue && <span className="text-xs rounded-full px-2 py-0.5 font-medium bg-rose-900 text-rose-300">Overdue</span>}
                  </div>
                  <ArrowRight size={15} className="text-slate-300 flex-shrink-0" />
                </button>
              ))}
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
};
