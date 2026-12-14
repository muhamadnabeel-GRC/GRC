/**
 * How each module's screens map onto Plan → Do → Check → Act.
 * A stage opens a tab in the current module, or (with `module`) jumps to another module.
 */
export type PdcaPhaseName = "Plan" | "Do" | "Check" | "Act";

export interface PdcaStage {
  label: string;
  /** One short line: what the user does at this step. */
  hint?: string;
  tab?: string;
  /** Jump to another module instead of a tab in this one. */
  module?: string;
}

export interface PdcaPhase {
  phase: PdcaPhaseName;
  color: string;
  /** One short line: what this phase means in this module. */
  meaning: string;
  stages: PdcaStage[];
}

export const PHASE_COLOR: Record<PdcaPhaseName, string> = {
  Plan: "#419b90",
  Do: "#4095c8",
  Check: "#af6a84",
  Act: "#d5a34a",
};

/**
 * Each arc of the wheel starts light and deepens in the direction the cycle turns,
 * the same treatment as the compliance gauges: Plan teal, Do blue, Check plum, Act gold.
 */
export const PHASE_GRADIENT: Record<PdcaPhaseName, [from: string, to: string]> = {
  Plan: ["#6fd0bf", "#1b9486"],
  Do: ["#74c0f0", "#2f7fbf"],
  Check: ["#e79cc0", "#a85480"],
  Act: ["#f3d08a", "#cf9a38"],
};

const cycle = (groups: Record<PdcaPhaseName, { meaning: string; stages: PdcaStage[] }>): PdcaPhase[] =>
  (["Plan", "Do", "Check", "Act"] as const).map((phase) => ({ phase, color: PHASE_COLOR[phase], ...groups[phase] }));

/** Enterprise Risk — ISO 31000 process. */
export const RM_WEDGES = () =>
  cycle({
    Plan: {
      meaning: "Set the rules, then spot the risks",
      stages: [
        { label: "Scoring method", hint: "How likelihood and impact are rated", tab: "Methodology" },
        { label: "Policies & procedures", hint: "The rules risks are judged against", module: "Policies & Procedures" },
        { label: "Identify a risk", hint: "Record a new risk", tab: "Identify a Risk" },
      ],
    },
    Do: {
      meaning: "Assess each risk and treat it",
      stages: [
        { label: "Assess", hint: "Rate each risk in a workshop", tab: "Assessment Workshop" },
        { label: "Controls", hint: "What already keeps it in check", tab: "Controls & Reassessment" },
        { label: "Treatment", hint: "Plan what more to do", tab: "Treatment" },
      ],
    },
    Check: {
      meaning: "Watch the risks and report",
      stages: [
        { label: "Monitor KRIs", hint: "Watch the early-warning indicators", tab: "KRI Monitoring" },
        { label: "Risk register", hint: "Every risk in one list", tab: "Risk Register" },
        { label: "Risk portfolio", hint: "The picture for management", tab: "Risk Portfolio" },
      ],
    },
    Act: {
      meaning: "Review and improve",
      stages: [
        { label: "Review & priorities", hint: "What needs attention now", tab: "Overview" },
        { label: "Corrective actions", hint: "Fix what was found", module: "Corrective Actions" },
      ],
    },
  });

/** Business Continuity — ISO 22301 / NCEMA 7000. */
export const BCM_WEDGES = () =>
  cycle({
    Plan: {
      meaning: "Understand what is critical",
      stages: [
        { label: "Business impact analysis", hint: "What stops if a process stops", tab: "Business Impact Analysis" },
        { label: "Critical processes", hint: "What must be back first", tab: "Critical Processes" },
      ],
    },
    Do: {
      meaning: "Prepare how to recover",
      stages: [{ label: "Continuity plans", hint: "How each process is recovered", tab: "Business Continuity Plans" }],
    },
    Check: {
      meaning: "Prove the plans work",
      stages: [{ label: "Testing & exercises", hint: "Rehearse the plans", tab: "Testing & Exercises" }],
    },
    Act: {
      meaning: "Fix what the tests found",
      stages: [{ label: "Corrective actions", hint: "Assign and track each fix", module: "Corrective Actions" }],
    },
  });

/** Information Security — ISO/IEC 27001. */
export const IS_WEDGES = () =>
  cycle({
    Plan: {
      meaning: "Know your assets and their risks",
      stages: [
        { label: "Asset inventory", hint: "What information you hold", tab: "Asset Inventory" },
        { label: "Risk assessment", hint: "What could go wrong with it", tab: "Risk Assessment" },
      ],
    },
    Do: {
      meaning: "Apply the controls",
      stages: [
        { label: "Controls (SoA)", hint: "Which safeguards apply", tab: "Statement of Applicability" },
        { label: "Roll up to ERM", hint: "How asset risks reach the risk register", tab: "How It Links" },
      ],
    },
    Check: {
      meaning: "Check against the standard",
      stages: [{ label: "Compliance check", hint: "Measure against ISO 27001", module: "Compliance Mapping" }],
    },
    Act: {
      meaning: "Fix gaps and improve",
      stages: [{ label: "Corrective actions", hint: "Close the gaps", module: "Corrective Actions" }],
    },
  });
