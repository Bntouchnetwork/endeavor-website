// Admin › Hub AI: cadastro do motor (provedores, modelos, agentes, empresas conectadas, chaves, limites). API do HUB simulada.
//   1. python3 tests/serve.py 8113   2. node tests/hub.e2e.mjs [http://localhost:8113] [pasta-capturas]
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const B = process.argv[2] || "http://localhost:8113", OUT = process.argv[3] || ".";
let falhas = 0; const ok = (c, m) => { console.log((c ? "✓ " : "✗ ") + m); if (!c) falhas++; };
const HUB = "https://hub.test/hub";
const D = {
  providers: [{ id: "PRV1", name: "Anthropic", provider_type: "anthropic", status: "connected", has_api_key: true, api_key_last4: "abcd", models: [{}, {}], usage_mtd: { requests: 120, estimated_cost: 3.5 }, endpoint: "", default_model: "claude-x" }, { id: "PRV2", name: "OpenAI", provider_type: "openai", status: "ready_to_connect", has_api_key: false, models: [], usage_mtd: { requests: 0, estimated_cost: 0 } }],
  models: [{ id: "MDL1", model_name: "claude-x", display_name: "Claude X", provider_name: "Anthropic", capability_score: 9, speed_score: 6, is_active: true, current_price: { input_per_mtok: 3, output_per_mtok: 15 } }],
  platforms: [{ id: "PLT1", name: "Endeavor Business Solutions", company_name: "Endeavor", company_id: "CMP1" }, { id: "PLT2", name: "GlobalNet LOS", company_name: "GlobalNet", company_id: "CMP2" }],
  agents: Array.from({ length: 48 }, (_, i) => ({ id: "AGT" + i, name: i === 0 ? "Atendimento do site" : "Agente " + i, slug: "agente-" + i, platform_id: i % 2 ? "PLT2" : "PLT1", platform_name: i % 2 ? "GlobalNet LOS" : "Endeavor Business Solutions", models: i === 0 ? [{ model_name: "claude-x" }] : [], model_ids: i === 0 ? ["MDL1"] : [], routing_strategy: null, routable_models: 1, status: "active", description: "", system_prompt: "Você atende clientes.", temperature: 0.3, max_output_tokens: 1024 })),
  companies: [{ id: "CMP1", name: "Endeavor", email: "a@endeavor.test", status: "active", platforms: [{ name: "Endeavor Business Solutions" }], mtd_requests: 120, mtd_billable: 4.55, active_keys: 1 }, { id: "CMP2", name: "GlobalNet", status: "suspended", platforms: [{ name: "GlobalNet LOS" }], mtd_requests: 0, mtd_billable: 0, active_keys: 0 }],
  keys: [{ id: "KEY1", name: "Produção", company_name: "Endeavor", platform_name: "Endeavor Business Solutions", prefix: "hub_live_abc123", status: "active", rate_limit_per_minute: 60, monthly_spend_limit: null }, { id: "KEY0", name: "Antiga", company_name: "Endeavor", platform_name: "Endeavor Business Solutions", prefix: "hub_live_old000", status: "rotated", rate_limit_per_minute: 60 }],
  budgets: [{ id: "BGT1", company_id: "CMP1", company_name: "Endeavor", platform_id: null, monthly_budget: 300, daily_limit: null, hard_limit: 500, mtd_spend: "4.55", today_spend: "0.20", auto_suspend: true, measure: "billable", alert_thresholds: [50, 80, 100] }],
};
const HTML = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><link rel="stylesheet" href="${B}/styles.css"><link rel="stylesheet" href="${B}/portal.css"></head><body class="portal"><main id="v" style="padding:1.5rem 2rem"></main><div class="overlay" id="overlay" hidden></div>
<script>window.__h = location.hash || "#/hubai"; window.ERoute = { get: function () { return window.__h; }, set: function (h) { window.__h = h; }, go: function (h) { window.__h = h; return window.go(); } };</script><script src="${B}/admin-hub.js"></script><script src="${B}/admin-projects.js"></script><script>
var ov = document.getElementById("overlay");
var USO = []; for (var i = 0; i < 30; i++) USO.push({ agent: "agente-" + i, cost_usd: (30 - i) / 10, input_tokens: 1000 + i, output_tokens: 200, company_id: i % 4 ? "c" + (i % 4) : null, companies: i % 4 ? { legal_name: "Empresa " + (i % 4) } : null, project_id: null });
function Q(t) { var o = { select: function () { return o; }, gte: function () { return o; }, lt: function () { return o; }, order: function () { return o; }, limit: function () { return o; }, eq: function () { return o; }, update: function (v) { window.__lim = v; return o; }, then: function (r) { return Promise.resolve({ data: t === "ai_usage" ? USO : [], error: null }).then(r); } }; return o; }
var ctx = { sb: { from: Q, auth: { getSession: function () { return Promise.resolve({ data: { session: { access_token: "tok.endeavor.admin" } } }); } } }, q: function (x) { return Promise.resolve(x).then(function (r) { return r.data; }); },
  CFG: { hubUrl: "${HUB}", functionsUrl: "https://fx.test/functions/v1", supabaseKey: "k" }, esc: function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; }); },
  msg: function (el, t, k) { el.hidden = false; el.style.display = "block"; el.className = "portal-alert portal-alert--" + (k || "info"); el.textContent = t; }, errText: function (e) { return e.message; }, $: function (s) { return document.querySelector(s); },
  route: function () { return window.go(); }, openOverlay: function (h) { ov.innerHTML = '<div class="drawer" role="dialog">' + h + '</div>'; ov.hidden = false; return ov; }, closeOverlay: function () { ov.hidden = true; ov.innerHTML = ""; } };
