// @ts-nocheck
import { Card } from "@/components/ui/Card";

export const Stat = ({ label, value, sub, tone }) => (
  <Card className="p-4">
    <div className="text-xs text-slate-400 font-medium uppercase tracking-wide">{label}</div>
    <div className="mt-1 text-2xl font-semibold" style={{ color: tone || "#f1f5f9" }}>{value}</div>
    {sub && <div className="text-xs text-slate-500 mt-0.5">{sub}</div>}
  </Card>
);
