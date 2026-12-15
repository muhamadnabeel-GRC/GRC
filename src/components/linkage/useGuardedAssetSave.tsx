"use client";
import { useState, type ReactNode } from "react";
import { IntegrityGuardModal } from "@/components/linkage/IntegrityGuardModal";
import { FIELD_LABEL, checkRatings, critRank, type FloorViolation } from "@/lib/linkage";
import { toast } from "@/lib/toast";
import { useGrc } from "@/store/grc";
import { useLinkageContext } from "@/store/useLinkage";
import type { Asset, Risk } from "@/types/domain";

interface Pending {
  asset: Asset;
  proposed: Asset;
  isNew: boolean;
  violations: FloorViolation[];
  onDone?: (saved: Asset) => void;
}

/**
 * Save an asset (new or edited) through the integrity guard.
 * Returns `save(...)` and the `modal` element to render.
 */
export const useGuardedAssetSave = (risks: Risk[]): { save: (asset: Asset, proposed: Asset, opts?: { isNew?: boolean; onDone?: (a: Asset) => void }) => void; modal: ReactNode } => {
  const ctx = useLinkageContext(risks);
  const { addAsset, updateAsset, recordOverride, log } = useGrc.getState();
  const [pending, setPending] = useState<Pending | null>(null);

  const commit = (p: Omit<Pending, "violations">, saved: Asset, detail: string, category = "Configuration") => {
    if (p.isNew) {
      addAsset(saved);
      log({ action: "registered", object: saved.id, module: "Information Security", category: "Record created", detail: `Registered asset ${saved.name} (C${saved.C}/I${saved.I}/A${saved.A}, ${saved.crit})${detail ? " · " + detail : ""}`, dept: saved.dept });
    } else {
      updateAsset(saved.id, saved);
      log({ action: "updated", object: saved.id, module: "Information Security", category, detail: `${saved.name}: ${detail}`, dept: saved.dept });
    }
    p.onDone?.(saved);
  };

  const describe = (from: Asset, to: Asset) =>
    (["C", "I", "A", "crit"] as const)
      .filter((f) => String(from[f]) !== String(to[f]))
      .map((f) => `${FIELD_LABEL[f]} ${from[f]} → ${to[f]}`)
      .join(", ") || "no rating change";

  const save: ReturnType<typeof useGuardedAssetSave>["save"] = (asset, proposed, opts = {}) => {
    // The floor is evaluated with the proposed links (supports/classification), not the stored ones.
    const violations = checkRatings(proposed, proposed, ctx).filter((v) => !v.override);
    const base = { asset, proposed, isNew: !!opts.isNew, onDone: opts.onDone };
    if (!violations.length) {
      commit(base, proposed, opts.isNew ? "" : describe(asset, proposed));
      toast(opts.isNew ? `${proposed.name} registered` : `${proposed.name} ratings saved`, "success");
      return;
    }
    setPending({ ...base, violations });
  };

  const modal = pending && (
    <IntegrityGuardModal
      assetName={pending.proposed.name}
      violations={pending.violations}
      onCancel={() => setPending(null)}
      onApplyMinimum={() => {
        const fixed: Asset = { ...pending.proposed };
        pending.violations.forEach((v) => {
          if (v.field === "crit") fixed.crit = critRank(String(v.required)) > critRank(fixed.crit) ? String(v.required) : fixed.crit;
          else fixed[v.field] = Math.max(fixed[v.field], Number(v.required));
        });
        commit(pending, fixed, `system minimum applied (${describe(pending.proposed, fixed)})`);
        toast(`System minimum applied to ${fixed.name}`, "success");
        setPending(null);
      }}
      onOverride={(justification) => {
        pending.violations.forEach((v) =>
          recordOverride({ assetId: pending.proposed.id, field: v.field, required: v.required, chosen: v.current, justification }),
        );
        const what = pending.violations.map((v) => `${FIELD_LABEL[v.field]} ${v.current} (minimum ${v.required})`).join(", ");
        commit(pending, pending.proposed, pending.isNew ? "" : describe(pending.asset, pending.proposed));
        log({
          action: "overrode",
          object: pending.proposed.id,
          module: "Information Security",
          category: "Override",
          detail: `Integrity override on ${pending.proposed.name}: ${what}. Justification: “${justification}”`,
          dept: pending.proposed.dept,
        });
        toast("Override recorded in the Activity Log for the Risk Specialist to review", "warning");
        setPending(null);
      }}
    />
  );

  return { save, modal };
};
