// Billing & finance API (/api/admin/usage, pricing-plans, invoices, payments, reconciliations, budgets, alerts, reports)
// plus Stripe webhook. Never charges anything without an explicit admin action.
import { PDFDocument, rgb, StandardFonts } from "npm:pdf-lib@1.17.1";
import { need } from "./auth.ts";
import { audit, Tx, withApp } from "./db.ts";
import { currentPlan, PLAN_TYPES, spend } from "./pricing.ts";
import { Raw, R, Route, route } from "./router.ts";
import { dayStart, err, hmacHex, isoDate, monthStart, N, newId, oneOf, periodBounds, pick, r2, range, s2, s6, timingSafeEq } from "./util.ts";

const env = (k: string) => Deno.env.get(k) ?? "";
const FN_URL = env("HUB_FUNCTION_URL");

export async function names(t: Tx) {
  const m: Record<string, string> = {};
  for (const r of await t`select id, name from companies union all select id, name from platforms union all select id, name from agents union all select id, name from providers`) m[r.id] = r.name;
  return m;
}
export async function general(t: Tx): Promise<R> {
  const [s] = await t`select value from settings where key = 'general'`;
  return s?.value ?? {};
}
const money2 = (v: number) => (Math.abs(v) >= 1 ? s2(v) : s6(v));

// ---------------------------------------------------------------- usage report
const GROUPS: Record<string, string> = { company: "company_id", platform: "platform_id", agent: "agent_id", model: "model_name", provider: "provider_id" };
export async function usageReport(t: Tx, groupBy: string, t0: Date, t1: Date, f: R = {}) {
  let key;
  if (GROUPS[groupBy]) key = t(GROUPS[groupBy]);
  else if (groupBy === "day") key = t.unsafe("to_char(occurred_at, 'YYYY-MM-DD')");
  else if (groupBy === "month") key = t.unsafe("to_char(occurred_at, 'YYYY-MM')");
  else err(422, "group_by must be company|platform|agent|model|provider|day|month");
  const rows = await t`select ${key} as k, count(*)::int as n, coalesce(sum(input_tokens),0)::bigint as tin, coalesce(sum(output_tokens),0)::bigint as tout,
      coalesce(sum(cached_tokens),0)::bigint as tc, coalesce(sum(provider_cost),0) as cost, coalesce(sum(billable_amount),0) as bill,
      count(*) filter (where cost_status = 'estimated')::int as est
    from usage_records where occurred_at >= ${t0} and occurred_at < ${t1} and environment = 'live' and execution_status = 'completed'
    ${f.company_id ? t`and company_id = ${f.company_id}` : t``} ${f.platform_id ? t`and platform_id = ${f.platform_id}` : t``}
    ${f.agent_id ? t`and agent_id = ${f.agent_id}` : t``} ${f.provider_id ? t`and provider_id = ${f.provider_id}` : t``}
    ${f.model ? t`and model_name = ${f.model}` : t``} group by 1 order by 1`;
  const nm = await names(t);
  const tot = { requests: 0, input_tokens: 0, output_tokens: 0, cached_tokens: 0, provider_cost: 0, billable: 0 };
  const out = rows.map((r: R) => {
    const cost = N(r.cost), bill = N(r.bill);
    tot.requests += r.n; tot.input_tokens += Number(r.tin); tot.output_tokens += Number(r.tout); tot.cached_tokens += Number(r.tc);
    tot.provider_cost += cost; tot.billable += bill;
    return { key: r.k, label: ["company", "platform", "agent", "provider"].includes(groupBy) ? (nm[r.k] ?? r.k) : r.k, requests: r.n,
      input_tokens: Number(r.tin), output_tokens: Number(r.tout), cached_tokens: Number(r.tc), provider_cost: money2(cost), billable: money2(bill),
      margin: s2(bill - cost), estimated_records: r.est };
  });
  return { group_by: groupBy, from: isoDate(t0), to: isoDate(new Date(t1.getTime() - 864e5)), rows: out,
    totals: { ...tot, provider_cost: s2(tot.provider_cost), billable: s2(tot.billable), margin: s2(tot.billable - tot.provider_cost) } };
}

// ---------------------------------------------------------------- invoices
export async function markOverdue(t: Tx) {
  await t`update invoices set status = 'overdue', updated_at = now() where status in ('sent','partially_paid') and due_date is not null and due_date < current_date`;
}
async function recalc(t: Tx, invId: string, taxPct: number) {
  const lines = await t`select line_type, amount, provider_cost from invoice_lines where invoice_id = ${invId}`;
  const s: R = { usage: 0, subscription: 0, fee: 0, adjustment: 0, credit: 0 };
  let cost = 0;
  for (const l of lines) { s[l.line_type] = (s[l.line_type] ?? 0) + N(l.amount); cost += N(l.provider_cost); }
  const usage = r2(s.usage), sub = r2(s.subscription), fees = r2(s.fee), adj = r2(s.adjustment + s.credit);
  const subtotal = r2(usage + sub + fees + adj), tax = r2(Math.max(subtotal, 0) * taxPct / 100);
  await t`update invoices set provider_cost = ${r2(cost)}, usage_amount = ${usage}, subscription_amount = ${sub}, fees_amount = ${fees},
    adjustments_amount = ${adj}, subtotal = ${subtotal}, tax_amount = ${tax}, total = ${r2(subtotal + tax)}, updated_at = now() where id = ${invId}`;
}
const line = (invId: string, l: R) => ({ invoice_id: invId, line_type: l.line_type, platform_id: l.platform_id ?? "", platform_name: l.platform_name ?? "",
  provider_type: l.provider_type ?? "", model_name: l.model_name ?? "", description: String(l.description).slice(0, 300), requests: l.requests ?? 0,
  input_tokens: l.input_tokens ?? 0, output_tokens: l.output_tokens ?? 0, provider_cost: l.provider_cost ?? 0, amount: l.amount });

