// Execution pipeline:
// Platform API key -> Master Orchestrator rules -> Platform Orchestrator -> Agent -> Model Router -> Provider (fallback)
// -> Usage metering -> Budgets/alerts -> Response (or held for human review).
// Provider calls happen OUTSIDE database transactions (no connection held while waiting on the vendor).
import { audit, Tx, vaultRead, withApp } from "./db.ts";
import { billableFor, currentPlan, priceAt, providerCost, spend } from "./pricing.ts";
import { chat, ChatResult, Msg, ProviderError } from "./providers.ts";
import { dayStart, err, HttpError, monthStart, N, newId, randomHex } from "./util.ts";

// deno-lint-ignore no-explicit-any
type R = Record<string, any>;
export const STRATEGIES = ["balanced", "cost", "speed", "capability"] as const;
const CIRCUIT_OPEN_AFTER = 5;

export class ExecError extends HttpError {
  constructor(status: number, public code: string, message: string, public requestId = "") {
    super(status, message);
  }
}
const xerr = (status: number, code: string, message: string, rid = ""): never => { throw new ExecError(status, code, message, rid); };
export const newRequestId = () => "req_" + randomHex(12);

export interface ExecInput {
  input?: string | null; messages?: Msg[] | null; agent?: string | null; task?: string | null; session_id?: string | null;
  user_id?: string; metadata?: R; required_capabilities?: string[]; routing_strategy?: string | null;
  max_output_tokens?: number | null; idempotency_key?: string | null;
}

const words = (s: string) => new Set((s.toLowerCase().match(/[a-zA-ZÀ-ÿ0-9-]{3,}/g) ?? []));

export function guardrails(rules: R, text: string): { blocked: string | null; review: boolean } {
  for (const pat of rules?.blocked_patterns ?? []) {
    try { if (new RegExp(pat, "i").test(text)) return { blocked: `Request blocked by deterministic rule: /${pat}/`, review: false }; } catch { /* invalid regex ignored */ }
  }
  if (rules?.max_input_chars && text.length > N(rules.max_input_chars)) return { blocked: `Input exceeds ${rules.max_input_chars} characters`, review: false };
  const review = (rules?.review_keywords ?? []).some((k: string) => text.toLowerCase().includes(String(k).toLowerCase()));
  return { blocked: null, review };
}

export async function candidatesFor(t: Tx, agent: R | null, strategy: string, required: string[] = [], at = new Date()) {
  const preferred: string[] = agent?.model_ids ?? [];
  const rows: R[] = await t`select m.*, p.name as provider_name, p.provider_type, p.status as provider_status,
      p.consecutive_failures, p.id as p_id, p.endpoint as p_endpoint, p.extra as p_extra, p.api_key_enc as p_key
    from ai_models m join providers p on p.id = m.provider_id
    where m.is_active and p.status = 'connected' and p.consecutive_failures < ${CIRCUIT_OPEN_AFTER}
    ${preferred.length ? t`and m.id in ${t(preferred)}` : t``}`;
  const out: R[] = [];
  for (const m of rows) {
    if (required.length && !required.every((c) => (m.capabilities ?? []).includes(c))) continue;
    const pr = await priceAt(t, m.id, at);
    out.push({ model: m, blended: pr ? (N(pr.input_per_mtok) + N(pr.output_per_mtok)) / 2 : 0, score: 0 });
  }
  if (!out.length) return out;
  const maxP = Math.max(...out.map((c) => c.blended)) || 1;
  for (const c of out) {
    const cost = (1 - c.blended / maxP) * 10, m = c.model;
    c.score = strategy === "cost" ? cost * 10 + m.capability_score * 0.1
      : strategy === "speed" ? m.speed_score * 10 + cost * 0.1
      : strategy === "capability" ? m.capability_score * 10 + m.speed_score * 0.1
      : 0.4 * m.capability_score + 0.3 * m.speed_score + 0.3 * cost;
    const i = preferred.indexOf(m.id);
    if (i >= 0) c.score += (preferred.length - i) * 0.001;
  }
  return out.sort((a, b) => b.score - a.score);
}

