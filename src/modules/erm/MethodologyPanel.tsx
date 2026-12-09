"use client";
import { Card } from "@/components/ui/Card";
import { ATTENTION_TEXT, CONTROL_BANDS, IMPACT_SCALE, LIKELIHOOD_FACTORS, LIKELIHOOD_SCALE, RESIDUAL_MATRIX, RESIDUAL_RISK_LEVEL, matrixRating } from "@/lib/methodology";
import { ATTENTION, LEVELS, REGISTER_COLUMNS, type ColumnGroup } from "@/lib/riskRegister";
import { CATEGORY_GROUPS, CATEGORY_GROUP_COLOR, CATEGORY_GUIDE, RISK_CATEGORIES, categoryGroup, categoryShort } from "@/lib/riskTaxonomy";
import { RES_COLORS } from "@/styles/theme";
import { MatrixGrid } from "./MatrixGrid";
import { AttentionPill, Box, LevelPill } from "./parts";

const STEPS: [string, string, string][] = [
  ["1 · Inherent", "Impact (1–5) and likelihood (1–5) are read off the matrix to give the inherent rating. Their sum is kept as the risk score.", "#fb923c"],
  ["2 · Controls", "Each current control is rated 1–10, where 1 is strongest. The risk takes the average, rounded.", "#38bdf8"],
  ["3 · Residual", "The inherent rating and the control rating together give the management attention level, which stands for the residual risk level.", "#2dd4bf"],
  ["4 · Final", "The same table is read again with the rating of the additional (treatment) controls. That is the target.", "#a78bfa"],
];
const GROUPS: [ColumnGroup, string][] = [["Risk register", "#2dd4bf"], ["Current controls", "#38bdf8"], ["Risk treatment", "#fb923c"]];
const TIERS: [string, string, string, string][] = [
  ["Tier 1 · Organizational", "Risks to the organization as a whole or across departments. Owned by executives and overseen by the Risk & Resilience Committee.", "e.g. ERM-001 Critical digital services disruption", "#5eead4"],
  ["Tier 2 · Departmental", "Risks within one department or section, managed locally. Escalated to Tier 1 when other departments are affected.", "e.g. ERM-010 Data centre outage (IT)", "#cbd5e1"],
  ["Asset level · ISO 27001", "Risks to a single information asset, assessed by the security team. Each one rolls up to a Tier 1 or Tier 2 risk.", "e.g. IS-01 Ransomware on ERP Core → ERM-001", "#c4b5fd"],
];