class InvoiceError extends Error {}
async function generate(t: Tx, c: R, y: number, m: number, netDays: number) {
  const { ps, pe, t0, t1 } = periodBounds(y, m);
  const kind = c.billing_mode === "internal" ? "statement" : "invoice";
  let [inv] = await t`select * from invoices where company_id = ${c.id} and period_start = ${ps} and period_end = ${pe} and kind = ${kind} and status <> 'void' for update`;
  if (inv && inv.status !== "draft") throw new InvoiceError(`${inv.number} already ${inv.status}; void it before regenerating`);
  const plan = await currentPlan(t, c);
  const base = t`company_id = ${c.id} and occurred_at >= ${t0} and occurred_at < ${t1} and environment = 'live'`;
  if (!inv) {
    const [{ n }] = await t`select count(*)::int as n from usage_records where ${base} and invoice_id is null and execution_status = 'completed'`;
    const hasFee = !!plan && ((plan.plan_type === "subscription_plus_usage" && N(plan.monthly_fee) > 0) || (plan.rules?.fees ?? []).length > 0);
    if (!n && !hasFee) throw new InvoiceError("No billable activity in period"); // decide before inserting: financial rows are never deleted
    const prefix = kind === "statement" ? "STM" : "INV";
    const [{ seq }] = await t`select count(*)::int + 1 as seq from invoices where kind = ${kind}`;
    [inv] = await t`insert into invoices ${t({ id: newId("INV", 10), number: `${prefix}-${y}${String(m).padStart(2, "0")}-${String(seq).padStart(5, "0")}`,
      company_id: c.id, kind, period_start: ps, period_end: pe, status: "draft", currency: "USD", pricing_plan_id: null, provider_cost: 0, usage_amount: 0,
      subscription_amount: 0, fees_amount: 0, adjustments_amount: 0, subtotal: 0, tax_amount: 0, total: 0, amount_paid: 0, due_date: null,
      approved_by: "", approved_at: null, sent_at: null, stripe_invoice_id: "", quickbooks_id: "", notes: "", created_at: new Date(), updated_at: new Date() })} returning *`;
  } else {
    await t`update usage_records set invoice_id = null where invoice_id = ${inv.id}`;
    await t`delete from invoice_lines where invoice_id = ${inv.id} and line_type not in ('adjustment','credit')`;
  }
  const due = kind === "invoice" ? isoDate(new Date(new Date(pe + "T00:00:00Z").getTime() + netDays * 864e5)) : null;
  await t`update invoices set pricing_plan_id = ${plan?.id ?? null}, due_date = ${due} where id = ${inv.id}`;
  const rows = await t`select u.platform_id, coalesce(p.name, u.platform_id) as pname, u.provider_type, u.model_name, count(*)::int as n,
      coalesce(sum(u.input_tokens + u.cached_tokens),0)::bigint as tin, coalesce(sum(u.output_tokens),0)::bigint as tout,
      coalesce(sum(u.provider_cost),0) as cost, coalesce(sum(u.billable_amount),0) as bill
    from usage_records u left join platforms p on p.id = u.platform_id
    where u.company_id = ${c.id} and u.occurred_at >= ${t0} and u.occurred_at < ${t1} and u.environment = 'live' and u.invoice_id is null and u.execution_status = 'completed'
    group by 1, 2, 3, 4 order by 1, 4`;
  const lines: R[] = [];
  let usageTotal = 0;
  for (const r of rows) {
    usageTotal += N(r.bill);
    lines.push(line(inv.id, { line_type: "usage", platform_id: r.platform_id, platform_name: r.pname, provider_type: r.provider_type, model_name: r.model_name,
      description: `AI usage — ${r.pname} — ${r.provider_type}/${r.model_name}`, requests: r.n, input_tokens: Number(r.tin), output_tokens: Number(r.tout),
      provider_cost: N(r.cost), amount: r2(N(r.bill)) }));
  }
  if (plan?.plan_type === "subscription_plus_usage" && N(plan.monthly_fee) > 0) {
    lines.push(line(inv.id, { line_type: "subscription", description: `Subscription — ${plan.name}`, amount: r2(N(plan.monthly_fee)) }));
    const inc = Math.min(N(plan.included_usage), usageTotal);
    if (inc > 0) lines.push(line(inv.id, { line_type: "credit", description: "Included usage credit", amount: -r2(inc) }));
  }
  for (const fee of plan?.rules?.fees ?? []) lines.push(line(inv.id, { line_type: "fee", description: String(fee.description ?? "Fee"), amount: r2(N(fee.amount)) }));
  if (lines.length) await t`insert into invoice_lines ${t(lines)}`;
  await t`update usage_records set invoice_id = ${inv.id} where ${base} and invoice_id is null`;
  await recalc(t, inv.id, N(plan?.tax_pct));
  const [out] = await t`select * from invoices where id = ${inv.id}`;
  return out;
}
async function invOut(t: Tx, inv: R, withLines = false) {
  const [c] = await t`select name from companies where id = ${inv.company_id}`;
  const r: R = { ...inv, company_name: c?.name ?? "", balance: s2(N(inv.total) - N(inv.amount_paid)) };
  if (withLines) {
    r.lines = await t`select * from invoice_lines where invoice_id = ${inv.id} order by id`;
    r.payments = await t`select * from payments where invoice_id = ${inv.id} order by paid_at`;
  }
  return r;
}
async function getInv(t: Tx, id: string) {
  const [inv] = await t`select * from invoices where id = ${id}`;
  if (!inv) err(404, "Invoice not found");
  return inv;
}

