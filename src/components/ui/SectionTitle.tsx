import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

interface SectionTitleProps {
  icon?: LucideIcon;
  title: ReactNode;
  sub?: ReactNode;
  right?: ReactNode;
}

export const SectionTitle = ({ icon: Icon, title, sub, right }: SectionTitleProps) => (
  <div className="flex items-end justify-between mb-4">
    <div>
      <div className="flex items-center gap-2">
        {Icon && <Icon size={18} className="text-teal-300" />}
        <h2 className="text-lg font-semibold text-slate-50">{title}</h2>
      </div>
      {sub && <p className="text-sm text-slate-500 mt-0.5">{sub}</p>}
    </div>
    {right}
  </div>
);
