// Site › "Ferramentas e serviços à la carte": os serviços à venda aparecem primeiro; os "Em breve" vêm depois. Catálogo simulado.
//   1. python3 tests/serve.py 8113   2. node tests/vitrine.e2e.mjs [http://localhost:8113] [pasta-capturas]
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const BASE = process.argv[2] || "http://localhost:8113", OUT = process.argv[3] || ".";
let falhas = 0; const ok = (c, n) => { console.log((c ? "✓ " : "✗ ") + n); if (!c) falhas++; };
const P = (code, status, kind = "tool") => ({ code, name: null, name_en: null, name_es: null, kind, price_cents: 4900, setup_cents: 0, interval: "month", status });
const b = await chromium.launch();
async function abre(ativos) {
  const p = await (await b.newContext({ viewport: { width: 1366, height: 900 } })).newPage();
  p.on("pageerror", (e) => { console.log("pageerror:", e.message); falhas++; });
  const cat = ["crm", "agenda", "esign", "bookkeeping", "telefone", "webmeeting", "webinar", "registered_agent", "virtual_address"].map((c) => P(c, ativos.includes(c) ? "active" : "coming_soon")).concat([P("pkg_essencial", "active", "package"), P("pkg_completo", "active", "package")]);
  await p.route("**/*.supabase.co/**", (r) => r.fulfill({ headers: { "access-control-allow-origin": "*" }, json: r.request().url().includes("store_products") ? cat : r.request().url().includes("store_package_items") ? [] : false }));
  await p.goto(BASE + "/index.html?lang=pt"); await p.waitForFunction(() => document.querySelector('#shop-track .shop-card[data-product="crm"] [data-price]') && document.querySelector('#shop-track .shop-card[data-product="crm"] [data-price]').textContent === "$49");
  await p.waitForTimeout(1200);
  return { p, v: await p.evaluate(() => ({ ordem: [...document.querySelectorAll("#shop-track > .shop-card")].filter((c) => !c.hidden).map((c) => c.dataset.product + (c.classList.contains("shop-card--soon") ? "(em breve)" : "")), rolagem: document.getElementById("shop-track").scrollLeft })) };
}
{
  const { p, v } = await abre(["registered_agent", "virtual_address"]);
  ok(v.ordem[0] === "registered_agent" && v.ordem[1] === "virtual_address" && v.rolagem === 0, "Com Registered Agent e Business Address à venda, eles são os dois primeiros ao abrir a página " + v.ordem.slice(0, 2) + " rolagem " + v.rolagem);
  ok(v.ordem.slice(2).join(",") === "crm(em breve),agenda(em breve),esign(em breve),bookkeeping(em breve),telefone(em breve),webmeeting(em breve),webinar(em breve),aiprojects", "Os outros vêm depois, na ordem de sempre: " + v.ordem.slice(2).join(", "));
  await p.locator("#shop-carousel").scrollIntoViewIfNeeded(); await p.screenshot({ path: OUT + "/vitrine-a-venda-primeiro.png" }); await p.context().close();
}
{
  const { p, v } = await abre(["agenda", "registered_agent"]);
  ok(v.ordem[0] === "agenda" && v.ordem[1] === "registered_agent" && v.ordem[2] === "crm(em breve)", "Vale para qualquer serviço que for posto à venda (Agenda e Registered Agent primeiro)");
  await p.context().close();
}
{
  const { p, v } = await abre([]);
  ok(v.ordem[0] === "crm(em breve)" && v.ordem.length === 10, "Sem nenhum à venda, a ordem não muda");
  await p.context().close();
}
await b.close();
console.log(falhas ? falhas + " falha(s)" : "tudo certo"); process.exit(falhas ? 1 : 0);
