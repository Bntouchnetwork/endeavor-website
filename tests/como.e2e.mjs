// Admin › "Entrar como cliente / parceiro": portal em modo de visualização, somente leitura. Supabase simulado.
//   1. python3 -m http.server 8113   2. node tests/como.e2e.mjs [http://localhost:8113] [pasta-capturas]
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const BASE = process.argv[2] || "http://localhost:8113", OUT = process.argv[3] || ".";
let falhas = 0; const ok = (c, n) => { console.log((c ? "✓ " : "✗ ") + n); if (!c) falhas++; };
const CID = "11111111-2222-4333-8444-555555555555", PID = "99999999-2222-4333-8444-555555555555";
const DADOS = { clients: [{ id: CID, name: "ACME LLC", primary_email: "dono@acme.com", status: "active", portal_kind: "full", language: "pt" }],
  client_users: [{ id: "cu1", client_id: CID, user_id: "dono", email: "dono@acme.com", name: "Dono ACME", role: "owner", status: "active" }],
  companies: [{ id: "co1", client_id: CID, legal_name: "ACME LLC", status: "active", stage: "approved", created_at: "2026-01-01" }],
  partners: [{ id: PID, name: "Parceira Teste", company: "Imobiliária Teste", email: "p@teste.com", status: "active", program_status: "approved", commission_pct: 10 }],
  client_services: [], invoices: [], company_documents: [], portal_doc_requests: [], compliance_items: [], tel_access: [], meet_access: [], wa_access: [], linkedin_accounts: [], store_products: [] };
const fakeSb = (admin) => `window.supabase = { createClient: function (u, k, o) { window.__opts = o; var D = ${JSON.stringify(DADOS)};
  function Q(t) { var f = {}, um = false; var o = new Proxy({}, { get: function (_, m) {
    if (m === 'then') return function (res) { var r = (D[t] || []).filter(function (x) { return Object.keys(f).every(function (k) { return !(k in x) || f[k].indexOf(x[k]) > -1; }); }); return Promise.resolve({ data: um ? (r[0] || null) : r, error: null, count: r.length }).then(res); };
    if (m === 'eq') return function (k, v) { f[k] = [v]; return o; }; if (m === 'in') return function (k, v) { f[k] = v; return o; };
    if (m === 'single' || m === 'maybeSingle') return function () { um = true; return o; };
    if (m === 'insert' || m === 'update' || m === 'upsert' || m === 'delete') return function () { (window.__escritas = window.__escritas || []).push(t + '.' + m); return o; };
    return function () { return o; }; } }); return o; }
  var sess = { access_token: "tok", user: { id: "admin1", email: "admin@endeavor.test" } };
  return { from: Q, rpc: function (n, a) { (window.__rpc = window.__rpc || []).push([n, a]); return Promise.resolve({ data: n === 'is_admin' ? ${admin} : n === 'client_is_member' ? false : [], error: null }); },
    auth: { getSession: function () { return Promise.resolve({ data: { session: sess } }); }, getUser: function () { return Promise.resolve({ data: { user: sess.user } }); }, onAuthStateChange: function () { return { data: { subscription: { unsubscribe: function () {} } } }; }, signOut: function () { window.__saiu = true; return Promise.resolve({}); },
      mfa: { getAuthenticatorAssuranceLevel: function () { return Promise.resolve({ data: { currentLevel: "aal2", nextLevel: "aal2" } }); }, listFactors: function () { return Promise.resolve({ data: { totp: [] } }); } } },
    storage: { from: function () { return { createSignedUrl: function () { return Promise.resolve({ data: { signedUrl: "#" } }); } }; } }, channel: function () { var c = { on: function () { return c; }, subscribe: function () { return c; } }; return c; }, removeChannel: function () {} }; } };`;
