/**
 * Shared client state (handover: "Zustand for UI state").
 *
 * Holds the records the integrated-risk features edit across modules — asset
 * ratings, rating overrides, corrective actions and the activity log — so a
 * change in Information Security shows up immediately in ERM, BCM and the
 * dashboard. Persisted to localStorage until the database layer replaces it.
 */
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { ACTIONS } from "@/data/actions";
import { ASSETS, INFOSEC_RISKS } from "@/data/assets";
import { ACTIVITY } from "@/data/constants";
import { POLICY_DOCS, POLICY_SUGGESTIONS } from "@/data/policies";
import { seedRisks } from "@/data/risks";
import type { PolicyReviewResult } from "@/lib/policyReview";
import { completeRisk, nextControlRef, nextTreatmentRef, withControls } from "@/lib/riskRegister";
import type { ActivityEntry, Asset, CorrectiveAction, InfosecRisk, PolicyDoc, PolicyReviewEngine, PolicyRiskSuggestion, RatingOverride, Risk, RiskControl, RiskTreatment, Role, SuggestionStatus } from "@/types/domain";

export interface CurrentUser {
  name: string;
  title: string;
  role: Role;
  dept: string;
}

/** Demo personas behind the role selector (replaced by real auth later). */
export const personaFor = (role: Role, dept: string): CurrentUser => {
  switch (role) {
    case "GRC Administrator":
      return { name: "Amira Hassan", title: "GRC Director", role, dept: "GRC" };
    case "Department Head":
      return { name: `Head of ${dept}`, title: `Head of ${dept}`, role, dept };
    case "Risk / BCM Champion":
      return { name: `${dept} Champion`, title: `Risk / BCM Champion · ${dept}`, role, dept };
    default:
      return { name: "Alex Morgan", title: `Officer · ${dept}`, role, dept };
  }
};

const nowIso = () => new Date().toISOString().slice(0, 16);
let seq = 0;
const uid = (p: string) => `${p}-${Date.now().toString(36)}${(seq++).toString(36)}`;

type LogInput = Pick<ActivityEntry, "action" | "object" | "module" | "category" | "detail"> & Partial<Pick<ActivityEntry, "dept">>;

interface GrcState {
  user: CurrentUser;
  assets: Asset[];
  /** ISO 27001 asset-level risks; each rolls up to an ERM risk via `erm`. */
  ismsRisks: InfosecRisk[];
  /** The enterprise risk register. */
  risks: Risk[];
  overrides: RatingOverride[];
  actions: CorrectiveAction[];
  activity: ActivityEntry[];
  /** Policies and procedures added for review. */
  policies: PolicyDoc[];
  /** Risks proposed from those documents; offered on Identify a Risk per department. */
  policySuggestions: PolicyRiskSuggestion[];
  /** Suggestion the user chose to turn into a risk (carried into the Identify a Risk form; not saved). */
  draftSuggestionId: string | null;

  setUser: (u: CurrentUser) => void;
  /** Append to the audit trail. Entries are never edited or removed. */
  log: (e: LogInput) => void;
  addAsset: (a: Asset) => void;
  updateAsset: (id: string, patch: Partial<Asset>) => void;
  /** Add a risk (or replace one with the same id). Missing register fields are filled in. */
  addRisk: (r: Partial<Risk> & Pick<Risk, "id" | "title" | "dept">) => void;
  updateRisk: (id: string, patch: Partial<Risk>) => void;
  /** Add or update a current control (matched on its reference; a blank reference gets the next one). */
  saveControl: (riskId: string, c: RiskControl) => void;
  removeControl: (riskId: string, ref: string) => void;
  /** Add or update an additional (treatment) control. */
  saveTreatment: (riskId: string, t: RiskTreatment) => void;
  removeTreatment: (riskId: string, ref: string) => void;
  /** Link (or unlink with null) an asset risk to the enterprise risk it rolls up to. */
  linkIsmsRisk: (id: string, ermId: string | null) => void;
  recordOverride: (o: Omit<RatingOverride, "id" | "ts" | "actor" | "role">) => RatingOverride;
  addAction: (a: CorrectiveAction) => void;
  setActions: (fn: (rows: CorrectiveAction[]) => CorrectiveAction[]) => void;
  addPolicy: (d: PolicyDoc) => void;
  removePolicy: (id: string) => void;
  /** Store a review and replace the document's untouched suggestions with the new ones. */
  setPolicyReview: (docId: string, engine: PolicyReviewEngine, result: PolicyReviewResult) => void;
  setSuggestionStatus: (id: string, status: SuggestionStatus, riskId?: string) => void;
  setDraftSuggestion: (id: string | null) => void;
  resetDemo: () => void;
}

const initial = () => ({
  assets: ASSETS, ismsRisks: INFOSEC_RISKS, risks: seedRisks, overrides: [] as RatingOverride[], actions: ACTIONS, activity: ACTIVITY,
  policies: POLICY_DOCS, policySuggestions: POLICY_SUGGESTIONS, draftSuggestionId: null as string | null,
});

const norm = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

