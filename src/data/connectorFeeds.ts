/**
 * Sample feeds. Each stands in for what a connected system would answer, so
 * the connectors can be shown working without contacting anything. Every
 * name here is invented for the demonstration.
 */
import type { CmdbItem, DmsDocument, HealthReading, HrRecord } from "@/lib/connectors";

export const CMDB_FEED: CmdbItem[] = [
  { ci: "CI-1001", name: "ERP Core", type: "Application", owner: "Jin Park", dept: "Information Technology", status: "In service", endOfSupport: "2027-03-31" },
  { ci: "CI-1002", name: "Identity & Access Service", type: "Application", owner: "Omar Velasquez", dept: "Information Technology", status: "In service", endOfSupport: "2029-06-30" },
  { ci: "CI-1003", name: "CRM System", type: "Cloud Service", owner: "Khalid Rahman", dept: "Operations", status: "Retired", endOfService: "2026-12-01" },
  { ci: "CI-1004", name: "Primary Data Centre", type: "Facility", owner: "Jin Park", dept: "Information Technology", status: "In service" },
  { ci: "CI-1005", name: "HR Records Database", type: "Database", owner: "Hana Yusuf", dept: "Human Capital", status: "In service", endOfSupport: "2026-09-30" },
  { ci: "CI-1006", name: "Document Management Platform", type: "Application", owner: "Priya Nair", dept: "Information Technology", status: "In service", endOfSupport: "2030-01-31" },
  { ci: "CI-1007", name: "Examination Scheduling Service", type: "Cloud Service", owner: "Farah Mansour", dept: "Operations", status: "In service" },
];

export const HEALTH_FEED: HealthReading[] = [
  { ci: "CI-1001", name: "ERP Core", availability: 99.1, target: 99.5, incidents: 3, trend: [99.8, 99.7, 99.6, 99.3, 99.1] },
  { ci: "CI-1002", name: "Identity & Access Service", availability: 99.96, target: 99.9, incidents: 0, trend: [99.95, 99.97, 99.99, 99.95, 99.96] },
  { ci: "CI-1004", name: "Primary Data Centre", availability: 98.2, target: 99.9, incidents: 4, trend: [99.95, 99.9, 99.4, 98.9, 98.2] },
  { ci: "CI-1005", name: "HR Records Database", availability: 99.7, target: 99.0, incidents: 1, trend: [99.6, 99.8, 99.7, 99.7, 99.7] },
];

export const HR_FEED: HrRecord[] = [
  { staffNo: "S-0102", name: "Farah Mansour", title: "Operations Officer", dept: "Operations", status: "Active", effective: "2023-02-01" },
  { staffNo: "S-0107", name: "Tomas Reyes", title: "Quality Officer", dept: "Quality Assurance", status: "Moved", effective: "2026-12-01", movedFrom: "Operations" },
  { staffNo: "S-0061", name: "Khalid Rahman", title: "Head of Operations", dept: "Operations", status: "Left", effective: "2026-11-30" },
  { staffNo: "S-0118", name: "Sara Lin", title: "Finance Officer", dept: "Finance", status: "Active", effective: "2022-09-12" },
  { staffNo: "S-0121", name: "Mariam Saleh", title: "Accountant", dept: "Finance", status: "Active", effective: "2024-01-08" },
  { staffNo: "S-0133", name: "Jin Park", title: "Head of Information Technology", dept: "Information Technology", status: "Active", effective: "2021-05-03" },
  { staffNo: "S-0140", name: "Priya Nair", title: "Systems Engineer", dept: "Information Technology", status: "Active", effective: "2024-06-17" },
  { staffNo: "S-0151", name: "Selim Haddad", title: "HR Business Partner", dept: "Human Capital", status: "Active", effective: "2023-10-02" },
  { staffNo: "S-0164", name: "Maya Ortega", title: "Quality Lead", dept: "Quality Assurance", status: "Active", effective: "2022-03-21" },
  { staffNo: "S-0177", name: "Bilal Chowdhury", title: "Licensing Officer", dept: "Licensing & Accreditation", status: "Active", effective: "2023-07-10" },
  { staffNo: "S-0183", name: "Clara Jensen", title: "Legal Counsel", dept: "Legal", status: "Active", effective: "2026-09-01" },
  { staffNo: "S-0190", name: "Nadia Farouk", title: "Financial Analyst", dept: "Finance", status: "Joined", effective: "2026-12-07" },
];

export const DMS_FEED: DmsDocument[] = [
  { ref: "POL-001", title: "Supplier Selection and Payment Procedure", version: "1.0", published: "2025-01-20" },
  { ref: "POL-002", title: "Examination Delivery Procedure", version: "1.3", published: "2026-04-20" },
  { ref: "DMS-0412", title: "Visitor Access Procedure", version: "1.0", published: "2026-08-14" },
];
