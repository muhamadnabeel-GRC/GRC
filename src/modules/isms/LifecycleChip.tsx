"use client";
import { assetLifecycle, type FindingTone } from "@/lib/connectors";
import type { Asset } from "@/types/domain";

const TONE: Record<FindingTone, string> = { bad: "bg-rose-900 text-rose-300", warn: "bg-amber-900 text-amber-300", info: "bg-teal-900 text-teal-200", ok: "bg-emerald-900 text-emerald-300" };

/** Where an asset stands in its life, as the asset inventory connector last read it. Shows nothing when there is nothing to say. */
export const LifecycleChip = ({ asset, detail = false }: { asset: Asset; detail?: boolean }) => {
  const life = assetLifecycle(asset, new Date().toISOString().slice(0, 10));
  if (!life) return null;
  return detail
    ? <div data-lifecycle={life.tone} className={`rounded-xl px-3 py-2 text-xs ${TONE[life.tone]}`}><span className="font-semibold">{life.text}.</span> {life.detail} <span className="opacity-80">Source record {asset.cmdb?.ci}.</span></div>
    : <span data-lifecycle={life.tone} title={life.detail} className={`inline-flex text-[11px] font-medium rounded-full px-2 py-0.5 whitespace-nowrap ${TONE[life.tone]}`}>{life.text}</span>;
};