const browser = await chromium.launch();
async function abre(url, admin) {
  const p = await (await browser.newContext({ viewport: { width: 1366, height: 900 } })).newPage(); const rede = [];
  p.on("pageerror", (e) => { console.log("pageerror:", e.message); falhas++; });
  await p.route("**/supabase-js@*/**", (r) => r.fulfill({ contentType: "application/javascript", body: fakeSb(admin) }));
  await p.route("**/*.supabase.co/**", (r) => { rede.push(r.request().method() + " " + new URL(r.request().url()).pathname + " " + (r.request().postData() || "")); return r.fulfill({ json: r.request().url().includes("billing_summary") ? {} : { ok: true, catalog: [], companies: [], orders: [], services: [], store: [], states: [] } }); });
  await p.goto(BASE + url); return { p, rede };
}
/* ---------- cliente ---------- */
{
  const { p, rede } = await abre("/client.html?lang=pt&as=" + CID, true);
  await p.waitForSelector("#as-faixa");
  const v = await p.evaluate(() => ({ faixa: document.querySelector("#as-faixa").textContent, sair: document.querySelector("#btn-signout").textContent, menu: [...document.querySelectorAll(".console__nav a")].map((a) => a.textContent.trim()), opts: { chave: window.__opts.auth.storageKey || null, renova: window.__opts.auth.autoRefreshToken, trava: window.__opts.global.fetch === window.fetch }, rpc: (window.__rpc || []).map((x) => x[0]), aud: (window.__rpc || []).filter((x) => x[0] === "audit_event").map((x) => x[1]), guardado: localStorage.getItem("endeavor-client-id") }));
  ok(v.faixa === "Você está vendo como ACME LLC · somente leitura" && v.sair === "Sair da visualização", "Faixa: Você está vendo como [nome], somente leitura, com o botão de sair");
  ok(v.menu.some((m) => /Cobrança/.test(m)) && v.menu.some((m) => /Minhas empresas/.test(m)), "O portal abre como o titular vê (menu completo) " + v.menu.length + " itens");
  ok(v.opts.chave === null && v.opts.renova === false && v.opts.trava === true, "Usa a sessão do próprio admin (a do Admin), com a trava de somente leitura em todas as chamadas");
  ok(v.aud.length === 1 && v.aud[0].p_action === "portal.access" && v.aud[0].p_details.view_as === true && v.aud[0].p_details.client_id === CID, "A entrada fica registrada na auditoria, marcada como visualização do admin");
  ok(!v.rpc.includes("claim_invitations") && !v.rpc.includes("client_email_sync") && v.guardado === null, "Não aceita convites nem mexe em cadastro ou preferências do cliente");
  await p.screenshot({ path: OUT + "/entrar-como-cliente.png" });
  const U = await p.evaluate(() => window.ENDEAVOR_CFG.supabaseUrl), F = await p.evaluate(() => window.ENDEAVOR_CFG.functionsUrl);
  const tenta = (url, method, body) => p.evaluate(async ([u, m, b]) => { const r = await fetch(u, { method: m, body: b, headers: { "Content-Type": "application/json" } }); return r.status + ":" + (await r.text()).slice(0, 40); }, [url, method, body]);
  const antes = rede.length;
  const bloq = [await tenta(U + "/rest/v1/clients?id=eq.x", "PATCH", "{}"), await tenta(U + "/rest/v1/company_documents", "POST", "{}"), await tenta(U + "/rest/v1/clients?id=eq.x", "DELETE"), await tenta(U + "/rest/v1/rpc/site_save", "POST", "{}"), await tenta(U + "/rest/v1/rpc/client_update_profile", "POST", "{}"),
    await tenta(U + "/storage/v1/object/client-docs/a.pdf", "POST", "x"), await tenta(U + "/auth/v1/logout", "POST", "{}"), await tenta(U + "/auth/v1/user", "PUT", "{}"),
    await tenta(F + "/payments", "POST", JSON.stringify({ action: "store_checkout", product: "crm" })), await tenta(F + "/payments", "POST", JSON.stringify({ action: "store_cancel" })), await tenta(F + "/payments", "POST", JSON.stringify({ action: "invoice_pay" })),
    await tenta(F + "/regagent", "POST", JSON.stringify({ action: "order_create" })), await tenta(F + "/payments", "POST", JSON.stringify({ action: "upload" })), await tenta(F + "/sites", "POST", JSON.stringify({ action: "ai_build" })), await tenta(F + "/payments", "POST", "nao-e-json")];
  ok(bloq.every((x) => x.startsWith("403:") && x.includes("read_only")) && rede.length === antes, "Somente leitura: gravar no banco, enviar arquivo, sair, trocar senha, pagar, cancelar, pedir e usar a IA são recusados antes de sair do navegador (" + bloq.length + " tentativas, 0 na rede)");
  ok(await p.evaluate(() => document.querySelector("#as-faixa").classList.contains("as-pisca")), "A faixa pisca quando uma ação é recusada");
  const livre = [await tenta(U + "/rest/v1/clients?select=*", "GET"), await tenta(U + "/rest/v1/rpc/audit_event", "POST", "{}"), await tenta(U + "/storage/v1/object/sign/client-docs/a.pdf", "POST", "{}"), await tenta(U + "/auth/v1/token?grant_type=refresh_token", "POST", "{}"),
    await tenta(F + "/payments", "POST", JSON.stringify({ action: "billing_summary" })), await tenta(F + "/regagent", "POST", JSON.stringify({ action: "overview" }))];
  ok(livre.every((x) => x.startsWith("200:")) && rede.length === antes + livre.length, "Ler continua liberado: consultas, registro de auditoria, abrir documento, resumo de cobrança e de Registered Agent");
  await p.evaluate(() => { window.close = () => { window.__fechou = true; }; history.pushState = () => {}; });
  await p.evaluate(() => { const b = document.querySelector("#btn-signout"); const h = b.onclick; b.onclick = function () { try { Object.defineProperty(window, "__sairChamado", { value: true }); } catch (e) {} }; b.click(); b.onclick = h; });
  ok(!(await p.evaluate(() => window.__saiu)), "Sair da visualização não encerra a sessão do admin");
}
/* ---------- quem não é admin ---------- */
{
  const { p } = await abre("/client.html?lang=pt&as=" + CID, false);
  await p.waitForSelector(".auth"); const t = await p.textContent(".auth");
  ok(t.includes("Somente para o Admin") && !(await p.locator(".console__nav a").count()), "Quem não é admin (ou está sem o autenticador) não abre a visualização");
}
/* ---------- parceiro ---------- */
{
  const { p } = await abre("/partner.html?lang=pt&asp=" + PID, true);
  await p.waitForSelector("#as-faixa");
  const v = await p.evaluate(() => ({ faixa: document.querySelector("#as-faixa").textContent, aud: (window.__rpc || []).filter((x) => x[0] === "audit_event").map((x) => x[1]), claim: (window.__rpc || []).some((x) => x[0] === "claim_partner"), nav: document.querySelectorAll(".console__nav a").length }));
  ok(v.faixa.includes("Imobiliária Teste") && v.aud[0] && v.aud[0].p_details.partner_id === PID && !v.claim && v.nav > 0, "Parceiro: o portal do parceiro abre em visualização, com a faixa e o registro (" + v.nav + " itens no menu)");
  await p.screenshot({ path: OUT + "/entrar-como-parceiro.png" });
}
await browser.close();
console.log(falhas ? falhas + " falha(s)" : "tudo certo"); process.exit(falhas ? 1 : 0);
