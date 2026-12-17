// Admin console API (/api/admin/*, /api/auth/me). Requires Supabase Auth JWT + HUB role.
import { adminAuth, Ctx, need, ROLE_PERMISSIONS, ROLES, userOut } from "./auth.ts";
import { pepper, sql, Tx, vaultCreate, vaultDelete, vaultRead, vaultUpdate, withApp } from "./db.ts";
import { candidatesFor, ExecError, execute, STRATEGIES } from "./engine.ts";
import { priceAt } from "./pricing.ts";
import { endpointOf, PROVIDER_TYPES, testConnection } from "./providers.ts";
import { R, Route, route } from "./router.ts";
import {
  clean, dayStart, emailOk, err, hmacHex, money, monthStart, N, newId, oneOf, pick, randomHex, requireStr, s2, slugify,
} from "./util.ts";

const SCOPES = ["execute", "agents:read", "usage:read", "requests:read", "tools:invoke", "speech"];
const SITE_URL = Deno.env.get("HUB_SITE_URL") ?? "";

export async function nameMap(t: Tx) {
  const m: Record<string, string> = {};
  for (const r of await t`select id, name from companies union all select id, name from platforms union all select id, name from agents union all select id, name from providers`) m[r.id] = r.name;
  return m;
}
const jsonCols = (t: Tx, data: R, keys: string[]) => {
  const out: R = { ...data };
  for (const k of keys) if (k in out && out[k] !== null && out[k] !== undefined) out[k] = t.json(out[k]);
  return out;
};
async function upd(t: Tx, table: string, id: string, data: R) {
  const keys = Object.keys(data);
  if (!keys.length) return;
  await t`update ${t(table)} set ${t(data, keys)}, updated_at = now() where id = ${id}`;
}

// ---------------------------------------------------------------- generating hub_live keys
export async function hashKey(full: string) { return await hmacHex(await pepper(), full); }
export async function generateKey() {
  const full = "hub_live_" + randomHex(24);
  return { full, prefix: full.slice(0, 15), hash: await hashKey(full) };
}

// ---------------------------------------------------------------- serializers
async function companyOut(t: Tx, c: R) {
  const [m] = await t`select coalesce(sum(provider_cost),0) as cost, coalesce(sum(billable_amount),0) as bill, count(*)::int as n
    from usage_records where company_id = ${c.id} and occurred_at >= ${monthStart()} and environment = 'live'`;
  const plats = await t`select id, name, slug, connection_status, status from platforms where company_id = ${c.id} order by name`;
  const [{ k }] = await t`select count(*)::int as k from api_keys where company_id = ${c.id} and status = 'active'`;
  return { ...c, platforms: plats, mtd_provider_cost: m.cost, mtd_billable: m.bill, mtd_requests: m.n, active_keys: k };
}
async function platformOut(t: Tx, p: R) {
  const [c] = await t`select name from companies where id = ${p.company_id}`;
  const [o] = await t`select id from orchestrators where platform_id = ${p.id} limit 1`;
  const [{ a }] = await t`select count(*)::int as a from agents where platform_id = ${p.id}`;
  const [{ k }] = await t`select count(*)::int as k from api_keys where platform_id = ${p.id} and status = 'active'`;
  return { ...p, company_name: c?.name ?? "", orchestrator_id: o?.id ?? null, agents: a, active_keys: k };
}
async function modelOut(t: Tx, m: R) {
  const [p] = await t`select name, provider_type from providers where id = ${m.provider_id}`;
  return { ...m, provider_name: p?.name, provider_type: p?.provider_type, current_price: (await priceAt(t, m.id, new Date())) ?? null };
}
async function providerOut(t: Tx, p: R) {
  const [u] = await t`select count(*)::int as n, coalesce(sum(provider_cost),0) as cost, coalesce(sum(input_tokens + cached_tokens),0)::bigint as tin,
    coalesce(sum(output_tokens),0)::bigint as tout from usage_records where provider_id = ${p.id} and occurred_at >= ${monthStart()}`;
  const models = [];
  for (const m of await t`select * from ai_models where provider_id = ${p.id} order by model_name`) models.push(await modelOut(t, m));
  return { ...clean(p), has_api_key: !!p.api_key_enc, endpoint_effective: endpointOf(p), models,
    usage_mtd: { requests: u.n, estimated_cost: u.cost, input_tokens: Number(u.tin), output_tokens: Number(u.tout) } };
}
async function keyOut(t: Tx, k: R) {
  const [p] = await t`select p.name, c.name as company from platforms p join companies c on c.id = p.company_id where p.id = ${k.platform_id}`;
  return { ...clean(k), platform_name: p?.name ?? "", company_name: p?.company ?? "" };
}
async function orchOut(t: Tx, o: R) {
  const [p] = await t`select p.name, p.slug, c.name as company from platforms p join companies c on c.id = p.company_id where p.id = ${o.platform_id ?? ""}`;
  const agents = o.kind === "platform" ? await t`select id, name, slug, status from agents where orchestrator_id = ${o.id} order by created_at` : [];
  const [{ n }] = o.kind === "platform"
    ? await t`select count(*)::int as n from execution_requests where orchestrator_id = ${o.id} and created_at >= ${monthStart()}`
    : await t`select count(*)::int as n from execution_requests where created_at >= ${monthStart()}`;
  return { ...o, platform_name: p?.name ?? null, company_name: p?.company ?? null, platform_slug: p?.slug ?? null, agents, requests_mtd: n };
}
async function agentOut(t: Tx, a: R) {
  const [p] = await t`select p.name, c.name as company from platforms p join companies c on c.id = p.company_id where p.id = ${a.platform_id}`;
  const ids: string[] = a.model_ids ?? [], tids: string[] = a.tool_ids ?? [];
  const models = ids.length ? await t`select m.id, m.model_name, p.name as provider, p.status as provider_status from ai_models m join providers p on p.id = m.provider_id where m.id in ${t(ids)}` : [];
  const tools = tids.length ? await t`select id, name, status from tools where id in ${t(tids)}` : [];
  return { ...a, platform_name: p?.name ?? "", company_name: p?.company ?? "", models, tools,
    routable_models: (await candidatesFor(t, a, a.routing_strategy ?? "balanced")).length };
}
const toolOut = async (t: Tx, x: R) => {
  const [p] = await t`select name from platforms where id = ${x.platform_id ?? ""}`;
  return { ...clean(x), platform_name: p?.name ?? "All platforms", has_auth: !!x.auth_header_enc };
};

function checkEndpoint(v: unknown) {
  const e = String(v ?? "").trim();
  if (e && (!/^https?:\/\/[^\s@/]+(\/[^\s]*)?$/i.test(e))) err(422, "Endpoint must be a URL such as https://api.example.com (leave empty to use the vendor default)");
  return e.replace(/\/+$/, "");
}
function validateRules(rules: R | undefined) {
  for (const p of rules?.blocked_patterns ?? []) { try { new RegExp(p); } catch (e) { err(422, `Invalid regex '${p}': ${(e as Error).message}`); } }
}

