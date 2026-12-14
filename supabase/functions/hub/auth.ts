// Console authentication: Supabase Auth JWT (with MFA assurance level) + HUB profile/role (RBAC).
import { createClient } from "npm:@supabase/supabase-js@2.49.4";
import { audit, Tx, withApp } from "./db.ts";
import { b64urlJson, err } from "./util.ts";

const SB_URL = Deno.env.get("SUPABASE_URL") ?? "";
const ANON = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

// deno-lint-ignore no-explicit-any
type Any = any;
let _admin: Any = null;
let _getUser: ((token: string) => Promise<Any>) | null = null;
/** Test hook only (never called in production code paths). */
export function _setAuthMocks(m: { getUser?: (token: string) => Promise<Any>; admin?: Any; endeavorAdmin?: (token: string) => Promise<boolean> }) {
  _getUser = m.getUser ?? null;
  _admin = m.admin ?? null;
  _endeavorAdmin = m.endeavorAdmin ?? null;
}

// Endeavor Business Hub is the console of this HUB (Admin > Hub AI). A request that carries "x-hub-idp: endeavor" is authenticated by
// Endeavor's own project: the bearer is an Endeavor session token and Endeavor's is_admin() says whether it belongs to an Endeavor
// admin signed in with the authenticator (aal2). PostgREST checks the token signature and expiry; nothing is trusted from the client.
// The URL and the publishable key below are public values (they ship in Endeavor's site); they can be overridden by env.
const ENDEAVOR_URL = (Deno.env.get("HUB_ENDEAVOR_URL") ?? "https://onaewjlozioderwlvgfm.supabase.co").replace(/\/$/, "");
const ENDEAVOR_ANON = Deno.env.get("HUB_ENDEAVOR_ANON") ?? "sb_publishable_BXyVbQtTEpA5cmJHQiIl4A_4DO1quqO";
let _endeavorAdmin: ((token: string) => Promise<boolean>) | null = null;
const _okUntil = new Map<string, number>();   // short cache of accepted tokens (60 s), keyed by the token itself, in memory only
async function endeavorAdmin(token: string): Promise<boolean> {
  if (_endeavorAdmin) return await _endeavorAdmin(token);
  const now = Date.now(), hit = _okUntil.get(token);
  if (hit && hit > now) return true;
  try {
    const r = await fetch(`${ENDEAVOR_URL}/rest/v1/rpc/is_admin`, { method: "POST", body: "{}", signal: AbortSignal.timeout(8000),
      headers: { apikey: ENDEAVOR_ANON, Authorization: `Bearer ${token}`, "Content-Type": "application/json" } });
    if (!r.ok || (await r.json()) !== true) return false;
  } catch { return false; }
  if (_okUntil.size > 200) _okUntil.clear();
  _okUntil.set(token, now + 60_000);
  return true;
}
export const adminAuth = (): Any =>
  _admin ?? createClient(SB_URL, SERVICE, { auth: { persistSession: false, autoRefreshToken: false } }).auth.admin;

export const ROLE_PERMISSIONS: Record<string, string[]> = {
  super_admin: ["admin:read", "config:write", "providers:write", "keys:write", "billing:read", "billing:write", "payments:write", "users:write", "approvals:write", "settings:write"],
  admin: ["admin:read", "config:write", "providers:write", "keys:write", "billing:read", "billing:write", "payments:write", "approvals:write", "settings:write"],
  finance: ["admin:read", "billing:read", "billing:write", "payments:write"],
  operator: ["admin:read", "config:write", "keys:write", "billing:read", "approvals:write"],
  viewer: ["admin:read", "billing:read"],
  company_admin: ["portal:read"],
  pending: [],
};
export const ROLES = Object.keys(ROLE_PERMISSIONS).filter((r) => r !== "pending");

export interface Ctx {
  userId: string;
  email: string;
  profile: Record<string, unknown>;
  perms: Set<string>;
  mfaEnabled: boolean;
  ip: string;
  audit: (t: Tx, action: string, entity_type?: string, entity_id?: string, company_id?: string | null, details?: unknown) => Promise<void>;
}

export async function authenticate(req: Request, ip: string): Promise<Ctx> {
  const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  if (!token || token.split(".").length !== 3) err(401, "Not authenticated");
  if ((req.headers.get("x-hub-idp") ?? "") === "endeavor") {
    if (!(await endeavorAdmin(token))) err(401, "Not authenticated");
    const c = b64urlJson(token.split(".")[1]);
    const exp = Number(c.exp ?? 0);
    if (exp && exp * 1000 < Date.now()) err(401, "Not authenticated");
    const actor = "endeavor:" + String(c.sub ?? "admin").slice(0, 40), mail = String(c.email ?? "");
    return {
      userId: actor, email: mail, mfaEnabled: true, ip,
      profile: { id: actor, name: mail || "Endeavor admin", role: "admin", company_id: null, is_active: true },
      perms: new Set(ROLE_PERMISSIONS.admin),
      audit: (t, action, entity_type = "", entity_id = "", company_id = null, details = {}) =>
        audit(t, { action, actor_id: actor, entity_type, entity_id, company_id, ip, details: { ...(details as Record<string, unknown> ?? {}), via: "endeavor-admin", by: mail } }),
    };
  }
  const { data, error } = _getUser ? await _getUser(token)
    : await createClient(SB_URL, ANON, { auth: { persistSession: false, autoRefreshToken: false } }).auth.getUser(token);
  if (error || !data?.user) err(401, "Not authenticated");
  const user = data.user!;
  const claims = b64urlJson(token.split(".")[1]);
  const mfaEnabled = (user.factors ?? []).some((f: Any) => f.status === "verified");
  if (mfaEnabled && claims.aal !== "aal2") err(401, "MFA verification required");
  const profile = await withApp(async (t) => {
    const [p] = await t`select * from profiles where id = ${user.id}`;
    if (p && (!p.last_login_at || Date.now() - new Date(p.last_login_at).getTime() > 10 * 60e3)) {
      await t`update profiles set last_login_at = now() where id = ${user.id}`;
    }
    return p;
  });
  if (!profile) err(403, "No Endeavor Hub AI profile for this account");
  if (!profile.is_active) err(403, "Account disabled");
  const ctx: Ctx = {
    userId: user.id, email: user.email ?? "", profile, mfaEnabled, ip,
    perms: new Set(ROLE_PERMISSIONS[String(profile.role)] ?? []),
    audit: (t, action, entity_type = "", entity_id = "", company_id = null, details = {}) =>
      audit(t, { action, actor_id: user.id, entity_type, entity_id, company_id, ip, details }),
  };
  return ctx;
}

export function need(ctx: Ctx, perm: string) {
  if (!ctx.perms.has(perm)) err(403, `Missing permission: ${perm}`);
}

export const userOut = (ctx: Ctx) => ({
  id: ctx.userId, email: ctx.email, name: ctx.profile.name, role: ctx.profile.role, company_id: ctx.profile.company_id,
  mfa_enabled: ctx.mfaEnabled, permissions: [...ctx.perms].sort(),
});
