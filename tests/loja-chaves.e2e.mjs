// Chave de venda: cartões do site seguem a loja; Admin › Add-ons liga e desliga.  node tests/loja-chaves.e2e.mjs [http://localhost:8113] [pasta-capturas]
import { createRequire } from "node:module"; const require = createRequire(import.meta.url); const { chromium } = require("playwright");
const B = process.argv[2] || "http://localhost:8113"; let falhas = 0; const ok = (c, m) => { console.log((c ? "✓ " : "✗ ") + m); if (!c) falhas++; };
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1366, height: 900 } }); p.on("pageerror", (e) => { console.log("pageerror", e.message); falhas++; }); p.on("dialog", (d) => d.accept());
// 1. site: cartões seguem a loja
let loja = [{ code: "crm", price_cents: 2900, setup_cents: 0, interval: "month", status: "coming_soon" }, { code: "agenda", price_cents: 1900, setup_cents: 0, interval: "month", status: "active" }, { code: "bookkeeping", price_cents: 19900, setup_cents: 0, interval: "month", status: "hidden" }];
await p.route("**/rest/v1/store_products**", (r) => r.fulfill({ json: loja }));
await p.goto(B + "/index.html?lang=pt"); await p.waitForTimeout(1200);
const s = await p.evaluate(() => Object.fromEntries(["crm", "agenda", "esign", "bookkeeping"].map((c) => { const k = document.querySelector('.shop-card[data-product="' + c + '"]'); return [c, { hidden: k.hidden, vis: [...k.querySelectorAll("a,span.btn,.shop-card__badge")].filter((x) => !x.hidden && x.offsetParent).map((x) => x.textContent.trim()) }]; })));
ok(s.crm.vis.join("|") === "Em breve|Em breve|Entrar na lista de espera" && s.agenda.vis.join("|") === "Contratar agora" && s.bookkeeping.hidden && s.esign.vis[0] === "Em breve", "site: Em breve sem botão de compra, À venda com Contratar agora, Escondido some; sem resposta da loja fica Em breve " + JSON.stringify(s.crm.vis));
// 2. admin › Add-ons: chave por serviço
const HTML = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><link rel="stylesheet" href="${B}/styles.css"><link rel="stylesheet" href="${B}/portal.css"></head><body><main id="v" style="padding:2rem"></main>
<script>window.ERoute = { get: function () { return "#/addons"; } };</script><script src="${B}/store-catalog.js"></script><script src="${B}/admin-addons.js"></script><script>
window.__upd = []; var P = [{ code: "crm", kind: "tool", status: "coming_soon", price_cents: 2900, interval: "month" }, { code: "agenda", kind: "tool", status: "active", price_cents: 1900, interval: "month" }, { code: "sitebuilder", kind: "tool", status: "hidden", price_cents: 0, interval: "month" }, { code: "registered_agent", kind: "tool", status: "active", price_cents: 14900, interval: "year" }, { code: "pkg_essencial", kind: "package", status: "active", price_cents: 5900, interval: "month" }];
function Q(t) { var o = { select: function () { return o; }, order: function () { return o; }, limit: function () { return o; }, eq: function (k, v) { o._v = v; return o; }, update: function (u) { o._u = u; return o; }, then: function (r) { if (o._u) window.__upd.push([t, o._u, o._v]); return Promise.resolve({ data: t === "store_products" ? P : [], error: null }).then(r); } }; return o; }
var ctx = { sb: { from: Q, rpc: function () { return Promise.resolve({ data: [{ product_code: "crm", clientes: 2 }] }); }, auth: { getSession: function () { return Promise.resolve({ data: { session: { access_token: "t" } } }); } } }, q: function (x) { return Promise.resolve(x).then(function (r) { return r.data; }); },
  CFG: { functionsUrl: "https://fx.test/functions/v1", supabaseKey: "k" }, esc: function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; }); }, fmtDT: function (d) { return String(d); } };
window.go = function () { var m = window.EAddonsAdmin; return m.render(document.getElementById("v"), ctx); };
</script></body></html>`;
await p.route("https://fx.test/**", (r) => r.fulfill({ json: { ai: true, github: true, hook: true, workflow: true, falta: [], gasto_mes: 1, limites: { tarefa: 5, mes: 50 }, situacao: { pct: 2 } } }));
await p.route(B + "/h2.html", (r) => r.fulfill({ contentType: "text/html; charset=utf-8", body: HTML }));
await p.goto(B + "/h2.html"); await p.evaluate(() => window.go()); await p.waitForSelector("#ad-loja");
const a = await p.evaluate(() => ({ linhas: [...document.querySelectorAll("#ad-loja tbody tr")].map((t) => t.textContent.replace(/\s+/g, " ").slice(0, 60)), crm: document.querySelector('[data-venda="crm"]').checked, ag: document.querySelector('[data-venda="agenda"]').checked, sb: !!document.querySelector('[data-venda="sitebuilder"]'), ra: !!document.querySelector('[data-venda="registered_agent"]') }));
ok(a.linhas.length === 6 && !a.crm && a.ag && !a.sb && !a.ra, "Add-ons: uma chave por serviço (ligada = À venda, desligada = Em breve); Registered Agent e pacotes ficam fora; escondido sem chave " + JSON.stringify(a.linhas));
await p.check('[data-venda="crm"]'); await p.waitForFunction(() => window.__upd.some((x) => x[1].status === "active" && x[2] === "crm"));
await p.uncheck('[data-venda="agenda"]'); await p.waitForFunction(() => window.__upd.some((x) => x[1].status === "coming_soon" && x[2] === "agenda"));
ok((await p.textContent("#ad-m")).includes("em breve") && (await p.textContent('[data-venda="agenda"] + span')) === "Em breve", "ligar pede confirmação e grava À venda; desligar grava Em breve");
await p.screenshot({ path: (process.argv[3] || ".") + "/admin-addons-chaves.png" });
await b.close(); console.log(falhas ? falhas + " falha(s)" : "tudo certo");