export function responseFor(req: R, extra: R = {}) {
  const out: R = {
    request_id: req.id, status: req.status, company_id: req.company_id, platform_id: req.platform_id,
    orchestrator_id: req.orchestrator_id, agent_id: req.agent_id, provider_id: req.provider_id, model: req.model_name,
    latency_ms: req.latency_ms, replayed: !!extra.replayed, output: req.status === "completed" ? req.output_text : null,
  };
  if (req.status === "pending_review") out.message = "Output held for human review (sensitive financial/regulatory decision). Poll GET /api/v1/requests/{id}.";
  if (["failed", "blocked", "rejected"].includes(req.status)) out.error = req.error;
  if (extra.usage) out.usage = extra.usage;
  return out;
}

export async function checkBudgets(t: Tx, company: R, platformId: string, now: Date) {
  if (company.status !== "active") xerr(402, "company_inactive", `Company is ${company.status}${company.suspended_reason ? `: ${company.suspended_reason}` : ""}`);
  const budgets: R[] = await t`select * from budgets where company_id = ${company.id} and (platform_id is null or platform_id = ${platformId})`;
  for (const b of budgets) {
    if (b.hard_limit !== null) {
      const used = await spend(t, company.id, monthStart(now), b.platform_id, b.measure);
      if (used >= N(b.hard_limit)) {
        const reason = `monthly hard spending limit reached (${used.toFixed(2)} / ${N(b.hard_limit).toFixed(2)} USD)`;
        if (b.auto_suspend && company.status !== "suspended") {
          await t`update companies set status = 'suspended', suspended_reason = ${reason}, updated_at = now() where id = ${company.id}`;
          await t`insert into cost_alerts (company_id, platform_id, level, message, at, acknowledged) values (${company.id}, ${b.platform_id}, 'critical', ${"Company automatically suspended: " + reason}, now(), false)`;
          await t`insert into approval_requests (id, kind, company_id, reference_id, summary, payload, status, decided_by, decision_note, created_at, updated_at)
            values (${newId("APR", 8)}, 'budget_increase', ${company.id}, ${b.id}, ${`${company.name}: ${reason}. Approve a limit increase to resume service.`},
            ${t.json({ budget_id: b.id, reason })}, 'pending', '', '', now(), now())`;
          await audit(t, { action: "budget.auto_suspend", actor_type: "system", entity_type: "company", entity_id: company.id, company_id: company.id, details: { reason } });
        }
        return { code: "hard_limit", message: reason };
      }
    }
    if (b.daily_limit !== null) {
      const today = await spend(t, company.id, dayStart(now), b.platform_id, b.measure);
      if (today >= N(b.daily_limit)) return { code: "daily_limit", message: `daily usage limit reached (${today.toFixed(2)} / ${N(b.daily_limit).toFixed(2)} USD)` };
    }
  }
  return null;
}

export async function afterUsage(t: Tx, company: R, platformId: string, now: Date) {
  const period = now.toISOString().slice(0, 7);
  const budgets: R[] = await t`select * from budgets where company_id = ${company.id} and (platform_id is null or platform_id = ${platformId})`;
  for (const b of budgets) {
    const ref = b.monthly_budget ?? b.hard_limit;
    if (ref === null || N(ref) <= 0) continue;
    const used = await spend(t, company.id, monthStart(now), b.platform_id, b.measure);
    const pct = used / N(ref) * 100;
    const sent = { ...(b.alerts_sent ?? {}) };
    const done = new Set<number>(sent[period] ?? []);
    for (const th of [...(b.alert_thresholds ?? [])].map(Number).sort((a, c) => a - c)) {
      if (pct >= th && !done.has(th)) {
        const level = th >= 100 ? "critical" : th >= 80 ? "warning" : "info";
        await t`insert into cost_alerts (company_id, platform_id, level, message, at, acknowledged) values (${company.id}, ${b.platform_id}, ${level},
          ${`${company.name} (${b.platform_id ? "platform " + b.platform_id : "company"}) reached ${th}% of monthly budget: ${used.toFixed(2)} / ${N(ref).toFixed(2)} USD`}, now(), false)`;
        done.add(th);
      }
    }
    sent[period] = [...done].sort((a, c) => a - c);
    await t`update budgets set alerts_sent = ${t.json(sent)} where id = ${b.id}`;
  }
}

