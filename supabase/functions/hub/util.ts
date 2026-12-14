// Shared helpers for the Endeavor Hub AI edge function.
export class HttpError extends Error {
  constructor(public status: number, public detail: unknown) {
    super(typeof detail === "string" ? detail : JSON.stringify(detail));
  }
}
export const err = (status: number, detail: unknown): never => {
  throw new HttpError(status, detail);
};

const ALPH = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
export const newId = (prefix: string, n = 10) =>
  `${prefix}-` + Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => ALPH[b % 36]).join("");
export const randomHex = (bytes: number) =>
  Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (b) => b.toString(16).padStart(2, "0")).join("");

export const N = (v: unknown) => {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
};
export const r6 = (v: number) => Math.round(v * 1e6) / 1e6;
export const r2 = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100;
export const s6 = (v: number) => r6(v).toFixed(6);
export const s2 = (v: number) => r2(v).toFixed(2);

export const monthStart = (d = new Date()) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
export const dayStart = (d = new Date()) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
export const isoDate = (d: Date) => d.toISOString().slice(0, 10);

export function periodBounds(y: number, m: number) {
  const start = new Date(Date.UTC(y, m - 1, 1));
  const end = new Date(Date.UTC(y, m, 0));
  return { ps: isoDate(start), pe: isoDate(end), t0: start, t1: new Date(Date.UTC(y, m, 1)) };
}

export function range(q: Record<string, string>) {
  const today = isoDate(new Date());
  const from = q.from || today.slice(0, 8) + "01";
  const to = q.to || today;
  const t0 = new Date(from + "T00:00:00Z");
  const t1 = new Date(new Date(to + "T00:00:00Z").getTime() + 864e5);
  if (isNaN(t0.getTime()) || isNaN(t1.getTime())) err(422, "Invalid date range");
  return { from, to, t0, t1 };
}

const enc = new TextEncoder();
export async function hmacHex(key: string, msg: string | Uint8Array) {
  const k = await crypto.subtle.importKey("raw", enc.encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const data = typeof msg === "string" ? enc.encode(msg) : msg;
  const sig = await crypto.subtle.sign("HMAC", k, data as unknown as ArrayBuffer);
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, "0")).join("");
}
export function timingSafeEq(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

export function pick<T extends Record<string, unknown>>(obj: T, keys: readonly string[]) {
  const out: Record<string, unknown> = {};
  for (const k of keys) if (k in obj && obj[k] !== undefined) out[k] = obj[k];
  return out;
}

export const slugify = (s: string) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 70);

export function b64urlJson(part: string) {
  const s = part.replace(/-/g, "+").replace(/_/g, "/");
  return JSON.parse(atob(s + "=".repeat((4 - (s.length % 4)) % 4)));
}

/** strip secret columns before returning rows to the console */
const SECRET = new Set(["api_key_enc", "auth_header_enc", "key_hash"]);
export const clean = <T extends Record<string, unknown>>(row: T | undefined) => {
  if (!row) return row;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(row)) if (!SECRET.has(k)) out[k] = v;
  return out as T;
};

export function requireStr(v: unknown, name: string, min = 1, max = 10000) {
  const s = String(v ?? "").trim();
  if (s.length < min) err(422, `${name}: at least ${min} characters`);
  if (s.length > max) err(422, `${name}: at most ${max} characters`);
  return s;
}
export function oneOf<T extends string>(v: unknown, allowed: readonly T[], name: string): T {
  if (!allowed.includes(v as T)) err(422, `${name} must be one of ${allowed.join(", ")}`);
  return v as T;
}
export function money(v: unknown, name: string, { min = 0, nullable = false } = {}) {
  if (v === null || v === undefined || v === "") {
    if (nullable) return null;
    err(422, `${name} is required`);
  }
  const n = Number(v);
  if (!Number.isFinite(n) || n < min) err(422, `${name} must be a number >= ${min}`);
  return s6(n);
}
export const emailOk = (e: unknown) => typeof e === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
