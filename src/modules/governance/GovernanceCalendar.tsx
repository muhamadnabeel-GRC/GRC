"use client";
import { Fragment, useMemo, useState } from "react";
import { CalendarCheck, CalendarDays, CalendarPlus, ChevronDown, ChevronRight, Pencil } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { BandEmpty, CardBand } from "@/components/ui/CardBand";
import { MoreInfo } from "@/components/ui/InfoTip";
import { ChangeHistory } from "@/components/workflow/ChangeHistory";
import { CYCLE_KINDS, GOV_KINDS, GOV_RULE, PROGRAMME_KINDS, calendarSummary, doneWord, eventStatus, eventStatusLabel, isMeeting, isProgramme, kindNoun, type HeldInput } from "@/lib/assurance";
import { toast } from "@/lib/toast";
import { Dialog, Refusal, SampleTag, areaCls } from "@/modules/admin/parts";
import { Field, ghostBtn, inputCls, primaryBtn, selectCls } from "@/modules/erm/parts";
import { useAssurance, type Outcome } from "@/store/assurance";
import type { GovEvent, GovEventKind, GovEventStatus } from "@/types/domain";

const CHIP: Record<GovEventStatus, string> = { Planned: "bg-inset-2 text-slate-300", Held: "bg-emerald-900 text-emerald-300", Overdue: "bg-rose-900 text-rose-300" };

const SHOWS = ["Everything", "Meetings and reports", "Programme plan"] as const;
type Show = (typeof SHOWS)[number];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

type Form =
  | { type: "held" | "correct" | "move"; event: GovEvent }
  | { type: "add" };

/* ─────────────────────────── Forms ─────────────────────────── */

const HeldForm = ({ event, correcting, today, onClose }: { event: GovEvent; correcting: boolean; today: string; onClose: () => void }) => {
  const meeting = isMeeting(event.kind);
  const noun = kindNoun(event.kind), done = doneWord(event.kind).toLowerCase();
  const [input, setInput] = useState<HeldInput>({ date: event.held?.date ?? (event.due <= today ? event.due : today), attendees: event.held?.attendees ?? "", decisions: event.held?.decisions ?? "" });
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const save = () => {
    const st = useAssurance.getState();
    const res: Outcome = correcting ? st.correctHeld(event.id, input, reason) : st.recordHeld(event.id, input);
    if (!res.ok) return setError(res.error ?? "The record was refused.");
    toast(correcting ? "Record corrected. The earlier wording is kept in the history." : `Recorded as ${done}.`, "success");
    onClose();
  };
  return (
    <Dialog wide title={`${correcting ? "Correct the record" : `Record the ${noun} as ${done}`}: ${event.title}`} sub={GOV_RULE[event.kind]} onClose={onClose}>
      <div className="space-y-3">
        <Field label={`Date the ${noun} was ${done}`}><input type="date" max={today} value={input.date} onChange={(e) => setInput({ ...input, date: e.target.value })} className={`${inputCls} max-w-[12rem]`} /></Field>
        {meeting && <Field label="Who attended"><textarea rows={2} value={input.attendees} onChange={(e) => setInput({ ...input, attendees: e.target.value })} placeholder="Names or roles, separated by commas" className={areaCls} /></Field>}
        <Field label={meeting ? "Decisions taken" : noun === "activity" ? "Outcome (optional)" : "Summary (optional)"}><textarea rows={4} value={input.decisions} onChange={(e) => setInput({ ...input, decisions: e.target.value })} placeholder={meeting ? "One decision per line. Write “None” if no decision was taken." : "What was reported, in a line or two"} className={areaCls} /></Field>
        {meeting && !correcting && <p className="text-xs text-slate-500">A decision that needs following up is added separately under Decisions, where it gets an owner and a due date.</p>}
        {correcting && <Field label="Reason for the correction"><textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} className={areaCls} /></Field>}
      </div>
      <Refusal>{error}</Refusal>
      <div className="flex justify-end gap-2 mt-4">
        <button type="button" onClick={onClose} className={ghostBtn}>Cancel</button>
        <button type="button" onClick={save} className={primaryBtn}>{correcting ? "Save the correction" : "Save the record"}</button>
      </div>
    </Dialog>
  );
};

