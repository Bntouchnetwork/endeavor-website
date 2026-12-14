// Public API v1: speech (text-to-speech), authorized voice cloning and capability discovery.
// Speech providers (provider_type in VOICE_TYPES, e.g. ElevenLabs) are configured in the admin AI Provider Manager like any
// other provider: the key lives in Supabase Vault, "Test Connection" marks it connected. Nothing here ever returns a key.
//
//   GET    /api/v1/capabilities               which kinds of AI are connected right now (text, speech, voice_clone, images, video)
//   POST   /api/v1/speech                     { text, voice_id, agent?, language?, model?, speed?, user_id?, metadata? } -> { audio_base64, mime, seconds, characters, ... }
//   GET    /api/v1/voices                     voices available in the connected speech provider
//   POST   /api/v1/voices                     { name, sample_base64, mime, consent: { statement, accepted_at, subject } } -> { voice_id }
//   DELETE /api/v1/voices/:voice_id           removes a cloned voice from the provider
//
// Scopes: "speech" (or "execute", for keys created before the speech scope existed).
// Usage is recorded against an agent of the key's platform (body.agent slug, default "presentation-voice", else the
// orchestrator's default agent), so per-key agent restrictions and per-agent usage reports apply to speech too.
// Voice cloning requires the subject's own consent record; the HUB stores the consent in the audit log (never the audio).
import { audit, vaultRead, withApp } from "./db.ts";
import { afterUsage, checkBudgets, newRequestId } from "./engine.ts";
import { billableFor, currentPlan } from "./pricing.ts";
import { ProviderError, speech, VOICE_TYPES, voiceClone, voiceDelete, voicesList } from "./providers.ts";
import { R } from "./router.ts";
import { err, N, newId } from "./util.ts";

const gerr = (status: number, code: string, message: string): never => err(status, { code, message });
const MAX_TEXT = 5000;
const MAX_SAMPLE = 1_400_000; // bytes after base64 decoding (the request body limit is 2 MB)
const SAMPLE_TYPES = ["audio/webm", "audio/ogg", "audio/mpeg", "audio/mp4", "audio/wav", "audio/x-wav", "audio/aac"];

async function voiceProvider(): Promise<R | null> {
  const [p] = await withApp((t) => t`select * from providers where provider_type in ${t([...VOICE_TYPES])} and status = 'connected'
    and consecutive_failures < 5 order by consecutive_failures, name limit 1`);
  return p ?? null;
}
const notConnected = (): never => gerr(409, "voice_provider_not_connected",
  "No speech provider is connected in Hub AI. An admin adds ElevenLabs (or another speech provider) in AI Providers and runs Test Connection.");

