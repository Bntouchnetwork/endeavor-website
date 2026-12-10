// Admin › Registered Agent com o Supabase e a função simulados (nenhuma chamada ao fornecedor).
//   1. python3 -m http.server 8113   2. node tests/regagent.e2e.mjs [http://localhost:8113] [pasta-capturas]
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const BASE = process.argv[2] || "http://localhost:8113", OUT = process.argv[3] || ".";
let falhas = 0; const ok = (c, m) => { console.log((c ? "✓ " : "✗ ") + m); if (!c) falhas++; };
const HTML = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><link rel="stylesheet" href="${BASE}/styles.css"><link rel="stylesheet" href="${BASE}/portal.css"></head><body><main class="console__content" id="v" style="padding:2rem"></main><div id="ov" hidden></div>
<script src="${BASE}/admin-regagent.js"></script><script>
var D = { ra_settings: [{ id: 1 }], companies: [{ id: "co1", legal_name: "ACME LLC", client_id: "c1", clients: { name: "Maria Silva" } }],
  ra_companies: [{ id: "00000000-0000-4000-8000-000000000001", name: "ACME LLC", home_state: "WY", entity_type: "LLC", company_id: "co1", address: "30 N Gould St, Ste 4521, Sheridan, WY 82801" }, { id: "00000000-0000-4000-8000-000000000002", name: "Beta Trading Inc", home_state: "FL", company_id: null, address: null }],
  ra_vendor_services: [{ ra_company_id: "00000000-0000-4000-8000-000000000001", kind: "Registered Agent", jurisdiction: "WY", status: "active", renewal_date: "2027-03-01", started_on: "2026-03-01" }],
  ra_catalog: [{ code: "ra_service", sort: 1, store_code: "registered_agent", wholesale_cents: 4900, retail_cents: 14900, billing: "year", states: [], description: {}, active: true, vendor_mode: "api" }, { code: "ra_change", sort: 3, store_code: null, wholesale_cents: 0, retail_cents: 0, billing: "once", states: [], description: {}, active: false, vendor_mode: "unknown" }, { code: "formation_essencial", sort: 4, store_code: "pkg_essencial", wholesale_cents: 30000, retail_cents: 0, billing: "month", states: [], description: {}, active: false, vendor_mode: "manual" }],
  store_products: [{ code: "registered_agent", price_cents: 14900, setup_cents: 0, interval: "year", status: "active" }, { code: "pkg_essencial", price_cents: 5900, setup_cents: 99900, interval: "month", status: "coming_soon" }],
  ra_orders: [{ id: "o1", created_at: new Date().toISOString(), clients: { name: "Maria Silva" }, company_id: "co1", service_code: "ra_service", state: "FL", kind: "new", status: "paid", price_cents: 14900, details: {} }],
  mail_items: [{ id: "00000000-0000-4000-8000-0000000000a1", title: "Annual Report Notice", created_at: new Date().toISOString(), category: "annual_report", priority: "high", status: "ready", ra_company_id: "00000000-0000-4000-8000-000000000001", company_id: "co1", path: "mail/a1.pdf", ai: { summary: { pt: "Aviso do relatório anual." } }, shred_status: "requested" },
    { id: "00000000-0000-4000-8000-0000000000a2", title: "Business letter", created_at: new Date().toISOString(), category: "business", priority: "normal", status: "ready", ra_company_id: "00000000-0000-4000-8000-000000000001", company_id: "co1", path: "mail/a2.pdf", forward_status: "requested", forward_note: "100 S Orange Ave" },
    { id: "00000000-0000-4000-8000-0000000000a3", title: "Summons", created_at: new Date().toISOString(), category: "sop", priority: "urgent", status: "unmatched", company_id: null, ra_company_id: null, path: "mail/a3.pdf" }],
  ra_api_log: [{ at: new Date().toISOString(), action: "test", method: "GET", path: "/account", status: 200, ms: 180, actor: "admin@x.com" }] };
