// Database access. The function connects with SUPABASE_DB_URL (role "postgres") and every application
// transaction immediately switches to the least-privilege role "hub_app" (no DELETE on financial/audit rows,
// RLS policy only for hub_app, private schema "hub"). Vault is accessed outside those transactions.
import postgres from "npm:postgres@3.4.5";

const url = Deno.env.get("HUB_DB_URL") ?? Deno.env.get("SUPABASE_DB_URL");
if (!url) throw new Error("SUPABASE_DB_URL not available");

export const sql = postgres(url, {
  prepare: false, // compatible with the Supabase pooler
  max: 4,
  idle_timeout: 20,
  connect_timeout: 15,
  connection: { application_name: "endeavor-hub-ai" },
  types: {
    // keep DATE columns as plain YYYY-MM-DD strings
    date: { to: 1082, from: [1082], serialize: (x: string) => x, parse: (x: string) => x },
  },
});

// deno-lint-ignore no-explicit-any
export type Tx = any;

export async function withApp<T>(fn: (t: Tx) => T | Promise<T>): Promise<Awaited<T>> {
  return (await sql.begin(async (t: Tx) => {
    await t`set local role hub_app`;
    await t`set local search_path = hub`;
    await t`set local timezone = 'UTC'`;
    return await fn(t);
  })) as Awaited<T>;
}

export async function audit(t: Tx, a: {
  action: string; actor_type?: string; actor_id?: string; entity_type?: string; entity_id?: string;
  company_id?: string | null; ip?: string; details?: unknown;
}) {
  await t`insert into audit_logs (at, actor_type, actor_id, action, entity_type, entity_id, company_id, ip, details)
    values (now(), ${a.actor_type ?? "user"}, ${a.actor_id ?? ""}, ${a.action}, ${a.entity_type ?? ""}, ${a.entity_id ?? ""},
            ${a.company_id ?? null}, ${a.ip ?? ""}, ${t.json(a.details ?? {})})`;
}

// ---------------------------------------------------------------- Supabase Vault (secrets never stored in plain text)
export async function vaultCreate(secret: string, name: string, description = ""): Promise<string> {
  const [r] = await sql`select vault.create_secret(${secret}, ${name}, ${description}) as id`;
  return String(r.id);
}
export async function vaultUpdate(id: string, secret: string) {
  await sql`select vault.update_secret(${id}::uuid, ${secret})`;
}
export async function vaultDelete(id: string | null | undefined) {
  if (!id) return;
  try { await sql`delete from vault.secrets where id = ${id}::uuid`; }
  catch { await sql`select vault.update_secret(${id}::uuid, '')`; } // fallback: blank the secret if deletes are not permitted
}
export async function vaultRead(id: string | null | undefined): Promise<string> {
  if (!id) return "";
  const [r] = await sql`select decrypted_secret from vault.decrypted_secrets where id = ${id}::uuid`;
  return r?.decrypted_secret ?? "";
}
let _pepper: string | null = null;
export async function pepper(): Promise<string> {
  if (_pepper) return _pepper;
  const [r] = await sql`select decrypted_secret from vault.decrypted_secrets where name = 'hub_key_pepper'`;
  if (!r) throw new Error("Vault secret hub_key_pepper missing");
  _pepper = r.decrypted_secret as string;
  return _pepper;
}
