// Vendor adapters: normalized chat call + usage as reported by the vendor (input_tokens exclude cached tokens).
export const DEFAULT_ENDPOINTS: Record<string, string> = {
  openai: "https://api.openai.com/v1",
  groq: "https://api.groq.com/openai/v1",
  anthropic: "https://api.anthropic.com",
  gemini: "https://generativelanguage.googleapis.com",
  local: "",
  custom: "",
  elevenlabs: "https://api.elevenlabs.io",
};
export const PROVIDER_TYPES = Object.keys(DEFAULT_ENDPOINTS);
const OPENAI_COMPATIBLE = new Set(["openai", "groq", "local", "custom"]);
/** Providers that only do speech (text-to-speech and authorized voice cloning); never used for text routing. */
export const VOICE_TYPES = new Set(["elevenlabs"]);

export class ProviderError extends Error {
  constructor(message: string, public status?: number, public retryable = true) {
    super(message);
  }
}
// deno-lint-ignore no-explicit-any
type P = Record<string, any>;
export interface Msg { role: string; content: string }
export interface ChatResult {
  text: string; input_tokens: number; output_tokens: number; cached_tokens: number;
  usage_reported: boolean; model: string; finish_reason: string; latency_ms: number;
}

// test hook
export let fetchImpl: typeof fetch = (...a) => fetch(...a);
export const setFetch = (f: typeof fetch) => { fetchImpl = f; };

export const endpointOf = (p: P) => String(p.endpoint || DEFAULT_ENDPOINTS[p.provider_type] || "").replace(/\/+$/, "");
const estimate = (s: string) => Math.max(1, Math.floor(s.length / 4));

async function call(url: string, init: RequestInit, timeoutMs = 60000) {
  let res: Response;
  try {
    res = await fetchImpl(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
  } catch (e) {
    throw new ProviderError(`Network error: ${(e as Error).message}`);
  }
  const text = await res.text();
  // deno-lint-ignore no-explicit-any
  let body: any = {};
  try { body = text ? JSON.parse(text) : {}; } catch { body = { raw: text.slice(0, 300) }; }
  if (res.status >= 400) {
    const msg = typeof body?.error === "object" ? body.error.message : body?.error || body?.message || text.slice(0, 300);
    throw new ProviderError(`HTTP ${res.status}: ${msg}`, res.status, [408, 409, 429].includes(res.status) || res.status >= 500);
  }
  return body;
}

// Newer models (e.g. recent Claude and OpenAI reasoning models) reject sampling parameters such as `temperature`.
// The first 400 that names the parameter marks the model, and the call is repeated without it.
const NO_TEMPERATURE = new Set<string>();
async function send(url: string, headers: Record<string, string>, payload: P, model: string, timeoutMs: number, strip: (p: P) => void) {
  const key = `${url}|${model}`;
  if (NO_TEMPERATURE.has(key)) strip(payload);
  try {
    return await call(url, { method: "POST", headers, body: JSON.stringify(payload) }, timeoutMs);
  } catch (e) {
    if (e instanceof ProviderError && e.status === 400 && /temperature|top_p|sampling/i.test(e.message) && !NO_TEMPERATURE.has(key)) {
      NO_TEMPERATURE.add(key);
      strip(payload);
      return await call(url, { method: "POST", headers, body: JSON.stringify(payload) }, timeoutMs);
    }
    throw e;
  }
}

export async function chat(p: P, key: string, model: string, messages: Msg[], maxTokens = 1024, temperature = 0.3, timeoutMs = 60000): Promise<ChatResult> {
  const t0 = performance.now();
  const kind = p.provider_type;
  if (!key && !["local", "custom"].includes(kind)) throw new ProviderError("Provider API key not configured (Ready to Connect)", undefined, false);
  let r: ChatResult;
  if (OPENAI_COMPATIBLE.has(kind)) {
    if (!endpointOf(p)) throw new ProviderError("Endpoint required", undefined, false);
    const headers: Record<string, string> = { "content-type": "application/json" };
    if (key) headers.authorization = `Bearer ${key}`;
    if (p.extra?.organization) headers["OpenAI-Organization"] = p.extra.organization;
    const payload: P = { model, messages, temperature };
    if (kind === "openai" && p.extra?.use_max_completion_tokens !== false) payload.max_completion_tokens = maxTokens;
    else payload.max_tokens = maxTokens;
    const d = await send(`${endpointOf(p)}/chat/completions`, headers, payload, model, timeoutMs, (x) => { delete x.temperature; });
    const c = (d.choices ?? [{}])[0];
    const u = d.usage ?? {};
    const cached = Number(u.prompt_tokens_details?.cached_tokens ?? 0);
    r = { text: c.message?.content ?? "", input_tokens: Math.max(0, Number(u.prompt_tokens ?? 0) - cached),
      output_tokens: Number(u.completion_tokens ?? 0), cached_tokens: cached, usage_reported: !!d.usage,
      model: d.model ?? model, finish_reason: c.finish_reason ?? "", latency_ms: 0 };
  } else if (kind === "anthropic") {
    const system = messages.filter((m) => m.role === "system").map((m) => m.content).join("\n\n");
    const conv = messages.filter((m) => m.role === "user" || m.role === "assistant");
    const payload: P = { model, max_tokens: maxTokens, messages: conv, temperature };
    if (system) payload.system = system;
    const d = await send(`${endpointOf(p)}/v1/messages`, { "x-api-key": key, "anthropic-version": p.extra?.api_version ?? "2023-06-01",
      "content-type": "application/json" }, payload, model, timeoutMs, (x) => { delete x.temperature; });
    const u = d.usage ?? {};
    r = { text: (d.content ?? []).filter((b: P) => b.type === "text").map((b: P) => b.text).join(""),
      input_tokens: Number(u.input_tokens ?? 0) + Number(u.cache_creation_input_tokens ?? 0), output_tokens: Number(u.output_tokens ?? 0),
      cached_tokens: Number(u.cache_read_input_tokens ?? 0), usage_reported: !!d.usage, model: d.model ?? model,
      finish_reason: d.stop_reason ?? "", latency_ms: 0 };
  } else if (kind === "gemini") {
    const system = messages.filter((m) => m.role === "system").map((m) => m.content).join("\n\n");
    const contents = messages.filter((m) => m.role !== "system").map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] }));
    const payload: P = { contents, generationConfig: { maxOutputTokens: maxTokens, temperature } };
    if (system) payload.systemInstruction = { parts: [{ text: system }] };
    const d = await send(`${endpointOf(p)}/v1beta/models/${model}:generateContent`, { "x-goog-api-key": key, "content-type": "application/json" },
      payload, model, timeoutMs, (x) => { delete x.generationConfig.temperature; });
    const c = (d.candidates ?? [{}])[0];
    const u = d.usageMetadata ?? {};
    const cached = Number(u.cachedContentTokenCount ?? 0);
    r = { text: (c.content?.parts ?? []).map((x: P) => x.text ?? "").join(""), input_tokens: Math.max(0, Number(u.promptTokenCount ?? 0) - cached),
      output_tokens: Number(u.candidatesTokenCount ?? 0) + Number(u.thoughtsTokenCount ?? 0), cached_tokens: cached,
      usage_reported: !!d.usageMetadata, model, finish_reason: c.finishReason ?? "", latency_ms: 0 };
  } else {
    throw new ProviderError(`Unsupported provider type ${kind}`, undefined, false);
  }
  if (!r.usage_reported) {
    r.input_tokens = messages.reduce((a, m) => a + estimate(m.content), 0);
    r.output_tokens = estimate(r.text);
  }
  r.latency_ms = Math.round(performance.now() - t0);
  return r;
}

