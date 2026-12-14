// @ts-nocheck
import { BackLink } from "@/components/ui/Stepper";
import { Fragment, useState } from "react";
import { ArrowUp, ChevronDown, Layers, Lock, Plus, Send, Sparkles } from "lucide-react";
import { GuideNote, InfoTip } from "@/components/ui/InfoTip";
import { TierBadge } from "@/components/ui/TierBadge";
import { CiaChips } from "@/components/ui/ScoreChip";
import { toast } from "@/lib/toast";
import { IsmsRiskComposer } from "@/components/ai/IsmsRiskComposer";
import { OrangeLanding } from "@/components/pdca/OrangeLanding";
import { IS_WEDGES } from "@/components/pdca/wedges";
import { Card } from "@/components/ui/Card";
import { NextHint, Reveal, StartHere } from "@/components/ui/Reveal";
import { Dot, Pill } from "@/components/ui/Pill";
import { TabBar } from "@/components/ui/TabBar";
import { SOA } from "@/data/assets";
import { BIA_ROWS } from "@/data/bia";
import { useGuardedAssetSave } from "@/components/linkage/useGuardedAssetSave";
import { assetFloor, assetProcesses, assetRisks, floorViolations } from "@/lib/linkage";
import { controlQuality, rtoPriority, tfLabel } from "@/lib/methodology";
import { useGrc } from "@/store/grc";
import { useLinkageContext } from "@/store/useLinkage";
import { ShieldAlert } from "lucide-react";
import { DEPTS } from "@/data/org";
import { inherentRating, residualClass } from "@/lib/methodology";
import { RATE_COLORS, RES_COLORS } from "@/styles/theme";
import { CardBand } from "@/components/ui/CardBand";

