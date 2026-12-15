"use client";
import { Fragment, useState } from "react";
import { Check, ChevronDown, ChevronRight, Mail, Phone, UserPlus, Users, X } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { CardBand } from "@/components/ui/CardBand";
import { Reveal } from "@/components/ui/Reveal";
import { ChangeHistory } from "@/components/workflow/ChangeHistory";
import { deptHead } from "@/data/org";
import {
  BACKUP_MARKERS, SLOT_LABEL, allowedRoles, personOf, slotStatus,
  type Actor, type BackupMarker, type CompetenceState, type DeptRoles, type Person, type RoleSlot, type SlotKind,
} from "@/lib/competence";
import { toast } from "@/lib/toast";
import { ReadOnlyNote, Refusal, SampleTag, areaCls } from "@/modules/admin/parts";
import { Field, ghostBtn, inputCls, primaryBtn, selectCls } from "@/modules/erm/parts";
import { when } from "@/modules/incidents/ui";
import { useCompetence } from "@/store/competence";
import { SubHead, smallBtn } from "./parts";

const GAP_CLS = "inline-flex rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap";

/** One role in the table: the holder's name, or the gap, with contact details on hover. */
const SlotCell = ({ slot, person, pending }: { slot: RoleSlot; person: Person | undefined; pending: Person | undefined }) => {
  const status = slotStatus(slot);
  return (
    <div className="space-y-1">
      {person ? (
        <div className="text-slate-100" title={`${person.email}${person.phone ? ` · ${person.phone}` : ""}`}>{person.name}</div>
      ) : status === "To be nominated" ? (
        <span className={`${GAP_CLS} bg-amber-900 text-amber-300`} data-role-gap>To be nominated</span>
      ) : status === "Not available" ? (
        <span className={`${GAP_CLS} bg-inset-2 text-slate-300`} title={slot.markerReason}>Not available</span>
      ) : null}
      {pending && (
        <div className="text-xs text-slate-300 flex flex-wrap items-center gap-1.5">
          <span className={`${GAP_CLS} bg-teal-900 text-teal-200`}>Awaiting confirmation</span>
          <span title={`${pending.email}${pending.phone ? ` · ${pending.phone}` : ""}`}>{pending.name}</span>
        </div>
      )}
    </div>
  );
};

const Contact = ({ person }: { person: Person }) => (
  <div className="text-xs text-slate-300 space-y-0.5 mt-1">
    <div className="flex items-center gap-1.5"><Mail size={12} className="text-slate-500" /><a href={`mailto:${person.email}`} className="hover:underline" onClick={(e) => e.stopPropagation()}>{person.email}</a></div>
    <div className="flex items-center gap-1.5"><Phone size={12} className="text-slate-500" />{person.phone || "No phone number given"}</div>
  </div>
);

type Form = { type: "nominate"; slot: SlotKind } | { type: "decline"; slot: SlotKind } | { type: "mark" };

const NominateForm = ({ roles, slot, current, specialist, onClose }: { roles: DeptRoles; slot: SlotKind; current: Person | undefined; specialist: boolean; onClose: () => void }) => {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const words = SLOT_LABEL[slot].toLowerCase();
  const save = () => {
    const res = useCompetence.getState().nominate(roles.dept, slot, { name, email, phone, reason });
    if (!res.ok) return setError(res.error ?? "The nomination was refused.");
    toast(specialist ? `${name.trim()} is now the ${words} for ${roles.dept}.` : `${name.trim()} nominated. The Risk Specialist confirms the nomination.`, "success");
    onClose();
  };
  return (
    <Reveal className="rounded-2xl border border-line bg-white/70 p-4 mt-3">
      <div className="text-sm font-semibold text-slate-100">{current ? `Replace ${current.name} as ${words}` : `Nominate the ${words}`} for {roles.dept}</div>
      <p className="text-xs text-slate-400 mt-0.5">
        {specialist ? "A nomination made by the Risk Specialist is confirmed at once." : "The nomination waits for the Risk Specialist to confirm it."}
        {current ? ` ${current.name} keeps the role until the new person is confirmed.` : ""}
      </p>
      <div className="grid sm:grid-cols-3 gap-3 mt-3">
        <Field label="Name"><input value={name} onChange={(e) => setName(e.target.value)} className={inputCls} data-nominate-name /></Field>
        <Field label="Work email"><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} data-nominate-email /></Field>
        <Field label="Phone (optional)"><input value={phone} onChange={(e) => setPhone(e.target.value)} className={inputCls} data-nominate-phone /></Field>
      </div>
      {current && <Field label={`Reason for replacing ${current.name}`} className="mt-3"><textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} className={areaCls} data-nominate-reason /></Field>}
      <Refusal>{error}</Refusal>
      <div className="flex justify-end gap-2 mt-3">
        <button type="button" onClick={onClose} className={ghostBtn}>Cancel</button>
        <button type="button" onClick={save} className={primaryBtn} data-nominate-save>{specialist ? "Nominate and confirm" : "Send the nomination"}</button>
      </div>
    </Reveal>
  );
};