export async function testConnection(p: P, key: string): Promise<{ ok: boolean; message: string; models: string[] }> {
  try {
    const kind = p.provider_type;
    let ids: string[] = [];
    if (OPENAI_COMPATIBLE.has(kind)) {
      if (!endpointOf(p)) return { ok: false, message: "Endpoint required", models: [] };
      if (!key && !["local", "custom"].includes(kind)) return { ok: false, message: "API key not configured (Ready to Connect)", models: [] };
      const d = await call(`${endpointOf(p)}/models`, { headers: key ? { authorization: `Bearer ${key}` } : {} }, 20000);
      ids = (d.data ?? []).map((m: P) => m.id);
    } else if (kind === "anthropic") {
      if (!key) return { ok: false, message: "API key not configured (Ready to Connect)", models: [] };
      const d = await call(`${endpointOf(p)}/v1/models?limit=100`, { headers: { "x-api-key": key, "anthropic-version": p.extra?.api_version ?? "2023-06-01" } }, 20000);
      ids = (d.data ?? []).map((m: P) => m.id);
    } else if (kind === "elevenlabs") {
      if (!key) return { ok: false, message: "API key not configured (Ready to Connect)", models: [] };
      const d = await call(`${endpointOf(p)}/v1/models`, { headers: { "xi-api-key": key } }, 20000);
      ids = (Array.isArray(d) ? d : []).filter((m: P) => m.can_do_text_to_speech !== false).map((m: P) => m.model_id);
    } else if (kind === "gemini") {
      if (!key) return { ok: false, message: "API key not configured (Ready to Connect)", models: [] };
      const d = await call(`${endpointOf(p)}/v1beta/models?pageSize=200`, { headers: { "x-goog-api-key": key } }, 20000);
      ids = (d.models ?? []).map((m: P) => String(m.name ?? "").replace(/^models\//, ""));
    } else return { ok: false, message: "Unsupported provider", models: [] };
    ids = ids.filter(Boolean).sort();
    return { ok: true, message: `Connected — ${ids.length} models available`, models: ids };
  } catch (e) {
    return { ok: false, message: (e as Error).message, models: [] };
  }
}

/* ---------------------------------------------------------------- speech (ElevenLabs adapter) */
// Default model: multilingual (Portuguese, English, Spanish...). Override per provider with extra.tts_model.
export const DEFAULT_TTS_MODEL = "eleven_multilingual_v2";
// Only these model families accept language_code (language enforcement); others infer the language from the text.
const LANG_MODELS = /flash_v2_5|turbo_v2_5|v3/;

export interface SpeechResult { audio: Uint8Array; mime: string; characters: number; model: string; latency_ms: number; seconds: number }

export async function speech(p: P, key: string, o: { voice_id: string; text: string; model?: string; language?: string; stability?: number; similarity?: number; speed?: number }): Promise<SpeechResult> {
  if (!VOICE_TYPES.has(p.provider_type)) throw new ProviderError(`Provider type ${p.provider_type} does not do speech`, undefined, false);
  if (!key) throw new ProviderError("Provider API key not configured (Ready to Connect)", undefined, false);
  const model = o.model || p.extra?.tts_model || DEFAULT_TTS_MODEL;
  const body: P = { text: o.text, model_id: model };
  const vs: P = {};
  if (o.stability != null) vs.stability = Math.min(1, Math.max(0, o.stability));
  if (o.similarity != null) vs.similarity_boost = Math.min(1, Math.max(0, o.similarity));
  if (o.speed != null) vs.speed = Math.min(1.2, Math.max(0.7, o.speed));
  if (Object.keys(vs).length) body.voice_settings = vs;
  if (o.language && LANG_MODELS.test(model)) body.language_code = o.language.slice(0, 2).toLowerCase();
  const t0 = performance.now();
  let res: Response;
  try {
    res = await fetchImpl(`${endpointOf(p)}/v1/text-to-speech/${encodeURIComponent(o.voice_id)}?output_format=mp3_44100_128`, {
      method: "POST", headers: { "xi-api-key": key, "content-type": "application/json", accept: "audio/mpeg" }, body: JSON.stringify(body),
      signal: AbortSignal.timeout(90000),
    });
  } catch (e) { throw new ProviderError(`Network error: ${(e as Error).message}`); }
  if (res.status >= 400) {
    const t = await res.text();
    let msg = t.slice(0, 300);
    try { const j = JSON.parse(t); msg = j?.detail?.message || j?.detail?.status || (typeof j?.detail === "string" ? j.detail : msg); } catch { /* keep text */ }
    throw new ProviderError(`HTTP ${res.status}: ${msg}`, res.status, [408, 409, 429].includes(res.status) || res.status >= 500);
  }
  const audio = new Uint8Array(await res.arrayBuffer());
  if (!audio.length) throw new ProviderError("Provider returned empty audio");
  const chars = Number(res.headers.get("character-cost") || res.headers.get("x-character-count") || o.text.length);
  // 128 kbit/s constant bit rate MP3
  return { audio, mime: "audio/mpeg", characters: chars, model, latency_ms: Math.round(performance.now() - t0), seconds: Math.round(audio.length * 8 / 128000 * 10) / 10 };
}

/** Instant voice clone from the speaker's own sample. The caller must have recorded consent before calling. */
export async function voiceClone(p: P, key: string, o: { name: string; description?: string; sample: Uint8Array; mime: string; filename: string; labels?: Record<string, string> }): Promise<{ voice_id: string; requires_verification: boolean }> {
  if (!VOICE_TYPES.has(p.provider_type)) throw new ProviderError(`Provider type ${p.provider_type} does not do voice cloning`, undefined, false);
  if (!key) throw new ProviderError("Provider API key not configured (Ready to Connect)", undefined, false);
  const f = new FormData();
  f.append("name", o.name);
  if (o.description) f.append("description", o.description);
  f.append("remove_background_noise", "true");
  if (o.labels) f.append("labels", JSON.stringify(o.labels));
  f.append("files", new Blob([o.sample.slice().buffer as ArrayBuffer], { type: o.mime }), o.filename);
  const d = await call(`${endpointOf(p)}/v1/voices/add`, { method: "POST", headers: { "xi-api-key": key }, body: f }, 90000);
  if (!d?.voice_id) throw new ProviderError("Provider did not return a voice id", undefined, false);
  return { voice_id: String(d.voice_id), requires_verification: !!d.requires_verification };
}

export async function voiceDelete(p: P, key: string, voiceId: string): Promise<void> {
  if (!key) throw new ProviderError("Provider API key not configured (Ready to Connect)", undefined, false);
  try { await call(`${endpointOf(p)}/v1/voices/${encodeURIComponent(voiceId)}`, { method: "DELETE", headers: { "xi-api-key": key } }, 30000); }
  catch (e) { if (!(e instanceof ProviderError && e.status === 404)) throw e; } // already gone
}

export async function voicesList(p: P, key: string): Promise<{ voice_id: string; name: string; category: string; language: string }[]> {
  if (!key) throw new ProviderError("Provider API key not configured (Ready to Connect)", undefined, false);
  const d = await call(`${endpointOf(p)}/v1/voices`, { headers: { "xi-api-key": key } }, 30000);
  return (d?.voices ?? []).map((v: P) => ({ voice_id: String(v.voice_id), name: String(v.name ?? ""), category: String(v.category ?? ""), language: String(v.labels?.language ?? v.fine_tuning?.language ?? "") }));
}