export async function invoiceCsv(t: Tx, inv: R, c: R) {
  const q = (v: unknown) => { const s = String(v ?? ""); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const rows: unknown[][] = [["invoice_number", inv.number, "company_id", c.id, "company", c.name, "period", `${inv.period_start}..${inv.period_end}`, "status", inv.status],
    ["line_type", "platform_id", "platform", "provider", "model", "description", "requests", "input_tokens", "output_tokens", "provider_cost_usd", "amount_usd"]];
  for (const l of await t`select * from invoice_lines where invoice_id = ${inv.id} order by id`) {
    rows.push([l.line_type, l.platform_id, l.platform_name, l.provider_type, l.model_name, l.description, l.requests, l.input_tokens, l.output_tokens, s6(N(l.provider_cost)), s2(N(l.amount))]);
  }
  for (const [k, v] of [["subtotal", inv.subtotal], ["tax", inv.tax_amount], ["total", inv.total], ["amount_paid", inv.amount_paid]]) rows.push([k, "", "", "", "", "", "", "", "", "", s2(N(v))]);
  return rows.map((r) => r.map(q).join(",")).join("\r\n") + "\r\n";
}

const fmt = (v: unknown) => N(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const ascii = (s: unknown) => String(s ?? "").replace(/[–—]/g, "-").replace(/[^\x20-\x7E]/g, "?");
export async function invoicePdf(t: Tx, inv: R, c: R, issuer: string) {
  const lines = await t`select * from invoice_lines where invoice_id = ${inv.id} order by id`;
  const doc = await PDFDocument.create();
  doc.setTitle(inv.number);
  const font = await doc.embedFont(StandardFonts.Helvetica), bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const blue = rgb(0.114, 0.306, 0.847), grey = rgb(0.4, 0.45, 0.55);
  let page = doc.addPage([612, 792]);
  let y = 750;
  const text = (s: unknown, x: number, size = 9, f = font, color = rgb(0, 0, 0)) => page.drawText(ascii(s), { x, y, size, font: f, color });
  const right = (s: unknown, xr: number, size = 9, f = font) => { const v = ascii(s); page.drawText(v, { x: xr - f.widthOfTextAtSize(v, size), y, size, font: f }); };
  text(issuer, 44, 18, bold, blue); y -= 24;
  text(inv.kind === "statement" ? "STATEMENT OF AI USAGE (Internal Cost Allocation)" : "INVOICE", 44, 12, bold); right(inv.number, 568, 12, bold); y -= 16;
  text(`Period: ${inv.period_start} - ${inv.period_end}    Status: ${String(inv.status).toUpperCase()}${inv.due_date ? `    Due: ${inv.due_date}` : ""}`, 44); y -= 20;
  text("Bill to:", 44, 9, bold); text(`${c.name}${c.dba ? ` (DBA ${c.dba})` : ""} - Company ID ${c.id}`, 84); y -= 12;
  const contact = [c.billing_contact, c.billing_email || c.email].filter(Boolean).join("  ");
  if (contact) { text(contact, 84); y -= 12; }
  for (const a of String(c.billing_address ?? "").split("\n").filter(Boolean)) { text(a, 84); y -= 12; }
  y -= 10;
  const header = () => {
    page.drawRectangle({ x: 40, y: y - 4, width: 532, height: 16, color: blue });
    const w = rgb(1, 1, 1);
    page.drawText("Platform / Description", { x: 44, y, size: 8.5, font: bold, color: w });
    page.drawText("Provider / Model", { x: 210, y, size: 8.5, font: bold, color: w });
    for (const [s, xr] of [["Requests", 400], ["Tokens in/out", 494], ["Amount (USD)", 568]] as const) page.drawText(s, { x: xr - bold.widthOfTextAtSize(s, 8.5), y, size: 8.5, font: bold, color: w });
    y -= 18;
  };
  header();
  for (const l of lines) {
    if (y < 120) { page = doc.addPage([612, 792]); y = 750; header(); }
    if (l.line_type === "usage") {
      text(String(l.platform_name).slice(0, 30), 44, 8.5); text(`${l.provider_type}/${l.model_name}`.slice(0, 36), 210, 8.5);
      right(N(l.requests).toLocaleString("en-US"), 400, 8.5); right(`${N(l.input_tokens).toLocaleString("en-US")} / ${N(l.output_tokens).toLocaleString("en-US")}`, 494, 8.5);
    } else text(String(l.description).slice(0, 70), 44, 8.5);
    right(fmt(l.amount), 568, 8.5);
    page.drawLine({ start: { x: 40, y: y - 4 }, end: { x: 572, y: y - 4 }, thickness: 0.25, color: rgb(0.8, 0.84, 0.88) });
    y -= 15;
  }
  y -= 6;
  for (const [k, v, b] of [["Subtotal", inv.subtotal, false], ["Tax", inv.tax_amount, false], ["TOTAL", inv.total, true], ["Paid", inv.amount_paid, false],
    ["Balance due", N(inv.total) - N(inv.amount_paid), false]] as const) {
    right(k, 494, 9, b ? bold : font); right(fmt(v), 568, 9, b ? bold : font); y -= 14;
  }
  y -= 10;
  if (inv.kind === "statement") { text("Internal cost allocation statement - no payment required.", 44, 9, font, grey); y -= 14; }
  text(`Generated ${new Date().toISOString().slice(0, 16).replace("T", " ")} UTC by ${issuer}. Usage costs use provider-reported token counts and versioned price lists;`, 44, 7.5, font, grey); y -= 10;
  text("estimated costs become final after provider reconciliation.", 44, 7.5, font, grey);
  return await doc.save();
}

// ---------------------------------------------------------------- email (Resend) & Stripe (REST)
export async function sendMail(to: string, subject: string, body: string, attachments: { filename: string; content: Uint8Array }[] = []) {
  const key = env("RESEND_API_KEY");
  if (!key) err(409, "Email delivery is Ready to Connect — set the RESEND_API_KEY and HUB_MAIL_FROM secrets in Supabase to enable");
  const b64 = (u: Uint8Array) => { let s = ""; for (const x of u) s += String.fromCharCode(x); return btoa(s); };
  const r = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: env("HUB_MAIL_FROM") || "Endeavor Hub AI <billing@example.com>", to: [to], subject, text: body,
      attachments: attachments.map((a) => ({ filename: a.filename, content: b64(a.content) })) }) });
  if (!r.ok) err(502, `Email delivery failed: HTTP ${r.status} ${(await r.text()).slice(0, 200)}`);
}
async function stripePost(path: string, data: Record<string, string | number>, idem: string) {
  const r = await fetch(`https://api.stripe.com/v1${path}`, { method: "POST", headers: { Authorization: `Bearer ${env("STRIPE_SECRET_KEY")}`,
    "Content-Type": "application/x-www-form-urlencoded", "Idempotency-Key": idem }, body: new URLSearchParams(Object.entries(data).map(([k, v]) => [k, String(v)])) });
  const j = await r.json();
  if (!r.ok) err(502, `Stripe error ${r.status}: ${JSON.stringify(j).slice(0, 300)}`);
  return j;
}
async function stripeSend(t: Tx, inv: R, c: R, days: number) {
  let cust = c.stripe_customer_id;
  if (!cust) {
    cust = (await stripePost("/customers", { name: c.name, email: c.billing_email || c.email, "metadata[hub_company_id]": c.id }, `cust-${c.id}`)).id;
    await t`update companies set stripe_customer_id = ${cust} where id = ${c.id}`;
  }
  const s = await stripePost("/invoices", { customer: cust, collection_method: "send_invoice", days_until_due: days, auto_advance: "false",
    "metadata[hub_invoice_id]": inv.id, "metadata[hub_invoice_number]": inv.number, description: `Endeavor Hub AI ${inv.number} (${inv.period_start} - ${inv.period_end})` }, `inv-${inv.id}`);
  await stripePost("/invoiceitems", { customer: cust, invoice: s.id, currency: "usd", amount: Math.round((N(inv.total) - N(inv.amount_paid)) * 100),
    description: `AI services ${inv.number}` }, `item-${inv.id}`);
  await stripePost(`/invoices/${s.id}/finalize`, {}, `fin-${inv.id}`);
  await stripePost(`/invoices/${s.id}/send`, {}, `send-${inv.id}`);
  return s.id as string;
}
async function applyPayment(t: Tx, p: R) {
  if (!p.invoice_id) return;
  const [inv] = await t`update invoices set amount_paid = round(amount_paid + ${N(p.amount)}, 2), updated_at = now() where id = ${p.invoice_id} returning *`;
  if (!inv || inv.status === "void") return;
  const status = N(inv.amount_paid) >= N(inv.total) && N(inv.total) > 0 ? "paid" : N(inv.amount_paid) > 0 ? "partially_paid" : inv.status;
  await t`update invoices set status = ${status} where id = ${inv.id}`;
}