window.go = function (h) { if (h) window.__h = h; return AdminProjects.hub(document.getElementById("v"), ctx); };
</script></body></html>`;
const browser = await chromium.launch(); const p = await (await browser.newContext({ viewport: { width: 1366, height: 800 } })).newPage(); const ped = [];
p.on("pageerror", (e) => { console.log("pageerror", e.message); falhas++; }); p.on("dialog", (d) => d.accept());
await p.route(HUB + "/**", (r) => { const q = r.request(), u = new URL(q.url()), path = u.pathname.replace("/hub", ""), m = q.method(); let b = {}; try { b = JSON.parse(q.postData() || "{}"); } catch (e) { /* */ }
  ped.push({ m, path, b, idp: q.headers()["x-hub-idp"], auth: q.headers()["authorization"] });
  const H = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
  if (m === "OPTIONS") return r.fulfill({ status: 204, headers: H });
  const j = (x, s = 200) => r.fulfill({ status: s, headers: H, json: x });
  if (globalThis.__nega) return j({ detail: "Not authenticated" }, 401);
  if (path.endsWith("/settings")) { if (m === "PUT") globalThis.__ocultas = b.hidden_api_key_ids; return j({ general: { hidden_api_key_ids: globalThis.__ocultas || [] } }); }
  if (m === "GET") { if (path.endsWith("/providers")) return j({ providers: D.providers, provider_types: ["anthropic", "openai", "google"] }); if (path.endsWith("/api-keys")) return j({ keys: D.keys, scopes: [] }); return j(D[path.split("/").pop()] || []); }
  if (path.endsWith("/test")) return j({ ok: true, message: "3 modelos disponíveis", status: "connected" });
  if (path.endsWith("/api-keys") || path.endsWith("/rotate")) return j({ key: D.keys[0], secret: "hub_live_SEGREDO_DE_TESTE_123456" });
  if (m === "POST" && path.endsWith("/agents") && b.slug === "repetido") return j({ detail: "Agent slug already exists on this platform" }, 409);
  return j({ ok: true, id: "X1" });
});
await p.route(B + "/hub.html", (r) => r.fulfill({ contentType: "text/html; charset=utf-8", body: HTML }));
const semRolar = () => p.evaluate(() => document.scrollingElement.scrollHeight <= innerHeight + 1);
const ult = (m, fim) => ped.filter((x) => x.m === m && x.path.endsWith(fim)).pop();
const abre = async (aba) => { await p.evaluate((h) => window.go(h), "#/hubai?aba=" + aba); await p.waitForSelector(".hb-card tbody"); await p.waitForTimeout(150); };
await p.goto(B + "/hub.html"); await p.evaluate(() => window.go("#/hubai")); await p.waitForSelector(".subtabs");
ok((await p.textContent(".subtabs")) === "ConsumoProvedoresModelosAgentesEmpresas conectadasChaves de acessoLimites" && (await p.textContent(".subtabs [aria-current]")) === "Consumo", "Hub AI: abas Consumo, Provedores, Modelos, Agentes, Empresas conectadas, Chaves de acesso e Limites");

// Consumo: tela fixa, uma visão por vez, lista em páginas
await p.waitForSelector(".hb-card tbody tr");
let cs = await p.evaluate(() => ({ linhas: document.querySelectorAll(".hb-tab tbody tr").length, pg: document.querySelector("[data-pg]").textContent, ver: [...document.querySelectorAll("#hb-v option")].map((o) => o.textContent).join("|"), kpi: document.querySelectorAll(".hb-kpis > *").length, secoes: document.querySelectorAll("#v section").length }));
ok(cs.linhas < 30 && /1\/\d/.test(cs.pg) && cs.ver === "Por agente|Por empresa|Por projeto|Limites e preços" && cs.kpi === 4 && cs.secoes === 1 && await semRolar(), "Consumo: sem rolagem; uma visão por vez (agente, empresa, projeto, limites) e 30 agentes em páginas (" + cs.linhas + " por página)");
await p.screenshot({ path: OUT + "/hub-consumo.png" });
await p.setViewportSize({ width: 1366, height: 640 }); await p.evaluate(() => window.go()); await p.waitForSelector(".hb-card tbody tr"); await p.waitForTimeout(150);
ok(await semRolar() && await p.locator(".hb-tab tbody tr").count() >= 2, "Consumo em tela de notebook (640 px de altura): continua sem rolagem");
await p.selectOption("#hb-v", "empresa"); await p.waitForFunction(() => document.querySelector(".hb-tab").textContent.includes("Endeavor (interno)"));
ok(await p.evaluate(() => window.__h.includes("ver=empresa")) && await semRolar(), "Consumo: Ver › Por empresa");
await p.selectOption("#hb-v", "limites"); await p.waitForSelector("#lm");
ok(await semRolar() && await p.locator("#lm input").count() === 6, "Consumo: Limites e preços cabe na tela, com os 6 campos");
await p.fill("#lm-c", "500"); await p.click('button[form="lm"]'); await p.waitForFunction(() => document.querySelector("#lm-m").textContent === "Salvo.");
ok(await p.evaluate(() => window.__lim.monthly_cap_usd === 500 && window.__lim.alert_pct === 80), "Consumo: salvar os limites continua funcionando");
await p.setViewportSize({ width: 1366, height: 800 });
await abre("provedores");
let t = await p.textContent(".hb-tab");
ok(t.includes("Anthropic") && t.includes("•••• abcd") && t.includes("sem chave") && t.includes("Falta testar") && ped.every((x) => x.idp === "endeavor" && x.auth === "Bearer tok.endeavor.admin") && await semRolar(), "Provedores: lista com situação e só os 4 últimos dígitos da chave; fala com o motor com a sessão do admin da Endeavor");
await p.click('[data-testa="PRV1"]'); await p.waitForFunction(() => document.querySelector("#hb-m").textContent.includes("Conexão certa"));
ok(!!ult("POST", "/providers/PRV1/test"), "Provedores: Testar conexão");
await p.waitForSelector('[data-edita="PRV2"]'); await p.waitForTimeout(1100); await p.click('[data-edita="PRV2"]'); await p.waitForSelector("#hp-k");
ok(await p.evaluate(() => document.querySelector("#hp-k").type === "password" && document.querySelector("#hp-k").value === ""), "Provedores: a chave entra num campo de senha e nunca vem preenchida");
await p.fill("#hp-k", "sk-teste-000000001234"); await p.screenshot({ path: OUT + "/hub-provedor.png" }); await p.click("#overlay button[type=submit]"); await p.waitForFunction(() => document.querySelector("#overlay").hidden);
let u = ult("PATCH", "/providers/PRV2"); ok(u && u.b.api_key === "sk-teste-000000001234" && u.b.name === "OpenAI" && u.b.status === undefined, "Provedores: salvar manda a chave nova para o cofre do motor");
await p.click("#hb-novo"); await p.waitForSelector("#hp-t"); await p.fill("#hp-n", "Google"); await p.selectOption("#hp-t", "google"); await p.click("#overlay button[type=submit]"); await p.waitForFunction(() => document.querySelector("#overlay").hidden);
u = ult("POST", "/providers"); ok(u && u.b.provider_type === "google" && u.b.name === "Google" && !("api_key" in u.b), "Provedores: novo provedor");

await abre("modelos"); t = await p.textContent(".hb-tab");
ok(t.includes("Claude X") && t.includes("US$ 3.00") && t.includes("US$ 15.00"), "Modelos: nota e preço por milhão de tokens");
await p.click('[data-edita="MDL1"]'); await p.waitForSelector("#hm-c"); await p.fill("#hm-o", "18"); await p.uncheck("#hm-a"); await p.click("#overlay button[type=submit]"); await p.waitForFunction(() => document.querySelector("#overlay").hidden);
u = ult("PATCH", "/models/MDL1"); ok(u && u.b.output_per_mtok === 18 && u.b.input_per_mtok === 3 && u.b.is_active === false && u.b.capability_score === 9, "Modelos: editar preço, nota e ligar/desligar");

await abre("agentes");
const ag = await p.evaluate(() => ({ linhas: document.querySelectorAll(".hb-tab tbody tr").length, pg: document.querySelector("[data-pg]").textContent, n: document.querySelector("#ha-n").textContent }));
ok(ag.linhas < 48 && /1\/\d/.test(ag.pg) && ag.n === "48 de 48" && await semRolar(), "Agentes: os 48 em páginas com flechas, sem rolagem (" + ag.linhas + " por página, " + ag.pg + ")");
await p.selectOption("#ha-p", "PLT2"); ok((await p.textContent("#ha-n")) === "24 de 48", "Agentes: filtro por plataforma");
await p.selectOption("#ha-p", ""); await p.fill("#ha-q", "atendimento"); ok(await p.locator(".hb-tab tbody tr").count() === 1, "Agentes: busca");
await p.click('[data-edita="AGT0"]'); await p.waitForSelector("#hg-sp");
ok(await p.inputValue("#hg-sp") === "Você atende clientes." && await p.isChecked('input[name="hg-m"][value="MDL1"]'), "Agentes: a gaveta traz as instruções e os modelos marcados");
await p.fill("#hg-sp", "Você atende clientes da Endeavor."); await p.selectOption("#hg-r", "cost"); await p.screenshot({ path: OUT + "/hub-agente.png" }); await p.click("#overlay button[type=submit]"); await p.waitForFunction(() => document.querySelector("#overlay").hidden);
u = ult("PATCH", "/agents/AGT0"); ok(u && u.b.system_prompt === "Você atende clientes da Endeavor." && u.b.routing_strategy === "cost" && u.b.model_ids.join() === "MDL1" && u.b.status === "active", "Agentes: salvar instruções, modelos e escolha do modelo");
await p.click("#hb-novo"); await p.waitForSelector("#hg-s"); await p.fill("#hg-n", "Novo"); await p.fill("#hg-s", "repetido"); await p.click("#overlay button[type=submit]"); await p.waitForFunction(() => document.querySelector("#hb-fm").textContent.length > 3);
ok((await p.textContent("#hb-fm")).includes("slug already exists") && !(await p.evaluate(() => document.querySelector("#overlay").hidden)), "Agentes: erro do motor aparece na gaveta, sem fechar");
await p.evaluate(() => ctx.closeOverlay());

await abre("empresas"); t = await p.textContent(".hb-tab");
ok(t.includes("GlobalNet") && t.includes("Suspenso") && t.includes("US$ 4.55"), "Empresas conectadas: plataformas, situação, consumo e chaves de cada uma");
await p.click('[data-edita="CMP2"]'); await p.waitForSelector("#he-s"); await p.selectOption("#he-s", "active"); await p.click("#overlay button[type=submit]"); await p.waitForFunction(() => document.querySelector("#overlay").hidden);
u = ult("PATCH", "/companies/CMP2"); ok(u && u.b.status === "active", "Empresas: liberar (ou suspender) o acesso de uma empresa");
await p.click('[data-edita="CMP1"]'); await p.waitForSelector("#he-off"); await p.click("#he-off"); await p.waitForFunction(() => document.querySelector("#overlay").hidden);
ok(!!ult("POST", "/companies/CMP1/deactivate"), "Empresas: desativar pede confirmação e revoga as chaves");
await p.click('[data-plat="CMP1"]'); await p.waitForSelector("#hl-n"); await p.fill("#hl-n", "Endeavor Banking"); await p.click("#overlay button[type=submit]"); await p.waitForFunction(() => document.querySelector("#overlay").hidden);
u = ult("POST", "/platforms"); ok(u && u.b.company_id === "CMP1" && u.b.name === "Endeavor Banking", "Empresas: nova plataforma da empresa");

await abre("chaves"); t = await p.textContent(".hb-tab");
ok(t.includes("hub_live_abc123…") && t.includes("Trocada") && await p.locator('[data-troca="KEY0"]').count() === 0, "Chaves: só o começo da chave aparece; chave trocada não tem ações");
// ocultar chave que já não vale (nada é apagado)
ok(await p.locator('[data-oculta="KEY1"]').count() === 0 && (await p.textContent('[data-oculta="KEY0"]')) === "Ocultar" && await p.locator("#hb-ocultas").count() === 0, "Chaves: Ocultar só nas que já não valem; a ativa não tem o botão");
await p.click('[data-oculta="KEY0"]'); await p.waitForSelector("#hb-ocultas");
u = ult("PUT", "/settings"); ok(u && u.b.hidden_api_key_ids.join() === "KEY0" && !(await p.textContent(".hb-tab")).includes("Antiga") && (await p.textContent("#hb-ocultas")) === "Mostrar ocultas (1)", "Chaves: Ocultar tira a chave da lista e guarda só o id no motor");
await p.evaluate(() => window.go("#/hubai?aba=chaves&ocultas=1")); await p.waitForSelector('[data-oculta="KEY0"]');
ok((await p.textContent(".hb-tab")).includes("Antiga") && (await p.textContent('[data-oculta="KEY0"]')) === "Mostrar" && (await p.textContent("#hb-ocultas")) === "Esconder ocultas", "Chaves: Mostrar ocultas traz a chave de volta, marcada como oculta");
await p.screenshot({ path: OUT + "/hub-chaves-ocultas.png" });
await p.click('[data-oculta="KEY0"]'); await p.waitForFunction(() => !document.querySelector("#hb-ocultas") && !!document.querySelector('[data-oculta="KEY0"]'));
u = ult("PUT", "/settings"); ok(u.b.hidden_api_key_ids.length === 0 && (await p.textContent('[data-oculta="KEY0"]')) === "Ocultar", "Chaves: Mostrar devolve a chave para a lista normal");
await p.click("#hb-novo"); await p.waitForSelector("#hk-n"); await p.selectOption("#hk-p", "PLT2"); await p.fill("#hk-n", "Produção LOS"); await p.fill("#hk-g", "50"); await p.click("#overlay button[type=submit]"); await p.waitForSelector("#hk-seg");
u = ult("POST", "/api-keys"); ok(u && u.b.platform_id === "PLT2" && u.b.name === "Produção LOS" && u.b.monthly_spend_limit === 50 && (await p.inputValue("#hk-seg")) === "hub_live_SEGREDO_DE_TESTE_123456", "Chaves: nova chave mostra o segredo uma vez, com o botão Copiar");
await p.screenshot({ path: OUT + "/hub-chave.png" }); await p.click("#hk-ok"); await p.waitForSelector(".hb-card tbody tr");
ok(!(await p.content()).includes("SEGREDO_DE_TESTE"), "Chaves: depois de fechar, o segredo não fica em lugar nenhum da tela");
await p.click('[data-troca="KEY1"]'); await p.waitForSelector("#hk-seg"); ok(!!ult("POST", "/api-keys/KEY1/rotate"), "Chaves: Trocar pede confirmação e mostra a chave nova"); await p.click("#hk-ok"); await p.waitForSelector(".hb-card tbody tr");
await p.click('[data-revoga="KEY1"]'); await p.waitForTimeout(300); ok(!!ult("POST", "/api-keys/KEY1/revoke"), "Chaves: Revogar pede confirmação");

await abre("limites"); t = await p.textContent(".hb-tab");
ok(t.includes("US$ 300.00") && t.includes("US$ 500.00") && t.includes("US$ 4.55") && t.includes("Suspende sozinho") && await semRolar(), "Limites: orçamento, limite rígido e gasto de cada empresa");
await p.click('[data-edita="BGT1"]'); await p.waitForSelector("#hl-h"); await p.fill("#hl-h", "800"); await p.fill("#hl-d", ""); await p.click("#overlay button[type=submit]"); await p.waitForFunction(() => document.querySelector("#overlay").hidden);
u = ult("PUT", "/budgets"); ok(u && u.b.company_id === "CMP1" && u.b.hard_limit === 800 && u.b.daily_limit === null && u.b.monthly_budget === 300 && u.b.alert_thresholds.join() === "50,80,100" && u.b.auto_suspend === true, "Limites: salvar manda os tetos (vazio = sem teto)");
await p.screenshot({ path: OUT + "/hub-limites.png" });

globalThis.__nega = true; await p.evaluate(() => window.go("#/hubai?aba=provedores")); await p.waitForSelector(".portal-alert--error");
ok((await p.textContent(".portal-alert--error")).includes("não reconheceu a sua sessão") && (await p.textContent(".subtabs")).includes("Provedores"), "Sem sessão de admin válida: a tela explica e mantém as abas");
await browser.close(); console.log(falhas ? falhas + " falha(s)" : "tudo certo"); process.exit(falhas ? 1 : 0);
