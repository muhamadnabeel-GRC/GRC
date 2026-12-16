"use client";
import { Activity, ArrowRight, ChevronRight, ListChecks, Lock, Shield, type LucideIcon } from "lucide-react";
import { ArcGauge } from "@/components/ui/ArcGauge";
import { archEdgeClip, ArchEdgeLine } from "@/components/ui/Arch";
import { Card } from "@/components/ui/Card";
import { InfoTip, MoreInfo } from "@/components/ui/InfoTip";
import { STATE_LABEL, integratedCompliance, openRequirements, systemCompliance, type RequirementState, type SystemCompliance, type SystemId } from "@/lib/compliance";
import { REQUIREMENT_COLORS, SYSTEM_COLORS } from "@/styles/theme";
import type { Standard } from "@/types/domain";
import { CardBand } from "@/components/ui/CardBand";

const SYSTEM_ICON: Record<SystemId, LucideIcon> = { erm: Shield, bcms: Activity, isms: Lock };
/** Where each system card leads: the matching view of this dashboard. */
const SYSTEM_VIEW: Record<SystemId, string> = { erm: "enterprise risk", bcms: "business continuity", isms: "information security" };
const STATES: RequirementState[] = ["met", "partly", "notMet"];
const HERO_ARCH = 18;

const plural = (n: number, one: string, many = one + "s") => `${n} ${n === 1 ? one : many}`;

/** Met / partly met / not met as one bar, with the counts written out underneath. */
const RequirementBar = ({ counts, compact = false }: { counts: Record<RequirementState, number> & { total: number }; compact?: boolean }) => (
  <div>
    <div className="flex h-2 gap-[2px]" role="img" aria-label={STATES.map((s) => `${counts[s]} ${STATE_LABEL[s].toLowerCase()}`).join(", ")}>
      {STATES.filter((s) => counts[s] > 0).map((s) => (
        <span key={s} className="h-full rounded-full" style={{ flexGrow: counts[s], flexBasis: 0, background: REQUIREMENT_COLORS[s].fill }} />
      ))}
    </div>
    <div className={`flex flex-wrap gap-x-3 gap-y-1 mt-2 ${compact ? "text-[11px]" : "text-xs"} text-slate-400`}>
      {STATES.map((s) => (
        <span key={s} className="inline-flex items-center gap-1.5 whitespace-nowrap">
          <span className="w-2 h-2 rounded-full" style={{ background: REQUIREMENT_COLORS[s].fill }} />
          <span className="font-semibold text-slate-100">{counts[s]}</span> {STATE_LABEL[s].toLowerCase()}
        </span>
      ))}
    </div>
  </div>
);

export const StateChip = ({ state }: { state: RequirementState }) => (
  <span className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium whitespace-nowrap" style={{ background: REQUIREMENT_COLORS[state].bg, color: REQUIREMENT_COLORS[state].text }}>
    <span className="w-1.5 h-1.5 rounded-full" style={{ background: REQUIREMENT_COLORS[state].fill }} />
    {STATE_LABEL[state]}
  </span>
);

