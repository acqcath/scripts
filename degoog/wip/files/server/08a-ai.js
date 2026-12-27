// ----- server/08a-ai.js: the AI ask every feature uses (aiAsk: our own OpenAI-compatible client, else ct-vision's chat) -----
// ===== AI ask: English-only rule, own client (AICL), ct-vision fallback =====
// The model ai-summary is set to (on this PC, free), called through ai-summary's own provider code, so every
// provider it supports works here with its URL, key and model. null when ai-summary isn't installed or has no model.
// v172 ⚑ ("the ai summary shouldnt be off"): no ai-summary model (or it fails) -> ct-vision's own chat model
// v237 ⚑ ("my ai should always be in english"): every text the AI writes for the page is English, whatever the
// language of the search or of the results it reads (names and quoted titles stay as written)
export const EN_RULE = " Always write in English, whatever the language of the search or the results; names and titles stay as written.";
export const enMsgs = (messages) => { let done = false; const out = messages.map((m) => (!done && m.role === "system" && (done = true) ? { ...m, content: String(m.content) + EN_RULE } : m)); return done ? out : [{ role: "system", content: EN_RULE.trim() }, ...out]; };
// task 278 (Alex: only the 35B answers; "if the big one not available then just say on degoog it aint avialble"): every
// ask goes to the 35B in Basalt (server/08-vision visChat); no other model steps in, so ai-summary's model is not asked
const aiAsk = async (messages, maxTokens = 1500, meta = null) => visChat(enMsgs(messages), Math.min(maxTokens, 800), 60000, meta);
// Our own small OpenAI-compatible client (task 123): base URL, key, model and timeout are this plugin's Settings fields
// (AICL, set in configure); no read of ai-summary's folder or its provider code, so a degoog update can't break it.
// No model set -> null (aiAsk then falls to ct-vision's chat model). No thinking: a fallback answer must be quick.
export const AICL = { base: "", key: "", model: "", timeout: 60 }; // empty until configure() sets it (schema defaults: Ollama on this PC)
export const aiClSet = (s) => {
  const t = (v, d) => (v === undefined || v === null ? d : String(v).trim());
  AICL.base = t(s && s.aiBase, "http://host.docker.internal:11435/v1").replace(/\/+$/, "");
  AICL.key = t(s && s.aiKey, "");
  AICL.model = t(s && s.aiModel, "qwen3:8b");
  const n = Number(s && s.aiTimeout);
  AICL.timeout = n >= 5 && n <= 300 ? n : 60;
};
export const aiSummaryAsk = async (messages, maxTokens = 1500) => {
  if (!AICL.base || !AICL.model) return null;
  const ab = new AbortController();
  const t = setTimeout(() => ab.abort(), AICL.timeout * 1000);
  try {
    const url = /\/v\d+$/.test(AICL.base) ? `${AICL.base}/chat/completions` : `${AICL.base}/v1/chat/completions`;
    const r = await fetch(url, {
      method: "POST", signal: ab.signal,
      headers: { "content-type": "application/json", ...(AICL.key ? { authorization: `Bearer ${AICL.key}` } : {}) },
      body: JSON.stringify({ model: AICL.model, messages, max_tokens: maxTokens, temperature: 0, stream: false, reasoning_effort: "none" }),
    });
    if (!r.ok) return null;
    const j = await r.json();
    const out = String(j?.choices?.[0]?.message?.content || "").replace(/<think>[\s\S]*?<\/think>/g, "").trim();
    return out || null;
  } catch { return null; } finally { clearTimeout(t); }
};