const MoveForm = ({ event, onClose }: { event: GovEvent; onClose: () => void }) => {
  const [due, setDue] = useState(event.due);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const save = () => {
    const res = useAssurance.getState().rescheduleEvent(event.id, due, reason);
    if (!res.ok) return setError(res.error ?? "The change was refused.");
    toast(`Due date moved to ${due}.`, "success");
    onClose();
  };
  return (
    <Dialog title={`Move the due date: ${event.title}`} sub={`Due ${event.due} now. The old date stays in the history.`} onClose={onClose}>
      <Field label="New due date"><input type="date" value={due} onChange={(e) => setDue(e.target.value)} className={`${inputCls} max-w-[12rem]`} /></Field>
      <Field label="Reason for moving it" className="mt-3"><textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} className={areaCls} /></Field>
      <Refusal>{error}</Refusal>
      <div className="flex justify-end gap-2 mt-4">
        <button type="button" onClick={onClose} className={ghostBtn}>Cancel</button>
        <button type="button" onClick={save} className={primaryBtn}>Move the date</button>
      </div>
    </Dialog>
  );
};

const AddForm = ({ today, onClose }: { today: string; onClose: () => void }) => {
  const [kind, setKind] = useState<GovEventKind>("Risk Committee meeting");
  const [title, setTitle] = useState("");
  const [due, setDue] = useState(today);
  const [error, setError] = useState("");
  const save = () => {
    const res = useAssurance.getState().scheduleEvent({ kind, title, due });
    if (!res.ok) return setError(res.error ?? "The item was refused.");
    toast(`${res.id} added to the calendar.`, "success");
    onClose();
  };
  return (
    <Dialog title="Add an item to the calendar" sub="For a meeting or report outside the yearly cycle, such as an extra committee meeting." onClose={onClose}>
      <Field label="Kind"><select value={kind} onChange={(e) => setKind(e.target.value as GovEventKind)} className={selectCls}>{GOV_KINDS.map((k) => <option key={k}>{k}</option>)}</select></Field>
      <p className="text-xs text-slate-500 mt-1">{GOV_RULE[kind]}</p>
      <Field label="Title" className="mt-3"><input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="For example: Extra Risk Committee meeting on the appetite limit" className={inputCls} /></Field>
      <Field label="Due date" className="mt-3"><input type="date" value={due} onChange={(e) => setDue(e.target.value)} className={`${inputCls} max-w-[12rem]`} /></Field>
      <Refusal>{error}</Refusal>
      <div className="flex justify-end gap-2 mt-4">
        <button type="button" onClick={onClose} className={ghostBtn}>Cancel</button>
        <button type="button" onClick={save} className={primaryBtn}>Add to the calendar</button>
      </div>
    </Dialog>
  );
};

/* ─────────────────────────── The calendar ─────────────────────────── */

