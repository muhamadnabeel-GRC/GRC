import type { GovernanceRole, OrgNode, Person, StaffMember } from "@/types/domain";

/* ════════════════════════════ SEED DATA ════════════════════════════ */

const PEOPLE: Record<string, Person> = {
  amira: { name: "Amira Hassan", title: "GRC Director", role: "GRC Owner" },
  khalid: { name: "Khalid Rahman", title: "Head of Operations", role: "Department Head" },
  sara: { name: "Sara Lin", title: "Risk Champion · Finance", role: "Champion" },
  omar: { name: "Omar Velasquez", title: "CISO", role: "InfoSec Owner" },
  lena: { name: "Lena Kovac", title: "BCM Specialist", role: "BCM Specialist" },
  dg: { name: "Daniel Okafor", title: "Director General", role: "Executive" },
  board: { name: "Risk & Resilience Committee", title: "Board Committee", role: "Oversight" },
  noor: { name: "Noor Aldin", title: "Head of Finance", role: "Department Head" },
  jin: { name: "Jin Park", title: "BCM Champion · IT", role: "Champion" },
  staff: { name: "Alex Morgan", title: "Officer · Operations", role: "Staff" },
};

export const GOVERNANCE: GovernanceRole[] = [
  { id: "g1", role: "Board / Risk & Resilience Committee", person: PEOPLE.board, level: 0, approves: ["Risk appetite", "Enterprise risk profile", "BCM policy"], pending: 1, overdue: 0, owns: { risks: 0, controls: 0, assets: 0, plans: 0 } },
  { id: "g2", role: "Director General / CEO", person: PEOPLE.dg, level: 1, approves: ["BCP activation (Gold)", "Risk acceptance (Extreme)", "Policy"], pending: 2, overdue: 0, owns: { risks: 2, controls: 0, assets: 0, plans: 0 } },
  { id: "g3", role: "GRC Owner / Risk Specialist", person: PEOPLE.amira, level: 2, approves: ["Risk register entry", "Methodology", "Compliance evidence"], pending: 5, overdue: 1, owns: { risks: 4, controls: 3, assets: 0, plans: 0 } },
  { id: "g4", role: "CISO / ISO 27001 Owner", person: PEOPLE.omar, level: 2, approves: ["SoA", "InfoSec treatment", "Security incidents"], pending: 3, overdue: 1, owns: { risks: 3, controls: 8, assets: 12, plans: 0 } },
  { id: "g5", role: "BCM Specialist", person: PEOPLE.lena, level: 2, approves: ["BIA", "BCP", "Test reports"], pending: 2, overdue: 2, owns: { risks: 2, controls: 1, assets: 0, plans: 6 } },
  { id: "g6", role: "Department Head · Operations", person: PEOPLE.khalid, level: 3, approves: ["Departmental risks", "Treatment plans", "BIA sign-off"], pending: 4, overdue: 1, owns: { risks: 6, controls: 9, assets: 2, plans: 2 } },
  { id: "g7", role: "Department Head · Finance", person: PEOPLE.noor, level: 3, approves: ["Departmental risks", "Treatment plans"], pending: 1, overdue: 0, owns: { risks: 5, controls: 7, assets: 1, plans: 1 } },
  { id: "g8", role: "Risk Champion · Finance", person: PEOPLE.sara, level: 4, approves: [], pending: 3, overdue: 0, owns: { risks: 0, controls: 2, assets: 0, plans: 0 } },
  { id: "g9", role: "BCM Champion · IT", person: PEOPLE.jin, level: 4, approves: [], pending: 2, overdue: 1, owns: { risks: 0, controls: 1, assets: 4, plans: 1 } },
  { id: "g10", role: "All Staff · Risk Reporters", person: PEOPLE.staff, level: 5, approves: [], pending: 0, overdue: 0, owns: { risks: 0, controls: 0, assets: 0, plans: 0 } },
];