const DeclineForm = ({ roles, slot, nominee, onClose }: { roles: DeptRoles; slot: SlotKind; nominee: string; onClose: () => void }) => {
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const save = () => {
    const res = useCompetence.getState().declineNomination(roles.dept, slot, reason);
    if (!res.ok) return setError(res.error ?? "The step was refused.");
    toast(`Nomination of ${nominee} declined.`, "info");
    onClose();
  };
  return (
    <Reveal className="rounded-2xl border border-line bg-white/70 p-4 mt-3">
      <div className="text-sm font-semibold text-slate-100">Decline the nomination of {nominee}</div>
      <p className="text-xs text-slate-400 mt-0.5">The role goes back to how it was, and the Head of {roles.dept} can nominate someone else.</p>
      <Field label="Reason" className="mt-3"><textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} className={areaCls} /></Field>
      <Refusal>{error}</Refusal>
      <div className="flex justify-end gap-2 mt-3">
        <button type="button" onClick={onClose} className={ghostBtn}>Cancel</button>
        <button type="button" onClick={save} className={primaryBtn}>Decline the nomination</button>
      </div>
    </Reveal>
  );
};

const MarkForm = ({ roles, current, onClose }: { roles: DeptRoles; current: Person | undefined; onClose: () => void }) => {
  const [marker, setMarker] = useState<BackupMarker>(!current && slotStatus(roles.backup) === "To be nominated" ? "Not available" : "To be nominated");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const needsReason = marker === "Not available" || !!current;
  const save = () => {
    const res = useCompetence.getState().markBackup(roles.dept, marker, reason);
    if (!res.ok) return setError(res.error ?? "The change was refused.");
    toast(`Backup champion for ${roles.dept} marked “${marker}”.`, "success");
    onClose();
  };
  return (
    <Reveal className="rounded-2xl border border-line bg-white/70 p-4 mt-3">
      <div className="text-sm font-semibold text-slate-100">{current ? `${current.name} is no longer the backup champion` : "No backup champion is named"} for {roles.dept}</div>
      <div className="grid sm:grid-cols-[14rem_1fr] gap-3 mt-3">
        <Field label="Mark the role as">
          <select value={marker} onChange={(e) => setMarker(e.target.value as BackupMarker)} className={selectCls} data-mark-backup>
            {BACKUP_MARKERS.map((m) => <option key={m}>{m}</option>)}
          </select>
        </Field>
        <Field label={needsReason ? "Reason" : "Reason (optional)"}><textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} className={areaCls} /></Field>
      </div>
      <p className="text-xs text-slate-400 mt-2">{marker === "To be nominated" ? "“To be nominated” shows as a gap, and the Department Head is reminded to nominate someone." : "“Not available” records a decision that the department has no backup for now. It is not counted as a role to fill."}</p>
      <Refusal>{error}</Refusal>
      <div className="flex justify-end gap-2 mt-3">
        <button type="button" onClick={onClose} className={ghostBtn}>Cancel</button>
        <button type="button" onClick={save} className={primaryBtn}>Save</button>
      </div>
    </Reveal>
  );
};

