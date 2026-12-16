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
import { adopt as adoptAction, apply as applyAction, nextActionId as nextFreeActionId, raise as raiseActionRecord, withDept, type Command as ActionCommand, type HandedAction, type RaiseInput as ActionRaiseInput, type Result as ActionResult } from "@/lib/actions";
import { apply as applyIncident, isTeamOnlyEntry, nextIncidentRef, reporterSave, riskHandOff, withRaisedRisk, type Command as IncidentCommand, type Result as IncidentResult } from "@/lib/incidents";
import { actionSeed, allowedRisk as allowedIsmsRisk, applyAsset, applyRisk as applyIsmsRisk, escalationInput, newAsset, newAssetRisk, riskDept, withActionIds, type AssetCommand, type AssetResult, type AssetRiskInput, type NewAssetInput, type RiskCommand as IsmsRiskCommand, type RiskResult as IsmsRiskResult } from "@/lib/isms";
import { draftCommand as applyDraft, draftFromDocument, editDraft, markPublished, removeRefusal, toPolicyDoc, type DraftCommand } from "@/lib/policyDraft";
import { closeSuggestions, importDoc, retireDoc, type DocResult, type ImportInput } from "@/lib/policyLibrary";
import { ORG_WIDE, type PolicyReviewResult } from "@/lib/policyReview";
import { completeRisk, nextControlRef, nextTreatmentRef, withControls } from "@/lib/riskRegister";
import { apply as applyRisk, flagReview, raise as raiseRiskRecord, type Command as RiskCommand, type RaiseInput, type Result as RiskResult } from "@/lib/riskWorkflow";
import { DEFAULT_SETTINGS, changeDivisions, changeSettings, type DivisionCommand, type SettingsPatch } from "@/lib/settings";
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
  /** Add, rename or remove a division on the list the drop-downs offer. `inUse` names the divisions that records still use. */
  updateDivisions: (cmd: DivisionCommand, inUse?: string[]) => { ok: boolean; error?: string };
  /** Add or update a current control (matched on its reference; a blank reference gets the next one). */
  saveControl: (riskId: string, c: RiskControl) => void;
  removeControl: (riskId: string, ref: string) => void;
  /** Add or update an additional (treatment) control. */
  saveTreatment: (riskId: string, t: RiskTreatment) => void;
  removeTreatment: (riskId: string, ref: string) => void;
  /** Link (or unlink with null) an asset risk to the enterprise risk it rolls up to. */
  linkIsmsRisk: (id: string, ermId: string | null) => void;
  /** Register an asset as the current user. Its classification then waits for the information security lead. */
  registerAsset: (input: NewAssetInput) => AssetResult;
  /** Apply a classification step to an asset as the current user. Nothing changes when it is refused. */
  assetCommand: (id: string, cmd: AssetCommand) => AssetResult;
  /** Save a new asset risk as a draft owned by the current user. */
  addIsmsRisk: (input: AssetRiskInput) => IsmsRiskResult;
  /**
   * Apply a workflow step to an asset risk as the current user. A "Reduce" decision raises its actions in the
   * corrective-action tracker; a re-rating that raises the level calls a review of the enterprise risk it rolls up to.
   */
  ismsRiskCommand: (id: string, cmd: IsmsRiskCommand) => IsmsRiskResult;
  /** Draft a new enterprise risk from a recorded asset risk and link the two. The draft goes through the normal approval chain. */
  escalateIsmsRisk: (id: string) => { ok: true; riskId: string } | { ok: false; error: string };
  recordOverride: (o: Omit<RatingOverride, "id" | "ts" | "actor" | "role">) => RatingOverride;
  /**
   * Hand-over from another module. The action is stored as a full open record: raised by the current user, with a
   * first history line, a department, and the next id when the one given is missing or taken. It is logged here,
   * so callers do not log it again. Returns the action as stored.
   */
  addAction: (a: HandedAction) => CorrectiveAction;
  /** Raise a corrective action as the current user. Refused when something is missing or the person may not raise it. */
  raiseAction: (input: ActionRaiseInput) => ActionResult;
  /** Apply a workflow step to a corrective action as the current user. Nothing changes when it is refused. */
  actionCommand: (id: string, cmd: ActionCommand) => ActionResult;
  /** Replaces the list as given and logs nothing. Workflow steps go through `actionCommand`. */
  setActions: (fn: (rows: CorrectiveAction[]) => CorrectiveAction[]) => void;
  /** Bring an existing document into the library as the current user. It is kept as "imported: not approved in this system". */
  importPolicy: (input: ImportInput) => DocResult;
  /** Retire a library document as the current user, with a reason. It stays in the library and its open risk suggestions are closed. Nothing is deleted. */
  retirePolicy: (id: string, reason: string) => DocResult;
  /** Start a draft from a library document with its text unchanged: to approve an imported document here, or for its periodic review. */
  draftFromPolicy: (id: string) => { ok: true; draft: PolicyDraft } | { ok: false; error: string };
  /** Store a review and replace the document's untouched suggestions with the new ones. A retired document is left alone. */
  setPolicyReview: (docId: string, engine: PolicyReviewEngine, result: PolicyReviewResult) => void;
  setSuggestionStatus: (id: string, status: SuggestionStatus, riskId?: string) => void;
  setDraftSuggestion: (id: string | null) => void;
  /** Save an edit to a draft as the current user (or add a new one). Its status and history stay as they are; the editor is recorded as an author. */
  saveDraft: (d: PolicyDraft) => { ok: boolean; error?: string };
  /** Delete a draft that was never sent for approval, as someone who wrote it. Anything sent for approval is kept. */
  removeDraft: (id: string) => { ok: boolean; error?: string };
  /**
   * Apply a workflow step to a draft as the current user: send for approval,
   * withdraw, approve or send back. Nothing changes when it is refused. The
   * last approval publishes the document to the library and returns it.
   */
  draftCommand: (id: string, cmd: DraftCommand) => { ok: true; draft: PolicyDraft; published?: PolicyDoc } | { ok: false; error: string };
  /** Send a finished draft for approval. Returns the draft as it now stands. */
  submitDraft: (id: string) => PolicyDraft | undefined;
  /** Take a draft back from approval to edit it. */
  withdrawDraft: (id: string) => void;
  /** Approve or send back at the current step, as the current user. `error` says why when it is refused. */
  decideDraft: (id: string, decision: "approve" | "return", note: string) => { draft?: PolicyDraft; published?: PolicyDoc; error?: string };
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
      updateDivisions: (cmd, inUse = []) => {
        const res = changeDivisions(get().settings, cmd, get().user, nowLocal(), inUse);
        if (!res.ok) return res;
        set({ settings: res.settings });
        get().log({ action: "changed the list of divisions", object: "Divisions", module: "Administration", category: "Configuration", detail: res.settings.history[res.settings.history.length - 1].action });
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
      registerAsset: (input) => {
        const res = newAsset(input, get().assets, get().user, nowLocal());
        if (!res.ok) return res;
        set((s) => ({ assets: [...s.assets, res.asset] }));
        const a = res.asset;
        get().log({ action: "registered", object: a.id, module: "Information Security", category: "Record created", dept: a.dept, detail: `Registered asset ${a.name} (C${a.C}/I${a.I}/A${a.A}, ${a.classification}, ${a.crit}). Owner ${a.owner}. ${a.cls?.status === "Not proposed" ? "The department proposes the classification" : "Classification sent to the information security lead to confirm"}` });
        return res;
      },
      assetCommand: (id, cmd) => {
        const asset = get().assets.find((x) => x.id === id);
        if (!asset) return { ok: false, error: "That asset no longer exists." };
        const res = applyAsset(asset, cmd, get().user, nowLocal());
        if (!res.ok) return res;
        set((s) => ({ assets: s.assets.map((x) => (x.id === id ? res.asset : x)) }));
        const h = res.asset.cls?.history ?? [];
        const last = h[h.length - 1];
        if (last) {
          const changed = (last.changes ?? []).map((c) => `${c.field}: ${c.before} → ${c.after}`).join("; ");
          get().log({ action: last.action.split(/[.:;]/)[0].toLowerCase(), object: id, module: "Information Security", category: "Classification", dept: asset.dept, detail: [`${asset.name}: ${last.action}`, changed, last.reason ? `Reason: ${last.reason}` : ""].filter(Boolean).join(". ") });
        }
        return res;
      },
      addIsmsRisk: (input) => {
        const st = get();
        const asset = st.assets.find((x) => x.name === input.asset);
        if (!asset) return { ok: false, error: "Choose the asset first." };
        const res = newAssetRisk(input, st.ismsRisks, st.user, { now: nowLocal(), settings: st.settings, dept: asset.dept });
        if (!res.ok) return res;
        set((s) => ({ ismsRisks: [...s.ismsRisks, res.risk] }));
        get().log({ action: "drafted", object: res.risk.id, module: "Information Security", category: "Record created", dept: asset.dept, detail: `Asset risk drafted: ${res.risk.threat} on ${res.risk.asset}` });
        return res;
      },
      ismsRiskCommand: (id, cmd) => {
        const st = get();
        const before = st.ismsRisks.find((x) => x.id === id);
        if (!before) return { ok: false, error: "That asset risk no longer exists." };
        const dept = riskDept(before, st.assets);
        const res = applyIsmsRisk(before, cmd, st.user, { now: nowLocal(), settings: st.settings, dept });
        if (!res.ok) return res;
        let risk = res.risk;
        // A "Reduce" decision hands its new actions to the corrective-action tracker and keeps their ids.
        if (res.raise?.length) risk = withActionIds(risk, res.raise.map((x) => get().addAction({ id: nextActionId(get().actions), ...actionSeed(risk, x, dept) }).id));
        set((s) => ({ ismsRisks: s.ismsRisks.map((x) => (x.id === id ? risk : x)) }));
        const h = risk.wf?.history ?? [];
        const last = h[h.length - 1];
        if (last) {
          const changed = (last.changes ?? []).map((c) => `${c.field}: ${c.before} → ${c.after}`).join("; ");
          get().log({
            action: last.action.split(/[.:;]/)[0].toLowerCase(), object: id, module: "Information Security", dept,
            category: /accept|treatment/i.test(last.action) ? "Treatment" : /link|escalat/i.test(last.action) ? "Record updated" : /review/i.test(last.action) ? "Review" : "Assessment",
            detail: [`${risk.threat} on ${risk.asset}: ${last.action}`, last.from && last.to ? `${last.from} → ${last.to}` : "", changed, last.reason ? `Reason: ${last.reason}` : ""].filter(Boolean).join(". "),
          });
        }
        // Hand-off: the enterprise risk this one rolls up to is made due for review when it gets worse.
        if (res.worsened && risk.erm) get().flagRiskReview(risk.erm, `Asset risk ${id} worsened: check the assessment`, id);
        return { ...res, risk };
      },
      escalateIsmsRisk: (id) => {
        const st = get();
        const r = st.ismsRisks.find((x) => x.id === id);
        if (!r) return { ok: false, error: "That asset risk no longer exists." };
        const dept = riskDept(r, st.assets);
        if (r.erm) return { ok: false, error: `${id} already rolls up to ${r.erm}.` };
        if (!allowedIsmsRisk(r, st.user, { now: nowLocal(), settings: st.settings, dept }).has("link")) return { ok: false, error: `Only the Champion or Head of ${dept}, or the information security lead, can escalate a recorded asset risk.` };
        const raised = get().raiseRisk(escalationInput(r, dept));
        const res = get().ismsRiskCommand(id, { type: "link", erm: raised.id, escalated: true });
        return res.ok ? { ok: true, riskId: raised.id } : res;
      },
      recordOverride: (o) => {
        const u = get().user;
        const rec: RatingOverride = { ...o, id: uid("OVR"), ts: nowIso(), actor: u.name, role: u.title };
        set((s) => ({ overrides: [...s.overrides, rec] }));
        return rec;
      },
      addAction: (a) => {
        const st = get();
        const action = adoptAction(a, st.actions, st.user, { now: nowLocal() }, a.risk ? st.risks.find((r) => r.id === a.risk)?.dept : undefined);
        set((s) => ({ actions: [action, ...s.actions] }));
        get().log({ action: "raised", object: action.id, module: "Corrective Actions", category: "Record created", dept: action.dept ?? st.user.dept, detail: `${action.desc}. Source: ${action.source}. Owner: ${action.owner}, target ${action.target || "not set"}` });
        return action;
      },
      raiseAction: (input) => {
        const res = raiseActionRecord(input, get().actions, get().user, { now: nowLocal() });
        if (!res.ok) return res;
        const action = res.action;
        set((s) => ({ actions: [action, ...s.actions] }));
        get().log({ action: "raised", object: action.id, module: "Corrective Actions", category: "Record created", dept: action.dept ?? get().user.dept, detail: `${action.desc}. Source: ${action.source}. Owner: ${action.owner}, target ${action.target}, ${action.priority} priority` });
        return res;
      },
      actionCommand: (id, cmd) => {
        const saved = get().actions.find((x) => x.id === id);
        if (!saved) return { ok: false, error: "That action no longer exists." };
        // Older records carry no department: they take the one of their linked risk.
        const action = withDept(saved, get().risks);
        const res = applyAction(action, cmd, get().user, { now: nowLocal() });
        if (!res.ok) return res;
        set((s) => ({ actions: s.actions.map((x) => (x.id === id ? res.action : x)) }));
        const h = res.action.history ?? [];
        const last = h[h.length - 1];
        const changed = (last.changes ?? []).map((c) => `${c.field}: ${c.before} → ${c.after}`).join("; ");
        get().log({
          action: last.action.split(/[.:;]/)[0].toLowerCase(), object: id, module: "Corrective Actions", dept: action.dept ?? get().user.dept,
          category: cmd.type === "verify" || cmd.type === "sendBack" || cmd.type === "decideExtension" ? "Approval" : cmd.type === "submitEvidence" || cmd.type === "requestExtension" ? "Submission" : "Treatment",
          detail: [action.desc, last.from && last.to ? `${last.from} → ${last.to}` : "", changed, last.reason ? `Reason: ${last.reason}` : ""].filter(Boolean).join(". "),
        });
        return res;
      },
      setActions: (fn) => set((s) => ({ actions: fn(s.actions) })),
      importPolicy: (input) => {
        const res = importDoc(input, get().policies, get().user, nowLocal());
        if (!res.ok) return res;
        set((s) => ({ policies: [res.doc, ...s.policies] }));
        get().log({ action: "imported", object: res.doc.id, module: "Policies & Procedures", category: "Record created", dept: res.doc.dept === ORG_WIDE ? undefined : res.doc.dept, detail: `Imported the ${res.doc.type.toLowerCase()} "${res.doc.title}". Not approved in this system` });
        return res;
      },
      retirePolicy: (id, reason) => {
        const p = get().policies.find((x) => x.id === id);
        if (!p) return { ok: false, error: "That document is no longer in the library." };
        const res = retireDoc(p, get().user, reason, nowLocal());
        if (!res.ok) return res;
        // Open suggestions are closed; those already turned into risks stay as a record.
        set((s) => ({ policies: s.policies.map((x) => (x.id === id ? res.doc : x)), policySuggestions: closeSuggestions(id, s.policySuggestions) }));
        get().log({ action: "retired", object: id, module: "Policies & Procedures", category: "Approval", dept: p.dept === ORG_WIDE ? undefined : p.dept, detail: `Retired "${p.title}" version ${p.version}. Reason: ${res.doc.retired?.reason}` });
        return res;
      },
      draftFromPolicy: (id) => {
        const p = get().policies.find((x) => x.id === id);
        if (!p) return { ok: false, error: "That document is no longer in the library." };
        const res = draftFromDocument(p, get().policyDrafts, get().user, nowLocal());
        if (!res.ok) return res;
        set((s) => ({ policyDrafts: [res.draft, ...s.policyDrafts] }));
        get().log({ action: "started", object: res.draft.id, module: "Policies & Procedures", category: "Record created", dept: p.dept === ORG_WIDE ? undefined : p.dept, detail: `Started ${res.draft.id} from ${p.id} "${p.title}" with its text unchanged, to send for approval` });
        return res;
      },
      setPolicyReview: (docId, engine, result) =>
        set((s) => {
          if (s.policies.find((d) => d.id === docId)?.retired) return {};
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
      saveDraft: (d) => {
        const res = editDraft(get().policyDrafts.find((x) => x.id === d.id), d, get().user);
        if (!res.ok) return res;
        set((s) => ({ policyDrafts: s.policyDrafts.some((x) => x.id === d.id) ? s.policyDrafts.map((x) => (x.id === d.id ? res.draft : x)) : [res.draft, ...s.policyDrafts] }));
        return { ok: true };
      },
      removeDraft: (id) => {
        const d = get().policyDrafts.find((x) => x.id === id);
        if (!d) return { ok: true };
        const refused = removeRefusal(d, get().user);
        if (refused) return { ok: false, error: refused };
        set((s) => ({ policyDrafts: s.policyDrafts.filter((x) => x.id !== id) }));
        get().log({ action: "deleted", object: id, module: "Policies & Procedures", category: "Configuration", dept: d.dept === ORG_WIDE ? undefined : d.dept, detail: `Deleted the draft "${d.title}", which had not been sent for approval` });
        return { ok: true };
      },
      draftCommand: (id, cmd) => {
        const d = get().policyDrafts.find((x) => x.id === id);
        if (!d) return { ok: false, error: "That draft no longer exists." };
        const u = get().user;
        const now = nowLocal();
        const res = applyDraft(d, cmd, u, now);
        if (!res.ok) return res;
        const dept = d.dept === ORG_WIDE ? undefined : d.dept;
        const last = res.draft.history[res.draft.history.length - 1];
        const moved = last.from && last.to ? ` (${last.from} → ${last.to})` : "";
        const said = last.reason ? `. Reason: ${last.reason}` : last.note ? `. ${last.note}` : "";
        if (!res.publish) {
          set((s) => ({ policyDrafts: s.policyDrafts.map((x) => (x.id === id ? res.draft : x)) }));
          get().log({ action: cmd.type === "submit" ? "submitted" : cmd.type === "withdraw" ? "withdrawn" : cmd.type === "approve" ? "approved" : "returned", object: id, module: "Policies & Procedures", category: "Approval", dept, detail: `${last.action}: "${d.title}"${moved}${said}` });
          return { ok: true, draft: res.draft };
        }
        const before = get().policies.find((p) => p.id === d.replacesId && !p.retired);
        const doc = toPolicyDoc(res.draft, get().policies, u, now.slice(0, 10), now);
        const done = markPublished(res.draft, doc.id, u, now);
        set((s) => ({
          // A new version takes the place of the document it revises. Open suggestions about a text that has changed go with it.
          policies: s.policies.some((p) => p.id === doc.id) ? s.policies.map((p) => (p.id === doc.id ? doc : p)) : [doc, ...s.policies],
          policySuggestions: before && before.text !== doc.text ? s.policySuggestions.filter((x) => x.docId !== doc.id || x.status !== "new") : s.policySuggestions,
          policyDrafts: s.policyDrafts.map((x) => (x.id === id ? done : x)),
        }));
        get().log({ action: "approved", object: id, module: "Policies & Procedures", category: "Approval", dept, detail: `${last.action}: "${d.title}"${said}. Published as ${doc.id} version ${doc.version}${before ? `, replacing version ${before.version}` : ""}` });
        return { ok: true, draft: done, published: doc };
      },
      submitDraft: (id) => {
        const res = get().draftCommand(id, { type: "submit" });
        return res.ok ? res.draft : get().policyDrafts.find((x) => x.id === id);
      },
      withdrawDraft: (id) => {
        get().draftCommand(id, { type: "withdraw" });
      },
      decideDraft: (id, decision, note) => {
        const res = get().draftCommand(id, decision === "approve" ? { type: "approve", note } : { type: "return", reason: note });
        return res.ok ? { draft: res.draft, published: res.published } : { draft: get().policyDrafts.find((x) => x.id === id), error: res.error };
      },
      // Only the reporter's own draft or returned report can be saved this way, and only its report answers: everything else goes through incidentCommand.
      saveIncident: (inc) =>
        set((s) => {
          const current = s.incidents.find((x) => x.id === inc.id);
          const saved = reporterSave(current, inc, get().user);
          if (!saved) return s;
          return { incidents: current ? s.incidents.map((x) => (x.id === inc.id ? saved : x)) : [saved, ...s.incidents] };
        }),
      // Only an unsubmitted draft can be deleted; a submitted event keeps its reference for good.
      removeIncident: (id) => set((s) => ({ incidents: s.incidents.filter((x) => x.id !== id || x.ref !== null || x.reporter !== get().user.name) })),
      incidentCommand: (id, cmd) => {
        const inc = get().incidents.find((x) => x.id === id);
        if (!inc) return { ok: false, error: "That case no longer exists." };
        const res = applyIncident(inc, cmd, get().user, { now: nowLocal(), nextRef: () => nextIncidentRef(get().incidents), settings: get().settings });
        if (!res.ok) return res;
        const last = res.inc.history[res.inc.history.length - 1];
        // Hand-off to enterprise risk. A proposed new risk is drafted so it enters the normal approval chain, and its id is kept on the case.
        const hand = riskHandOff(inc, res.inc);
        const saved = hand.raise ? withRaisedRisk(res.inc, get().raiseRisk(hand.raise).id, get().user, nowLocal()) : res.inc;
        set((s) => ({ incidents: s.incidents.map((x) => (x.id === id ? saved : x)) }));
        if (cmd.type !== "comment" && last) {
          // Findings and action details stay on the case, where only the case team can read them.
          const changed = isTeamOnlyEntry(last) ? "" : (last.changes ?? []).map((c) => `${c.field}: ${c.before} → ${c.after}`).join("; ");
          get().log({
            action: last.action.toLowerCase(), object: saved.ref ?? "incident", module: "Incidents & Issues", category: "Incident", dept: saved.dept,
            detail: [saved.title, last.before && last.after ? `${last.before} → ${last.after}` : "", changed, last.reason ? `Reason: ${last.reason}` : ""].filter(Boolean).join(". "),
          });
        }
        // A closed case makes its linked risk due for review. Only the reference is passed on, never case details or evidence.
        if (hand.review) get().flagRiskReview(hand.review.riskId, hand.review.trigger, hand.review.ref);
        return { ok: true, inc: saved };
      },
      resetDemo: () => set(initial()),
    }),
    {
      // v3: records carry their approval history. Earlier saved data has a different shape and is not read.
      name: "keystone-grc-v3",
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ assets: s.assets, ismsRisks: s.ismsRisks, risks: s.risks, overrides: s.overrides, actions: s.actions, activity: s.activity, policies: s.policies, policySuggestions: s.policySuggestions, policyDrafts: s.policyDrafts, incidents: s.incidents, settings: s.settings }),
      // Rehydrated from App after mount, so server and first client render match.
      skipHydration: true,
    },
  ),
);

/** Next free corrective-action id (CA-032, CA-033, …). */
export const nextActionId = (rows: Pick<CorrectiveAction, "id">[]): string => nextFreeActionId(rows);
