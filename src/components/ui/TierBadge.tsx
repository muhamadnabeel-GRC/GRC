import type { RiskTier } from "@/types/domain";

export const TIER_META: Record<RiskTier, { short: string; label: string; color: string; bg: string }> = {
  1: { short: "Tier 1", label: "Organizational", color: "#27645d", bg: "rgba(65,155,144,0.14)" },
  2: { short: "Tier 2", label: "Departmental", color: "#414b66", bg: "rgba(44, 46, 58,0.084)" },
};

/** "Tier 1 · Organizational" / "Tier 2 · Departmental". `compact` shows only "T1"/"T2". */
export const TierBadge = ({ tier, compact }: { tier: RiskTier; compact?: boolean }) => {
  const m = TIER_META[tier] ?? TIER_META[2];
  return (
    <span
      className="inline-flex items-center gap-1 text-[11px] rounded-full px-2 py-0.5 font-semibold whitespace-nowrap"
      style={{ color: m.color, background: m.bg }}
      title={`${m.short} · ${m.label}`}
    >
      {compact ? `Tier ${tier}` : (
        <>
          {m.short}
          <span className="font-normal opacity-80">· {m.label}</span>
        </>
      )}
    </span>
  );
};
