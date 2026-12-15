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
import { INCIDENT_EVENTS } from "@/data/incidents";
import { POLICY_DOCS, POLICY_DRAFTS, POLICY_SUGGESTIONS } from "@/data/policies";
import { seedRisks } from "@/data/risks";
import { apply as applyIncident, nextIncidentRef, type Command as IncidentCommand, type Result as IncidentResult } from "@/lib/incidents";
import { decide, markPublished, submit, toPolicyDoc, withdraw } from "@/lib/policyDraft";
import type { PolicyReviewResult } from "@/lib/policyReview";
import { completeRisk, nextControlRef, nextTreatmentRef, withControls } from "@/lib/riskRegister";
import { apply as applyRisk, flagReview, raise as raiseRiskRecord, type Command as RiskCommand, type RaiseInput, type Result as RiskResult } from "@/lib/riskWorkflow";
import { DEFAULT_SETTINGS, changeSettings, type SettingsPatch } from "@/lib/settings";
import type { IncidentEvent } from "@/types/incident";
import type { ActivityEntry, Asset, CorrectiveAction, GrcSettings, InfosecRisk, PolicyDoc, PolicyDraft, PolicyReviewEngine, PolicyRiskSuggestion, RatingOverride, Risk, RiskControl, RiskTreatment, Role, SuggestionStatus } from "@/types/domain";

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
    case "Risk Committee":
      return { name: "Risk Committee Chair", title: "Risk Management Committee", role, dept: "GRC" };
    case "Department Head":
      return { name: `Head of ${dept}`, title: `Head of ${dept}`, role, dept };
    case "Risk / BCM Champion":
      return { name: `${dept} Champion`, title: `Risk / BCM Champion · ${dept}`, role, dept };
    case "HSE Coordinator":
      // In the demo this persona also holds the HSE reviewer authority.
      return { name: "Rana Saeed", title: "HSE Coordinator", role, dept: "Operations" };
    default:
      return { name: "Alex Morgan", title: `Officer · ${dept}`, role, dept };
  }
};

const nowIso = () => new Date().toISOString().slice(0, 16);
/** Local date and time, so incident decisions line up with the "when it happened" times people enter. */
const nowLocal = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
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
  /** Policies and procedures being drafted or going through approval. */
  policyDrafts: PolicyDraft[];
  /** Suggestion the user chose to turn into a risk (carried into the Identify a Risk form; not saved). */
  draftSuggestionId: string | null;
  /** Incident portal: Risk and HSE events, including each reporter's private drafts. */
  incidents: IncidentEvent[];
  /** Rules an administrator can change: appetite limit, deadlines, review intervals. */
  settings: GrcSettings;

  setUser: (u: CurrentUser) => void;
  /** Append to the audit trail. Entries are never edited or removed. */
  log: (e: LogInput) => void;
  addAsset: (a: Asset) => void;
  updateAsset: (id: string, patch: Partial<Asset>) => void;
  /** Add a risk (or replace one with the same id). Missing register fields are filled in. */
  addRisk: (r: Partial<Risk> & Pick<Risk, "id" | "title" | "dept">) => void;
  updateRisk: (id: string, patch: Partial<Risk>) => void;
  /** Draft a new risk as the current user. It enters the register only after approval. */
  raiseRisk: (input: RaiseInput) => Risk;
  /** Apply a workflow step to a risk as the current user. Nothing changes when it is refused. */
  riskCommand: (id: string, cmd: RiskCommand) => RiskResult;
  /** System hand-off: make a registered risk due for review now (after an incident, a failed exercise, a worsened asset risk). */
  flagRiskReview: (id: string, trigger: string, ref?: string) => void;
  /** Change the rules (administrator only, with a reason). */
  updateSettings: (patch: SettingsPatch, reason: string) => { ok: boolean; error?: string };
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
  /** Add a draft, or replace the one with the same id. */
  saveDraft: (d: PolicyDraft) => void;
  removeDraft: (id: string) => void;
  /** Send a finished draft for approval. Returns the draft as it now stands. */
  submitDraft: (id: string) => PolicyDraft | undefined;
  /** Take a draft back from approval to edit it. */
  withdrawDraft: (id: string) => void;
  /**
   * Approve or send back at the current stage, as the current user. Final
   * approval publishes the document to the library and returns it.
   */
  decideDraft: (id: string, decision: "approve" | "return", note: string) => { draft?: PolicyDraft; published?: PolicyDoc };
  /** Keep a report that is still being written (add, or replace the one with the same id). */
  saveIncident: (inc: IncidentEvent) => void;
  removeIncident: (id: string) => void;
  /** Apply a workflow decision to a case as the current user. Nothing changes when it is refused. */
  incidentCommand: (id: string, cmd: IncidentCommand) => IncidentResult;
  resetDemo: () => void;
}

