/**
 * Connectors: what the solution reads from other systems, and what it does
 * with it. Each connector compares a feed from its source system with the
 * records held here and answers with two things: the changes that are safe
 * to make straight away (a new asset, a changed owner, an indicator reading)
 * and findings a person has to decide (an asset out of support, a risk owner
 * who has left, a document whose published copy is out of date).
 *
 * The rules are pure: the same feed against the same records gives the same
 * answer, and a second run changes nothing. Nothing is ever deleted: a
 * retired asset stays in the inventory, marked, with what still depends on it.
 */
import type { CompetenceState } from "@/lib/competence";
import type { Asset, ChangeEntry, InfosecRisk, Kri, PolicyDoc, RAG, Risk } from "@/types/domain";

export type ConnectorId = "cmdb" | "health" | "hr" | "dms";
export type SystemKey = "erm" | "bcms" | "isms" | "all";

export interface ConnectorDef {
  id: ConnectorId;
  name: string;
  /** The kind of system it reads */
  source: string;
  /** Where in the solution its data lands */
  feeds: { label: string; system: SystemKey }[];
  /** One line: what it is for */
  purpose: string;
  /** What a run does, step by step */
  does: string[];
  /** How often it would run once connected to the real system */
  schedule: string;
}

export const CONNECTORS: ConnectorDef[] = [
  {
    id: "cmdb", name: "Asset inventory", source: "Configuration management database (CMDB)",
    feeds: [{ label: "Asset register", system: "isms" }, { label: "Asset risks", system: "isms" }, { label: "Enterprise risks", system: "erm" }, { label: "Critical processes", system: "bcms" }],
    purpose: "Keeps the information asset register in step with the systems that are really in service.",
    does: [
      "Adds an asset that is in the source system and not yet in the register, for its department to classify.",
      "Updates the owner and department of an asset when they change at the source.",
      "Marks an asset that was retired, and lists the asset risks, enterprise risk and critical processes that still point at it.",
      "Flags an asset that is out of supplier support, or will be within six months, so a risk can be raised.",
    ],
    schedule: "Every night",
  },
  {
    id: "health", name: "Service health", source: "Service monitoring",
    feeds: [{ label: "Key risk indicators", system: "erm" }, { label: "Asset register", system: "isms" }],
    purpose: "Turns the availability of each monitored service into a key risk indicator.",
    does: [
      "Reads the availability of each service over the last 30 days against its target.",
      "Keeps one indicator per service: green on target, amber just under it, red when clearly below.",
      "Makes the enterprise risk linked to the asset due for review when its indicator turns red.",
    ],
    schedule: "Every hour",
  },
  {
    id: "hr", name: "Staff records", source: "Human resources system",
    feeds: [{ label: "Risk owners", system: "erm" }, { label: "Asset owners", system: "isms" }, { label: "Champions", system: "all" }],
    purpose: "Brings in joiners, leavers and moves, so nothing stays owned by someone who has gone.",
    does: [
      "Holds the current staff list: name, title, department and status.",
      "When someone leaves, lists the risks, assets and champion roles still in their name, to be given a new owner.",
      "When someone changes department, flags a champion role they still hold in the old one.",
    ],
    schedule: "Every night",
  },
  {
    id: "dms", name: "Document library", source: "Document management system (DMS)",
    feeds: [{ label: "Policies and procedures", system: "all" }],
    purpose: "Checks that the published copy of each policy and procedure is the version approved here.",
    does: [
      "Compares the version of each document approved here with the copy staff read in the document system.",
      "Flags a published copy that is older, or a document that was never published.",
      "Publishes the approved version to the document system on request.",
      "Flags a document that exists there and not here, to be brought in for review.",
    ],
    schedule: "Every night, and when a document is approved",
  },
];

export const connectorOf = (id: ConnectorId): ConnectorDef => CONNECTORS.find((c) => c.id === id)!;

/* ─────────────────────────── Feeds ─────────────────────────── */

