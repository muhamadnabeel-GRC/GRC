"use client";
import { useState } from "react";
import { Building2, Layers, Pencil, Plus, Trash2 } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { CardBand } from "@/components/ui/CardBand";
import { InfoTip } from "@/components/ui/InfoTip";
import { DEPTS } from "@/data/org";
import { divisionOfDept, divisionsOf } from "@/lib/settings";
import { toast } from "@/lib/toast";
import { ghostBtn, inputCls, primaryBtn } from "@/modules/erm/parts";
import { useBcm } from "@/store/bcm";
import { useGrc } from "@/store/grc";
import { ReadOnlyNote, Refusal } from "./parts";

const plural = (n: number, one: string, many = one + "s") => `${n} ${n === 1 ? one : many}`;

/**
 * The lists that drop-downs across the solution choose from. Divisions are
 * kept here by the administrator; a field that asks for a division offers
 * this list and nothing is typed freely.
 */
export const OrgLists = () => {
  const settings = useGrc((s) => s.settings);
  const user = useGrc((s) => s.user);
  const analyses = useBcm((s) => s.analyses);
  const admin = user.role === "GRC Administrator";
  const divisions = divisionsOf(settings);
  const [name, setName] = useState("");
  const [editing, setEditing] = useState<{ from: string; to: string } | null>(null);
  const [error, setError] = useState("");

  const usedBy = (d: string) => analyses.filter((a) => a.division === d);
  const inUse = divisions.filter((d) => usedBy(d).length > 0);
  const run = (res: { ok: boolean; error?: string }, done: string) => {
    if (!res.ok) { setError(res.error ?? "That could not be saved."); return false; }
    setError(""); toast(done, "success"); return true;
  };
  const add = () => { if (run(useGrc.getState().updateDivisions({ type: "add", name }), `Division added: ${name.trim()}.`)) setName(""); };
  const rename = () => {
    if (!editing) return;
    const { from, to } = editing;
    if (run(useGrc.getState().updateDivisions({ type: "rename", from, to }), `Division renamed to ${to.trim()}.`)) { useBcm.getState().renameDivision(from, to.trim()); setEditing(null); }
  };
  const remove = (d: string) => run(useGrc.getState().updateDivisions({ type: "remove", name: d }, inUse), `Division removed: ${d}.`);

  return (
    <div className="grid lg:grid-cols-2 gap-4 items-start">
      <Card className="p-5" data-divisions>
        <CardBand icon={Layers} tone="teal" title="Divisions" count={divisions.length}
          hint="The list offered wherever a division is chosen, for example when an impact analysis is started."
          tip={<InfoTip term="Divisions" text="A division groups several departments under one director. Keeping one list here means the same division is always written the same way, so records can be grouped and compared. A rename is carried onto the records that use the division." />} />
        {!admin && <div className="mb-3"><ReadOnlyNote>The list of divisions is kept by the Risk Specialist (administrator). You can see it here but not change it.</ReadOnlyNote></div>}
        <ul className="space-y-1.5">
          {divisions.map((d) => {
            const used = usedBy(d).length;
            const depts = DEPTS.filter((x) => divisionOfDept(x) === d);
            return (
              <li key={d} data-division-row={d} className="list-row rounded-xl px-3 py-2">
                {editing?.from === d ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <input autoFocus aria-label={`New name for ${d}`} value={editing.to} onChange={(e) => setEditing({ from: d, to: e.target.value })} onKeyDown={(e) => { if (e.key === "Enter") rename(); if (e.key === "Escape") setEditing(null); }} className={`${inputCls} !mt-0 flex-1 min-w-[10rem]`} />
                    <button type="button" data-cmd="saveDivision" onClick={rename} className={primaryBtn}>Save</button>
                    <button type="button" onClick={() => { setEditing(null); setError(""); }} className={ghostBtn}>Cancel</button>
                  </div>
                ) : (
                  <div className="flex items-center gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium text-slate-100">{d}</div>
                      <div className="text-[11px] text-slate-500">
                        {depts.length ? depts.join(", ") : "No department on the chart"}{used ? ` · used by ${plural(used, "impact analysis", "impact analyses")}` : ""}
                      </div>
                    </div>
                    {admin && (
                      <>
                        <button type="button" data-cmd="renameDivision" aria-label={`Rename ${d}`} title="Rename" onClick={() => { setEditing({ from: d, to: d }); setError(""); }} className="text-slate-400 hover:text-slate-100 p-1.5 rounded-lg hover:bg-inset-2"><Pencil size={14} /></button>
                        <button type="button" data-cmd="removeDivision" aria-label={`Remove ${d}`} title={used ? "Used by existing records: rename it instead" : "Remove"} onClick={() => remove(d)} className="text-slate-400 hover:text-rose-300 p-1.5 rounded-lg hover:bg-inset-2"><Trash2 size={14} /></button>
                      </>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        {admin && (
          <div className="flex flex-wrap items-center gap-2 mt-3 pt-3 border-t border-line">
            <input aria-label="New division" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") add(); }} placeholder="Name of a new division" className={`${inputCls} !mt-0 flex-1 min-w-[12rem]`} />
            <button type="button" data-cmd="addDivision" onClick={add} disabled={!name.trim()} className={primaryBtn}><Plus size={14} /> Add division</button>
          </div>
        )}
        <Refusal>{error}</Refusal>
      </Card>

      <Card className="p-5" data-departments>
        <CardBand icon={Building2} title="Departments" count={DEPTS.length} hint="The departments every register, analysis and tracker is kept by, with the division each sits under on the chart." />
        <ul className="divide-y divide-[rgba(44,46,58,0.08)]">
          {DEPTS.map((d) => (
            <li key={d} className="flex items-center justify-between gap-3 py-2 text-sm">
              <span className="text-slate-100">{d}</span>
              <span className="text-xs text-slate-400 text-right">{divisionOfDept(d) ?? "No division on the chart"}</span>
            </li>
          ))}
        </ul>
        <div className="mt-3"><ReadOnlyNote>The departments come with the sample organization in this prototype and cannot be added or renamed here yet. Every record is filed by department, so changing them needs the shared database.</ReadOnlyNote></div>
      </Card>
    </div>
  );
};