// ---------------------------------------------------------------- routes
export const adminRoutes: Route[] = [
  route("GET", "/api/auth/me", async ({ ctx }) => ({ user: userOut(ctx), csrf_token: "" })),

  route("GET", "/api/admin/dashboard", async ({ ctx }) => {
    need(ctx, "admin:read");
    return await withApp(async (t) => {
      const ms = monthStart(), ds = dayStart();
      const cnt = async (q: Promise<R[]>) => (await q)[0].n as number;
      const [mtd] = await t`select coalesce(sum(provider_cost),0) as c, coalesce(sum(billable_amount),0) as b from usage_records where occurred_at >= ${ms} and environment = 'live'`;
      const daily = await t`select to_char(d, 'YYYY-MM-DD') as date,
          (select count(*)::int from execution_requests e where e.created_at >= d and e.created_at < d + interval '1 day') as requests,
          (select coalesce(sum(provider_cost),0) from usage_records u where u.occurred_at >= d and u.occurred_at < d + interval '1 day' and environment = 'live') as cost
        from generate_series(${ds}::timestamptz - interval '13 days', ${ds}::timestamptz, interval '1 day') d order by d`;
      const top = await t`select u.platform_id, p.name as platform, sum(u.provider_cost) as cost, count(*)::int as requests from usage_records u
        join platforms p on p.id = u.platform_id where u.occurred_at >= ${ms} and u.environment = 'live' group by 1, 2 order by 3 desc limit 6`;
      const providers = await t`select id, name, provider_type as type, status from providers order by name`;
      const recent = await t`select e.id, p.name as platform, e.status, e.model_name as model, e.created_at as at, e.latency_ms from execution_requests e
        left join platforms p on p.id = e.platform_id order by e.created_at desc limit 8`;
      return {
        counts: {
          companies: await cnt(t`select count(*)::int as n from companies where status <> 'inactive'`),
          platforms: await cnt(t`select count(*)::int as n from platforms`),
          agents: await cnt(t`select count(*)::int as n from agents where status = 'active'`),
          active_api_keys: await cnt(t`select count(*)::int as n from api_keys where status = 'active' and name <> 'Admin Playground (internal)'`),
          providers_connected: providers.filter((p: R) => p.status === "connected").length, providers_total: providers.length,
          pending_approvals: await cnt(t`select count(*)::int as n from approval_requests where status = 'pending'`),
          open_alerts: await cnt(t`select count(*)::int as n from cost_alerts where not acknowledged`),
          suspended_companies: await cnt(t`select count(*)::int as n from companies where status = 'suspended'`),
        },
        requests_today: await cnt(t`select count(*)::int as n from execution_requests where created_at >= ${ds}`),
        requests_mtd: await cnt(t`select count(*)::int as n from execution_requests where created_at >= ${ms}`),
        errors_today: await cnt(t`select count(*)::int as n from execution_requests where created_at >= ${ds} and status in ('failed','blocked')`),
        provider_cost_mtd: s2(N(mtd.c)), billable_mtd: s2(N(mtd.b)),
        daily: daily.map((d: R) => ({ ...d, cost: s2(N(d.cost)) })),
        top_platforms: top.map((x: R) => ({ ...x, cost: s2(N(x.cost)) })), providers, recent_requests: recent,
      };
    });
  }),

  // ---------------- companies & platforms
  route("GET", "/api/admin/companies", async ({ ctx }) => {
    need(ctx, "admin:read");
    return await withApp(async (t) => {
      const out = [];
      for (const c of await t`select * from companies order by name`) out.push(await companyOut(t, c));
      return out;
    });
  }),
  route("GET", "/api/admin/companies/:id", async ({ ctx, params: [id] }) => {
    need(ctx, "admin:read");
    return await withApp(async (t) => {
      const [c] = await t`select * from companies where id = ${id}`;
      if (!c) err(404, "Company not found");
      return { ...(await companyOut(t, c)), budgets: await t`select * from budgets where company_id = ${id}` };
    });
  }),
  route("POST", "/api/admin/companies", async ({ ctx, body }) => {
    need(ctx, "config:write");
    const data = companyData(body, true);
    return await withApp(async (t) => {
      const [dup] = await t`select 1 from companies where lower(name) = ${String(data.name).toLowerCase()}`;
      if (dup) err(409, "A company with this name already exists");
      await checkPlan(t, data.pricing_plan_key);
      const id = newId("CMP", 6);
      const row = { id, dba: "", website: "", email: "", business_category: "", status: "active", suspended_reason: "", billing_mode: "internal",
        billing_contact: "", billing_email: "", billing_address: "", payment_method: "", pricing_plan_key: "at-cost", stripe_customer_id: "",
        is_group_company: true, ...data, created_at: new Date(), updated_at: new Date() };
      const [c] = await t`insert into companies ${t(row)} returning *`;
      await t`insert into budgets (id, company_id, platform_id, alert_thresholds, auto_suspend, measure, alerts_sent, created_at, updated_at)
        values (${newId("BGT", 8)}, ${id}, null, ${t.json([50, 80, 100])}, true, 'billable', ${t.json({})}, now(), now())`;
      await ctx.audit(t, "company.create", "company", id, id, { name: c.name });
      return await companyOut(t, c);
    });
  }),
  route("PATCH", "/api/admin/companies/:id", async ({ ctx, body, params: [id] }) => {
    need(ctx, "config:write");
    const data = companyData(body, false);
    return await withApp(async (t) => {
      const [c] = await t`select * from companies where id = ${id}`;
      if (!c) err(404, "Company not found");
      if ("pricing_plan_key" in data && data.pricing_plan_key !== c.pricing_plan_key) { need(ctx, "billing:write"); await checkPlan(t, data.pricing_plan_key); }
      if (data.status === "active") data.suspended_reason = "";
      await upd(t, "companies", id, data);
      await ctx.audit(t, "company.update", "company", id, id, data);
      const [n] = await t`select * from companies where id = ${id}`;
      return await companyOut(t, n);
    });
  }),
  route("POST", "/api/admin/companies/:id/deactivate", async ({ ctx, params: [id] }) => {
    need(ctx, "config:write");
    return await withApp(async (t) => {
      const r = await t`update companies set status = 'inactive', updated_at = now() where id = ${id} returning id`;
      if (!r.length) err(404, "Company not found");
      const k = await t`update api_keys set status = 'revoked', revoked_at = now(), updated_at = now() where company_id = ${id} and status = 'active' returning id`;
      await ctx.audit(t, "company.deactivate", "company", id, id, { keys_revoked: k.length });
      return { ok: true, keys_revoked: k.length };
    });
  }),
  route("GET", "/api/admin/platforms", async ({ ctx, q }) => {
    need(ctx, "admin:read");
    return await withApp(async (t) => {
      const out = [];
      for (const p of await t`select * from platforms ${q.company_id ? t`where company_id = ${q.company_id}` : t``} order by name`) out.push(await platformOut(t, p));
      return out;
    });
  }),
  route("POST", "/api/admin/platforms", async ({ ctx, body }) => {
    need(ctx, "config:write");
    const name = requireStr(body.name, "name", 2, 200);
    return await withApp(async (t) => {
      const [c] = await t`select * from companies where id = ${body.company_id ?? ""}`;
      if (!c) err(404, "Company not found");
      let slug = slugify(body.slug || name);
      if ((await t`select 1 from platforms where slug = ${slug}`).length) {
        if (body.slug) err(409, "Platform slug already exists");
        let n = 2; while ((await t`select 1 from platforms where slug = ${slug + "-" + n}`).length) n++;
        slug = `${slug}-${n}`;
      }
      const id = newId("PLT", 8);
      const [p] = await t`insert into platforms ${t({ id, company_id: c.id, name, slug, description: String(body.description ?? ""), domain: String(body.domain ?? ""),
        base_url: String(body.base_url ?? ""), webhook_url: String(body.webhook_url ?? ""), connection_status: "ready_to_connect", status: "active",
        created_at: new Date(), updated_at: new Date() })} returning *`;
      if (body.create_orchestrator !== false) {
        await t`insert into orchestrators (id, kind, platform_id, company_id, name, description, routing_strategy, rules, status, created_at, updated_at)
          values (${newId("ORC", 8)}, 'platform', ${id}, ${c.id}, ${name + " Orchestrator"}, '', 'balanced', ${t.json({})}, 'active', now(), now())`;
      }
      await ctx.audit(t, "platform.create", "platform", id, c.id, { name });
      return await platformOut(t, p);
    });
  }),
  route("PATCH", "/api/admin/platforms/:id", async ({ ctx, body, params: [id] }) => {
    need(ctx, "config:write");
    const data = pick(body, ["name", "description", "domain", "base_url", "webhook_url", "connection_status", "status"]);
    if (data.connection_status) oneOf(data.connection_status, ["ready_to_connect", "connected", "disabled"] as const, "connection_status");
    return await withApp(async (t) => {
      const [p] = await t`select * from platforms where id = ${id}`;
      if (!p) err(404, "Platform not found");
      await upd(t, "platforms", id, data);
      await ctx.audit(t, "platform.update", "platform", id, p.company_id, data);
      const [n] = await t`select * from platforms where id = ${id}`;
      return await platformOut(t, n);
    });
  }),

  // ---------------- providers, models, prices
  route("GET", "/api/admin/providers", async ({ ctx }) => {
    need(ctx, "admin:read");
    return await withApp(async (t) => {
      const out = [];
      for (const p of await t`select * from providers order by name`) out.push(await providerOut(t, p));
      return { providers: out, provider_types: PROVIDER_TYPES };
    });
  }),
  route("POST", "/api/admin/providers", async ({ ctx, body }) => {
    need(ctx, "providers:write");
    const name = requireStr(body.name, "name", 2, 120);
    const type = oneOf(body.provider_type, PROVIDER_TYPES as readonly string[], "provider_type");
    const endpoint = checkEndpoint(body.endpoint);
    const id = newId("PRV", 8);
    const key = String(body.api_key ?? "").trim();
    const vid = key ? await vaultCreate(key, `hub_provider_${id}`, `Endeavor Hub AI provider key: ${name}`) : null;
    return await withApp(async (t) => {
      const [p] = await t`insert into providers ${t({ id, name, provider_type: type, endpoint, api_key_enc: vid,
        api_key_last4: key.length >= 8 ? key.slice(-4) : "", default_model: String(body.default_model ?? ""), status: "ready_to_connect",
        last_test_message: "", consecutive_failures: 0, extra: t.json(body.extra ?? {}), created_at: new Date(), updated_at: new Date() })} returning *`;
      await ctx.audit(t, "provider.create", "provider", id, null, { name, type });
      return await providerOut(t, p);
    });
  }),
  route("PATCH", "/api/admin/providers/:id", async ({ ctx, body, params: [id] }) => {
    need(ctx, "providers:write");
    const [cur] = await withApp((t) => t`select * from providers where id = ${id}`);
    if (!cur) err(404, "Provider not found");
    const data: R = pick(body, ["name", "endpoint", "default_model", "status", "extra"]);
    if (data.status) oneOf(data.status, ["ready_to_connect", "connected", "error", "disabled"] as const, "status");
    if ("endpoint" in data) data.endpoint = checkEndpoint(data.endpoint);
    if (data.status === "connected" && cur.status !== "connected") err(422, "Use Test Connection to mark a provider as connected");
    const changes: R = { ...data };
    if ("api_key" in body && body.api_key !== null) {
      const key = String(body.api_key).trim();
      if (key) {
        if (cur.api_key_enc) await vaultUpdate(cur.api_key_enc, key);
        else data.api_key_enc = await vaultCreate(key, `hub_provider_${id}`, `Endeavor Hub AI provider key: ${cur.name}`);
        data.api_key_last4 = key.length >= 8 ? key.slice(-4) : "";
      } else { await vaultDelete(cur.api_key_enc); data.api_key_enc = null; data.api_key_last4 = ""; }
      data.status = "ready_to_connect";
      changes.api_key = key ? "rotated" : "removed";
    }
    return await withApp(async (t) => {
      await upd(t, "providers", id, jsonCols(t, data, ["extra"]));
      await ctx.audit(t, "provider.update", "provider", id, null, changes);
      const [p] = await t`select * from providers where id = ${id}`;
      return await providerOut(t, p);
    });
  }),
  route("POST", "/api/admin/providers/:id/test", async ({ ctx, params: [id] }) => {
    need(ctx, "providers:write");
    const [p] = await withApp((t) => t`select * from providers where id = ${id}`);
    if (!p) err(404, "Provider not found");
    const r = await testConnection(p, await vaultRead(p.api_key_enc));
    const status = r.ok ? "connected" : p.status === "disabled" ? "disabled" : (p.api_key_enc || ["local", "custom"].includes(p.provider_type)) ? "error" : "ready_to_connect";
    return await withApp(async (t) => {
      await t`update providers set status = ${status}, last_test_at = now(), last_test_message = ${r.message.slice(0, 1000)},
        consecutive_failures = ${r.ok ? 0 : p.consecutive_failures}, updated_at = now() where id = ${id}`;
      await ctx.audit(t, "provider.test", "provider", id, null, { ok: r.ok, message: r.message.slice(0, 200) });
      return { ok: r.ok, message: r.message, models_available: r.models, status };
    });
  }),
  route("GET", "/api/admin/providers/:id/available-models", async ({ ctx, params: [id] }) => {
    need(ctx, "admin:read");
    const [p] = await withApp((t) => t`select * from providers where id = ${id}`);
    if (!p) err(404, "Provider not found");
    const r = await testConnection(p, await vaultRead(p.api_key_enc));
    const registered = (await withApp((t) => t`select model_name from ai_models where provider_id = ${id}`)).map((m: R) => m.model_name);
    return { ok: r.ok, message: r.message, models: r.models, registered };
  }),
  route("GET", "/api/admin/models", async ({ ctx }) => {
    need(ctx, "admin:read");
    return await withApp(async (t) => {
      const out = [];
      for (const m of await t`select m.* from ai_models m join providers p on p.id = m.provider_id order by p.name, m.model_name`) out.push(await modelOut(t, m));
      return out;
    });
  }),
  route("POST", "/api/admin/models", async ({ ctx, body }) => {
    need(ctx, "providers:write");
    const model_name = requireStr(body.model_name, "model_name", 1, 120);
    return await withApp(async (t) => {
      const [p] = await t`select * from providers where id = ${body.provider_id ?? ""}`;
      if (!p) err(404, "Provider not found");
      if ((await t`select 1 from ai_models where provider_id = ${p.id} and model_name = ${model_name}`).length) err(409, "Model already registered for this provider");
      const id = newId("MDL", 8);
      const [m] = await t`insert into ai_models ${t({ id, provider_id: p.id, model_name, display_name: String(body.display_name || model_name),
        capabilities: t.json(Array.isArray(body.capabilities) && body.capabilities.length ? body.capabilities : ["chat"]),
        capability_score: Math.min(10, Math.max(1, N(body.capability_score) || 5)), speed_score: Math.min(10, Math.max(1, N(body.speed_score) || 5)),
        context_window: N(body.context_window) || 128000, is_active: true, created_at: new Date(), updated_at: new Date() })} returning *`;
      if (body.input_per_mtok != null && body.output_per_mtok != null && body.input_per_mtok !== "" && body.output_per_mtok !== "") {
        await addPrice(t, ctx, id, { input_per_mtok: body.input_per_mtok, output_per_mtok: body.output_per_mtok, cached_input_per_mtok: body.cached_input_per_mtok ?? 0, source: body.price_source ?? "admin" });
      }
      await ctx.audit(t, "model.create", "model", id, null, { provider: p.name, model: model_name });
      return await modelOut(t, m);
    });
  }),
  route("PATCH", "/api/admin/models/:id", async ({ ctx, body, params: [id] }) => {
    need(ctx, "providers:write");
    const data = pick(body, ["display_name", "capabilities", "capability_score", "speed_score", "context_window", "is_active"]);
    for (const k of ["capability_score", "speed_score"]) if (k in data) { const n = N(data[k]); if (n < 1 || n > 10) err(422, `${k} must be 1-10`); data[k] = n; }
    if ("context_window" in data) { const n = N(data.context_window); if (n < 1) err(422, "context_window must be positive"); data.context_window = n; }
    const priceGiven = body.input_per_mtok != null && body.input_per_mtok !== "" && body.output_per_mtok != null && body.output_per_mtok !== "";
    return await withApp(async (t) => {
      const [m] = await t`select * from ai_models where id = ${id}`;
      if (!m) err(404, "Model not found");
      await upd(t, "ai_models", id, jsonCols(t, data, ["capabilities"]));
      await ctx.audit(t, "model.update", "model", id, null, data);
      if (priceGiven) {
        const cur = await priceAt(t, id, new Date());
        const same = cur && N(cur.input_per_mtok) === N(body.input_per_mtok) && N(cur.output_per_mtok) === N(body.output_per_mtok)
          && N(cur.cached_input_per_mtok) === N(body.cached_input_per_mtok ?? 0);
        if (!same) {
          need(ctx, "billing:write");
          await addPrice(t, ctx, id, { input_per_mtok: body.input_per_mtok, output_per_mtok: body.output_per_mtok,
            cached_input_per_mtok: body.cached_input_per_mtok ?? 0, source: body.price_source || "admin" });
        }
      }
      const [n] = await t`select * from ai_models where id = ${id}`;
      return await modelOut(t, n);
    });
  }),
  route("GET", "/api/admin/models/:id/prices", async ({ ctx, params: [id] }) => {
    need(ctx, "admin:read");
    return await withApp((t) => t`select * from model_prices where model_id = ${id} order by effective_from desc`);
  }),
  route("POST", "/api/admin/models/:id/prices", async ({ ctx, body, params: [id] }) => {
    need(ctx, "billing:write");
    return await withApp(async (t) => {
      if (!(await t`select 1 from ai_models where id = ${id}`).length) err(404, "Model not found");
      return await addPrice(t, ctx, id, body);
    });
  }),

  // ---------------- API keys
  route("GET", "/api/admin/api-keys", async ({ ctx, q }) => {
    need(ctx, "admin:read");
    return await withApp(async (t) => {
      const keys = await t`select * from api_keys where name <> 'Admin Playground (internal)'
        ${q.platform_id ? t`and platform_id = ${q.platform_id}` : t``} ${q.company_id ? t`and company_id = ${q.company_id}` : t``} order by created_at desc`;
      const out = [];
      for (const k of keys) out.push(await keyOut(t, k));
      return { keys: out, scopes: SCOPES };
    });
  }),
  route("POST", "/api/admin/api-keys", async ({ ctx, body }) => {
    need(ctx, "keys:write");
    const data = keyData(body, true);
    const g = await generateKey();
    return await withApp(async (t) => {
      const [p] = await t`select p.*, c.status as company_status from platforms p join companies c on c.id = p.company_id where p.id = ${body.platform_id ?? ""}`;
      if (!p) err(404, "Platform not found");
      if (p.company_status === "inactive") err(409, "Company is inactive");
      await checkAgents(t, p.id, data.allowed_agent_ids);
      const id = newId("KEY", 10);
      const [k] = await t`insert into api_keys ${t(jsonCols(t, { id, company_id: p.company_id, platform_id: p.id, prefix: g.prefix, key_hash: g.hash,
        status: "active", scopes: ["execute", "agents:read", "usage:read", "requests:read"], allowed_agent_ids: [], rate_limit_per_minute: 60,
        ...data, created_at: new Date(), updated_at: new Date() }, ["scopes", "allowed_agent_ids"]))} returning *`;
      await ctx.audit(t, "api_key.create", "api_key", id, p.company_id, { platform: p.id, prefix: g.prefix });
      return { key: await keyOut(t, k), secret: g.full, warning: "Copy this key now. It is stored only as a hash and cannot be shown again." };
    });
  }),
  route("PATCH", "/api/admin/api-keys/:id", async ({ ctx, body, params: [id] }) => {
    need(ctx, "keys:write");
    const data = keyData(body, false);
    return await withApp(async (t) => {
      const [k] = await t`select * from api_keys where id = ${id}`;
      if (!k) err(404, "API key not found");
      await checkAgents(t, k.platform_id, data.allowed_agent_ids);
      await upd(t, "api_keys", id, jsonCols(t, data, ["scopes", "allowed_agent_ids"]));
      await ctx.audit(t, "api_key.update", "api_key", id, k.company_id, data);
      const [n] = await t`select * from api_keys where id = ${id}`;
      return await keyOut(t, n);
    });
  }),
  route("POST", "/api/admin/api-keys/:id/rotate", async ({ ctx, params: [id] }) => {
    need(ctx, "keys:write");
    const g = await generateKey();
    return await withApp(async (t) => {
      const [old] = await t`select * from api_keys where id = ${id}`;
      if (!old) err(404, "API key not found");
      if (old.status !== "active") err(409, "Only active keys can be rotated");
      const nid = newId("KEY", 10);
      const fields = pick(old, ["company_id", "platform_id", "name", "scopes", "allowed_agent_ids", "rate_limit_per_minute", "monthly_spend_limit", "daily_request_limit", "expires_at"]);
      const [k] = await t`insert into api_keys ${t(jsonCols(t, { ...fields, id: nid, prefix: g.prefix, key_hash: g.hash, status: "active",
        created_at: new Date(), updated_at: new Date() }, ["scopes", "allowed_agent_ids"]))} returning *`;
      await t`update api_keys set status = 'rotated', revoked_at = now(), rotated_to_id = ${nid}, updated_at = now() where id = ${id}`;
      await ctx.audit(t, "api_key.rotate", "api_key", id, old.company_id, { new_key: nid });
      return { key: await keyOut(t, k), secret: g.full, rotated_from: id, warning: "Copy this key now. The previous key no longer works." };
    });
  }),
  route("POST", "/api/admin/api-keys/:id/revoke", async ({ ctx, params: [id] }) => {
    need(ctx, "keys:write");
    return await withApp(async (t) => {
      const [k] = await t`update api_keys set status = 'revoked', revoked_at = now(), updated_at = now() where id = ${id} returning *`;
      if (!k) err(404, "API key not found");
      await ctx.audit(t, "api_key.revoke", "api_key", id, k.company_id);
      return await keyOut(t, k);
    });
  }),
  route("GET", "/api/admin/api-keys/:id/logs", async ({ ctx, params: [id], q }) => {
    need(ctx, "admin:read");
    return await withApp(async (t) => ({
      requests: await t`select id, status, model_name, latency_ms, error, created_at, external_user_id from execution_requests where api_key_id = ${id}
        order by created_at desc limit ${Math.min(500, N(q.limit) || 100)}`,
      audit: await t`select * from audit_logs where entity_id = ${id} order by at desc limit 50`,
    }));
  }),

  // ---------------- orchestrators & agents
  route("GET", "/api/admin/orchestrators", async ({ ctx, q }) => {
    need(ctx, "admin:read");
    return await withApp(async (t) => {
      const out = [];
      for (const o of await t`select * from orchestrators ${q.kind ? t`where kind = ${q.kind}` : t``} order by kind, name`) out.push(await orchOut(t, o));
      return { orchestrators: out, strategies: STRATEGIES };
    });
  }),
  route("PATCH", "/api/admin/orchestrators/:id", async ({ ctx, body, params: [id] }) => {
    need(ctx, "config:write");
    const data = pick(body, ["name", "description", "routing_strategy", "default_agent_id", "rules", "status"]);
    if (data.routing_strategy) oneOf(data.routing_strategy, STRATEGIES, "routing_strategy");
    validateRules(data.rules as R);
    return await withApp(async (t) => {
      const [o] = await t`select * from orchestrators where id = ${id}`;
      if (!o) err(404, "Orchestrator not found");
      if (data.default_agent_id && !(await t`select 1 from agents where id = ${data.default_agent_id} and orchestrator_id = ${id}`).length) err(422, "Default agent must belong to this orchestrator");
      await upd(t, "orchestrators", id, jsonCols(t, data, ["rules"]));
      await ctx.audit(t, "orchestrator.update", "orchestrator", id, o.company_id, data);
      const [n] = await t`select * from orchestrators where id = ${id}`;
      return await orchOut(t, n);
    });
  }),
  route("GET", "/api/admin/agents", async ({ ctx, q }) => {
    need(ctx, "admin:read");
    return await withApp(async (t) => {
      const out = [];
      for (const a of await t`select * from agents ${q.platform_id ? t`where platform_id = ${q.platform_id}` : t``} order by platform_id, name`) out.push(await agentOut(t, a));
      return out;
    });
  }),
  route("GET", "/api/admin/agents/:id", async ({ ctx, params: [id] }) => {
    need(ctx, "admin:read");
    return await withApp(async (t) => {
      const [a] = await t`select * from agents where id = ${id}`;
      if (!a) err(404, "Agent not found");
      return await agentOut(t, a);
    });
  }),
  route("POST", "/api/admin/agents", async ({ ctx, body }) => {
    need(ctx, "config:write");
    const name = requireStr(body.name, "name", 2, 160);
    return await withApp(async (t) => {
      const [p] = await t`select * from platforms where id = ${body.platform_id ?? ""}`;
      if (!p) err(404, "Platform not found");
      const [o] = await t`select * from orchestrators where kind = 'platform' and platform_id = ${p.id} and status = 'active' limit 1`;
      if (!o) err(409, "Platform has no orchestrator");
      const data = await agentData(t, p.id, body);
      const slug = slugify(body.slug || name);
      if ((await t`select 1 from agents where platform_id = ${p.id} and slug = ${slug}`).length) err(409, "Agent slug already exists on this platform");
      const id = newId("AGT", 8);
      const [a] = await t`insert into agents ${t(jsonCols(t, { id, orchestrator_id: o.id, platform_id: p.id, company_id: p.company_id, slug, name,
        description: "", system_prompt: "", intents: [], model_ids: [], routing_strategy: null, tool_ids: [], temperature: 0.3, max_output_tokens: 1024,
        requires_human_review: false, guardrails: {}, use_knowledge: true, status: "active", ...data, created_at: new Date(), updated_at: new Date() },
        ["intents", "model_ids", "tool_ids", "guardrails"]))} returning *`;
      await ctx.audit(t, "agent.create", "agent", id, p.company_id, { name });
      return await agentOut(t, a);
    });
  }),
  route("PATCH", "/api/admin/agents/:id", async ({ ctx, body, params: [id] }) => {
    need(ctx, "config:write");
    return await withApp(async (t) => {
      const [a] = await t`select * from agents where id = ${id}`;
      if (!a) err(404, "Agent not found");
      const data = await agentData(t, a.platform_id, body);
      if ("status" in body) data.status = oneOf(body.status, ["active", "inactive"] as const, "status");
      await upd(t, "agents", id, jsonCols(t, data, ["intents", "model_ids", "tool_ids", "guardrails"]));
      const { system_prompt: _sp, ...logged } = data;
      await ctx.audit(t, "agent.update", "agent", id, a.company_id, logged);
      const [n] = await t`select * from agents where id = ${id}`;
      return await agentOut(t, n);
    });
  }),
  route("POST", "/api/admin/agents/:id/playground", async ({ ctx, body, params: [id] }) => {
    need(ctx, "config:write");
    const input = requireStr(body.input, "input", 1, 100000);
    const key = await withApp(async (t) => {
      const [a] = await t`select * from agents where id = ${id}`;
      if (!a) err(404, "Agent not found");
      let [k] = await t`select * from api_keys where platform_id = ${a.platform_id} and name = 'Admin Playground (internal)' and status = 'active' limit 1`;
      if (!k) {
        const g = await generateKey(); // secret discarded: internal key cannot be used externally
        [k] = await t`insert into api_keys ${t(jsonCols(t, { id: newId("KEY", 10), company_id: a.company_id, platform_id: a.platform_id, name: "Admin Playground (internal)",
          prefix: g.prefix, key_hash: g.hash, scopes: ["execute"], allowed_agent_ids: [], rate_limit_per_minute: 30, status: "active",
          created_at: new Date(), updated_at: new Date() }, ["scopes", "allowed_agent_ids"]))} returning *`;
      }
      return { ...k, agent_id: a.id };
    });
    try {
      return await execute(key, { input, agent: key.agent_id, session_id: body.session_id ?? null, user_id: `admin:${ctx.email}`,
        metadata: { playground: true }, routing_strategy: body.routing_strategy ?? null });
    } catch (e) {
      if (e instanceof ExecError) err(e.status, { code: e.code, message: e.message, request_id: e.requestId });
      throw e;
    }
  }),

  // ---------------- tools
  route("GET", "/api/admin/tools", async ({ ctx }) => {
    need(ctx, "admin:read");
    return await withApp(async (t) => {
      const out = [];
      for (const x of await t`select * from tools order by name`) out.push(await toolOut(t, x));
      return out;
    });
  }),
  route("POST", "/api/admin/tools", async ({ ctx, body }) => {
    need(ctx, "config:write");
    const name = requireStr(body.name, "name", 2, 160);
    const id = newId("TL", 8);
    const vid = body.auth_header ? await vaultCreate(String(body.auth_header), `hub_tool_${id}`, `Endeavor Hub AI tool auth: ${name}`) : null;
    return await withApp(async (t) => {
      const slug = slugify(body.slug || name);
      if ((await t`select 1 from tools where slug = ${slug}`).length) err(409, "Tool slug exists");
      const [x] = await t`insert into tools ${t({ id, name, slug, description: String(body.description ?? ""), tool_type: "http", platform_id: body.platform_id || null,
        endpoint: String(body.endpoint ?? ""), auth_header_enc: vid, input_schema: t.json(body.input_schema ?? {}), status: "ready_to_connect",
        unit_cost: money(body.unit_cost ?? 0, "unit_cost"), created_at: new Date(), updated_at: new Date() })} returning *`;
      await ctx.audit(t, "tool.create", "tool", id, null, { name });
      return await toolOut(t, x);
    });
  }),
  route("PATCH", "/api/admin/tools/:id", async ({ ctx, body, params: [id] }) => {
    need(ctx, "config:write");
    const [cur] = await withApp((t) => t`select * from tools where id = ${id}`);
    if (!cur) err(404, "Tool not found");
    const data: R = pick(body, ["name", "description", "endpoint", "input_schema", "unit_cost", "status"]);
    if (data.status) oneOf(data.status, ["ready_to_connect", "connected", "disabled"] as const, "status");
    if (data.status === "connected" && !(data.endpoint || cur.endpoint)) err(422, "A tool needs an endpoint before it can be connected");
    if (data.endpoint && !/^https:\/\//.test(String(data.endpoint))) err(422, "Tool endpoint must use HTTPS");
    if ("unit_cost" in data) data.unit_cost = money(data.unit_cost, "unit_cost");
    if (body.auth_header) {
      if (cur.auth_header_enc) await vaultUpdate(cur.auth_header_enc, String(body.auth_header));
      else data.auth_header_enc = await vaultCreate(String(body.auth_header), `hub_tool_${id}`, `Endeavor Hub AI tool auth: ${cur.name}`);
    }
    return await withApp(async (t) => {
      await upd(t, "tools", id, jsonCols(t, data, ["input_schema"]));
      await ctx.audit(t, "tool.update", "tool", id, null, { ...data, auth_header_enc: undefined });
      const [x] = await t`select * from tools where id = ${id}`;
      return await toolOut(t, x);
    });
  }),
  route("POST", "/api/admin/tools/:id/test", async ({ ctx, params: [id] }) => {
    need(ctx, "config:write");
    const [x] = await withApp((t) => t`select * from tools where id = ${id}`);
    if (!x) err(404, "Tool not found");
    if (!x.endpoint) return { ok: false, message: "Ready to Connect — no endpoint configured" };
    let ok = false, message = "";
    try { const r = await fetch(x.endpoint, { signal: AbortSignal.timeout(10000) }); ok = r.status < 500; message = `HTTP ${r.status}`; await r.body?.cancel(); }
    catch (e) { message = (e as Error).message; }
    await withApp((t) => ctx.audit(t, "tool.test", "tool", id, null, { ok, message }));
    return { ok, message };
  }),

  // ---------------- knowledge & memory
  route("GET", "/api/admin/knowledge", async ({ ctx, q }) => {
    need(ctx, "admin:read");
    return await withApp(async (t) => ({
      documents: await t`select id, company_id, platform_id, agent_id, title, tags, created_at, updated_at, length(content)::int as chars, left(content, 240) as preview
        from knowledge_docs where true ${q.company_id ? t`and company_id = ${q.company_id}` : t``} ${q.platform_id ? t`and platform_id = ${q.platform_id}` : t``}
        order by updated_at desc`,
      memory_sessions: await t`select platform_id, session_id, count(*)::int as messages, max(at) as last_at from memory_messages
        group by 1, 2 order by max(at) desc limit 100`,
    }));
  }),
  route("POST", "/api/admin/knowledge", async ({ ctx, body }) => {
    need(ctx, "config:write");
    const title = requireStr(body.title, "title", 1, 200), content = requireStr(body.content, "content", 1, 200000);
    return await withApp(async (t) => {
      if (!(await t`select 1 from companies where id = ${body.company_id ?? ""}`).length) err(404, "Company not found");
      if (body.platform_id && !(await t`select 1 from platforms where id = ${body.platform_id} and company_id = ${body.company_id}`).length) err(422, "Platform does not belong to company");
      const id = newId("KDOC", 8);
      const [d] = await t`insert into knowledge_docs ${t({ id, company_id: body.company_id, platform_id: body.platform_id || null, agent_id: body.agent_id || null,
        title, content, tags: t.json(Array.isArray(body.tags) ? body.tags : []), created_at: new Date(), updated_at: new Date() })} returning *`;
      await ctx.audit(t, "knowledge.create", "knowledge", id, body.company_id, { title });
      return d;
    });
  }),
  route("DELETE", "/api/admin/knowledge/:id", async ({ ctx, params: [id] }) => {
    need(ctx, "config:write");
    return await withApp(async (t) => {
      const [d] = await t`delete from knowledge_docs where id = ${id} returning company_id, title`;
      if (!d) err(404, "Document not found");
      await ctx.audit(t, "knowledge.delete", "knowledge", id, d.company_id, { title: d.title });
      return { ok: true };
    });
  }),
  route("DELETE", "/api/admin/memory/:p/:s", async ({ ctx, params: [p, s] }) => {
    need(ctx, "config:write");
    return await withApp(async (t) => {
      const r = await t`delete from memory_messages where platform_id = ${p} and session_id = ${decodeURIComponent(s)} returning id`;
      await ctx.audit(t, "memory.clear", "memory", decodeURIComponent(s), null, { platform_id: p, deleted: r.length });
      return { deleted: r.length };
    });
  }),

  // ---------------- request log & audit
  route("GET", "/api/admin/requests", async ({ ctx, q }) => {
    need(ctx, "admin:read");
    return await withApp((t) => t`select e.id, e.idempotency_key, e.company_id, e.platform_id, e.api_key_id, e.external_user_id, e.orchestrator_id, e.agent_id,
        e.provider_id, e.model_name, e.status, left(e.output_text, 500) as output_text, e.error, e.latency_ms, e.created_at,
        (select coalesce(sum(provider_cost),0) from usage_records u where u.request_id = e.id) as provider_cost
      from execution_requests e where true ${q.company_id ? t`and e.company_id = ${q.company_id}` : t``} ${q.platform_id ? t`and e.platform_id = ${q.platform_id}` : t``}
      ${q.status ? t`and e.status = ${q.status}` : t``} order by e.created_at desc limit ${Math.min(1000, N(q.limit) || 200)}`);
  }),
  route("GET", "/api/admin/requests/:id", async ({ ctx, params: [id] }) => {
    need(ctx, "admin:read");
    return await withApp(async (t) => {
      const [r] = await t`select * from execution_requests where id = ${id}`;
      if (!r) err(404, "Request not found");
      return { request: r, usage: await t`select * from usage_records where request_id = ${id} order by call_seq` };
    });
  }),
  route("GET", "/api/admin/audit-logs", async ({ ctx, q }) => {
    need(ctx, "admin:read");
    return await withApp((t) => t`select a.*, coalesce(p.email, a.actor_id) as actor from audit_logs a left join profiles p on p.id::text = a.actor_id
      where true ${q.action ? t`and a.action like ${q.action + "%"}` : t``} ${q.company_id ? t`and a.company_id = ${q.company_id}` : t``}
      ${q.actor_id ? t`and a.actor_id = ${q.actor_id}` : t``} order by a.at desc limit ${Math.min(1000, N(q.limit) || 200)} offset ${N(q.offset)}`);
  }),

  // ---------------- users (Supabase Auth) & permissions
  route("GET", "/api/admin/users", async ({ ctx }) => {
    need(ctx, "admin:read");
    const profiles = await withApp((t) => t`select * from profiles order by email`);
    const { data } = await adminAuth().listUsers({ perPage: 1000 });
    const byId = new Map<string, R>((data?.users ?? []).map((u: R) => [u.id, u]));
    return {
      users: profiles.map((p: R) => {
        const u = byId.get(p.id);
        return { ...p, mfa_enabled: (u?.factors ?? []).some((f: R) => f.status === "verified"), last_login_at: u?.last_sign_in_at ?? p.last_login_at,
          email_confirmed: !!u?.email_confirmed_at };
      }),
      roles: Object.fromEntries(Object.entries(ROLE_PERMISSIONS).filter(([r]) => r !== "pending")),
    };
  }),
  route("POST", "/api/admin/users", async ({ ctx, body }) => {
    need(ctx, "users:write");
    if (!emailOk(body.email)) err(422, "Valid email required");
    const email = String(body.email).toLowerCase();
    const role = checkRole(ctx, body.role, body.company_id);
    if (body.password) passwordPolicy(String(body.password));
    const a = adminAuth();
    const res = body.password
      ? await a.createUser({ email, password: String(body.password), email_confirm: true })
      : await a.inviteUserByEmail(email, SITE_URL ? { redirectTo: SITE_URL } : undefined);
    if (res.error) err(409, res.error.message);
    const uid = res.data.user!.id;
    return await withApp(async (t) => {
      await t`insert into profiles (id, email) values (${uid}, ${email}) on conflict (id) do nothing`;
      const [p] = await t`update profiles set name = ${String(body.name ?? "")}, role = ${role}, company_id = ${role === "company_admin" ? body.company_id : null},
        updated_at = now() where id = ${uid} returning *`;
      if (role === "company_admin" && !(await t`select 1 from companies where id = ${body.company_id}`).length) err(422, "Unknown company");
      await ctx.audit(t, "user.create", "user", uid, p.company_id, { email, role, invited: !body.password });
      return p;
    });
  }),
  route("PATCH", "/api/admin/users/:id", async ({ ctx, body, params: [id] }) => {
    need(ctx, "users:write");
    return await withApp(async (t) => {
      const [u] = await t`select * from profiles where id = ${id}`;
      if (!u) err(404, "User not found");
      if (u.role === "super_admin" && ctx.profile.role !== "super_admin") err(403, "Only a super_admin can modify a super_admin");
      if (u.id === ctx.userId && (body.is_active === false || ("role" in body && body.role !== u.role))) err(409, "You cannot deactivate or change the role of your own account");
      const data: R = pick(body, ["name", "role", "company_id", "is_active"]);
      if ("role" in data) data.role = checkRole(ctx, data.role, data.company_id ?? u.company_id);
      if (data.role && data.role !== "company_admin") data.company_id = null;
      await upd(t, "profiles", id, data);
      if ("is_active" in data) {
        await adminAuth().updateUserById(id, { ban_duration: data.is_active ? "none" : "876000h" });
      }
      await ctx.audit(t, "user.update", "user", id, u.company_id, data);
      const [n] = await t`select * from profiles where id = ${id}`;
      return n;
    });
  }),
  route("POST", "/api/admin/users/:id/reset-mfa", async ({ ctx, params: [id] }) => {
    need(ctx, "users:write");
    const a = adminAuth();
    const { data } = await a.mfa.listFactors({ userId: id });
    for (const f of data?.factors ?? []) await a.mfa.deleteFactor({ id: f.id, userId: id });
    await withApp((t) => ctx.audit(t, "user.mfa_reset", "user", id));
    return { ok: true };
  }),

  // ---------------- settings
  route("GET", "/api/admin/settings", async ({ ctx }) => {
    need(ctx, "admin:read");
    const [s] = await withApp((t) => t`select value from settings where key = 'general'`);
    const env = (k: string) => (Deno.env.get(k) ? "configured" : "ready_to_connect");
    return { general: s?.value ?? {}, system: {
      environment: "production (Supabase Edge Function)", backend: "Supabase Edge Function 'hub'", database: "Supabase Postgres — private schema 'hub' (RLS)",
      secrets: "Supabase Vault", auth: "Supabase Auth (TOTP MFA)", email: env("RESEND_API_KEY"), stripe: env("STRIPE_SECRET_KEY"),
      stripe_webhook: env("STRIPE_WEBHOOK_SECRET"), quickbooks: env("QUICKBOOKS_CLIENT_ID"), site_url: SITE_URL || "not set" } };
  }),
  route("PUT", "/api/admin/settings", async ({ ctx, body }) => {
    need(ctx, "settings:write");
    return await withApp(async (t) => {
      const [s] = await t`select value from settings where key = 'general'`;
      const v: R = { ...(s?.value ?? {}), ...pick(body, ["issuer_name", "issuer_address", "invoice_net_days", "default_alert_thresholds"]) };
      // access keys hidden from the console list (Admin > Hub AI > Chaves de acesso): only a list of ids, nothing is deleted
      if (Array.isArray(body.hidden_api_key_ids)) v.hidden_api_key_ids = [...new Set((body.hidden_api_key_ids as unknown[]).filter((x) => typeof x === "string" && /^[A-Za-z0-9_-]{1,32}$/.test(x)))].slice(0, 1000);
      await t`insert into settings (key, value) values ('general', ${t.json(v)}) on conflict (key) do update set value = excluded.value`;
      await ctx.audit(t, "settings.update", "", "", null, body);
      return { general: v };
    });
  }),

  // ---------------- approvals (human review)
  route("GET", "/api/admin/approvals", async ({ ctx, q }) => {
    need(ctx, "admin:read");
    const st = q.status || "pending";
    return await withApp((t) => t`select a.*, coalesce(c.name, '') as company_name from approval_requests a left join companies c on c.id = a.company_id
      ${st === "all" ? t`` : t`where a.status = ${st}`} order by a.created_at desc limit 200`);
  }),
  route("POST", "/api/admin/approvals/:id/decide", async ({ ctx, body, params: [id] }) => {
    need(ctx, "approvals:write");
    return await withApp(async (t) => {
      const [a] = await t`select * from approval_requests where id = ${id} for update`;
      if (!a) err(404, "Approval not found");
      if (a.status !== "pending") err(409, "Already decided");
      const status = body.approve ? "approved" : "rejected";
      if (a.kind === "agent_output") {
        const [r] = await t`select * from execution_requests where id = ${a.reference_id}`;
        if (r) {
          if (body.approve) {
            const out = body.edited_output != null ? String(body.edited_output) : r.output_text;
            await t`update execution_requests set status = 'completed', output_text = ${out} where id = ${r.id}`;
            const sid = r.input_payload?.session_id;
            if (sid) await t`insert into memory_messages (company_id, platform_id, session_id, role, content, at) values (${r.company_id}, ${r.platform_id}, ${sid}, 'assistant', ${out}, now())`;
          } else await t`update execution_requests set status = 'rejected', error = ${"Rejected by reviewer: " + String(body.note ?? "")} where id = ${r.id}`;
        }
      } else if (a.kind === "budget_increase" && body.approve) {
        if (body.new_hard_limit == null && body.new_monthly_budget == null) err(422, "Provide new_hard_limit and/or new_monthly_budget to approve an increase");
        const bid = a.payload?.budget_id;
        if (body.new_hard_limit != null) await t`update budgets set hard_limit = ${money(body.new_hard_limit, "new_hard_limit")}, updated_at = now() where id = ${bid}`;
        if (body.new_monthly_budget != null) await t`update budgets set monthly_budget = ${money(body.new_monthly_budget, "new_monthly_budget")}, updated_at = now() where id = ${bid}`;
        await t`update companies set status = 'active', suspended_reason = '', updated_at = now() where id = ${a.company_id} and status = 'suspended'`;
        await ctx.audit(t, "budget.increase_approved", "budget", bid, a.company_id, pick(body, ["new_hard_limit", "new_monthly_budget"]));
      }
      const [n] = await t`update approval_requests set status = ${status}, decided_by = ${ctx.userId}, decided_at = now(),
        decision_note = ${String(body.note ?? "")}, updated_at = now() where id = ${id} returning *`;
      await ctx.audit(t, `approval.${status}`, "approval", id, a.company_id, { kind: a.kind, note: body.note ?? "" });
      return n;
    });
  }),
];

// ---------------------------------------------------------------- validation helpers
const COMPANY_FIELDS = ["name", "dba", "website", "email", "business_category", "status", "billing_mode", "billing_contact", "billing_email",
  "billing_address", "payment_method", "pricing_plan_key", "is_group_company"];
function companyData(body: R, creating: boolean) {
  const d: R = pick(body, COMPANY_FIELDS);
  if (creating || "name" in d) d.name = requireStr(d.name, "name", 2, 200);
  if ("status" in d) oneOf(d.status, ["active", "suspended", "inactive"] as const, "status");
  if ("billing_mode" in d) oneOf(d.billing_mode, ["internal", "external"] as const, "billing_mode");
  for (const k of ["email", "billing_email"]) {
    if (k in d) { if (d[k] === null || d[k] === "") d[k] = ""; else if (!emailOk(d[k])) err(422, `${k}: invalid email`); }
  }
  for (const k of ["dba", "website", "business_category", "billing_contact", "billing_address", "payment_method"]) if (k in d) d[k] = String(d[k] ?? "");
  return d;
}
async function checkPlan(t: Tx, key: unknown) {
  if (key && !(await t`select 1 from pricing_plans where plan_key = ${String(key)} and is_current`).length) err(422, "Unknown pricing plan");
}
function keyData(body: R, creating: boolean) {
  const d: R = pick(body, ["name", "scopes", "allowed_agent_ids", "rate_limit_per_minute", "monthly_spend_limit", "daily_request_limit", "expires_at"]);
  if (creating || "name" in d) d.name = requireStr(d.name, "name", 2, 120);
  if ("scopes" in d) { const bad = (d.scopes ?? []).filter((s: string) => !SCOPES.includes(s)); if (bad.length) err(422, `Unknown scopes: ${bad.join(", ")}`); }
  if ("rate_limit_per_minute" in d) { const n = N(d.rate_limit_per_minute); if (n < 1 || n > 100000) err(422, "rate_limit_per_minute must be 1-100000"); d.rate_limit_per_minute = n; }
  if ("monthly_spend_limit" in d) d.monthly_spend_limit = money(d.monthly_spend_limit, "monthly_spend_limit", { nullable: true });
  if ("daily_request_limit" in d) d.daily_request_limit = d.daily_request_limit ? N(d.daily_request_limit) : null;
  if ("expires_at" in d) d.expires_at = d.expires_at ? new Date(d.expires_at) : null;
  return d;
}
async function checkAgents(t: Tx, platformId: string, ids: string[] | undefined) {
  for (const a of ids ?? []) if (!(await t`select 1 from agents where id = ${a} and platform_id = ${platformId}`).length) err(422, `Agent ${a} does not belong to this platform`);
}
async function agentData(t: Tx, platformId: string, body: R) {
  const d: R = pick(body, ["name", "description", "system_prompt", "intents", "model_ids", "routing_strategy", "tool_ids", "temperature",
    "max_output_tokens", "requires_human_review", "guardrails", "use_knowledge"]);
  if ("routing_strategy" in d && d.routing_strategy) oneOf(d.routing_strategy, STRATEGIES, "routing_strategy");
  if ("routing_strategy" in d && !d.routing_strategy) d.routing_strategy = null;
  if ("temperature" in d) { const n = N(d.temperature); if (n < 0 || n > 2) err(422, "temperature must be 0-2"); d.temperature = n; }
  if ("max_output_tokens" in d) { const n = N(d.max_output_tokens); if (n < 1 || n > 200000) err(422, "max_output_tokens must be 1-200000"); d.max_output_tokens = n; }
  for (const m of d.model_ids ?? []) if (!(await t`select 1 from ai_models where id = ${m}`).length) err(422, `Unknown model ${m}`);
  for (const x of d.tool_ids ?? []) if (!(await t`select 1 from tools where id = ${x} and (platform_id is null or platform_id = ${platformId})`).length) err(422, `Tool ${x} not available to this platform`);
  validateRules(d.guardrails);
  return d;
}
function checkRole(ctx: Ctx, role: unknown, companyId: unknown) {
  const r = oneOf(role, ROLES, "role");
  if (r === "super_admin" && ctx.profile.role !== "super_admin") err(403, "Only a super_admin can grant super_admin");
  if (r === "company_admin" && !companyId) err(422, "company_admin requires company_id");
  return r;
}
function passwordPolicy(pw: string) {
  const errs = [];
  if (pw.length < 12) errs.push("at least 12 characters");
  if (!/[a-z]/.test(pw) || !/[A-Z]/.test(pw)) errs.push("upper and lower case letters");
  if (!/\d/.test(pw)) errs.push("at least one digit");
  if (!/[^A-Za-z0-9]/.test(pw)) errs.push("at least one symbol");
  if (errs.length) err(422, "Password must contain " + errs.join(", "));
}
async function addPrice(t: Tx, ctx: Ctx, modelId: string, body: R) {
  const eff = body.effective_from ? new Date(body.effective_from) : new Date();
  const open = await t`select * from model_prices where model_id = ${modelId} and effective_to is null`;
  for (const p of open) {
    if (new Date(p.effective_from) >= eff) err(422, "effective_from must be after the current price version");
    await t`update model_prices set effective_to = ${eff} where id = ${p.id}`;
  }
  const row = { id: newId("PRC", 10), model_id: modelId, input_per_mtok: money(body.input_per_mtok, "input_per_mtok"), output_per_mtok: money(body.output_per_mtok, "output_per_mtok"),
    cached_input_per_mtok: money(body.cached_input_per_mtok ?? 0, "cached_input_per_mtok"), per_image: money(body.per_image ?? 0, "per_image"),
    per_audio_minute: money(body.per_audio_minute ?? 0, "per_audio_minute"), per_tool_call: money(body.per_tool_call ?? 0, "per_tool_call"),
    effective_from: eff, effective_to: null, source: String(body.source ?? "admin").slice(0, 255), created_by: ctx.userId };
  const [p] = await t`insert into model_prices ${t(row)} returning *`;
  await ctx.audit(t, "model.price_version", "model", modelId, null, row);
  return p;
}
export { sql };
