"use client";
import { useState, type ReactNode } from "react";
import { IntegrityGuardModal } from "@/components/linkage/IntegrityGuardModal";
import { FIELD_LABEL, checkRatings, critRank, type FloorViolation } from "@/lib/linkage";
import { useGrc } from "@/store/grc";
import { useLinkageContext } from "@/store/useLinkage";
import type { Asset, AssetRatings, Risk } from "@/types/domain";

interface Pending {
  asset: Asset;
  ratings: AssetRatings;
  violations: FloorViolation[];
  go: (r: AssetRatings) => string | null;
}

/**
 * Checks proposed ratings against the minimums an asset's links require before
 * they are sent on. When a rating is too low the user either takes the
 * minimum or keeps the rating with a justification, which is logged.
 *
 * `go` saves the ratings and returns the asset id, or null when the save was refused.
 */
export const useClassificationGuard = (risks: Risk[]): { check: (asset: Asset, ratings: AssetRatings, go: (r: AssetRatings) => string | null) => void; modal: ReactNode } => {
  const ctx = useLinkageContext(risks);
  const [pending, setPending] = useState<Pending | null>(null);

  const check = (asset: Asset, ratings: AssetRatings, go: (r: AssetRatings) => string | null) => {
    const probe: Asset = { ...asset, ...ratings };
    const violations = checkRatings(probe, probe, ctx).filter((v) => !v.override);
    if (!violations.length) {
      go(ratings);
      return;
    }
    setPending({ asset: probe, ratings, violations, go });
  };

  const modal = pending && (
    <IntegrityGuardModal
      assetName={pending.asset.name}
      violations={pending.violations}
      onCancel={() => setPending(null)}
      onApplyMinimum={() => {
        const fixed: AssetRatings = { ...pending.ratings };
        pending.violations.forEach((v) => {
          if (v.field === "crit") fixed.crit = critRank(String(v.required)) > critRank(fixed.crit) ? String(v.required) : fixed.crit;
          else fixed[v.field] = Math.max(fixed[v.field], Number(v.required));
        });
        pending.go(fixed);
        setPending(null);
      }}
      onOverride={(justification) => {
        const id = pending.go(pending.ratings);
        if (id) {
          const { recordOverride, log } = useGrc.getState();
          pending.violations.forEach((v) => recordOverride({ assetId: id, field: v.field, required: v.required, chosen: v.current, justification }));
          const what = pending.violations.map((v) => `${FIELD_LABEL[v.field]} ${v.current} (minimum ${v.required})`).join(", ");
          log({ action: "overrode", object: id, module: "Information Security", category: "Override", detail: `Rating below the minimum on ${pending.asset.name}: ${what}. Justification: “${justification}”`, dept: pending.asset.dept });
        }
        setPending(null);
      }}
    />
  );

  return { check, modal };
};
