"use client";
import { useState } from "react";
import type { ChangeEntry } from "@/types/domain";

const when = (iso: string) => (iso ? iso.replace("T", " ") : "Earlier");

/**
 * The dated history of a record, newest first: who did what, the status it
 * moved between, the reason given and the values that changed.
 */
export const ChangeHistory = ({ entries, empty = "No changes recorded yet.", limit = 6 }: { entries: ChangeEntry[]; empty?: string; limit?: number }) => {
  const [all, setAll] = useState(false);
  const list = [...entries].reverse();
  const shown = all ? list : list.slice(0, limit);
  if (!list.length) return <div className="text-sm text-slate-400">{empty}</div>;
  return (
    <div data-change-history>
      <ol className="relative space-y-3 before:absolute before:left-[5px] before:top-1.5 before:bottom-1.5 before:w-px before:bg-slate-700">
        {shown.map((h, i) => (
          <li key={`${h.at}-${i}`} className="relative pl-5">
            <span aria-hidden="true" className="absolute left-0 top-1.5 w-[11px] h-[11px] rounded-full bg-white border-2 border-teal-500" />
            <div className="text-sm text-slate-100 font-medium leading-snug">{h.action}</div>
            <div className="text-[11px] text-slate-500 mt-0.5">{when(h.at)} · {h.by}{h.role && h.role !== h.by ? ` · ${h.role}` : ""}{h.from && h.to ? ` · ${h.from} → ${h.to}` : ""}</div>
            {h.reason && <div className="text-xs text-slate-300 mt-1 rounded-lg bg-inset px-2.5 py-1.5"><span className="text-slate-500">Reason: </span>{h.reason}</div>}
            {h.changes && h.changes.length > 0 && (
              <table className="mt-1.5 text-xs w-full max-w-xl">
                <tbody>
                  {h.changes.map((c, j) => (
                    <tr key={j} className="align-top">
                      <td className="pr-3 py-0.5 text-slate-500 whitespace-nowrap">{c.field}</td>
                      <td className="pr-2 py-0.5 text-slate-400 line-through decoration-slate-500/60">{c.before}</td>
                      <td className="py-0.5 text-slate-100">{c.after}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </li>
        ))}
      </ol>
      {list.length > limit && (
        <button type="button" onClick={() => setAll((v) => !v)} className="mt-3 text-xs text-teal-300 font-medium hover:underline">
          {all ? "Show the latest only" : `Show all ${list.length} entries`}
        </button>
      )}
    </div>
  );
};
