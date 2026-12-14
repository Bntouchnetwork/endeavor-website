// Endeavor Hub AI — single Supabase Edge Function serving the admin API, billing, customer portal and public API v1.
import { adminRoutes } from "./admin.ts";
import { authenticate } from "./auth.ts";
import { billingRoutes, stripeWebhook } from "./billing.ts";
import { gateway } from "./gateway.ts";
import { portalRoutes } from "./portal.ts";
import { Raw, R, Route } from "./router.ts";
import { HttpError } from "./util.ts";

const ROUTES: Route[] = [...adminRoutes, ...billingRoutes, ...portalRoutes];
// Console origins: the built-in list is always allowed; HUB_ALLOWED_ORIGINS (comma separated) adds more.
const DEFAULT_ORIGINS = ["https://endeavorbiz.com", "https://www.endeavorbiz.com", "https://hub.endeavorbiz.com", "https://bntouchnetwork.github.io", "http://localhost:8000", "http://127.0.0.1:8000"];
const ORIGINS = [...new Set([...DEFAULT_ORIGINS, ...(Deno.env.get("HUB_ALLOWED_ORIGINS") ?? "").split(",").map((s) => s.trim().replace(/\/$/, "")).filter(Boolean)])];

function cors(req: Request, publicApi: boolean): Record<string, string> {
  const origin = req.headers.get("origin") ?? "";
  const h: Record<string, string> = { "Access-Control-Allow-Methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, idempotency-key, x-api-key, x-hub-idp", "Access-Control-Max-Age": "600", Vary: "Origin" };
  if (ORIGINS.includes(origin)) h["Access-Control-Allow-Origin"] = origin;
  else if (publicApi) h["Access-Control-Allow-Origin"] = "*";
  return h;
}
const SEC = { "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", "Cache-Control": "no-store" };
const json = (status: number, body: unknown, h: Record<string, string>) =>
  new Response(JSON.stringify(body), { status, headers: { ...h, ...SEC, "Content-Type": "application/json" } });

export async function handle(req: Request): Promise<Response> {
  const url = new URL(req.url);
  let path = url.pathname.replace(/\/+$/, "") || "/";
  path = path.replace(/^\/functions\/v1/, "").replace(/^\/hub(?=\/|$)/, "") || "/";
  const pub = path.startsWith("/api/v1/") || path.startsWith("/webhooks/");
  const h = cors(req, pub);
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: h });
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim();
  try {
    if (req.method === "POST" && path === "/webhooks/stripe") return json(200, await stripeWebhook(req), h);
    let body: R = {};
    if (!["GET", "HEAD", "DELETE"].includes(req.method)) {
      const txt = await req.text();
      if (txt.length > 2_000_000) return json(413, { detail: "Request body too large" }, h);
      if (txt) { try { body = JSON.parse(txt); } catch { return json(400, { detail: "Invalid JSON body" }, h); } }
      if (typeof body !== "object" || body === null || Array.isArray(body)) return json(422, { detail: "JSON object expected" }, h);
    }
    const g = await gateway(req.method, path, req, body, ip);
    if (g) return json(g.status ?? 200, g.body, h);
    if (path === "/" || path === "/api/health") return json(200, { status: "ok", service: "Endeavor Hub AI", time: new Date().toISOString() }, h);
    for (const [m, re, fn] of ROUTES) {
      if (m !== req.method) continue;
      const mm = path.match(re);
      if (!mm) continue;
      const ctx = await authenticate(req, ip);
      const out = await fn({ ctx, q: Object.fromEntries(url.searchParams), body, params: mm.slice(1).map(decodeURIComponent), req, ip });
      if (out instanceof Raw) {
        return new Response(out.body as BodyInit, { status: 200, headers: { ...h, ...SEC, "Content-Type": out.type,
          ...(out.filename ? { "Content-Disposition": `attachment; filename="${out.filename}"` } : {}) } });
      }
      return json(200, out ?? { ok: true }, h);
    }
    return json(404, { detail: "Not found" }, h);
  } catch (e) {
    if (e instanceof HttpError) {
      const d = e.detail;
      if (pub && typeof d === "object") return json(e.status, { error: d }, h);
      return json(e.status, { detail: d }, h);
    }
    const m = String((e as Error)?.message ?? e);
    if (/duplicate key value/.test(m)) return json(409, { detail: "Duplicate value" }, h);
    console.error("hub error", e);
    return json(500, pub ? { error: { code: "internal_error", message: "Internal error" } } : { detail: "Internal error" }, h);
  }
}

if (import.meta.main) Deno.serve(handle);