export async function execute(key: R, inp: ExecInput): Promise<R> {
  const now = new Date();
  // ---------------- phase 1: validation, routing, request row (one transaction)
  const p1 = await withApp(async (t) => {
    if (inp.idempotency_key) {
      const [prev] = await t`select * from execution_requests where api_key_id = ${key.id} and idempotency_key = ${inp.idempotency_key}`;
      if (prev) return { replay: prev };
    }
    const [{ n: recent }] = await t`select count(*)::int as n from execution_requests where api_key_id = ${key.id} and created_at > now() - interval '60 seconds'`;
    if (recent >= Math.max(1, N(key.rate_limit_per_minute))) xerr(429, "rate_limited", "Rate limit exceeded for this API key");
    const [company] = await t`select * from companies where id = ${key.company_id}`;
    const [platform] = await t`select * from platforms where id = ${key.platform_id}`;
    if (!company || !platform || platform.status !== "active") xerr(403, "platform_inactive", "Platform is not active");
    if (key.daily_request_limit) {
      const [{ n }] = await t`select count(*)::int as n from execution_requests where api_key_id = ${key.id} and created_at >= ${dayStart(now)}`;
      if (n >= key.daily_request_limit) xerr(429, "daily_request_limit", "Daily request limit reached for this API key");
    }
    if (key.monthly_spend_limit !== null) {
      const [{ s }] = await t`select coalesce(sum(billable_amount),0) as s from usage_records where api_key_id = ${key.id} and occurred_at >= ${monthStart(now)}`;
      if (N(s) >= N(key.monthly_spend_limit)) xerr(402, "key_spend_limit", "Monthly spend limit reached for this API key");
    }
    const blockedBudget = await checkBudgets(t, company, platform.id, now);
    if (blockedBudget) return { budget: blockedBudget };

    const msgsIn: Msg[] = [...(inp.messages ?? [])].filter((m) => m && ["user", "assistant"].includes(m.role)).map((m) => ({ role: m.role, content: String(m.content ?? "") }));
    if (inp.input) msgsIn.push({ role: "user", content: String(inp.input) });
    if (!msgsIn.length) xerr(422, "empty_input", "Provide 'input' or 'messages'");
    const userText = msgsIn.filter((m) => m.role === "user").map((m) => m.content).join("\n");

    const rid = newRequestId();
    const req: R = { id: rid, idempotency_key: inp.idempotency_key ?? null, company_id: company.id, platform_id: platform.id, api_key_id: key.id,
      external_user_id: String(inp.user_id ?? "").slice(0, 120), orchestrator_id: "", agent_id: "", provider_id: "", model_name: "",
      status: "processing", input_payload: { messages: msgsIn, agent: inp.agent ?? null, task: inp.task ?? null, session_id: inp.session_id ?? null, metadata: inp.metadata ?? {} },
      output_text: "", error: "", latency_ms: 0, created_at: now };
    const fail = async (status: number, code: string, msg: string, st = "failed") => {
      req.status = st; req.error = msg;
      await t`insert into execution_requests ${t({ ...req, input_payload: t.json(req.input_payload) })} on conflict do nothing`;
      await audit(t, { action: `execute.${st}`, actor_type: "api_key", actor_id: key.id, entity_type: "request", entity_id: rid, company_id: company.id, details: { code } });
      return { fail: { status, code, msg, rid } };
    };

    const [master] = await t`select * from orchestrators where kind = 'master' limit 1`;
    let g = guardrails(master?.rules ?? {}, userText);
    if (g.blocked) return await fail(422, "blocked", g.blocked, "blocked");
    let review = g.review;
    const [orch] = await t`select * from orchestrators where kind = 'platform' and platform_id = ${platform.id} and status = 'active' limit 1`;
    if (!orch) return await fail(409, "no_orchestrator", "No active orchestrator configured for this platform");
    req.orchestrator_id = orch.id;
    g = guardrails(orch.rules ?? {}, userText);
    if (g.blocked) return await fail(422, "blocked", g.blocked, "blocked");
    review ||= g.review;

    const agents: R[] = await t`select * from agents where platform_id = ${platform.id} and status = 'active' order by created_at`;
    let agent: R | undefined;
    if (inp.agent) agent = agents.find((a) => a.slug === inp.agent || a.id === inp.agent);
    else {
      const hay = `${inp.task ?? ""} ${userText}`.toLowerCase(), ws = words(hay);
      let best = 0;
      for (const a of agents) {
        const s = (a.intents ?? []).filter((k: string) => ws.has(k.toLowerCase()) || hay.includes(k.toLowerCase())).length;
        if (s > best) { best = s; agent = a; }
      }
      agent ??= agents.find((a) => a.id === orch.default_agent_id) ?? agents[0];
    }
    if (!agent) return await fail(404, "agent_not_found", "No matching active agent for this platform");
    if ((key.allowed_agent_ids ?? []).length && !key.allowed_agent_ids.includes(agent.id)) return await fail(403, "agent_not_allowed", "This API key is not authorized for the selected agent");
    req.agent_id = agent.id;
    g = guardrails(agent.guardrails ?? {}, userText);
    if (g.blocked) return await fail(422, "blocked", g.blocked, "blocked");
    review ||= g.review || agent.requires_human_review;

    // prompt: system + knowledge + memory + conversation
    const sys = [agent.system_prompt || `You are ${agent.name}.`];
    if (agent.use_knowledge) {
      const docs: R[] = await t`select title, content, tags from knowledge_docs where company_id = ${agent.company_id}
        and (platform_id is null or platform_id = ${platform.id}) and (agent_id is null or agent_id = ${agent.id}) limit 200`;
      const terms = [...words(userText)];
      const scored = docs.map((d) => {
        const h = `${d.title} ${d.content} ${(d.tags ?? []).join(" ")}`.toLowerCase();
        return { d, s: terms.reduce((a, w) => a + (h.split(w).length - 1), 0) };
      }).filter((x) => x.s > 0).sort((a, b) => b.s - a.s).slice(0, 3);
      if (scored.length) sys.push("Reference knowledge (use only if relevant):\n" + scored.map((x) => `[${x.d.title}]\n${String(x.d.content).slice(0, 1500)}`).join("\n---\n"));
    }
    let msgs: Msg[] = [{ role: "system", content: sys.join("\n\n") }];
    if (inp.session_id) {
      const hist: R[] = await t`select role, content from (select * from memory_messages where platform_id = ${platform.id} and session_id = ${inp.session_id}
        order by id desc limit 20) h order by id`;
      msgs = msgs.concat(hist.map((h) => ({ role: h.role, content: h.content })));
    }
    msgs = msgs.concat(msgsIn);
    const strategy = inp.routing_strategy || agent.routing_strategy || orch.routing_strategy || "balanced";
    const cands = await candidatesFor(t, agent, strategy, inp.required_capabilities ?? [], now);
    if (!cands.length) return await fail(503, "no_model_available", "No connected AI provider/model available for this agent (providers may be 'Ready to Connect')");
    const plan = await currentPlan(t, company);
    const mtd = await spend(t, company.id, monthStart(now), null, "provider_cost");
    await t`insert into execution_requests ${t({ ...req, input_payload: t.json(req.input_payload) })}`;
    await t`update api_keys set last_used_at = now() where id = ${key.id}`;
    return { req, company, platform, agent, orch, msgs, msgsIn, userText, cands: cands.slice(0, 3), plan, mtd, review };
  });
  if ("replay" in p1) return responseFor(p1.replay, { replayed: true });
  if ("budget" in p1) xerr(402, p1.budget!.code, p1.budget!.message);
  if ("fail" in p1) xerr(p1.fail!.status, p1.fail!.code, p1.fail!.msg, p1.fail!.rid);
  const { req, company, platform, agent, orch, msgs, msgsIn, userText, cands, plan, mtd, review } = p1 as R;

  // ---------------- phase 2: provider calls with fallback (no DB transaction open)
  let result: ChatResult | null = null, used: R | null = null;
  const failures: R[] = [], errors: string[] = [];
  for (const c of cands) {
    const m = c.model;
    const p = { provider_type: m.provider_type, endpoint: m.p_endpoint, extra: m.p_extra ?? {} };
    try {
      const k = await vaultRead(m.p_key);
      result = await chat(p, k, m.model_name, msgs, inp.max_output_tokens || agent.max_output_tokens, N(agent.temperature));
      used = m;
      break;
    } catch (e) {
      const pe = e instanceof ProviderError ? e : new ProviderError(String((e as Error).message));
      errors.push(`${m.provider_name}/${m.model_name}: ${pe.message}`);
      failures.push(m);
    }
  }

  // ---------------- phase 3: metering, review, memory, budgets (one transaction)
  return await withApp(async (t) => {
    let seq = 0;
    for (const m of failures) {
      await t`update providers set consecutive_failures = consecutive_failures + 1 where id = ${m.p_id}`;
      await t`insert into usage_records (id, request_id, call_seq, company_id, platform_id, api_key_id, agent_id, orchestrator_id, provider_id, provider_type,
        model_name, occurred_at, input_tokens, output_tokens, cached_tokens, images, audio_minutes, embedding_tokens, tool_calls, unit_prices, provider_cost,
        billable_amount, pricing_plan_id, usage_source, cost_status, execution_status, environment)
        values (${newId("USG", 12)}, ${req.id}, ${seq++}, ${company.id}, ${platform.id}, ${req.api_key_id}, ${agent.id}, ${orch.id}, ${m.p_id}, ${m.provider_type},
        ${m.model_name}, ${now}, 0, 0, 0, 0, 0, 0, 0, ${t.json({})}, 0, 0, ${plan?.id ?? null}, 'provider_reported', 'estimated', 'failed', 'live')`;
    }
    if (!result || !used) {
      await t`update execution_requests set status = 'failed', error = ${"All candidate models failed: " + errors.join(" | ")} where id = ${req.id}`;
      await audit(t, { action: "execute.failed", actor_type: "api_key", actor_id: req.api_key_id, entity_type: "request", entity_id: req.id, company_id: company.id, details: { code: "provider_error" } });
      return { __error: [502, "provider_error", "All candidate models failed: " + errors.join(" | "), req.id] } as R;
    }
    await t`update providers set consecutive_failures = 0 where id = ${used.p_id}`;
    const price = await priceAt(t, used.id, now);
    const { cost, unit } = providerCost(price, result);
    const billable = billableFor(plan, cost, { model: used.model_name, agent_id: agent.id, platform_id: platform.id, provider: used.provider_type }, mtd);
    const usage = { input_tokens: result.input_tokens, output_tokens: result.output_tokens, cached_tokens: result.cached_tokens,
      usage_source: result.usage_reported ? "provider_reported" : "estimated", billable_amount: billable.toFixed(6) };
    await t`insert into usage_records (id, request_id, call_seq, company_id, platform_id, api_key_id, agent_id, orchestrator_id, provider_id, provider_type,
      model_name, occurred_at, input_tokens, output_tokens, cached_tokens, images, audio_minutes, embedding_tokens, tool_calls, price_id, unit_prices, provider_cost,
      billable_amount, pricing_plan_id, usage_source, cost_status, execution_status, environment)
      values (${newId("USG", 12)}, ${req.id}, ${seq}, ${company.id}, ${platform.id}, ${req.api_key_id}, ${agent.id}, ${orch.id}, ${used.p_id}, ${used.provider_type},
      ${used.model_name}, ${now}, ${result.input_tokens}, ${result.output_tokens}, ${result.cached_tokens}, 0, 0, 0, 0, ${price?.id ?? null}, ${t.json(unit)},
      ${cost.toFixed(6)}, ${billable.toFixed(6)}, ${plan?.id ?? null}, ${usage.usage_source}, 'estimated', 'completed', 'live')`;
    const status = review ? "pending_review" : "completed";
    const [upd] = await t`update execution_requests set provider_id = ${used.p_id}, model_name = ${used.model_name}, output_text = ${result.text},
      latency_ms = ${result.latency_ms}, status = ${status} where id = ${req.id} returning *`;
    if (review) {
      await t`insert into approval_requests (id, kind, company_id, reference_id, summary, payload, status, decided_by, decision_note, created_at, updated_at)
        values (${newId("APR", 8)}, 'agent_output', ${company.id}, ${req.id}, ${`${agent.name} (${platform.name}) output requires human review`},
        ${t.json({ agent_id: agent.id, input: userText.slice(0, 2000), output: result.text.slice(0, 8000) })}, 'pending', '', '', now(), now())`;
    }
    if (inp.session_id) {
      for (const m of msgsIn) await t`insert into memory_messages (company_id, platform_id, session_id, role, content, at) values (${company.id}, ${platform.id}, ${inp.session_id}, ${m.role}, ${m.content}, now())`;
      if (!review) await t`insert into memory_messages (company_id, platform_id, session_id, role, content, at) values (${company.id}, ${platform.id}, ${inp.session_id}, 'assistant', ${result.text}, now())`;
    }
    await afterUsage(t, company, platform.id, now);
    return responseFor(upd, { usage });
  }).then((r) => {
    if (r.__error) xerr(...(r.__error as [number, string, string, string]));
    return r;
  });
}

export { err };