export interface CmdbItem { ci: string; name: string; type: string; owner: string; dept: string; status: "In service" | "Retired"; endOfSupport?: string; endOfService?: string }
export interface HealthReading { ci: string; name: string; /** Percent available over the last 30 days */ availability: number; /** The percent promised */ target: number; incidents: number; trend: number[] }
export interface HrRecord { staffNo: string; name: string; title: string; dept: string; status: "Active" | "Joined" | "Moved" | "Left"; /** The day the status took effect, YYYY-MM-DD */ effective: string; movedFrom?: string }
export interface DmsDocument { ref: string; title: string; version: string; published: string }

/* ─────────────────────────── Findings ─────────────────────────── */

export type FindingTone = "bad" | "warn" | "info" | "ok";
/** Applied: the connector made the change. To decide: a person has to act. Done / Dismissed: a person closed it. */
export type FindingStatus = "Applied" | "To decide" | "Done" | "Dismissed";
export type FindingAction = "raiseRisk" | "publish";
export interface RecordRef { type: "asset" | "asset risk" | "risk" | "process" | "role" | "document" | "indicator" | "person"; id: string; label: string }

export interface Finding {
  /** Stable for one condition, so a second run does not raise it again */
  id: string;
  connector: ConnectorId;
  at: string;
  title: string;
  detail: string;
  tone: FindingTone;
  status: FindingStatus;
  /** The record the finding is about */
  about?: RecordRef;
  /** Other records it touches */
  affects: RecordRef[];
  /** What the solution can do about it in one step */
  action?: FindingAction;
  /** Set when a person closed it: what was done */
  outcome?: string;
  closedBy?: string;
  closedAt?: string;
}

export interface SyncRun { at: string; by: string; read: number; applied: number; toDecide: number; summary: string }
export interface ConnectorStatus { connected: boolean; connectedAt?: string; connectedBy?: string; runs: SyncRun[] }

/** An indicator the service-health connector keeps: a normal key risk indicator, with where it came from. */
export interface ConnectorKri extends Kri { source: string; asset: string; unit: "%"; readAt: string }

export interface Actor { name: string; title: string; role: string }

/** Connections are set up and run by the administrator. */
export const canManageConnectors = (a: Pick<Actor, "role">): boolean => a.role === "GRC Administrator";

const plural = (n: number, one: string, many = one + "s") => `${n} ${n === 1 ? one : many}`;
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const day = (iso: string) => {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return `${d} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][m - 1]} ${y}`;
};
const daysTo = (from: string, to: string) => Math.round((Date.parse(`${to.slice(0, 10)}T00:00:00Z`) - Date.parse(`${from.slice(0, 10)}T00:00:00Z`)) / 86400000);
const fresh = (found: Finding[], known: Pick<Finding, "id">[]) => found.filter((f) => !known.some((k) => k.id === f.id));
const runOf = (now: string, by: string, read: number, findings: Finding[], summary: string): SyncRun =>
  ({ at: now, by, read, applied: findings.filter((f) => f.status === "Applied").length, toDecide: findings.filter((f) => f.status === "To decide").length, summary });

/* ─────────────────────────── Asset lifecycle ─────────────────────────── */

/** Days before the end of supplier support at which an asset is flagged. */
export const SUPPORT_WARNING_DAYS = 180;

export interface Lifecycle { tone: FindingTone; text: string; detail: string }

/** Where an asset stands in its life, from what the inventory connector last read. Null when there is nothing to say. */
export const assetLifecycle = (a: Pick<Asset, "cmdb" | "cls">, today: string): Lifecycle | null => {
  const c = a.cmdb;
  if (!c) return null;
  if (c.status === "Retired") return { tone: "bad", text: "Retired at source", detail: `Retired in the asset inventory system${c.endOfService ? ` on ${day(c.endOfService)}` : ""}. It stays in this register until what depends on it has been dealt with.` };
  if (c.endOfSupport) {
    const left = daysTo(today, c.endOfSupport);
    if (left < 0) return { tone: "bad", text: "Out of support", detail: `Supplier support ended on ${day(c.endOfSupport)}. Security fixes are no longer issued for it.` };
    if (left <= SUPPORT_WARNING_DAYS) return { tone: "warn", text: `Support ends in ${plural(left, "day")}`, detail: `Supplier support ends on ${day(c.endOfSupport)}. Plan the upgrade or replacement before then.` };
  }
  if (c.added && a.cls?.status === "Not proposed") return { tone: "info", text: "New from the inventory", detail: "Added by the asset inventory connector. Its department proposes the classification." };
  return null;
};

