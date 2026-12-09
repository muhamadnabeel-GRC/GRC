import type { Asset, InfosecRisk, SoaControl } from "@/types/domain";

export const ASSETS: Asset[] = [
  { id: "AST-01", name: "ERP Core", type: "Application", owner: "Jin Park", dept: "Information Technology", C: 4, I: 5, A: 5, classification: "Confidential", crit: "Critical", bia: "BIA-IT", erm: "ERM-001", rto: "4h", rpo: "1h", supports: ["BIA-IT-P4", "BIA-FIN-P1", "BIA-FIN-P2"] },
  { id: "AST-02", name: "Identity & Access Service", type: "Application", owner: "Omar Velasquez", dept: "Information Technology", C: 5, I: 5, A: 5, classification: "Restricted", crit: "Critical", bia: "BIA-IT", erm: "ERM-001", rto: "2h", rpo: "15m", supports: ["BIA-IT-P2", "BIA-IT-P4", "BIA-IT-P5"] },
  { id: "AST-03", name: "CRM System", type: "Cloud Service", owner: "Khalid Rahman", dept: "Operations", C: 4, I: 4, A: 4, classification: "Confidential", crit: "High", bia: "BIA-OPS", erm: "ERM-007", rto: "8h", rpo: "4h", supports: ["BIA-OPS-P1", "BIA-OPS-P2", "BIA-IT-P4"] },
  { id: "AST-04", name: "Primary Data Centre", type: "Facility", owner: "Jin Park", dept: "Information Technology", C: 3, I: 4, A: 5, classification: "Internal", crit: "Critical", bia: "BIA-IT", erm: "ERM-010", rto: "8h", rpo: "—", supports: ["BIA-IT-P2", "BIA-IT-P3", "BIA-IT-P4"] },
  { id: "AST-05", name: "HR Records Database", type: "Database", owner: "Head of HC", dept: "Human Capital", C: 5, I: 4, A: 3, classification: "Restricted", crit: "High", bia: null, erm: null, rto: "24h", rpo: "24h", supports: [] },
];

export const INFOSEC_RISKS: InfosecRisk[] = [
  { id: "IS-01", erm: "ERM-001", asset: "ERP Core", threat: "Ransomware", vuln: "Unpatched middleware components", C: 4, I: 5, A: 5, inherent: 9, ctrl: 5, treatOwner: "Jin Park", target: "2026-08-15", annex: "A.8.7, A.8.8", linkType: "Child of ERM risk" },
  { id: "IS-02", erm: "ERM-001", asset: "Identity & Access Service", threat: "Credential theft", vuln: "MFA not enforced on legacy admin paths", C: 5, I: 5, A: 4, inherent: 9, ctrl: 6, treatOwner: "Omar Velasquez", target: "2026-07-01", annex: "A.5.16, A.8.5", linkType: "Child of ERM risk" },
  { id: "IS-03", erm: "ERM-001", asset: "ERP Core", threat: "Insider data exfiltration", vuln: "Broad export permissions", C: 5, I: 3, A: 2, inherent: 7, ctrl: 4, treatOwner: "Omar Velasquez", target: "2026-09-01", annex: "A.8.3, A.8.12", linkType: "Child of ERM risk" },
  { id: "IS-04", erm: "ERM-007", asset: "CRM System", threat: "Vendor service failure", vuln: "No exit/portability clause tested", C: 3, I: 3, A: 5, inherent: 8, ctrl: 6, treatOwner: "Jin Park", target: "2026-07-20", annex: "A.5.19, A.5.21", linkType: "Control/asset link" },
  { id: "IS-05", erm: null, asset: "HR Records Database", threat: "Unauthorized access", vuln: "Stale privileged accounts", C: 4, I: 3, A: 2, inherent: 6, ctrl: 4, treatOwner: "Omar Velasquez", target: "2026-08-30", annex: "A.5.18, A.8.2", linkType: "Asset-level only" },
];

export const SOA: SoaControl[] = [
  { clause: "A.5.16", name: "Identity management", status: "Partially Applicable", impl: "In Progress", owner: "Omar Velasquez", risks: ["IS-02"], evidence: "Pending" },
  { clause: "A.5.19", name: "Information security in supplier relationships", status: "Applicable", impl: "Implemented", owner: "Jin Park", risks: ["IS-04"], evidence: "Current" },
  { clause: "A.8.5", name: "Secure authentication", status: "Applicable", impl: "In Progress", owner: "Omar Velasquez", risks: ["IS-02"], evidence: "Pending" },
  { clause: "A.8.7", name: "Protection against malware", status: "Applicable", impl: "Implemented", owner: "Jin Park", risks: ["IS-01"], evidence: "Current" },
  { clause: "A.8.8", name: "Management of technical vulnerabilities", status: "Applicable", impl: "Partially", owner: "Jin Park", risks: ["IS-01"], evidence: "Expired" },
  { clause: "A.8.13", name: "Information backup", status: "Applicable", impl: "Implemented", owner: "Jin Park", risks: ["IS-01"], evidence: "Current" },
];
