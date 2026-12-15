"use client";
import { useRef } from "react";
import { FileText, Paperclip, X } from "lucide-react";
import { EVIDENCE_MAX_KB, EVIDENCE_TYPES, evidenceProblem } from "@/lib/incidents";
import { toast } from "@/lib/toast";

export interface PickedFile { name: string; sizeKb: number }

export const fileSize = (kb: number) => (kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${kb} KB`);
export const EVIDENCE_RULE = `Accepted: ${EVIDENCE_TYPES.join(", ")}, up to ${EVIDENCE_MAX_KB / 1024} MB each.`;

/** Button and list for choosing evidence files. Files that are the wrong type, too large or already listed are refused with the reason. */
export const EvidenceUpload = ({ files, onChange, taken = [], label = "Upload evidence" }: { files: PickedFile[]; onChange: (next: PickedFile[]) => void; taken?: string[]; label?: string }) => {
  const input = useRef<HTMLInputElement>(null);
  const add = (list: FileList | null) => {
    if (!list) return;
    const next = [...files];
    for (const f of Array.from(list)) {
      const sizeKb = Math.max(1, Math.ceil(f.size / 1024));
      const problem = evidenceProblem(f.name, sizeKb);
      if (problem) toast(problem, "error");
      else if (taken.includes(f.name) || next.some((x) => x.name === f.name)) toast(`“${f.name}” is already on this action. Rename the new file so both can be told apart.`, "error");
      else next.push({ name: f.name, sizeKb });
    }
    if (next.length !== files.length) onChange(next);
    if (input.current) input.current.value = "";
  };
  return (
    <div data-evidence-upload className="flex flex-wrap items-center gap-2">
      <input ref={input} type="file" multiple hidden data-f="evidence-files" accept={EVIDENCE_TYPES.map((x) => `.${x}`).join(",")} onChange={(e) => add(e.target.files)} />
      <button type="button" onClick={() => input.current?.click()} className="inline-flex items-center gap-1.5 rounded-xl border border-dashed border-teal-400/60 bg-teal-500/[0.06] px-3 py-2 text-xs font-medium text-teal-200 hover:bg-teal-500/[0.12] transition-colors">
        <Paperclip size={14} /> {label}
      </button>
      {files.map((f, i) => (
        <span key={f.name} data-picked-file className="inline-flex items-center gap-1.5 rounded-full bg-inset-2 border border-line px-2.5 py-1 text-xs text-slate-200">
          <FileText size={12} className="text-slate-400" /> {f.name} <span className="text-slate-500">{fileSize(f.sizeKb)}</span>
          <button type="button" aria-label={`Remove ${f.name}`} className="text-slate-500 hover:text-slate-100" onClick={() => onChange(files.filter((_, j) => j !== i))}><X size={12} /></button>
        </span>
      ))}
      {files.length === 0 && <span className="text-[11px] text-slate-500">No file chosen for this update.</span>}
    </div>
  );
};
