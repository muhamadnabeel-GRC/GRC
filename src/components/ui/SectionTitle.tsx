import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

interface SectionTitleProps {
  icon?: LucideIcon;
  title: ReactNode;
  sub?: ReactNode;
  right?: ReactNode;
}

/**
 * The heading of a page: the module's icon on a gradient tile, its name in the
 * navy-to-teal ink used on the module landings, and one or two lines saying what the page is for.
 */
export const SectionTitle = ({ icon: Icon, title, sub, right }: SectionTitleProps) => (
  <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3 mb-5" data-page-title>
    <div className="flex items-start gap-3.5 min-w-0 flex-1">
      {Icon && (
        <span className="w-11 h-11 rounded-2xl flex items-center justify-center text-white flex-shrink-0 mt-0.5"
          style={{ background: "linear-gradient(135deg, #52c1ad, #1f6f78 55%, #1f2a52)", boxShadow: "0 10px 18px -10px rgba(31, 42, 82, 0.7), inset 0 1px 0 rgba(255,255,255,0.35)" }}>
          <Icon size={20} />
        </span>
      )}
      <div className="min-w-0">
        <h2 className="text-2xl font-semibold tracking-tight leading-tight w-fit"
          style={{ backgroundImage: "linear-gradient(90deg, #1f2a52 0%, #1f2a52 45%, #00877a 100%)", WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent" }}>
          {title}
        </h2>
        {sub && <p className="text-sm text-slate-400 mt-1 max-w-4xl leading-relaxed">{sub}</p>}
      </div>
    </div>
    {right && <div className="flex-shrink-0">{right}</div>}
  </div>
);