function b64decode(s: string): Uint8Array {
  const bin = atob(s.replace(/^data:[^;]+;base64,/, ""));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
function b64encode(u: Uint8Array): string {
  let s = "";
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
}
const providerMsg = (e: unknown) => (e instanceof ProviderError ? e.message : String((e as Error)?.message ?? e)).slice(0, 300);

export async function speechGateway(method: string, path: string, k: R, body: R, ip: string, scope: (k: R, s: string) => void): Promise<{ status?: number; body: unknown } | null> {
  const can = (s: string) => { if (!(k.scopes ?? []).includes(s) && !(k.scopes ?? []).includes("execute")) scope(k, s); };

  if (method === "GET" && path === "/api/v1/capabilities") {
    const rows = await withApp((t) => t`select provider_type, status from providers where status = 'connected'`);
    const types = new Set(rows.map((r: R) => r.provider_type));
    const [text] = await withApp((t) => t`select 1 from ai_models m join providers p on p.id = m.provider_id where m.is_active and p.status = 'connected' limit 1`);
    const voice = [...VOICE_TYPES].find((x) => types.has(x)) ?? null;
    return { body: { text: !!text, speech: !!voice, voice_clone: !!voice, speech_provider: voice, images: false, video: false, transcription: false } };
  }

  if (method === "POST" && path === "/api/v1/speech") {
    can("speech");
    const text = String(body.text ?? "").trim();
    const voice_id = String(body.voice_id ?? "").trim();
    if (!text) gerr(422, "empty_input", "text is required");
    if (text.length > MAX_TEXT) gerr(422, "invalid_request", `text must be at most ${MAX_TEXT} characters`);
    if (!/^[A-Za-z0-9_-]{4,64}$/.test(voice_id)) gerr(422, "invalid_request", "voice_id is required");
    const p = await voiceProvider();
    if (!p) notConnected();
    const now = new Date();
    const pre = await withApp(async (t) => {
      const [company] = await t`select * from companies where id = ${k.company_id}`;
      const [{ n: recent }] = await t`select count(*)::int as n from usage_records where api_key_id = ${k.id} and occurred_at > now() - interval '60 seconds'`;
      if (recent >= Math.max(1, N(k.rate_limit_per_minute))) gerr(429, "rate_limited", "Rate limit exceeded for this API key");
      const blocked = await checkBudgets(t, company, k.platform_id, now);
      const [orch] = await t`select * from orchestrators where kind = 'platform' and platform_id = ${k.platform_id} and status = 'active' limit 1`;
      if (!orch) gerr(409, "no_orchestrator", "No active orchestrator configured for this platform");
      const agents: R[] = await t`select * from agents where platform_id = ${k.platform_id} and status = 'active' order by created_at`;
      const want = String(body.agent ?? "presentation-voice");
      const agent = agents.find((a) => a.slug === want || a.id === want) ?? agents.find((a) => a.id === orch.default_agent_id) ?? agents[0];
      if (!agent) gerr(409, "no_agent", "No active agent configured for this platform");
      const allowed: string[] = k.allowed_agent_ids ?? [];
      if (allowed.length && !allowed.includes(agent.id)) gerr(403, "agent_not_allowed", "This API key is not allowed to use that agent");
      return { company, blocked, orch, agent };
    });
    if (pre.blocked) gerr(402, pre.blocked.code, pre.blocked.message);
    const rid = newRequestId();
    let r;
    try {
      r = await speech(p!, await vaultRead(p!.api_key_enc), { voice_id, text, model: body.model ? String(body.model) : undefined, language: body.language ? String(body.language) : undefined,
        speed: body.speed != null ? N(body.speed) : undefined });
    } catch (e) {
      await withApp(async (t) => {
        await t`update providers set consecutive_failures = consecutive_failures + 1 where id = ${p!.id}`;
        await audit(t, { action: "speech.failed", actor_type: "api_key", actor_id: k.id, entity_type: "provider", entity_id: p!.id, company_id: k.company_id, ip,
          details: { request_id: rid, error: providerMsg(e), user_id: String(body.user_id ?? "").slice(0, 120) } });
      });
      const st = e instanceof ProviderError ? e.status : undefined;
      if (st === 401 || st === 403) gerr(502, "provider_auth", "The speech provider rejected the Hub AI credentials or the plan does not allow this voice. " + providerMsg(e));
      if (st === 404 || st === 400 || st === 422) gerr(422, "invalid_voice", "The speech provider rejected the voice or text: " + providerMsg(e));
      if (st === 429) gerr(429, "provider_rate_limited", "The speech provider is rate limiting; try again shortly.");
      gerr(502, "provider_error", "Speech provider error: " + providerMsg(e));
    }
    const cost = r!.characters / 1000 * N(p!.extra?.usd_per_1k_chars ?? 0);
    const usage = await withApp(async (t) => {
      await t`update providers set consecutive_failures = 0 where id = ${p!.id}`;
      const plan = await currentPlan(t, pre.company);
      const bill = billableFor(plan, cost, { model: r!.model, platform_id: k.platform_id, provider: p!.provider_type });
      await t`insert into usage_records (id, request_id, call_seq, company_id, platform_id, api_key_id, agent_id, orchestrator_id, provider_id, provider_type,
        model_name, occurred_at, input_tokens, output_tokens, cached_tokens, images, audio_minutes, embedding_tokens, tool_calls, price_id, unit_prices, provider_cost,
        billable_amount, pricing_plan_id, usage_source, cost_status, execution_status, environment)
        values (${newId("USG", 12)}, ${rid}, 1, ${k.company_id}, ${k.platform_id}, ${k.id}, ${pre.agent.id}, ${pre.orch.id}, ${p!.id}, ${p!.provider_type}, ${r!.model}, now(),
        ${r!.characters}, 0, 0, 0, ${(r!.seconds / 60).toFixed(4)}, 0, 0, null, ${t.json({ usd_per_1k_chars: String(p!.extra?.usd_per_1k_chars ?? 0) })},
        ${cost.toFixed(6)}, ${bill.toFixed(6)}, ${plan?.id ?? null}, 'provider_reported', 'estimated', 'completed', 'live')`;
      await afterUsage(t, pre.company, k.platform_id, now);
      return { characters: r!.characters, seconds: r!.seconds, billable_amount: bill.toFixed(6) };
    });
    return { body: { request_id: rid, provider: p!.provider_type, model: r!.model, mime: r!.mime, audio_base64: b64encode(r!.audio), latency_ms: r!.latency_ms, ...usage } };
  }

  if (method === "GET" && path === "/api/v1/voices") {
    can("speech");
    const p = await voiceProvider();
    if (!p) notConnected();
    try { return { body: { provider: p!.provider_type, voices: await voicesList(p!, await vaultRead(p!.api_key_enc)) } }; }
    catch (e) { return gerr(502, "provider_error", "Speech provider error: " + providerMsg(e)); }
  }

  if (method === "POST" && path === "/api/v1/voices") {
    can("speech");
    const c = body.consent ?? {};
    const statement = String(c.statement ?? "").trim();
    const subject = String(c.subject ?? "").trim();
    if (statement.length < 40 || !subject || !c.accepted_at || isNaN(Date.parse(String(c.accepted_at)))) {
      gerr(422, "consent_required", "Voice cloning requires the speaker's own consent: consent.statement, consent.subject and consent.accepted_at.");
    }
    const name = String(body.name ?? "").trim().slice(0, 80);
    if (name.length < 2) gerr(422, "invalid_request", "name is required");
    const mime = String(body.mime ?? "").split(";")[0].trim().toLowerCase();
    if (!SAMPLE_TYPES.includes(mime)) gerr(422, "invalid_request", "Unsupported sample type");
    let sample: Uint8Array;
    try { sample = b64decode(String(body.sample_base64 ?? "")); } catch { return gerr(422, "invalid_request", "sample_base64 is not valid base64"); }
    if (sample.length < 20_000) gerr(422, "sample_too_short", "The voice sample is too short; record at least 30 seconds.");
    if (sample.length > MAX_SAMPLE) gerr(413, "sample_too_large", "The voice sample is too large.");
    const p = await voiceProvider();
    if (!p) notConnected();
    const ext = mime.split("/")[1].replace("x-", "").replace("mpeg", "mp3");
    let out;
    try {
      out = await voiceClone(p!, await vaultRead(p!.api_key_enc), { name, sample, mime, filename: `sample.${ext}`,
        description: "Authorized voice of the account owner (Endeavor Hub AI). Consent recorded.", labels: { source: "endeavor-hub", consent: "recorded" } });
    } catch (e) {
      await withApp((t) => audit(t, { action: "voice.clone_failed", actor_type: "api_key", actor_id: k.id, entity_type: "provider", entity_id: p!.id, company_id: k.company_id, ip, details: { error: providerMsg(e), subject } }));
      const st = e instanceof ProviderError ? e.status : undefined;
      if (st === 401 || st === 403) gerr(502, "provider_auth", "The speech provider rejected the request (check the plan allows voice cloning). " + providerMsg(e));
      return gerr(502, "provider_error", "Speech provider error: " + providerMsg(e));
    }
    await withApp((t) => audit(t, { action: "voice.clone", actor_type: "api_key", actor_id: k.id, entity_type: "voice", entity_id: out!.voice_id, company_id: k.company_id, ip,
      details: { provider: p!.provider_type, name, subject, consent_statement: statement.slice(0, 2000), accepted_at: String(c.accepted_at), sample_bytes: sample.length,
        requires_verification: out!.requires_verification, metadata: typeof body.metadata === "object" ? body.metadata : {} } }));
    return { body: { provider: p!.provider_type, voice_id: out!.voice_id, requires_verification: out!.requires_verification } };
  }

  const m = path.match(/^\/api\/v1\/voices\/([A-Za-z0-9_-]{4,64})$/);
  if (method === "DELETE" && m) {
    can("speech");
    const p = await voiceProvider();
    if (!p) notConnected();
    try { await voiceDelete(p!, await vaultRead(p!.api_key_enc), m[1]); }
    catch (e) { return gerr(502, "provider_error", "Speech provider error: " + providerMsg(e)); }
    await withApp((t) => audit(t, { action: "voice.delete", actor_type: "api_key", actor_id: k.id, entity_type: "voice", entity_id: m[1], company_id: k.company_id, ip, details: {} }));
    return { body: { deleted: true, voice_id: m[1] } };
  }
  return null;
}
