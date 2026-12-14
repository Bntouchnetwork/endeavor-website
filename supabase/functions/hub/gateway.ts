// Public versioned API v1 for connected platforms (authenticated with hub_live_ API keys).
import { hashKey } from "./admin.ts";
import { audit, vaultRead, withApp } from "./db.ts";
import { ExecError, execute, newRequestId, responseFor } from "./engine.ts";
import { billableFor, currentPlan } from "./pricing.ts";
import { R } from "./router.ts";
import { speechGateway } from "./speech.ts";
import { err, isoDate, monthStart, N, newId } from "./util.ts";

const gerr = (status: number, code: string, message: string): never => err(status, { code, message });

async function keyAuth(req: Request) {
  const a = req.headers.get("authorization") ?? "";
  const token = (a.toLowerCase().startsWith("bearer ") ? a.slice(7) : req.headers.get("x-api-key") ?? "").trim();
  if (!token.startsWith("hub_live_")) gerr(401, "invalid_api_key", "Missing or malformed API key");
  const h = await hashKey(token);
  const [k] = await withApp((t) => t`select * from api_keys where key_hash = ${h}`);
  if (!k || k.status !== "active") gerr(401, "invalid_api_key", "Invalid or revoked API key");
  if (k.expires_at && new Date(k.expires_at) < new Date()) gerr(401, "expired_api_key", "API key expired");
  if (k.name === "Admin Playground (internal)") gerr(401, "invalid_api_key", "Invalid or revoked API key");
  await withApp((t) => t`update api_keys set last_used_at = now() where id = ${k.id} and (last_used_at is null or last_used_at < now() - interval '1 minute')`);
  return k as R;
}
const scope = (k: R, s: string) => { if (!(k.scopes ?? []).includes(s)) gerr(403, "insufficient_scope", `API key lacks scope '${s}'`); };