export const InfoSec = ({ tab, setTab, openRisk, risks, deptScope, openAsset, addRisk, navigate }) => {
  const tabs = ["Journey", "Asset Inventory", "Risk Assessment", "Statement of Applicability", "How It Links"];
  if (tab === "Two-Layer Model") tab = "How It Links";
  const ALL_IS = useGrc(s => s.ismsRisks);
  const linkIsmsRisk = useGrc(s => s.linkIsmsRisk);
  const [openIs, setOpenIs] = useState(null);
  const [showIsForm, setShowIsForm] = useState(false);
  const [linkPick, setLinkPick] = useState("");
  const ermById = (id) => risks.find(x => x.id === id);
  const assetOf = (name) => ALL_ASSETS.find(a => a.name === name);
  const doLink = (r, ermId) => {
    linkIsmsRisk(r.id, ermId || null);
    useGrc.getState().log({ action: ermId ? "linked" : "unlinked", object: r.id, module: "Information Security", category: "Record updated", detail: ermId ? `Asset risk ${r.id} (${r.threat} on ${r.asset}) now rolls up to ${ermId}` : `Asset risk ${r.id} removed from the risk register roll-up` });
    toast(ermId ? `${r.id} now rolls up to ${ermId}` : `${r.id} unlinked`, "success");
    setLinkPick("");
  };
  const escalate = (r) => {
    const a = assetOf(r.asset);
    const id = `ERM-${String(Math.max(0, ...risks.map(x => parseInt(x.id.replace(/\D/g, ""), 10) || 0)) + 1).padStart(3, "0")}`;
    addRisk({
      id, title: `${r.threat} affecting ${r.asset}`,
      statement: `Because of ${r.vuln.charAt(0).toLowerCase() + r.vuln.slice(1)}, ${r.threat.toLowerCase()} may affect ${r.asset}, resulting in loss of confidentiality, integrity or availability of the services it supports.`,
      dept: a?.dept || "Information Technology", process: "Information Security", category: "Operational - Information Technology",
      owner: r.treatOwner, controlOwner: r.treatOwner, mitOwner: r.treatOwner,
      L: 3, I: Math.max(r.C, r.I, r.A), ctrl: r.ctrl, lifecycle: "Submitted", treatment: "—", kri: "—", tier: 2, sharedWith: [],
      links: { incidents: 0, bia: null, assets: 1, assetIds: a ? [a.id] : [], infosec: [r.id] }, review: "—",
    });
    linkIsmsRisk(r.id, id);
    useGrc.getState().log({ action: "escalated", object: id, module: "Enterprise Risk", category: "Record created", detail: `Asset risk ${r.id} escalated to the risk register as Tier 2 risk ${id} (${a?.dept || "Information Technology"})` });
    toast(`${r.id} escalated as Tier 2 risk ${id}`, "success");
  };
  const ALL_ASSETS = useGrc(s => s.assets);
  const linkCtx = useLinkageContext(risks);
  const { save: saveAsset, modal: guardModal } = useGuardedAssetSave(risks);
  const assets = ALL_ASSETS.filter(a => !deptScope || a.dept === deptScope);
  const assetDept = (name) => ALL_ASSETS.find(a => a.name === name)?.dept;
  const isRisks = ALL_IS.filter(r => !deptScope || assetDept(r.asset) === deptScope);
  const soaRows = deptScope ? SOA.filter(s => s.risks.some(rid => isRisks.some(r => r.id === rid))) : SOA;
  const [showForm, setShowForm] = useState(false);
  const [af, setAf] = useState({ name: "", type: "Application", owner: "", bizOwner: "", techOwner: "", dept: deptScope || DEPTS[0], process: "", supports: [], C: 3, I: 3, A: 3, classification: "Internal", personalData: "No", regulatory: "No", vendor: "", controls: "", backup: "", rto: "", rpo: "" });

  const isPhases = [
    { phase: "Plan", label: "Asset Inventory", d: "Register assets, owners and CIA ratings — the foundation of ISO 27001.", color: "#2e736c", tab: "Asset Inventory", badge: `${ALL_ASSETS.length} assets recorded`, badgeColor: "#419b90" },
    { phase: "Do", label: "Risk Assessment", d: "Assess asset × threat × vulnerability × CIA to derive residual risk.", color: "#295f9e", tab: "Risk Assessment", badge: `${ALL_IS.length} asset risks`, badgeColor: "#3b7fc4" },
    { phase: "Check", label: "Statement of Applicability", d: "Annex A applicability, implementation status and evidence.", color: "#885d29", tab: "Statement of Applicability", badge: `${SOA.filter(s => s.impl === "Implemented").length} of ${SOA.length} controls implemented`, badgeColor: "#d5a34a" },
    { phase: "Act", label: "Roll up to ERM", d: "Each asset risk rolls up to an enterprise risk — never an island.", color: "#a3532b", tab: "How It Links", badge: `${ALL_IS.filter(r => r.erm).length} of ${ALL_IS.length} asset risks linked`, badgeColor: "#d67e4a" },
  ];

  if (tab === "Journey") {
    return <OrangeLanding icon={Lock} title={deptScope ? `Information Security — ${deptScope}` : "Information Security"}
      system="isms" standard="ISO/IEC 27001 · Information security"
      sub="Information security as a continual cycle. Follow the numbered steps; asset risks always roll up to the enterprise risk register."
      wedges={IS_WEDGES()} onPick={setTab} navigate={navigate}
      stats={[
        { label: "Assets recorded", value: assets.length, sub: `${assets.filter(a => a.crit === "Critical").length} critical assets`, tone: "#2e736c", onClick: () => setTab("Asset Inventory"), hint: "Open the asset inventory" },
        { label: "Information security risks", value: isRisks.length, onClick: () => setTab("Risk Assessment"), hint: "Open the security risk assessment" },
        { label: "Security controls implemented", value: SOA.filter(s => s.impl === "Implemented").length, sub: `of ${SOA.length} controls that apply`, pct: (SOA.filter(s => s.impl === "Implemented").length / SOA.length) * 100, onClick: () => setTab("Statement of Applicability"), hint: "Open the Statement of Applicability" },
        { label: "Assets that must stay available", value: assets.filter(a => a.A >= 5).length, sub: `of ${assets.length} assets · they feed business continuity`, pct: assets.length ? (assets.filter(a => a.A >= 5).length / assets.length) * 100 : 0, onClick: () => setTab("Asset Inventory"), hint: "Open the asset inventory" },
      ]} />;
  }

  return (
    <div>
      {guardModal}
      <div className="mb-4"><BackLink label="InfoSec journey" onClick={() => setTab("Journey")} /></div>
      <TabBar tabs={tabs.filter(t => t !== "Journey")} active={tab} onChange={setTab} />

      {tab === "Asset Inventory" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <StartHere>Start here: choose an asset to open its record, or add a new one. {assets.length} {assets.length === 1 ? "asset" : "assets"}{deptScope ? ` in ${deptScope}` : " in the inventory"}.</StartHere>
            <button onClick={() => setShowForm(v => !v)} className="btn-primary text-white rounded-xl px-4 py-2 text-sm font-semibold flex items-center gap-1.5 transition-colors"><Plus size={14} /> {showForm ? "Close form" : "Add asset"}</button>
          </div>

          {showForm && (
            <Card className="p-6">
              <CardBand title="Register information asset" pad={6} />
              <p className="text-sm text-slate-500 mb-4">ISO 27001 asset record — owners, classification and CIA drive criticality and the risk assessment.</p>
              <div className="grid md:grid-cols-3 gap-3">
                <div><label className="text-xs font-medium text-slate-500">Asset name</label><input value={af.name} onChange={e => setAf(f => ({ ...f, name: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-3 py-2 text-sm focus:outline-none focus:border-teal-400" placeholder="e.g. Payments Gateway" /></div>
                <div><label className="text-xs font-medium text-slate-500">Asset type</label>
                  <select value={af.type} onChange={e => setAf(f => ({ ...f, type: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-2.5 py-2 text-sm bg-slate-800">{["Application", "Database", "Server", "Endpoint", "Network Device", "Cloud Service", "Information Record", "Facility", "Supplier Service"].map(t => <option key={t}>{t}</option>)}</select></div>
                <div><label className="text-xs font-medium text-slate-500">Department</label>
                  <select value={af.dept} disabled={!!deptScope} onChange={e => setAf(f => ({ ...f, dept: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-2.5 py-2 text-sm bg-slate-800 disabled:bg-inset-2">{(deptScope ? [deptScope] : DEPTS).map(d => <option key={d}>{d}</option>)}</select></div>
                <div><label className="text-xs font-medium text-slate-500">Asset owner (accountable)</label><input value={af.owner} onChange={e => setAf(f => ({ ...f, owner: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-3 py-2 text-sm" /></div>
                <div><label className="text-xs font-medium text-slate-500">Business owner</label><input value={af.bizOwner} onChange={e => setAf(f => ({ ...f, bizOwner: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-3 py-2 text-sm" /></div>
                <div><label className="text-xs font-medium text-slate-500">Technical owner</label><input value={af.techOwner} onChange={e => setAf(f => ({ ...f, techOwner: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-3 py-2 text-sm" /></div>
                <div><label className="text-xs font-medium text-slate-500">Linked vendor</label><input value={af.vendor} onChange={e => setAf(f => ({ ...f, vendor: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-3 py-2 text-sm" /></div>
                
                <div><label className="text-xs font-medium text-slate-500">Data classification</label>
                  <select value={af.classification} onChange={e => setAf(f => ({ ...f, classification: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-2.5 py-2 text-sm bg-slate-800">{["Public", "Internal", "Confidential", "Restricted"].map(c => <option key={c}>{c}</option>)}</select></div>
              </div>
              {af.name.trim().length < 2 && <div className="mt-3"><NextHint label="What it supports, its CIA rating and recovery needs" when="These open once you give the asset a name." /></div>}
              {af.name.trim().length >= 2 && <Reveal>
              <div className="mt-3">
                <label className="text-xs font-medium text-slate-500">Critical services / BIA processes this asset supports</label>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {BIA_ROWS.map(p => { const on = af.supports.includes(p.id); const t = rtoPriority(p.rto); return (
                    <button type="button" key={p.id} onClick={() => setAf(f => ({ ...f, supports: on ? f.supports.filter(x => x !== p.id) : [...f.supports, p.id] }))}
                      className={`text-xs rounded-full px-2.5 py-1 border transition-colors ${on ? "border-cyan-400/60 bg-cyan-500/15 text-cyan-200" : "border-line text-slate-400 hover:text-slate-200"}`}>
                      {p.process} <span className="text-slate-500">· {p.dept}</span> {p.critical && <span style={{ color: t?.c }}>· {t?.t} {tfLabel(p.rto)}</span>}
                    </button>
                  ); })}
                </div>
                {(() => { const fl = assetFloor({ id: "NEW", ...af, crit: "Low", bia: null, erm: null }, linkCtx); return fl.reasons.length > 0 && (
                  <div className="mt-2 rounded-xl px-3 py-2 bg-teal-500/5 border border-teal-400/15 text-xs text-slate-300">
                    <span className="text-teal-300 font-semibold">Minimum ratings from these links: </span>
                    C ≥ {fl.C} · I ≥ {fl.I} · A ≥ {fl.A} · Criticality ≥ {fl.crit}
                    <span className="text-slate-500"> — lower ratings need a justified, logged override.</span>
                  </div>
                ); })()}
              </div>
              <div className="grid md:grid-cols-3 gap-3 mt-3">
                {[["C", "Confidentiality"], ["I", "Integrity"], ["A", "Availability"]].map(([k, l]) => (
                  <div key={k}>
                    <label className="text-xs font-medium text-slate-500">{l} ({af[k]}/5)</label>
                    <input type="range" min={1} max={5} value={af[k]} onChange={e => setAf(f => ({ ...f, [k]: +e.target.value }))} className="mt-2 w-full accent-teal-700" />
                  </div>
                ))}
              </div>
              <div className="grid md:grid-cols-4 gap-3 mt-3">
                <div><label className="text-xs font-medium text-slate-500">Personal data?</label>
                  <select value={af.personalData} onChange={e => setAf(f => ({ ...f, personalData: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-2.5 py-2 text-sm bg-slate-800"><option>No</option><option>Yes</option></select></div>
                <div><label className="text-xs font-medium text-slate-500">Regulatory relevance?</label>
                  <select value={af.regulatory} onChange={e => setAf(f => ({ ...f, regulatory: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-2.5 py-2 text-sm bg-slate-800"><option>No</option><option>Yes</option></select></div>
                <div><label className="text-xs font-medium text-slate-500">Must be back within (RTO)</label><input value={af.rto} onChange={e => setAf(f => ({ ...f, rto: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-3 py-2 text-sm" placeholder="e.g. 4h" /></div>
                <div><label className="text-xs font-medium text-slate-500">Data loss limit (RPO)</label><input value={af.rpo} onChange={e => setAf(f => ({ ...f, rpo: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-3 py-2 text-sm" placeholder="e.g. 1h" /></div>
              </div>
              <div className="mt-3"><label className="text-xs font-medium text-slate-500">Current controls / backup & DR notes</label><textarea value={af.controls} onChange={e => setAf(f => ({ ...f, controls: e.target.value }))} rows={2} className="mt-1 w-full rounded-xl border border-slate-700 px-3 py-2 text-sm" /></div>
              <div className="flex items-center gap-3 mt-4">
                <div className="text-xs text-slate-500 flex-1">Derived criticality: <strong className="text-slate-100">{Math.max(af.C, af.I, af.A) >= 5 ? "Critical" : Math.max(af.C, af.I, af.A) >= 4 ? "High" : "Medium"}</strong> · routes to CISO for classification approval.</div>
                <button disabled={!af.name.trim()} onClick={() => {
                  const mx = Math.max(af.C, af.I, af.A);
                  const n = Math.max(0, ...ALL_ASSETS.map(a => parseInt(a.id.replace(/\D/g, ""), 10) || 0)) + 1;
                  const na = { id: `AST-${String(n).padStart(2, "0")}`, name: af.name.trim(), type: af.type, owner: af.owner || "—", dept: af.dept, C: af.C, I: af.I, A: af.A, classification: af.classification, crit: mx >= 5 ? "Critical" : mx >= 4 ? "High" : "Medium", bia: null, erm: null, rto: af.rto || "—", rpo: af.rpo || "—", supports: af.supports };
                  saveAsset(na, na, { isNew: true, onDone: () => { setShowForm(false); setAf(f => ({ ...f, name: "", supports: [] })); } });
                }} className="btn-primary text-white rounded-xl px-5 py-2.5 text-sm font-semibold flex items-center gap-2 transition-colors disabled:opacity-40"><Send size={14} /> Register asset</button>
              </div>
              </Reveal>}
            </Card>
          )}

          <Card className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-xs text-slate-400 uppercase tracking-wide">{[["Asset", null], ["Owner", null], ["C · I · A", "cia"], ["Criticality", "crit"], ["Supports (BIA)", "rto"], ["Enterprise risks", "tier"], ["Asset risks", "ismsRisk"]].map(([h, k]) => <th key={h} className="px-4 py-3 font-medium whitespace-nowrap"><span className="inline-flex items-center gap-1">{h}{k && <InfoTip k={k} size={11} />}</span></th>)}</tr></thead>
              <tbody>
                {assets.map(a => { const v = floorViolations(a, linkCtx); const open = v.filter(x => !x.override); const ps = assetProcesses(a, linkCtx); const er = assetRisks(a, linkCtx); const nIs = ALL_IS.filter(r => r.asset === a.name).length; return (
                  <tr key={a.id} onClick={() => openAsset(a)} className="border-t border-slate-700 hover:bg-violet-900/30 cursor-pointer transition-colors" title="Open asset record">
                    <td className="px-4 py-3"><div className="font-medium text-slate-100 flex items-center gap-1.5">{a.name}{open.length ? <span title="Rated below the minimum its links require" className="text-rose-300"><ShieldAlert size={13} /></span> : v.length ? <span title="Override logged" className="text-amber-300"><ShieldAlert size={13} /></span> : null}</div><div className="text-xs text-slate-500"><span className="font-mono">{a.id}</span> · {a.type}</div></td>
                    <td className="px-4 py-3 text-slate-400 whitespace-nowrap">{a.owner}</td>
                    <td className="px-4 py-2.5 whitespace-nowrap"><CiaChips C={a.C} I={a.I} A={a.A} /></td>
                    <td className="px-4 py-3"><span className={`text-xs rounded-full px-2 py-0.5 font-medium ${a.crit === "Critical" ? "bg-rose-500/15 text-rose-300" : a.crit === "High" ? "bg-amber-500/15 text-amber-300" : "bg-inset text-slate-300"}`}>{a.crit}</span></td>
                    <td className="px-4 py-3 text-xs whitespace-nowrap">{ps.length ? (() => { const f = ps.reduce((x, y) => y.rto < x.rto ? y : x); const t = rtoPriority(f.rto); return <span className="text-slate-300" title={ps.map(p => p.process).join(", ")}>{ps.length} process{ps.length > 1 ? "es" : ""} · <span style={{ color: t.c }}>back within {tfLabel(f.rto)}</span></span>; })() : <span className="text-slate-500">—</span>}</td>
                    <td className="px-4 py-3 text-xs text-teal-300 font-medium whitespace-nowrap">{er.map(r => r.id).join(", ") || <span className="text-slate-500">—</span>}</td>
                    <td className="px-4 py-3 text-xs whitespace-nowrap">{nIs ? <span className="text-violet-300">{nIs} risk{nIs === 1 ? "" : "s"} assessed</span> : <span className="text-slate-500">none yet</span>}</td>
                  </tr>
                ); })}
              </tbody>
            </table>
            <div className="px-4 py-3 text-xs text-slate-400 border-t border-slate-700">Click an asset to see what depends on it and the risks linked to it. Ratings can’t go below the minimum its links require without a justified, logged override.</div>
          </Card>
        </div>
      )}

      {tab === "Risk Assessment" && (
        <div className="space-y-4">
          <GuideNote icon={<Layers size={16} />} title="Asset risks roll up to the enterprise risk register" tone="violet">
            ISO 27001 risks are assessed per asset: the asset, its CIA rating, then the threat and weakness that could harm it. Each one should roll up to an enterprise risk —
            usually a <b className="text-slate-300">Tier 2 · Departmental</b> IT risk, or a <b className="text-slate-300">Tier 1 · Organizational</b> risk when the impact is organization-wide. Click a row to link or escalate it.
          </GuideNote>
          <div className="flex items-center justify-between">
            <StartHere>Start here: choose an asset risk to see how it links, or add a new one. {isRisks.length} asset {isRisks.length === 1 ? "risk" : "risks"}, {isRisks.filter(r => r.erm).length} linked to the risk register.</StartHere>
            <button onClick={() => setShowIsForm(v => !v)} className="btn-primary text-white rounded-xl px-4 py-2 text-sm font-semibold flex items-center gap-1.5 transition-colors"><Plus size={14} /> {showIsForm ? "Close form" : "Add asset risk"}</button>
          </div>
          {showIsForm && (
          <Card className="p-5">
            <CardBand icon={Sparkles} tone="plum" title="ISMS risk register entry — with AI assistance" />
            <p className="text-sm text-slate-500 mb-3">Frame an information-security risk as <strong className="text-slate-200">threat exploits vulnerability of asset, compromising C/I/A</strong>. AI can reframe your draft to ISO 27001 best practice.</p>
            <IsmsRiskComposer assets={assets} />
          </Card>
          )}
          <Card className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs text-slate-400 uppercase tracking-wide">{[["", null], ["Asset risk", "ismsRisk"], ["Residual", "residual"], ["Rolls up to (ERM)", "rollUp"], ["Continuity impact", "rto"], ["Treatment", null]].map(([h, k]) => <th key={h} className="px-4 py-3 font-medium whitespace-nowrap"><span className="inline-flex items-center gap-1">{h}{k && <InfoTip k={k} size={11} />}</span></th>)}</tr></thead>
            <tbody>
              {isRisks.map(r => {
                const res = residualClass(r.inherent, r.ctrl);
                const parent = r.erm ? ermById(r.erm) : null;
                const a = assetOf(r.asset);
                const isOpen = openIs === r.id;
                const crit = a ? assetProcesses(a, linkCtx).filter(p => p.critical) : [];
                const suggested = risks.filter(x => x.category === "Operational - Information Technology" || x.category === "Operational - Business Continuity" || x.category === "Strategic - Stakeholders" || (a && x.dept === a.dept)).sort((x, y) => x.tier - y.tier);
                const others = risks.filter(x => !suggested.includes(x)).sort((x, y) => x.tier - y.tier);
                return (
                  <Fragment key={r.id}>
                  <tr onClick={() => { setOpenIs(isOpen ? null : r.id); setLinkPick(""); }} className={`border-t border-slate-700 cursor-pointer transition-colors ${isOpen ? "bg-violet-900/25" : "hover:bg-violet-900/20"}`}>
                    <td className="pl-4 py-3 text-slate-400 w-6"><ChevronDown size={14} className={`transition-transform ${isOpen ? "" : "-rotate-90"}`} /></td>
                    <td className="px-4 py-3 max-w-sm"><div className="font-medium text-slate-100">{r.threat}</div><div className="text-xs text-slate-500"><span className="font-mono">{r.id}</span> · {r.asset}</div></td>
                    <td className="px-4 py-3"><Pill map={RES_COLORS} label={res} /></td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {parent ? (
                        <span className="inline-flex items-center gap-1.5"><TierBadge tier={parent.tier} compact /><button onClick={e => { e.stopPropagation(); openRisk(parent); }} className="text-xs text-teal-300 font-medium hover:underline">{parent.id}</button></span>
                      ) : <span className="text-xs text-amber-300">Not in risk register</span>}
                    </td>
                    <td className="px-4 py-3 text-xs whitespace-nowrap">{crit.length ? (() => { const f = crit.reduce((x, y) => y.rto < x.rto ? y : x); return <span className="text-cyan-300" title={crit.map(p => p.process).join(", ")}>{crit.length} critical process{crit.length > 1 ? "es" : ""} · back within {tfLabel(f.rto)}</span>; })() : <span className="text-slate-500">—</span>}</td>
                    <td className="px-4 py-3 text-xs text-slate-400 whitespace-nowrap">{r.treatOwner} · due {r.target}</td>
                  </tr>
                  {isOpen && (
                    <tr className="bg-inset"><td colSpan={6} className="px-4 py-4">
                      <div className="grid md:grid-cols-2 gap-3">
                        <div className="rounded-xl border border-line bg-inset p-3.5">
                          <div className="text-[11px] font-semibold uppercase tracking-wide text-violet-300 mb-2">Assessment</div>
                          <div className="text-xs text-slate-300"><span className="text-slate-500">Weakness: </span>{r.vuln}</div>
                          <div className="grid grid-cols-3 gap-2 mt-2.5 text-center">
                            <div className="rounded-lg bg-inset py-1.5"><div className="text-[10px] text-slate-500 flex items-center justify-center gap-1">C · I · A <InfoTip k="cia" size={10} /></div><div className="text-xs font-semibold text-slate-200">{r.C} · {r.I} · {r.A}</div></div>
                            <div className="rounded-lg bg-inset py-1.5"><div className="text-[10px] text-slate-500 flex items-center justify-center gap-1">Inherent <InfoTip k="inherent" size={10} /></div><div className="text-xs font-semibold" style={{ color: RATE_COLORS[inherentRating(r.inherent)].text }}>{inherentRating(r.inherent)}</div></div>
                            <div className="rounded-lg bg-inset py-1.5"><div className="text-[10px] text-slate-500">Controls</div><div className="text-xs font-semibold text-slate-200">{controlQuality(r.ctrl)}</div></div>
                          </div>
                          <div className="text-[11px] text-slate-500 mt-2.5">Annex A controls: <span className="text-violet-300">{r.annex}</span></div>
                        </div>
                        <div className="rounded-xl border border-line bg-inset p-3.5">
                          <div className="text-[11px] font-semibold uppercase tracking-wide text-teal-300 mb-2 flex items-center gap-1">Roll-up to the risk register <InfoTip k="rollUp" size={10} /></div>
                          {parent ? (
                            <div className="rounded-lg bg-inset px-3 py-2 flex items-center gap-2">
                              <ArrowUp size={13} className="text-teal-300 flex-shrink-0" />
                              <TierBadge tier={parent.tier} compact />
                              <button onClick={() => openRisk(parent)} className="text-xs text-slate-100 truncate hover:underline text-left">{parent.id} · {parent.title}</button>
                            </div>
                          ) : (
                            <div className="text-xs text-amber-300">This asset risk is not part of the enterprise risk register yet.</div>
                          )}
                          <div className="flex gap-2 mt-2.5">
                            <select value={linkPick} onChange={e => setLinkPick(e.target.value)} className="glass-field flex-1 min-w-0 rounded-lg px-2 py-1.5 text-xs">
                              <option value="">{parent ? "Change to another risk…" : "Choose an enterprise risk…"}</option>
                              <optgroup label="Suggested">{suggested.map(x => <option key={x.id} value={x.id}>Tier {x.tier} · {x.id} · {x.title}</option>)}</optgroup>
                              <optgroup label="Other risks">{others.map(x => <option key={x.id} value={x.id}>Tier {x.tier} · {x.id} · {x.title}</option>)}</optgroup>
                            </select>
                            <button disabled={!linkPick || linkPick === r.erm} onClick={() => doLink(r, linkPick)} className="text-xs font-semibold rounded-lg px-3 py-1.5 text-white bg-gradient-to-b from-teal-500 to-teal-700 disabled:opacity-40">Link</button>
                          </div>
                          {!parent && addRisk && (
                            <button onClick={() => escalate(r)} className="mt-2 w-full text-xs font-semibold rounded-lg px-3 py-1.5 text-violet-200 border border-violet-400/40 hover:bg-violet-500/10">
                              No match? Escalate as a new Tier 2 risk for {a?.dept || "Information Technology"}
                            </button>
                          )}
                          {parent && <button onClick={() => doLink(r, null)} className="mt-2 text-[11px] text-slate-500 hover:text-rose-300">Remove link</button>}
                        </div>
                      </div>
                    </td></tr>
                  )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </Card>
        </div>
      )}

      {tab === "Statement of Applicability" && (
        <Card className="overflow-x-auto">
          <div className="flex gap-4 p-4 border-b border-slate-700 text-sm">
            {[["Applicable", 5, "#44a480"], ["Partially applicable", 1, "#d5a34a"], ["Implemented", 3, "#419b90"], ["Evidence expired", 1, "#cb6765"]].map(([l, v, c]) => (
              <span key={l} className="flex items-center gap-1.5 text-slate-300"><Dot color={c} />{v} {l}</span>
            ))}
          </div>
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs text-slate-400 uppercase tracking-wide">{["Clause", "Control", "Applicability", "Implementation", "Owner", "Linked risks", "Evidence"].map(h => <th key={h} className="px-4 py-3 font-medium whitespace-nowrap">{h}</th>)}</tr></thead>
            <tbody>
              {soaRows.map(s => (
                <tr key={s.clause} className="border-t border-slate-700">
                  <td className="px-4 py-3 font-mono text-xs text-slate-500">{s.clause}</td>
                  <td className="px-4 py-3 text-slate-100 font-medium">{s.name}</td>
                  <td className="px-4 py-3 text-xs text-slate-300">{s.status}</td>
                  <td className="px-4 py-3"><span className={`text-xs rounded-full px-2 py-0.5 font-medium ${s.impl === "Implemented" ? "bg-emerald-900 text-emerald-300" : "bg-amber-900 text-amber-300"}`}>{s.impl}</span></td>
                  <td className="px-4 py-3 text-slate-500 whitespace-nowrap">{s.owner}</td>
                  <td className="px-4 py-3">{s.risks.map(r => <span key={r} className="text-xs bg-inset-2 rounded-full px-2 py-0.5 mr-1 text-slate-300">{r}</span>)}</td>
                  <td className="px-4 py-3"><span className={`text-xs rounded-full px-2 py-0.5 font-medium ${s.evidence === "Current" ? "bg-emerald-900 text-emerald-300" : s.evidence === "Expired" ? "bg-rose-900 text-rose-300" : "bg-inset-2 text-slate-500"}`}>{s.evidence}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="px-4 py-3 text-xs text-slate-400 border-t border-slate-700">SoA changes route through CISO → GRC Owner approval with full version history.</div>
        </Card>
      )}

      {tab === "How It Links" && (
        <div className="space-y-4">
          <div className="grid md:grid-cols-3 gap-3">
            {[
              ["Tier 1 · Organizational", "Enterprise risk register", "Risks to the whole organization, owned at executive level.", risks.filter(r => r.tier === 1).length + " risks", "#4bb2a4"],
              ["Tier 2 · Departmental", "Enterprise risk register", "Risks within a department or section — most IT risks live here.", risks.filter(r => r.tier === 2).length + " risks", "#414b66"],
              ["Asset level", "This module · ISO 27001", "Threat × weakness × CIA on one asset. Rolls up to Tier 1 or Tier 2.", ALL_IS.length + " asset risks", "#d09fae"],
            ].map(([t, where, d, n, c], i) => (
              <Card key={t} className="p-4">
                <div className="flex items-center gap-2"><span className="w-5 h-5 rounded-full text-[11px] font-bold flex items-center justify-center" style={{ background: c + "22", color: c }}>{i + 1}</span><span className="text-sm font-semibold" style={{ color: c }}>{t}</span><span className="ml-auto text-xs text-slate-400">{n}</span></div>
                <div className="text-[11px] text-slate-500 mt-1 uppercase tracking-wide">{where}</div>
                <p className="text-xs text-slate-300 mt-1.5">{d}</p>
              </Card>
            ))}
          </div>
          <Card className="p-5">
            <div className="flex items-center gap-2"><Layers size={15} className="text-violet-300" /><span className="font-semibold text-slate-100 text-sm">Where each asset risk rolls up</span><span className="ml-auto text-xs text-slate-400">{isRisks.filter(r => r.erm).length} of {isRisks.length} linked</span></div>
            <div className="mt-3 space-y-2">
              {[...new Set(isRisks.map(r => r.erm || ""))].sort((x, y) => (x === "") - (y === "") || x.localeCompare(y)).map(eid => {
                const er = eid ? ermById(eid) : null; const kids = isRisks.filter(r => (r.erm || "") === eid);
                return (
                  <div key={eid || "none"} className={`rounded-xl border p-3 ${er ? "border-line bg-inset" : "border-dashed border-amber-400/30"}`}>
                    {er ? (
                      <button onClick={() => openRisk(er)} className="flex items-center gap-2 text-left w-full"><TierBadge tier={er.tier} /><span className="text-sm text-slate-100 font-medium truncate">{er.id} · {er.title}</span><span className="ml-auto text-xs text-slate-500 whitespace-nowrap">{er.dept}</span></button>
                    ) : <div className="text-sm text-amber-300 font-medium">Not in the risk register yet</div>}
                    <div className="mt-2 pl-3 border-l border-violet-400/20 space-y-1">
                      {kids.map(r => <button key={r.id} onClick={() => { setTab("Risk Assessment"); setOpenIs(r.id); }} className="flex items-center gap-2 text-xs w-full text-left hover:text-violet-200"><span className="font-mono text-slate-500 w-10">{r.id}</span><span className="text-slate-300 truncate">{r.threat} <span className="text-slate-500">on {r.asset}</span></span><span className="ml-auto"><Pill map={RES_COLORS} label={residualClass(r.inherent, r.ctrl)} /></span></button>)}
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>
          <GuideNote title="Why roll up?" tone="teal">
            Executives see one risk register, with security exposure in business terms. Specialists keep the asset-level detail ISO 27001 needs, without flooding the enterprise register.
            If an asset risk gets worse, the owner of the enterprise risk it rolls up to is alerted.
          </GuideNote>
        </div>
      )}
    </div>
  );
};