/* ─────────────────────────── Asset inventory (CMDB) ─────────────────────────── */

export interface CmdbContext { assets: Asset[]; ismsRisks: InfosecRisk[]; risks: Pick<Risk, "id" | "title">[]; processes: { id: string; process: string; dept: string }[]; known: Pick<Finding, "id">[] }
export interface CmdbResult { assets: Asset[]; findings: Finding[]; reviewRisks: { id: string; trigger: string; ref: string }[]; run: SyncRun }

const nextAssetId = (existing: Pick<Asset, "id">[]): string => {
  const n = Math.max(0, ...existing.map((r) => parseInt(r.id.replace(/\D/g, ""), 10) || 0)) + 1;
  return `AST-${String(n).padStart(2, "0")}`;
};
const linksOf = (a: Asset, c: CmdbContext): RecordRef[] => [
  ...c.ismsRisks.filter((r) => r.asset === a.name).map((r): RecordRef => ({ type: "asset risk", id: r.id, label: `${r.id} ${r.threat}` })),
  ...(a.erm ? [{ type: "risk" as const, id: a.erm, label: `${a.erm} ${c.risks.find((r) => r.id === a.erm)?.title ?? ""}`.trim() }] : []),
  ...(a.supports ?? []).map((id): RecordRef => ({ type: "process", id, label: c.processes.find((p) => p.id === id)?.process ?? id })),
];

