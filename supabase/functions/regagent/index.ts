// regagent: Registered Agent & Mail Management.
// Fornecedor wholesale: Registered Agents Inc. pela Corporate Tools API (https://api.corporatetools.com).
// As chaves ficam no Vault (gravadas pelo admin em Admin > Registered Agent > Integração) e só este backend as lê.
// - Admin (JWT + is_admin): status, testar conexão (GET /account), sincronizar (somente leitura), ligar empresas,
//   catálogo, pedidos, correspondências, callbacks e registro de chamadas.
// - Cliente (JWT + membro da conta): resumo dos serviços, criar pedido, abrir uma correspondência.
// - Rotina (pg_cron, chave interna) e aviso do fornecedor (?hook=<token>): só disparam a sincronização.
// Segurança: nada que crie pedido ou cobrança no fornecedor roda em teste ou em sincronização. O envio de um pedido
// (POST /services) exige "Operações no fornecedor" ligado, o clique do admin no pedido e passa uma única vez por pedido.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";
import { hubJson, hubOn } from "../_shared/hub-ai.ts";
import { btn, clientTo, esc, layout, sendMail } from "../payments/access-mail.ts";
import { CATS, classify, list, matchCompany, mergeAi, parseAddress, parseCompany, parseDocument, parseService, qs, type Row, scrub, signToken, STATES, validDeadlines } from "./core.ts";

type Lang = "pt" | "en" | "es";
const SB_URL = Deno.env.get("SUPABASE_URL")!, SB_SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, SB_ANON = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const SITE = (Deno.env.get("SITE_URL") ?? "https://endeavorbiz.com").replace(/\/$/, "");
const SUPPORT = "support@endeavorbiz.com", BUCKET = "documents";
const db = createClient(SB_URL, SB_SERVICE, { auth: { persistSession: false } });
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info, x-booking-key", "Access-Control-Allow-Methods": "POST, GET, OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
const lang = (l: unknown): Lang => (l === "en" || l === "es" ? l : "pt");
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
class Fail extends Error { constructor(public code: string, public status = 400, public detail = "") { super(code); } }

