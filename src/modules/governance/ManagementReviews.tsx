"use client";
import { useState } from "react";
import { ClipboardList, Pencil, Plus } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { BandEmpty, CardBand } from "@/components/ui/CardBand";
import { MoreInfo } from "@/components/ui/InfoTip";
import { Disclosure } from "@/components/ui/Reveal";
import { ChangeHistory } from "@/components/workflow/ChangeHistory";
import { REVIEW_INPUTS, type ReviewInput } from "@/lib/assurance";
import { toast } from "@/lib/toast";
import { Dialog, Refusal, SampleTag, areaCls } from "@/modules/admin/parts";
import { Field, ghostBtn, inputCls, primaryBtn } from "@/modules/erm/parts";
import { useAssurance, type Outcome } from "@/store/assurance";
import type { ManagementReview } from "@/types/domain";

const InputsGuide = () => (
  <MoreInfo label="What a review considers">
    <ul className="space-y-1 list-disc pl-4">{REVIEW_INPUTS.map((x) => <li key={x}>{x}</li>)}</ul>
  </MoreInfo>
);

const ReviewForm = ({ review, today, onClose }: { review?: ManagementReview; today: string; onClose: () => void }) => {
  const [input, setInput] = useState<ReviewInput>({ date: review?.date ?? today, period: review?.period ?? "", inputs: review?.inputs ?? "", outputs: review?.outputs ?? "" });
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const save = () => {
    const st = useAssurance.getState();
    const res: Outcome = review ? st.amendReview(review.id, input, reason) : st.recordReview(input);
    if (!res.ok) return setError(res.error ?? "The record was refused.");
    toast(review ? `${review.id} amended. The earlier wording is kept in the history.` : `Management review ${res.id} recorded.`, "success");
    onClose();
  };
  return (
    <Dialog wide title={review ? `Amend management review ${review.id}` : "Record a management review"} sub="One record per review: what was considered, and what was decided." onClose={onClose}>
      <div className="space-y-3">
        <div className="grid sm:grid-cols-2 gap-3">
          <Field label="Date of the review"><input type="date" max={today} value={input.date} onChange={(e) => setInput({ ...input, date: e.target.value })} className={inputCls} /></Field>
          <Field label="Period covered"><input value={input.period} onChange={(e) => setInput({ ...input, period: e.target.value })} placeholder="For example: July to December 2026" className={inputCls} /></Field>
        </div>
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-400">Inputs considered</span>
            <InputsGuide />
          </div>
          <textarea rows={5} value={input.inputs} onChange={(e) => setInput({ ...input, inputs: e.target.value })} placeholder="What the review looked at, and the main points of each" className={areaCls} />
        </div>
        <Field label="Outputs: decisions and actions agreed"><textarea rows={5} value={input.outputs} onChange={(e) => setInput({ ...input, outputs: e.target.value })} placeholder="One per line. Add each one that needs following up to the Decisions log as well." className={areaCls} /></Field>
        {review && <Field label="Reason for the amendment"><textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} className={areaCls} /></Field>}
      </div>
      <Refusal>{error}</Refusal>
      <div className="flex justify-end gap-2 mt-4">
        <button type="button" onClick={onClose} className={ghostBtn}>Cancel</button>
        <button type="button" onClick={save} className={primaryBtn}>{review ? "Save the amendment" : "Record the review"}</button>
      </div>
    </Dialog>
  );
};

/** Management review records: the inputs considered and the outputs agreed, one record per review. */
export const ManagementReviews = ({ canRecord }: { canRecord: boolean }) => {
  const reviews = useAssurance((s) => s.reviews);
  const today = new Date().toISOString().slice(0, 10);
  const [form, setForm] = useState<{ id: string | null } | null>(null);
  const rows = [...reviews].sort((a, b) => b.date.localeCompare(a.date));
  const editing = form?.id ? reviews.find((r) => r.id === form.id) : undefined;

  return (
    <div className="space-y-4">
      <Card className="p-5">
        <CardBand icon={ClipboardList} tone="plum" title="Management reviews" count={reviews.length} hint="One record per review: the inputs considered and the outputs agreed."
          right={<div className="flex flex-wrap items-center gap-2"><InputsGuide />{canRecord && <button type="button" onClick={() => setForm({ id: null })} className={primaryBtn}><Plus size={14} /> Record a review</button>}</div>} />
        {rows.length === 0 && <BandEmpty>No management review has been recorded yet.</BandEmpty>}
        <div className="space-y-3" data-reviews>
          {rows.map((r, i) => (
            <Disclosure key={r.id} defaultOpen={i === 0} title={`Review of ${r.date}`} sub={`${r.id} · covers ${r.period} · recorded by ${r.recordedBy}`} badge={r.sample ? <SampleTag /> : undefined}>
              <div className="grid lg:grid-cols-2 gap-3">
                <div className="rounded-xl bg-inset px-4 py-3">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Inputs considered</div>
                  <p className="text-sm text-slate-100 mt-1.5 whitespace-pre-line">{r.inputs}</p>
                </div>
                <div className="rounded-xl bg-inset px-4 py-3">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Outputs: decisions and actions agreed</div>
                  <p className="text-sm text-slate-100 mt-1.5 whitespace-pre-line">{r.outputs}</p>
                </div>
              </div>
              {canRecord && <button type="button" onClick={() => setForm({ id: r.id })} className={`${ghostBtn} mt-3`}><Pencil size={14} /> Amend this record</button>}
              <div className="text-xs font-semibold text-slate-400 uppercase tracking-wide mt-4 mb-2">Change history</div>
              <ChangeHistory entries={r.history} limit={4} />
            </Disclosure>
          ))}
        </div>
      </Card>
      {form && (form.id === null || editing) && <ReviewForm key={form.id ?? "new"} review={editing} today={today} onClose={() => setForm(null)} />}
    </div>
  );
};
