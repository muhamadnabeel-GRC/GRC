"use client";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { CMDB_FEED, DMS_FEED, HEALTH_FEED, HR_FEED } from "@/data/connectorFeeds";
import {
  CONNECTORS, canManageConnectors, closeFinding, connectorOf, supportRiskDraft, syncCmdb, syncDms, syncHealth, syncHr,
  type ConnectorId, type ConnectorKri, type ConnectorStatus, type DmsDocument, type Finding, type HrRecord, type SyncRun,
} from "@/lib/connectors";
import { toBiaRows } from "@/lib/continuity";
import { useBcm } from "@/store/bcm";
import { useCompetence } from "@/store/competence";
import { useGrc } from "@/store/grc";

type Outcome = { ok: true; message: string } | { ok: false; error: string };

interface ConnectorData {
  status: Record<ConnectorId, ConnectorStatus>;
  /** Everything the connectors changed or raised, newest first */
  findings: Finding[];
  /** Indicators kept by the service-health connector */
  kris: ConnectorKri[];
  /** The staff list as last read */
  staff: HrRecord[];
  /** The published copies in the document system. In this prototype the copy is kept here, so that publishing can be shown. */
  published: DmsDocument[];
}

interface ConnectorState extends ConnectorData {
  connect: (id: ConnectorId) => Outcome;
  disconnect: (id: ConnectorId) => Outcome;
  /** Read the source and apply what it shows, as the current user. */
  sync: (id: ConnectorId) => Outcome;
  /** Close a finding as handled or set aside, with a note. */
  close: (findingId: string, how: "Done" | "Dismissed", note: string) => Outcome;
  /** Save the asset risk a support finding proposes, as a draft, and close the finding. */
  raiseRisk: (findingId: string) => Outcome;
  /** Publish the version approved here to the document system, and close the finding. */
  publish: (findingId: string) => Outcome;
  resetDemo: () => void;
}

const initial = (): ConnectorData => ({
  status: Object.fromEntries(CONNECTORS.map((c) => [c.id, { connected: false, runs: [] }])) as unknown as Record<ConnectorId, ConnectorStatus>,
  findings: [], kris: [], staff: [], published: DMS_FEED,
});

const nowLocal = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
const actor = () => useGrc.getState().user;
const log = (action: string, object: string, detail: string) => useGrc.getState().log({ action, object, module: "Administration", category: "Connector", detail });
const refused = { ok: false as const, error: "Only the Risk Specialist (administrator) sets up and runs connectors." };