/* ════════════════════ ORG STRUCTURE — divisions › departments › sections › staff ════════════════════ */
export const ORG: OrgNode[] = [
  { id: "div-corp", type: "Division", name: "Corporate Services", head: "Daniel Okafor",
    children: [
      { id: "dep-fin", type: "Department", name: "Finance", head: "Noor Aldin", dept: "Finance",
        children: [
          { id: "sec-fin-pay", type: "Section", name: "Payroll & Treasury", head: "Sara Lin", dept: "Finance",
            staff: [
              { id: "u-sara", name: "Sara Lin", title: "Risk Champion · Finance", dept: "Finance", role: "Champion", tasks: [
                { t: "Complete assessment voting for ERM-006", due: "2026-06-18", status: "Open", go: { module: "Enterprise Risk", tab: "Assessment Workshop" } },
                { t: "Upload Q2 budget-control evidence", due: "2026-06-20", status: "Open", go: { module: "Enterprise Risk", tab: "Controls & Reassessment" } },
                { t: "Review payroll BIA-FIN-01 dependencies", due: "2026-06-25", status: "In Progress", go: { module: "Business Continuity", tab: "Business Impact Analysis" } },
              ]},
              { id: "u-mariam", name: "Mariam Saleh", title: "Treasury Officer", dept: "Finance", role: "Staff", tasks: [
                { t: "Acknowledge BCM awareness training", due: "2026-06-30", status: "Open", go: { module: "Administration" } },
              ]},
            ]},
          { id: "sec-fin-proc", type: "Section", name: "Procurement & Vendor", head: "Noor Aldin", dept: "Finance",
            staff: [
              { id: "u-noor", name: "Noor Aldin", title: "Head of Finance", dept: "Finance", role: "Department Head", tasks: [
                { t: "Approve ERM-006 treatment plan", due: "2026-06-19", status: "Open", go: { module: "Enterprise Risk", tab: "Treatment" } },
                { t: "Sign off payroll BIA-FIN-01", due: "2026-06-22", status: "Open", go: { module: "Business Continuity", tab: "Business Impact Analysis" } },
              ]},
            ]},
        ]},
      { id: "dep-hc", type: "Department", name: "Human Capital", head: "Hana Yusuf", dept: "Human Capital",
        children: [
          { id: "sec-hc-rec", type: "Section", name: "Recruitment", head: "Hana Yusuf", dept: "Human Capital",
            staff: [
              { id: "u-hana", name: "Hana Yusuf", title: "Head of Human Capital", dept: "Human Capital", role: "Department Head", tasks: [
                { t: "Document acceptance for ERM-008 (vacancy risk)", due: "2026-06-28", status: "In Progress", go: { module: "Enterprise Risk", tab: "Treatment" } },
                { t: "Start BIA for Recruitment & Onboarding", due: "2026-07-05", status: "Overdue", go: { module: "Business Continuity", tab: "Business Impact Analysis" } },
              ]},
            ]},
        ]},
      { id: "dep-legal", type: "Department", name: "Legal", head: "Yousef Karim", dept: "Legal",
        children: [{ id: "sec-legal", type: "Section", name: "Legal Affairs", head: "Yousef Karim", dept: "Legal",
          staff: [{ id: "u-yousef", name: "Yousef Karim", title: "Head of Legal", dept: "Legal", role: "Department Head", tasks: [] }] }] },
    ]},
  { id: "div-ops", type: "Division", name: "Operations & Delivery", head: "Khalid Rahman",
    children: [
      { id: "dep-ops", type: "Department", name: "Operations", head: "Khalid Rahman", dept: "Operations",
        children: [
          { id: "sec-ops-cs", type: "Section", name: "Customer Service", head: "Khalid Rahman", dept: "Operations",
            staff: [
              { id: "u-khalid", name: "Khalid Rahman", title: "Head of Operations", dept: "Operations", role: "Department Head", tasks: [
                { t: "BCP-OPS-01 tabletop test due", due: "2026-06-20", status: "Overdue", go: { module: "Business Continuity", tab: "Testing & Exercises" } },
                { t: "Approve ERM-005 succession treatment", due: "2026-06-24", status: "Open", go: { module: "Enterprise Risk", tab: "Treatment" } },
                { t: "Review CA-031 alternate workspace action", due: "2026-07-10", status: "In Progress", go: { module: "Corrective Actions" } },
              ]},
              { id: "u-alex", name: "Alex Morgan", title: "Operations Officer", dept: "Operations", role: "Staff", tasks: [
                { t: "Submitted risk awaiting your clarification", due: "2026-06-16", status: "Open", go: { module: "Enterprise Risk", tab: "Identify a Risk" } },
              ]},
            ]},
        ]},
      { id: "dep-qa", type: "Department", name: "Quality Assurance", head: "Layla Ahmed", dept: "Quality Assurance",
        children: [{ id: "sec-qa", type: "Section", name: "Certification & Compliance", head: "Layla Ahmed", dept: "Quality Assurance",
          staff: [{ id: "u-layla", name: "Layla Ahmed", title: "Head of QA", dept: "Quality Assurance", role: "Department Head", tasks: [
            { t: "Complaint SLA KRI amber — review (ERM-002)", due: "2026-06-21", status: "Open", go: { module: "Enterprise Risk", tab: "KRI Monitoring" } },
          ]}] }] },
      { id: "dep-la", type: "Department", name: "Licensing & Accreditation", head: "Tariq Nasser", dept: "Licensing & Accreditation",
        children: [{ id: "sec-la", type: "Section", name: "Provider Registration", head: "Tariq Nasser", dept: "Licensing & Accreditation",
          staff: [{ id: "u-tariq", name: "Tariq Nasser", title: "Head of L&A", dept: "Licensing & Accreditation", role: "Department Head", tasks: [
            { t: "CA-025 procedures approval — OVERDUE", due: "2026-05-30", status: "Overdue", go: { module: "Corrective Actions" } },
            { t: "ERM-004 treatment in progress", due: "2026-06-20", status: "In Progress", go: { module: "Enterprise Risk", tab: "Treatment" } },
          ]}] }] },
    ]},
  { id: "div-tech", type: "Division", name: "Technology & Security", head: "Omar Velasquez",
    children: [
      { id: "dep-it", type: "Department", name: "Information Technology", head: "Jin Park", dept: "Information Technology",
        children: [
          { id: "sec-it-infra", type: "Section", name: "Infrastructure & Operations", head: "Jin Park", dept: "Information Technology",
            staff: [
              { id: "u-jin", name: "Jin Park", title: "BCM Champion · IT", dept: "Information Technology", role: "Champion", tasks: [
                { t: "Patch middleware — CA-029 (critical)", due: "2026-06-30", status: "In Progress", go: { module: "Corrective Actions" } },
                { t: "Quarterly DR failover test (ERM-010)", due: "2026-07-30", status: "Open", go: { module: "Business Continuity", tab: "Testing & Exercises" } },
                { t: "Secondary vendor qualification (ERM-007)", due: "2026-08-01", status: "Open", go: { module: "Enterprise Risk", tab: "Treatment" } },
              ]},
            ]},
          { id: "sec-it-sec", type: "Section", name: "Information Security", head: "Omar Velasquez", dept: "Information Technology",
            staff: [
              { id: "u-omar", name: "Omar Velasquez", title: "CISO / ISO 27001 Owner", dept: "Information Technology", role: "InfoSec Owner", tasks: [
                { t: "Enforce MFA legacy paths — CA-030 OVERDUE", due: "2026-06-15", status: "Overdue", go: { module: "Corrective Actions" } },
                { t: "Approve SoA changes (A.5.16, A.8.5)", due: "2026-06-26", status: "Open", go: { module: "Information Security", tab: "Statement of Applicability" } },
                { t: "Phishing incident INC-014 RCA", due: "2026-06-18", status: "In Progress", go: { module: "Incidents & Issues" } },
              ]},
            ]},
        ]},
    ]},
  { id: "div-grc", type: "Division", name: "Governance, Risk & Resilience", head: "Amira Hassan",
    children: [
      { id: "dep-grc", type: "Department", name: "GRC Office", head: "Amira Hassan", dept: "GRC",
        children: [
          { id: "sec-grc", type: "Section", name: "Enterprise Risk & Compliance", head: "Amira Hassan", dept: "GRC",
            staff: [
              { id: "u-amira", name: "Amira Hassan", title: "GRC Director", dept: "GRC", role: "GRC Owner", tasks: [
                { t: "Review 3 risks awaiting register entry", due: "2026-06-17", status: "Open", go: { module: "Enterprise Risk", tab: "Assessment Workshop" } },
                { t: "Quarterly compliance evidence review", due: "2026-06-22", status: "In Progress", go: { module: "Compliance Mapping" } },
              ]},
              { id: "u-lena", name: "Lena Kovac", title: "BCM Specialist", dept: "GRC", role: "BCM Specialist", tasks: [
                { t: "Schedule 2026 exercise programme — CA-028", due: "2026-06-20", status: "In Progress", go: { module: "Corrective Actions" } },
                { t: "Approve BIA-IT-01 & BIA-OPS-01", due: "2026-06-23", status: "Open", go: { module: "Business Continuity", tab: "Business Impact Analysis" } },
              ]},
            ]},
        ]},
    ]},
];
export const allStaff = (): StaffMember[] => { const out: StaffMember[] = []; const walk = (n: OrgNode) => { (n.staff || []).forEach(s => out.push(s)); (n.children || []).forEach(walk); }; ORG.forEach(walk); return out; };