/** The scoring method in one place: scales, both matrices, control ratings, categories, and where each register field is captured. */
export const MethodologyPanel = () => (
  <div className="space-y-4">
    <Card className="p-5">
      <div className="font-semibold text-slate-100">How a risk is scored</div>
      <p className="text-sm text-slate-400 mt-0.5 mb-3">Four steps, the same for every risk. The system does the look-ups; you supply the judgement.</p>
      <div className="grid md:grid-cols-2 xl:grid-cols-4 gap-3">
        {STEPS.map(([t, d, c]) => (
          <div key={t} className="rounded-xl border border-white/5 bg-black/15 p-4">
            <div className="text-sm font-semibold" style={{ color: c }}>{t}</div>
            <p className="text-xs text-slate-300 mt-1.5">{d}</p>
          </div>
        ))}
      </div>
    </Card>

    <div className="grid lg:grid-cols-2 gap-4">
      <Box title="Impact scale" hint="How bad it would be if it happened." color="#fb923c">
        <div className="space-y-1">
          {[...IMPACT_SCALE].reverse().map((s) => (
            <div key={s.v} className="flex items-center gap-3 rounded-lg bg-black/20 px-3 py-1.5"><span className="w-6 h-6 rounded-full bg-slate-700 text-xs font-bold text-slate-200 flex items-center justify-center">{s.v}</span><span className="text-sm text-slate-100">{s.label}</span></div>
          ))}
        </div>
      </Box>
      <Box title="Likelihood scale" hint="How likely it is to happen." color="#38bdf8">
        <div className="space-y-1">
          {[...LIKELIHOOD_SCALE].reverse().map((s) => (
            <div key={s.v} className="flex items-start gap-3 rounded-lg bg-black/20 px-3 py-1.5"><span className="w-6 h-6 rounded-full bg-slate-700 text-xs font-bold text-slate-200 flex items-center justify-center flex-shrink-0">{s.v}</span><span><span className="text-sm text-slate-100">{s.label}</span><span className="block text-xs text-slate-400">{s.text}</span></span></div>
          ))}
        </div>
        <div className="mt-3 text-xs text-slate-400">
          <div className="font-semibold text-slate-300 mb-1">Three things to weigh</div>
          <ul className="space-y-0.5">{LIKELIHOOD_FACTORS.map((f) => <li key={f.k}><b className="text-slate-200">{f.k}.</b> {f.text}</li>)}</ul>
        </div>
      </Box>
    </div>

    <div className="grid lg:grid-cols-2 gap-4">
      <Box title="Inherent rating matrix" hint="Impact counts for more than likelihood: a catastrophic impact is never rated below Significant." color="#2dd4bf">
        <div className="max-w-md"><MatrixGrid labels cell={(L, I) => matrixRating(L, I)[0]} /></div>
        <p className="text-xs text-slate-400 mt-2">L = Low · M = Moderate · S = Significant · E = Extreme</p>
      </Box>
      <Box title="Control rating" hint="1 is strongest, 10 is weakest. A control that exists but is not followed counts as 5 or above." color="#38bdf8">
        <div className="space-y-1.5">
          {CONTROL_BANDS.map((b) => (
            <div key={b.adequacy} className="rounded-lg bg-black/20 px-3 py-2">
              <div className="flex items-center gap-2"><span className="font-mono text-xs text-slate-400 w-10">{b.from}–{b.to}</span><span className={`text-sm font-medium ${b.adequate ? "text-emerald-300" : b.from >= 7 ? "text-rose-300" : "text-amber-300"}`}>{b.adequacy}</span></div>
              <p className="text-xs text-slate-400 mt-0.5 pl-12">{b.text}</p>
            </div>
          ))}
        </div>
      </Box>
    </div>

    <Box title="Residual matrix — management attention level" hint="Find the inherent rating on the left and the control rating along the top. The same table gives the final level when read with the additional control rating." color="#2dd4bf">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-xs text-slate-400">
              <th className="px-3 py-2 text-left font-medium">Inherent rating ↓ · control rating →</th>
              {CONTROL_BANDS.map((b) => <th key={b.adequacy} className="px-3 py-2 font-medium text-center whitespace-nowrap">{b.from}–{b.to}<div className="text-[10px] text-slate-500 font-normal">{b.adequacy.split("-")[1]}</div></th>)}
            </tr>
          </thead>
          <tbody>
            {LEVELS.map((l) => (
              <tr key={l} className="border-t border-slate-700/70">
                <td className="px-3 py-2"><LevelPill level={l} /></td>
                {RESIDUAL_MATRIX[l].map((a, i) => <td key={i} className="px-3 py-2 text-center"><AttentionPill level={a} /></td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="grid md:grid-cols-2 xl:grid-cols-4 gap-3 mt-4">
        {ATTENTION.map((a) => (
          <div key={a} className="rounded-xl p-3" style={{ background: RES_COLORS[a].bg }}>
            <div className="text-sm font-semibold" style={{ color: RES_COLORS[a].text }}>{a}</div>
            <div className="text-[11px] mt-0.5 opacity-80" style={{ color: RES_COLORS[a].text }}>Risk level: {RESIDUAL_RISK_LEVEL[a]} · Status: {a === "No Major Concern" ? "Inactive" : "Active"}</div>
            <p className="text-xs mt-1.5" style={{ color: RES_COLORS[a].text }}>{ATTENTION_TEXT[a]}</p>
          </div>
        ))}
      </div>
    </Box>

    <Box title="Risk categories" hint={`${RISK_CATEGORIES.length} categories in ${CATEGORY_GROUPS.length} groups. Pick the one that best describes where the risk comes from.`} color="#a78bfa">
      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-3">
        {CATEGORY_GROUPS.map((g) => {
          const subs = RISK_CATEGORIES.filter((c) => c !== g && categoryGroup(c) === g);
          return (
            <div key={g} className="rounded-xl border border-white/5 bg-black/15 p-3.5">
              <div className="flex items-center gap-2"><span className="w-2.5 h-2.5 rounded-full" style={{ background: CATEGORY_GROUP_COLOR[g] }} /><span className="text-sm font-semibold text-slate-100">{g}</span>{g === "Artificial Intelligence" && <span className="text-[10px] rounded-full px-1.5 py-0.5 bg-fuchsia-500/20 text-fuchsia-200 font-semibold">New</span>}</div>
              <p className="text-xs text-slate-400 mt-1">{CATEGORY_GUIDE[g]}</p>
              {subs.length > 0 && <div className="flex flex-wrap gap-1 mt-2">{subs.map((c) => <span key={c} className="text-[11px] rounded-full px-2 py-0.5 bg-white/[0.05] text-slate-300">{categoryShort(c)}</span>)}</div>}
            </div>
          );
        })}
      </div>
    </Box>

    <Box title="Where each register field is captured" hint="Every column of the risk register, and the step of the cycle that fills it in. Fields marked “auto” are calculated." color="#94a3b8">
      <div className="grid lg:grid-cols-3 gap-3">
        {GROUPS.map(([g, c]) => (
          <div key={g} className="rounded-xl border border-white/5 bg-black/15 overflow-hidden">
            <div className="px-3 py-2 text-xs font-semibold uppercase tracking-wide text-slate-900" style={{ background: c }}>{g}</div>
            <div className="p-2 space-y-0.5">
              {REGISTER_COLUMNS.filter((x) => x.group === g).map((x) => (
                <div key={x.key} className="flex items-center justify-between gap-2 px-2 py-1 rounded-md hover:bg-white/[0.03]">
                  <span className="text-xs text-slate-200">{x.label}{x.auto && <span className="ml-1.5 text-[10px] text-slate-500 border border-dashed border-white/10 rounded px-1">auto</span>}</span>
                  <span className="text-[11px] text-slate-500 whitespace-nowrap">{x.captured === "Assessment Workshop" ? "Assess" : x.captured === "Controls & Reassessment" ? "Controls" : x.captured === "Identify a Risk" ? "Identify" : "Treatment"}</span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </Box>

    <Card className="p-5">
      <div className="font-semibold text-slate-100 text-sm mb-1">How the risk levels fit together</div>
      <p className="text-xs text-slate-400 mb-3">One risk universe, three levels of detail. Lower levels roll up; nothing is managed in isolation.</p>
      <div className="grid md:grid-cols-3 gap-3">
        {TIERS.map(([t, d, ex, c], i) => (
          <div key={t} className="rounded-xl border border-white/5 bg-black/15 p-4">
            <div className="flex items-center gap-2"><span className="w-5 h-5 rounded-full text-[11px] font-bold flex items-center justify-center" style={{ background: c + "22", color: c }}>{i + 1}</span><span className="text-sm font-semibold" style={{ color: c }}>{t}</span></div>
            <p className="text-xs text-slate-300 mt-1.5">{d}</p>
            <div className="text-[11px] text-slate-500 mt-2 font-mono">{ex}</div>
          </div>
        ))}
      </div>
    </Card>
  </div>
);
