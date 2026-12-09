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
import type { ActivityEntry, Asset, CorrectiveAction, InfosecRisk, RatingOverride, Risk, Role } from "@/types/domain";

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
  /** Enterprise risks added in this browser (new submissions and ISMS escalations). */
  addedRisks: Risk[];
  overrides: RatingOverride[];
  actions: CorrectiveAction[];
  activity: ActivityEntry[];

  setUser: (u: CurrentUser) => void;
  /** Append to the audit trail. Entries are never edited or removed. */
  log: (e: LogInput) => void;
  addAsset: (a: Asset) => void;
  updateAsset: (id: string, patch: Partial<Asset>) => void;
  addRisk: (r: Risk) => void;
  /** Link (or unlink with null) an asset risk to the enterprise risk it rolls up to. */
  linkIsmsRisk: (id: string, ermId: string | null) => void;
  recordOverride: (o: Omit<RatingOverride, "id" | "ts" | "actor" | "role">) => RatingOverride;
  addAction: (a: CorrectiveAction) => void;
  setActions: (fn: (rows: CorrectiveAction[]) => CorrectiveAction[]) => void;
  resetDemo: () => void;
}

const initial = () => ({ assets: ASSETS, ismsRisks: INFOSEC_RISKS, addedRisks: [] as Risk[], overrides: [] as RatingOverride[], actions: ACTIONS, activity: ACTIVITY });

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
      addRisk: (r) => set((s) => ({ addedRisks: [...s.addedRisks.filter((x) => x.id !== r.id), r] })),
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
      resetDemo: () => set(initial()),
    }),
    {
      name: "keystone-grc-v1",
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ assets: s.assets, ismsRisks: s.ismsRisks, addedRisks: s.addedRisks, overrides: s.overrides, actions: s.actions, activity: s.activity }),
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
