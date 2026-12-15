"use client";
import { useState, type ReactNode } from "react";
import { CalendarClock, History, Pencil, Scale } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { CardBand } from "@/components/ui/CardBand";
import { InfoTip } from "@/components/ui/InfoTip";
import { ChangeHistory } from "@/components/workflow/ChangeHistory";
import { ATTENTION_LEVELS } from "@/lib/methodology";
import { CATEGORY_GROUPS } from "@/lib/riskTaxonomy";
import { appetiteSummary } from "@/lib/riskWorkflow";
import { appetiteStatement, levelsAboveAppetite, type SettingsPatch } from "@/lib/settings";
import { toast } from "@/lib/toast";
import { AttentionPill, Field, ghostBtn, inputCls, primaryBtn, selectCls } from "@/modules/erm/parts";
import { useGrc } from "@/store/grc";
import type { GrcSettings, ResidualClass } from "@/types/domain";
import { Dialog, ReadOnlyNote, Refusal, areaCls } from "./parts";

type RuleKey = keyof SettingsPatch;

interface RuleDef {
  key: RuleKey;
  label: string;
  /** What the rule does, shown on hover. */
  tip: string;
  value: (s: GrcSettings) => ReactNode;
}

/** Least serious first: the order in which a limit is chosen. */
const LIMIT_CHOICES: ResidualClass[] = [...ATTENTION_LEVELS].reverse();
const months = (n: number) => `${n} ${n === 1 ? "month" : "months"}`;
const days = (n: number, word = "day") => `${n} ${n === 1 ? word : `${word}s`}`;

const APPETITE_RULES: RuleDef[] = [
  { key: "appetiteLimit", label: "Appetite limit", tip: "The highest residual level that is still within appetite. A risk released above this level needs an approved mitigation plan or an approved acceptance.", value: (s) => <AttentionPill level={s.appetiteLimit} /> },
  { key: "noAcceptanceGroups", label: "Categories that can never be accepted", tip: "A risk above appetite in one of these categories must be treated. Acceptance cannot be requested for it.", value: (s) => (s.noAcceptanceGroups.length ? s.noAcceptanceGroups.join(", ") : "None") },
  { key: "treatmentMonths", label: "Time allowed for treatment", tip: "Counted from the day a risk is found above appetite. After this, treatment shows as overdue and an extension has to go to the Risk Committee.", value: (s) => months(s.treatmentMonths) },
  { key: "acceptanceMaxMonths", label: "Longest acceptance", tip: "An acceptance ends on its expiry date at the latest this long after it is requested. It then has to be decided again.", value: (s) => months(s.acceptanceMaxMonths) },
];

const TIMING_RULES: RuleDef[] = [
  {
    key: "reviewMonths", label: "Time between reviews", tip: "How often a registered risk is reviewed, by its residual level. The next review date is set when an assessment is released or a review is completed.",
    value: (s) => (
      <span className="flex flex-wrap gap-x-4 gap-y-1">
        {ATTENTION_LEVELS.map((l) => <span key={l} className="whitespace-nowrap"><span className="text-slate-400">{l}:</span> {months(s.reviewMonths[l])}</span>)}
      </span>
    ),
  },
  { key: "headReminderDays", label: "Days before a Department Head is reminded", tip: "A new risk waiting for the Department Head shows as overdue in their work list after this many days.", value: (s) => days(s.headReminderDays) },
  { key: "rcaBusinessDays", label: "Working days for the incident report and root cause", tip: "Working days (Monday to Friday) a department has to send the incident report and root cause to the Risk Specialist.", value: (s) => days(s.rcaBusinessDays, "working day") },
];

const ALL_RULES = [...APPETITE_RULES, ...TIMING_RULES];

/* ─────────────────────────── The change form ─────────────────────────── */

const NumberBox = ({ value, onChange, unit, label }: { value: number; onChange: (n: number) => void; unit: string; label: string }) => (
  <div className="flex items-center gap-2">
    <input type="number" min={1} value={Number.isFinite(value) ? value : ""} onChange={(e) => onChange(e.target.value === "" ? NaN : Number(e.target.value))} aria-label={label} className={`${inputCls} max-w-[7rem]`} />
    <span className="text-sm text-slate-400 mt-1">{unit}</span>
  </div>
);

