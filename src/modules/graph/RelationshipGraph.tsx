"use client";
import { isOverdue } from "@/lib/actions";
import { useMemo, useState } from "react";
import { Network, Search } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Pill } from "@/components/ui/Pill";
import { SectionTitle } from "@/components/ui/SectionTitle";
import { TierBadge } from "@/components/ui/TierBadge";
import { floorViolations, riskLinkage } from "@/lib/linkage";
import { controlQuality, rtoPriority, tfLabel } from "@/lib/methodology";
import { useLinkageContext } from "@/store/useLinkage";
import { RES_COLORS, SYSTEM_COLORS } from "@/styles/theme";
import type { Asset, Risk } from "@/types/domain";

interface RelationshipGraphProps {
  risks: Risk[];
  openRisk: (r: Risk) => void;
  openAsset: (a: Asset) => void;
  navigate: (to: { module: string; tab?: string }) => void;
  /** The risk to show first. */
  startId?: string | null;
  /** Shown inside another page (the Integrated Risk dashboard): no page heading of its own. */
  embedded?: boolean;
}

type Kind = "control" | "kri" | "action" | "incident" | "asset" | "process" | "plan" | "gap";

const KIND: Record<Kind, { color: string; name: string }> = {
  control: { color: "#368567", name: "Control" },
  kri: { color: "#b17c39", name: "Indicator (KRI)" },
  action: { color: "#c66b42", name: "Action" },
  incident: { color: "#b1557c", name: "Incident" },
  asset: { color: "#86495f", name: "Information asset" },
  process: { color: "#2c6d81", name: "Critical process" },
  plan: { color: "#375aa5", name: "Continuity plan" },
  gap: { color: "#a2433e", name: "Gap" },
};

interface GNode {
  id: string;
  kind: Kind;
  label: string;
  sub: string;
  /** anchor point: right-middle for nodes left of the risk, left-middle for nodes on the right */
  x: number;
  y: number;
  w: number;
  left: boolean;
  warn?: boolean;
  faded?: boolean;
  onClick?: () => void;
}
interface GEdge {
  id: string;
  from: string;
  to: string;
  d: string;
  color: string;
  dashed?: boolean;
}

const W = 1412;
const H = 710;
const CX = 510;
/** Height the columns of items may spread over. */
const SPAN = 530;
/** Each management system's area is named along the very top. */
const ZONE_HEAD = 46;
/** The column headings sit in a strip under that; everything else is centred in the space below it. */
const HEAD_Y = 4 + ZONE_HEAD;
const HEAD_H = 48;
const CY = HEAD_Y + HEAD_H + 18 + (SPAN + 40) / 2;
const ORB = 62;
const NODE_H = 40;
const RING = { left: 262, asset: 192, process: 464, plan: 714 };
const RISK_HEAD_W = 224;
const FONT = "'Google Sans', system-ui, sans-serif";
const RISK = "risk";
/**
 * The four columns as lanes: [left edge, width]. Each is wide enough for the widest
 * item its column can hold, so a heading and the items under it always line up.
 */
const LANE = {
  defence: [8, 308],
  asset: [CX + RING.asset - 40, 248],
  process: [CX + RING.process - 46, 246],
  plan: [CX + RING.plan - 44, 226],
} as const;
/**
 * The management system each column belongs to, drawn as an outlined area around it.
 * This is the integration in one picture: a risk is owned in risk management, lands on
 * assets kept by information security, and stops processes that business continuity recovers.
 */
const ZONES = [
  { id: "erm", short: "ERM", name: "Enterprise risk management", standard: "ISO 31000", x0: 3, x1: CX + RISK_HEAD_W / 2 + 8 },
  { id: "isms", short: "ISMS", name: "Information security", standard: "ISO/IEC 27001", x0: LANE.asset[0] - 5, x1: LANE.asset[0] + LANE.asset[1] + 5 },
  { id: "bcms", short: "BCMS", name: "Business continuity", standard: "ISO 22301 · NCEMA 7000", x0: LANE.process[0] - 5, x1: LANE.plan[0] + LANE.plan[1] + 3 },
] as const;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const nodeW = (label: string, sub: string, max: number) => Math.min(max, Math.max(118, Math.round(Math.max(label.length * 6.9, sub.length * 5.6) + 34)));