export async function gateway(method: string, path: string, req: Request, body: R, ip: string): Promise<{ status?: number; body: unknown } | null> {
  if (method === "GET" && path === "/api/v1/health") return { body: { status: "ok", time: new Date().toISOString() } };
  if (!path.startsWith("/api/v1/")) return null;
  const k = await keyAuth(req);
  const sp = await speechGateway(method, path, k, body, ip, scope);
  if (sp) return sp;

  if (method === "POST" && path === "/api/v1/execute") {
    scope(k, "execute");
    if (body.messages && !Array.isArray(body.messages)) gerr(422, "invalid_request", "messages must be an array");
    for (const m of body.messages ?? []) if (!["user", "assistant"].includes(m?.role) || typeof m?.content !== "string") gerr(422, "invalid_request", "Each message needs role user|assistant and string content");
    if (body.max_output_tokens != null && !(N(body.max_output_tokens) >= 1 && N(body.max_output_tokens) <= 200000)) gerr(422, "invalid_request", "max_output_tokens must be 1-200000");
    try {
      const res = await execute(k, { input: body.input ?? null, messages: body.messages ?? null, agent: body.agent ?? null, task: body.task ?? null,
        session_id: body.session_id ?? null, user_id: String(body.user_id ?? ""), metadata: typeof body.metadata === "object" && body.metadata ? body.metadata : {},
        required_capabilities: Array.isArray(body.required_capabilities) ? body.required_capabilities : [], routing_strategy: body.routing_strategy ?? null,
        max_output_tokens: body.max_output_tokens ?? null, idempotency_key: req.headers.get("idempotency-key") });
      return { status: res.status === "pending_review" ? 202 : 200, body: res };
    } catch (e) {
      if (e instanceof ExecError) return { status: e.status, body: { error: { code: e.code, message: e.message }, request_id: e.requestId || null } };
      throw e;
    }
  }
  let m = path.match(/^\/api\/v1\/requests\/([^/]+)$/);
  if (method === "GET" && m) {
    scope(k, "requests:read");
    const [r] = await withApp((t) => t`select * from execution_requests where id = ${m![1]}`);
    if (!r || r.platform_id !== k.platform_id) gerr(404, "not_found", "Request not found");
    return { body: responseFor(r) };
  }
  if (method === "GET" && path === "/api/v1/agents") {
    scope(k, "agents:read");
    const rows = await withApp((t) => t`select id, slug, name, description, intents, requires_human_review from agents where platform_id = ${k.platform_id} and status = 'active' order by name`);
    const allowed: string[] = k.allowed_agent_ids ?? [];
    return { body: rows.filter((a: R) => !allowed.length || allowed.includes(a.id)) };
  }
  if (method === "GET" && path === "/api/v1/usage") {
    scope(k, "usage:read");
    const since = monthStart();
    const [a] = await withApp((t) => t`select count(*)::int as n, coalesce(sum(input_tokens + cached_tokens),0)::bigint as tin, coalesce(sum(output_tokens),0)::bigint as tout,
      coalesce(sum(billable_amount),0) as bill from usage_records where platform_id = ${k.platform_id} and occurred_at >= ${since} and execution_status = 'completed'`);
    return { body: { platform_id: k.platform_id, period_start: isoDate(since), requests: a.n, input_tokens: Number(a.tin), output_tokens: Number(a.tout), billable_amount: String(a.bill) } };
  }
  if (method === "GET" && path === "/api/v1/me") {
    const [p] = await withApp((t) => t`select p.id, p.name, c.id as cid, c.name as cname from platforms p join companies c on c.id = p.company_id where p.id = ${k.platform_id}`);
    return { body: { api_key_id: k.id, prefix: k.prefix, scopes: k.scopes, platform_id: p.id, platform: p.name, company_id: p.cid, company: p.cname } };
  }
  m = path.match(/^\/api\/v1\/tools\/([^/]+)\/invoke$/);
  if (method === "POST" && m) {
    scope(k, "tools:invoke");
    const [tool] = await withApp((t) => t`select * from tools where slug = ${m![1]}`);
    if (!tool || (tool.platform_id && tool.platform_id !== k.platform_id)) gerr(404, "not_found", "Tool not found");
    const [ok] = await withApp((t) => t`select 1 from agents where platform_id = ${k.platform_id} and tool_ids @> ${t.json([tool.id])}`);
    if (!ok) gerr(403, "tool_not_authorized", "Tool not authorized for this platform's agents");
    if (tool.status !== "connected" || !tool.endpoint) gerr(409, "ready_to_connect", `Tool '${tool.name}' is Ready to Connect`);
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    const auth = await vaultRead(tool.auth_header_enc);
    if (auth) { const i = auth.indexOf(":"); if (i > 0) headers[auth.slice(0, i).trim()] = auth.slice(i + 1).trim(); }
    let r: Response;
    try { r = await fetch(tool.endpoint, { method: "POST", headers, body: JSON.stringify(body.arguments ?? {}), signal: AbortSignal.timeout(30000) }); }
    catch (e) { return gerr(502, "tool_error", (e as Error).message); }
    const txt = await r.text();
    await withApp(async (t) => {
      await audit(t, { action: "tool.invoke", actor_type: "api_key", actor_id: k.id, entity_type: "tool", entity_id: tool.id, company_id: k.company_id, ip, details: { status: r.status } });
      if (r.status < 400) {
        const [company] = await t`select * from companies where id = ${k.company_id}`;
        const plan = await currentPlan(t, company);
        const cost = N(tool.unit_cost);
        const bill = billableFor(plan, cost, { model: tool.slug, platform_id: k.platform_id });
        await t`insert into usage_records (id, request_id, call_seq, company_id, platform_id, api_key_id, agent_id, orchestrator_id, provider_id, provider_type,
          model_name, occurred_at, input_tokens, output_tokens, cached_tokens, images, audio_minutes, embedding_tokens, tool_calls, price_id, unit_prices, provider_cost,
          billable_amount, pricing_plan_id, usage_source, cost_status, execution_status, environment)
          values (${newId("USG", 12)}, ${newRequestId()}, 1, ${company.id}, ${k.platform_id}, ${k.id}, null, null, null, 'tool', ${tool.slug}, now(), 0, 0, 0, 0, 0, 0, 1, null,
          ${t.json({ per_tool_call: cost.toFixed(6) })}, ${cost.toFixed(6)}, ${bill.toFixed(6)}, ${plan?.id ?? null}, 'provider_reported', 'final', 'completed', 'live')`;
      }
    });
    let data: unknown;
    try { data = JSON.parse(txt); } catch { data = { text: txt.slice(0, 10000) }; }
    return { body: { tool: tool.slug, status_code: r.status, result: data } };
  }
  return gerr(404, "not_found", "Unknown API endpoint");
}
