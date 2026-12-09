import { useMemo } from "react";
import { INCIDENTS } from "@/data/actions";
import { INFOSEC_RISKS } from "@/data/assets";
import { BCPS, BIA_RISK_LINKS, BIA_ROWS } from "@/data/bia";
import { KRIS, RISK_CONTROLS } from "@/data/risks";
import type { LinkageContext } from "@/lib/linkage";
import { useGrc } from "@/store/grc";
import type { Risk } from "@/types/domain";

/** The live linkage context: static registers plus the editable records in the store. */
export const useLinkageContext = (risks: Risk[]): LinkageContext => {
  const assets = useGrc((s) => s.assets);
  const overrides = useGrc((s) => s.overrides);
  const actions = useGrc((s) => s.actions);
  return useMemo(
    () => ({
      risks,
      assets,
      ismsRisks: INFOSEC_RISKS,
      processes: BIA_ROWS,
      bcps: BCPS,
      controls: RISK_CONTROLS,
      kris: KRIS,
      actions,
      incidents: INCIDENTS,
      biaRiskLinks: BIA_RISK_LINKS,
      overrides,
    }),
    [risks, assets, overrides, actions],
  );
};
