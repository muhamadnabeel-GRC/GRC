"use client";
import { LifecycleChip } from "@/modules/isms/LifecycleChip";
import { useState, type ReactNode } from "react";
import { Activity, CheckCircle2, ChevronDown, Database, History, Lock, PenLine, ScrollText, Shield, ShieldAlert, X } from "lucide-react";
import { InfoTip } from "@/components/ui/InfoTip";
import { TierBadge } from "@/components/ui/TierBadge";
import { ChangeHistory } from "@/components/workflow/ChangeHistory";
import type { GlossaryKey } from "@/lib/glossary";
import { INFO_CLASSES, LEAD, allowedAsset, classificationLabel, clsOf, ratingsOf, riskStatusLabel } from "@/lib/isms";
import { CRIT_LEVELS, FIELD_LABEL, assetFloor, assetProcesses, assetRisks, critRank, floorViolations } from "@/lib/linkage";
import { residualClass, riskResidual, rtoPriority, tfLabel } from "@/lib/methodology";
import { useGrc } from "@/store/grc";
import { useLinkageContext } from "@/store/useLinkage";
import { RES_COLORS } from "@/styles/theme";
import type { Asset, AssetRatingField, AssetRatings, Risk } from "@/types/domain";
import { SidePanelSurface } from "@/components/ui/SidePanel";
import { TonePill, runAsset, statusTone } from "@/modules/isms/shared";
import { useClassificationGuard } from "@/modules/isms/useClassificationGuard";

interface AssetDrawerProps {
  asset: Asset | null;
  risks: Risk[];
  onClose: () => void;
  openRisk: (r: Risk) => void;
}

const FIELDS: AssetRatingField[] = ["C", "I", "A", "crit"];
const when = (iso?: string) => (iso ? ` on ${iso.slice(0, 10)}` : "");
const ratingLine = (r: AssetRatings) => `Confidentiality ${r.C} · Integrity ${r.I} · Availability ${r.A} · ${r.classification} · ${r.crit}`;
const areaCls = "w-full rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-teal-400";

/** A numbered, boxed section with a plain-language hint. */
const Section = ({ n, title, hint, tip, color, icon, action, children }: { n: number; title: string; hint: string; tip?: GlossaryKey; color: string; icon: ReactNode; action?: ReactNode; children: ReactNode }) => (
  <section className="mt-4 rounded-2xl border border-line bg-inset p-4">
    <div className="flex items-start gap-3">
      <span className="w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0" style={{ background: `${color}22`, color }}>
        {n}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span style={{ color }}>{icon}</span>
          <h4 className="text-sm font-semibold text-slate-100">{title}</h4>
          {tip && <InfoTip k={tip} />}
          {action && <div className="ml-auto">{action}</div>}
        </div>
        <p className="text-xs text-slate-500 mt-0.5">{hint}</p>
      </div>
    </div>
    <div className="mt-3">{children}</div>
  </section>
);

const ResPill = ({ res }: { res: keyof typeof RES_COLORS }) => (
  <span className="flex-shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium whitespace-nowrap" style={{ background: RES_COLORS[res].bg, color: RES_COLORS[res].text }}>
    {res}
  </span>
);

