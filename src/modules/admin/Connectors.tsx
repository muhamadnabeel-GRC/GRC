"use client";
import { useState } from "react";
import { Activity, Database, FileText, Play, Plug, PlugZap, Unplug, Users, type LucideIcon } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { CardBand } from "@/components/ui/CardBand";
import { InfoTip, MoreInfo } from "@/components/ui/InfoTip";
import { Disclosure } from "@/components/ui/Reveal";
import { CONNECTORS, canManageConnectors, connectorOf, type ConnectorDef, type ConnectorId, type Finding, type FindingTone } from "@/lib/connectors";
import { dayText } from "@/lib/competence";
import { toast } from "@/lib/toast";
import { Chip, ReasonBox, ghostBtn, primaryBtn, smallBtn, smallGhost } from "@/modules/bcm/ui";
import { useConnectors } from "@/store/connectors";
import { useGrc } from "@/store/grc";
import { SYSTEM_COLORS } from "@/styles/theme";
import { ReadOnlyNote } from "./parts";

const ICON: Record<ConnectorId, LucideIcon> = { cmdb: Database, health: Activity, hr: Users, dms: FileText };
const BAR: Record<FindingTone, string> = { bad: "#b5475f", warn: "#d5a34a", info: "#5b8fc7", ok: "#44a480" };
const SYSTEM_NAME = { erm: "ERM", bcms: "BCMS", isms: "ISMS", all: "All three" } as const;
const plural = (n: number, one: string, many = one + "s") => `${n} ${n === 1 ? one : many}`;
const stamp = (iso: string) => `${dayText(iso)}, ${iso.slice(11, 16)}`;
const say = (res: { ok: true; message: string } | { ok: false; error: string }) => { toast(res.ok ? res.message : res.error, res.ok ? "success" : "error"); return res.ok; };

type Show = "To decide" | "Applied" | "Closed" | "All";

/** One connector: what it reads, where it lands, when it last ran. */
const ConnectorCard = ({ def, admin }: { def: ConnectorDef; admin: boolean }) => {
  const st = useConnectors((s) => s.status[def.id]);
  const open = useConnectors((s) => s.findings.filter((f) => f.connector === def.id && f.status === "To decide").length);
  const last = st.runs[0];
  const Icon = ICON[def.id];
  return (
    <Card className="p-5 flex flex-col" data-connector={def.id}>
      <CardBand icon={Icon} tone={st.connected ? "teal" : "neutral"} title={def.name} hint={`Reads: ${def.source}`}
        right={<span data-connector-status>{st.connected ? <Chip tone="ok"><PlugZap size={11} /> Connected · sample feed</Chip> : <Chip tone="muted">Not connected</Chip>}</span>} />
      <p className="text-sm text-slate-200">{def.purpose}</p>
      <div className="flex flex-wrap items-center gap-1.5 mt-3">
        <span className="text-[11px] uppercase tracking-wide text-slate-500 mr-1">Updates</span>
        {def.feeds.map((f) => (
          <span key={f.label} title={`${f.label}: ${SYSTEM_NAME[f.system]}`} className="inline-flex items-center gap-1.5 text-xs rounded-full border border-line px-2 py-0.5 text-slate-200">
            <span className="w-1.5 h-1.5 rounded-full" style={{ background: SYSTEM_COLORS[f.system].to }} />{f.label}
          </span>
        ))}
      </div>
      <div className="mt-3">
        <MoreInfo label="What a run does">
          <ul className="space-y-1 list-disc pl-4">{def.does.map((d) => <li key={d}>{d}</li>)}</ul>
          <p className="mt-1.5">Once connected to the real system it runs on its own: {def.schedule.toLowerCase()}.</p>
        </MoreInfo>
      </div>
      <div className="mt-auto pt-4">
        <div className="rounded-xl bg-inset px-3 py-2 text-xs text-slate-300" data-last-run>
          {last ? <><span className="font-semibold text-slate-100">Last run {stamp(last.at)}</span> by {last.by}. Read {plural(last.read, "record")}: {last.summary.charAt(0).toLowerCase() + last.summary.slice(1)}.{open ? <> <span className="font-semibold text-amber-300">{plural(open, "finding")} to decide.</span></> : ""}</>
            : st.connected ? "Connected and not run yet. Run it to read the source." : "Connect it to start reading the source."}
        </div>
        {admin && (
          <div className="flex flex-wrap gap-2 mt-3">
            {st.connected ? (
              <>
                <button type="button" data-cmd="sync" className={primaryBtn} onClick={() => say(useConnectors.getState().sync(def.id))}><Play size={14} /> Run now</button>
                <button type="button" data-cmd="disconnect" className={ghostBtn} onClick={() => say(useConnectors.getState().disconnect(def.id))}><Unplug size={14} /> Disconnect</button>
              </>
            ) : <button type="button" data-cmd="connect" className={primaryBtn} onClick={() => say(useConnectors.getState().connect(def.id))}><Plug size={14} /> Connect</button>}
          </div>
        )}
      </div>
    </Card>
  );
};