/** One role inside an opened department: who holds it, how to reach them, and the steps this person may take. */
const SlotPanel = ({ state, roles, slot, actor, onForm }: { state: CompetenceState; roles: DeptRoles; slot: SlotKind; actor: Actor; onForm: (f: Form) => void }) => {
  const s = roles[slot];
  const holder = personOf(state, s.personId);
  const nominee = personOf(state, s.pending?.personId);
  const can = allowedRoles(state, roles.dept, slot, actor);
  const status = slotStatus(s);
  const confirm = () => {
    const res = useCompetence.getState().confirmNomination(roles.dept, slot);
    if (!res.ok) return toast(res.error ?? "The step was refused.", "error");
    toast(`${nominee?.name ?? "The nominee"} confirmed as ${SLOT_LABEL[slot].toLowerCase()} for ${roles.dept}.`, "success");
  };
  return (
    <div className="rounded-2xl border border-line bg-white/60 p-4" data-role-slot={slot}>
      <div className="text-xs font-semibold text-slate-400 uppercase tracking-wide">{SLOT_LABEL[slot]}</div>
      {holder ? (
        <>
          <div className="text-sm font-semibold text-slate-100 mt-1 flex items-center gap-2">{holder.name}{holder.sample && <SampleTag />}</div>
          <Contact person={holder} />
          {s.since && <div className="text-xs text-slate-500 mt-1">Confirmed {when(s.since)}</div>}
        </>
      ) : (
        <div className="mt-1">
          <div className={`text-sm font-semibold ${status === "To be nominated" ? "text-amber-300" : "text-slate-200"}`}>{nominee ? "Nobody confirmed yet" : status}</div>
          {s.markerReason && !nominee && <div className="text-xs text-slate-400 mt-0.5">Reason: {s.markerReason}</div>}
        </div>
      )}
      {nominee && s.pending && (
        <div className="mt-3 rounded-xl bg-teal-900 px-3 py-2" data-nomination-pending>
          <div className="text-xs font-semibold text-teal-200">Awaiting confirmation by the Risk Specialist</div>
          <div className="text-sm text-slate-100 mt-0.5">{nominee.name}</div>
          <Contact person={nominee} />
          <div className="text-xs text-slate-400 mt-1">Nominated by {s.pending.by} on {when(s.pending.at)}{s.pending.reason ? `. Reason: ${s.pending.reason}` : ""}</div>
          {(can.has("confirm") || can.has("decline")) && (
            <div className="flex flex-wrap gap-2 mt-2">
              {can.has("confirm") && <button type="button" onClick={confirm} className={primaryBtn} data-confirm-nomination><Check size={14} /> Confirm</button>}
              {can.has("decline") && <button type="button" onClick={() => onForm({ type: "decline", slot })} className={ghostBtn}><X size={14} /> Decline</button>}
            </div>
          )}
        </div>
      )}
      {(can.has("nominate") || can.has("mark")) && (
        <div className="flex flex-wrap gap-2 mt-3">
          {can.has("nominate") && <button type="button" onClick={() => onForm({ type: "nominate", slot })} className={smallBtn} data-nominate={slot}><UserPlus size={13} /> {holder ? "Replace" : "Nominate"}</button>}
          {can.has("mark") && (holder || status !== "Not available") && <button type="button" onClick={() => onForm({ type: "mark" })} className={smallBtn}>{holder ? "Remove from the role" : "Mark as not available"}</button>}
          {can.has("mark") && !holder && status === "Not available" && <button type="button" onClick={() => onForm({ type: "mark" })} className={smallBtn}>Mark as to be nominated</button>}
        </div>
      )}
    </div>
  );
};

