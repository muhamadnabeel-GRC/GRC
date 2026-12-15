"use client";
import { Fragment } from "react";
import { ArrowRight, GitBranch } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { CardBand } from "@/components/ui/CardBand";
import { MoreInfo } from "@/components/ui/InfoTip";
import { approvalRules } from "@/lib/assurance";
import { useGrc } from "@/store/grc";

/** Who approves what, read from the same rules the workflow applies. Nothing here is typed in by hand. */
export const WhoApproves = () => {
  const settings = useGrc((s) => s.settings);
  const rules = approvalRules(settings);
  return (
    <Card className="overflow-hidden">
      <CardBand pad={0} flush icon={GitBranch} tone="progress" title="Who approves what" hint="The approval steps each kind of record goes through, in order."
        right={<MoreInfo label="Where this comes from">This table is read from the rules the system applies, so it always matches what the screens allow. The routes cannot be changed here. The time limits and categories in the notes follow the Rules tab. The person who prepared or submitted something is never the only one who approves it.</MoreInfo>} />
      <div className="overflow-x-auto">
        <table className="w-full text-sm" data-approval-table>
          <thead>
            <tr className="text-left text-xs text-slate-400 uppercase tracking-wide">
              {["What", "Prepared by", "Approval steps, in order", "Good to know"].map((h) => <th key={h} className="px-4 py-3 font-medium whitespace-nowrap">{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {rules.map((r, i) => (
              <tr key={`${r.item}-${r.when ?? i}`} className="border-t border-slate-700 align-top">
                <td className="px-4 py-3">
                  <div className="font-medium text-slate-100">{r.item}</div>
                  {r.when && <div className="text-xs text-slate-400 mt-0.5">{r.when}</div>}
                </td>
                <td className="px-4 py-3 text-slate-300 max-w-[14rem]">{r.prepares}</td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {r.steps.map((s, k) => (
                      <Fragment key={`${s.who}-${k}`}>
                        {k > 0 && <ArrowRight size={13} className="text-slate-500 flex-shrink-0" aria-hidden="true" />}
                        <span className="rounded-lg bg-inset px-2.5 py-1.5 text-xs">
                          <span className="font-semibold text-slate-100">{s.who}</span> <span className="text-slate-400">{s.does}</span>
                        </span>
                      </Fragment>
                    ))}
                  </div>
                </td>
                <td className="px-4 py-3 text-xs text-slate-400 max-w-xs">{r.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
};
