"use client";
import { useState } from "react";
import { ArrowRight, CheckCircle2, Lightbulb } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { NextHint, Reveal } from "@/components/ui/Reveal";
import { IMPACT_SCALE, LIKELIHOOD_FACTORS, LIKELIHOOD_SCALE, inherentScore, matrixRating } from "@/lib/methodology";
import type { RegisterRow } from "@/lib/riskRegister";
import { toast } from "@/lib/toast";
import { useGrc } from "@/store/grc";
import { RATE_COLORS } from "@/styles/theme";
import { MatrixGrid } from "./MatrixGrid";
import { Box, LevelPill, PickLayout, RiskList, StepHeader, ghostBtn, primaryBtn, useSelectedRisk } from "./parts";

const TO_ASSESS = ["Submitted", "Under Review", "Approved"];

interface Props {
  rows: RegisterRow[];
  deptScope: string | null;
  /** Risk to open first (e.g. arriving from the register). */
  preferred: string | null;
  /** Continue to the Controls step with this risk. */
  onNext: (id: string) => void;
}

const ScaleButtons = ({ scale, value, onPick }: { scale: readonly { v: number; label: string; text?: string }[]; value: number; onPick: (v: number) => void }) => (
  <div className="space-y-1.5">
    {[...scale].reverse().map((s) => (
      <button key={s.v} type="button" onClick={() => onPick(s.v)} aria-pressed={value === s.v} className={`w-full text-left rounded-xl border px-3 py-2 transition-colors flex items-start gap-3 ${value === s.v ? "border-teal-400/70 bg-teal-500/10" : "border-slate-700 hover:border-slate-500"}`}>
        <span className={`w-6 h-6 rounded-full text-xs font-bold flex items-center justify-center flex-shrink-0 ${value === s.v ? "bg-teal-500 text-ink" : "bg-inset-2 text-slate-300"}`}>{s.v}</span>
        <span className="min-w-0">
          <span className={`text-sm font-medium ${value === s.v ? "text-teal-100" : "text-slate-200"}`}>{s.label}</span>
          {s.text && <span className="block text-xs text-slate-400 mt-0.5">{s.text}</span>}
        </span>
      </button>
    ))}
  </div>
);

const IMPACT_HELP: Record<number, string> = {
  1: "Barely noticeable; absorbed in normal work",
  2: "Small, short-lived effect handled within the section",
  3: "Noticeable effect on a service, budget or deadline",
  4: "Serious effect on objectives, services, finances or reputation",
  5: "Threatens the organization's ability to deliver its mandate",
};

