// @ts-nocheck

const PDCA_PALETTE = [
  { pulp: "#bfe6df", peelLite: "#3fb8a8", peel: "#1f9e8f", peelDark: "#147567" },
  { pulp: "#bfe6ee", peelLite: "#36b6cc", peel: "#1aa3bd", peelDark: "#127a8f" },
  { pulp: "#c2dcec", peelLite: "#4f97c4", peel: "#2f80b0", peelDark: "#1f5d83" },
  { pulp: "#c8e8dd", peelLite: "#4cba9a", peel: "#2fa07f", peelDark: "#1f765c" },
];
const makeWedges = (groups) => ["Plan", "Do", "Check", "Act"].map((ph, i) => ({ phase: ph, ...PDCA_PALETTE[i], stages: groups[ph] }));
export const RM_WEDGES = () => makeWedges({
  Plan: [{ short: "Identify", tab: "Identify a Risk" }],
  Do: [{ short: "Assess", tab: "Assessment Workshop" }, { short: "Control", tab: "Controls & Reassessment" }, { short: "Treat", tab: "Treatment" }],
  Check: [{ short: "Register", tab: "Risk Register" }, { short: "KRIs", tab: "KRI Monitoring" }],
  Act: [{ short: "Improve", tab: "Methodology" }],
});
export const BCM_WEDGES = () => makeWedges({
  Plan: [{ short: "BIA", tab: "Business Impact Analysis" }, { short: "Critical Proc.", tab: "Critical Processes" }],
  Do: [{ short: "BC Plans", tab: "Business Continuity Plans" }],
  Check: [{ short: "Testing", tab: "Testing & Exercises" }],
  Act: [{ short: "Review", tab: "Business Impact Analysis" }],
});
export const IS_WEDGES = () => makeWedges({
  Plan: [{ short: "Assets", tab: "Asset Inventory" }],
  Do: [{ short: "Assess", tab: "Risk Assessment" }],
  Check: [{ short: "SoA", tab: "Statement of Applicability" }],
  Act: [{ short: "Integrate", tab: "Two-Layer Model" }],
});
