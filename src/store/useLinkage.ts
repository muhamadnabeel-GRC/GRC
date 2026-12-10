import { useMemo } from "react";
import { isCounted, toLinkedIncident } from "@/lib/incidents";
import { BCPS, BIA_RISK_LINKS, BIA_ROWS } from "@/data/bia";
import { KRIS } from "@/data/risks";
import type { LinkageContext } from "@/lib/linkage";
import { useGrc } from "@/store/grc";
import type { Risk } from "@/types/domain";

/** The live linkage context: static registers plus the editable records in the store. */
export const useLinkageContext = (risks: Risk[]): LinkageContext => {
  const assets = useGrc((s) => s.assets);
  const overrides = useGrc((s) => s.overrides);
  const ismsRisks = useGrc((s) => s.ismsRisks);
  const actions = useGrc((s) => s.actions);
  const events = useGrc((s) => s.incidents);
  // Accepted events only: drafts, pending reports, duplicates and reports not accepted are not incidents.
  const incidents = useMemo(() => events.filter(isCounted).map(toLinkedIncident), [events]);
  return useMemo(
    () => ({
      risks,
      assets,
      ismsRisks,
      processes: BIA_ROWS,
      bcps: BCPS,
      kris: KRIS,
      actions,
      incidents,
      biaRiskLinks: BIA_RISK_LINKS,
      overrides,
    }),
    [risks, assets, ismsRisks, overrides, actions, incidents],
  );
};
