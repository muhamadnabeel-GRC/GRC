// @ts-nocheck
import { useState } from "react";
import { Activity, Database, Network, Shield, Wrench, Zap } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Pill } from "@/components/ui/Pill";
import { SectionTitle } from "@/components/ui/SectionTitle";
import { ACTIONS, INCIDENTS } from "@/data/actions";
import { ASSETS } from "@/data/assets";
import { BIA_FULL } from "@/data/bia";
import { KRIS, RISK_CONTROLS } from "@/data/risks";
import { inherentRating, residualClass } from "@/lib/methodology";
import { RATE_COLORS } from "@/styles/theme";

/* ════════════════════ RELATIONSHIP GRAPH — the connected GRC fabric ════════════════════ */
export const RelationshipGraph = ({ risks, openRisk, openAsset, navigate }) => {
  const [selId, setSelId] = useState(risks[0]?.id || null);
  const enriched = risks.map(r => ({ ...r, res: residualClass(r.L + r.I, r.ctrl), rating: inherentRating(r.L + r.I) }));
  const r = enriched.find(x => x.id === selId) || enriched[0];
  if (!r) return null;
  const ctrls = RISK_CONTROLS[r.id] || [];
  const assets = (r.links?.assetIds || []).map(id => ASSETS.find(a => a.id === id)).filter(Boolean);
  const actions = ACTIONS.filter(a => a.risk === r.id);
  const kris = KRIS.filter(k => k.risk === r.id);
  const bia = r.links?.bia ? BIA_FULL.find(b => b.id === r.links.bia || b.id.startsWith(r.links.bia)) : null;
  const incidents = INCIDENTS ? INCIDENTS.filter(x => (x.risk === r.id)) : [];

  const W = 760, H = 460, cx = W / 2, cy = H / 2;
  const node = (x, y, color, label, sub, onClick, icon) => ({ x, y, color, label, sub, onClick, icon });
  // satellite groups around the central risk
  const groups = [
    { title: "Controls", color: "#34d399", icon: Shield, angle: 200, items: ctrls.map(c => ({ label: c.n, sub: `rating ${c.rating}`, onClick: () => navigate({ module: "Enterprise Risk", tab: "Controls & Reassessment" }) })) },
    { title: "Assets", color: "#22d3ee", icon: Database, angle: 320, items: assets.map(a => ({ label: a.name, sub: a.crit, onClick: () => openAsset(a) })) },
    { title: "BIA / Continuity", color: "#2dd4bf", icon: Activity, angle: 90, items: bia ? [{ label: bia.id, sub: bia.control.department, onClick: () => navigate({ module: "Business Continuity", tab: "Business Impact Analysis" }) }] : [] },
    { title: "Corrective actions", color: "#fb923c", icon: Wrench, angle: 20, items: actions.map(a => ({ label: a.id, sub: a.status, onClick: () => navigate({ module: "Corrective Actions" }) })) },
    { title: "KRIs", color: "#b02a26", icon: Zap, angle: 160, items: kris.map(k => ({ label: k.name, sub: k.status, onClick: () => navigate({ module: "Enterprise Risk", tab: "KRI Monitoring" }) })) },
  ].filter(g => g.items.length);

  const R = 168;
  return (
    <div>
      <SectionTitle icon={Network} title="Relationship Graph" sub="Nothing in the platform stands alone. Pick a risk to see its living web — the controls that reduce it, the assets and processes it threatens, the KRIs that watch it, and the actions that treat it. Click any node to open it." />
      <div className="grid lg:grid-cols-4 gap-4">
        <Card className="p-3 lg:col-span-1 max-h-[520px] overflow-y-auto">
          <div className="text-xs font-semibold text-slate-500 uppercase tracking-wide px-2 py-1.5">Select a risk</div>
          {enriched.map(x => (
            <button key={x.id} onClick={() => setSelId(x.id)} className={`w-full text-left rounded-xl px-3 py-2 mb-1 transition-colors ${x.id === r.id ? "bg-teal-900 border border-teal-700" : "hover:bg-slate-700 border border-transparent"}`}>
              <div className="flex items-center gap-2"><span className="font-mono text-xs text-slate-400">{x.id}</span><Pill map={RATE_COLORS} label={x.rating} /></div>
              <div className="text-sm text-slate-200 truncate mt-0.5">{x.title}</div>
            </button>
          ))}
        </Card>

        <Card className="p-4 lg:col-span-3">
          <div className="overflow-x-auto">
            <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ minWidth: 560 }}>
              {/* edges */}
              {groups.map((g, gi) => {
                const a = (g.angle - 90) * Math.PI / 180;
                const gx = cx + R * Math.cos(a), gy = cy + R * Math.sin(a);
                return <line key={"e" + gi} x1={cx} y1={cy} x2={gx} y2={gy} stroke={g.color} strokeWidth="1.5" opacity="0.35" />;
              })}
              {/* central risk */}
              <g style={{ cursor: "pointer" }} onClick={() => openRisk(r)}>
                <circle cx={cx} cy={cy} r="62" fill={RATE_COLORS[r.rating].bg} stroke={RATE_COLORS[r.rating].text} strokeWidth="2" />
                <text x={cx} y={cy - 16} textAnchor="middle" fontSize="11" fontWeight="700" fill={RATE_COLORS[r.rating].text}>{r.id}</text>
                {r.title.length > 22 ? (<>
                  <text x={cx} y={cy + 1} textAnchor="middle" fontSize="9.5" fill="#cbd5e1">{r.title.slice(0, 20)}</text>
                  <text x={cx} y={cy + 13} textAnchor="middle" fontSize="9.5" fill="#cbd5e1">{r.title.slice(20, 40)}</text>
                </>) : <text x={cx} y={cy + 2} textAnchor="middle" fontSize="10" fill="#cbd5e1">{r.title}</text>}
                <text x={cx} y={cy + 30} textAnchor="middle" fontSize="9" fontWeight="600" fill={RATE_COLORS[r.rating].text}>{r.res}</text>
              </g>
              {/* satellite group nodes */}
              {groups.map((g, gi) => {
                const a = (g.angle - 90) * Math.PI / 180;
                const gx = cx + R * Math.cos(a), gy = cy + R * Math.sin(a);
                return (
                  <g key={"n" + gi}>
                    <circle cx={gx} cy={gy} r="30" fill="#fff" stroke={g.color} strokeWidth="2" />
                    <text x={gx} y={gy - 2} textAnchor="middle" fontSize="15" fontWeight="700" fill={g.color}>{g.items.length}</text>
                    <text x={gx} y={gy + 11} textAnchor="middle" fontSize="7.5" fill="#94a3b8">{g.title.split(" ")[0]}</text>
                  </g>
                );
              })}
            </svg>
          </div>
          {/* legend / detail chips */}
          <div className="grid sm:grid-cols-2 gap-3 mt-3">
            {groups.map((g, gi) => (
              <div key={gi} className="rounded-xl border border-slate-700 p-3">
                <div className="flex items-center gap-1.5 mb-2"><g.icon size={14} style={{ color: g.color }} /><span className="text-sm font-semibold text-slate-200">{g.title}</span><span className="text-xs text-slate-400">({g.items.length})</span></div>
                <div className="space-y-1">
                  {g.items.slice(0, 4).map((it, ii) => (
                    <button key={ii} onClick={it.onClick} className="w-full text-left flex items-center justify-between rounded-lg px-2 py-1.5 hover:bg-slate-700 transition-colors group">
                      <span className="text-xs text-slate-200 truncate group-hover:text-teal-300">{it.label}</span>
                      <span className="text-xs text-slate-400 flex-shrink-0 ml-2">{it.sub}</span>
                    </button>
                  ))}
                  {g.items.length > 4 && <div className="text-xs text-slate-400 px-2">+{g.items.length - 4} more</div>}
                </div>
              </div>
            ))}
          </div>
          {groups.length === 0 && <div className="text-sm text-slate-400 text-center py-6">This risk has no linked controls, assets, actions or KRIs yet.</div>}
        </Card>
      </div>
    </div>
  );
};
