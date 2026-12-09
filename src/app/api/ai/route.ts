/**
 * General AI writing assistance (risk statements, control wording, board
 * narrative, the assistant panel). Browser → this route → Claude.
 */
import type Anthropic from "@anthropic-ai/sdk";
import { NextRequest, NextResponse } from "next/server";
import { AI_MODEL, aiError, fromSdkError, getClient, notConfigured, sameOrigin } from "@/lib/server/anthropic";

export const maxDuration = 60;

const MAX_BODY = 6_000_000; // a small attached PDF, base64-encoded
const MAX_MESSAGES = 24;
// Thinking is always on for this model and shares the output budget, so leave
// room for it on top of the visible answer the caller asked for.
const THINKING_HEADROOM = 3000;
const MAX_OUTPUT = 6000;

interface Body {
  prompt?: string;
  system?: string;
  messages?: Anthropic.MessageParam[];
  maxTokens?: number;
}

/** Lets the UI say whether AI review is switched on, without exposing the key. */
export function GET() {
  return NextResponse.json({ connected: getClient() !== null });
}

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return aiError("forbidden", "This endpoint only accepts requests from the application.", 403);
  const client = getClient();
  if (!client) return notConfigured();

  const raw = await req.text();
  if (raw.length > MAX_BODY) return aiError("too_large", "That is too much content for one request.", 413);
  let body: Body;
  try {
    body = JSON.parse(raw) as Body;
  } catch {
    return aiError("bad_request", "Invalid request.", 400);
  }

  const messages: Anthropic.MessageParam[] = Array.isArray(body.messages) && body.messages.length
    ? body.messages.slice(-MAX_MESSAGES)
    : typeof body.prompt === "string" && body.prompt.trim()
      ? [{ role: "user", content: body.prompt }]
      : [];
  if (!messages.length || messages[messages.length - 1].role !== "user") return aiError("bad_request", "Nothing to send.", 400);

  const wanted = Math.min(Math.max(Number(body.maxTokens) || 800, 200), MAX_OUTPUT);
  try {
    const res = await client.messages.create({
      model: AI_MODEL,
      max_tokens: wanted + THINKING_HEADROOM,
      output_config: { effort: "low" },
      ...(typeof body.system === "string" && body.system ? { system: body.system.slice(0, 20_000) } : {}),
      messages,
    });
    if (res.stop_reason === "refusal") return aiError("refused", "The AI declined to answer this request.", 422);
    const text = res.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("").trim();
    if (!text) return aiError("truncated", "The AI did not return an answer. Please try again.", 502);
    return NextResponse.json({ text });
  } catch (e) {
    return fromSdkError(e);
  }
}
