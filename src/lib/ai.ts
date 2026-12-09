/**
 * Browser-side helper for AI assistance. Calls our own /api/ai route, which
 * holds the API key on the server; the browser never talks to the AI provider.
 */
import type { PolicyReviewResult, ReviewInput } from "@/lib/policyReview";
import { basicReview } from "@/lib/policyReview";
import type { PolicyReviewEngine } from "@/types/domain";

export class AiError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

/** Plain-language text for any failure, safe to show to the user. */
export const aiErrorText = (e: unknown): string => (e instanceof AiError ? e.message : "Couldn't reach the AI service. Please try again.");

const post = async <T>(url: string, body: unknown): Promise<T> => {
  let res: Response;
  try {
    res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  } catch {
    throw new AiError("network", "Couldn't reach the AI service. Check your connection and try again.");
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new AiError(data?.error?.code ?? "upstream", data?.error?.message ?? "The AI service is unavailable right now. Please try again.");
  return data as T;
};

type Content = string | Array<Record<string, unknown>>;

/** Ask for a short piece of writing. `input` is a prompt, or message content with an attached file. */
export const callAI = async (input: Content, maxTokens = 700): Promise<string> => {
  const { text } = await post<{ text: string }>("/api/ai", typeof input === "string" ? { prompt: input, maxTokens } : { messages: [{ role: "user", content: input }], maxTokens });
  return text;
};

export const parseJSON = (t: string) => {
  try {
    return JSON.parse(t.replace(/```json|```/g, "").trim());
  } catch {
    return null;
  }
};

/** Read a file into plain text (PDF, Word .docx, .txt, .md). */
export const extractDocumentText = async (file: File): Promise<{ text: string; chars: number; truncated: boolean }> => {
  const form = new FormData();
  form.append("file", file);
  let res: Response;
  try {
    res = await fetch("/api/documents/extract", { method: "POST", body: form });
  } catch {
    throw new AiError("network", "The file could not be uploaded. Check your connection and try again.");
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new AiError("extract", data?.error?.message ?? "This file could not be read. Paste the text instead.");
  return data;
};

/**
 * Review a policy or procedure for the risks it gives rise to. Uses the AI
 * service; if that is not connected yet, falls back to the basic keyword scan
 * and says so through `engine`.
 */
export const reviewPolicy = async (doc: ReviewInput, departments: string[], existing: string[]): Promise<{ engine: PolicyReviewEngine; result: PolicyReviewResult }> => {
  try {
    const result = await post<PolicyReviewResult>("/api/ai/policy-risks", { ...doc, departments, existing });
    return { engine: "ai", result };
  } catch (e) {
    if (e instanceof AiError && e.code === "not_configured") return { engine: "basic", result: basicReview(doc) };
    throw e;
  }
};

/** Whether the AI service is switched on for this deployment. */
export const aiConnected = async (): Promise<boolean> => {
  try {
    const res = await fetch("/api/ai");
    return res.ok && (await res.json()).connected === true;
  } catch {
    return false;
  }
};
