import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { Card } from "@/components/ui/Card";

interface StatProps {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  tone?: string;
  /** Opens the page behind the figure. When set, the whole tile is a button. */
  onClick?: () => void;
  /** Says where the tile leads, e.g. "Open the risk register". Shown on hover and read by screen readers. */
  hint?: string;
}

const body = ({ label, value, sub, tone }: StatProps) => (
  <>
    <div className="text-xs text-slate-400 font-medium uppercase tracking-wide">{label}</div>
    <div className="mt-1 text-2xl font-semibold" style={{ color: tone || "#1b2236" }}>{value}</div>
    {sub && <div className="text-xs text-slate-500 mt-0.5">{sub}</div>}
  </>
);

export const Stat = (props: StatProps) => {
  const { onClick, hint, label } = props;
  if (!onClick) return <Card className="p-4">{body(props)}</Card>;
  return (
    <button type="button" onClick={onClick} title={hint} aria-label={hint ? `${label}. ${hint}` : undefined} data-tile-link={label}
      className="tile-link glass-card rounded-2xl p-4 pr-9 relative text-left w-full">
      {body(props)}
      <ChevronRight size={16} className="tile-link-arrow absolute right-3 top-1/2 -mt-2 text-slate-500" aria-hidden="true" />
    </button>
  );
};