/** Who holds each role: the Department Head, the primary champion and the backup champion of every department. */
export const RolesView = ({ state, actor, focus }: { state: CompetenceState; actor: Actor; focus?: string }) => {
  const [openDept, setOpenDept] = useState<string | null>(() => state.roles.find((r) => focus === r.dept || focus?.startsWith(`${r.dept}:`))?.dept ?? null);
  const [form, setForm] = useState<Form | null>(null);
  const toggle = (dept: string) => { setForm(null); setOpenDept(openDept === dept ? null : dept); };
  const gaps = state.roles.filter((r) => slotStatus(r.primary) === "To be nominated" || slotStatus(r.backup) === "To be nominated").length;
  const waiting = state.roles.filter((r) => r.primary.pending || r.backup.pending).length;

  return (
    <Card className="overflow-hidden">
      <CardBand pad={0} flush icon={Users} tone="teal" title="Who holds each role" count={state.roles.length}
        hint={`${gaps} ${gaps === 1 ? "department has" : "departments have"} a role still to be nominated. ${waiting} ${waiting === 1 ? "nomination is" : "nominations are"} awaiting confirmation. Open a department for contact details and its history.`} />
      <div className="overflow-x-auto">
        <table className="w-full text-sm" data-roles>
          <thead>
            <tr className="text-left text-xs text-slate-400 uppercase tracking-wide">
              {["", "Department", "Department Head", "Primary champion", "Backup champion"].map((h, i) => <th key={i} className="px-3 py-3 font-medium whitespace-nowrap">{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {state.roles.map((r) => {
              const open = openDept === r.dept;
              const canAny = (["primary", "backup"] as const).some((k) => allowedRoles(state, r.dept, k, actor).size > 0);
              return (
                <Fragment key={r.dept}>
                  <tr data-roles-row={r.dept} tabIndex={0} aria-expanded={open} onClick={() => toggle(r.dept)} onKeyDown={(e) => { if (e.key === "Enter") toggle(r.dept); }}
                    className="border-t border-slate-700 cursor-pointer hover:bg-inset focus:bg-inset focus:outline-none align-top">
                    <td className="pl-4 pr-1 py-3 text-slate-400">{open ? <ChevronDown size={15} /> : <ChevronRight size={15} />}</td>
                    <td className="px-3 py-3 font-medium text-slate-100 whitespace-nowrap">{r.dept}{r.sample && <span className="ml-2 align-middle"><SampleTag /></span>}</td>
                    <td className="px-3 py-3 text-slate-300 whitespace-nowrap">{deptHead(r.dept) ?? `Head of ${r.dept}`}</td>
                    <td className="px-3 py-3"><SlotCell slot={r.primary} person={personOf(state, r.primary.personId)} pending={personOf(state, r.primary.pending?.personId)} /></td>
                    <td className="px-3 py-3"><SlotCell slot={r.backup} person={personOf(state, r.backup.personId)} pending={personOf(state, r.backup.pending?.personId)} /></td>
                  </tr>
                  {open && (
                    <tr className="border-t border-line bg-inset/40">
                      <td />
                      <td colSpan={4} className="px-3 py-4">
                        <div className="grid md:grid-cols-2 gap-3">
                          <SlotPanel state={state} roles={r} slot="primary" actor={actor} onForm={setForm} />
                          <SlotPanel state={state} roles={r} slot="backup" actor={actor} onForm={setForm} />
                        </div>
                        {!canAny && <div className="mt-3"><ReadOnlyNote>Only the Head of {r.dept} and the Risk Specialist can change who holds these roles. A nomination by the Department Head is confirmed by the Risk Specialist.</ReadOnlyNote></div>}
                        {form?.type === "nominate" && <NominateForm key={form.slot} roles={r} slot={form.slot} current={personOf(state, r[form.slot].personId)} specialist={actor.role === "GRC Administrator"} onClose={() => setForm(null)} />}
                        {form?.type === "decline" && <DeclineForm roles={r} slot={form.slot} nominee={personOf(state, r[form.slot].pending?.personId)?.name ?? "the nominee"} onClose={() => setForm(null)} />}
                        {form?.type === "mark" && <MarkForm roles={r} current={personOf(state, r.backup.personId)} onClose={() => setForm(null)} />}
                        <SubHead>Change history</SubHead>
                        <ChangeHistory entries={r.history} limit={4} empty="No change has been recorded for this department yet." />
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
};