window.__rpc = []; window.__upd = []; window.__st = { configured: false, status: "not_configured", write_enabled: false, auto_sync: true, ai_enabled: true, base_url: "https://api.corporatetools.com" };
function Q(t) { var o = { select: function () { return o; }, order: function () { return o; }, limit: function () { return o; }, eq: function () { return o; }, in: function () { return o; }, update: function (u) { window.__upd.push([t, u]); if (t === "ra_settings") Object.assign(window.__st, u); return o; }, then: function (r) { return Promise.resolve({ data: D[t] || [], error: null }).then(r); } }; return o; }
var X = { sb: { from: Q, rpc: function (n, a) { window.__rpc.push([n, Object.keys(a || {})]); if (n === "ra_set_keys") Object.assign(window.__st, { configured: true, status: "untested", key_hint: "…" + a.p_access.slice(-4) }); return Promise.resolve({ data: null, error: null }); }, auth: { getSession: function () { return Promise.resolve({ data: { session: { access_token: "t" } } }); } } },
  CFG: { functionsUrl: "https://fx.test/functions/v1", supabaseKey: "k" }, esc: function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; }); },
  msg: function (el, t, k) { if (el) { el.className = "portal-alert portal-alert--" + (k || "info") + " is-visible"; el.style.display = "block"; el.textContent = t || ""; } }, errText: function (e) { return e.message; }, fmtDT: function (d) { return new Date(d).toLocaleString("pt-BR"); },
  openOverlay: function (h) { var o = document.getElementById("ov"); o.hidden = false; o.innerHTML = h; return o; }, closeOverlay: function () { document.getElementById("ov").hidden = true; } };