export const syncCmdb = (feed: CmdbItem[], c: CmdbContext, actor: Actor, now: string): CmdbResult => {
  const today = now.slice(0, 10);
  const findings: Finding[] = [];
  const reviewRisks: CmdbResult["reviewRisks"] = [];
  let assets = [...c.assets];
  const push = (f: Omit<Finding, "connector" | "at">) => findings.push({ ...f, connector: "cmdb", at: now });

  for (const item of feed) {
    const at = assets.findIndex((a) => a.cmdb?.ci === item.ci || same(a.name, item.name));
    const source = { ci: item.ci, status: item.status, endOfSupport: item.endOfSupport, endOfService: item.endOfService, syncedAt: now };

    if (at < 0) {
      if (item.status === "Retired") continue; // never held here, already gone there
      const id = nextAssetId(assets);
      const entry: ChangeEntry = { at: now, by: "Asset inventory connector", role: `Run by ${actor.name}`, action: `Added from the asset inventory system (${item.ci}). The department proposes its classification`, to: "Not proposed", changes: [{ field: "Starting ratings", before: "—", after: "C3 I3 A3 · Internal" }] };
      assets = [...assets, { id, name: item.name, type: item.type, owner: item.owner, dept: item.dept, C: 3, I: 3, A: 3, classification: "Internal", crit: "Medium", bia: null, erm: null, rto: "—", rpo: "—", supports: [], cls: { status: "Not proposed", history: [entry] }, cmdb: { ...source, added: true } }];
      push({ id: `cmdb:new:${item.ci}`, title: `New asset added: ${item.name}`, detail: `${item.type} owned by ${item.owner}, ${item.dept}. It is in the register with starting ratings; the Champion or Head of ${item.dept} proposes its classification and the processes it supports.`, tone: "info", status: "Applied", about: { type: "asset", id, label: item.name }, affects: [] });
      continue;
    }

    const before = assets[at];
    let next: Asset = { ...before, cmdb: { ...source, added: before.cmdb?.added } };
    const moved: string[] = [];
    if (item.status === "In service" && !same(before.owner, item.owner)) { moved.push(`owner ${before.owner} to ${item.owner}`); next = { ...next, owner: item.owner }; }
    if (item.status === "In service" && before.dept !== item.dept) { moved.push(`department ${before.dept} to ${item.dept}`); next = { ...next, dept: item.dept }; }
    assets = assets.map((a, i) => (i === at ? next : a));
    if (moved.length) push({ id: `cmdb:owner:${item.ci}:${item.owner}:${item.dept}`, title: `${before.name}: ${moved.length === 1 ? moved[0].split(" ")[0] : "owner and department"} updated`, detail: `Changed at the source: ${moved.join("; ")}.`, tone: "info", status: "Applied", about: { type: "asset", id: before.id, label: before.name }, affects: [] });

    if (item.status === "Retired") {
      const links = linksOf(before, c);
      if (before.erm && before.cmdb?.status !== "Retired") reviewRisks.push({ id: before.erm, trigger: `Asset retired at source: ${before.name}`, ref: before.id });
      push({
        id: `cmdb:retired:${item.ci}`, title: `${before.name} was retired at the source`, tone: links.length ? "bad" : "warn", status: links.length ? "To decide" : "Applied", about: { type: "asset", id: before.id, label: before.name }, affects: links,
        detail: links.length
          ? `It is marked as retired in the register and nothing was removed. Still pointing at it: ${[plural(links.filter((l) => l.type === "asset risk").length, "asset risk"), before.erm ? `enterprise risk ${before.erm} (now due for review)` : "", plural(links.filter((l) => l.type === "process").length, "critical process", "critical processes")].filter((x) => x && !x.startsWith("0 ")).join(", ")}. Close or re-assess the risks, and update the impact analysis of each process that depended on it.`
          : "It is marked as retired in the register. No risk or process points at it.",
      });
      continue;
    }

    const life = assetLifecycle(next, today);
    if (life && item.endOfSupport && life.tone !== "info") {
      push({
        id: `cmdb:support:${item.ci}:${item.endOfSupport}:${life.tone}`, title: `${before.name}: ${life.tone === "bad" ? "out of supplier support" : `supplier support ends on ${day(item.endOfSupport)}`}`,
        detail: `${life.detail} ${life.tone === "bad" ? "Raise an asset risk so the exposure is rated and treated." : "Raise an asset risk now if the replacement is not already planned."}`,
        tone: life.tone, status: "To decide", action: "raiseRisk", about: { type: "asset", id: before.id, label: before.name }, affects: linksOf(before, c).filter((l) => l.type !== "asset risk"),
      });
    }
  }

  // Assets the connector once matched that the source no longer lists at all.
  for (const a of assets) {
    if (a.cmdb && a.cmdb.status !== "Retired" && !feed.some((i) => i.ci === a.cmdb!.ci)) {
      assets = assets.map((x) => (x.id === a.id ? { ...x, cmdb: { ...a.cmdb!, status: "Retired", syncedAt: now } } : x));
      if (a.erm) reviewRisks.push({ id: a.erm, trigger: `Asset removed at source: ${a.name}`, ref: a.id });
      push({ id: `cmdb:removed:${a.cmdb.ci}`, title: `${a.name} is no longer in the source system`, detail: "Its record was removed there. It is marked as retired in the register and nothing was deleted. Check the risks and processes that point at it.", tone: "bad", status: "To decide", about: { type: "asset", id: a.id, label: a.name }, affects: linksOf(a, c) });
    }
  }
  // Assets held here that the source has never listed.
  for (const a of assets) {
    if (!a.cmdb) push({ id: `cmdb:unknown:${a.id}`, title: `${a.name} is not in the source system`, detail: "It is in this register and the asset inventory system does not list it. Either add it there, or confirm that it is kept here only.", tone: "warn", status: "To decide", about: { type: "asset", id: a.id, label: a.name }, affects: [] });
  }

  const news = fresh(findings, c.known);
  const added = news.filter((f) => f.id.startsWith("cmdb:new:")).length;
  const summary = news.length ? [added ? `${plural(added, "asset")} added` : "", `${plural(news.filter((f) => f.status === "To decide").length, "finding")} to decide`].filter(Boolean).join(", ") : "No change since the last run";
  return { assets, findings: news, reviewRisks: reviewRisks.filter((r) => news.some((f) => f.about?.id === r.ref)), run: runOf(now, actor.name, feed.length, news, summary) };
};

/* ─────────────────────────── Service health ─────────────────────────── */

