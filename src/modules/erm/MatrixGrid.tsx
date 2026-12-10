"use client";
import { Fragment, type ReactNode } from "react";
import { IMPACT_SCALE, LIKELIHOOD_SCALE, matrixRating } from "@/lib/methodology";
import { SCORE_CHIP } from "@/styles/theme";
import type { InherentRating } from "@/types/domain";

export const RATING_CHIP: Record<InherentRating, { bg: string; fg: string }> = { Low: SCORE_CHIP.low, Moderate: SCORE_CHIP.mid, Significant: SCORE_CHIP.high, Extreme: SCORE_CHIP.severe };

interface MatrixGridProps {
  /** What to show in a cell (a count, a tick…). Return null for an empty cell. */
  cell?: (L: number, I: number) => ReactNode;
  onCell?: (L: number, I: number) => void;
  /** Cell to ring. */
  active?: { L: number; I: number } | null;
  /** Fade cells that show nothing. */
  dimEmpty?: boolean;
  /** Show the scale words beside the numbers. */
  labels?: boolean;
  size?: "sm" | "lg";
}

/** The 5×5 inherent matrix: impact up the side, likelihood along the bottom, coloured by the rating each cell gives. */
export const MatrixGrid = ({ cell, onCell, active, dimEmpty, labels, size = "sm" }: MatrixGridProps) => (
  <div>
    <div className="grid gap-1" style={{ gridTemplateColumns: `auto repeat(5, minmax(0, 1fr))` }}>
      {[5, 4, 3, 2, 1].map((I) => (
        <Fragment key={I}>
          <div className="flex items-center justify-end pr-2 text-xs text-slate-400 font-medium whitespace-nowrap">
            {labels && <span className="text-slate-500 mr-1.5 hidden sm:inline">{IMPACT_SCALE[I - 1].label}</span>}
            {I}
          </div>
          {[1, 2, 3, 4, 5].map((L) => {
            const rating = matrixRating(L, I);
            const content = cell?.(L, I);
            const empty = content == null || content === 0 || content === "";
            const on = active?.L === L && active?.I === I;
            return (
              <button
                key={L}
                type="button"
                disabled={!onCell}
                onClick={() => onCell?.(L, I)}
                title={`Impact ${I} ${IMPACT_SCALE[I - 1].label} · Likelihood ${L} ${LIKELIHOOD_SCALE[L - 1].label} → ${rating}`}
                aria-label={`Impact ${I}, likelihood ${L}: ${rating}`}
                className={`rounded-lg flex items-center justify-center font-bold transition-transform ${size === "lg" ? "h-14 text-lg" : "h-9 text-sm"} ${onCell ? "hover:scale-105 cursor-pointer" : "cursor-default"} ${on ? "ring-2 ring-white ring-offset-2 ring-offset-[#ffffff]" : ""}`}
                style={{ background: RATING_CHIP[rating].bg, color: RATING_CHIP[rating].fg, opacity: dimEmpty && empty && !on ? 0.28 : 1 }}
              >
                {empty ? "" : content}
              </button>
            );
          })}
        </Fragment>
      ))}
      <div />
      {[1, 2, 3, 4, 5].map((L) => (
        <div key={L} className="text-center text-xs text-slate-400 font-medium pt-1 leading-tight">
          {L}
          {labels && <div className="text-[10px] text-slate-500 hidden sm:block">{LIKELIHOOD_SCALE[L - 1].label}</div>}
        </div>
      ))}
    </div>
    <div className="flex justify-between text-[11px] text-slate-500 mt-1.5 pl-6">
      <span>Impact ↑</span>
      <span>Likelihood →</span>
    </div>
    <div className="flex flex-wrap gap-3 mt-2 pl-6">
      {(["Low", "Moderate", "Significant", "Extreme"] as const).map((r) => (
        <span key={r} className="text-[11px] text-slate-400 inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm" style={{ background: RATING_CHIP[r].bg }} />
          {r}
        </span>
      ))}
    </div>
  </div>
);