export const useGrc = create<GrcState>()(
  persist(
    (set, get) => ({
      user: personaFor("GRC Administrator", "Operations"),
      ...initial(),

      setUser: (user) => set({ user }),
      log: (e) => {
        const u = get().user;
        const entry: ActivityEntry = { id: uid("ACT"), ts: nowIso(), actor: u.name, role: u.title, dept: e.dept ?? u.dept, ...e };
        set((s) => ({ activity: [entry, ...s.activity] }));
      },
      addAsset: (a) => set((s) => ({ assets: [...s.assets, a] })),
      updateAsset: (id, patch) => set((s) => ({ assets: s.assets.map((a) => (a.id === id ? { ...a, ...patch } : a)) })),
      addRisk: (r) =>
        set((s) => {
          const others = s.risks.filter((x) => x.id !== r.id);
          return { risks: [...others, completeRisk(r, others)] };
        }),
      updateRisk: (id, patch) => set((s) => ({ risks: s.risks.map((r) => (r.id === id ? { ...r, ...patch } : r)) })),
      saveControl: (riskId, c) =>
        set((s) => ({
          risks: s.risks.map((r) => {
            if (r.id !== riskId) return r;
            const list = r.controls ?? [];
            return withControls(r, c.ref && list.some((x) => x.ref === c.ref) ? list.map((x) => (x.ref === c.ref ? c : x)) : [...list, { ...c, ref: nextControlRef(r) }]);
          }),
        })),
      removeControl: (riskId, ref) => set((s) => ({ risks: s.risks.map((r) => (r.id === riskId ? withControls(r, (r.controls ?? []).filter((x) => x.ref !== ref)) : r)) })),
      saveTreatment: (riskId, t) =>
        set((s) => ({
          risks: s.risks.map((r) => {
            if (r.id !== riskId) return r;
            const list = r.treatments ?? [];
            const treatments = t.ref && list.some((x) => x.ref === t.ref) ? list.map((x) => (x.ref === t.ref ? t : x)) : [...list, { ...t, ref: nextTreatmentRef(r) }];
            return { ...r, treatments, mitOwner: treatments[0]?.owner ?? r.mitOwner, treatment: r.treatment === "—" || r.treatment === "Accept" ? "Reduce" : r.treatment };
          }),
        })),
      removeTreatment: (riskId, ref) => set((s) => ({ risks: s.risks.map((r) => (r.id === riskId ? { ...r, treatments: (r.treatments ?? []).filter((x) => x.ref !== ref) } : r)) })),
      linkIsmsRisk: (id, ermId) =>
        set((s) => ({ ismsRisks: s.ismsRisks.map((r) => (r.id === id ? { ...r, erm: ermId, linkType: ermId ? "Rolls up to ERM" : "Asset-level only" } : r)) })),
      recordOverride: (o) => {
        const u = get().user;
        const rec: RatingOverride = { ...o, id: uid("OVR"), ts: nowIso(), actor: u.name, role: u.title };
        set((s) => ({ overrides: [...s.overrides, rec] }));
        return rec;
      },
      addAction: (a) => set((s) => ({ actions: [a, ...s.actions] })),
      setActions: (fn) => set((s) => ({ actions: fn(s.actions) })),
      addPolicy: (d) => set((s) => ({ policies: [d, ...s.policies] })),
      // Suggestions already turned into risks stay as a record; the rest go with the document.
      removePolicy: (id) => set((s) => ({ policies: s.policies.filter((d) => d.id !== id), policySuggestions: s.policySuggestions.filter((x) => x.docId !== id || x.status === "added") })),
      setPolicyReview: (docId, engine, result) =>
        set((s) => {
          const decided = s.policySuggestions.filter((x) => x.docId === docId && x.status !== "new");
          const seen = new Set(decided.map((x) => norm(x.title)));
          const fresh: PolicyRiskSuggestion[] = [];
          for (const r of result.risks) {
            const key = norm(r.title);
            if (!key || seen.has(key)) continue; // don't re-offer what was already added or dismissed
            seen.add(key);
            fresh.push({ ...r, id: uid("SUG"), docId, status: "new" });
          }
          return {
            policies: s.policies.map((d) => (d.id === docId ? { ...d, review: { at: nowIso(), engine, summary: result.summary, gaps: result.gaps } } : d)),
            policySuggestions: [...s.policySuggestions.filter((x) => x.docId !== docId || x.status !== "new"), ...fresh],
          };
        }),
      setSuggestionStatus: (id, status, riskId) => set((s) => ({ policySuggestions: s.policySuggestions.map((x) => (x.id === id ? { ...x, status, riskId: status === "added" ? riskId : undefined } : x)) })),
      setDraftSuggestion: (draftSuggestionId) => set({ draftSuggestionId }),
      resetDemo: () => set(initial()),
    }),
    {
      name: "keystone-grc-v2",
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ assets: s.assets, ismsRisks: s.ismsRisks, risks: s.risks, overrides: s.overrides, actions: s.actions, activity: s.activity, policies: s.policies, policySuggestions: s.policySuggestions }),
      // Rehydrated from App after mount, so server and first client render match.
      skipHydration: true,
    },
  ),
);

/** Next free corrective-action id (CA-032, CA-033, …). */
export const nextActionId = (rows: CorrectiveAction[]): string => {
  const n = Math.max(0, ...rows.map((a) => parseInt(a.id.replace(/\D/g, ""), 10) || 0)) + 1;
  return `CA-${String(n).padStart(3, "0")}`;
};