/** How far under its target a service can run and still be amber. */
export const AMBER_BAND = 0.5;

export const healthStatus = (availability: number, target: number): RAG => (availability >= target ? "Green" : availability >= target - AMBER_BAND ? "Amber" : "Red");

export interface HealthContext { assets: Asset[]; kris: ConnectorKri[]; known: Pick<Finding, "id">[] }
export interface HealthResult { kris: ConnectorKri[]; findings: Finding[]; reviewRisks: { id: string; trigger: string; ref: string }[]; run: SyncRun }

export const kriName = (asset: string) => `Availability of ${asset} (last 30 days)`;

export const syncHealth = (feed: HealthReading[], c: HealthContext, actor: Actor, now: string): HealthResult => {
  const findings: Finding[] = [];
  const reviewRisks: HealthResult["reviewRisks"] = [];
  const kris: ConnectorKri[] = [];
  for (const r of feed) {
    const asset = c.assets.find((a) => a.cmdb?.ci === r.ci || same(a.name, r.name));
    if (!asset) {
      findings.push({ id: `health:unknown:${r.ci}`, connector: "health", at: now, title: `${r.name} is monitored and not in the asset register`, detail: "Its availability is being read and there is no asset to attach the indicator to. Run the asset inventory connector, or register the asset.", tone: "warn", status: "To decide", affects: [] });
      continue;
    }
    const status = healthStatus(r.availability, r.target);
    const name = kriName(asset.name);
    const was = c.kris.find((k) => k.name === name)?.status;
    kris.push({ name, risk: asset.erm ?? "", owner: asset.owner, green: `≥ ${r.target}%`, amber: `${(r.target - AMBER_BAND).toFixed(1)}–${r.target}%`, red: `< ${(r.target - AMBER_BAND).toFixed(1)}%`, value: r.availability, status, trend: r.trend, source: "Service monitoring", asset: asset.name, unit: "%", readAt: now });
    if (status === "Green") continue;
    const about: RecordRef = { type: "indicator", id: name, label: name };
    const affects: RecordRef[] = [{ type: "asset", id: asset.id, label: asset.name }, ...(asset.erm ? [{ type: "risk" as const, id: asset.erm, label: asset.erm }] : [])];
    if (status === "Red") {
      if (asset.erm && was !== "Red") reviewRisks.push({ id: asset.erm, trigger: `Indicator in breach: ${name}`, ref: name });
      findings.push({ id: `health:red:${r.ci}:${r.availability}`, connector: "health", at: now, title: `${asset.name}: availability ${r.availability}% against a target of ${r.target}%`, detail: `${plural(r.incidents, "incident")} in the last 30 days. The indicator is red${asset.erm ? ` and enterprise risk ${asset.erm} is now due for review` : "; the asset is not linked to an enterprise risk, so no review was called"}.`, tone: "bad", status: asset.erm ? "Applied" : "To decide", about, affects });
    } else {
      findings.push({ id: `health:amber:${r.ci}:${r.availability}`, connector: "health", at: now, title: `${asset.name}: availability ${r.availability}%, just under the target of ${r.target}%`, detail: `${plural(r.incidents, "incident")} in the last 30 days. The indicator is amber. No review is called until it turns red.`, tone: "warn", status: "Applied", about, affects });
    }
  }
  const news = fresh(findings, c.known);
  const red = kris.filter((k) => k.status === "Red").length, amber = kris.filter((k) => k.status === "Amber").length;
  return { kris, findings: news, reviewRisks: reviewRisks.filter((r) => news.some((f) => f.about?.id === r.ref)), run: runOf(now, actor.name, feed.length, news, `${plural(kris.length, "indicator")} read: ${red} red, ${amber} amber, ${kris.length - red - amber} green`) };
};

/* ─────────────────────────── Staff records (HR) ─────────────────────────── */

export interface HrContext { risks: Pick<Risk, "id" | "title" | "owner" | "controlOwner" | "mitOwner">[]; assets: Pick<Asset, "id" | "name" | "owner">[]; competence: Pick<CompetenceState, "people" | "roles">; staff: HrRecord[]; known: Pick<Finding, "id">[] }
export interface HrResult { staff: HrRecord[]; findings: Finding[]; run: SyncRun }

