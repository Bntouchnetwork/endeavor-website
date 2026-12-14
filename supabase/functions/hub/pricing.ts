// Provider cost (versioned price lists) and billable amount (versioned pricing plans).
import { Tx } from "./db.ts";
import { N, r6 } from "./util.ts";

export const PLAN_TYPES = ["at_cost", "cost_plus_markup", "subscription_plus_usage", "custom"] as const;
// deno-lint-ignore no-explicit-any
type R = Record<string, any>;

export async function priceAt(t: Tx, modelId: string, at: Date): Promise<R | undefined> {
  const [p] = await t`select * from model_prices where model_id = ${modelId} and effective_from <= ${at}
    and (effective_to is null or effective_to > ${at}) order by effective_from desc limit 1`;
  return p;
}

export function providerCost(price: R | undefined, u: { input_tokens?: number; output_tokens?: number; cached_tokens?: number; images?: number; tool_calls?: number }) {
  if (!price) return { cost: 0, unit: {} };
  const cost = (N(u.input_tokens) * N(price.input_per_mtok) + N(u.cached_tokens) * N(price.cached_input_per_mtok) +
    N(u.output_tokens) * N(price.output_per_mtok)) / 1e6 + N(u.images) * N(price.per_image) + N(u.tool_calls) * N(price.per_tool_call);
  return {
    cost: r6(cost),
    unit: { input_per_mtok: price.input_per_mtok, output_per_mtok: price.output_per_mtok, cached_input_per_mtok: price.cached_input_per_mtok,
      per_image: price.per_image, per_audio_minute: price.per_audio_minute, per_tool_call: price.per_tool_call },
  };
}

export async function currentPlan(t: Tx, company: R): Promise<R | undefined> {
  if (!company?.pricing_plan_key) return undefined;
  const [p] = await t`select * from pricing_plans where plan_key = ${company.pricing_plan_key} and is_current`;
  return p;
}

export function billableFor(plan: R | undefined, cost: number, ctx: R = {}, monthToDateCost = 0): number {
  if (!plan || plan.plan_type === "at_cost") return r6(cost);
  if (plan.plan_type === "cost_plus_markup" || plan.plan_type === "subscription_plus_usage") return r6(cost * (1 + N(plan.markup_pct) / 100));
  const rules = plan.rules ?? {};
  for (const rule of rules.rules ?? []) {
    const m = rule.match ?? {};
    if (Object.entries(m).every(([k, v]) => String(ctx[k] ?? "") === String(v))) {
      return r6(cost * (1 + N(rule.markup_pct) / 100) + N(rule.flat_per_request));
    }
  }
  const tiers = [...(rules.volume_tiers ?? [])].sort((a: R, b: R) => N(a.from_cost) - N(b.from_cost));
  if (tiers.length) {
    let pct = N(tiers[0].markup_pct);
    for (const tr of tiers) if (monthToDateCost >= N(tr.from_cost)) pct = N(tr.markup_pct);
    return r6(cost * (1 + pct / 100));
  }
  return r6(cost * (1 + N(plan.markup_pct) / 100));
}

export async function spend(t: Tx, companyId: string, since: Date, platformId: string | null = null, measure = "billable"): Promise<number> {
  const [r] = measure === "billable"
    ? await t`select coalesce(sum(billable_amount),0) as s from usage_records where company_id = ${companyId} and occurred_at >= ${since}
        and environment = 'live' ${platformId ? t`and platform_id = ${platformId}` : t``}`
    : await t`select coalesce(sum(provider_cost),0) as s from usage_records where company_id = ${companyId} and occurred_at >= ${since}
        and environment = 'live' ${platformId ? t`and platform_id = ${platformId}` : t``}`;
  return N(r.s);
}
