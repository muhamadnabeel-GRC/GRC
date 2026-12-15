"use client";
import { Lock } from "lucide-react";
import { CONTROL_BANDS, RESIDUAL_MATRIX, RESIDUAL_RISK_LEVEL, matrixRating } from "@/lib/methodology";
import { ATTENTION, LEVELS } from "@/lib/riskRegister";
import { isAboveAppetite } from "@/lib/settings";
import { MatrixGrid } from "@/modules/erm/MatrixGrid";
import { AttentionPill, Box, LevelPill } from "@/modules/erm/parts";
import { useGrc } from "@/store/grc";

/** The rating method, shown as the system applies it. Read-only: it follows the approved register method. */
export const RatingMethod = () => {
  const settings = useGrc((s) => s.settings);
  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-line bg-inset px-4 py-2.5 text-sm text-slate-300 flex items-start gap-2.5">
        <Lock size={15} className="text-slate-400 flex-shrink-0 mt-0.5" />
        <span>The rating method follows the approved register method and is not editable here. What can be changed is where the appetite limit sits on the residual levels: see the Rules tab.</span>
      </div>

      <div className="grid lg:grid-cols-2 gap-4">
        <Box title="1 · Inherent rating matrix" hint="Impact and likelihood, each 1 to 5, give the inherent rating. Impact counts for more than likelihood." color="#2e736c">
          <div className="max-w-md"><MatrixGrid labels cell={(L, I) => matrixRating(L, I)[0]} /></div>
          <p className="text-xs text-slate-400 mt-2">L = Low · M = Moderate · S = Significant · E = Extreme</p>
        </Box>
        <Box title="2 · Control rating bands" hint="Each current control is rated 1 to 10, where 1 is strongest. The risk takes the rounded average." color="#286489">
          <div className="space-y-1.5">
            {CONTROL_BANDS.map((b) => (
              <div key={b.adequacy} className="rounded-lg bg-inset px-3 py-2">
                <div className="flex items-center gap-2"><span className="font-mono text-xs text-slate-400 w-10">{b.from}–{b.to}</span><span className={`text-sm font-medium ${b.adequate ? "text-emerald-300" : b.from >= 7 ? "text-rose-300" : "text-amber-300"}`}>{b.adequacy}</span></div>
                <p className="text-xs text-slate-400 mt-0.5 pl-12">{b.text}</p>
              </div>
            ))}
          </div>
        </Box>
      </div>

      <Box title="3 · Residual matrix" hint="The inherent rating (left) and the control rating (top) give the residual level. The appetite limit is compared with this level." color="#2e736c">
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
        <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-2 mt-4">
          {ATTENTION.map((a) => {
            const above = isAboveAppetite(a, settings);
            return (
              <div key={a} className="rounded-xl bg-inset px-3 py-2.5" data-level={a} data-above-appetite={above}>
                <AttentionPill level={a} />
                <div className="text-xs text-slate-400 mt-1.5">Residual risk level: {RESIDUAL_RISK_LEVEL[a]}</div>
                <div className={`text-xs font-medium mt-0.5 ${above ? "text-rose-300" : "text-emerald-300"}`}>{above ? "Above appetite: plan or acceptance needed" : "Within appetite"}</div>
              </div>
            );
          })}
        </div>
      </Box>
    </div>
  );
};