const FindingRow = ({ f, admin }: { f: Finding; admin: boolean }) => {
  const [closing, setClosing] = useState<"Done" | "Dismissed" | null>(null);
  const c = useConnectors.getState();
  const open = f.status === "To decide";
  return (
    <li data-finding={f.id} data-finding-status={f.status} className="list-row rounded-xl pl-0 pr-3 py-2.5 flex gap-3">
      <span className="w-1 rounded-full flex-shrink-0 self-stretch" style={{ background: BAR[f.tone] }} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-[11px] text-slate-500">{connectorOf(f.connector).name} · {stamp(f.at)}</span>
          {open ? <Chip tone="warn">To decide</Chip> : f.status === "Applied" ? <Chip tone="info" title="The connector made this change itself">Applied</Chip> : <Chip tone={f.status === "Done" ? "ok" : "muted"}>{f.status === "Done" ? "Handled" : "Set aside"}</Chip>}
        </div>
        <div className="text-sm font-medium text-slate-100 mt-0.5">{f.title}</div>
        <div className="text-xs text-slate-400 mt-0.5 leading-relaxed">{f.detail}</div>
        {f.affects.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 mt-2" data-finding-affects>
            <span className="text-[11px] text-slate-500">{f.status === "Applied" ? "Linked" : "Still linked"}</span>
            {f.affects.map((a) => <span key={a.type + a.id} title={a.type} className="text-[11px] rounded-full bg-inset-2 text-slate-300 px-2 py-0.5 max-w-[22rem] truncate">{a.label}</span>)}
          </div>
        )}
        {f.outcome && <div className="text-xs text-slate-300 mt-2"><span className="font-semibold">{f.status === "Done" ? "Handled" : "Set aside"} by {f.closedBy}{f.closedAt ? `, ${stamp(f.closedAt)}` : ""}:</span> {f.outcome}</div>}
        {open && admin && !closing && (
          <div className="flex flex-wrap gap-2 mt-2.5">
            {f.action === "raiseRisk" && <button type="button" data-cmd="raiseRisk" className={smallBtn} onClick={() => say(c.raiseRisk(f.id))}>Raise an asset risk</button>}
            {f.action === "publish" && <button type="button" data-cmd="publish" className={smallBtn} onClick={() => say(c.publish(f.id))}>Publish the approved version</button>}
            <button type="button" data-cmd="handled" className={smallGhost} onClick={() => setClosing("Done")}>Mark as handled</button>
            <button type="button" data-cmd="setAside" className={smallGhost} onClick={() => setClosing("Dismissed")}>Set aside</button>
          </div>
        )}
        {closing && (
          <ReasonBox label={closing === "Done" ? "What was done about it?" : "Why is it being set aside?"} placeholder={closing === "Done" ? "For example: ownership given to the new Head of Operations" : "For example: kept on purpose, agreed with the owner"}
            confirm={closing === "Done" ? "Mark as handled" : "Set aside"} onCancel={() => setClosing(null)} onConfirm={(text) => { if (say(c.close(f.id, closing, text))) setClosing(null); }} />
        )}
      </div>
    </li>
  );
};

/**
 * Administration, Connectors: the systems the solution reads from, and the
 * changes and findings each run produced. Nothing a connector finds is
 * hidden: what it changed itself is listed as applied, and what needs a
 * person is listed until someone closes it with a note.
 */
