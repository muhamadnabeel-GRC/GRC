// @ts-nocheck
import { useState } from "react";
import { ChevronRight, Lock, Plus, Send, Sparkles } from "lucide-react";
import { IsmsRiskComposer } from "@/components/ai/IsmsRiskComposer";
import { OrangeLanding } from "@/components/pdca/OrangeLanding";
import { IS_WEDGES } from "@/components/pdca/wedges";
import { Card } from "@/components/ui/Card";
import { Dot, Pill } from "@/components/ui/Pill";
import { TabBar } from "@/components/ui/TabBar";
import { INFOSEC_RISKS, SOA } from "@/data/assets";
import { BIA_ROWS } from "@/data/bia";
import { useGuardedAssetSave } from "@/components/linkage/useGuardedAssetSave";
import { assetFloor, assetProcesses, assetRisks, floorViolations } from "@/lib/linkage";
import { rtoPriority, tfLabel } from "@/lib/methodology";
import { useGrc } from "@/store/grc";
import { useLinkageContext } from "@/store/useLinkage";
import { ShieldAlert } from "lucide-react";
import { DEPTS } from "@/data/org";
import { inherentRating, residualClass } from "@/lib/methodology";
import { RATE_COLORS, RES_COLORS } from "@/styles/theme";

export const InfoSec = ({ tab, setTab, openRisk, risks, deptScope, openAsset }) => {
  const tabs = ["Journey", "Asset Inventory", "Risk Assessment", "Statement of Applicability", "Two-Layer Model"];
  const ALL_ASSETS = useGrc(s => s.assets);
  const linkCtx = useLinkageContext(risks);
  const { save: saveAsset, modal: guardModal } = useGuardedAssetSave(risks);
  const assets = ALL_ASSETS.filter(a => !deptScope || a.dept === deptScope);
  const assetDept = (name) => ALL_ASSETS.find(a => a.name === name)?.dept;
  const isRisks = INFOSEC_RISKS.filter(r => !deptScope || assetDept(r.asset) === deptScope);
  const soaRows = deptScope ? SOA.filter(s => s.risks.some(rid => isRisks.some(r => r.id === rid))) : SOA;
  const [showForm, setShowForm] = useState(false);
  const [af, setAf] = useState({ name: "", type: "Application", owner: "", bizOwner: "", techOwner: "", dept: deptScope || DEPTS[0], process: "", supports: [], C: 3, I: 3, A: 3, classification: "Internal", personalData: "No", regulatory: "No", vendor: "", controls: "", backup: "", rto: "", rpo: "" });

  const isPhases = [
    { phase: "Plan", label: "Asset Inventory", d: "Register assets, owners and CIA ratings — the foundation of ISO 27001.", color: "#2dd4bf", tab: "Asset Inventory", badge: `${ALL_ASSETS.length} assets`, badgeColor: "#2dd4bf" },
    { phase: "Do", label: "Risk Assessment", d: "Assess asset × threat × vulnerability × CIA to derive residual risk.", color: "#3b82c4", tab: "Risk Assessment", badge: `${INFOSEC_RISKS.length} risks`, badgeColor: "#3b82c4" },
    { phase: "Check", label: "Statement of Applicability", d: "Annex A applicability, implementation status and evidence.", color: "#fbbf24", tab: "Statement of Applicability", badge: `${SOA.filter(s => s.impl === "Implemented").length}/${SOA.length} implemented`, badgeColor: "#fbbf24" },
    { phase: "Act", label: "Two-Layer Integration", d: "Roll asset-level risk up into the enterprise register — never an island.", color: "#fb923c", tab: "Two-Layer Model", badge: "ERM-linked", badgeColor: "#fb923c" },
  ];

  if (tab === "Journey") {
    return <OrangeLanding icon={Lock} title={deptScope ? `Information Security — ${deptScope}` : "Information Security"}
      sub="ISO 27001 as a continual cycle. Enter any stage; asset-level work always rolls up to the enterprise risk register."
      wedges={IS_WEDGES()} onPick={setTab} viz="hud"
      stats={[{ label: "Assets", value: assets.length, sub: `${assets.filter(a => a.crit === "Critical").length} critical`, tone: "#2dd4bf" }, { label: "InfoSec risks", value: isRisks.length }, { label: "SoA implemented", value: `${SOA.filter(s => s.impl === "Implemented").length}/${SOA.length}` }, { label: "High availability", value: assets.filter(a => a.A >= 5).length, sub: "→ BCM" }]} />;
  }

  return (
    <div>
      {guardModal}
      <button onClick={() => setTab("Journey")} className="text-sm text-teal-300 font-medium flex items-center gap-1 mb-3 hover:underline"><ChevronRight size={14} className="rotate-180" /> InfoSec journey</button>
      <TabBar tabs={tabs.filter(t => t !== "Journey")} active={tab} onChange={setTab} />

      {tab === "Asset Inventory" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="text-sm text-slate-500">{assets.length} asset(s){deptScope ? ` · ${deptScope}` : ""}. Click a row to open the record with its ISO 27001 risk assessment.</div>
            <button onClick={() => setShowForm(v => !v)} className="bg-gradient-to-b from-teal-500 to-teal-700 hover:from-teal-400 hover:to-teal-600 shadow-md text-white rounded-xl px-4 py-2 text-sm font-semibold flex items-center gap-1.5 transition-colors"><Plus size={14} /> {showForm ? "Close form" : "Add asset"}</button>
          </div>

          {showForm && (
            <Card className="p-6">
              <div className="font-semibold text-slate-100 mb-1">Register information asset</div>
              <p className="text-sm text-slate-500 mb-4">ISO 27001 asset record — owners, classification and CIA drive criticality and the risk assessment. (Form modelled on SAP GRC / ServiceNow asset intake.)</p>
              <div className="grid md:grid-cols-3 gap-3">
                <div><label className="text-xs font-medium text-slate-500">Asset name</label><input value={af.name} onChange={e => setAf(f => ({ ...f, name: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-3 py-2 text-sm focus:outline-none focus:border-teal-400" placeholder="e.g. Payments Gateway" /></div>
                <div><label className="text-xs font-medium text-slate-500">Asset type</label>
                  <select value={af.type} onChange={e => setAf(f => ({ ...f, type: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-2.5 py-2 text-sm bg-slate-800">{["Application", "Database", "Server", "Endpoint", "Network Device", "Cloud Service", "Information Record", "Facility", "Supplier Service"].map(t => <option key={t}>{t}</option>)}</select></div>
                <div><label className="text-xs font-medium text-slate-500">Department</label>
                  <select value={af.dept} disabled={!!deptScope} onChange={e => setAf(f => ({ ...f, dept: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-2.5 py-2 text-sm bg-slate-800 disabled:bg-slate-700">{(deptScope ? [deptScope] : DEPTS).map(d => <option key={d}>{d}</option>)}</select></div>
                <div><label className="text-xs font-medium text-slate-500">Asset owner (accountable)</label><input value={af.owner} onChange={e => setAf(f => ({ ...f, owner: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-3 py-2 text-sm" /></div>
                <div><label className="text-xs font-medium text-slate-500">Business owner</label><input value={af.bizOwner} onChange={e => setAf(f => ({ ...f, bizOwner: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-3 py-2 text-sm" /></div>
                <div><label className="text-xs font-medium text-slate-500">Technical owner</label><input value={af.techOwner} onChange={e => setAf(f => ({ ...f, techOwner: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-3 py-2 text-sm" /></div>
                <div><label className="text-xs font-medium text-slate-500">Linked vendor</label><input value={af.vendor} onChange={e => setAf(f => ({ ...f, vendor: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-3 py-2 text-sm" /></div>
                
                <div><label className="text-xs font-medium text-slate-500">Data classification</label>
                  <select value={af.classification} onChange={e => setAf(f => ({ ...f, classification: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-2.5 py-2 text-sm bg-slate-800">{["Public", "Internal", "Confidential", "Restricted"].map(c => <option key={c}>{c}</option>)}</select></div>
              </div>
              <div className="mt-3">
                <label className="text-xs font-medium text-slate-500">Critical services / BIA processes this asset supports</label>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {BIA_ROWS.map(p => { const on = af.supports.includes(p.id); const t = rtoPriority(p.rto); return (
                    <button type="button" key={p.id} onClick={() => setAf(f => ({ ...f, supports: on ? f.supports.filter(x => x !== p.id) : [...f.supports, p.id] }))}
                      className={`text-xs rounded-full px-2.5 py-1 border transition-colors ${on ? "border-cyan-400/60 bg-cyan-500/15 text-cyan-200" : "border-white/10 text-slate-400 hover:text-slate-200"}`}>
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
                <div><label className="text-xs font-medium text-slate-500">RTO</label><input value={af.rto} onChange={e => setAf(f => ({ ...f, rto: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-3 py-2 text-sm" placeholder="e.g. 4h" /></div>
                <div><label className="text-xs font-medium text-slate-500">RPO</label><input value={af.rpo} onChange={e => setAf(f => ({ ...f, rpo: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-700 px-3 py-2 text-sm" placeholder="e.g. 1h" /></div>
              </div>
              <div className="mt-3"><label className="text-xs font-medium text-slate-500">Current controls / backup & DR notes</label><textarea value={af.controls} onChange={e => setAf(f => ({ ...f, controls: e.target.value }))} rows={2} className="mt-1 w-full rounded-xl border border-slate-700 px-3 py-2 text-sm" /></div>
              <div className="flex items-center gap-3 mt-4">
                <div className="text-xs text-slate-500 flex-1">Derived criticality: <strong className="text-slate-100">{Math.max(af.C, af.I, af.A) >= 5 ? "Critical" : Math.max(af.C, af.I, af.A) >= 4 ? "High" : "Medium"}</strong> · routes to CISO for classification approval.</div>
                <button disabled={!af.name.trim()} onClick={() => {
                  const mx = Math.max(af.C, af.I, af.A);
                  const n = Math.max(0, ...ALL_ASSETS.map(a => parseInt(a.id.replace(/\D/g, ""), 10) || 0)) + 1;
                  const na = { id: `AST-${String(n).padStart(2, "0")}`, name: af.name.trim(), type: af.type, owner: af.owner || "—", dept: af.dept, C: af.C, I: af.I, A: af.A, classification: af.classification, crit: mx >= 5 ? "Critical" : mx >= 4 ? "High" : "Medium", bia: null, erm: null, rto: af.rto || "—", rpo: af.rpo || "—", supports: af.supports };
                  saveAsset(na, na, { isNew: true, onDone: () => { setShowForm(false); setAf(f => ({ ...f, name: "", supports: [] })); } });
                }} className="bg-gradient-to-b from-teal-500 to-teal-700 hover:from-teal-400 hover:to-teal-600 shadow-md text-white rounded-xl px-5 py-2.5 text-sm font-semibold flex items-center gap-2 transition-colors disabled:opacity-40"><Send size={14} /> Register asset</button>
              </div>
            </Card>
          )}

          <Card className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-xs text-slate-400 uppercase tracking-wide">{["Asset", "Type", "Owner", "C", "I", "A", "Classification", "Criticality", "Supports (BIA)", "ERM risks", "RTO/RPO"].map(h => <th key={h} className="px-4 py-3 font-medium whitespace-nowrap">{h}</th>)}</tr></thead>
              <tbody>
                {assets.map(a => (
                  <tr key={a.id} onClick={() => openAsset(a)} className="border-t border-slate-700 hover:bg-violet-900 cursor-pointer transition-colors" title="Open asset record">
                    <td className="px-4 py-3"><div className="font-medium text-slate-100 flex items-center gap-1.5">{a.name}{(() => { const v = floorViolations(a, linkCtx); const open = v.filter(x => !x.override); return open.length ? <span title="Rated below what its links require" className="text-rose-300"><ShieldAlert size={13} /></span> : v.length ? <span title="Override logged" className="text-amber-300"><ShieldAlert size={13} /></span> : null; })()}</div><div className="text-xs font-mono text-slate-400">{a.id}</div></td>
                    <td className="px-4 py-3 text-slate-500">{a.type}</td>
                    <td className="px-4 py-3 text-slate-500 whitespace-nowrap">{a.owner}</td>
                    {[a.C, a.I, a.A].map((v, i) => <td key={i} className="px-4 py-3"><span className="w-6 h-6 rounded-md inline-flex items-center justify-center text-xs font-semibold" style={{ background: v >= 5 ? "#efb7b3" : v === 4 ? "#f3cfae" : "#f4e3b8", color: "#e2e8f0" }}>{v}</span></td>)}
                    <td className="px-4 py-3"><span className="text-xs bg-slate-700 rounded-full px-2 py-0.5 text-slate-300">{a.classification}</span></td>
                    <td className="px-4 py-3"><span className={`text-xs rounded-full px-2 py-0.5 font-medium ${a.crit === "Critical" ? "bg-rose-900 text-rose-300" : "bg-amber-900 text-amber-300"}`}>{a.crit}</span></td>
                    <td className="px-4 py-3 text-xs whitespace-nowrap">{(() => { const ps = assetProcesses(a, linkCtx); if (!ps.length) return <span className="text-slate-500">—</span>; const f = ps.reduce((x, y) => y.rto < x.rto ? y : x); const t = rtoPriority(f.rto); return <span className="text-cyan-300" title={ps.map(p => p.process).join(", ")}>{ps.length} process{ps.length > 1 ? "es" : ""} <span className="rounded-full px-1.5 py-0.5 font-semibold" style={{ color: t.c, background: t.c + "22" }}>{t.t}</span></span>; })()}</td>
                    <td className="px-4 py-3 text-xs text-teal-300 font-medium whitespace-nowrap">{assetRisks(a, linkCtx).map(r => r.id).join(", ") || "—"}</td>
                    <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">{a.rto} / {a.rpo}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="px-4 py-3 text-xs text-slate-400 border-t border-slate-700">CIA ratings are floored by the critical processes and enterprise risks each asset supports — a rating below that minimum is blocked unless a justified override is logged.</div>
          </Card>
        </div>
      )}

      {tab === "Risk Assessment" && (
        <div className="space-y-4">
          <Card className="p-5">
            <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-100 mb-1"><Sparkles size={15} className="text-violet-300" /> ISMS risk register entry — with AI assistance</div>
            <p className="text-sm text-slate-500 mb-3">Frame an information-security risk as <strong className="text-slate-200">threat exploits vulnerability of asset, compromising C/I/A</strong>. AI can reframe your draft to ISO 27001 best practice.</p>
            <IsmsRiskComposer assets={assets} />
          </Card>
          <Card className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs text-slate-400 uppercase tracking-wide">{["ID", "Asset · Threat · Vulnerability", "C/I/A", "Inherent", "Ctrl maturity", "Residual", "Annex A", "ERM link", "Continuity impact", "Treatment owner", "Target"].map(h => <th key={h} className="px-4 py-3 font-medium whitespace-nowrap">{h}</th>)}</tr></thead>
            <tbody>
              {isRisks.map(r => {
                const res = residualClass(r.inherent, r.ctrl);
                return (
                  <tr key={r.id} className="border-t border-slate-700">
                    <td className="px-4 py-3 font-mono text-xs text-slate-400">{r.id}</td>
                    <td className="px-4 py-3 max-w-sm"><div className="font-medium text-slate-100">{r.asset}</div><div className="text-xs text-slate-500">{r.threat} · {r.vuln}</div></td>
                    <td className="px-4 py-3 text-xs text-slate-300 whitespace-nowrap">{r.C}/{r.I}/{r.A}</td>
                    <td className="px-4 py-3"><Pill map={RATE_COLORS} label={inherentRating(r.inherent)} /></td>
                    <td className="px-4 py-3 text-slate-300">{r.ctrl}</td>
                    <td className="px-4 py-3"><Pill map={RES_COLORS} label={res} /></td>
                    <td className="px-4 py-3 text-xs text-violet-300 whitespace-nowrap">{r.annex}</td>
                    <td className="px-4 py-3">
                      {r.erm ? (
                        <button onClick={() => { const er = risks.find(x => x.id === r.erm); er && openRisk(er); }} className="text-xs text-teal-300 font-medium hover:underline whitespace-nowrap">{r.erm} ↗</button>
                      ) : <span className="text-xs text-slate-400">asset-level</span>}
                      <div className="text-xs text-slate-400">{r.linkType}</div>
                    </td>
                    <td className="px-4 py-3 text-xs whitespace-nowrap">{(() => { const a = ALL_ASSETS.find(x => x.name === r.asset); const ps = a ? assetProcesses(a, linkCtx).filter(p => p.critical) : []; if (!ps.length) return <span className="text-slate-500">—</span>; const f = ps.reduce((x, y) => y.rto < x.rto ? y : x); const t = rtoPriority(f.rto); return <span className="text-cyan-300" title={ps.map(p => p.process).join(", ")}>{ps.length} critical · <span style={{ color: t.c }}>{t.t} {tfLabel(f.rto)}</span></span>; })()}</td>
                    <td className="px-4 py-3 text-slate-500 whitespace-nowrap">{r.treatOwner}</td>
                    <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">{r.target}</td>
                  </tr>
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
            {[["Applicable", 5, "#34d399"], ["Partially applicable", 1, "#fbbf24"], ["Implemented", 3, "#2dd4bf"], ["Evidence expired", 1, "#f87171"]].map(([l, v, c]) => (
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
                  <td className="px-4 py-3">{s.risks.map(r => <span key={r} className="text-xs bg-slate-700 rounded-full px-2 py-0.5 mr-1 text-slate-300">{r}</span>)}</td>
                  <td className="px-4 py-3"><span className={`text-xs rounded-full px-2 py-0.5 font-medium ${s.evidence === "Current" ? "bg-emerald-900 text-emerald-300" : s.evidence === "Expired" ? "bg-rose-900 text-rose-300" : "bg-slate-700 text-slate-500"}`}>{s.evidence}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="px-4 py-3 text-xs text-slate-400 border-t border-slate-700">SoA changes route through CISO → GRC Owner approval with full version history.</div>
        </Card>
      )}

      {tab === "Two-Layer Model" && (
        <div className="grid lg:grid-cols-3 gap-4">
          <Card className="p-6 lg:col-span-2">
            <div className="font-semibold text-slate-100 mb-3">How InfoSec connects to the enterprise register</div>
            <div className="space-y-3">
              {[
                { t: "1 · Direct ERM risk", d: "A cyber risk significant at enterprise level sits directly in the master register.", ex: "ERM-001 — Critical digital services disruption from cyber compromise", color: "#2dd4bf" },
                { t: "2 · Child InfoSec risk", d: "Asset-level risks (asset × threat × vulnerability × CIA) link under the broader ERM parent. Their residuals aggregate upward.", ex: "IS-01, IS-02, IS-03 → children of ERM-001", color: "#3b82c4" },
                { t: "3 · Control / asset link", d: "An ERM risk's controls or dependencies attach to information assets, while detailed assessment stays in the InfoSec module.", ex: "ERM-007 vendor risk ↔ CRM System asset ↔ IS-04", color: "#a16207" },
              ].map(m => (
                <div key={m.t} className="rounded-xl border border-slate-700 p-4">
                  <div className="text-sm font-semibold" style={{ color: m.color }}>{m.t}</div>
                  <p className="text-sm text-slate-300 mt-1">{m.d}</p>
                  <div className="text-xs text-slate-400 mt-1.5 font-mono">{m.ex}</div>
                </div>
              ))}
            </div>
          </Card>
          <Card className="p-6">
            <div className="font-semibold text-slate-100 text-sm mb-3">Why two layers</div>
            <p className="text-sm text-slate-300">Executives see one risk universe with InfoSec exposure expressed in business terms. Specialists keep the granularity ISO 27001 demands — asset, threat, vulnerability, CIA — without flooding the enterprise register with hundreds of technical entries. The link is bidirectional: a child's residual deterioration alerts the parent's risk owner; a parent's appetite breach cascades review tasks to the children.</p>
          </Card>
        </div>
      )}
    </div>
  );
};