const heldBy = (name: string, c: HrContext, dept?: string): RecordRef[] => {
  const person = c.competence.people.find((p) => same(p.name, name));
  return [
    ...c.risks.filter((r) => [r.owner, r.controlOwner, r.mitOwner].some((o) => o && same(o, name))).map((r): RecordRef => ({ type: "risk", id: r.id, label: `${r.id} ${r.title}` })),
    ...c.assets.filter((a) => same(a.owner, name)).map((a): RecordRef => ({ type: "asset", id: a.id, label: a.name })),
    ...(person ? c.competence.roles.filter((r) => (!dept || r.dept === dept) && (r.primary.personId === person.id || r.backup.personId === person.id)).map((r): RecordRef => ({ type: "role", id: r.dept, label: `${r.primary.personId === person.id ? "Champion" : "Backup champion"} of ${r.dept}` })) : []),
  ];
};

export const syncHr = (feed: HrRecord[], c: HrContext, actor: Actor, now: string): HrResult => {
  const findings: Finding[] = [];
  const push = (f: Omit<Finding, "connector" | "at">) => findings.push({ ...f, connector: "hr", at: now });
  for (const r of feed) {
    const about: RecordRef = { type: "person", id: r.staffNo, label: r.name };
    if (r.status === "Left") {
      const held = heldBy(r.name, c);
      if (held.length) push({ id: `hr:left:${r.staffNo}`, title: `${r.name} has left: ${plural(held.length, "record")} still in their name`, detail: `${r.title}, ${r.dept}, left on ${day(r.effective)}. Give each record a new owner; until then it has nobody accountable.`, tone: "bad", status: "To decide", about, affects: held });
      else if (c.staff.some((s) => s.staffNo === r.staffNo && s.status !== "Left")) push({ id: `hr:left:${r.staffNo}`, title: `${r.name} has left`, detail: `${r.title}, ${r.dept}, left on ${day(r.effective)}. Nothing here is in their name.`, tone: "info", status: "Applied", about, affects: [] });
    } else if (r.status === "Moved" && r.movedFrom) {
      const roles = heldBy(r.name, c, r.movedFrom).filter((x) => x.type === "role");
      if (roles.length) push({ id: `hr:moved:${r.staffNo}:${r.dept}`, title: `${r.name} moved to ${r.dept} and is still ${roles[0].label}`, detail: `Moved from ${r.movedFrom} on ${day(r.effective)}. Nominate a new holder for the role in ${r.movedFrom}, or confirm that they keep it.`, tone: "warn", status: "To decide", about, affects: roles });
    } else if (r.status === "Joined" && !c.staff.some((s) => s.staffNo === r.staffNo)) {
      push({ id: `hr:joined:${r.staffNo}`, title: `${r.name} joined ${r.dept}`, detail: `${r.title}, from ${day(r.effective)}. Added to the staff list. Include them in the next awareness session.`, tone: "info", status: "Applied", about, affects: [] });
    }
  }
  const news = fresh(findings, c.known);
  const n = (s: HrRecord["status"]) => feed.filter((r) => r.status === s).length;
  return { staff: feed, findings: news, run: runOf(now, actor.name, feed.length, news, `${plural(feed.length, "staff record")} held: ${n("Joined")} joined, ${n("Moved")} moved, ${n("Left")} left`) };
};

/* ─────────────────────────── Document library (DMS) ─────────────────────────── */

export interface DmsContext { policies: Pick<PolicyDoc, "id" | "title" | "version" | "retired" | "approvedBy">[]; known: Pick<Finding, "id">[] }
export interface DmsResult { findings: Finding[]; run: SyncRun; inStep: number }