const SystemCard = ({ sys, delay, onOpen }: { sys: SystemCompliance; delay: number; onOpen: () => void }) => {
  const c = SYSTEM_COLORS[sys.id];
  const Icon = SYSTEM_ICON[sys.id];
  const hint = `Open the ${SYSTEM_VIEW[sys.id]} view of this dashboard`;
  return (
    <button type="button" onClick={onOpen} title={hint} aria-label={`${sys.name}: ${sys.pct}% overall compliance. ${hint}`} data-system-card={sys.id}
      className="tile-link glass-card rounded-2xl p-5 text-left w-full flex flex-col">
      <CardBand inline icon={Icon} colors={c} title={sys.name} hint={`${sys.short} · overall compliance`}
        right={<ChevronRight size={16} className="tile-link-arrow text-slate-500" aria-hidden="true" />} />

      <div className="flex items-center gap-4">
        <ArcGauge pct={sys.pct} size={150} from={c.from} to={c.to} delay={delay} label={`${sys.name}: ${sys.pct}%`} />
        <div className="min-w-0 flex-1" data-measured-against>
          {sys.standards.length === 1 ? (
            <>
              <div className="text-[11px] uppercase tracking-wide text-slate-500">Measured against</div>
              <div className="text-sm font-medium text-slate-100 mt-1">{sys.standards[0].name}</div>
            </>
          ) : (
            <>
              <div className="text-[11px] uppercase tracking-wide text-slate-500">Score for each standard</div>
              <ul className="mt-2 space-y-2.5">
                {sys.standards.map((s) => (
                  <li key={s.id} data-standard-score={s.tally.pct}>
                    <div className="flex items-baseline justify-between gap-2 text-sm">
                      <span className="text-slate-300 truncate">{s.name}</span>
                      <span className="font-semibold text-slate-100 tabular-nums">{s.tally.pct}%</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-inset-2 overflow-hidden mt-1" aria-hidden="true">
                      <div className="h-full rounded-full" style={{ width: `${s.tally.pct}%`, background: `linear-gradient(90deg, ${c.from}, ${c.to})` }} />
                    </div>
                  </li>
                ))}
              </ul>
              <div className="text-[11px] text-slate-500 leading-snug mt-2">The gauge shows their average: {sys.pct}%.</div>
            </>
          )}
        </div>
      </div>

      <div className="mt-4 pt-3.5 border-t border-line">
        <div className="text-[11px] text-slate-500 mb-1.5">{plural(sys.counts.total, "requirement")} reviewed</div>
        <RequirementBar counts={sys.counts} compact />
      </div>
    </button>
  );
};

interface ComplianceOverviewProps {
  standards: Standard[];
  /** Set when the page is narrowed to one department. Compliance stays an organization-wide figure. */
  department?: string | null;
  /** Compliance mapping is kept by the central team; others see the figures without the link. */
  canOpenMapping: boolean;
  onOpenSystem: (id: SystemId) => void;
  onOpenMapping: () => void;
}

/**
 * The top of the dashboard overview: one integrated compliance figure, then the three
 * management systems side by side. Every percentage says what it measures and how it is worked out.
 */
