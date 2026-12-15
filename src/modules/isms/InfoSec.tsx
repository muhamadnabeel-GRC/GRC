"use client";
import { useState } from "react";
import { Layers, Lock } from "lucide-react";
import { OrangeLanding } from "@/components/pdca/OrangeLanding";
import { IS_WEDGES } from "@/components/pdca/wedges";
import { Card } from "@/components/ui/Card";
import { GuideNote } from "@/components/ui/InfoTip";
import { Pill } from "@/components/ui/Pill";
import { BackLink } from "@/components/ui/Stepper";
import { TabBar } from "@/components/ui/TabBar";
import { TierBadge } from "@/components/ui/TierBadge";
import { isRecorded, residualOf, riskDept, soaCounts, soaInForce, treatmentOf } from "@/lib/isms";
import { useGrc } from "@/store/grc";
import { useIsms } from "@/store/isms";
import { RES_COLORS } from "@/styles/theme";
import type { Asset, Risk } from "@/types/domain";
import { AssetInventory } from "./AssetInventory";
import { AssetRisks } from "./AssetRisks";
import { SoaTab } from "./SoaTab";
import { todayIso } from "./shared";

interface InfoSecProps {
  tab: string;
  setTab: (tab: string) => void;
  openRisk: (r: Risk) => void;
  /** The official enterprise risk register. */
  risks: Risk[];
  deptScope: string | null;
  openAsset: (a: Asset) => void;
  navigate?: (to: { module: string; tab?: string }) => void;
  /** Kept for the caller. Escalation now goes through the register's own "raise a risk" step, so this is not used. */
  addRisk?: unknown;
}

const TABS = ["Journey", "Asset Inventory", "Risk Assessment", "Statement of Applicability", "How It Links"];