/** The person who heads a department, by the department name used on records. */
export const deptHead = (dept: string): string | undefined => ORG.flatMap((d) => d.children ?? []).find((n) => n.dept === dept)?.head;

export const DEPTS: string[] = ["Operations", "Finance", "Information Technology", "Human Capital", "Quality Assurance", "Licensing & Accreditation", "Legal"];

/** Sections within each department (the register's "Section" column) and the short code used in risk and control references. */
export const SECTIONS: Record<string, string[]> = {
  Operations: ["Customer Service", "Examination Delivery", "Facilities & Logistics"],
  Finance: ["Payroll & Treasury", "Procurement & Vendor", "Budgeting & Reporting"],
  "Information Technology": ["Infrastructure & Operations", "Information Security", "Applications"],
  "Human Capital": ["Recruitment", "Employee Services", "Learning & Development"],
  "Quality Assurance": ["Certification & Compliance", "Complaints & Feedback", "Internal Quality Audit"],
  "Licensing & Accreditation": ["Provider Registration", "Programme Accreditation"],
  Legal: ["Legal Affairs", "Corporate Governance"],
};
export const SECTION_CODE: Record<string, string> = {
  "Customer Service": "CS", "Examination Delivery": "EX", "Facilities & Logistics": "FL",
  "Payroll & Treasury": "PT", "Procurement & Vendor": "PV", "Budgeting & Reporting": "BR",
  "Infrastructure & Operations": "IO", "Information Security": "SEC", Applications: "APP",
  Recruitment: "REC", "Employee Services": "ES", "Learning & Development": "LD",
  "Certification & Compliance": "CC", "Complaints & Feedback": "CF", "Internal Quality Audit": "QA",
  "Provider Registration": "PR", "Programme Accreditation": "ACC",
  "Legal Affairs": "LA", "Corporate Governance": "CG",
};
/** Short code for a section; falls back to initials for one that is not in the list. */
export const sectionCode = (section: string): string => SECTION_CODE[section] ?? (section.match(/\b[A-Za-z]/g)?.join("").toUpperCase().slice(0, 4) || "GEN");
