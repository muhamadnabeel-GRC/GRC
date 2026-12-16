"use client";
import { useState, useMemo } from "react";
import { Database, Plus, Send, ShieldAlert } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { CardBand } from "@/components/ui/CardBand";
import { InfoTip, MoreInfo } from "@/components/ui/InfoTip";
import { NextHint, Reveal, StartHere } from "@/components/ui/Reveal";
import { CiaChips } from "@/components/ui/ScoreChip";
import { toBiaRows } from "@/lib/continuity";
import { useBcm } from "@/store/bcm";
import { DEPTS } from "@/data/org";
import type { GlossaryKey } from "@/lib/glossary";
import { ASSET_TYPES, CRIT_CLASSES, INFO_CLASSES, LEAD, assetGaps, classificationLabel, critFromRatings, isChampionOf, isHeadOf, isLead, isRecorded, type NewAssetInput } from "@/lib/isms";
import { assetFloor, assetProcesses, assetRisks, critRank, floorViolations } from "@/lib/linkage";
import { rtoPriority, tfLabel } from "@/lib/methodology";
import { toast } from "@/lib/toast";
import { ghostBtn, inputCls, primaryBtn, selectCls } from "@/modules/erm/parts";
import { useGrc } from "@/store/grc";
import { useLinkageContext } from "@/store/useLinkage";
import type { Asset, Risk } from "@/types/domain";
import { LifecycleChip } from "./LifecycleChip";
import { Label, TonePill } from "./shared";
import { useClassificationGuard } from "./useClassificationGuard";

const field = inputCls.replace("mt-1 ", "");
const pick = selectCls.replace("mt-1 ", "");
const RATINGS = [["C", "Confidentiality"], ["I", "Integrity"], ["A", "Availability"]] as const;
const HEAD: [string, GlossaryKey | null][] = [["Asset", null], ["Owner", null], ["C · I · A", "cia"], ["Criticality", "crit"], ["Classification", null], ["Supports (BIA)", "rto"], ["Enterprise risks", "tier"], ["Asset risks", "ismsRisk"]];

interface AssetInventoryProps {
  risks: Risk[];
  deptScope: string | null;
  openAsset: (a: Asset) => void;
}

const blank = (dept: string): NewAssetInput & { critChoice: string } => ({ name: "", type: "Application", owner: "", dept, C: 3, I: 3, A: 3, classification: "Internal", rto: "", rpo: "", supports: [], critChoice: "" });