export const InfoSec = ({ tab: tabIn, setTab, openRisk, risks, deptScope, openAsset, navigate }: InfoSecProps) => {
  const tab = tabIn === "Two-Layer Model" ? "How It Links" : tabIn;
  const allAssets = useGrc((s) => s.assets);
  const allIs = useGrc((s) => s.ismsRisks);
  const everyRisk = useGrc((s) => s.risks);
  const settings = useGrc((s) => s.settings);
  const soa = useIsms((s) => s.soa);
  const [openIs, setOpenIs] = useState<string | null>(null);
  const today = todayIso();

  const assets = allAssets.filter((a) => !deptScope || a.dept === deptScope);
  const isRisks = allIs.filter((r) => !deptScope || riskDept(r, allAssets) === deptScope);
  const ermById = (id: string) => risks.find((x) => x.id === id) ?? everyRisk.find((x) => x.id === id);
  const inForce = soaInForce(soa);
  const counts = soaCounts(inForce);
  const recorded = isRisks.filter(isRecorded);
  const needDecision = recorded.filter((r) => ["required", "acceptance-expired"].includes(treatmentOf(r, settings, today).code)).length;
  const mustStayUp = assets.filter((a) => a.A >= 5).length;

  if (tab === "Journey") {
    return (
      <OrangeLanding icon={Lock} title={deptScope ? `Information Security: ${deptScope}` : "Information Security"}
        system="isms" standard="ISO/IEC 27001 · Information security"
        sub="Information security as a continual cycle. Follow the numbered steps; asset risks roll up to the enterprise risk register."
        wedges={IS_WEDGES()} onPick={setTab} navigate={navigate}
        stats={[
          { label: "Assets recorded", value: assets.length, sub: `${assets.filter((a) => a.crit === "Critical").length} rated critical`, tone: "#2e736c", onClick: () => setTab("Asset Inventory"), hint: "Open the asset inventory" },
          { label: "Asset risks recorded", value: recorded.length, sub: needDecision ? `${needDecision} above appetite and waiting for a treatment decision` : isRisks.length - recorded.length ? `${isRisks.length - recorded.length} more not recorded yet` : "none waiting for a treatment decision", onClick: () => setTab("Risk Assessment"), hint: "Open the security risk assessment" },
          { label: "Annex A controls implemented", value: counts.implemented, sub: inForce ? `of ${counts.applicable} controls that apply · version ${inForce.version} in force` : "no approved version yet", pct: counts.applicable ? (counts.implemented / counts.applicable) * 100 : 0, onClick: () => setTab("Statement of Applicability"), hint: "Open the Statement of Applicability" },
          { label: "Assets that must stay available", value: mustStayUp, sub: `of ${assets.length} assets · availability rated 5 of 5`, pct: assets.length ? (mustStayUp / assets.length) * 100 : 0, onClick: () => setTab("Asset Inventory"), hint: "Open the asset inventory" },
        ]} />
    );
  }

  const parents = [...new Set(isRisks.map((r) => r.erm || ""))].sort((x, y) => Number(x === "") - Number(y === "") || x.localeCompare(y));

  return (
    <div>
      <div className="mb-4"><BackLink label="InfoSec journey" onClick={() => setTab("Journey")} /></div>
      <TabBar tabs={TABS.filter((t) => t !== "Journey")} active={tab} onChange={setTab} />

      {tab === "Asset Inventory" && <AssetInventory risks={risks} deptScope={deptScope} openAsset={openAsset} />}

      {tab === "Risk Assessment" && <AssetRisks assets={assets} isRisks={isRisks} risks={risks} deptScope={deptScope} openRisk={openRisk} openId={openIs} setOpenId={setOpenIs} />}

      {tab === "Statement of Applicability" && <SoaTab isRisks={allIs} openRiskId={(id) => { setOpenIs(id); setTab("Risk Assessment"); }} />}

      {tab === "How It Links" && (
        <div className="space-y-4">
          <div className="grid md:grid-cols-3 gap-3">
            {([
              ["Tier 1 · Organizational", "Enterprise risk register", "Risks to the whole organisation, owned at executive level.", `${risks.filter((r) => r.tier === 1).length} risks`, "#4bb2a4"],
              ["Tier 2 · Departmental", "Enterprise risk register", "Risks within a department or section. Most IT risks live here.", `${risks.filter((r) => r.tier === 2).length} risks`, "#414b66"],
              ["Asset level", "This module · ISO 27001", "A threat and a weakness on one asset. Rolls up to Tier 1 or Tier 2.", `${isRisks.length} asset risks${deptScope ? ` in ${deptScope}` : ""}`, "#b0637c"],
            ] as const).map(([t, where, d, n, c], i) => (
              <Card key={t} className="p-4">
                <div className="flex items-center gap-2"><span className="w-5 h-5 rounded-full text-[11px] font-bold flex items-center justify-center" style={{ background: `${c}22`, color: c }}>{i + 1}</span><span className="text-sm font-semibold" style={{ color: c }}>{t}</span><span className="ml-auto text-xs text-slate-400">{n}</span></div>
                <div className="text-[11px] text-slate-500 mt-1 uppercase tracking-wide">{where}</div>
                <p className="text-xs text-slate-300 mt-1.5">{d}</p>
              </Card>
            ))}
          </div>
          <Card className="p-5">
            <div className="flex items-center gap-2"><Layers size={15} className="text-teal-300" /><span className="font-semibold text-slate-100 text-sm">Where each asset risk rolls up</span><span className="ml-auto text-xs text-slate-400">{isRisks.filter((r) => r.erm).length} of {isRisks.length} asset risks linked to the risk register</span></div>
            <div className="mt-3 space-y-2">
              {isRisks.length === 0 && <div className="text-sm text-slate-500">No asset risks yet.</div>}
              {parents.map((eid) => {
                const er = eid ? ermById(eid) : undefined;
                const kids = isRisks.filter((r) => (r.erm || "") === eid);
                return (
                  <div key={eid || "none"} className={`rounded-xl border p-3 ${eid ? "border-line bg-inset" : "border-dashed border-amber-400/40"}`}>
                    {er ? (
                      <button type="button" onClick={() => openRisk(er)} className="flex items-center gap-2 text-left w-full"><TierBadge tier={er.tier} /><span className="text-sm text-slate-100 font-medium truncate">{er.id} · {er.title}</span><span className="ml-auto text-xs text-slate-500 whitespace-nowrap">{er.dept}</span></button>
                    ) : eid ? <div className="text-sm text-slate-300 font-medium">{eid} <span className="text-xs font-normal text-slate-500">· not found in the risk register</span></div>
                      : <div className="text-sm text-amber-300 font-medium">Not in the risk register yet</div>}
                    <div className="mt-2 pl-3 border-l border-slate-700 space-y-1">
                      {kids.map((r) => (
                        <button type="button" key={r.id} onClick={() => { setOpenIs(r.id); setTab("Risk Assessment"); }} className="flex items-center gap-2 text-xs w-full text-left hover:text-teal-300">
                          <span className="font-mono text-slate-500 w-10">{r.id}</span>
                          <span className="text-slate-300 truncate">{r.threat} <span className="text-slate-500">on {r.asset}</span></span>
                          <span className="ml-auto flex items-center gap-1.5">{!isRecorded(r) && <span className="text-slate-500">not recorded yet</span>}<Pill map={RES_COLORS} label={residualOf(r)} /></span>
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>
          <GuideNote title="Why roll up?" tone="teal">
            Executives see one risk register, with security exposure in business terms. Specialists keep the asset-level detail ISO 27001 needs, without flooding the enterprise register.
            When a re-rating raises the level of an asset risk, the enterprise risk it rolls up to is marked for review.
          </GuideNote>
        </div>
      )}
    </div>
  );
};