/* ---------- chamada à API do fornecedor (provedor "corptools"; outro fornecedor entra como outro adaptador) ---------- */
async function settings(): Promise<Row> { return (await db.from("ra_settings").select("*").eq("id", 1).single()).data ?? {}; }
async function api(method: "GET" | "POST" | "DELETE", path: string, o: { query?: Row; body?: Row; action: string; actor: string; binary?: boolean }) {
  const S = await settings();
  if (!S.configured) throw new Fail("not_configured");
  const k: Row = (await db.rpc("ra_keys")).data ?? {};
  if (!k.access || !k.secret) throw new Fail("not_configured");
  const base = String(S.base_url || "https://api.corporatetools.com").replace(/\/$/, ""), t0 = Date.now();
  let status = 0, err = "";
  try {
    const token = await signToken(k.access, k.secret, path, o.body);
    const res = await fetch(base + path + qs(o.query), { method, headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" }, body: o.body ? JSON.stringify(o.body) : undefined, signal: AbortSignal.timeout(o.binary ? 60_000 : 30_000) });
    status = res.status;
    if (!res.ok) { err = (await res.text().catch(() => "")).replace(/\s+/g, " ").slice(0, 300); throw new Fail("vendor_" + status, 502, err); }
    if (o.binary) return { bytes: new Uint8Array(await res.arrayBuffer()), mime: (res.headers.get("content-type") || "").split(";")[0] };
    const ct = res.headers.get("content-type") || "";
    return ct.includes("json") ? await res.json() : { text: (await res.text()).slice(0, 2000) };
  } catch (e) {
    if (!(e instanceof Fail)) { err = String((e as Error)?.message || e).slice(0, 300); throw new Fail("vendor_network", 502, err); }
    throw e;
  } finally {
    // registro sem chaves, sem token e sem corpo; ids no caminho viram ":id"
    await db.from("ra_api_log").insert({ action: o.action, method, path: path.replace(/\/[0-9a-f-]{8,}(?=\/|$)/gi, "/:id"), status: status || null, ms: Date.now() - t0, error: err || null, actor: o.actor });
  }
}

/* ---------- testar a conexão: uma consulta de leitura ---------- */
async function test(actor: string) {
  try {
    const a: Row = await api("GET", "/account", { action: "test", actor });
    const acc = a?.result ?? a?.account ?? a ?? {};
    const nome = [acc.first_name, acc.last_name].filter(Boolean).join(" ") || acc.name || acc.company_name || acc.email || "";
    await db.from("ra_settings").update({ status: "ok", status_detail: String(nome).slice(0, 120) || null, last_test_at: new Date().toISOString() }).eq("id", 1);
    return { ok: true, account: String(nome).slice(0, 120) };
  } catch (e) {
    const f = e as Fail, d = f.code === "vendor_401" || f.code === "vendor_403" ? "As chaves foram recusadas pelo fornecedor (" + f.code.slice(7) + ")." : f.code === "not_configured" ? "Chaves não cadastradas." : "Falha na consulta (" + f.code + ").";
    await db.from("ra_settings").update({ status: f.code === "not_configured" ? "not_configured" : "error", status_detail: d, last_test_at: new Date().toISOString() }).eq("id", 1);
    return { ok: false, error: f.code, detail: d };
  }
}

/* ---------- sincronização (somente leitura no fornecedor) ---------- */
async function pdfText(bytes: Uint8Array): Promise<{ text: string; pages: number | null }> {
  try {
    const { extractText } = await import("npm:unpdf@0.12.1");
    const r = await extractText(bytes, { mergePages: true });
    return { text: String(Array.isArray(r.text) ? r.text.join("\n") : r.text || "").replace(/[ \t]+/g, " ").trim(), pages: r.totalPages || null };
  } catch (_e) { return { text: "", pages: null }; }
}
const CAT_NAME: Record<Lang, Row> = {
  pt: { government: "Correspondência do governo", irs: "Aviso do IRS", state: "Aviso do estado", legal: "Documento legal", sop: "Citação judicial (Service of Process)", business: "Correspondência comercial", annual_report: "Aviso de Annual Report", other: "Outros documentos" },
  en: { government: "Government correspondence", irs: "IRS notice", state: "State notice", legal: "Legal document", sop: "Service of process", business: "Business mail", annual_report: "Annual report notice", other: "Other documents" },
  es: { government: "Correspondencia del gobierno", irs: "Aviso del IRS", state: "Aviso del estado", legal: "Documento legal", sop: "Citación judicial (Service of Process)", business: "Correspondencia comercial", annual_report: "Aviso de Annual Report", other: "Otros documentos" },
};
const MAIL: Record<Lang, Row> = {
  pt: { s: "Nova correspondência", u: "URGENTE: documento legal recebido", h: "Chegou uma correspondência", p: "Recebemos uma correspondência para {co}.", c: "Tipo", u2: "Este documento pode ter prazo curto. Abra o quanto antes.", b: "Abrir no portal", f: "Por segurança, o conteúdo só aparece dentro do portal." },
  en: { s: "New mail", u: "URGENT: legal document received", h: "You have new mail", p: "We received mail for {co}.", c: "Type", u2: "This document may have a short deadline. Open it as soon as possible.", b: "Open in the portal", f: "For security, the content is shown only inside the portal." },
  es: { s: "Nueva correspondencia", u: "URGENTE: documento legal recibido", h: "Llegó una correspondencia", p: "Recibimos una correspondencia para {co}.", c: "Tipo", u2: "Este documento puede tener un plazo corto. Ábralo cuanto antes.", b: "Abrir en el portal", f: "Por seguridad, el contenido solo aparece dentro del portal." },
};
async function notify(item: Row, teste?: { to: string; lang: string }) {
  const P = "margin:0 0 12px;font:16px/1.6 Arial,sans-serif;color:#1f2937";
  const urgent = item.priority === "urgent";
  try {
    if (item.client_id) {
      // teste (Admin › Teste de e-mails): dados de exemplo, vai só para o endereço digitado e não grava nada
      const cl: Row | null = teste ? { name: "Maria Exemplo", language: teste.lang } : (await db.from("clients").select("name, primary_email, email2, language").eq("id", item.client_id).maybeSingle()).data;
      const co: Row | null = teste ? { legal_name: "Exemplo LLC" } : item.company_id ? (await db.from("companies").select("legal_name").eq("id", item.company_id).maybeSingle()).data : null;
      const to = teste ? teste.to : clientTo(cl);
      if (cl && to) {
        const l = lang(cl.language), T = MAIL[l], nome = co?.legal_name || cl.name || "", link = `${SITE}/client.html?lang=${l}#/mailbox`;
        const html = layout(`<h1 style="margin:0 0 14px;font:700 22px/1.3 Georgia,serif;color:#0b1f3a">${esc(T.h)}</h1><p style="${P}">${esc(T.p.replace("{co}", nome))}</p><p style="${P}"><strong>${esc(T.c)}:</strong> ${esc(CAT_NAME[l][item.category])}</p>${urgent ? `<p style="${P};color:#b42318"><strong>${esc(T.u2)}</strong></p>` : ""}${btn(link, T.b)}<p style="margin:14px 0 0;font:13px/1.5 Arial,sans-serif;color:#6b7280">${esc(T.f)}</p>`);
        await sendMail(to, (teste ? "[TESTE] " : "") + (urgent ? T.u : T.s) + ": " + nome, html, `${T.h}\n\n${T.p.replace("{co}", nome)}\n${T.c}: ${CAT_NAME[l][item.category]}\n${urgent ? T.u2 + "\n" : ""}\n${link}\n\n${T.f}`);
      }
    }
    if (teste) return;
    // documento legal ou sem empresa ligada: alerta para a equipe
    if (urgent || !item.client_id) {
      const titulo = urgent ? "URGENTE: documento legal recebido pelo Registered Agent" : "Correspondência sem empresa ligada";
      const html = layout(`<h1 style="margin:0 0 14px;font:700 22px/1.3 Georgia,serif;color:#0b1f3a">${esc(titulo)}</h1><p style="${P}"><strong>Título:</strong> ${esc(item.title)}</p><p style="${P}"><strong>Categoria:</strong> ${esc(CAT_NAME.pt[item.category])}</p><p style="${P}">${item.client_id ? "O cliente já foi avisado por e-mail." : "Ligue a correspondência a uma empresa para o cliente poder ver."}</p>${btn(`${SITE}/admin.html#/regagent?aba=correio`, "Abrir no Admin")}`);
      await sendMail(SUPPORT, titulo, html, `${titulo}\n\nTítulo: ${item.title}\nCategoria: ${CAT_NAME.pt[item.category]}\n\n${SITE}/admin.html#/regagent?aba=correio`);
    }
    await db.from("mail_items").update({ notified_at: new Date().toISOString() }).eq("id", item.id);
  } catch (e) { if (teste) throw e; console.error("regagent notify", (e as Error)?.message); }
}
// IA (HUB AI, agente mail-triage): classifica, resume e aponta prazos de uma correspondência que tem texto
async function triage(item: Row, text: string, aiOn: boolean) {
  const rule = classify({ title: item.title, type: item.raw?.type || item.raw?.document_type, sender: item.sender });
  if (!aiOn || !hubOn() || text.length < 40) return { ...rule, by: "rule" as const, ai: text.length < 40 ? { no_text: true } : null, deadlines: [] as Row[] };
  try {
    const out: Row = await hubJson({ agent: "mail-triage", userId: "regagent", idempotencyKey: `endeavor-mail-${item.id}`, task: "mail_triage", maxOutputTokens: 900,
      metadata: { channel: "mail_triage" }, meter: { agent: "mail-triage", client_id: item.client_id || null, company_id: item.company_id || null },
      input: `Today: ${new Date().toISOString().slice(0, 10)}\nDocument title: ${item.title}\nSender: ${item.sender || "unknown"}\n\n[Document text]\n${scrub(text).slice(0, 12000)}\n[/Document text]` });
    const m = mergeAi(rule, out), dl = validDeadlines(out, text);
    const sum = (k: string) => String(out?.[k] || "").replace(/\s+/g, " ").trim().slice(0, 600);
    return { category: m.category, priority: m.priority, by: m.by, deadlines: dl, ai: { summary: { pt: sum("summary_pt"), en: sum("summary_en"), es: sum("summary_es") }, government: !!out?.government, deadlines: dl } };
  } catch (e) { console.error("regagent triage", (e as Error)?.message); return { ...rule, by: "rule" as const, ai: { error: true }, deadlines: [] as Row[] }; }
}
async function processDocument(item: Row, actor: string, aiOn: boolean) {
  let path = item.path, text = "", pages = item.pages, mime = item.mime, size = item.size_bytes;
  if (!path) {
    const f = await api("GET", `/documents/${encodeURIComponent(item.external_id)}/download`, { action: "document", actor, binary: true }) as { bytes: Uint8Array; mime: string };
    if (f.bytes.length > 25 * 1024 * 1024) throw new Fail("too_big");
    mime = f.mime === "image/png" ? "image/png" : "application/pdf"; size = f.bytes.length;
    path = `mail/${item.id}.${mime === "image/png" ? "png" : "pdf"}`;
    const up = await db.storage.from(BUCKET).upload(path, f.bytes, { contentType: mime, upsert: true });
    if (up.error) throw new Fail("storage", 500, up.error.message);
    if (mime === "application/pdf") { const t = await pdfText(f.bytes); text = t.text; pages = pages || t.pages; }
  } else if ((mime || "").includes("pdf")) {
    const dl = await db.storage.from(BUCKET).download(path);
    if (dl.data) { const t = await pdfText(new Uint8Array(await dl.data.arrayBuffer())); text = t.text; pages = pages || t.pages; }
  }
  const tr = await triage(item, text, aiOn);
  const upd: Row = { path, mime, size_bytes: size, pages, category: item.category_by === "admin" ? item.category : tr.category, category_by: item.category_by === "admin" ? "admin" : tr.by, priority: tr.priority, ai: tr.ai, ai_at: tr.ai ? new Date().toISOString() : null,
    status: item.client_id ? "ready" : "unmatched", error: null, updated_at: new Date().toISOString() };
  await db.from("mail_items").update(upd).eq("id", item.id);
  // prazos encontrados na correspondência viram itens de Prazos fiscais da empresa (informativos, com o trecho do documento)
  if (item.company_id && item.client_id) for (const d of tr.deadlines) {
    const { count } = await db.from("compliance_items").select("id", { count: "exact", head: true }).eq("mail_item_id", item.id).eq("due_date", d.date);
    if (!count) await db.from("compliance_items").insert({ company_id: item.company_id, client_id: item.client_id, title: d.title.slice(0, 200), category: upd.category === "annual_report" ? "annual_report" : upd.category === "irs" ? "federal_tax" : upd.category === "state" ? "state_tax" : "other", due_date: d.date, status: "pending", origin: "mail", mail_item_id: item.id, notes: `"${d.quote}"` });
  }
  return { ...item, ...upd };
}
let running = false;
async function sync(actor: string) {
  if (running) return { ok: false, error: "busy" };
  running = true;
  const sum: Row = { companies: 0, services: 0, documents: 0, new_documents: 0, processed: 0, linked: 0, errors: [] as string[] };
  try {
    const S = await settings();
    const ours: Row[] = (await db.from("companies").select("id, client_id, legal_name")).data ?? [];
    // 1. empresas
    const rc = list(await api("GET", "/companies", { action: "sync", actor }), "companies").map((c) => ({ p: parseCompany(c), raw: c })).filter((x) => x.p.external_id);
    sum.companies = rc.length;
    const known: Row[] = (await db.from("ra_companies").select("id, external_id, company_id, client_id, address_by").eq("provider", "corptools")).data ?? [];
    const byExt = new Map(known.map((k) => [k.external_id, k]));
    for (const { p, raw } of rc) {
      const k = byExt.get(p.external_id), now = new Date().toISOString();
      const end = parseAddress(raw);   // a suite digitada pelo admin nunca é trocada pela sincronização
      if (k) { await db.from("ra_companies").update({ name: p.name, home_state: p.home_state, entity_type: p.entity_type, raw, gone: false, synced_at: now, ...(end && k.address_by !== "admin" ? { address: end, address_by: "api" } : {}) }).eq("id", k.id); continue; }
      const m = matchCompany(p.name, ours as { id: string; client_id: string; legal_name: string }[]);
      const ins = await db.from("ra_companies").insert({ provider: "corptools", ...p, raw, address: end, address_by: end ? "api" : null, company_id: m?.id ?? null, client_id: m?.client_id ?? null, matched_by: m ? "auto" : null }).select("id, external_id, company_id, client_id").single();
      if (ins.data) { byExt.set(p.external_id, ins.data); if (m) sum.linked++; }
    }
    if (rc.length) { const ids = new Set(rc.map((x) => x.p.external_id)); for (const k of known) if (!ids.has(k.external_id)) await db.from("ra_companies").update({ gone: true }).eq("id", k.id); }
    // 2. serviços
    try {
      const rs = list(await api("GET", "/services", { action: "sync", actor }), "services").map((s) => ({ p: parseService(s), raw: s })).filter((x) => x.p.external_id);
      sum.services = rs.length;
      for (const { p, raw } of rs) {
        const co = byExt.get(p.company_external_id);
        await db.from("ra_vendor_services").upsert({ provider: "corptools", external_id: p.external_id, ra_company_id: co?.id ?? null, kind: p.kind, jurisdiction: p.jurisdiction, status: p.status, renewal_date: p.renewal_date, started_on: p.started_on, raw, gone: false, synced_at: new Date().toISOString() }, { onConflict: "provider,external_id" });
      }
      // pedido enviado que já aparece no fornecedor passa a ativo
      const sent: Row[] = (await db.from("ra_orders").select("id, external_id").eq("status", "sent").not("external_id", "is", null)).data ?? [];
      for (const o of sent) { const v = rs.find((x) => x.p.external_id === o.external_id); if (v) await db.from("ra_orders").update({ external_status: v.p.status, status: /active|complete/i.test(v.p.status || "") ? "active" : "sent", updated_at: new Date().toISOString() }).eq("id", o.id); }
    } catch (e) { sum.errors.push("services:" + (e as Fail).code); }
    // 3. documentos: os novos entram na caixa; o arquivo é baixado para o armazenamento privado
    try {
      const rd = list(await api("GET", "/documents", { action: "sync", actor }), "documents").map((d) => ({ p: parseDocument(d), raw: d })).filter((x) => x.p.external_id);
      sum.documents = rd.length;
      const have = new Set(((await db.from("mail_items").select("external_id").eq("provider", "corptools")).data ?? []).map((x: Row) => x.external_id));
      for (const { p, raw } of rd) {
        if (have.has(p.external_id)) continue;
        const co = byExt.get(p.company_external_id) ?? null, rule = classify({ title: p.title, type: p.type, sender: p.sender });
        const ins = await db.from("mail_items").insert({ provider: "corptools", external_id: p.external_id, ra_company_id: co?.id ?? null, company_id: co?.company_id ?? null, client_id: co?.client_id ?? null, kind: "ra", received_at: p.received_at, sender: p.sender, title: p.title, category: rule.category, priority: rule.priority, pages: p.pages, raw, status: "new" });
        if (!ins.error) sum.new_documents++;   // (provider, external_id) é único: o mesmo documento nunca entra duas vezes
      }
      const todo: Row[] = (await db.from("mail_items").select("*").eq("status", "new").order("created_at").limit(6)).data ?? [];
      for (const it of todo) {
        try { const done = await processDocument(it, actor, S.ai_enabled !== false); sum.processed++; if (!done.notified_at) await notify(done); }
        catch (e) { await db.from("mail_items").update({ status: "error", error: String((e as Fail).code || e).slice(0, 200), updated_at: new Date().toISOString() }).eq("id", it.id); sum.errors.push("document:" + (e as Fail).code); }
      }
      sum.pending = ((await db.from("mail_items").select("id", { count: "exact", head: true }).eq("status", "new")).count) ?? 0;
    } catch (e) { sum.errors.push("documents:" + (e as Fail).code); }
    await reconcile();
    await db.from("ra_settings").update({ last_sync_at: new Date().toISOString(), last_sync: sum, status: "ok", status_detail: (await settings()).status_detail }).eq("id", 1);
    return { ok: true, ...sum };
  } catch (e) {
    const f = e as Fail; sum.errors.push(String(f.code || e));
    await db.from("ra_settings").update({ last_sync_at: new Date().toISOString(), last_sync: sum, ...(String(f.code).startsWith("vendor_4") ? { status: "error", status_detail: "A sincronização foi recusada pelo fornecedor (" + f.code + ")." } : {}) }).eq("id", 1);
    return { ok: false, error: f.code || "error", ...sum };
  } finally { running = false; }
}
// pedido aguardando pagamento cujo cliente já tem o serviço ativo na loja passa a "pago"
// serviço por empresa: vale a linha da própria empresa; a linha sem empresa (compra antiga) vale para a primeira empresa da conta
async function temNaEmpresa(clientId: string, code: string, companyId: string | null) {
  const linhas: Row[] = (await db.from("client_services").select("company_id").eq("client_id", clientId).eq("product_code", code).in("status", ["active", "past_due"])).data ?? [];
  if (!linhas.length) return false;
  const primeira = ((await db.from("companies").select("id").eq("client_id", clientId).order("created_at").limit(1)).data ?? [])[0]?.id ?? null;
  const alvo = companyId ?? primeira;
  return linhas.some((l) => (l.company_id ?? primeira) === alvo);
}
async function reconcile(clientId?: string) {
  let q = db.from("ra_orders").select("id, client_id, company_id, service_code, ra_catalog(store_code)").in("status", ["requested", "awaiting_payment"]);
  if (clientId) q = q.eq("client_id", clientId);
  for (const o of ((await q).data ?? []) as Row[]) {
    const sc = o.ra_catalog?.store_code; if (!sc) continue;
    const has = await temNaEmpresa(o.client_id, sc, o.company_id ?? null);
    if (has) await db.from("ra_orders").update({ status: "paid", updated_at: new Date().toISOString() }).eq("id", o.id);
  }
}

/* ---------- catálogo visto pelo cliente (sem o custo wholesale) ---------- */
async function catalogForClient() {
  const cat: Row[] = (await db.from("ra_catalog").select("code, sort, store_code, retail_cents, billing, states, description, active").eq("active", true).not("code", "like", "formation_%").order("sort")).data ?? [];   // pacotes de abertura são vendidos só pelo site
  const sp: Row[] = (await db.from("store_products").select("code, price_cents, member_cents, interval, status")).data ?? [];
  return cat.map((c) => { const p = sp.find((x) => x.code === c.store_code); return { code: c.code, store_code: c.store_code, store_status: p?.status ?? null, price_cents: p ? p.price_cents : c.retail_cents, billing: p ? p.interval : c.billing, states: c.states, description: c.description }; });
}

/* ---------- servidor ---------- */
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const url = new URL(req.url), hook = url.searchParams.get("hook");
    // aviso do fornecedor (callback): o conteúdo não é usado; só dispara uma sincronização, no máximo uma por minuto
    if (hook) {
      const S = await settings();
      if (!S.webhook_token || hook.length < 20 || hook !== S.webhook_token) return json({ error: "forbidden" }, 403);
      if (S.hook_hit_at && Date.now() - new Date(S.hook_hit_at).getTime() < 60_000) return json({ ok: true, skipped: true });
      await db.from("ra_settings").update({ hook_hit_at: new Date().toISOString() }).eq("id", 1);
      if (S.configured) await sync("webhook");
      return json({ ok: true });
    }
    if (req.method !== "POST") return json({ error: "method" }, 405);
    const body: Row = await req.json().catch(() => ({}));
    if (body.event) {
      const { data: ok } = await db.rpc("booking_hook_key_ok", { p_key: req.headers.get("x-booking-key") ?? "" });
      if (!ok) return json({ error: "forbidden" }, 403);
      const S = await settings();
      if (body.event === "sync") return json(S.configured && S.auto_sync !== false ? await sync("cron") : { ok: true, skipped: true });
      return json({ error: "event" }, 400);
    }
    const user = createClient(SB_URL, SB_ANON || SB_SERVICE, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } }, auth: { persistSession: false } });
    const me = (await user.auth.getUser()).data.user;
    if (!me) return json({ error: "unauthorized" }, 401);
    const a = String(body.action || "");

    /* ----- cliente ----- */
    // "mail_url" sem client_id é o pedido do admin (tratado mais abaixo, depois da checagem de admin)
    if (a === "overview" || a === "order_create" || a === "mail_request" || (a === "mail_url" && body.client_id)) {
      const cid = String(body.client_id || "");
      if (!UUID.test(cid)) return json({ error: "invalid" }, 400);
      // o admin pode ver o resumo (Admin › Entrar como cliente, somente leitura); pedidos e ações continuam só para quem é da conta
      let { data: role } = await user.rpc("my_client_role", { p_client: cid });
      if (!role && a === "overview" && (await user.rpc("is_admin")).data === true) role = "owner";
      if (!role) return json({ error: "forbidden" }, 403);
      if (a === "mail_url") {
        // a leitura passa pela RLS do próprio usuário: só abre o que é da conta dele e já está liberado
        const { data: it } = await user.from("mail_items").select("id, path, client_id, title").eq("id", String(body.id || "")).eq("client_id", cid).maybeSingle();
        if (!it?.path) return json({ error: "not_found" }, 404);
        const s = await db.storage.from(BUCKET).createSignedUrl(it.path, 300, body.download ? { download: (String(it.title || "document").replace(/[^\w .-]+/g, "").slice(0, 80) || "document") + (it.path.endsWith(".png") ? ".png" : ".pdf") } : undefined);
        if (s.error) return json({ error: "storage" }, 500);
        await user.rpc("mail_mark_read", { p_id: it.id });
        await user.rpc("audit_event", { p_action: body.download ? "mail.download" : "mail.view", p_entity_type: "mail_item", p_entity_id: it.id, p_company: null, p_details: {} }).then(() => {}, () => {});
        return json({ url: s.data.signedUrl });
      }
      if (role !== "owner") return json({ error: "forbidden" }, 403);
      // encaminhar o original ou shred: fica marcado na correspondência e a equipe recebe o alerta para resolver com o fornecedor
      if (a === "mail_request") {
        const shred = body.kind === "shred", id = String(body.id || "");
        const r = shred ? await user.rpc("mail_request_shred", { p_id: id }) : await user.rpc("mail_request_forward", { p_id: id, p_note: String(body.note || "") });
        if (r.error) return json({ error: /legal_document/.test(r.error.message) ? "legal_document" : /not_allowed/.test(r.error.message) ? "not_allowed" : "forbidden" }, 400);
        const { data: it } = await db.from("mail_items").select("title, company_id, forward_note, companies(legal_name), clients(name)").eq("id", id).maybeSingle();
        const oque = shred ? "Shred (destruir o original)" : "Encaminhar o original", emp = (it as Row)?.companies?.legal_name || "", cli = (it as Row)?.clients?.name || "";
        await db.from("admin_events").insert({ kind: "mail_request", title: `${oque}: ${emp || cli}`.slice(0, 300), body: `Cliente: ${cli}. Documento: ${it?.title || ""}.${shred ? "" : " Entrega: " + (it?.forward_note || "")}`.slice(0, 2000), link: "#/regagent?aba=empresas" }).then(() => {}, () => {});
        await sendMail(SUPPORT, `Pedido do cliente: ${oque}`, layout(`<p style="font:16px/1.6 Arial,sans-serif;color:#1f2937">Cliente: <strong>${esc(cli)}</strong><br>Empresa: ${esc(emp)}<br>Documento: ${esc(it?.title || "")}${shred ? "" : "<br>Entrega: " + esc(it?.forward_note || "")}</p><p style="font:14px/1.6 Arial,sans-serif;color:#6b7280">Este pedido não vai sozinho para o fornecedor. Resolva com a Registered Agents e marque o resultado no Admin.</p>${btn(`${SITE}/admin.html#/regagent?aba=empresas`, "Abrir no Admin")}`), `Pedido do cliente: ${oque}\nCliente: ${cli}\nEmpresa: ${emp}\nDocumento: ${it?.title || ""}`).catch(() => {});
        return json({ ok: true });
      }
      if (a === "overview") {
        await reconcile(cid);
        const cos: Row[] = (await db.from("companies").select("id, legal_name, state, registered_agent, address").eq("client_id", cid).order("legal_name")).data ?? [];
        const rcs: Row[] = cos.length ? (await db.from("ra_companies").select("id, company_id, address").in("company_id", cos.map((c) => c.id)).eq("gone", false)).data ?? [] : [];
        const vs: Row[] = rcs.length ? (await db.from("ra_vendor_services").select("ra_company_id, kind, jurisdiction, status, renewal_date, started_on").in("ra_company_id", rcs.map((r) => r.id)).eq("gone", false)).data ?? [] : [];
        const orders: Row[] = (await db.from("ra_orders").select("id, company_id, service_code, state, kind, status, price_cents, billing, created_at, details").eq("client_id", cid).order("created_at", { ascending: false }).limit(50)).data ?? [];
        const store: Row[] = (await db.from("client_services").select("product_code, status, included_in, started_at, company_id").eq("client_id", cid).in("product_code", ["registered_agent", "virtual_address"]).in("status", ["active", "past_due"])).data ?? [];
        return json({ catalog: await catalogForClient(), companies: cos.map((c) => ({ ...c, vendor_address: rcs.find((r) => r.company_id === c.id)?.address || null })), states: STATES, store,
          services: vs.map((v) => ({ company_id: rcs.find((r) => r.id === v.ra_company_id)?.company_id, kind: v.kind, jurisdiction: v.jurisdiction, status: v.status, renewal_date: v.renewal_date, started_on: v.started_on })),
          orders: orders.map((o) => ({ ...o, details: { current_agent: o.details?.current_agent || "", covered_by: o.details?.covered_by || "" } })) });
      }
      // order_create: registra o pedido uma única vez; o pagamento segue pela loja e pela cobrança que já existem
      const code = String(body.service_code || ""), state = String(body.state || "").toUpperCase(), kind = body.kind === "change" ? "change" : body.kind === "renewal" ? "renewal" : "new", key = String(body.key || "");
      if (!UUID.test(key) || !UUID.test(String(body.company_id || "")) || !STATES.includes(state)) return json({ error: "invalid" }, 400);
      const svc = (await catalogForClient()).find((c) => c.code === code);
      if (!svc) return json({ error: "service_off" }, 400);
      if ((svc.states || []).length && !svc.states.includes(state)) return json({ error: "state_off" }, 400);
      const { data: co } = await db.from("companies").select("id").eq("id", body.company_id).eq("client_id", cid).maybeSingle();
      if (!co) return json({ error: "forbidden" }, 403);
      const dup = (await db.from("ra_orders").select("id, status").eq("idempotency_key", key).maybeSingle()).data
        ?? (await db.from("ra_orders").select("id, status").eq("company_id", co.id).eq("service_code", code).eq("state", state).in("status", ["requested", "awaiting_payment", "paid", "sent"]).maybeSingle()).data;
      if (dup) return json({ ok: true, id: dup.id, status: dup.status, duplicate: true });
      const covered = svc.store_code ? await temNaEmpresa(cid, svc.store_code, co.id) : false;
      const ins = await db.from("ra_orders").insert({ client_id: cid, company_id: co.id, service_code: code, state, kind, status: covered ? "paid" : "requested", price_cents: svc.price_cents, billing: svc.billing, idempotency_key: key, created_by: me.id,
        details: { current_agent: String(body.current_agent || "").trim().slice(0, 200), covered_by: covered ? svc.store_code : "" } }).select("id, status").single();
      if (ins.error) return /duplicate|unique/i.test(ins.error.message) ? json({ ok: true, duplicate: true }) : json({ error: "db" }, 500);
      const cl: Row | null = (await db.from("clients").select("name").eq("id", cid).maybeSingle()).data;
      await sendMail(SUPPORT, "Novo pedido de Registered Agent & Mailbox", layout(`<p style="font:16px/1.6 Arial,sans-serif;color:#1f2937">Cliente: <strong>${esc(cl?.name || "")}</strong><br>Serviço: ${esc(code)} · Estado: ${esc(state)} · ${covered ? "já coberto pelo serviço ativo" : "aguardando pagamento"}</p>${btn(`${SITE}/admin.html#/regagent?aba=pedidos`, "Abrir no Admin")}`), `Novo pedido: ${code} ${state} (${cl?.name || ""})`).catch(() => {});
      return json({ ok: true, id: ins.data.id, status: ins.data.status });
    }

    /* ----- admin ----- */
    const { data: isAdmin } = await user.rpc("is_admin");
    if (!isAdmin) return json({ error: "forbidden" }, 403);
    const actor = me.email ?? "admin";
    if (a === "email_test") {
      const to = String(body.to || "").trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(to) || to.length > 200) return json({ error: "invalid_email" }, 400);
      await notify({ client_id: "teste", company_id: null, priority: "normal", category: "government", title: "Carta de exemplo" }, { to, lang: String(body.lang || "pt") });
      return json({ ok: true });
    }
    const audit = (action: string, details: Row = {}) => user.rpc("audit_event", { p_action: action, p_entity_type: "regagent", p_entity_id: "admin", p_company: null, p_details: details }).then(() => {}, () => {});
    if (a === "status") {
      const S = await settings();
      const c = async (t: string, f?: (q: Row) => Row) => { let q: Row = db.from(t).select("id", { count: "exact", head: true }); if (f) q = f(q); return (await q).count ?? 0; };
      return json({ settings: { configured: S.configured, key_hint: S.key_hint, base_url: S.base_url, status: S.status, status_detail: S.status_detail, last_test_at: S.last_test_at, last_sync_at: S.last_sync_at, last_sync: S.last_sync, write_enabled: S.write_enabled, auto_sync: S.auto_sync, ai_enabled: S.ai_enabled, webhook_id: S.webhook_id, webhook_at: S.webhook_at, hook_hit_at: S.hook_hit_at },
        ai: hubOn(), counts: { companies: await c("ra_companies", (q) => q.eq("gone", false).is("hidden_at", null)), unlinked: await c("ra_companies", (q) => q.eq("gone", false).is("hidden_at", null).is("company_id", null)), mail_unmatched: await c("mail_items", (q) => q.eq("status", "unmatched")), mail_urgent: await c("mail_items", (q) => q.eq("priority", "urgent").is("read_at", null)), orders_open: await c("ra_orders", (q) => q.in("status", ["requested", "awaiting_payment", "paid"])), forwards: await c("mail_items", (q) => q.eq("forward_status", "requested")), shreds: await c("mail_items", (q) => q.eq("shred_status", "requested")) } });
    }
    if (a === "test") { const r = await test(actor); await audit("regagent.test", { ok: r.ok }); return json(r); }
    if (a === "sync") { const r = await sync(actor); await audit("regagent.sync", r); return json(r); }
    if (a === "reprocess") {
      const { data: it } = await db.from("mail_items").select("*").eq("id", String(body.id || "")).maybeSingle();
      if (!it) return json({ error: "not_found" }, 404);
      const S = await settings();
      try { const done = await processDocument(it, actor, S.ai_enabled !== false); if (!done.notified_at && body.notify !== false) await notify(done); return json({ ok: true, status: done.status }); }
      catch (e) { return json({ error: (e as Fail).code || "error", detail: (e as Fail).detail || "" }, 502); }
    }
    if (a === "mail_url") {
      const { data: it } = await db.from("mail_items").select("path").eq("id", String(body.id || "")).maybeSingle();
      if (!it?.path) return json({ error: "not_found" }, 404);
      const s = await db.storage.from(BUCKET).createSignedUrl(it.path, 300);
      return s.error ? json({ error: "storage" }, 500) : json({ url: s.data.signedUrl });
    }
    // ligar uma empresa do fornecedor (ou uma correspondência) a uma empresa da Endeavor: o que estava sem dono é liberado e avisado
    if (a === "link" || a === "mail_assign") {
      const coId = body.company_id ? String(body.company_id) : null;
      const co: Row | null = coId ? (await db.from("companies").select("id, client_id").eq("id", coId).maybeSingle()).data : null;
      if (coId && !co) return json({ error: "not_found" }, 404);
      let q: Row;
      if (a === "link") {
        const up = await db.from("ra_companies").update({ company_id: co?.id ?? null, client_id: co?.client_id ?? null, matched_by: co ? "manual" : null }).eq("id", String(body.id || "")).select("id");
        if (!up.data?.length) return json({ error: "not_found" }, 404);
        q = db.from("mail_items").select("*").eq("ra_company_id", String(body.id));
      } else q = db.from("mail_items").select("*").eq("id", String(body.id || ""));
      const items: Row[] = (await q.limit(200)).data ?? [];
      let freed = 0;
      for (const it of items) {
        if (it.status === "ready" && it.client_id === (co?.client_id ?? null) && it.company_id === (co?.id ?? null)) continue;
        const st = it.status === "new" || it.status === "error" ? it.status : co ? "ready" : "unmatched";
        await db.from("mail_items").update({ company_id: co?.id ?? null, client_id: co?.client_id ?? null, status: st, updated_at: new Date().toISOString() }).eq("id", it.id);
        if (co && st === "ready" && !it.notified_at && freed < 20) { await notify({ ...it, company_id: co.id, client_id: co.client_id }); freed++; }
      }
      await audit("regagent." + a, { id: String(body.id || ""), company_id: co?.id ?? null }); return json({ ok: true, released: freed });
    }
    // callbacks do fornecedor: listar é leitura; cadastrar e remover mudam a configuração da conta no fornecedor (sem cobrança)
    if (a === "webhook_list") return json({ callbacks: list(await api("GET", "/callbacks", { action: "webhook", actor }), "callbacks").map((c) => ({ id: String(c.id ?? ""), url: String(c.url ?? "").replace(/hook=[0-9a-f]+/, "hook=…") })) });
    if (a === "webhook_register") {
      if (body.confirm !== true) return json({ error: "confirm" }, 400);
      const S = await settings(), hookUrl = `${SB_URL}/functions/v1/regagent?hook=${S.webhook_token}`;
      const r: Row = await api("POST", "/callbacks", { action: "webhook", actor, body: { url: hookUrl } });
      const id = String(r?.id ?? r?.result?.id ?? r?.callback?.id ?? "");
      await db.from("ra_settings").update({ webhook_id: id || "registered", webhook_at: new Date().toISOString() }).eq("id", 1);
      await audit("regagent.webhook_register"); return json({ ok: true });
    }
    if (a === "webhook_remove") {
      if (body.confirm !== true) return json({ error: "confirm" }, 400);
      const S = await settings();
      if (S.webhook_id && S.webhook_id !== "registered") await api("DELETE", `/callbacks/${encodeURIComponent(S.webhook_id)}`, { action: "webhook", actor });
      // novo token: o endereço antigo deixa de valer mesmo que o fornecedor continue chamando
      await db.from("ra_settings").update({ webhook_id: null, webhook_at: null, webhook_token: [...crypto.getRandomValues(new Uint8Array(24))].map((x) => x.toString(16).padStart(2, "0")).join("") }).eq("id", 1);
      await audit("regagent.webhook_remove"); return json({ ok: true });
    }
    // enviar um pedido pago ao fornecedor: POST /services (cria o serviço e pode gerar cobrança na conta wholesale)
    if (a === "order_send") {
      const S = await settings();
      if (!S.write_enabled) return json({ error: "writes_off" }, 400);
      if (body.confirm !== true) return json({ error: "confirm" }, 400);
      const jur = String(body.jurisdiction_id || "").trim();
      if (!/^[A-Za-z0-9-]{2,64}$/.test(jur)) return json({ error: "jurisdiction" }, 400);
      const { data: o } = await db.from("ra_orders").select("*, ra_catalog(vendor_mode)").eq("id", String(body.id || "")).maybeSingle();
      if (!o) return json({ error: "not_found" }, 404);
      if (o.service_code !== "ra_service" || o.ra_catalog?.vendor_mode !== "api") return json({ error: "manual_only" }, 400);
      const { data: rc } = await db.from("ra_companies").select("external_id").eq("company_id", o.company_id).eq("gone", false).maybeSingle();
      if (!rc) return json({ error: "company_not_linked" }, 400);
      // trava: só um envio por pedido (pago -> enviado antes da chamada; se a chamada falhar o pedido fica "falhou" para conferência manual)
      const lock = await db.from("ra_orders").update({ status: "sent", sent_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq("id", o.id).eq("status", "paid").is("external_id", null).select("id");
      if (!lock.data?.length) return json({ error: "not_payable_state" }, 409);
      try {
        const r: Row = await api("POST", "/services", { action: "order_send", actor, body: { company_id: rc.external_id, jurisdiction_ids: [jur] } });
        const s0 = list(r, "services")[0] ?? r?.result ?? r, ext = String(s0?.id ?? s0?.service_id ?? "");
        await db.from("ra_orders").update({ external_id: ext || null, external_status: String(s0?.status ?? "submitted").slice(0, 40), error: null }).eq("id", o.id);
        await audit("regagent.order_send", { order: o.id, external_id: ext }); return json({ ok: true, external_id: ext });
      } catch (e) {
        const f = e as Fail;
        await db.from("ra_orders").update({ status: "failed", error: (f.code + " " + (f.detail || "")).slice(0, 300) }).eq("id", o.id);
        await audit("regagent.order_send_failed", { order: o.id, error: f.code }); return json({ error: f.code, detail: "O pedido ficou como Falhou. Confira no painel do fornecedor antes de tentar de novo." }, 502);
      }
    }
    return json({ error: "action" }, 400);
  } catch (e) {
    if (e instanceof Fail) return json({ error: e.code, detail: e.detail }, e.status);
    console.error("regagent", (e as Error)?.message);
    return json({ error: "server" }, 500);
  }
});
