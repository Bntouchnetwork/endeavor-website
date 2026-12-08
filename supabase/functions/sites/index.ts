// sites: ações públicas dos sites criados no Site Builder (site.html?s=<endereço>).
// - "lead": formulário de contato do site -> contato no CRM do dono do site (ct_contacts) + e-mail de aviso
// - "chat": uma resposta do assistente de IA do site, só com as informações do próprio site (HUB AI, agente client-site-chat)
// Proteção: campo isca, tempo mínimo de preenchimento e limites de envio por visitante e por site.
// Nada aqui pede ou guarda documento, número de imposto ou dado bancário; números sensíveis são removidos do texto.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";
import { hubExecute, hubOn } from "../_shared/hub-ai.ts";
import { clientTo, sendMail, layout } from "../payments/access-mail.ts";

// deno-lint-ignore no-explicit-any
type Row = Record<string, any>;
type Lang = "pt" | "en" | "es";
const SB_URL = Deno.env.get("SUPABASE_URL")!, SB_SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const db = createClient(SB_URL, SB_SERVICE, { auth: { persistSession: false } });
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const lang = (l: unknown): Lang => (l === "en" || l === "es" ? l : "pt");
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/;
const luhn = (d: string) => { let s = 0, alt = false; for (let i = d.length - 1; i >= 0; i--) { let n = +d[i]; if (alt) { n *= 2; if (n > 9) n -= 9; } s += n; alt = !alt; } return s % 10 === 0; };
const scrub = (s: string) => s.replace(/\b\d{3}-\d{2}-\d{4}\b/g, "[removido]").replace(/\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/g, "[removido]")
  .replace(/(?<![+\d])(?:\d[ -]?){12,18}\d\b/g, (m) => { const d = m.replace(/\D/g, ""); return d.length >= 13 && d.length <= 19 && luhn(d) ? "[removido]" : m; });
async function ipHash(req: Request) {
  const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "0";
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("sites:" + ip + "|" + SB_SERVICE.slice(-16)));
  return Array.from(new Uint8Array(d)).slice(0, 16).map((x) => x.toString(16).padStart(2, "0")).join("");
}
async function site(slug: unknown): Promise<Row | null> {
  const s = String(slug || "").toLowerCase(); if (!/^[a-z0-9-]{3,50}$/.test(s)) return null;
  const { data } = await db.from("client_sites").select("id, client_id, company_id, slug, published, status, companies(legal_name, state), clients(name, primary_email, email2, language, status)").eq("slug", s).eq("status", "published").maybeSingle();
  if (!data || !data.published || (data as Row).clients?.status !== "active") return null;
  const { data: ok } = await db.rpc("client_has_service", { p_client: data.client_id, p_code: "sitebuilder" });
  return ok ? data as Row : null;
}
const count = async (siteId: string, kind: string, since: string, ih?: string) => {
  let q = db.from("site_events").select("id", { count: "exact", head: true }).eq("site_id", siteId).eq("kind", kind).gte("created_at", since);
  if (ih) q = q.eq("ip_hash", ih);
  return (await q).count ?? 0;
};
const MAIL: Record<Lang, Row> = {
  pt: { s: "Novo contato pelo seu site", h: "Você recebeu um contato pelo site", de: "Nome", em: "E-mail", tel: "Telefone", msg: "Mensagem", crm: "O contato já está no seu CRM, na etapa Novo.", chat: "Veio do chat do site." },
  en: { s: "New contact from your website", h: "You received a contact from your website", de: "Name", em: "E-mail", tel: "Phone", msg: "Message", crm: "The contact is already in your CRM, in the New stage.", chat: "It came from the website chat." },
  es: { s: "Nuevo contacto desde su sitio", h: "Recibió un contacto desde su sitio", de: "Nombre", em: "Correo", tel: "Teléfono", msg: "Mensaje", crm: "El contacto ya está en su CRM, en la etapa Nuevo.", chat: "Llegó por el chat del sitio." },
};