/** The framework's yearly cycle of meetings and reports: what is due, what was held and what is overdue. */
export const GovernanceCalendar = ({ canRecord }: { canRecord: boolean }) => {
  const calendar = useAssurance((s) => s.calendar);
  const today = new Date().toISOString().slice(0, 10);
  const years = useMemo(() => [...new Set(calendar.map((e) => e.due.slice(0, 4)))].sort(), [calendar]);
  const thisYear = today.slice(0, 4);
  const [year, setYear] = useState<string | null>(null);
  const shownYear = year && years.includes(year) ? year : years.includes(thisYear) ? thisYear : years[years.length - 1] ?? thisYear;
  const [openId, setOpenId] = useState<string | null>(null);
  const [form, setForm] = useState<Form | null>(null);

  const [show, setShow] = useState<Show>("Everything");
  // A month where everything is done stays folded until it is asked for, so the eye goes to what is still open.
  const [monthOpen, setMonthOpen] = useState<Record<string, boolean>>({});
  const inYear = calendar.filter((e) => e.due.startsWith(shownYear));
  const rows = inYear.filter((e) => show === "Everything" || (show === "Programme plan") === isProgramme(e.kind)).sort((a, b) => a.due.localeCompare(b.due) || a.id.localeCompare(b.id));
  const sum = calendarSummary(rows, today);
  const nextYear = years.length ? Number(years[years.length - 1]) + 1 : Number(thisYear);

  const addCycle = () => {
    const res = useAssurance.getState().addCycle(nextYear);
    if (!res.ok) return toast(res.error ?? "The cycle was refused.", "error");
    toast(`The ${nextYear} cycle and programme plan are on the calendar. Move any date that does not suit.`, "success");
    setYear(String(nextYear));
  };

  return (
    <Card className="p-5">
      <CardBand icon={CalendarDays} tone="progress" title="Governance calendar" hint="The year at a glance: the meetings and reports the framework requires, and the activities of the programme plan, with whether each one happened."
        right={<MoreInfo label="The yearly cycle"><div className="font-semibold">Required by the framework</div><ul className="mt-1 space-y-1 list-disc pl-4">{CYCLE_KINDS.map((k) => <li key={k}>{GOV_RULE[k]}</li>)}</ul><div className="font-semibold mt-2">Programme plan</div><ul className="mt-1 space-y-1 list-disc pl-4">{PROGRAMME_KINDS.map((k) => <li key={k}><span className="font-medium">{k}:</span> {GOV_RULE[k]}</li>)}</ul><div className="mt-2">An item is overdue when its due date has passed and nothing has been recorded for it. No reminder is sent: the calendar shows it.</div></MoreInfo>} />

      <div className="flex flex-wrap items-center gap-2 mb-4">
        <div className="flex flex-wrap gap-1" role="tablist" aria-label="Year">
          {years.map((y) => (
            <button key={y} type="button" role="tab" aria-selected={y === shownYear} onClick={() => { setYear(y); setOpenId(null); }}
              className={`text-sm rounded-lg px-3 py-1.5 font-medium transition-colors ${y === shownYear ? "bg-teal-900 text-teal-200" : "text-slate-400 hover:text-slate-200"}`}>{y}</button>
          ))}
        </div>
        <div className="flex flex-wrap gap-1.5 text-xs ml-1" data-calendar-summary>
          <span className={`rounded-full px-2.5 py-1 font-medium ${sum.Overdue ? CHIP.Overdue : "bg-inset-2 text-slate-400"}`}>{sum.Overdue} overdue {sum.Overdue === 1 ? "item" : "items"}</span>
          <span className={`rounded-full px-2.5 py-1 font-medium ${CHIP.Planned}`}>{sum.Planned} planned</span>
          <span className={`rounded-full px-2.5 py-1 font-medium ${CHIP.Held}`}>{sum.Held} done</span>
        </div>
        {canRecord && (
          <div className="flex flex-wrap gap-2 ml-auto">
            <button type="button" onClick={addCycle} className={ghostBtn}><CalendarPlus size={14} /> Add the {nextYear} cycle and plan</button>
            <button type="button" onClick={() => setForm({ type: "add" })} className={ghostBtn}><CalendarPlus size={14} /> Add one item</button>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1.5 mb-3" data-calendar-show>
        {SHOWS.map((f) => {
          const count = f === "Everything" ? inYear.length : inYear.filter((e) => (f === "Programme plan") === isProgramme(e.kind)).length;
          return (
            <button key={f} type="button" aria-pressed={show === f} onClick={() => { setShow(f); setOpenId(null); }}
              className={`text-xs rounded-full px-2.5 py-1 font-medium border ${show === f ? "border-teal-400 bg-teal-900 text-teal-200" : "border-line text-slate-400 hover:text-slate-200"}`}>{f} {count}</button>
          );
        })}
      </div>

      {rows.length === 0 && <BandEmpty>Nothing is on the calendar for {shownYear}.</BandEmpty>}
      <ul className="space-y-1.5" data-gov-calendar>
        {rows.map((e, idx) => {
          const month = e.due.slice(0, 7), firstOfMonth = idx === 0 || rows[idx - 1].due.slice(0, 7) !== month;
          const inMonth = rows.filter((x) => x.due.slice(0, 7) === month);
          const monthShown = monthOpen[month] ?? (month === today.slice(0, 7) || inMonth.some((x) => !x.held));
          const status = eventStatus(e, today);
          const open = openId === e.id;
          const meeting = isMeeting(e.kind);
          return (
            <Fragment key={e.id}>
            {firstOfMonth && (
              <li data-month={month} className={idx === 0 ? "" : "pt-2"}>
                <button type="button" aria-expanded={monthShown} onClick={() => setMonthOpen({ ...monthOpen, [month]: !monthShown })} className="w-full flex items-center gap-2 px-1 py-1 rounded-lg hover:bg-inset text-left">
                  <span className="text-slate-400">{monthShown ? <ChevronDown size={14} /> : <ChevronRight size={14} />}</span>
                  <span className="text-sm font-semibold text-slate-100">{MONTHS[Number(month.slice(5)) - 1]}</span>
                  <span className={`text-xs ${inMonth.every((x) => x.held) ? "text-emerald-300" : "text-slate-500"}`}>{inMonth.filter((x) => x.held).length} of {inMonth.length} done</span>
                  <span aria-hidden="true" className="flex-1 border-t border-line" />
                </button>
              </li>
            )}
            {monthShown && (
            <li data-event={e.id} data-status={status} className={`rounded-xl border ${open ? "border-teal-400/60" : "border-line"} bg-white/60`}>
              <button type="button" onClick={() => setOpenId(open ? null : e.id)} aria-expanded={open} className="w-full text-left px-3.5 py-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl hover:bg-inset transition-colors">
                <span className="text-slate-400 flex-shrink-0">{open ? <ChevronDown size={15} /> : <ChevronRight size={15} />}</span>
                <span className="font-mono text-xs text-slate-400 w-[5.5rem] flex-shrink-0">{e.due}</span>
                <span className="min-w-[12rem] flex-1">
                  <span className="text-sm text-slate-100">{e.title}</span>
                  {e.sample && <span className="ml-2 align-middle"><SampleTag /></span>}
                </span>
                <span className="text-[11px] text-slate-500 whitespace-nowrap hidden md:inline">{e.kind}</span>
                {e.held && <span className="text-xs text-slate-400 whitespace-nowrap">{doneWord(e.kind).toLowerCase()} {e.held.date}</span>}
                <span className={`text-xs rounded-full px-2 py-0.5 font-medium whitespace-nowrap ${CHIP[status]}`}>{eventStatusLabel(e, today)}{status === "Overdue" ? ` since ${e.due}` : ""}</span>
              </button>
              {open && (
                <div className="reveal px-4 pb-4 pt-1 border-t border-line">
                  <p className="text-xs text-slate-400 mt-2">{GOV_RULE[e.kind]}</p>
                  {e.held ? (
                    <dl className="grid sm:grid-cols-2 gap-2 mt-3 text-sm">
                      <div className="rounded-lg bg-inset px-3 py-2"><dt className="text-[11px] text-slate-500">{doneWord(e.kind)} on</dt><dd className="text-slate-100">{e.held.date} <span className="text-xs text-slate-400">· recorded by {e.held.recordedBy}</span></dd></div>
                      {meeting && <div className="rounded-lg bg-inset px-3 py-2"><dt className="text-[11px] text-slate-500">Attendees</dt><dd className="text-slate-100">{e.held.attendees || "Not recorded"}</dd></div>}
                      <div className="rounded-lg bg-inset px-3 py-2 sm:col-span-2"><dt className="text-[11px] text-slate-500">{meeting ? "Decisions taken" : isProgramme(e.kind) ? "Outcome" : "Summary"}</dt><dd className="text-slate-100 whitespace-pre-line">{e.held.decisions || "None recorded"}</dd></div>
                    </dl>
                  ) : (
                    <p className="text-sm text-slate-300 mt-2">{status === "Overdue" ? `This was due on ${e.due} and nothing has been recorded for it.` : `Due on ${e.due}. Nothing to record yet.`}</p>
                  )}
                  {canRecord && (
                    <div className="flex flex-wrap gap-2 mt-3">
                      {!e.held && <button type="button" onClick={() => setForm({ type: "held", event: e })} className={primaryBtn}><CalendarCheck size={14} /> Record as {doneWord(e.kind).toLowerCase()}</button>}
                      {!e.held && <button type="button" onClick={() => setForm({ type: "move", event: e })} className={ghostBtn}><CalendarDays size={14} /> Move the due date</button>}
                      {e.held && <button type="button" onClick={() => setForm({ type: "correct", event: e })} className={ghostBtn}><Pencil size={14} /> Correct the record</button>}
                    </div>
                  )}
                  <div className="mt-4">
                    <div className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-2">Change history</div>
                    <ChangeHistory entries={e.history} limit={4} />
                  </div>
                </div>
              )}
            </li>
            )}
            </Fragment>
          );
        })}
      </ul>

      {form?.type === "add" && <AddForm today={today} onClose={() => setForm(null)} />}
      {form && form.type === "move" && <MoveForm event={form.event} onClose={() => setForm(null)} />}
      {form && (form.type === "held" || form.type === "correct") && <HeldForm event={form.event} correcting={form.type === "correct"} today={today} onClose={() => setForm(null)} />}
    </Card>
  );
};
