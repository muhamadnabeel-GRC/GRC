// @ts-nocheck
import React from "react";
import { matrixRating } from "@/lib/methodology";
import { SCORE_CHIP } from "@/styles/theme";

/* ──────────────────── 5×5 Heatmap (impact-weighted matrix) ──────────────────── */
const Heatmap = ({ risks, onCell }) => {
  const cellColor = (L, I) => {
    const r = matrixRating(L, I);
    return SCORE_CHIP[{ Low: "low", Moderate: "mid", Significant: "high", Extreme: "severe" }[r]];
  };
  return (
    <div>
      <div className="grid gap-1" style={{ gridTemplateColumns: "auto repeat(5, 1fr)" }}>
        {[5, 4, 3, 2, 1].map(I => (
          <React.Fragment key={I}>
            <div className="flex items-center justify-end pr-2 text-xs text-slate-400 font-medium">{I}</div>
            {[1, 2, 3, 4, 5].map(L => {
              const here = risks.filter(r => r.L === L && r.I === I);
              return (
                <button key={L} onClick={() => here.length && onCell?.(here)}
                  className="aspect-square rounded-lg flex items-center justify-center text-base font-bold transition-transform hover:scale-105"
                  style={{ background: cellColor(L, I).bg, color: cellColor(L, I).fg, opacity: here.length ? 1 : 0.22, minWidth: 0 }}
                  title={here.map(r => r.id + " " + r.title).join("\n") || "No risks"}>
                  {here.length || ""}
                </button>
              );
            })}
          </React.Fragment>
        ))}
        <div />
        {[1, 2, 3, 4, 5].map(L => <div key={L} className="text-center text-xs text-slate-400 font-medium pt-1">{L}</div>)}
      </div>
      <div className="flex justify-between text-xs text-slate-400 mt-1 pl-6"><span>Likelihood →</span><span>Impact ↑</span></div>
    </div>
  );
};
