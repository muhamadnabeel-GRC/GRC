import { SCORE_CHIP, ciaLevel, type ScoreLevel } from "@/styles/theme";

/** A small, high-contrast square showing a score. */
export const ScoreChip = ({ value, level, label, title, size = "md" }: { value: number | string; level: ScoreLevel; label?: string; title?: string; size?: "sm" | "md" }) => {
  const c = SCORE_CHIP[level];
  const box = size === "sm" ? "w-6 h-6 text-xs" : "w-7 h-7 text-sm";
  return (
    <span className="inline-flex flex-col items-center gap-0.5" title={title}>
      {label && <span className="text-[9px] font-semibold text-slate-500 leading-none">{label}</span>}
      <span className={`${box} rounded-md inline-flex items-center justify-center font-bold tabular-nums`} style={{ background: c.bg, color: c.fg }}>
        {value}
      </span>
    </span>
  );
};

/** Confidentiality / Integrity / Availability shown as three labelled chips. */
export const CiaChips = ({ C, I, A, size }: { C: number; I: number; A: number; size?: "sm" | "md" }) => (
  <span className="inline-flex items-end gap-1.5">
    <ScoreChip value={C} level={ciaLevel(C)} label="C" title={`Confidentiality ${C}/5`} size={size} />
    <ScoreChip value={I} level={ciaLevel(I)} label="I" title={`Integrity ${I}/5`} size={size} />
    <ScoreChip value={A} level={ciaLevel(A)} label="A" title={`Availability ${A}/5`} size={size} />
  </span>
);