window.go = function (aba) { location.hash = "#/regagent" + (aba ? "?aba=" + aba : ""); return EAdminRegAgent.view(document.getElementById("v"), X); };
</script></body></html>`;
const b = await chromium.launch(); const p = await (await b.newContext({ viewport: { width: 1366, height: 900 } })).newPage();
const chamadas = [];
await p.route("https://fx.test/**", (r) => { const j = JSON.parse(r.request().postData() || "{}"); chamadas.push(j);
  if (j.action === "status") return p.evaluate(() => window.__st).then((st) => r.fulfill({ json: { settings: st, ai: true, counts: { companies: 1, unlinked: 1, mail_unmatched: 1, mail_urgent: 1, orders_open: 1, forwards: 0 } } }));
  if (j.action === "test") return p.evaluate(() => { window.__st.status = "ok"; }).then(() => r.fulfill({ json: { ok: true, account: "Endeavor" } }));
  if (j.action === "order_send") return r.fulfill({ status: 400, json: { error: "writes_off" } });
  r.fulfill({ json: { ok: true, released: 1 } }); });
await p.route(BASE + "/harness.html", (r) => r.fulfill({ contentType: "text/html; charset=utf-8", body: HTML }));
p.on("pageerror", (e) => { console.log("pageerror:", e.message); falhas++; }); p.on("dialog", (d) => d.accept());
try {
  await p.goto(BASE + "/harness.html"); await p.evaluate(() => window.go("")); await p.waitForSelector("#ra-keys");
  const i0 = await p.evaluate(() => ({ tipos: [document.querySelector("#ra-ak").type, document.querySelector("#ra-sk").type], url: document.querySelector("#ra-url").value, teste: document.querySelector("#ra-test").disabled, sync: document.querySelector("#ra-sync").disabled, write: document.querySelector("#ra-write").checked, pill: document.querySelector("#ra-pill").textContent }));
  ok(i0.tipos.join() === "password,password" && i0.url === "https://api.corporatetools.com" && i0.teste && i0.sync && !i0.write && i0.pill.includes("não cadastradas"), "Integração: campos Access Key e Secret Key (ocultos), API Base URL; sem chaves, testar e sincronizar ficam desligados; envio ao fornecedor desligado");
  await p.screenshot({ path: OUT + "/admin-regagent.png" });
  await p.fill("#ra-ak", "AK-TESTE-1234"); await p.fill("#ra-sk", "SK-SEGREDO-9999"); await p.click('#ra-keys button[type="submit"]'); await p.waitForFunction(() => window.__rpc.some((x) => x[0] === "ra_set_keys"));
  await p.waitForFunction(() => !document.querySelector("#ra-test").disabled);
  const i1 = await p.evaluate(() => ({ html: document.body.innerHTML, ak: document.querySelector("#ra-ak").value, sk: document.querySelector("#ra-sk").value, msg: document.querySelector("#ra-m").textContent }));
  ok(!i1.html.includes("SK-SEGREDO") && !i1.html.includes("AK-TESTE-1234") && i1.ak === "" && i1.sk === "" && i1.html.includes("termina em …1234") && i1.msg.includes("cofre") && !chamadas.some((c) => JSON.stringify(c).includes("SEGREDO")), "salvar manda as chaves para o cofre; a tela não mostra nem guarda as chaves, só o final da Access Key");
  await p.click("#ra-test"); await p.waitForFunction(() => document.querySelector("#ra-pill").textContent.includes("Conectado"));
  ok((await p.textContent("#ra-m")).includes("Conexão confirmada") && chamadas.some((c) => c.action === "test"), "Testar conexão mostra o resultado e a situação passa a Conectado");
  await p.check("#ra-write"); await p.waitForFunction(() => window.__st.write_enabled === true); ok(true, "ligar o envio ao fornecedor pede confirmação e grava");
  await p.evaluate(() => { window.__st.write_enabled = false; return window.go("empresas"); }); await p.waitForSelector("#ra-cos");
  const R1 = "00000000-0000-4000-8000-000000000001", R2 = "00000000-0000-4000-8000-000000000002";
  const em = await p.evaluate(() => ({ th: [...document.querySelectorAll("#ra-cos th")].map((x) => x.textContent), l1: document.querySelector("#ra-cos tbody tr").textContent, sel1: !!document.querySelectorAll("#ra-cos tbody tr")[0].querySelector("select"), sel2: !!document.querySelectorAll("#ra-cos tbody tr")[1].querySelector("select"), soltas: document.querySelector("#ra-soltas").textContent, abas: document.querySelector(".subtabs").textContent }));
  ok(em.th.join("|") === "Empresa|Estado|Endereço no fornecedor (suite)|Serviço|Abertura|Renovação|Correspondência" && !em.sel1 && em.sel2 && em.l1.includes("ACME LLC") && !em.l1.includes("No fornecedor:"), "Empresas: colunas separadas; nome igual aparece só como nome, a caixa de seleção só na empresa sem ligação");
  ok(em.l1.includes("Ste 4521") && em.l1.includes("01/03/2026") && em.l1.includes("01/03/2027") && em.l1.includes("2 documentos") && em.l1.includes("2 pedido(s) do cliente"), "Empresas: suite, data de abertura, renovação, documentos e pedidos do cliente na linha");
  ok(em.soltas.includes("Summons") && !em.abas.includes("Correspondências"), "a aba Correspondências do módulo saiu; o que chega sem empresa fica no aviso do topo");
  await p.screenshot({ path: OUT + "/admin-regagent-empresas.png" });
  await p.selectOption('[data-lk="' + R2 + '"]', "co1"); await p.waitForFunction(() => document.querySelector("#ra-m").textContent.includes("Ligação salva"));
  ok(chamadas.some((c) => c.action === "link" && c.id === R2 && c.company_id === "co1"), "ligar à empresa da Endeavor libera as correspondências paradas");
  await p.click('[data-end="' + R2 + '"]'); await p.fill("#en-a", "30 N Gould St, Ste 7788, Sheridan, WY 82801"); await p.click('#ra-en button[type="submit"]'); await p.waitForFunction(() => window.__upd.some((x) => x[0] === "ra_companies" && x[1].address_by === "admin"));
  ok(true, "Informar a suite grava o endereço digitado pelo admin");
  ok(await p.locator("[data-exc]").count() === 2 && await p.locator("#ra-ocultas").count() === 0, "Empresas: botão Excluir em cada empresa");
  await p.click('[data-exc="' + R2 + '"]'); await p.waitForFunction(() => window.__upd.some((x) => x[0] === "ra_companies" && x[1].hidden_at && x[1].hidden_by === "admin")); await p.waitForFunction(() => document.querySelector("#ra-m").textContent.includes("excluída da lista"));
  ok((await p.textContent("#ra-m")).includes("excluída da lista") && !chamadas.some((c) => /cancel|delete/i.test(c.action || "")), "Excluir pede confirmação, só marca a empresa como fora da lista e não chama nada no fornecedor");
  await p.evaluate(() => { D.ra_companies[1].hidden_at = new Date().toISOString(); return window.go("empresas"); }); await p.waitForSelector("#ra-ocultas");
  ok(await p.locator("#ra-cos tbody tr").count() === 1 && (await p.textContent("#ra-ocultas")).includes("Beta Trading Inc") && await p.locator("[data-volta]").count() === 1, "a empresa excluída sai da lista e fica em Empresas excluídas, de onde pode voltar");
  await p.evaluate((id) => { location.hash = "#/regagent?aba=empresas&co=" + id; return EAdminRegAgent.view(document.getElementById("v"), X); }, R1); await p.waitForSelector("#ra-prev iframe");
  const dt = await p.evaluate(() => ({ aba: document.querySelector(".ra-subtabs").textContent, docs: document.querySelectorAll("#ra-docs li").length, lista: document.querySelector("#ra-docs").textContent, btn: [...document.querySelectorAll("#ra-prev .ra-prev__top button")].map((b) => b.textContent), pag: window.length }));
  ok(dt.aba.includes("Correspondências (2)") && dt.docs === 2 && dt.lista.includes("Marcada para shred") && dt.lista.includes("Encaminhar original") && dt.btn.join("|") === "Shred feito|Shred indisponível|Excluir", "empresa aberta: aba Correspondências, lista dos documentos e prévia na própria página com os botões (" + dt.btn.join(", ") + ")");
  await p.screenshot({ path: OUT + "/admin-regagent-correio.png" });
  await p.click("#ra-hide"); await p.waitForFunction(() => document.querySelector("#ra-m").textContent.includes("guardado")); ok((await p.textContent("#ra-m")).includes("continua guardado"), "Excluir tira a correspondência da caixa do cliente e mantém o arquivo");
  await p.click('[data-doc$="a2"]'); await p.waitForFunction(() => document.querySelector("#ra-prev").textContent.includes("Entrega pedida pelo cliente"));
  ok((await p.textContent("#ra-prev")).includes("100 S Orange Ave") && await p.locator('[data-fw="done"]').count() === 1, "pedido de envio do original mostra o endereço pedido e os botões para concluir");
  await p.evaluate(() => window.go("servicos")); await p.waitForSelector("#ra-cat");
  const linha = await p.textContent("#ra-cat tbody tr"); ok((await p.inputValue('[data-pp="ra_service"]')) === "149.00" && linha.includes("$100.00 (67%)") && await p.locator("#ra-cat tbody tr").count() === 3, "Serviços: custo wholesale, preço de venda e margem calculada (" + linha.replace(/\s+/g, " ").slice(0, 80) + ")");
  const pk = await p.evaluate(() => ({ l: document.querySelectorAll("#ra-cat tbody tr")[2].textContent, ra: document.querySelector('[data-a="ra_service"]').checked, es: document.querySelector('[data-a="formation_essencial"]').checked }));
  ok(pk.l.includes("Business Formation · Essencial") && (await p.inputValue('[data-ps="formation_essencial"]')) === "999.00" && (await p.inputValue('[data-pp="formation_essencial"]')) === "59.00" && pk.l.includes("$699.00 (70%)") && pk.ra && !pk.es && !(await p.textContent("#ra-cat")).includes("Holding"), "Serviços: pacote Essencial com abertura, mensalidade e margem; a caixa Ativo segue a loja (À venda marcado, Em breve desmarcado); Holding fora");
  await p.check('[data-a="formation_essencial"]'); await p.click('[data-sv="formation_essencial"]'); await p.waitForFunction(() => window.__upd.some((x) => x[0] === "ra_catalog" && x[1].active === true && x[1].wholesale_cents === 30000)); await p.waitForFunction(() => document.querySelector("#ra-m").textContent.includes("À venda"));
  ok(true, "marcar Ativo num serviço da loja pede confirmação e avisa que ficou À venda");
  await p.fill('[data-pp="ra_service"]', "179"); await p.selectOption('[data-pi="ra_service"]', "year"); await p.click('[data-sv="ra_service"]');
  await p.waitForFunction(() => window.__upd.some((x) => x[0] === "store_products" && x[1].price_cents === 17900)); await p.waitForFunction(() => document.querySelector("#ra-m").textContent.includes("Preço novo"));
  ok(true, "mudar o preço de um serviço da loja na tabela grava o preço da loja (o site e o portal leem de lá), com confirmação quando está à venda");
  await p.fill('[data-w="ra_service"]', "59"); await p.click('[data-sv="ra_service"]'); await p.waitForFunction(() => window.__upd.some((x) => x[0] === "ra_catalog" && x[1].wholesale_cents === 5900)); ok(true, "salvar grava o custo wholesale");
  await p.evaluate(() => window.go("pedidos")); await p.waitForSelector("#ra-ord");
  ok(await p.locator("[data-send]").isDisabled(), "Pedidos: Enviar ao fornecedor fica desligado enquanto as operações no fornecedor estão bloqueadas");
  await p.evaluate(() => window.go("atividade")); await p.waitForSelector("#ra-log"); ok((await p.textContent("#ra-log")).includes("GET /account"), "Atividade da API: lista as chamadas");
} catch (e) { console.log("erro:", e.message.slice(0, 400)); falhas++; }
await b.close(); console.log(falhas ? falhas + " falha(s)" : "tudo certo"); process.exit(falhas ? 1 : 0);