const ChangeRule = ({ rule, settings, onClose }: { rule: RuleDef; settings: GrcSettings; onClose: () => void }) => {
  const risks = useGrc((s) => s.risks);
  const [draft, setDraft] = useState<SettingsPatch>({ [rule.key]: settings[rule.key] });
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const today = new Date().toISOString().slice(0, 10);

  const save = () => {
    const res = useGrc.getState().updateSettings(draft, reason);
    if (!res.ok) return setError(res.error ?? "The change was refused.");
    toast(`${rule.label} changed. The rules are now version ${useGrc.getState().settings.version}.`, "success");
    onClose();
  };

  const editor = (): ReactNode => {
    switch (rule.key) {
      case "appetiteLimit": {
        const limit = draft.appetiteLimit ?? settings.appetiteLimit;
        const now = appetiteSummary(risks, settings, today).above;
        const then = appetiteSummary(risks, { ...settings, appetiteLimit: limit }, today).above;
        return (
          <>
            <Field label="Highest level that is still within appetite">
              <select value={limit} onChange={(e) => setDraft({ appetiteLimit: e.target.value as ResidualClass })} className={selectCls}>
                {LIMIT_CHOICES.map((l) => <option key={l}>{l}</option>)}
              </select>
            </Field>
            <p className="text-sm text-slate-300 mt-3 rounded-xl bg-inset px-3 py-2">{appetiteStatement({ appetiteLimit: limit, treatmentMonths: settings.treatmentMonths })}</p>
            <p className="text-xs text-slate-400 mt-2">
              Risks in the register above appetite today: <b className="text-slate-100">{now}</b>
              {limit !== settings.appetiteLimit && <> · with this limit: <b className="text-slate-100">{then}</b></>}. The new limit applies to every released assessment as soon as it is saved.
            </p>
          </>
        );
      }
      case "noAcceptanceGroups": {
        const chosen = draft.noAcceptanceGroups ?? settings.noAcceptanceGroups;
        const toggle = (g: string) => setDraft({ noAcceptanceGroups: chosen.includes(g) ? chosen.filter((x) => x !== g) : CATEGORY_GROUPS.filter((x) => x === g || chosen.includes(x)) });
        return (
          <fieldset>
            <legend className="text-xs font-medium text-slate-400 mb-1.5">Tick each category where a risk above appetite must be treated and can never be accepted</legend>
            <div className="grid grid-cols-2 gap-1.5">
              {CATEGORY_GROUPS.map((g) => (
                <label key={g} className="flex items-center gap-2 rounded-lg bg-inset px-3 py-2 text-sm text-slate-100 cursor-pointer">
                  <input type="checkbox" checked={chosen.includes(g)} onChange={() => toggle(g)} /> {g}
                </label>
              ))}
            </div>
          </fieldset>
        );
      }
      case "reviewMonths": {
        const rm = draft.reviewMonths ?? settings.reviewMonths;
        return (
          <div className="space-y-2">
            {ATTENTION_LEVELS.map((l) => (
              <div key={l} className="flex items-center justify-between gap-3">
                <AttentionPill level={l} />
                <NumberBox value={rm[l]} onChange={(n) => setDraft({ reviewMonths: { ...rm, [l]: n } })} unit="months" label={`Months between reviews for ${l}`} />
              </div>
            ))}
          </div>
        );
      }
      default: {
        const key = rule.key;
        const unit = key === "headReminderDays" ? "days" : key === "rcaBusinessDays" ? "working days" : "months";
        return (
          <Field label={rule.label}>
            <NumberBox value={draft[key] ?? settings[key]} onChange={(n) => setDraft({ [key]: n })} unit={unit} label={rule.label} />
          </Field>
        );
      }
    }
  };

  return (
    <Dialog title={`Change: ${rule.label}`} sub={rule.tip} onClose={onClose}>
      {editor()}
      <Field label="Reason for the change" className="mt-4">
        <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} placeholder="For example: the Risk Committee decision it follows, with its date" className={areaCls} />
      </Field>
      <p className="text-xs text-slate-500 mt-1.5">The change, the reason, your name and the time are kept in the change history and the Activity Log.</p>
      <Refusal>{error}</Refusal>
      <div className="flex justify-end gap-2 mt-4">
        <button type="button" onClick={onClose} className={ghostBtn}>Cancel</button>
        <button type="button" onClick={save} className={primaryBtn}>Save the change</button>
      </div>
    </Dialog>
  );
};

