import { Activity, Lock, Shield, type LucideIcon } from "lucide-react";
import type { Domain } from "@/lib/linkage";

export const DOMAIN_META: Record<Domain, { label: string; full: string; color: string; bg: string; icon: LucideIcon }> = {
  ERM: { label: "ERM", full: "Enterprise Risk · ISO 31000", color: "#5eead4", bg: "rgba(45,212,191,0.14)", icon: Shield },
  ISMS: { label: "ISMS", full: "Information Security · ISO 27001", color: "#c4b5fd", bg: "rgba(167,139,250,0.16)", icon: Lock },
  BCMS: { label: "BCMS", full: "Business Continuity · ISO 22301", color: "#67e8f9", bg: "rgba(34,211,238,0.14)", icon: Activity },
};

interface DomainChipsProps {
  domains: Domain[];
  /** Domains the risk's category says it should reach; missing ones are shown dashed. */
  expected?: Domain[];
  size?: "sm" | "md";
}

/** Which management systems a risk reaches: ERM · ISMS · BCMS. */
export const DomainChips = ({ domains, expected = [], size = "md" }: DomainChipsProps) => {
  const all: Domain[] = ["ERM", "ISMS", "BCMS"];
  return (
    <span className="inline-flex items-center gap-1">
      {all.map((d) => {
        const m = DOMAIN_META[d];
        const on = domains.includes(d);
        const missing = !on && expected.includes(d);
        if (!on && !missing) return size === "sm" ? <span key={d} className="w-[42px]" /> : null;
        const Icon = m.icon;
        return (
          <span
            key={d}
            title={missing ? `${m.full} — expected from category but not linked` : m.full}
            className={`inline-flex items-center gap-1 rounded-full font-semibold ${size === "sm" ? "px-1.5 py-0.5 text-[10px]" : "px-2 py-0.5 text-xs"} ${missing ? "border border-dashed" : ""}`}
            style={missing ? { color: "#fca5a5", borderColor: "rgba(248,113,113,0.5)" } : { background: m.bg, color: m.color }}
          >
            <Icon size={size === "sm" ? 9 : 11} />
            {m.label}
          </span>
        );
      })}
    </span>
  );
};