export async function stripeWebhook(req: Request) {
  const secret = env("STRIPE_WEBHOOK_SECRET");
  if (!secret) err(503, "Stripe webhook not configured");
  const payload = await req.text();
  const parts = Object.fromEntries((req.headers.get("stripe-signature") ?? "").split(",").map((kv) => kv.split("=") as [string, string]));
  const sigs = (req.headers.get("stripe-signature") ?? "").split(",").filter((s) => s.startsWith("v1=")).map((s) => s.slice(3));
  const ts = Number(parts.t);
  if (!ts || Math.abs(Date.now() / 1000 - ts) > 300) err(400, "Invalid signature");
  const expected = await hmacHex(secret, `${parts.t}.${payload}`);
  if (!sigs.some((s) => timingSafeEq(s, expected))) err(400, "Invalid signature");
  const ev = JSON.parse(payload), obj = ev?.data?.object ?? {};
  await withApp(async (t) => {
    await audit(t, { action: `stripe.${ev.type}`, actor_type: "system", actor_id: "stripe", entity_type: "stripe_event", entity_id: ev.id ?? "", details: { object_id: obj.id } });
    const [inv] = obj.id ? await t`select * from invoices where stripe_invoice_id = ${obj.id}` : [];
    if (!inv) return;
    if (ev.type === "invoice.paid" || ev.type === "invoice.payment_succeeded") {
      const ext = `stripe:${obj.id}:${obj.charge || obj.payment_intent || "paid"}`;
      if (!(await t`select 1 from payments where external_id = ${ext}`).length) {
        const p = { id: newId("PAY", 10), invoice_id: inv.id, company_id: inv.company_id, amount: r2(N(obj.amount_paid) / 100), currency: "USD", method: "stripe",
          source: "stripe", external_id: ext, status: "completed", paid_at: new Date(), recorded_by: "stripe-webhook", notes: "", created_at: new Date(), updated_at: new Date() };
        await t`insert into payments ${t(p)}`;
        await applyPayment(t, p);
      }
    } else if (ev.type === "invoice.payment_failed") {
      await t`insert into cost_alerts (company_id, platform_id, level, message, at, acknowledged) values (${inv.company_id}, null, 'critical', ${`Stripe payment failed for ${inv.number}`}, now(), false)`;
    }
  });
  return { received: true };
}

async function hubTotals(t: Tx, providerId: string, period: string) {
  const [y, m] = period.split("-").map(Number);
  const { t0, t1 } = periodBounds(y, m);
  const [r] = await t`select count(*)::int as n, coalesce(sum(provider_cost),0) as cost from usage_records where provider_id = ${providerId}
    and occurred_at >= ${t0} and occurred_at < ${t1} and execution_status = 'completed'`;
  return { n: r.n as number, cost: N(r.cost) };
}

