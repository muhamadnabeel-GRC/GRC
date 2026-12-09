// @ts-nocheck

/* ════════════════════ AI WRITING ASSIST (best-practice framing) ════════════════════ */
export const AI_MODEL = "claude-sonnet-4-20250514";
export const callAI = async (prompt, maxTokens = 700) => {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model: AI_MODEL, max_tokens: maxTokens, messages: [{ role: "user", content: prompt }] }),
  });
  const data = await res.json();
  return (data.content || []).map(c => c.text || "").join("").trim();
};
export const parseJSON = (t) => { try { return JSON.parse(t.replace(/```json|```/g, "").trim()); } catch { return null; } };