/* ─────────────────────────── The rules page ─────────────────────────── */

const RuleRows = ({ rules, settings, canChange, onChange }: { rules: RuleDef[]; settings: GrcSettings; canChange: boolean; onChange: (k: RuleKey) => void }) => (
  <dl className="divide-y divide-[rgba(44,46,58,0.08)]">
    {rules.map((r) => (
      <div key={r.key} data-rule={r.key} className="py-3 flex flex-wrap items-center gap-x-4 gap-y-1.5">
        <dt className="text-sm text-slate-300 w-full sm:w-72 flex items-center gap-1.5">{r.label} <InfoTip term={r.label} text={r.tip} /></dt>
        <dd className="text-sm font-medium text-slate-100 flex-1 min-w-[10rem]">{r.value(settings)}</dd>
        {canChange && (
          <button type="button" onClick={() => onChange(r.key)} aria-label={`Change: ${r.label}`} className="text-xs font-semibold rounded-full border border-line bg-white px-3 py-1.5 text-slate-100 hover:border-teal-400 inline-flex items-center gap-1.5 transition-colors">
            <Pencil size={12} /> Change
          </button>
        )}
      </div>
    ))}
  </dl>
);

/** The rules the workflow applies, with a change form for the Risk Specialist and the full history of changes. */
export const Rules = () => {
  const settings = useGrc((s) => s.settings);
  const user = useGrc((s) => s.user);
  const canChange = user.role === "GRC Administrator";
  const [editing, setEditing] = useState<RuleKey | null>(null);
  const rule = ALL_RULES.find((r) => r.key === editing);
  const last = settings.history[settings.history.length - 1];
  const above = levelsAboveAppetite(settings);

  return (
    <div className="space-y-4">
      {!canChange && <ReadOnlyNote>You can read these rules. Only the Risk Specialist can change them, and every change needs a reason.</ReadOnlyNote>}

      <Card className="p-5">
        <CardBand icon={Scale} tone="teal" title="Risk appetite" hint="When a risk is above appetite, and what has to follow."
          right={<span className="text-xs text-slate-400" data-rules-version={settings.version}>Rules version <b className="text-slate-100">{settings.version}</b>{last ? ` · last changed ${last.at.slice(0, 10)} by ${last.by}` : " · opening rules, not changed yet"}</span>} />
        <div className="rounded-xl px-4 py-3 mb-2" style={{ background: "rgba(40,161,145,0.07)", border: "1px solid rgba(40,161,145,0.2)" }}>
          <p className="text-sm text-slate-100" data-appetite-statement>{appetiteStatement(settings)}</p>
          {above.length > 0 && <div className="flex flex-wrap items-center gap-1.5 mt-2 text-xs text-slate-400">Above appetite: {above.map((l) => <AttentionPill key={l} level={l} />)}</div>}
        </div>
        <RuleRows rules={APPETITE_RULES} settings={settings} canChange={canChange} onChange={setEditing} />
      </Card>

      <Card className="p-5">
        <CardBand icon={CalendarClock} tone="progress" title="Reviews and time limits" hint="How often risks are reviewed, and how long people have to act." />
        <RuleRows rules={TIMING_RULES} settings={settings} canChange={canChange} onChange={setEditing} />
      </Card>

      <Card className="p-5">
        <CardBand icon={History} tone="neutral" title="Change history of the rules" hint="Every change, with who made it, when, the reason and the old and new values." count={settings.history.length} />
        <ChangeHistory entries={settings.history} empty="No rule has been changed yet. These are the opening rules (version 1)." />
      </Card>

      {rule && <ChangeRule key={rule.key} rule={rule} settings={settings} onClose={() => setEditing(null)} />}
    </div>
  );
};