// ---------------------------------------------------------------- routes
export const billingRoutes: Route[] = [
  route("GET", "/api/admin/usage/records", async ({ ctx, q }) => {
    need(ctx, "billing:read");
    const { t0, t1 } = range(q);
    return await withApp(async (t) => {
      const w = t`occurred_at >= ${t0} and occurred_at < ${t1} ${q.company_id ? t`and company_id = ${q.company_id}` : t``}
        ${q.platform_id ? t`and platform_id = ${q.platform_id}` : t``} ${q.agent_id ? t`and agent_id = ${q.agent_id}` : t``}
        ${q.provider_id ? t`and provider_id = ${q.provider_id}` : t``} ${q.model ? t`and model_name = ${q.model}` : t``}`;
      const [{ n }] = await t`select count(*)::int as n from usage_records where ${w}`;
      const recs = await t`select * from usage_records where ${w} order by occurred_at desc limit ${Math.min(1000, N(q.limit) || 200)} offset ${N(q.offset)}`;
      const nm = await names(t);
      return { total: n, records: recs.map((r: R) => ({ ...r, company_name: nm[r.company_id] ?? "", platform_name: nm[r.platform_id] ?? "", agent_name: nm[r.agent_id] ?? "" })) };
    });
  }),
  route("GET", "/api/admin/usage/report", async ({ ctx, q }) => {
    need(ctx, "billing:read");
    const { t0, t1 } = range(q);
    return await withApp((t) => usageReport(t, q.group_by || "company", t0, t1, q));
  }),
  route("GET", "/api/admin/usage/export.csv", async ({ ctx, q }) => {
    need(ctx, "billing:read");
    const { t0, t1 } = range(q);
    const cols = ["id", "request_id", "occurred_at", "company_id", "platform_id", "api_key_id", "agent_id", "orchestrator_id", "provider_type", "model_name",
      "input_tokens", "output_tokens", "cached_tokens", "images", "audio_minutes", "embedding_tokens", "tool_calls", "unit_prices", "provider_cost",
      "billable_amount", "usage_source", "cost_status", "execution_status", "environment", "invoice_id"];
    return await withApp(async (t) => {
      const recs = await t`select * from usage_records where occurred_at >= ${t0} and occurred_at < ${t1}
        ${q.company_id ? t`and company_id = ${q.company_id}` : t``} ${q.platform_id ? t`and platform_id = ${q.platform_id}` : t``} order by occurred_at limit 100000`;
      const esc = (v: unknown) => { const s = v instanceof Date ? v.toISOString() : typeof v === "object" && v !== null ? JSON.stringify(v) : String(v ?? ""); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
      const csv = [cols.join(","), ...recs.map((r: R) => cols.map((c) => esc(r[c])).join(","))].join("\r\n") + "\r\n";
      await ctx.audit(t, "usage.export", "", "", q.company_id || null, { from: isoDate(t0), rows: recs.length });
      return new Raw(csv, "text/csv", `hubai-usage-${isoDate(t0).replace(/-/g, "")}.csv`);
    });
  }),

  // ---------------- pricing plans (versioned)
  route("GET", "/api/admin/pricing-plans", async ({ ctx }) => {
    need(ctx, "billing:read");
    return await withApp(async (t) => {
      const all = await t`select * from pricing_plans order by plan_key, version desc`;
      const out = [];
      for (const p of all.filter((p: R) => p.is_current)) {
        out.push({ ...p, companies: (await t`select name from companies where pricing_plan_key = ${p.plan_key} order by name`).map((c: R) => c.name),
          history: all.filter((h: R) => h.plan_key === p.plan_key && !h.is_current) });
      }
      return { plans: out, plan_types: PLAN_TYPES };
    });
  }),
  route("POST", "/api/admin/pricing-plans", async ({ ctx, body }) => {
    need(ctx, "billing:write");
    const data = planData(body);
    const key = String(body.plan_key || newId("plan", 6)).toLowerCase().replace(/[^a-z0-9-]/g, "-").slice(0, 32);
    return await withApp(async (t) => {
      if ((await t`select 1 from pricing_plans where plan_key = ${key}`).length) err(409, "plan_key exists — use PUT to create a new version");
      const [p] = await t`insert into pricing_plans ${t({ ...data, rules: t.json(data.rules), id: newId("PLN", 10), plan_key: key, version: 1, is_current: true, effective_from: new Date(), created_at: new Date(), updated_at: new Date() })} returning *`;
      await ctx.audit(t, "pricing_plan.create", "pricing_plan", p.id, null, { plan_key: key });
      return p;
    });
  }),
  route("PUT", "/api/admin/pricing-plans/:key", async ({ ctx, body, params: [key] }) => {
    need(ctx, "billing:write");
    const data = planData(body);
    return await withApp(async (t) => {
      const [cur] = await t`select * from pricing_plans where plan_key = ${key} and is_current for update`;
      if (!cur) err(404, "Plan not found");
      await t`update pricing_plans set is_current = false, updated_at = now() where id = ${cur.id}`;
      const [p] = await t`insert into pricing_plans ${t({ ...data, rules: t.json(data.rules), id: newId("PLN", 10), plan_key: key, version: cur.version + 1, is_current: true, effective_from: new Date(), created_at: new Date(), updated_at: new Date() })} returning *`;
      await ctx.audit(t, "pricing_plan.new_version", "pricing_plan", p.id, null, { plan_key: key, version: p.version, previous: cur.id });
      return p;
    });
  }),

  // ---------------- billing dashboard
  route("GET", "/api/admin/billing/dashboard", async ({ ctx, q }) => {
    need(ctx, "billing:read");
    const { t0, t1 } = range(q);
    return await withApp(async (t) => {
      await markOverdue(t);
      const f = t`environment = 'live' and execution_status = 'completed' ${q.company_id ? t`and company_id = ${q.company_id}` : t``} ${q.platform_id ? t`and platform_id = ${q.platform_id}` : t``}`;
      const [agg] = await t`select coalesce(sum(provider_cost),0) as c, coalesce(sum(billable_amount),0) as b, count(*)::int as n from usage_records where occurred_at >= ${t0} and occurred_at < ${t1} and ${f}`;
      const invs = await t`select * from invoices where kind = 'invoice' ${q.company_id ? t`and company_id = ${q.company_id}` : t``}`;
      const live = (i: R) => !["draft", "void"].includes(i.status);
      const inRange = invs.filter((i: R) => live(i) && i.period_start >= isoDate(t0) && i.period_start < isoDate(t1));
      const revenue = inRange.reduce((s: number, i: R) => s + N(i.subtotal), 0), revCost = inRange.reduce((s: number, i: R) => s + N(i.provider_cost), 0);
      const bucket = (st: string[], paid = false) => { const sel = invs.filter((i: R) => st.includes(i.status));
        return { count: sel.length, amount: s2(sel.reduce((s: number, i: R) => s + (paid ? N(i.total) : N(i.total) - N(i.amount_paid)), 0)) }; };
      const monthly = [];
      const now = new Date();
      for (let k = 11; k >= 0; k--) {
        const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - k, 1));
        const { ps, t0: a, t1: b } = periodBounds(d.getUTCFullYear(), d.getUTCMonth() + 1);
        const [m] = await t`select coalesce(sum(provider_cost),0) as c, coalesce(sum(billable_amount),0) as b from usage_records where occurred_at >= ${a} and occurred_at < ${b} and ${f}`;
        monthly.push({ month: ps.slice(0, 7), provider_cost: s2(N(m.c)), billable: s2(N(m.b)),
          revenue: s2(invs.filter((i: R) => live(i) && i.period_start === ps).reduce((s: number, i: R) => s + N(i.subtotal), 0)) });
      }
      return { total_provider_costs: s2(N(agg.c)), total_billable_usage: s2(N(agg.b)), requests: agg.n, total_revenue: s2(revenue),
        gross_margin: s2(revenue - revCost), gross_margin_pct: revenue ? s2((revenue - revCost) / revenue * 100) : "0.00",
        outstanding_invoices: bucket(["sent", "partially_paid", "approved"]), paid_invoices: bucket(["paid"], true), overdue_invoices: bucket(["overdue"]),
        monthly, from: isoDate(t0), to: isoDate(new Date(t1.getTime() - 864e5)) };
    });
  }),

  // ---------------- invoices
  route("GET", "/api/admin/invoices", async ({ ctx, q }) => {
    need(ctx, "billing:read");
    return await withApp(async (t) => {
      await markOverdue(t);
      const out = [];
      for (const i of await t`select * from invoices where true ${q.company_id ? t`and company_id = ${q.company_id}` : t``}
        ${q.status ? t`and status = ${q.status}` : t``} ${q.kind ? t`and kind = ${q.kind}` : t``} order by period_start desc, number`) out.push(await invOut(t, i));
      return out;
    });
  }),
  route("POST", "/api/admin/invoices/generate", async ({ ctx, body }) => {
    need(ctx, "billing:write");
    const y = N(body.year), m = N(body.month);
    if (y < 2020 || y > 2100 || m < 1 || m > 12 || !Number.isInteger(y) || !Number.isInteger(m)) err(422, "Valid year and month required");
    return await withApp(async (t) => {
      const comps = body.company_id ? await t`select * from companies where id = ${body.company_id}` : await t`select * from companies where status <> 'inactive' order by name`;
      if (body.company_id && !comps.length) err(404, "Company not found");
      const net = N((await general(t)).invoice_net_days) || 30;
      const generated = [], skipped = [];
      for (const c of comps) {
        try {
          const inv = await t.savepoint((s: Tx) => generate(s, c, y, m, net));
          await ctx.audit(t, "invoice.generate", "invoice", inv.id, c.id, { number: inv.number, total: inv.total });
          generated.push(await invOut(t, inv));
        } catch (e) {
          if (e instanceof InvoiceError) skipped.push({ company_id: c.id, reason: e.message });
          else throw e;
        }
      }
      return { generated, skipped };
    });
  }),
  route("GET", "/api/admin/invoices/:id", async ({ ctx, params: [id] }) => {
    need(ctx, "billing:read");
    return await withApp(async (t) => await invOut(t, await getInv(t, id), true));
  }),
  route("POST", "/api/admin/invoices/:id/lines", async ({ ctx, body, params: [id] }) => {
    need(ctx, "billing:write");
    const type = oneOf(body.line_type, ["fee", "adjustment", "credit"] as const, "line_type");
    const desc = String(body.description ?? "").trim();
    if (desc.length < 2) err(422, "description required");
    let amt = r2(N(body.amount));
    if (!Number.isFinite(Number(body.amount))) err(422, "amount must be a number");
    if (type === "credit" && amt > 0) amt = -amt;
    return await withApp(async (t) => {
      const inv = await getInv(t, id);
      if (inv.status !== "draft") err(409, "Lines can only be added to draft invoices");
      await t`insert into invoice_lines ${t(line(id, { line_type: type, description: desc, amount: amt, platform_id: String(body.platform_id ?? "") }))}`;
      const [p] = inv.pricing_plan_id ? await t`select tax_pct from pricing_plans where id = ${inv.pricing_plan_id}` : [];
      await recalc(t, id, N(p?.tax_pct));
      await ctx.audit(t, "invoice.add_line", "invoice", id, inv.company_id, { line_type: type, description: desc, amount: amt });
      return await invOut(t, await getInv(t, id), true);
    });
  }),
  route("POST", "/api/admin/invoices/:id/approve", async ({ ctx, params: [id] }) => {
    need(ctx, "billing:write");
    return await withApp(async (t) => {
      const inv = await getInv(t, id);
      if (inv.status !== "draft") err(409, `Invoice is ${inv.status}`);
      const status = inv.kind === "statement" && N(inv.total) === 0 ? "paid" : "approved";
      await t`update invoices set status = ${status}, approved_by = ${ctx.userId}, approved_at = now(), updated_at = now() where id = ${id}`;
      await ctx.audit(t, "invoice.approve", "invoice", id, inv.company_id, { total: inv.total });
      return await invOut(t, await getInv(t, id), true);
    });
  }),
  route("POST", "/api/admin/invoices/:id/send", async ({ ctx, body, params: [id] }) => {
    need(ctx, "billing:write");
    const via = oneOf(body.via ?? "email", ["email", "stripe"] as const, "via");
    return await withApp(async (t) => {
      const inv = await getInv(t, id);
      const [c] = await t`select * from companies where id = ${inv.company_id}`;
      if (!["approved", "sent", "overdue", "partially_paid"].includes(inv.status)) err(409, "Invoice must be approved by an administrator before sending");
      const to = c.billing_email || c.email;
      const g = await general(t);
      let stripeId = inv.stripe_invoice_id;
      if (via === "stripe") {
        if (inv.kind !== "invoice" || c.billing_mode !== "external") err(409, "Stripe billing is only for External Customer Billing invoices");
        if (body.confirm_charge !== true) err(409, "Explicit confirmation required (confirm_charge=true) before sending via Stripe");
        if (!env("STRIPE_SECRET_KEY")) err(409, "Stripe is Ready to Connect — set the STRIPE_SECRET_KEY secret in Supabase to enable");
        stripeId = await stripeSend(t, inv, c, N(g.invoice_net_days) || 30);
      } else {
        if (!to) err(422, "Company has no billing email");
        const issuer = g.issuer_name || "Endeavor Hub AI";
        const pdf = await invoicePdf(t, inv, c, issuer);
        await sendMail(to, `${inv.kind === "statement" ? "Statement" : "Invoice"} ${inv.number} — ${issuer}`,
          `Hello ${c.billing_contact || c.name},\n\nAttached is ${inv.number} for ${inv.period_start} – ${inv.period_end}. Total: USD ${fmt(inv.total)}.` +
          (inv.due_date ? ` Due ${inv.due_date}.` : "") + `\n\n${issuer} Billing`, [{ filename: `${inv.number}.pdf`, content: pdf }]);
      }
      await t`update invoices set status = ${inv.status === "approved" ? "sent" : inv.status}, sent_at = now(), stripe_invoice_id = ${stripeId}, updated_at = now() where id = ${id}`;
      await ctx.audit(t, "invoice.send", "invoice", id, inv.company_id, { via, to });
      return await invOut(t, await getInv(t, id), true);
    });
  }),
  route("POST", "/api/admin/invoices/:id/void", async ({ ctx, params: [id] }) => {
    need(ctx, "billing:write");
    return await withApp(async (t) => {
      const inv = await getInv(t, id);
      if (N(inv.amount_paid) > 0) err(409, "Invoice has payments; record a refund/credit instead");
      await t`update invoices set status = 'void', updated_at = now() where id = ${id}`;
      await t`update usage_records set invoice_id = null where invoice_id = ${id}`;
      await ctx.audit(t, "invoice.void", "invoice", id, inv.company_id);
      return await invOut(t, await getInv(t, id));
    });
  }),
  route("GET", "/api/admin/invoices/:id/pdf", async ({ ctx, params: [id] }) => {
    need(ctx, "billing:read");
    return await withApp(async (t) => {
      const inv = await getInv(t, id);
      const [c] = await t`select * from companies where id = ${inv.company_id}`;
      return new Raw(await invoicePdf(t, inv, c, (await general(t)).issuer_name || "Endeavor Hub AI"), "application/pdf", `${inv.number}.pdf`);
    });
  }),
  route("GET", "/api/admin/invoices/:id/csv", async ({ ctx, params: [id] }) => {
    need(ctx, "billing:read");
    return await withApp(async (t) => {
      const inv = await getInv(t, id);
      const [c] = await t`select * from companies where id = ${inv.company_id}`;
      return new Raw(await invoiceCsv(t, inv, c), "text/csv", `${inv.number}.csv`);
    });
  }),

  // ---------------- payments
  route("GET", "/api/admin/payments", async ({ ctx, q }) => {
    need(ctx, "billing:read");
    return await withApp(async (t) => ({
      payments: await t`select p.*, coalesce(c.name, '') as company_name, coalesce(i.number, '') as invoice_number from payments p
        left join companies c on c.id = p.company_id left join invoices i on i.id = p.invoice_id
        ${q.company_id ? t`where p.company_id = ${q.company_id}` : t``} order by p.paid_at desc`,
      integrations: {
        stripe: { status: env("STRIPE_SECRET_KEY") ? "configured" : "ready_to_connect", webhook: env("STRIPE_WEBHOOK_SECRET") ? "configured" : "ready_to_connect",
          webhook_url: `${FN_URL}/webhooks/stripe` },
        quickbooks: { status: env("QUICKBOOKS_CLIENT_ID") ? "configured" : "ready_to_connect" },
      },
    }));
  }),
  route("POST", "/api/admin/payments", async ({ ctx, body }) => {
    need(ctx, "payments:write");
    const amount = N(body.amount);
    if (!(amount > 0)) err(422, "amount must be greater than 0");
    const method = oneOf(body.method, ["stripe", "ach", "wire", "check", "cash", "card", "other"] as const, "method");
    return await withApp(async (t) => {
      if (!(await t`select 1 from companies where id = ${body.company_id ?? ""}`).length) err(404, "Company not found");
      if (body.invoice_id) {
        const inv = await getInv(t, body.invoice_id);
        if (inv.company_id !== body.company_id) err(422, "Invoice does not belong to company");
        if (["draft", "void"].includes(inv.status)) err(409, `Cannot record payment on a ${inv.status} invoice`);
      }
      const ext = body.external_id ? String(body.external_id).slice(0, 120) : null;
      if (ext && (await t`select 1 from payments where external_id = ${ext}`).length) err(409, "A payment with this external reference already exists (duplicate prevented)");
      const p = { id: newId("PAY", 10), invoice_id: body.invoice_id || null, company_id: body.company_id, amount: r2(amount), currency: "USD", method, source: "manual",
        external_id: ext, status: "completed", paid_at: body.paid_at ? new Date(body.paid_at) : new Date(), recorded_by: ctx.userId, notes: String(body.notes ?? ""),
        created_at: new Date(), updated_at: new Date() };
      const [row] = await t`insert into payments ${t(p)} returning *`;
      await applyPayment(t, p);
      await ctx.audit(t, "payment.record", "payment", p.id, p.company_id, { ...p, created_at: undefined, updated_at: undefined });
      return row;
    });
  }),

  // ---------------- reconciliation
  route("GET", "/api/admin/reconciliations", async ({ ctx }) => {
    need(ctx, "billing:read");
    return await withApp((t) => t`select r.*, coalesce(p.name, '') as provider_name from reconciliations r left join providers p on p.id = r.provider_id order by r.period desc`);
  }),
  route("POST", "/api/admin/reconciliations", async ({ ctx, body }) => {
    need(ctx, "billing:write");
    if (!/^\d{4}-\d{2}$/.test(String(body.period ?? ""))) err(422, "period must be YYYY-MM");
    if (!(N(body.provider_billed_amount) >= 0)) err(422, "provider_billed_amount must be >= 0");
    return await withApp(async (t) => {
      if (!(await t`select 1 from providers where id = ${body.provider_id ?? ""}`).length) err(404, "Provider not found");
      const [cur] = await t`select * from reconciliations where provider_id = ${body.provider_id} and period = ${body.period} for update`;
      if (cur?.status === "finalized") err(409, "Reconciliation already finalized");
      const h = await hubTotals(t, body.provider_id, body.period);
      const v = { provider_billed_amount: N(body.provider_billed_amount), discounts: N(body.discounts), rounding: N(body.rounding), extra_fees: N(body.extra_fees),
        other_adjustments: N(body.other_adjustments), notes: String(body.notes ?? "") };
      const difference = r2(v.provider_billed_amount - (h.cost - v.discounts + v.rounding + v.extra_fees + v.other_adjustments));
      const data = { ...v, hub_requests: h.n, hub_calculated_cost: h.cost, difference, updated_at: new Date() };
      const [r] = cur
        ? await t`update reconciliations set ${t(data)} where id = ${cur.id} returning *`
        : await t`insert into reconciliations ${t({ ...data, id: newId("REC", 10), provider_id: body.provider_id, period: body.period, status: "open", finalized_by: "", created_at: new Date() })} returning *`;
      await ctx.audit(t, "reconciliation.update", "reconciliation", r.id, null, pick(body, ["provider_id", "period", "provider_billed_amount", "discounts", "rounding", "extra_fees", "other_adjustments"]));
      return r;
    });
  }),
  route("POST", "/api/admin/reconciliations/:id/finalize", async ({ ctx, params: [id] }) => {
    need(ctx, "billing:write");
    return await withApp(async (t) => {
      const [r] = await t`select * from reconciliations where id = ${id} for update`;
      if (!r) err(404, "Reconciliation not found");
      if (r.status === "finalized") err(409, "Already finalized");
      const [y, m] = r.period.split("-").map(Number);
      const { t0, t1 } = periodBounds(y, m);
      const res = await t`update usage_records set cost_status = 'final' where provider_id = ${r.provider_id} and occurred_at >= ${t0} and occurred_at < ${t1} returning id`;
      const [n] = await t`update reconciliations set status = 'finalized', finalized_by = ${ctx.userId}, updated_at = now() where id = ${id} returning *`;
      await ctx.audit(t, "reconciliation.finalize", "reconciliation", id, null, { records_finalized: res.length });
      return { ...n, records_finalized: res.length };
    });
  }),

  // ---------------- budgets & alerts
  route("GET", "/api/admin/budgets", async ({ ctx }) => {
    need(ctx, "billing:read");
    return await withApp(async (t) => {
      const out = [];
      const nm = await names(t);
      for (const b of await t`select b.*, c.status as company_status from budgets b join companies c on c.id = b.company_id order by c.name, b.platform_id nulls first`) {
        out.push({ ...b, company_name: nm[b.company_id] ?? "", platform_name: b.platform_id ? (nm[b.platform_id] ?? "") : "All platforms",
          mtd_spend: s2(await spend(t, b.company_id, monthStart(), b.platform_id, b.measure)), today_spend: s2(await spend(t, b.company_id, dayStart(), b.platform_id, b.measure)) });
      }
      return out;
    });
  }),
  route("PUT", "/api/admin/budgets", async ({ ctx, body }) => {
    need(ctx, "billing:write");
    const lim = (k: string) => { if (body[k] === null || body[k] === undefined || body[k] === "") return null; const n = N(body[k]); if (n < 0) err(422, `${k} must be >= 0`); return n; };
    const data = { monthly_budget: lim("monthly_budget"), daily_limit: lim("daily_limit"), hard_limit: lim("hard_limit"),
      alert_thresholds: (Array.isArray(body.alert_thresholds) ? body.alert_thresholds : [50, 80, 100]).map((x: unknown) => Math.round(N(x))).filter((x: number) => x > 0 && x <= 1000),
      auto_suspend: body.auto_suspend !== false, measure: oneOf(body.measure ?? "billable", ["billable", "provider_cost"] as const, "measure") };
    return await withApp(async (t) => {
      const [c] = await t`select * from companies where id = ${body.company_id ?? ""} for update`;
      if (!c) err(404, "Company not found");
      const pid = body.platform_id || null;
      if (pid && !(await t`select 1 from platforms where id = ${pid} and company_id = ${c.id}`).length) err(422, "Platform does not belong to company");
      const [old] = await t`select * from budgets where company_id = ${c.id} and ${pid ? t`platform_id = ${pid}` : t`platform_id is null`}`;
      const row = { ...data, alert_thresholds: t.json(data.alert_thresholds), updated_at: new Date() };
      const [b] = old
        ? await t`update budgets set ${t(row)} where id = ${old.id} returning *`
        : await t`insert into budgets ${t({ ...row, id: newId("BGT", 8), company_id: c.id, platform_id: pid, alerts_sent: t.json({}), created_at: new Date() })} returning *`;
      const raised = old && data.hard_limit !== null && (old.hard_limit === null || data.hard_limit > N(old.hard_limit));
      if (c.status === "suspended" && String(c.suspended_reason).startsWith("monthly hard spending limit") && raised) {
        await t`update companies set status = 'active', suspended_reason = '', updated_at = now() where id = ${c.id}`;
        await t`update approval_requests set status = 'approved', decided_by = ${ctx.userId}, decided_at = now(), decision_note = 'Limit increased by administrator', updated_at = now()
          where kind = 'budget_increase' and company_id = ${c.id} and status = 'pending'`;
      }
      await ctx.audit(t, "budget.update", "budget", b.id, c.id, { before: old ?? null, after: data });
      return b;
    });
  }),
  route("GET", "/api/admin/alerts", async ({ ctx, q }) => {
    need(ctx, "billing:read");
    const all = q.include_ack === "true" || q.include_ack === "1";
    return await withApp((t) => t`select a.*, coalesce(c.name, '') as company_name from cost_alerts a left join companies c on c.id = a.company_id
      ${all ? t`` : t`where not a.acknowledged`} order by a.at desc limit 200`);
  }),
  route("POST", "/api/admin/alerts/:id/ack", async ({ ctx, params: [id] }) => {
    need(ctx, "billing:read");
    return await withApp(async (t) => {
      const [a] = await t`update cost_alerts set acknowledged = true where id = ${N(id)} returning company_id`;
      if (!a) err(404, "Alert not found");
      await ctx.audit(t, "alert.ack", "alert", String(id), a.company_id);
      return { ok: true };
    });
  }),

  // ---------------- profitability
  route("GET", "/api/admin/reports/profitability", async ({ ctx, q }) => {
    need(ctx, "billing:read");
    const now = new Date();
    const { t0, t1 } = range({ from: q.from || isoDate(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11, 1))), to: q.to });
    return await withApp(async (t) => {
      const byCompany = await usageReport(t, "company", t0, t1), byProvider = await usageReport(t, "provider", t0, t1);
      const byPlatform = await usageReport(t, "platform", t0, t1), monthly = await usageReport(t, "month", t0, t1);
      const rev = await t`select i.company_id, c.name, sum(i.subtotal) as v from invoices i join companies c on c.id = i.company_id
        where i.kind = 'invoice' and i.status not in ('draft','void') and i.period_start >= ${isoDate(t0)} and i.period_start < ${isoDate(t1)} group by 1, 2 order by 3 desc`;
      const [mrr] = await t`select coalesce(sum(p.monthly_fee),0) as v from companies c join pricing_plans p on p.plan_key = c.pricing_plan_key and p.is_current
        where c.status = 'active' and c.billing_mode = 'external'`;
      for (const r of byPlatform.rows as R[]) {
        const bill = N(r.billable), cost = N(r.provider_cost);
        r.gross_profit = s2(bill - cost); r.margin_pct = bill ? s2((bill - cost) / bill * 100) : "0.00";
      }
      return { from: isoDate(t0), to: isoDate(new Date(t1.getTime() - 864e5)),
        revenue_by_company: rev.map((r: R) => ({ company_id: r.company_id, company: r.name, invoiced_revenue: s2(N(r.v)) })),
        usage_by_company: byCompany.rows, cost_by_provider: byProvider.rows, gross_profit_by_platform: byPlatform.rows, monthly_consumption: monthly.rows,
        recurring_revenue_mrr: s2(N(mrr.v)), totals: byCompany.totals };
    });
  }),
];

function planData(body: R) {
  const name = String(body.name ?? "").trim();
  if (name.length < 2) err(422, "name required");
  const nonneg = (k: string, max = Infinity) => { const n = N(body[k]); if (n < 0 || n > max) err(422, `${k} out of range`); return n; };
  const rules = body.rules ?? { rules: [], volume_tiers: [], fees: [] };
  if (typeof rules !== "object" || Array.isArray(rules)) err(422, "rules must be an object");
  return { name, plan_type: oneOf(body.plan_type, PLAN_TYPES, "plan_type"), markup_pct: nonneg("markup_pct"), monthly_fee: nonneg("monthly_fee"),
    included_usage: nonneg("included_usage"), tax_pct: nonneg("tax_pct", 100), rules, description: String(body.description ?? "") };
}