/* ════════════════════════ ASSET DRAWER — one asset, everything it is linked to ════════════════════════ */
export const AssetDrawer = ({ asset: selected, risks, onClose, openRisk }: AssetDrawerProps) => {
  const ctx = useLinkageContext(risks);
  const overrides = useGrc((s) => s.overrides);
  const ismsRisks = useGrc((s) => s.ismsRisks);
  const live = useGrc((s) => (selected ? s.assets.find((a) => a.id === selected.id) : undefined));
  const user = useGrc((s) => s.user);
  const { check, modal } = useClassificationGuard(risks);
  const [draft, setDraft] = useState<(AssetRatings & { reason: string }) | null>(null);
  const [sendBack, setSendBack] = useState<string | null>(null);
  const [whyOpen, setWhyOpen] = useState(false);

  const asset = live ?? selected;
  if (!asset) return null;

  const floor = assetFloor(asset, ctx);
  const violations = floorViolations(asset, ctx);
  const below = new Set(violations.filter((v) => !v.override).map((v) => v.field));
  const overridden = new Set(violations.filter((v) => v.override).map((v) => v.field));
  const procs = assetProcesses(asset, ctx).slice().sort((a, b) => a.rto - b.rto);
  const linkedRisks = assetRisks(asset, ctx);
  const isr = ismsRisks.filter((r) => r.asset === asset.name);
  const history = overrides.filter((o) => o.assetId === asset.id).slice().reverse();
  const cls = clsOf(asset);
  const chip = classificationLabel(asset);
  const can = allowedAsset(asset, user);
  const confirmed = !!cls.confirmedBy;
  const editing = draft !== null;
  const cur: AssetRatings = draft ?? asset;
  /** Start a proposal from what was last proposed (when it was sent back) or from the ratings in force. */
  const startDraft = () => {
    const p = cls.pending;
    setDraft(p ? { C: p.C, I: p.I, A: p.A, classification: p.classification, crit: p.crit, reason: p.reason } : { ...ratingsOf(asset), reason: "" });
  };
  const set = (f: AssetRatingField, v: string) => setDraft((d) => (d ? { ...d, [f]: f === "crit" ? v : Number(v) } : d));
  const propose = () => {
    if (!draft) return;
    const { reason, ...ratings } = draft;
    check(asset, ratings, (r) => {
      if (!runAsset(asset.id, { type: "propose", ...r, reason }, `Sent to the ${LEAD} to confirm`)) return null;
      setDraft(null);
      return asset.id;
    });
  };
  const minOf = (f: AssetRatingField) => (f === "crit" ? (floor.crit === "Low" ? null : floor.crit) : floor[f] > 1 ? floor[f] : null);
  const meets = (f: AssetRatingField) => (f === "crit" ? critRank(cur.crit) >= critRank(floor.crit) : cur[f] >= floor[f]);

  const close = () => {
    setDraft(null);
    setSendBack(null);
    setWhyOpen(false);
    onClose();
  };
  const goRisk = (r: Risk) => {
    close();
    openRisk(r);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end" onClick={close}>
      <div className="absolute inset-0 bg-inset" />
      <SidePanelSurface width="max-w-xl" className="bg-white p-6">
        {/* ── Header ── */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs text-slate-500">
              <span className="font-mono">{asset.id}</span> · {asset.type} · {asset.dept}
            </div>
            <h3 className="text-xl font-semibold text-slate-100 mt-1 flex items-center gap-2">
              <Database size={18} className="text-violet-300" /> {asset.name}
              <span className={`text-xs rounded-full px-2 py-0.5 font-semibold ${asset.crit === "Critical" ? "bg-rose-500/15 text-rose-300" : asset.crit === "High" ? "bg-amber-500/15 text-amber-300" : "bg-inset text-slate-300"}`}>{asset.crit}</span>
            </h3>
            <div className="text-xs text-slate-400 mt-1.5 flex flex-wrap gap-x-3 gap-y-1">
              <span>Owner: {asset.owner}</span>
              <span>Information class: {asset.classification}</span>
              <span className="inline-flex items-center gap-1">
                Recovers in {asset.rto} <InfoTip k="rto" size={11} />
              </span>
              <span className="inline-flex items-center gap-1">
                Data loss ≤ {asset.rpo} <InfoTip k="rpo" size={11} />
              </span>
            </div>
            <div className="mt-2 empty:hidden"><LifecycleChip asset={asset} detail /></div>
          </div>
          <button onClick={close} className="text-slate-400 hover:text-slate-200 mt-1" aria-label="Close">
            <X size={18} />
          </button>
        </div>

        {/* ── Status banner ── */}
        {below.size > 0 ? (
          <div className="mt-4 rounded-xl border border-rose-400/30 bg-rose-500/10 px-3.5 py-2.5 flex items-center gap-2.5">
            <ShieldAlert size={16} className="text-rose-300 flex-shrink-0" />
            <div className="text-xs text-rose-100 flex-1">
              <b>{below.size === 1 ? "One rating is" : `${below.size} ratings are`} below the minimum.</b> This asset supports critical services, so it must be rated higher, or the lower rating justified.
            </div>
            {!editing && can.has("propose") && (
              <button onClick={startDraft} className="text-xs font-semibold rounded-lg px-2.5 py-1.5 text-rose-100 border border-rose-300/40 hover:bg-rose-500/15 whitespace-nowrap">
                Review
              </button>
            )}
          </div>
        ) : overridden.size > 0 ? (
          <div className="mt-4 rounded-xl border border-amber-400/30 bg-amber-500/10 px-3.5 py-2.5 flex items-center gap-2.5 text-xs text-amber-100">
            <History size={15} className="text-amber-300 flex-shrink-0" /> A justified override is in place for {[...overridden].map((f) => FIELD_LABEL[f]).join(", ")}. See the history at the bottom.
          </div>
        ) : (
          <div className="mt-4 rounded-xl border border-emerald-400/20 bg-emerald-500/[0.07] px-3.5 py-2.5 flex items-center gap-2.5 text-xs text-emerald-100">
            <CheckCircle2 size={15} className="text-emerald-300 flex-shrink-0" /> Ratings meet every minimum set by what depends on this asset.
          </div>
        )}

        {/* ── 1 · Ratings ── */}
        <Section
          n={1}
          title="How important is it?"
          hint="Rated 1 to 5 for confidentiality, integrity and availability. Minimums come from the processes and risks linked to it."
          tip="minimum"
          color="#86495f"
          icon={<Lock size={14} />}
          action={
            editing ? (
              <button onClick={() => setDraft(null)} className="text-xs text-slate-400 hover:text-slate-200">
                Cancel
              </button>
            ) : can.has("propose") ? (
              <button onClick={startDraft} className="text-xs text-teal-300 font-semibold flex items-center gap-1 hover:underline whitespace-nowrap">
                <PenLine size={12} /> {confirmed ? "Propose a change" : cls.status === "Returned" ? "Change and propose again" : "Propose the classification"}
              </button>
            ) : undefined
          }
        >
          <div data-classification-status className="mb-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400">
            <TonePill tone={chip.tone}>{chip.label}</TonePill>
            {cls.status === "Confirmed" && <span>{cls.confirmedAt ? `Confirmed by ${cls.confirmedBy}${when(cls.confirmedAt)}` : "Confirmed before this history was kept"}</span>}
            {cls.status === "With information security lead" && <span>Proposed by {cls.proposedBy}{when(cls.proposedAt)}. Waiting for the {LEAD}.</span>}
            {cls.status === "Returned" && <span>Sent back to {asset.dept}. The reason is in the history below.</span>}
            {cls.status === "Not proposed" && <span>Waiting for the Champion or Head of {asset.dept} to propose it. The ratings below are a starting point.</span>}
          </div>
          <div className="grid grid-cols-4 gap-2">
            {FIELDS.map((f) => {
              const min = minOf(f);
              const ok = meets(f);
              const flagged = !editing && below.has(f);
              return (
                <div key={f} className={`rounded-xl p-2.5 text-center border ${flagged ? "border-rose-400/50 bg-rose-500/[0.08]" : "border-line bg-inset"}`}>
                  <div className="text-[11px] text-slate-400 flex items-center justify-center gap-1">
                    {FIELD_LABEL[f]} <InfoTip k={f} size={10} />
                  </div>
                  {editing ? (
                    <select value={String(cur[f])} onChange={(e) => set(f, e.target.value)} className="glass-field mt-1.5 rounded-lg px-1 py-1 text-sm w-full">
                      {(f === "crit" ? CRIT_LEVELS : ["1", "2", "3", "4", "5"]).map((n) => (
                        <option key={n} value={n}>
                          {n}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <div className={`font-semibold text-slate-100 mt-1 ${f === "crit" ? "text-sm py-1" : "text-2xl"}`}>
                      {cur[f]}
                      {f !== "crit" && <span className="text-xs text-slate-500 font-normal">/5</span>}
                    </div>
                  )}
                  <div className={`text-[10px] mt-1 ${min == null ? "text-slate-500" : ok ? "text-emerald-300/80" : "text-rose-300"}`}>{min == null ? "no minimum" : `${ok ? "✓ " : ""}min ${min}`}</div>
                </div>
              );
            })}
          </div>
          {editing && draft && (
            <div className="mt-3 space-y-3">
              <div>
                <div className="text-[11px] text-slate-400 mb-1">Information class</div>
                <select value={draft.classification} onChange={(e) => setDraft({ ...draft, classification: e.target.value })} className="glass-field rounded-lg px-2 py-1.5 text-sm w-full" aria-label="Information class">
                  {INFO_CLASSES.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div>
                <div className="text-[11px] text-slate-400 mb-1">{confirmed ? "Why is the confirmed classification changing? (required)" : "Note for the information security lead (optional)"}</div>
                <textarea value={draft.reason} onChange={(e) => setDraft({ ...draft, reason: e.target.value })} rows={2} className={areaCls} aria-label="Reason for the change" />
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <button onClick={propose} className="btn-primary text-white rounded-xl px-4 py-2 text-sm font-semibold">
                  Send to the information security lead
                </button>
                <span className="text-xs text-slate-500 flex-1 min-w-[12rem]">{confirmed ? "The confirmed classification stays in force until the change is confirmed." : `The ${LEAD} confirms it or sends it back with a reason.`}</span>
              </div>
            </div>
          )}
          {!editing && cls.pending && (
            <div data-classification-pending className="mt-3 rounded-xl bg-amber-900 px-3 py-2.5 text-xs">
              <div className="font-semibold text-amber-300">{cls.status === "Returned" ? "Proposed change, sent back" : "Proposed change, not in force yet"}</div>
              <div className="text-slate-100 mt-1">{ratingLine(cls.pending)}</div>
              <div className="text-slate-300 mt-1">Reason: {cls.pending.reason}</div>
              <div className="text-slate-500 mt-0.5">
                {cls.pending.by}
                {when(cls.pending.at)}
              </div>
            </div>
          )}
          {!editing && (can.has("confirm") || can.has("return") || can.has("withdraw")) && (
            <div className="mt-3">
              {sendBack === null ? (
                <div className="flex flex-wrap gap-2">
                  {can.has("confirm") && (
                    <button onClick={() => runAsset(asset.id, { type: "confirm" }, cls.pending ? "Change confirmed. The new classification is in force" : "Classification confirmed")} className="btn-primary text-white rounded-xl px-4 py-2 text-sm font-semibold">
                      {cls.pending ? "Confirm the change" : "Confirm the classification"}
                    </button>
                  )}
                  {can.has("return") && (
                    <button onClick={() => setSendBack("")} className="rounded-xl border border-slate-700 px-4 py-2 text-sm font-medium text-slate-200 hover:bg-inset-2">
                      Send back
                    </button>
                  )}
                  {can.has("withdraw") && (
                    <button onClick={() => runAsset(asset.id, { type: "withdraw" }, cls.pending ? "Proposed change withdrawn" : "Proposal taken back")} className="rounded-xl border border-slate-700 px-4 py-2 text-sm font-medium text-slate-200 hover:bg-inset-2">
                      {cls.pending ? "Withdraw the proposed change" : "Take the proposal back"}
                    </button>
                  )}
                </div>
              ) : (
                <div>
                  <div className="text-[11px] text-slate-400 mb-1">Why is it going back? (required)</div>
                  <textarea value={sendBack} onChange={(e) => setSendBack(e.target.value)} rows={2} className={areaCls} aria-label="Reason for sending it back" />
                  <div className="flex gap-2 mt-2">
                    <button onClick={() => runAsset(asset.id, { type: "return", reason: sendBack }, `Sent back to ${asset.dept}`) && setSendBack(null)} className="btn-primary text-white rounded-xl px-4 py-2 text-sm font-semibold">
                      Send back
                    </button>
                    <button onClick={() => setSendBack(null)} className="text-xs text-slate-400 hover:text-slate-200">
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
          {!editing && can.size === 0 && <div className="mt-3 text-xs text-slate-500">The classification is proposed by the Champion or Head of {asset.dept} and confirmed by the {LEAD}.</div>}
          {floor.reasons.length > 0 && (
            <div className="mt-3">
              <button onClick={() => setWhyOpen((v) => !v)} className="text-xs text-slate-300 hover:text-teal-200 flex items-center gap-1.5">
                <ChevronDown size={13} className={`transition-transform ${whyOpen ? "" : "-rotate-90"}`} /> Why these minimums?
              </button>
              {whyOpen && (
                <div className="mt-2 grid gap-2">
                  {FIELDS.filter((f) => floor.reasons.some((r) => r.field === f)).map((f) => (
                    <div key={f} className="rounded-lg bg-inset px-3 py-2">
                      <div className="text-[11px] font-semibold text-slate-300">
                        {FIELD_LABEL[f]} · minimum {minOf(f)}
                      </div>
                      <ul className="mt-1 space-y-0.5">
                        {floor.reasons
                          .filter((r) => r.field === f)
                          .map((r, i) => (
                            <li key={i} className="text-[11px] text-slate-400 flex gap-1.5">
                              <span className="text-slate-500">•</span>
                              {r.text}
                            </li>
                          ))}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </Section>

        {/* ── 2 · Dependencies (BCMS) ── */}
        <Section n={2} title="What depends on it" hint="Business processes from the BIA that stop if this asset is unavailable." tip="rto" color="#2c6d81" icon={<Activity size={14} />}>
          {procs.length ? (
            <div className="space-y-1.5">
              {procs.map((p) => {
                const t = rtoPriority(p.rto);
                return (
                  <div key={p.id} className="flex items-center justify-between gap-2 rounded-lg bg-inset px-3 py-2">
                    <div className="min-w-0">
                      <div className="text-sm text-slate-100 truncate">{p.process}</div>
                      <div className="text-[11px] text-slate-500">
                        {p.dept} · {p.critical ? "Critical process" : "Non-critical"}
                      </div>
                    </div>
                    {t && (
                      <span className="text-[10px] rounded-full px-2 py-0.5 font-semibold flex-shrink-0" style={{ color: t.c, background: `${t.c}22` }}>
                        Back within {tfLabel(p.rto)}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="text-xs text-slate-500">No BIA process depends on this asset yet.</div>
          )}
        </Section>

        {/* ── 3 · Risks (ERM + ISMS) ── */}
        <Section n={3} title="Risks linked to it" hint="Enterprise risks it is exposed to, and the security risks assessed on this asset." color="#2e736c" icon={<Shield size={14} />}>
          <div className="text-[11px] font-semibold uppercase tracking-wide text-teal-300/90 flex items-center gap-1">
            Enterprise risks · ERM <InfoTip k="tier" size={10} />
          </div>
          <div className="mt-1.5 space-y-1.5">
            {linkedRisks.length ? (
              linkedRisks.map((r) => (
                <button key={r.id} onClick={() => goRisk(r)} className="w-full text-left flex items-center gap-2 rounded-lg bg-inset px-3 py-2 hover:bg-teal-500/10 transition-colors">
                  <TierBadge tier={r.tier} compact />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm text-slate-100 truncate">{r.title}</span>
                    <span className="block text-[11px] text-slate-500 font-mono">{r.id}</span>
                  </span>
                  <ResPill res={riskResidual(r)} />
                </button>
              ))
            ) : (
              <div className="text-xs text-slate-500">Not linked to any enterprise risk.</div>
            )}
          </div>

          <div className="mt-4 text-[11px] font-semibold uppercase tracking-wide text-violet-300/90 flex items-center gap-1">
            Asset risks · ISMS <InfoTip k="ismsRisk" size={10} />
          </div>
          <div className="mt-1.5 space-y-1.5">
            {isr.length ? (
              isr.map((r) => {
                const parent = r.erm ? risks.find((x) => x.id === r.erm) : undefined;
                return (
                  <div key={r.id} className="rounded-lg bg-inset px-3 py-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] text-slate-500">{r.id}</span>
                      <span className="text-sm text-slate-100 truncate flex-1">{r.threat}</span>
                      <TonePill tone={statusTone(riskStatusLabel(r))}>{riskStatusLabel(r)}</TonePill>
                      <ResPill res={residualClass(r.inherent, r.ctrl)} />
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">Weakness: {r.vuln}</div>
                    <div className="text-[11px] mt-1">
                      {parent ? (
                        <button onClick={() => goRisk(parent)} className="text-teal-300 hover:underline">
                          ↑ Rolls up to {parent.id} · {parent.title}
                        </button>
                      ) : (
                        <span className="text-amber-300">Not in the risk register yet. Link it from Information Security, Risk Assessment.</span>
                      )}
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="text-xs text-slate-500">No security risk assessment recorded for this asset yet.</div>
            )}
          </div>
        </Section>

        {/* ── 4 · Classification history ── */}
        <Section n={4} title="Classification history" hint="Who proposed, confirmed or sent back the classification, and what changed." color="#36837c" icon={<ScrollText size={14} />}>
          <ChangeHistory entries={cls.history} empty="Nothing recorded yet. This classification was in place before the history was kept." limit={4} />
        </Section>

        {/* ── 5 · Override history ── */}
        {history.length > 0 && (
          <Section n={5} title="Override history" hint="Ratings kept below the minimum, with the reason given. Recorded in the audit trail." tip="override" color="#885d29" icon={<History size={14} />}>
            <div className="space-y-1.5">
              {history.map((o) => (
                <div key={o.id} className="rounded-lg border border-amber-500/20 bg-amber-500/5 px-3 py-2 text-xs">
                  <div className="text-slate-200">
                    {FIELD_LABEL[o.field]} kept at <b>{o.chosen}</b> (minimum {o.required})
                  </div>
                  <div className="text-slate-400 mt-0.5">“{o.justification}”</div>
                  <div className="text-slate-500 mt-0.5">
                    {o.actor} · {o.role} · {o.ts.replace("T", " ")}
                  </div>
                </div>
              ))}
            </div>
          </Section>
        )}
      </SidePanelSurface>
      <div onClick={(e) => e.stopPropagation()}>{modal}</div>
    </div>
  );
};
