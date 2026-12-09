// @ts-nocheck
import { GitBranch, Globe, Layers, ListChecks, Network, Settings, UserCheck } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { SectionTitle } from "@/components/ui/SectionTitle";

/* ════════════════════════ ADMIN MODULE ════════════════════════ */
export const Admin = () => (
  <div>
    <SectionTitle icon={Settings} title="Administration" sub="Governance configuration, workflow engine, taxonomy, competency and integrations." />
    <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-3">
      {[
        { icon: Network, t: "Governance structure editor", d: "Drag-and-drop hierarchy. Assign people, delegates, approval & escalation authority per role. The structure drives permissions, workflows and dashboards everywhere." },
        { icon: GitBranch, t: "Workflow engine", d: "Configurable approval chains for risk proposal, assessment, treatment, acceptance, BIA/BCP/SoA approval and incident escalation — with delegation, SLA timers and return-for-clarification." },
        { icon: Layers, t: "Risk taxonomy & methodology", d: "Configure categories, scoring scales, impact dimensions, residual matrix and appetite thresholds. Changes are versioned and require GRC Owner approval." },
        { icon: UserCheck, t: "Training & competency", d: "Required competency per governance role (basic/intermediate/advanced), assigned trainings, quiz scores, exercise participation and certification status." },
        { icon: Globe, t: "Standards manager", d: "Add any future standard, define clauses, required documents/processes/evidence and map them to live modules." },
        { icon: ListChecks, t: "Integrations", d: "ServiceNow (incidents), Power BI (dashboards), Microsoft Teams & email (notifications/approvals), ERP and SAP GRC / Archer import-export — all API-first." },
      ].map(c => (
        <Card key={c.t} className="p-5">
          <c.icon size={18} className="text-teal-300 mb-2" />
          <div className="font-semibold text-slate-100 text-sm">{c.t}</div>
          <p className="text-sm text-slate-500 mt-1">{c.d}</p>
        </Card>
      ))}
    </div>
  </div>
);