/**
 * Spread `n` items down a gently curved column beside the risk. The column bows
 * towards the risk at its ends, so the rings read as ripples spreading outwards.
 */
const arc = (n: number, r: number, bulge: number, step: number, left: boolean): [number, number][] => {
  const gap = n > 1 ? Math.min(step, SPAN / (n - 1)) : 0;
  return Array.from({ length: n }, (_, k) => {
    const dy = (k - (n - 1) / 2) * gap;
    const t = dy / (SPAN / 2);
    return [CX + (left ? -1 : 1) * (r - bulge * t * t), CY + dy];
  });
};
const curve = (x1: number, y1: number, x2: number, y2: number) => {
  const dx = (x2 - x1) * 0.5;
  return `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
};
/** Point on the risk orb facing (x, y). */
const orbEdge = (x: number, y: number): [number, number] => {
  const a = Math.atan2(y - CY, x - CX);
  return [CX + (ORB + 6) * Math.cos(a), CY + (ORB + 6) * Math.sin(a)];
};

/* ════════════════════ RELATIONSHIP GRAPH — one risk, its defences and its blast radius ════════════════════ */
export const RelationshipGraph = ({ risks, openRisk, openAsset, navigate, startId, embedded }: RelationshipGraphProps) => {
  const ctx = useLinkageContext(risks);
  const [selId, setSelId] = useState<string | null>(startId ?? risks[0]?.id ?? null);
  const [hover, setHover] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const risk = risks.find((r) => r.id === selId) ?? risks[0];

  const graph = useMemo(() => {
    if (!risk) return null;
    const l = riskLinkage(risk, ctx);
    const nodes: GNode[] = [];
    const edges: GEdge[] = [];

    /* ── left: what keeps the risk in check ── */
    const defences: Omit<GNode, "x" | "y" | "w" | "left">[] = [
      ...l.controls.map((c) => ({
        id: `c:${c.ref}`,
        kind: "control" as const,
        label: clip(c.name, 30),
        sub: `Control · ${controlQuality(c.rating)}`,
        warn: c.rating >= 7,
        onClick: () => navigate({ module: "Enterprise Risk", tab: "Controls & Reassessment" }),
      })),
      ...l.kris.map((k) => ({
        id: `k:${k.name}`,
        kind: "kri" as const,
        label: clip(k.name, 30),
        sub: `Indicator · ${k.status}`,
        warn: k.status === "Red",
        onClick: () => navigate({ module: "Enterprise Risk", tab: "KRI Monitoring" }),
      })),
      ...l.actions.slice(0, 4).map((a) => ({
        id: `a:${a.id}`,
        kind: "action" as const,
        label: clip(a.desc, 30),
        sub: `Action ${a.id} · ${isOverdue(a, new Date().toISOString().slice(0, 10)) ? "Overdue" : a.status}`,
        warn: isOverdue(a, new Date().toISOString().slice(0, 10)),
        onClick: () => navigate({ module: "Corrective Actions" }),
      })),
      ...l.incidents.slice(0, 3).map((i) => ({
        id: `i:${i.id}`,
        kind: "incident" as const,
        label: clip(i.title, 30),
        sub: `Incident · ${i.status}`,
        onClick: () => navigate({ module: "Incidents & Issues" }),
      })),
    ];
    arc(defences.length, RING.left, 60, 62, true).forEach(([x, y], k) => {
      const n = defences[k];
      nodes.push({ ...n, x, y, w: nodeW(n.label, n.sub, 232), left: true });
      const [ox, oy] = orbEdge(x, y);
      edges.push({ id: `${n.id}>risk`, from: n.id, to: RISK, d: curve(x, y, ox, oy), color: KIND[n.kind].color });
    });

    /* ── right: assets → processes → plans ── */
    const assets = l.assets.slice(0, 6);
    arc(assets.length, RING.asset, 30, 92, false).forEach(([x, y], k) => {
      const a = assets[k];
      const label = clip(a.name, 26);
      const sub = `${a.crit} · recovers in ${a.rto}`;
      const id = `as:${a.id}`;
      nodes.push({ id, kind: "asset", label, sub, x, y, w: nodeW(label, sub, 206), left: false, warn: floorViolations(a, ctx).some((v) => !v.override), onClick: () => openAsset(a) });
      const [ox, oy] = orbEdge(x, y);
      edges.push({ id: `risk>${id}`, from: RISK, to: id, d: curve(ox, oy, x, y), color: KIND.asset.color });
    });

    // Order processes by the asset they hang off, so lines cross as little as possible.
    const rank = (via: string[]) => {
      const idx = via.map((v) => assets.findIndex((a) => a.name === v)).filter((i) => i >= 0);
      return idx.length ? idx.reduce((s, i) => s + i, 0) / idx.length : assets.length;
    };
    const procs = l.processes.slice().sort((a, b) => rank(a.via) - rank(b.via) || a.rto - b.rto).slice(0, 8);
    arc(procs.length, RING.process, 40, 66, false).forEach(([x, y], k) => {
      const p = procs[k];
      const label = clip(p.process, 24);
      const sub = `${p.critical ? "Critical" : "Non-critical"} · back within ${tfLabel(p.rto)}`;
      const id = `p:${p.id}`;
      nodes.push({ id, kind: "process", label, sub, x, y, w: nodeW(label, sub, 196), left: false, faded: !p.critical, onClick: () => navigate({ module: "Business Continuity", tab: "Critical Processes" }) });
      const parents = nodes.filter((n) => n.kind === "asset" && p.via.some((v) => clip(v, 26) === n.label));
      if (parents.length) parents.forEach((a) => edges.push({ id: `${a.id}>${id}`, from: a.id, to: id, d: curve(a.x + a.w, a.y, x, y), color: KIND.process.color }));
      else {
        const [ox, oy] = orbEdge(x, y);
        edges.push({ id: `risk>${id}`, from: RISK, to: id, d: curve(ox, oy, x, y), color: KIND.process.color });
      }
    });

    const ends: { id: string; kind: "plan" | "gap"; label: string; sub: string; from: string[]; warn?: boolean }[] = [];
    l.bcps.forEach((b) =>
      ends.push({
        id: `b:${b.id}`,
        kind: "plan",
        label: clip(b.process, 22),
        sub: `${b.id} · ${b.lastTest ? `tested ${b.lastTest}` : "never tested"}`,
        from: procs.filter((p) => (b.covers || []).includes(p.id)).map((p) => `p:${p.id}`),
        warn: !b.lastTest,
      }),
    );
    procs
      .filter((p) => p.critical && !l.bcps.some((b) => (b.covers || []).includes(p.id)))
      .forEach((p) => ends.push({ id: `g:${p.id}`, kind: "gap", label: "No continuity plan", sub: clip(p.process, 26), from: [`p:${p.id}`] }));
    const yOf = (ids: string[]) => {
      const ys = ids.map((i) => nodes.find((n) => n.id === i)?.y ?? CY);
      return ys.length ? ys.reduce((a, b) => a + b, 0) / ys.length : CY;
    };
    ends.sort((a, b) => yOf(a.from) - yOf(b.from));
    const shown = ends.slice(0, 9);
    arc(shown.length, RING.plan, 40, 60, false).forEach(([x, y], k) => {
      const e = shown[k];
      nodes.push({ id: e.id, kind: e.kind, label: e.label, sub: e.sub, x, y, w: nodeW(e.label, e.sub, 176), left: false, warn: e.warn, onClick: () => navigate({ module: "Business Continuity", tab: "Business Continuity Plans" }) });
      e.from.forEach((pid) => {
        const p = nodes.find((n) => n.id === pid);
        if (p) edges.push({ id: `${pid}>${e.id}`, from: pid, to: e.id, d: curve(p.x + p.w, p.y, x, y), color: KIND[e.kind].color, dashed: e.kind === "gap" });
      });
    });

    return { l, nodes, edges };
  }, [risk, ctx, navigate, openAsset]);

  /* ── hover: light up everything upstream and downstream of the hovered node ── */
  const lit = useMemo(() => {
    if (!hover || !graph) return null;
    const set = new Set<string>([hover]);
    const walk = (start: string, dir: "from" | "to") => {
      const other = dir === "from" ? "to" : "from";
      const queue = [start];
      while (queue.length) {
        const cur = queue.pop()!;
        // Stop at the risk itself unless that is where we started, or everything would light up.
        if (cur === RISK && start !== RISK) continue;
        graph.edges.filter((e) => e[dir] === cur).forEach((e) => {
          if (!set.has(e[other])) {
            set.add(e[other]);
            queue.push(e[other]);
          }
        });
      }
    };
    walk(hover, "from");
    walk(hover, "to");
    return set;
  }, [hover, graph]);

  if (!risk || !graph) return null;
  const { l, nodes, edges } = graph;
  const res = l.residual;
  const accent = RES_COLORS[res].text;
  const fastest = l.criticalProcesses[0];
  const list = risks.filter((r) => !q.trim() || `${r.id} ${r.title} ${r.dept}`.toLowerCase().includes(q.trim().toLowerCase()));
  const isLit = (id: string) => !lit || lit.has(id);
  const step = (d: number) => {
    const pool = list.length ? list : risks;
    const i = pool.findIndex((x) => x.id === risk.id);
    setSelId(pool[(i + d + pool.length) % pool.length].id);
  };
  const count = (k: Kind) => nodes.filter((n) => n.kind === k).length;
  const shownOf = (shown: number, total: number, one: string, many: string, tail: string) =>
    shown < total ? `${shown} of ${total} ${many} shown` : `${plural(shown, one, many)}${tail}`;
  const defenceParts = [
    count("control") && plural(count("control"), "control"),
    count("kri") && plural(count("kri"), "indicator"),
    count("action") && plural(count("action"), "action"),
    count("incident") && plural(count("incident"), "incident"),
  ].filter(Boolean);
  const criticalShown = nodes.filter((n) => n.kind === "process" && !n.faded).length;
  /** One heading per column, drawn as the cap of its lane. */
  const lanes: { key: string; title: string; sub: string; x: number; w: number; color: string; empty: string | null }[] = [
    { key: "defence", title: "What keeps it in check", sub: defenceParts.join(" · ") || "Nothing linked yet", x: LANE.defence[0], w: LANE.defence[1], color: KIND.control.color, empty: defenceParts.length ? null : "No controls, indicators or actions are linked to this risk yet" },
    { key: "asset", title: "Assets it hits", sub: count("asset") ? shownOf(count("asset"), l.assets.length, "asset", "assets", " affected") : "None linked", x: LANE.asset[0], w: LANE.asset[1], color: KIND.asset.color, empty: count("asset") ? null : "No information assets are linked" },
    { key: "process", title: "Processes that stop", sub: count("process") ? `${shownOf(count("process"), l.processes.length, "process", "processes", "")} · ${criticalShown} critical` : "None linked", x: LANE.process[0], w: LANE.process[1], color: KIND.process.color, empty: count("process") ? null : "No processes depend on these assets" },
    { key: "plan", title: "How we recover", sub: count("plan") || count("gap") ? [count("plan") && plural(count("plan"), "continuity plan"), count("gap") && `${count("gap")} without a plan`].filter(Boolean).join(" · ") : "None linked", x: LANE.plan[0], w: LANE.plan[1], color: KIND.plan.color, empty: count("plan") || count("gap") ? null : "No continuity plans are involved" },
  ];
  const headMid = HEAD_Y + HEAD_H / 2;
  const kindsShown = (Object.keys(KIND) as Kind[]).filter((k) => nodes.some((n) => n.kind === k));

  return (
    <div>
      {!embedded && <SectionTitle icon={Network} title="Relationship Graph" sub="Pick a risk to see what keeps it in check and how far it would reach if it happened. Hover any item to trace its path; click to open it." />}
      <div>
        <Card className="p-4">
          <div className="flex flex-wrap items-center gap-2 mb-3 pb-3 border-b border-line">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Risk</span>
            <label className="flex items-center gap-2 rounded-xl glass-field field-shell px-2.5 py-1.5 w-44">
              <Search size={13} className="text-slate-500" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter" className="bg-transparent text-sm text-slate-200 placeholder:text-slate-500 focus:outline-none w-full" />
            </label>
            <select value={risk.id} onChange={(e) => setSelId(e.target.value)} className="glass-field rounded-xl px-2.5 py-1.5 text-sm flex-1 min-w-0 max-w-xl" aria-label="Choose a risk">
              {([1, 2] as const).map((t) => (
                <optgroup key={t} label={t === 1 ? "Tier 1 · Organizational" : "Tier 2 · Departmental"}>
                  {(list.some((x) => x.id === risk.id) ? list : [risk, ...list])
                    .filter((x) => x.tier === t)
                    .map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.id} · {x.title}
                      </option>
                    ))}
                </optgroup>
              ))}
            </select>
            <button onClick={() => step(-1)} className="glass-field rounded-xl px-2.5 py-1.5 text-sm text-slate-300 hover:text-teal-200" aria-label="Previous risk">
              ‹
            </button>
            <button onClick={() => step(1)} className="glass-field rounded-xl px-2.5 py-1.5 text-sm text-slate-300 hover:text-teal-200" aria-label="Next risk">
              ›
            </button>
          </div>
          <div className="flex flex-wrap items-start gap-x-3 gap-y-2 mb-1">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-mono text-xs text-slate-500">{risk.id}</span>
                <TierBadge tier={risk.tier} />
                <Pill map={RES_COLORS} label={res} />
              </div>
              <div className="text-base font-semibold text-slate-100 mt-1">{risk.title}</div>
              <div className="text-xs text-slate-400 mt-0.5">
                {fastest
                  ? `If this happens, ${l.criticalProcesses.length} critical process${l.criticalProcesses.length > 1 ? "es" : ""} could stop. The most urgent must be back within ${tfLabel(fastest.rto)} (${rtoPriority(fastest.rto)?.t}).`
                  : "This risk is not linked to any critical process yet."}
              </div>
            </div>
            <button onClick={() => openRisk(risk)} className="text-xs font-semibold rounded-lg px-3 py-1.5 text-teal-200 border border-teal-500/40 hover:bg-teal-500/10 whitespace-nowrap">
              Open risk
            </button>
          </div>

          <div className="overflow-x-auto">
            <svg viewBox={`0 0 ${W} ${H}`} className="w-full select-none" style={{ minWidth: 980 }} onMouseLeave={() => setHover(null)} role="img" aria-label={`Relationship graph for ${risk.id}, across enterprise risk management, information security and business continuity`}>
              <defs>
                <radialGradient id="rgOrb" cx="42%" cy="36%" r="72%">
                  <stop offset="0%" stopColor={accent} stopOpacity="0.72" />
                  <stop offset="60%" stopColor={accent} stopOpacity="0.9" />
                  <stop offset="100%" stopColor={accent} stopOpacity="1" />
                </radialGradient>
                <radialGradient id="rgHalo" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor={accent} stopOpacity="0.16" />
                  <stop offset="100%" stopColor={accent} stopOpacity="0" />
                </radialGradient>
                {ZONES.map((z) => (
                  <linearGradient key={z.id} id={`rgZone-${z.id}`} x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0" stopColor={SYSTEM_COLORS[z.id].from} />
                    <stop offset="1" stopColor={SYSTEM_COLORS[z.id].to} />
                  </linearGradient>
                ))}
                <filter id="rgGlow" x="-80%" y="-80%" width="260%" height="260%">
                  <feGaussianBlur stdDeviation="4" result="b" />
                  <feMerge>
                    <feMergeNode in="b" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              </defs>

              {/* the three management systems: each column sits inside the area of the system that owns it */}
              {ZONES.map((z) => {
                const c = SYSTEM_COLORS[z.id];
                const chipW = z.short.length * 8 + 20;
                return (
                  <g key={z.id} data-rg-zone={z.id}>
                    <title>{`${z.name} (${z.short}) · ${z.standard}`}</title>
                    <rect x={z.x0} y={2} width={z.x1 - z.x0} height={H - 4} rx={20} fill={c.to} fillOpacity="0.055" stroke={c.to} strokeOpacity="0.42" strokeWidth="1.3" />
                    <rect x={z.x0 + 10} y={12} width={chipW} height={24} rx={12} fill={`url(#rgZone-${z.id})`} />
                    <text x={z.x0 + 10 + chipW / 2} y={28.5} textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#ffffff" letterSpacing="0.4" style={{ fontFamily: FONT }}>
                      {z.short}
                    </text>
                    <text x={z.x0 + chipW + 20} y={22} fontSize="13" fontWeight="700" fill={c.ink} style={{ fontFamily: FONT }}>
                      {z.name}
                    </text>
                    <text x={z.x0 + chipW + 20} y={37} fontSize="10.5" fill="#68728a" style={{ fontFamily: FONT }}>
                      {z.standard}
                    </text>
                  </g>
                );
              })}
              {/* lanes: one soft column per heading, so every item sits under the heading it belongs to */}
              <circle cx={CX} cy={CY} r={190} fill="url(#rgHalo)" />
              {lanes.map((ln) => (
                <g key={ln.key}>
                  <rect x={ln.x} y={HEAD_Y + HEAD_H + 6} width={ln.w} height={H - HEAD_Y - HEAD_H - 13} rx={16} fill="rgba(255,255,255,0.5)" />
                  <rect x={ln.x} y={HEAD_Y} width={ln.w} height={HEAD_H} rx={13} fill="rgba(255,255,255,0.85)" stroke="rgba(44, 46, 58,0.12)" strokeWidth="1" />
                  <rect x={ln.x + 10} y={HEAD_Y + 11} width={4} height={HEAD_H - 22} rx={2} fill={ln.color} />
                  <text x={ln.x + 24} y={HEAD_Y + 20} fontSize="13.5" fontWeight="700" fill="#26315c" style={{ fontFamily: FONT }}>
                    {ln.title}
                  </text>
                  <text x={ln.x + 24} y={HEAD_Y + 36} fontSize="11" fill="#68728a" style={{ fontFamily: FONT }}>
                    {ln.sub}
                  </text>
                  {ln.empty && (
                    <foreignObject x={ln.x + 16} y={CY - 30} width={ln.w - 32} height={60} style={{ pointerEvents: "none" }}>
                      <div style={{ height: "100%", display: "flex", alignItems: "center", justifyContent: "center", textAlign: "center", fontFamily: FONT, fontSize: 12, lineHeight: 1.35, color: "#8a93a8" }}>{ln.empty}</div>
                    </foreignObject>
                  )}
                </g>
              ))}
              {/* the risk has its own heading, between what holds it back and what it would reach */}
              <rect x={CX - RISK_HEAD_W / 2} y={HEAD_Y} width={RISK_HEAD_W} height={HEAD_H} rx={13} fill="rgba(255,255,255,0.85)" stroke={accent} strokeOpacity="0.45" strokeWidth="1" />
              <rect x={CX - RISK_HEAD_W / 2 + 10} y={HEAD_Y + 11} width={4} height={HEAD_H - 22} rx={2} fill={accent} />
              <text x={CX - RISK_HEAD_W / 2 + 24} y={HEAD_Y + 20} fontSize="13.5" fontWeight="700" fill="#26315c" style={{ fontFamily: FONT }}>
                The risk
              </text>
              <text x={CX - RISK_HEAD_W / 2 + 24} y={HEAD_Y + 36} fontSize="11" fill="#68728a" style={{ fontFamily: FONT }}>
                {risk.id} · {res}
              </text>
              {/* arrows between the headings: read the graph left to right */}
              {([
                [LANE.defence[0] + LANE.defence[1], CX - RISK_HEAD_W / 2],
                [CX + RISK_HEAD_W / 2, LANE.asset[0]],
              ] as const).map(([a, b]) => (
                <g key={a} stroke="#9aa3b8" strokeWidth="1.4" fill="none" strokeLinecap="round" strokeLinejoin="round">
                  <path d={`M ${a + 10} ${headMid} H ${b - 12}`} strokeDasharray="2 5" />
                  <path d={`M ${b - 16} ${headMid - 4.5} l 5 4.5 l -5 4.5`} />
                </g>
              ))}
              {[LANE.process[0], LANE.plan[0]].map((x) => (
                <g key={x}>
                  <circle cx={x - 3} cy={headMid} r={9} fill="#ffffff" stroke="rgba(44, 46, 58,0.16)" strokeWidth="1" />
                  <path d={`M ${x - 5} ${headMid - 4} l 4 4 l -4 4`} stroke="#7c869c" strokeWidth="1.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
                </g>
              ))}

              {/* links: a faint line, a stream of moving dashes and one travelling spark */}
              {edges.map((e, i) => {
                const on = isLit(e.from) && isLit(e.to);
                return (
                  <g key={e.id} opacity={on ? 1 : 0.2} style={{ transition: "opacity .25s" }}>
                    <path d={e.d} fill="none" stroke={e.color} strokeWidth="1.3" opacity="0.28" strokeDasharray={e.dashed ? "5 5" : undefined} />
                    <path d={e.d} fill="none" stroke={e.color} strokeWidth={lit && on ? 2.6 : 2} strokeLinecap="round" strokeDasharray="1 15" className="rg-flow" style={{ animationDuration: `${lit && on ? 0.7 : 1.5}s` }} />
                    <circle r="3" fill={e.color} filter="url(#rgGlow)" className="rg-spark">
                      <animateMotion dur={`${2.6 + (i % 5) * 0.45}s`} begin={`${(i % 7) * 0.35}s`} repeatCount="indefinite" path={e.d} />
                    </circle>
                  </g>
                );
              })}

              {/* the risk */}
              <g onClick={() => openRisk(risk)} onMouseEnter={() => setHover(RISK)} style={{ cursor: "pointer" }}>
                <circle cx={CX} cy={CY} r={ORB} fill="none" stroke={accent} strokeWidth="1.5" className="rg-pulse" style={{ transformOrigin: `${CX}px ${CY}px` }} />
                <circle cx={CX} cy={CY} r={ORB + 12} fill="none" stroke={accent} strokeOpacity="0.5" strokeWidth="1.2" strokeDasharray="3 9" className="rg-spin" style={{ transformOrigin: `${CX}px ${CY}px` }} />
                <circle cx={CX} cy={CY} r={ORB} fill="url(#rgOrb)" stroke={accent} strokeWidth="2" filter="url(#rgGlow)" />
                <text x={CX} y={CY - 8} textAnchor="middle" fontSize="17" fontWeight="800" fill="#ffffff" style={{ fontFamily: FONT }}>
                  {risk.id}
                </text>
                <text x={CX} y={CY + 12} textAnchor="middle" fontSize="10.5" fontWeight="600" fill="#ffffff" fillOpacity="0.9" style={{ fontFamily: FONT }}>
                  {res}
                </text>
              </g>

              {/* items */}
              {nodes.map((n) => {
                const c = KIND[n.kind].color;
                const x = n.left ? n.x - n.w : n.x;
                const y = n.y - NODE_H / 2;
                const on = isLit(n.id);
                return (
                  <g
                    key={n.id}
                    role="button"
                    tabIndex={0}
                    aria-label={`${KIND[n.kind].name}: ${n.label}. ${n.sub}`}
                    onClick={n.onClick}
                    onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && n.onClick?.()}
                    onMouseEnter={() => setHover(n.id)}
                    onFocus={() => setHover(n.id)}
                    onBlur={() => setHover(null)}
                    className="rg-node"
                    opacity={on ? (n.faded && !lit ? 0.7 : 1) : 0.32}
                    style={{ cursor: "pointer", transition: "opacity .25s", outline: "none" }}
                  >
                    <rect x={x} y={y} width={n.w} height={NODE_H} rx={11} fill="#ffffff" stroke={c} strokeWidth={hover === n.id ? 2 : 1.1} strokeOpacity={hover === n.id ? 1 : 0.6} strokeDasharray={n.kind === "gap" ? "5 4" : undefined} filter={hover === n.id ? "url(#rgGlow)" : undefined} />
                    <rect x={x} y={y + 9} width={3.5} height={NODE_H - 18} rx={1.75} fill={c} />
                    <text x={x + 13} y={y + 16} fontSize="12" fontWeight="600" fill={n.kind === "gap" ? "#a2433e" : "#26315c"} style={{ fontFamily: FONT }}>
                      {n.label}
                    </text>
                    <text x={x + 13} y={y + 30} fontSize="9.8" fill="#68728a" style={{ fontFamily: FONT }}>
                      {n.sub}
                    </text>
                    {n.warn && <circle cx={x + n.w - 9} cy={y + 9} r="3.5" fill="#cb6765" className="rg-blink" />}
                  </g>
                );
              })}

              <style>{`
                .rg-flow { animation: rgFlow 1.5s linear infinite; }
                .rg-pulse { animation: rgPulse 2.8s ease-out infinite; }
                .rg-spin { animation: rgSpin 22s linear infinite; }
                .rg-blink { animation: rgBlink 1.6s ease-in-out infinite; }
                .rg-node:hover rect:first-child, .rg-node:focus-visible rect:first-child { fill: #fbfaf8; }
                @keyframes rgFlow { to { stroke-dashoffset: -32; } }
                @keyframes rgPulse { 0% { transform: scale(1); opacity: .7; } 100% { transform: scale(1.55); opacity: 0; } }
                @keyframes rgSpin { to { transform: rotate(360deg); } }
                @keyframes rgBlink { 50% { opacity: .25; } }
                @media (prefers-reduced-motion: reduce) { .rg-flow, .rg-pulse, .rg-spin, .rg-blink { animation: none; } .rg-spark { display: none; } }
              `}</style>
            </svg>
          </div>

          {nodes.length === 0 ? (
            <div className="text-sm text-slate-400 text-center py-4">Nothing is linked to this risk yet. Add controls in Enterprise Risk, or link assets in Information Security.</div>
          ) : (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 mt-2 text-xs text-slate-400">
              {kindsShown.map((k) => (
                <span key={k} className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm" style={{ background: KIND[k].color }} />
                  {KIND[k].name}
                </span>
              ))}
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-red-400" /> needs attention
              </span>
              <span className="ml-auto text-slate-500">
                {l.findings.length ? `${l.findings.length} gap${l.findings.length > 1 ? "s" : ""} to close — open the risk to see them` : "No gaps found for this risk"}
              </span>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
};