export const Connectors = () => {
  const user = useGrc((s) => s.user);
  const admin = canManageConnectors(user);
  const findings = useConnectors((s) => s.findings);
  const status = useConnectors((s) => s.status);
  const staff = useConnectors((s) => s.staff);
  const kris = useConnectors((s) => s.kris);
  const [show, setShow] = useState<Show>("To decide");
  const [from, setFrom] = useState<ConnectorId | "all">("all");

  const count = (s: Show) => findings.filter((f) => (s === "All" ? true : s === "Closed" ? f.status === "Done" || f.status === "Dismissed" : f.status === s)).length;
  const shown = findings.filter((f) => (from === "all" || f.connector === from) && (show === "All" ? true : show === "Closed" ? f.status === "Done" || f.status === "Dismissed" : f.status === show));
  const connected = CONNECTORS.filter((c) => status[c.id].connected).length;
  const pick = "rounded-xl border border-slate-700 px-3 py-1.5 text-sm text-slate-100 focus:outline-none focus:border-teal-400";

  return (
    <div className="space-y-4" data-connectors>
      <Card className="p-5">
        <CardBand icon={Plug} tone="teal" title="Connectors" hint="The other systems this solution reads from, so the registers follow what is really in service, who is really in post and what is really published."
          tip={<InfoTip term="Connector" text="A connector reads another system on a schedule and compares it with the records here. What is safe to change is changed and listed as applied. Anything that needs a decision is listed as a finding until someone closes it with a note. Nothing is ever deleted by a connector." />}
          right={<span className="text-xs text-slate-400" data-connected-count>{connected} of {CONNECTORS.length} connected · <span className={count("To decide") ? "font-semibold text-amber-300" : ""}>{plural(count("To decide"), "finding")} to decide</span></span>} />
        <div className="rounded-xl border border-amber-800 bg-amber-950 px-4 py-2.5 text-sm text-slate-200 flex flex-wrap items-center gap-x-3 gap-y-2" data-sample-note>
          <span className="flex-1 min-w-[16rem]"><span className="font-semibold">Sample feeds.</span> In this prototype each connector reads a sample feed that stands in for the real system, with invented records. No outside system is contacted.</span>
          <MoreInfo label="What a live connection needs">
            <ul className="space-y-1 list-disc pl-4">
              <li>The address of the system&apos;s interface (API) and a read-only service account for it.</li>
              <li>The account&apos;s key held on the server, never in the browser. The document library also needs permission to publish.</li>
              <li>The shared database, so runs happen on a schedule and everyone sees the same result.</li>
              <li>A field mapping agreed once: which field at the source is the owner, the department, the end-of-support date.</li>
            </ul>
          </MoreInfo>
        </div>
        {!admin && <div className="mt-3"><ReadOnlyNote>Connectors are set up and run by the Risk Specialist (administrator). You can see what they found.</ReadOnlyNote></div>}
      </Card>

      <div className="grid lg:grid-cols-2 gap-4">
        {CONNECTORS.map((def) => <ConnectorCard key={def.id} def={def} admin={admin} />)}
      </div>

      <Card className="p-5" data-findings>
        <CardBand title="What the connectors found" count={count("To decide")} tone={count("To decide") ? "attention" : "neutral"}
          hint="Each run lists what it changed and what needs a person. A finding stays open until someone closes it with a note."
          right={
            <div className="flex flex-wrap items-center gap-2">
              <select aria-label="Show" data-filter="status" value={show} onChange={(e) => setShow(e.target.value as Show)} className={pick}>
                {(["To decide", "Applied", "Closed", "All"] as const).map((s) => <option key={s} value={s}>{s === "Applied" ? "Applied by the connector" : s === "All" ? "Everything" : s} ({count(s)})</option>)}
              </select>
              <select aria-label="Connector" data-filter="connector" value={from} onChange={(e) => setFrom(e.target.value as ConnectorId | "all")} className={pick}>
                <option value="all">All connectors</option>
                {CONNECTORS.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
          } />
        {findings.length === 0
          ? <p className="text-sm text-slate-400">Nothing yet. Connect a connector and run it: what it changes and what it finds is listed here.</p>
          : shown.length === 0 ? <p className="text-sm text-slate-400">Nothing under this filter.</p>
          : <ul className="space-y-2">{shown.map((f) => <FindingRow key={f.id} f={f} admin={admin} />)}</ul>}
      </Card>

      {staff.length > 0 && (
        <Disclosure title="Staff list held" sub="As last read from the human resources system" badge={String(staff.length)}>
          <div className="overflow-x-auto">
            <table className="w-full text-sm" data-staff-list>
              <thead><tr className="text-left text-xs text-slate-400"><th className="py-2 pr-4 font-medium">Staff no.</th><th className="py-2 pr-4 font-medium">Name</th><th className="py-2 pr-4 font-medium">Title</th><th className="py-2 pr-4 font-medium">Department</th><th className="py-2 font-medium">Status</th></tr></thead>
              <tbody>
                {staff.map((r) => (
                  <tr key={r.staffNo} className="border-t border-line">
                    <td className="py-2 pr-4 font-mono text-xs text-slate-400">{r.staffNo}</td><td className="py-2 pr-4 text-slate-100">{r.name}</td><td className="py-2 pr-4 text-slate-300">{r.title}</td><td className="py-2 pr-4 text-slate-300">{r.dept}</td>
                    <td className="py-2"><Chip tone={r.status === "Left" ? "bad" : r.status === "Moved" ? "warn" : r.status === "Joined" ? "info" : "muted"}>{r.status}{r.status !== "Active" ? ` · ${dayText(r.effective)}` : ""}</Chip></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Disclosure>
      )}

      {kris.length > 0 && (
        <Disclosure title="Indicators kept by service health" sub="They also appear under Enterprise Risk, KRI Monitoring, for the risk each is linked to" badge={String(kris.length)}>
          <ul className="divide-y divide-[rgba(44,46,58,0.08)]" data-connector-kris>
            {kris.map((k) => (
              <li key={k.name} className="flex flex-wrap items-center justify-between gap-3 py-2 text-sm">
                <span className="min-w-0"><span className="text-slate-100">{k.name}</span><span className="block text-[11px] text-slate-500">{k.risk ? `Linked to ${k.risk}` : "Asset not linked to an enterprise risk"} · target {k.green}</span></span>
                <span className="flex items-center gap-2"><span className="font-semibold text-slate-100 tabular-nums">{k.value}%</span><Chip tone={k.status === "Red" ? "bad" : k.status === "Amber" ? "warn" : "ok"}>{k.status}</Chip></span>
              </li>
            ))}
          </ul>
        </Disclosure>
      )}
    </div>
  );
};