export const ComplianceOverview = ({ standards, department, canOpenMapping, onOpenSystem, onOpenMapping }: ComplianceOverviewProps) => {
  const systems = systemCompliance(standards);
  const overall = integratedCompliance(systems);
  const total = systems.reduce((n, s) => n + s.counts.total, 0);
  const counts = { met: 0, partly: 0, notMet: 0, total };
  systems.forEach((s) => STATES.forEach((k) => (counts[k] += s.counts[k])));
  const behind = [...systems].sort((a, b) => a.pct - b.pct)[0];
  const sum = systems.map((s) => s.pct).join(" + ");

  return (
    <div className="space-y-4">
      <Card className="overflow-hidden">
        <div className="flex flex-col lg:flex-row" data-integrated-compliance={overall}>
          {/* the figure, on a panel with the same curved edge as the side menu */}
          <div className="relative lg:w-[330px] flex-shrink-0">
            <div className="absolute inset-0 hidden lg:block" style={{ background: `linear-gradient(160deg, ${SYSTEM_COLORS.all.tint}, rgba(150,156,236,0.20))`, clipPath: archEdgeClip(HERO_ARCH, "right") }} />
            <div className="absolute inset-0 lg:hidden" style={{ background: SYSTEM_COLORS.all.tint }} />
            <ArchEdgeLine depth={HERO_ARCH} side="right" className="hidden lg:block" />
            <div className="relative flex flex-col items-center justify-center h-full px-6 py-5 lg:pr-10">
              <ArcGauge pct={overall} size={232} from={SYSTEM_COLORS.all.from} to={SYSTEM_COLORS.all.to} ends label={`Integrated compliance: ${overall}%`} />
              <div className="text-[11px] uppercase tracking-[0.08em] text-slate-500 mt-1.5">Average of the three systems</div>
            </div>
          </div>

          {/* what it means, and what it is made of */}
          <div className="flex-1 min-w-0 p-5 lg:pl-6 lg:py-6 grid xl:grid-cols-[minmax(0,1fr)_300px] gap-5 items-center">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h3 className="text-base font-semibold text-slate-50">Integrated compliance</h3>
                <InfoTip k="integratedCompliance" size={14} />
              </div>
              <p className="text-sm text-slate-300 mt-1.5 leading-relaxed">
                The organization currently meets <span className="font-semibold text-slate-50">{overall}%</span> of what its risk management, business continuity and
                information security standards require. <span className="text-slate-400">100% would mean every requirement is fully met.</span>
              </p>
              <div className="mt-3.5">
                <MoreInfo label="How the percentage is worked out" color={SYSTEM_COLORS.all.ink}>
                  Each requirement of a standard is reviewed as met, partly met or not met. A met requirement counts in full, a partly met one counts half and a
                  requirement that is not met counts nothing. The figure here is the average of the three scores below: ({sum}) ÷ {systems.length} = {overall}%.
                </MoreInfo>
              </div>
              {department && <p className="text-xs text-slate-400 mt-3">These are organization-wide figures, so they stay the same when the page is narrowed to {department}.</p>}
            </div>

            <div className="rounded-2xl border border-line bg-white/70 p-4">
              <div className="text-[11px] uppercase tracking-wide text-slate-500">Behind the figure</div>
              <div className="text-sm text-slate-100 font-semibold mt-0.5 mb-2.5">{plural(total, "requirement")} reviewed <span className="font-normal text-slate-400">across {plural(standards.length, "standard")}</span></div>
              <RequirementBar counts={counts} />
              {behind && behind.pct < 100 && (
                <p className="text-xs text-slate-400 mt-3 pt-3 border-t border-line">
                  Furthest behind: <span className="font-semibold text-slate-100">{behind.name}</span> at {behind.pct}%
                </p>
              )}
              {canOpenMapping && (
                <button type="button" onClick={onOpenMapping} data-open-mapping className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-line bg-white px-3.5 py-1.5 text-xs font-medium text-slate-100 whitespace-nowrap">
                  See every requirement <ArrowRight size={13} />
                </button>
              )}
            </div>
          </div>
        </div>
      </Card>

      <div className="grid md:grid-cols-3 gap-4">
        {systems.map((s, i) => <SystemCard key={s.id} sys={s} delay={120 + i * 110} onOpen={() => onOpenSystem(s.id)} />)}
      </div>
    </div>
  );
};

/** The requirements holding the score back, most serious first. */
export const OpenRequirementsCard = ({ standards, limit = 5, canOpenMapping, onOpenMapping }: { standards: Standard[]; limit?: number; canOpenMapping: boolean; onOpenMapping: () => void }) => {
  const open = openRequirements(standards);
  const shown = open.slice(0, limit);
  return (
    <Card className="p-5 h-full flex flex-col">
      <CardBand title="Requirements still to close" icon={ListChecks} tone="attention" count={open.length}
        tip={<InfoTip term="Requirements still to close" text="Requirements reviewed as not met or partly met. Closing them is what raises the compliance percentages above. Those not met are listed first." />}
        hint={open.length === 0 ? "Every requirement reviewed is met." : `Reviewed and not fully met${open.length > shown.length ? ` · showing the first ${shown.length}` : ""}`} />
      <ul className="space-y-2 flex-1">
        {shown.map((r) => (
          <li key={r.standardId + r.ref} className="list-row rounded-xl px-3 py-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-slate-500 truncate">{r.standard} · <span className="font-mono">{r.ref}</span></span>
              <StateChip state={r.state} />
            </div>
            <div className="text-sm text-slate-200 leading-snug mt-0.5">{r.req}</div>
          </li>
        ))}
      </ul>
      {canOpenMapping && open.length > 0 && (
        <button type="button" onClick={onOpenMapping} className="mt-3 inline-flex items-center gap-1.5 self-start text-xs font-medium text-slate-100 hover:underline">
          Open compliance mapping <ArrowRight size={13} />
        </button>
      )}
    </Card>
  );
};