async function lead(b: Row, req: Request) {
  // robôs: campo isca preenchido ou formulário enviado rápido demais -> responde "ok" sem gravar nada
  if (String(b.website || "").trim() || !(Number(b.elapsed_ms) >= 2500)) return json({ ok: true });
  const s = await site(b.slug); if (!s) return json({ error: "not_found" }, 404);
  const name = String(b.name || "").replace(/[<>\r\n]/g, " ").trim().slice(0, 100), email = String(b.email || "").trim().toLowerCase().slice(0, 200);
  const phone = String(b.phone || "").replace(/[^0-9+() -]/g, "").trim().slice(0, 30), message = scrub(String(b.message || "").replace(/\r/g, "").trim().slice(0, 2000));
  if (name.length < 2 || (!EMAIL.test(email) && phone.replace(/\D/g, "").length < 7)) return json({ error: "invalid" }, 400);
  if ((message.match(/https?:\/\//gi) || []).length > 2) return json({ error: "invalid" }, 400);
  const ih = await ipHash(req), hora = new Date(Date.now() - 3600e3).toISOString(), dia = new Date(Date.now() - 864e5).toISOString();
  if (await count(s.id, "lead", hora, ih) >= 5 || await count(s.id, "lead", dia) >= 200) return json({ error: "rate" }, 429);
  await db.from("site_events").insert({ site_id: s.id, kind: "lead", ip_hash: ih });
  const doChat = b.source === "site-chat";
  // o contato entra no CRM do dono do site (mesmo e-mail nos últimos 30 dias: acrescenta a mensagem em vez de duplicar)
  let existing: Row | null = null;
  if (EMAIL.test(email)) existing = (await db.from("ct_contacts").select("id, notes").eq("client_id", s.client_id).ilike("email", email).gte("created_at", new Date(Date.now() - 30 * 864e5).toISOString()).order("created_at", { ascending: false }).limit(1).maybeSingle()).data;
  const nota = `[${new Date().toISOString().slice(0, 10)} · ${doChat ? "chat do site" : "site"}] ${message}`.slice(0, 2200);
  if (existing) await db.from("ct_contacts").update({ notes: ((existing.notes ? existing.notes + "\n\n" : "") + nota).slice(-4000), updated_at: new Date().toISOString(), ...(phone ? { phone } : {}) }).eq("id", existing.id);
  else { const ins = await db.from("ct_contacts").insert({ client_id: s.client_id, name, email: EMAIL.test(email) ? email : null, phone: phone || null, stage: "new", source: doChat ? "Site (chat)" : "Site", notes: message ? nota : null }); if (ins.error) { console.error("lead insert", ins.error); return json({ error: "unavailable" }, 503); } }
  // aviso por e-mail ao dono do site (o envio falhar não perde o contato, que já está no CRM)
  try {
    const cl: Row = s.clients, to = clientTo(cl), l = lang(cl.language), T = MAIL[l];
    if (to) {
      const P = 'margin:0 0 12px;font:15px/1.6 Arial,sans-serif;color:#1f2937';
      const html = layout(`<h1 style="margin:0 0 14px;font:700 22px/1.3 Georgia,serif;color:#0b1f3a">${esc(T.h)}</h1><p style="${P}"><strong>${esc(T.de)}:</strong> ${esc(name)}</p>` + (EMAIL.test(email) ? `<p style="${P}"><strong>${esc(T.em)}:</strong> ${esc(email)}</p>` : "") + (phone ? `<p style="${P}"><strong>${esc(T.tel)}:</strong> ${esc(phone)}</p>` : "") +
        (message ? `<p style="${P}"><strong>${esc(T.msg)}:</strong><br>${esc(message).replace(/\n/g, "<br>")}</p>` : "") + `<p style="${P};color:#55607a">${esc(doChat ? T.chat + " " : "")}${esc(T.crm)}</p>`);
      await sendMail(to, `${T.s}: ${name}`, html, `${T.h}\n\n${T.de}: ${name}\n${T.em}: ${email}\n${T.tel}: ${phone}\n\n${message}\n\n${T.crm}`);
    }
  } catch (e) { console.error("lead mail", e); }
  return json({ ok: true });
}

const OFF: Record<Lang, string> = { pt: "O assistente não está disponível agora. Use o formulário de contato do site.", en: "The assistant is not available right now. Please use the contact form on this site.", es: "El asistente no está disponible ahora. Use el formulario de contacto del sitio." };
async function chat(b: Row, req: Request) {
  const s = await site(b.slug); if (!s) return json({ error: "not_found" }, 404);
  const d: Row = s.published?.data || {}, l = lang(b.lang || s.published?.lang);
  if (d.chat_on === false) return json({ error: "off" }, 400);
  const msgs = (Array.isArray(b.messages) ? b.messages : []).slice(-8).map((m: Row) => ({ role: m?.role === "assistant" ? "assistant" : "user", content: scrub(String(m?.content || "").slice(0, 600)) })).filter((m: Row) => m.content.trim());
  if (!msgs.length || msgs[msgs.length - 1].role !== "user") return json({ error: "invalid" }, 400);
  const ih = await ipHash(req), hora = new Date(Date.now() - 3600e3).toISOString(), dia = new Date(Date.now() - 864e5).toISOString();
  if (await count(s.id, "chat", hora, ih) >= 30 || await count(s.id, "chat", dia) >= 400) return json({ reply: OFF[l], limited: true });
  await db.from("site_events").insert({ site_id: s.id, kind: "chat", ip_hash: ih });
  if (!hubOn()) return json({ reply: OFF[l] });
  // tudo o que a IA sabe do negócio é o que está publicado no site
  const info = [`Business name: ${d.name || s.companies?.legal_name || ""}`, d.tagline ? `Tagline: ${d.tagline}` : "", d.about ? `About: ${d.about}` : "", d.area ? `Service area: ${d.area}` : "", d.hours ? `Hours: ${d.hours}` : "", d.address ? `Address: ${d.address}` : "", d.phone ? `Phone: ${d.phone}` : "", d.email ? `E-mail: ${d.email}` : "", d.license ? `License: ${d.license}` : "",
    (d.services || []).length ? "Services:\n" + (d.services as Row[]).slice(0, 9).map((x) => `- ${x.t}: ${x.d || ""}`).join("\n") : "",
    (d.listings || []).length ? "Listings:\n" + (d.listings as Row[]).slice(0, 30).map((x) => `- ${x.title} | ${x.kind === "rent" ? "for rent" : "for sale"} | ${x.price ? "$" + x.price : "price on request"} | ${x.beds || "?"} bd, ${x.baths || "?"} ba | ${x.address || ""}`).join("\n") : ""].filter(Boolean).join("\n").slice(0, 6000);
  const fala = msgs.map((m: Row) => `${m.role === "assistant" ? "Assistant" : "Visitor"}: ${m.content}`).join("\n");
  const r = await hubExecute({ agent: "client-site-chat", userId: `site-visitor:${ih}`, idempotencyKey: `endeavor-csite-${s.id}-${crypto.randomUUID()}`, task: "client_site_chat", maxOutputTokens: 350,
    metadata: { channel: "client_site_chat", language: l, site: s.slug }, meter: { agent: "client-site-chat", client_id: s.client_id, company_id: s.company_id },
    input: `[Business information: the ONLY source you may use]\n${info}\n[/Business information]\n\nReply language: ${l === "pt" ? "Brazilian Portuguese" : l === "es" ? "Spanish" : "English"} (or the visitor's language if different).\n\nConversation so far:\n${fala}\n\nWrite the assistant's next reply.` });
  if (r.kind !== "ok" || !r.output) { if (r.kind === "error" || r.kind === "limit") console.error("client site chat", r); return json({ reply: OFF[l] }); }
  return json({ reply: r.output.replace(/\s*\[\[[A-Z]+\]\]\s*/g, " ").trim().slice(0, 1500) });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  try {
    let b: Row = {}; try { b = JSON.parse((await req.text()) || "{}"); } catch { b = {}; }
    if (b.action === "lead") return await lead(b, req);
    if (b.action === "chat") return await chat(b, req);
    return json({ error: "bad_action" }, 400);
  } catch (e) { console.error("sites", e); return json({ error: "server" }, 500); }
});
