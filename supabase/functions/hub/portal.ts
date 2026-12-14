// Customer Billing Portal: company administrators see ONLY their own company's data.
import { Ctx } from "./auth.ts";
import { Tx, withApp } from "./db.ts";
import { general, invoiceCsv, invoicePdf, markOverdue, usageReport } from "./billing.ts";
import { Raw, R, Route, route } from "./router.ts";
import { dayStart, err, monthStart, N, newId, range, s2 } from "./util.ts";
import { spend } from "./pricing.ts";

function company(ctx: Ctx) {
  if (ctx.profile.role !== "company_admin" || !ctx.profile.company_id) err(403, "Customer portal is for company administrators");
  return ctx.profile.company_id as string;
}
const strip = (o: R, keys: string[]) => { const r = { ...o }; for (const k of keys) delete r[k]; return r; };
async function ownInvoice(t: Tx, cid: string, id: string) {
  const [inv] = await t`select * from invoices where id = ${id}`;
  if (!inv || inv.company_id !== cid || ["draft", "void"].includes(inv.status)) err(404, "Invoice not found");
  return inv;
}

export const portalRoutes: Route[] = [
  route("GET", "/api/portal/overview", async ({ ctx }) => {
    const cid = company(ctx);
    return await withApp(async (t) => {
      const [c] = await t`select * from companies where id = ${cid}`;
      if (!c) err(404, "Company not found");
      const [plan] = c.pricing_plan_key ? await t`select * from pricing_plans where plan_key = ${c.pricing_plan_key} and is_current` : [];
      const budgets = [];
      for (const b of await t`select * from budgets where company_id = ${cid}`) {
        budgets.push({ ...strip(b, ["alerts_sent"]), mtd_spend: s2(await spend(t, cid, monthStart(), b.platform_id, b.measure)),
          today_spend: s2(await spend(t, cid, dayStart(), b.platform_id, b.measure)) });
      }
      return { company: strip(c, ["stripe_customer_id"]),
        platforms: await t`select id, name, status, connection_status from platforms where company_id = ${cid} order by name`,
        plan: plan ? strip(plan, ["rules"]) : null, budgets,
        alerts: await t`select * from cost_alerts where company_id = ${cid} order by at desc limit 20` };
    });
  }),
  route("GET", "/api/portal/usage", async ({ ctx, q }) => {
    const cid = company(ctx);
    const g = q.group_by || "platform";
    if (!["platform", "agent", "model", "day", "month"].includes(g)) err(422, "Invalid group_by");
    const { t0, t1 } = range(q);
    const rep = await withApp((t) => usageReport(t, g, t0, t1, { company_id: cid }));
    for (const r of rep.rows as R[]) { delete r.provider_cost; delete r.margin; }
    const tot = rep.totals as R;
    delete tot.provider_cost; delete tot.margin;
    return rep;
  }),
  route("GET", "/api/portal/invoices", async ({ ctx }) => {
    const cid = company(ctx);
    return await withApp(async (t) => {
      await markOverdue(t);
      const rows = await t`select * from invoices where company_id = ${cid} and status not in ('draft','void') order by period_start desc`;
      return rows.map((i: R) => ({ ...strip(i, ["provider_cost"]), balance: s2(N(i.total) - N(i.amount_paid)) }));
    });
  }),
  route("GET", "/api/portal/invoices/:id/pdf", async ({ ctx, params: [id] }) => {
    const cid = company(ctx);
    return await withApp(async (t) => {
      const inv = await ownInvoice(t, cid, id);
      const [c] = await t`select * from companies where id = ${cid}`;
      return new Raw(await invoicePdf(t, inv, c, (await general(t)).issuer_name || "Endeavor Hub AI"), "application/pdf", `${inv.number}.pdf`);
    });
  }),
  route("GET", "/api/portal/invoices/:id/csv", async ({ ctx, params: [id] }) => {
    const cid = company(ctx);
    return await withApp(async (t) => {
      const inv = await ownInvoice(t, cid, id);
      const [c] = await t`select * from companies where id = ${cid}`;
      return new Raw(await invoiceCsv(t, inv, c), "text/csv", `${inv.number}.csv`);
    });
  }),
  route("GET", "/api/portal/payments", async ({ ctx }) => {
    const cid = company(ctx);
    const rows = await withApp((t) => t`select * from payments where company_id = ${cid} order by paid_at desc`);
    return rows.map((p: R) => strip(p, ["recorded_by"]));
  }),
  route("POST", "/api/portal/budget-increase", async ({ ctx, body }) => {
    const cid = company(ctx);
    const amt = N(body.requested_hard_limit), reason = String(body.reason ?? "").trim();
    if (!(amt > 0)) err(422, "requested_hard_limit must be greater than 0");
    if (reason.length < 3 || reason.length > 1000) err(422, "reason must be 3-1000 characters");
    return await withApp(async (t) => {
      const [c] = await t`select name from companies where id = ${cid}`;
      const [b] = await t`select * from budgets where company_id = ${cid} and platform_id is null`;
      if (!b) err(404, "No company budget configured");
      const [a] = await t`insert into approval_requests ${t({ id: newId("APR", 10), kind: "budget_increase", company_id: cid, reference_id: b.id,
        summary: `${c.name} requests hard limit ${amt} USD: ${reason}`, payload: t.json({ budget_id: b.id, requested_hard_limit: String(amt), requested_by: ctx.email }),
        status: "pending", decided_by: "", decided_at: null, decision_note: "", created_at: new Date(), updated_at: new Date() })} returning *`;
      await ctx.audit(t, "portal.budget_increase_request", "budget", b.id, cid, { requested_hard_limit: amt, reason });
      return a;
    });
  }),
];
