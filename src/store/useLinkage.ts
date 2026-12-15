import { useMemo } from "react";
import { isCounted, toLinkedIncident } from "@/lib/incidents";
import { toBcps, toBiaRows, toRiskLinks } from "@/lib/continuity";
import { useBcm } from "@/store/bcm";
import { KRIS } from "@/data/risks";
import type { LinkageContext } from "@/lib/linkage";
import { useGrc } from "@/store/grc";
import type { Risk } from "@/types/domain";

/** The live linkage context: every register is read from the stores, so a change in one module shows in the others. */
export const useLinkageContext = (risks: Risk[]): LinkageContext => {
  const assets = useGrc((s) => s.assets);
  const overrides = useGrc((s) => s.overrides);
  const ismsRisks = useGrc((s) => s.ismsRisks);
  const actions = useGrc((s) => s.actions);
  const events = useGrc((s) => s.incidents);
  // Accepted events only: drafts, pending reports, duplicates and reports not accepted are not incidents.
  const incidents = useMemo(() => events.filter(isCounted).map(toLinkedIncident), [events]);
  // Continuity: processes, plans and their links to risks come from the live impact analyses, plans and exercises.
  const analyses = useBcm((b) => b.analyses);
  const plans = useBcm((b) => b.plans);
  const exercises = useBcm((b) => b.exercises);
  const processes = useMemo(() => toBiaRows(analyses), [analyses]);
  const bcps = useMemo(() => toBcps({ plans, exercises }), [plans, exercises]);
  const biaRiskLinks = useMemo(() => toRiskLinks(analyses), [analyses]);
  return useMemo(
    () => ({
      risks,
      assets,
      ismsRisks,
      processes,
      bcps,
      kris: KRIS,
      actions,
      incidents,
      biaRiskLinks,
      overrides,
    }),
    [risks, assets, ismsRisks, overrides, actions, incidents, processes, bcps, biaRiskLinks],
  );
};