const Assessment = ({ row, onNext }: { row: RegisterRow; onNext: (id: string) => void }) => {
  const firstTime = TO_ASSESS.includes(row.lifecycle);
  // A risk that has never been assessed starts blank, so the two questions are answered in turn.
  const [L, setL] = useState(firstTime ? 0 : row.L);
  const [I, setI] = useState(firstTime ? 0 : row.I);
  const scored = L > 0 && I > 0;
  const rating = scored ? matrixRating(L, I) : null;
  const changed = L !== row.L || I !== row.I;

  const save = () => {
    const st = useGrc.getState();
    if (!rating) return;
    st.updateRisk(row.id, { L, I, lifecycle: firstTime ? "Monitoring" : row.lifecycle });
    st.log({ action: "assessed", object: row.id, module: "Enterprise Risk", category: "Assessment", dept: row.dept, detail: `Inherent impact ${I}, likelihood ${L} → ${rating} (score ${inherentScore(L, I)})` });
    toast(`${row.id} assessed: ${rating}`, "success");
  };

  return (
    <div className="space-y-3">
      <Card className="p-4">
        <div className="text-xs text-slate-500 font-mono">{row.id} · {row.ref} · {row.category}</div>
        <div className="text-base font-semibold text-slate-100 mt-0.5">{row.title}</div>
        <p className="text-sm text-slate-400 mt-1">{row.statement}</p>
        <div className="text-xs text-slate-500 mt-2">{row.dept} · {row.section} · {row.process} · owner {row.owner}</div>
      </Card>

      <div className="grid xl:grid-cols-2 gap-3 items-start">
        <Box title="1 · Inherent impact" hint="If this happened with no controls at all, how bad would it be?" color="#8f5f49">
          <ScaleButtons scale={IMPACT_SCALE.map((s) => ({ ...s, text: IMPACT_HELP[s.v] }))} value={I} onPick={setI} />
        </Box>
        {I > 0 ? (
          <Reveal>
            <Box title="2 · Inherent likelihood" hint="With no controls at all, how likely is it to happen?" color="#426278">
              <ScaleButtons scale={LIKELIHOOD_SCALE} value={L} onPick={setL} />
              <div className="mt-3 rounded-xl bg-sky-500/[0.07] border border-sky-400/20 p-3">
                <div className="text-xs font-semibold text-sky-200 flex items-center gap-1.5"><Lightbulb size={12} /> Three things to weigh</div>
                <ul className="mt-1.5 space-y-1">
                  {LIKELIHOOD_FACTORS.map((f) => (
                    <li key={f.k} className="text-xs text-slate-300"><b className="text-slate-100">{f.k}.</b> {f.text}</li>
                  ))}
                </ul>
              </div>
            </Box>
          </Reveal>
        ) : (
          <NextHint label="Inherent likelihood" when="It opens once you choose the impact." />
        )}
      </div>

      {scored && rating ? (
        <Reveal>
          <Box title="3 · Result" hint="Read from the matrix: impact counts for more than likelihood." color="#486f6a">
            <div className="grid md:grid-cols-2 gap-5 items-center">
              <div className="max-w-sm">
                <MatrixGrid active={{ L, I }} onCell={(l, i) => { setL(l); setI(i); }} cell={(l, i) => (l === L && i === I ? "●" : null)} />
              </div>
              <div>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl bg-inset p-3"><div className="text-[11px] text-slate-400">Impact</div><div className="text-xl font-semibold text-slate-100">{I}</div></div>
                  <div className="rounded-xl bg-inset p-3"><div className="text-[11px] text-slate-400">Likelihood</div><div className="text-xl font-semibold text-slate-100">{L}</div></div>
                  <div className="rounded-xl bg-inset p-3"><div className="text-[11px] text-slate-400">Risk score</div><div className="text-xl font-semibold text-slate-100">{inherentScore(L, I)}</div></div>
                </div>
                <div className="mt-3 rounded-xl p-3 text-center" style={{ background: RATE_COLORS[rating].bg }}>
                  <div className="text-[11px]" style={{ color: RATE_COLORS[rating].text }}>Risk rating (inherent)</div>
                  <div className="text-lg font-semibold" style={{ color: RATE_COLORS[rating].text }}>{rating}</div>
                </div>
                <div className="flex flex-wrap gap-2 mt-3">
                  <button onClick={save} disabled={!changed && !firstTime} className={primaryBtn}><CheckCircle2 size={14} /> Save assessment</button>
                  <button onClick={() => onNext(row.id)} className={ghostBtn}>Next: controls <ArrowRight size={14} /></button>
                </div>
                {!changed && !firstTime && <div className="text-xs text-slate-500 mt-2">Saved on the register. Change the impact or likelihood to reassess.</div>}
              </div>
            </div>
          </Box>
        </Reveal>
      ) : (
        I > 0 && <NextHint label="Result" when="The score and the rating appear once you choose the likelihood." />
      )}
    </div>
  );
};

/** Step 2 — inherent impact and likelihood for one risk, read off the matrix and saved to the register. */
export const AssessRisk = ({ rows, deptScope, preferred, onNext }: Props) => {
  const [row, select] = useSelectedRisk(rows, preferred);
  return (
    <div className="space-y-4">
      <StepHeader n={2} title="Assess the risk — impact and likelihood" captured="Assessment Workshop">
        Pick a risk, then choose how bad it would be and how likely it is <b>before</b> any controls. The system adds the two for the risk score and reads the inherent rating from the matrix.
      </StepHeader>
      <PickLayout picked={!!row}>
        <RiskList
          rows={rows}
          selected={row?.id ?? null}
          onSelect={select}
          deptScope={deptScope}
          prompt="Start here: choose the risk you want to assess."
          views={[
            { label: "To assess", test: (r) => TO_ASSESS.includes(r.lifecycle) },
            { label: "All", test: () => true },
          ]}
          badge={(r) => (TO_ASSESS.includes(r.lifecycle) ? <span className="text-[11px] rounded-full px-2 py-0.5 bg-inset-2 text-slate-400 whitespace-nowrap">Not assessed yet</span> : <LevelPill level={r.inherent} />)}
        />
        {row && <Reveal key={row.id}><Assessment row={row} onNext={onNext} /></Reveal>}
      </PickLayout>
    </div>
  );
};
