/**
 * The context of the organization, saved apart from the main store.
 *
 * Every step applies a rule from lib/orgContext as the person chosen in the
 * header, saves the result and writes a line to the Activity Log. When a rule
 * refuses, nothing changes and the reason is returned for the screen to show.
 */
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { sampleOrgContext } from "@/data/orgContext";
import { apply, type Command, type OrgContextRecord } from "@/lib/orgContext";
import type { RaiseInput } from "@/lib/riskWorkflow";
import { useGrc } from "@/store/grc";

export interface Outcome {
  ok: boolean;
  error?: string;
  /** The risk drafted, when the step drafted one */
  id?: string;
}

interface OrgContextState {
  record: OrgContextRecord;
  /** Apply one step as the current user. */
  command: (cmd: Command) => Outcome;
  /** Draft a risk for an issue and link the two. The risk enters the register only after approval. */
  raiseRisk: (issueId: string, input: Omit<RaiseInput, "source">) => Outcome;
  resetDemo: () => void;
}

const nowLocal = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};

const LOGGED: Record<Command["type"], string> = {
  revise: "opened a new version of", edit: "updated the draft of", discard: "discarded the draft of", submit: "sent for approval", approve: "approved", sendBack: "sent back",
  confirm: "reviewed", link: "linked a risk in", unlink: "removed a risk link in", noRisk: "recorded a decision in",
};

export const useOrgContext = create<OrgContextState>()(
  persist(
    (set, get) => ({
      record: sampleOrgContext(),

      command: (cmd) => {
        const grc = useGrc.getState();
        const res = apply(get().record, cmd, grc.user, { now: nowLocal(), riskIds: grc.risks.map((r) => r.id) });
        if (!res.ok) return res;
        set({ record: res.record });
        const last = res.record.history[res.record.history.length - 1];
        grc.log({ action: LOGGED[cmd.type], object: "Context of the organization", module: "Governance", category: "Governance", dept: "GRC", detail: [last.action, last.reason ? `Reason: ${last.reason}` : ""].filter(Boolean).join(". ") });
        return { ok: true };
      },

      raiseRisk: (issueId, input) => {
        const grc = useGrc.getState();
        const issue = get().record.content.issues.find((i) => i.id === issueId);
        if (!issue) return { ok: false, error: "That issue is not in the context." };
        if (grc.user.role !== "GRC Administrator") return { ok: false, error: "Only the Risk Specialist can raise a risk from the context." };
        if (!input.title.trim()) return { ok: false, error: "Give the risk a title." };
        const risk = grc.raiseRisk({ ...input, source: "Organization context" });
        const res = get().command({ type: "link", issueId, riskId: risk.id });
        return res.ok ? { ok: true, id: risk.id } : res;
      },

      resetDemo: () => set({ record: sampleOrgContext() }),
    }),
    {
      name: "keystone-context-v1",
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ record: s.record }),
      // Rehydrated from App after mount, so server and first client render match.
      skipHydration: true,
    },
  ),
);
