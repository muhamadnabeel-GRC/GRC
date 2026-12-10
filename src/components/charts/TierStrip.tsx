// @ts-nocheck
import { Card } from "@/components/ui/Card";
import { Pill } from "@/components/ui/Pill";
import { RES_COLORS } from "@/styles/theme";

export const TierStrip = ({ tier1, tier2, openRisk }) => (
  <div className="grid md:grid-cols-2 gap-4">
    {[
      { label: "Tier 1 · Enterprise risks", desc: "Owned at executive level, overseen by the Risk & Resilience Committee. Shared visibility across affected departments.", list: tier1, accent: "#65948d" },
      { label: "Tier 2 · Departmental risks", desc: "Managed by department heads and champions. Escalate to Tier 1 on appetite breach or cross-department impact.", list: tier2, accent: "#607fa1" },
    ].map(t => (
      <Card key={t.label} className="p-5">
        <div className="flex items-center justify-between mb-1">
          <div className="font-semibold text-slate-100 text-sm" style={{ color: t.accent }}>{t.label}</div>
          <span className="text-lg font-semibold text-slate-100">{t.list.length}</span>
        </div>
        <p className="text-xs text-slate-400 mb-3">{t.desc}</p>
        <div className="space-y-1.5">
          {t.list.slice(0, 4).map(r => (
            <button key={r.id} onClick={() => openRisk(r)} className="w-full flex items-center gap-2 rounded-lg border border-slate-700 px-2.5 py-1.5 hover:border-teal-400 transition-colors text-left">
              <span className="text-xs font-mono text-slate-400 flex-shrink-0">{r.id}</span>
              <span className="text-xs text-slate-200 flex-1 truncate">{r.title}</span>
              {r.sharedWith.length > 0 && <span className="text-xs bg-cyan-900 text-cyan-300 rounded-full px-1.5 flex-shrink-0">shared</span>}
              <Pill map={RES_COLORS} label={r.res} />
            </button>
          ))}
          {t.list.length === 0 && <div className="text-xs text-slate-400">None in current scope.</div>}
        </div>
      </Card>
    ))}
  </div>
);
