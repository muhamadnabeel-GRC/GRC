// @ts-nocheck
import { GitBranch, Globe, Layers, Network, PlugZap, Settings, UserCheck } from "lucide-react";
import { FeatureTile } from "@/components/ui/FeatureTile";
import { InfoTip } from "@/components/ui/InfoTip";
import { SectionTitle } from "@/components/ui/SectionTitle";

/* One short line stays on the tile; the full description opens from the "?" beside the title. */
const AREAS = [
  { icon: Network, tone: "teal", t: "Governance structure editor", s: "Who sits where, and who approves what.", d: "Drag-and-drop hierarchy. Assign people, delegates, approval and escalation authority per role. The structure drives permissions, workflows and dashboards everywhere." },
  { icon: GitBranch, tone: "progress", t: "Workflow engine", s: "The approval steps each record goes through.", d: "Configurable approval chains for risk proposal, assessment, treatment, acceptance, BIA, BCP and SoA approval and incident escalation, with delegation, time limits and return for clarification." },
  { icon: Layers, tone: "plum", t: "Risk taxonomy & methodology", s: "Categories, scoring scales and appetite.", d: "Configure categories, scoring scales, impact dimensions, the residual matrix and appetite thresholds. Changes are versioned and need GRC Owner approval." },
  { icon: UserCheck, tone: "done", t: "Training & competency", s: "What each role must know, and who has done it.", d: "Required competency per governance role (basic, intermediate, advanced), assigned trainings, quiz scores, exercise participation and certification status." },
  { icon: Globe, tone: "neutral", t: "Standards manager", s: "Add a standard and map its clauses.", d: "Add any future standard, define its clauses and the documents, processes and evidence each one needs, and map them to live modules." },
  { icon: PlugZap, tone: "attention", t: "Integrations", s: "Connections to the other systems you use.", d: "Service desk (incidents), business intelligence dashboards, chat and email (notifications and approvals), and import and export with finance and other GRC tools." },
];

/* ════════════════════════ ADMIN MODULE ════════════════════════ */
export const Admin = () => (
  <div>
    <SectionTitle icon={Settings} title="Administration" sub="Where the solution itself is set up: structure, workflows, method, competency, standards and connections." />
    <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
      {AREAS.map(c => <FeatureTile key={c.t} icon={c.icon} tone={c.tone} title={c.t} text={c.s} tip={<InfoTip term={c.t} text={c.d} size={13} />} />)}
    </div>
  </div>
);
