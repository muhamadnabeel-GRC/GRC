"use client";
import { useState } from "react";
import { GitBranch, Grid3x3, Layers, Plug, RotateCcw, Scale, Settings, SlidersHorizontal } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { CardBand } from "@/components/ui/CardBand";
import { SectionTitle } from "@/components/ui/SectionTitle";
import { TabBar } from "@/components/ui/TabBar";
import { toast } from "@/lib/toast";
import { useAssurance } from "@/store/assurance";
import { useBcm } from "@/store/bcm";
import { useGrc } from "@/store/grc";
import { useIsms } from "@/store/isms";
import { useCompetence } from "@/store/competence";
import { useConnectors } from "@/store/connectors";
import { useOrgContext } from "@/store/orgContext";
import { RatingMethod } from "./RatingMethod";
import { Connectors } from "./Connectors";
import { OrgLists } from "./OrgLists";
import { Rules } from "./Rules";
import { WhoApproves } from "./WhoApproves";

const TABS = ["Rules", "Divisions & departments", "Connectors", "Who approves what", "Rating method", "Not in this prototype"] as const;
type Tab = (typeof TABS)[number];
const ICONS = { Rules: Scale, "Divisions & departments": Layers, Connectors: Plug, "Who approves what": GitBranch, "Rating method": Grid3x3, "Not in this prototype": SlidersHorizontal };

/* What the earlier version of this page described as configurable. None of it can be set up here. */
const NOT_BUILT: [string, string][] = [
  ["Organisation structure", "The chart under Governance is sample data. Departments, people, sections and reporting lines cannot be edited. The list of divisions can: see Divisions & departments."],
  ["Approval routes", "The routes are fixed and shown under Who approves what. They cannot be re-routed or delegated."],
  ["Risk categories and scoring scales", "Fixed by the approved register method, shown under Rating method."],
  ["Training and competency", "Not built. The Learning & Development pages are guidance only; nothing is assigned or tracked per person."],
  ["Adding a standard", "The four standards and their clauses are fixed sample content. Each clause is assessed in Compliance Mapping."],
  ["Live connections to other systems", "The connectors under Connectors read sample feeds. No email, message or file leaves this prototype, and nothing is read from a real system. Records are kept in this browser only."],
];

/** Puts every record back to the sample data the demonstration starts from. Asks twice, because it cannot be undone. */
const ResetDemo = () => {
  const user = useGrc((s) => s.user);
  const [sure, setSure] = useState(false);
  if (user.role !== "GRC Administrator") return null;
  const reset = () => {
    useGrc.getState().resetDemo();
    useBcm.getState().resetDemo();
    useIsms.getState().resetDemo();
    useAssurance.getState().resetDemo();
    useOrgContext.getState().resetDemo();
    useCompetence.getState().resetDemo();
    useConnectors.getState().resetDemo();
    setSure(false);
    toast("The demonstration data is back to its starting point.", "success");
  };
  return (
    <Card className="p-5 max-w-3xl mt-4" data-reset-demo>
      <CardBand icon={RotateCcw} tone="attention" title="Start the demonstration again" hint="Records are kept in this browser only. This clears everything entered here and reloads the sample data." />
      {sure ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-slate-200">Everything entered in this browser will be removed. This cannot be undone.</span>
          <button type="button" onClick={reset} className="rounded-xl bg-rose-700 text-white px-4 py-2 text-sm font-semibold hover:bg-rose-800">Yes, reset the data</button>
          <button type="button" onClick={() => setSure(false)} className="rounded-xl border border-slate-600 px-4 py-2 text-sm text-slate-200">Cancel</button>
        </div>
      ) : (
        <button type="button" onClick={() => setSure(true)} className="rounded-xl border border-slate-600 px-4 py-2 text-sm text-slate-200 hover:border-rose-400">Reset the demonstration data</button>
      )}
    </Card>
  );
};

/* ════════════════════════ ADMIN MODULE ════════════════════════ */
export const Admin = () => {
  const [tab, setTab] = useState<Tab>("Rules");
  return (
    <div>
      <SectionTitle icon={Settings} title="Administration" sub="The rules the workflows follow: risk appetite, time limits, who approves what and the rating method." />
      <TabBar tabs={TABS} icons={ICONS} active={tab} onChange={setTab} />
      {tab === "Rules" && <Rules />}
      {tab === "Divisions & departments" && <OrgLists />}
      {tab === "Connectors" && <Connectors />}
      {tab === "Who approves what" && <WhoApproves />}
      {tab === "Rating method" && <RatingMethod />}
      {tab === "Not in this prototype" && (
        <Card className="p-5 max-w-3xl">
          <CardBand icon={SlidersHorizontal} tone="neutral" title="Not configurable in this prototype" hint="Listed so nobody looks for a setting that is not there." />
          <ul className="space-y-2">
            {NOT_BUILT.map(([t, d]) => (
              <li key={t} className="rounded-xl bg-inset px-4 py-2.5">
                <div className="text-sm font-medium text-slate-100">{t}</div>
                <div className="text-xs text-slate-400 mt-0.5">{d}</div>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {tab === "Not in this prototype" && <ResetDemo />}
    </div>
  );
};
