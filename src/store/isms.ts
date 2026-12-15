/**
 * The Statement of Applicability: the 93 Annex A controls, kept in versions
 * that the Risk Committee approves.
 *
 * Kept apart from the main store so the statement has its own saved copy.
 * `soaCommand` applies a rule from lib/isms as the person chosen in the
 * header, saves the result and writes a line to the Activity Log. When the
 * rule refuses, nothing changes and the reason is returned for the screen.
 */
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { applySoa, seedSoa, type SoaCommand, type SoaResult, type SoaStatement } from "@/lib/isms";
import { useGrc } from "@/store/grc";

interface IsmsState {
  soa: SoaStatement;
  /** Apply a step to the statement as the current user. Nothing changes when it is refused. */
  soaCommand: (cmd: SoaCommand) => SoaResult;
  /** Back to the sample statement the demonstration starts from. */
  resetDemo: () => void;
}

const nowLocal = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};

export const useIsms = create<IsmsState>()(
  persist(
    (set, get) => ({
      soa: seedSoa(),

      soaCommand: (cmd) => {
        const before = get().soa;
        const res = applySoa(before, cmd, useGrc.getState().user, nowLocal());
        if (!res.ok) return res;
        set({ soa: res.soa });
        // A first edit after approval adds two lines (the new draft, then the change): log each.
        for (const h of res.soa.history.slice(before.history.length)) {
          const changed = (h.changes ?? []).map((c) => `${c.field}: ${c.before} → ${c.after}`).join("; ");
          useGrc.getState().log({
            action: h.action.split(/[.:;]/)[0].toLowerCase(), object: "Statement of Applicability", module: "Information Security", dept: "GRC",
            category: cmd.type === "edit" ? "Record updated" : "Approval",
            detail: [h.action, h.from && h.to ? `${h.from} → ${h.to}` : "", changed, h.reason ? `Reason: ${h.reason}` : ""].filter(Boolean).join(". "),
          });
        }
        return res;
      },
      resetDemo: () => set({ soa: seedSoa() }),
    }),
    {
      name: "keystone-isms-v1",
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ soa: s.soa }),
      // Rehydrated from App after mount, so server and first client render match.
      skipHydration: true,
    },
  ),
);
