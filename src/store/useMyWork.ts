"use client";
import { useMemo } from "react";
import { buildMyWork, type WorkItem } from "@/lib/mywork";
import { useBcm } from "@/store/bcm";
import { useCompetenceRecords } from "@/store/competence";
import { useGrc } from "@/store/grc";
import { useIsms } from "@/store/isms";
import { useOrgContext } from "@/store/orgContext";

/** What is waiting for the current person, across every module, from the live records. */
export const useMyWork = (): WorkItem[] => {
  const user = useGrc((s) => s.user);
  const settings = useGrc((s) => s.settings);
  const risks = useGrc((s) => s.risks);
  const actions = useGrc((s) => s.actions);
  const incidents = useGrc((s) => s.incidents);
  const policies = useGrc((s) => s.policies);
  const drafts = useGrc((s) => s.policyDrafts);
  const assets = useGrc((s) => s.assets);
  const ismsRisks = useGrc((s) => s.ismsRisks);
  const analyses = useBcm((s) => s.analyses);
  const plans = useBcm((s) => s.plans);
  const exercises = useBcm((s) => s.exercises);
  const invocations = useBcm((s) => s.invocations);
  const soa = useIsms((s) => s.soa);
  const orgContext = useOrgContext((s) => s.record);
  const competence = useCompetenceRecords();
  return useMemo(
    () => buildMyWork({ user, settings, today: new Date().toISOString().slice(0, 10), risks, actions, incidents, policies, drafts, assets, ismsRisks, soa, orgContext, competence, continuity: { analyses, plans, exercises, invocations } }),
    [user, settings, risks, actions, incidents, policies, drafts, assets, ismsRisks, soa, orgContext, competence, analyses, plans, exercises, invocations],
  );
};