/** Compares two version numbers written as 1.0, 2.1, 3: negative when a is older. */
export const compareVersions = (a: string, b: string): number => {
  const pa = a.split(".").map((x) => parseInt(x, 10) || 0), pb = b.split(".").map((x) => parseInt(x, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) { const d = (pa[i] ?? 0) - (pb[i] ?? 0); if (d) return d; }
  return 0;
};

export const syncDms = (remote: DmsDocument[], c: DmsContext, actor: Actor, now: string): DmsResult => {
  const findings: Finding[] = [];
  const push = (f: Omit<Finding, "connector" | "at">) => findings.push({ ...f, connector: "dms", at: now });
  let inStep = 0;
  const live = c.policies.filter((p) => !p.retired);
  for (const p of live) {
    const about: RecordRef = { type: "document", id: p.id, label: p.title };
    const copy = remote.find((d) => d.ref === p.id);
    if (!copy) push({ id: `dms:missing:${p.id}:${p.version}`, title: `${p.title}: not published`, detail: `Version ${p.version} is in the library here and the document system has no copy, so staff cannot read it there. Publish it.`, tone: "warn", status: "To decide", action: "publish", about, affects: [] });
    else if (compareVersions(copy.version, p.version) < 0) push({ id: `dms:behind:${p.id}:${p.version}`, title: `${p.title}: the published copy is out of date`, detail: `Staff are reading version ${copy.version}, published on ${day(copy.published)}. The version in force here is ${p.version}. Publish the latest.`, tone: "bad", status: "To decide", action: "publish", about, affects: [] });
    else if (compareVersions(copy.version, p.version) > 0) push({ id: `dms:ahead:${p.id}:${copy.version}`, title: `${p.title}: the published copy is newer than the one here`, detail: `The document system holds version ${copy.version}; the library here holds ${p.version}. A version was published without being approved here. Bring it in and send it for approval.`, tone: "bad", status: "To decide", about, affects: [] });
    else inStep++;
  }
  for (const d of remote) {
    if (!c.policies.some((p) => p.id === d.ref)) push({ id: `dms:unknown:${d.ref}`, title: `${d.title}: in the document system, not in the library`, detail: `Version ${d.version}, published on ${day(d.published)}. Bring it into the library so it is reviewed for risks and kept under approval.`, tone: "warn", status: "To decide", about: { type: "document", id: d.ref, label: d.title }, affects: [] });
  }
  const news = fresh(findings, c.known);
  return { findings: news, inStep, run: runOf(now, actor.name, remote.length + live.length, news, `${inStep} of ${plural(live.length, "document")} in step with the published copy`) };
};

/* ─────────────────────────── Acting on a finding ─────────────────────────── */

/** Closes a finding as a person: handled, with a note on what was done, or set aside with the reason. */
export const closeFinding = (f: Finding, how: "Done" | "Dismissed", note: string, actor: Actor, now: string): { ok: true; finding: Finding } | { ok: false; error: string } => {
  if (!canManageConnectors(actor)) return { ok: false, error: "Only the Risk Specialist (administrator) closes a connector finding." };
  if (f.status !== "To decide") return { ok: false, error: "This finding is already closed." };
  if (!note.trim()) return { ok: false, error: how === "Done" ? "Say what was done, so the next person can see it." : "Say why it is being set aside." };
  return { ok: true, finding: { ...f, status: how, outcome: note.trim(), closedBy: actor.name, closedAt: now } };
};

/** The asset risk a support finding proposes, ready to be saved as a draft and completed by its owner. */
export const supportRiskDraft = (asset: Pick<Asset, "name" | "owner" | "C" | "I" | "A" | "cmdb">, today: string) => {
  const ended = !!asset.cmdb?.endOfSupport && asset.cmdb.endOfSupport < today;
  const when = asset.cmdb?.endOfSupport ? day(asset.cmdb.endOfSupport) : "the date at the source";
  return {
    asset: asset.name, owner: asset.owner,
    threat: "Exploitation of a weakness the supplier no longer fixes",
    vuln: ended ? `Out of supplier support since ${when}: no security fixes are issued` : `Supplier support ends on ${when}: no security fixes after that date`,
    affects: ["C", "I", "A"] as ("C" | "I" | "A")[], impact: Math.min(5, Math.max(asset.C, asset.I, asset.A)), likelihood: ended ? 4 : 3,
    controls: "None recorded yet. Raised from the asset inventory connector.", ctrl: 2,
  };
};