/** The asset register: add an asset step by step, and see each asset's ratings, classification status and links. */
export const AssetInventory = ({ risks, deptScope, openAsset }: AssetInventoryProps) => {
  const user = useGrc((s) => s.user);
  const all = useGrc((s) => s.assets);
  const isRisks = useGrc((s) => s.ismsRisks);
  // The processes an asset can support come from the live impact analyses.
  const analyses = useBcm((b) => b.analyses);
  const BIA_ROWS = useMemo(() => toBiaRows(analyses), [analyses]);
  const linkCtx = useLinkageContext(risks);
  const { check, modal } = useClassificationGuard(risks);
  const assets = all.filter((a) => !deptScope || a.dept === deptScope);
  const depts = (deptScope ? [deptScope] : DEPTS).filter((d) => isLead(user) || isHeadOf(user, d) || isChampionOf(user, d));
  const [open, setOpen] = useState(false);
  const [f, setF] = useState(() => blank(depts[0] ?? DEPTS[0]));
  const set = (patch: Partial<typeof f>) => setF((x) => ({ ...x, ...patch }));

  const derived = critFromRatings(f.C, f.I, f.A);
  const crit = f.critChoice && critRank(f.critChoice) > critRank(derived) ? f.critChoice : derived;
  const started = assetGaps(f).length === 0;
  const probe: Asset = { id: "NEW", name: f.name, type: f.type, owner: f.owner, dept: f.dept, C: f.C, I: f.I, A: f.A, classification: f.classification, crit, bia: null, erm: null, rto: f.rto || "—", rpo: f.rpo || "—", supports: f.supports };
  const floor = assetFloor(probe, linkCtx);
  const byDept = isHeadOf(user, f.dept) || isChampionOf(user, f.dept);
  const waiting = all.filter((a) => a.cls?.status === "With information security lead").length;

  const register = () =>
    check(probe, { C: f.C, I: f.I, A: f.A, classification: f.classification, crit }, (r) => {
      const res = useGrc.getState().registerAsset({ ...f, ...r });
      if (!res.ok) {
        toast(res.error, "error");
        return null;
      }
      toast(byDept ? `${res.asset.name} registered. Its classification is with the information security lead to confirm` : `${res.asset.name} registered. The department now proposes its classification`, "success");
      setOpen(false);
      setF(blank(f.dept));
      return res.asset.id;
    });

  return (
    <div className="space-y-4">
      {modal}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <StartHere>
          Start here: choose an asset to open its record{depts.length ? ", or add a new one" : ""}. {assets.length} {assets.length === 1 ? "asset" : "assets"}{deptScope ? ` in ${deptScope}` : " in the inventory"}{waiting ? `, ${waiting} with a classification waiting to be confirmed` : ""}.
        </StartHere>
        <div className="flex flex-wrap items-center gap-2">
          <MoreInfo label="How an asset is classified">
            The Champion or Head of the owner&apos;s department proposes the ratings for confidentiality, integrity and availability, the information class and the criticality that results. The {LEAD} confirms them or sends them back with a reason. Changing a confirmed classification needs a reason and confirmation again; until then the confirmed one stays in force.
          </MoreInfo>
          {depts.length > 0 && <button type="button" onClick={() => setOpen((v) => !v)} className={primaryBtn}><Plus size={14} /> {open ? "Close the form" : "Add an asset"}</button>}
        </div>
      </div>

      {open && (
        <Card className="p-6">
          <CardBand icon={Database} tone="teal" title="Register an information asset" hint="Start with what it is and who owns it. The ratings open next." pad={6} />
          <Label>1 · What is it, and who owns it?</Label>
          <div className="grid md:grid-cols-4 gap-3">
            <div><div className="text-[11px] text-slate-500 mb-1">Asset name</div><input value={f.name} onChange={(e) => set({ name: e.target.value })} className={field} placeholder="e.g. Payments Gateway" aria-label="Asset name" /></div>
            <div><div className="text-[11px] text-slate-500 mb-1">Type</div><select value={f.type} onChange={(e) => set({ type: e.target.value })} className={pick} aria-label="Asset type">{ASSET_TYPES.map((t) => <option key={t}>{t}</option>)}</select></div>
            <div><div className="text-[11px] text-slate-500 mb-1">Department</div><select value={f.dept} disabled={depts.length < 2} onChange={(e) => set({ dept: e.target.value })} className={`${pick} disabled:bg-inset-2`} aria-label="Department">{depts.map((d) => <option key={d}>{d}</option>)}</select></div>
            <div><div className="text-[11px] text-slate-500 mb-1">Asset owner (accountable)</div><input value={f.owner} onChange={(e) => set({ owner: e.target.value })} className={field} placeholder="Name of the person" aria-label="Asset owner" /></div>
          </div>

          {!started ? <div className="mt-4"><NextHint label="What it supports and how it is rated" when="This opens once the asset has a name, an owner and a department." /></div> : (
            <Reveal className="mt-4 space-y-4">
              <div>
                <Label>2 · Which business processes depend on it?</Label>
                <div className="flex flex-wrap gap-1.5">
                  {BIA_ROWS.map((p) => {
                    const on = (f.supports ?? []).includes(p.id);
                    const t = rtoPriority(p.rto);
                    return (
                      <button type="button" key={p.id} aria-pressed={on} onClick={() => set({ supports: on ? (f.supports ?? []).filter((x) => x !== p.id) : [...(f.supports ?? []), p.id] })}
                        className={`text-xs rounded-full px-2.5 py-1 border transition-colors ${on ? "border-teal-400/70 bg-teal-500/10 text-slate-50" : "border-line text-slate-400 hover:text-slate-200"}`}>
                        {p.process} <span className="text-slate-500">· {p.dept}</span> {p.critical && <span style={{ color: t?.c }}>· back within {tfLabel(p.rto)}</span>}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div>
                <Label>3 · How is it rated? <InfoTip k="cia" size={11} /></Label>
                <div className="grid md:grid-cols-3 gap-3">
                  {RATINGS.map(([k, l]) => (
                    <div key={k}>
                      <div className="text-[11px] text-slate-500 flex items-center gap-1">{l} · {f[k]} of 5 <InfoTip k={k} size={10} /></div>
                      <input type="range" min={1} max={5} value={f[k]} onChange={(e) => set({ [k]: Number(e.target.value) })} className="mt-2 w-full accent-teal-700" aria-label={l} />
                    </div>
                  ))}
                </div>
                <div className="grid md:grid-cols-4 gap-3 mt-3">
                  <div><div className="text-[11px] text-slate-500 mb-1">Information class</div><select value={f.classification} onChange={(e) => set({ classification: e.target.value })} className={pick} aria-label="Information class">{INFO_CLASSES.map((c) => <option key={c}>{c}</option>)}</select></div>
                  <div>
                    <div className="text-[11px] text-slate-500 mb-1 flex items-center gap-1">Criticality <InfoTip term="Criticality" text="Worked out from the highest of the three ratings: 5 is Critical, 4 High, 3 Medium, lower is Low. You can set it higher, never lower." size={10} /></div>
                    <select value={crit} onChange={(e) => set({ critChoice: e.target.value })} className={pick} aria-label="Criticality">{CRIT_CLASSES.filter((c) => critRank(c) >= critRank(derived)).map((c) => <option key={c}>{c}</option>)}</select>
                  </div>
                  <div><div className="text-[11px] text-slate-500 mb-1 flex items-center gap-1">Must be back within <InfoTip k="rto" size={10} /></div><input value={f.rto} onChange={(e) => set({ rto: e.target.value })} className={field} placeholder="e.g. 4h" aria-label="Recovery time" /></div>
                  <div><div className="text-[11px] text-slate-500 mb-1 flex items-center gap-1">Data loss limit <InfoTip k="rpo" size={10} /></div><input value={f.rpo} onChange={(e) => set({ rpo: e.target.value })} className={field} placeholder="e.g. 1h" aria-label="Data loss limit" /></div>
                </div>
                {floor.reasons.length > 0 && (
                  <div className="mt-3 rounded-xl px-3 py-2 bg-teal-900 text-xs text-slate-300">
                    <span className="text-teal-200 font-semibold">Minimum ratings from what it supports: </span>
                    confidentiality {floor.C}, integrity {floor.I}, availability {floor.A}, criticality {floor.crit}. <InfoTip k="minimum" size={11} />
                  </div>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <button type="button" onClick={register} className={primaryBtn}><Send size={14} /> Register the asset</button>
                <button type="button" onClick={() => setOpen(false)} className={ghostBtn}>Cancel</button>
                <span className="text-xs text-slate-500 flex-1 min-w-[16rem]">
                  {byDept
                    ? `Next: the ${LEAD} confirms this classification or sends it back. Until then the asset shows as “awaiting confirmation”.`
                    : `Next: the Champion or Head of ${f.dept} proposes the classification and you confirm it. The ratings above are kept as a starting point.`}
                </span>
              </div>
            </Reveal>
          )}
        </Card>
      )}

      <Card className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-slate-400 uppercase tracking-wide">
              {HEAD.map(([h, k]) => <th key={h} className="px-4 py-3 font-medium whitespace-nowrap"><span className="inline-flex items-center gap-1">{h}{k && <InfoTip k={k} size={11} />}</span></th>)}
            </tr>
          </thead>
          <tbody>
            {assets.length === 0 && <tr><td colSpan={8} className="px-4 py-8 text-center text-sm text-slate-500">No assets registered yet.</td></tr>}
            {assets.map((a) => {
              const v = floorViolations(a, linkCtx);
              const below = v.filter((x) => !x.override);
              const ps = assetProcesses(a, linkCtx);
              const er = assetRisks(a, linkCtx);
              const mine = isRisks.filter((r) => r.asset === a.name);
              const nRecorded = mine.filter(isRecorded).length;
              const cl = classificationLabel(a);
              const fastest = ps.length ? ps.reduce((x, y) => (y.rto < x.rto ? y : x)) : null;
              return (
                <tr key={a.id} data-asset={a.id} onClick={() => openAsset(a)} className="border-t border-slate-700 hover:bg-teal-900/25 cursor-pointer transition-colors" title="Open the asset record">
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-100 flex items-center gap-1.5">{a.name}{below.length ? <span title="Rated below the minimum its links require" className="text-rose-300"><ShieldAlert size={13} /></span> : v.length ? <span title="A justified lower rating is on record" className="text-amber-300"><ShieldAlert size={13} /></span> : null}</div>
                    <div className="text-xs text-slate-500"><span className="font-mono">{a.id}</span> · {a.type}{deptScope ? "" : ` · ${a.dept}`}</div>
                    <div className="mt-1 empty:hidden"><LifecycleChip asset={a} /></div>
                  </td>
                  <td className="px-4 py-3 text-slate-400 whitespace-nowrap">{a.owner}</td>
                  <td className="px-4 py-2.5 whitespace-nowrap"><CiaChips C={a.C} I={a.I} A={a.A} /></td>
                  <td className="px-4 py-3"><TonePill tone={a.crit === "Critical" ? "bad" : a.crit === "High" ? "warn" : "muted"}>{a.crit}</TonePill></td>
                  <td className="px-4 py-3"><div className="text-xs text-slate-300 mb-0.5">{a.classification}</div><TonePill tone={cl.tone}>{cl.label.replace("Classification ", "").replace(/^./, (c) => c.toUpperCase())}</TonePill></td>
                  <td className="px-4 py-3 text-xs whitespace-nowrap">{fastest ? <span className="text-slate-300" title={ps.map((p) => p.process).join(", ")}>{ps.length} {ps.length === 1 ? "process" : "processes"} · <span style={{ color: rtoPriority(fastest.rto)?.c }}>back within {tfLabel(fastest.rto)}</span></span> : <span className="text-slate-500">—</span>}</td>
                  <td className="px-4 py-3 text-xs text-teal-300 font-medium whitespace-nowrap">{er.map((r) => r.id).join(", ") || <span className="text-slate-500 font-normal">—</span>}</td>
                  <td className="px-4 py-3 text-xs whitespace-nowrap">{mine.length ? <span className="text-slate-300">{nRecorded} recorded{mine.length - nRecorded ? `, ${mine.length - nRecorded} not recorded yet` : ""}</span> : <span className="text-slate-500">none yet</span>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <div className="px-4 py-3 text-xs text-slate-400 border-t border-slate-700">Open an asset to see what depends on it, its classification history and the risks linked to it. A rating below the minimum its links require needs a written justification, which is kept in the Activity Log.</div>
      </Card>
    </div>
  );
};
