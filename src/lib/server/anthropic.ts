/**
 * Server-only helpers for the Claude API routes.
 *
 * The key never reaches the browser: the UI calls our own /api/ai routes and
 * these call Anthropic. Set ANTHROPIC_API_KEY in the hosting environment.
 */
import Anthropic from "@anthropic-ai/sdk";
import { NextRequest, NextResponse } from "next/server";

export const AI_MODEL = "claude-opus-5-5";

let client: Anthropic | null = null;
/** null when no key is configured, so routes can answer with a clear message. */
export const getClient = (): Anthropic | null => {
  if (!process.env.ANTHROPIC_API_KEY) return null;
  client ??= new Anthropic();
  return client;
};

export type AiErrorCode = "not_configured" | "forbidden" | "bad_request" | "too_large" | "rate_limited" | "auth" | "refused" | "truncated" | "upstream";

export const aiError = (code: AiErrorCode, message: string, status: number) => NextResponse.json({ error: { code, message } }, { status });

export const notConfigured = () =>
  aiError("not_configured", "The AI service is not connected yet. Add ANTHROPIC_API_KEY in the hosting settings to switch it on.", 503);

/**
 * These routes spend the organization's API budget and have no sign-in in
 * front of them yet, so only accept calls made by the app's own pages.
 */
export const sameOrigin = (req: NextRequest): boolean => {
  const origin = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
};

/** Map SDK errors onto a response the UI can explain in plain language. */
export const fromSdkError = (e: unknown) => {
  if (e instanceof Anthropic.AuthenticationError) return aiError("auth", "The AI key was rejected. Check ANTHROPIC_API_KEY in the hosting settings.", 502);
  if (e instanceof Anthropic.RateLimitError) return aiError("rate_limited", "The AI service is busy. Please try again in a minute.", 429);
  if (e instanceof Anthropic.BadRequestError) return aiError("bad_request", "The AI service could not process this request.", 400);
  if (e instanceof Anthropic.APIError) return aiError("upstream", "The AI service is unavailable right now. Please try again.", 502);
  return aiError("upstream", "The AI request failed. Please try again.", 500);
};