const initial = () => ({
  assets: ASSETS, ismsRisks: INFOSEC_RISKS, risks: seedRisks, overrides: [] as RatingOverride[], actions: ACTIONS, activity: ACTIVITY,
  policies: POLICY_DOCS, policySuggestions: POLICY_SUGGESTIONS, draftSuggestionId: null as string | null,
  policyDrafts: POLICY_DRAFTS,
  incidents: INCIDENT_EVENTS,
  settings: DEFAULT_SETTINGS,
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
      raiseRisk: (input) => {
        const risk = raiseRiskRecord(input, get().risks, get().user, { now: nowLocal(), settings: get().settings });
        set((s) => ({ risks: [...s.risks, risk] }));
        get().log({ action: "drafted", object: risk.id, module: "Enterprise Risk", category: "Record created", dept: risk.dept, detail: `New risk drafted: ${risk.title}` });
        return risk;
      },
      riskCommand: (id, cmd) => {
        const risk = get().risks.find((x) => x.id === id);
        if (!risk) return { ok: false, error: "That risk no longer exists." };
        const res = applyRisk(risk, cmd, get().user, { now: nowLocal(), settings: get().settings });
        if (!res.ok) return res;
        set((s) => ({ risks: s.risks.map((x) => (x.id === id ? res.risk : x)) }));
        const h = res.risk.wf!.history;
        const last = h[h.length - 1];
        const changed = (last.changes ?? []).map((c) => `${c.field}: ${c.before} → ${c.after}`).join("; ");
        get().log({
          action: last.action.split(/[.:;]/)[0].toLowerCase(), object: id, module: "Enterprise Risk", dept: risk.dept,
          category: /assessment|control/i.test(last.action) ? "Assessment" : /plan|action|extension|treatment|accept/i.test(last.action) ? "Treatment" : /review|retire/i.test(last.action) ? "Review" : "Approval",
          detail: [last.action, last.from && last.to ? `${last.from} → ${last.to}` : "", changed, last.reason ? `Reason: ${last.reason}` : ""].filter(Boolean).join(". "),
        });
        return res;
      },
      flagRiskReview: (id, trigger, ref) => {
        const risk = get().risks.find((x) => x.id === id);
        if (!risk) return;
        const next = flagReview(risk, trigger, ref, { now: nowLocal(), settings: get().settings });
        if (next === risk) return;
        set((s) => ({ risks: s.risks.map((x) => (x.id === id ? next : x)) }));
        get().log({ action: "review called for", object: id, module: "Enterprise Risk", category: "Review", dept: risk.dept, detail: `${trigger}${ref ? ` (${ref})` : ""}` });
      },
      updateSettings: (patch, reason) => {
        const res = changeSettings(get().settings, patch, get().user, reason, nowLocal());
        if (!res.ok) return res;
        set({ settings: res.settings });
        const last = res.settings.history[res.settings.history.length - 1];
        get().log({ action: "changed the rules", object: `Rules version ${res.settings.version}`, module: "Administration", category: "Configuration", detail: `${(last.changes ?? []).map((c) => `${c.field}: ${c.before} → ${c.after}`).join("; ")}. Reason: ${last.reason}` });
        return { ok: true };
      },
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
      saveDraft: (d) => set((s) => ({ policyDrafts: s.policyDrafts.some((x) => x.id === d.id) ? s.policyDrafts.map((x) => (x.id === d.id ? d : x)) : [d, ...s.policyDrafts] })),
      removeDraft: (id) => set((s) => ({ policyDrafts: s.policyDrafts.filter((x) => x.id !== id) })),
      submitDraft: (id) => {
        const d = get().policyDrafts.find((x) => x.id === id);
        if (!d) return undefined;
        const next = submit(d, get().user, nowIso());
        if (next !== d) get().saveDraft(next);
        return next;
      },
      withdrawDraft: (id) => {
        const d = get().policyDrafts.find((x) => x.id === id);
        if (d) get().saveDraft(withdraw(d, get().user, nowIso()));
      },
      decideDraft: (id, decision, note) => {
        const d = get().policyDrafts.find((x) => x.id === id);
        if (!d) return {};
        const u = get().user;
        const now = nowIso();
        const { draft, publish } = decide(d, decision, u, note, now);
        if (draft === d) return { draft: d };
        if (!publish) {
          get().saveDraft(draft);
          return { draft };
        }
        const doc = toPolicyDoc(draft, get().policies, u, now.slice(0, 10));
        const done = markPublished(draft, doc.id, u, now);
        set((s) => ({
          // A revision takes the place of the document it revises; its open suggestions were about the old text.
          policies: s.policies.some((p) => p.id === doc.id) ? s.policies.map((p) => (p.id === doc.id ? doc : p)) : [doc, ...s.policies],
          policySuggestions: s.policySuggestions.filter((x) => x.docId !== doc.id || x.status !== "new"),
          policyDrafts: s.policyDrafts.map((x) => (x.id === id ? done : x)),
        }));
        return { draft: done, published: doc };
      },
      saveIncident: (inc) => set((s) => ({ incidents: s.incidents.some((x) => x.id === inc.id) ? s.incidents.map((x) => (x.id === inc.id ? inc : x)) : [inc, ...s.incidents] })),
      // Only an unsubmitted draft can be deleted; a submitted event keeps its reference for good.
      removeIncident: (id) => set((s) => ({ incidents: s.incidents.filter((x) => x.id !== id || x.ref !== null) })),
      incidentCommand: (id, cmd) => {
        const inc = get().incidents.find((x) => x.id === id);
        if (!inc) return { ok: false, error: "That case no longer exists." };
        const res = applyIncident(inc, cmd, get().user, { now: nowLocal(), nextRef: () => nextIncidentRef(get().incidents) });
        if (!res.ok) return res;
        set((s) => ({ incidents: s.incidents.map((x) => (x.id === id ? res.inc : x)) }));
        const last = res.inc.history[res.inc.history.length - 1];
        if (cmd.type !== "comment" && last) get().log({ action: last.action.toLowerCase(), object: res.inc.ref ?? "incident", module: "Incidents & Issues", category: "Incident", detail: `${res.inc.title}${last.reason ? `. Reason: ${last.reason}` : ""}`, dept: res.inc.dept });
        return res;
      },
      resetDemo: () => set(initial()),
    }),
    {
      name: "keystone-grc-v2",
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ assets: s.assets, ismsRisks: s.ismsRisks, risks: s.risks, overrides: s.overrides, actions: s.actions, activity: s.activity, policies: s.policies, policySuggestions: s.policySuggestions, policyDrafts: s.policyDrafts, incidents: s.incidents, settings: s.settings }),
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