export const useConnectors = create<ConnectorState>()(
  persist(
    (set, get) => {
      const record = (id: ConnectorId, run: SyncRun, findings: Finding[]) =>
        set((s) => ({ status: { ...s.status, [id]: { ...s.status[id], runs: [run, ...s.status[id].runs].slice(0, 10) } }, findings: [...findings, ...s.findings] }));
      const closeWith = (f: Finding, note: string): Outcome => {
        const res = closeFinding(f, "Done", note, actor(), nowLocal());
        if (!res.ok) return res;
        set((s) => ({ findings: s.findings.map((x) => (x.id === f.id ? res.finding : x)) }));
        return { ok: true, message: note };
      };

      return {
        ...initial(),

        connect: (id) => {
          if (!canManageConnectors(actor())) return refused;
          set((s) => ({ status: { ...s.status, [id]: { ...s.status[id], connected: true, connectedAt: nowLocal(), connectedBy: actor().name } } }));
          log("connected", connectorOf(id).name, `${connectorOf(id).source} connected (sample feed)`);
          return { ok: true, message: `${connectorOf(id).name} connected. Run it to read the source.` };
        },
        disconnect: (id) => {
          if (!canManageConnectors(actor())) return refused;
          set((s) => ({ status: { ...s.status, [id]: { ...s.status[id], connected: false } } }));
          log("disconnected", connectorOf(id).name, `${connectorOf(id).source} disconnected. What it brought in stays.`);
          return { ok: true, message: `${connectorOf(id).name} disconnected. What it brought in stays.` };
        },

        sync: (id) => {
          const me = actor();
          if (!canManageConnectors(me)) return refused;
          const st = get();
          if (!st.status[id].connected) return { ok: false, error: "Connect it first." };
          const now = nowLocal();
          const grc = useGrc.getState();
          const known = st.findings;
          let run: SyncRun;

          if (id === "cmdb") {
            const res = syncCmdb(CMDB_FEED, { assets: grc.assets, ismsRisks: grc.ismsRisks, risks: grc.risks, processes: toBiaRows(useBcm.getState().analyses), known }, me, now);
            const before = new Map(grc.assets.map((a) => [a.id, a]));
            for (const a of res.assets) {
              if (!before.has(a.id)) grc.addAsset(a);
              else if (before.get(a.id) !== a) grc.updateAsset(a.id, a);
            }
            res.reviewRisks.forEach((r) => useGrc.getState().flagRiskReview(r.id, r.trigger, r.ref));
            record(id, (run = res.run), res.findings);
          } else if (id === "health") {
            const res = syncHealth(HEALTH_FEED, { assets: grc.assets, kris: st.kris, known }, me, now);
            res.reviewRisks.forEach((r) => useGrc.getState().flagRiskReview(r.id, r.trigger, r.ref));
            set({ kris: res.kris });
            record(id, (run = res.run), res.findings);
          } else if (id === "hr") {
            const comp = useCompetence.getState();
            const res = syncHr(HR_FEED, { risks: grc.risks, assets: grc.assets, competence: { people: comp.people, roles: comp.roles }, staff: st.staff, known }, me, now);
            set({ staff: res.staff });
            record(id, (run = res.run), res.findings);
          } else {
            const res = syncDms(st.published, { policies: grc.policies, known }, me, now);
            record(id, (run = res.run), res.findings);
          }
          log("ran the connector", connectorOf(id).name, run.summary);
          return { ok: true, message: `${connectorOf(id).name}: ${run.summary.charAt(0).toLowerCase()}${run.summary.slice(1)}.` };
        },

        close: (findingId, how, note) => {
          const f = get().findings.find((x) => x.id === findingId);
          if (!f) return { ok: false, error: "That finding no longer exists." };
          const res = closeFinding(f, how, note, actor(), nowLocal());
          if (!res.ok) return res;
          set((s) => ({ findings: s.findings.map((x) => (x.id === findingId ? res.finding : x)) }));
          log(how === "Done" ? "closed a connector finding" : "set aside a connector finding", f.title, note.trim());
          return { ok: true, message: how === "Done" ? "Finding closed." : "Finding set aside." };
        },

        raiseRisk: (findingId) => {
          const f = get().findings.find((x) => x.id === findingId);
          const asset = f?.about && useGrc.getState().assets.find((a) => a.id === f.about!.id);
          if (!f || !asset) return { ok: false, error: "That asset is no longer in the register." };
          if (f.status !== "To decide") return { ok: false, error: "This finding is already closed." };
          const res = useGrc.getState().addIsmsRisk(supportRiskDraft(asset, nowLocal().slice(0, 10)));
          if (!res.ok) return res;
          const done = closeWith(f, `Asset risk ${res.risk.id} raised as a draft. Complete its rating under Information Security, Risk Assessment.`);
          return done.ok ? { ok: true, message: `Asset risk ${res.risk.id} raised as a draft for ${asset.name}.` } : done;
        },

        publish: (findingId) => {
          const f = get().findings.find((x) => x.id === findingId);
          const doc = f?.about && useGrc.getState().policies.find((p) => p.id === f.about!.id);
          if (!f || !doc) return { ok: false, error: "That document is no longer in the library." };
          if (!canManageConnectors(actor())) return refused;
          if (f.status !== "To decide") return { ok: false, error: "This finding is already closed." };
          const copy: DmsDocument = { ref: doc.id, title: doc.title, version: doc.version, published: nowLocal().slice(0, 10) };
          set((s) => ({ published: [...s.published.filter((d) => d.ref !== doc.id), copy] }));
          log("published to the document system", doc.id, `${doc.title}, version ${doc.version}`);
          return closeWith(f, `Version ${doc.version} published to the document system.`);
        },

        resetDemo: () => set(initial()),
      };
    },
    {
      name: "resilaience-connectors-v1",
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ status: s.status, findings: s.findings, kris: s.kris, staff: s.staff, published: s.published }),
      // Rehydrated from App after mount, so server and first client render match.
      skipHydration: true,
    },
  ),
);
