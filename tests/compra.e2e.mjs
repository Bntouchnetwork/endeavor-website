// Compra pela loja como conversão do Google Ads: depois do pagamento confirmado, o checkout leva à página de confirmação de compra,
// que carrega o Google tag uma vez por compra, sem número de pedido nem dado pessoal no endereço.
//   1. python3 tests/serve.py 8113   2. node tests/compra.e2e.mjs [http://localhost:8113] [pasta-capturas]
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const BASE = process.argv[2] || "http://localhost:8113", OUT = process.argv[3] || ".";
let falhas = 0; const ok = (c, n) => { console.log((c ? "✓ " : "✗ ") + n); if (!c) falhas++; };
const CAT = [{ code: "pkg_essencial", kind: "package", name: "Pacote Essencial", name_en: "Essential Package", name_es: "Paquete Esencial", price_cents: 5700, setup_cents: 99700, interval: "month", status: "active" }];
const b = await chromium.launch();
async function nova(status) {
  const p = await (await b.newContext({ viewport: { width: 1366, height: 800 } })).newPage(); p.tags = []; p.erros = [];
  p.on("pageerror", (e) => p.erros.push(e.message));
  await p.route("**/www.googletagmanager.com/**", (r) => { p.tags.push(new URL(r.request().frame().url()).pathname); r.fulfill({ contentType: "text/javascript", body: "" }); });
  await p.route("**/rest/v1/**", (r) => r.fulfill({ headers: { "access-control-allow-origin": "*" }, json: r.request().url().includes("store_products") ? CAT : [] }));
  await p.route("**/functions/v1/payments", (r) => r.fulfill({ headers: { "access-control-allow-origin": "*" }, json: status }));
  return p;
}
{
  const p = await nova({ status: "fulfilled", product: "pkg_essencial", email_hint: "m***@teste.invalid" });
  await p.goto(BASE + "/comprar.html?lang=pt&o=11111111-2222-3333-4444-555555555555&session_id=cs_test_abc"); await p.waitForURL("**/compra-confirmada"); await p.waitForTimeout(600);
  const v = await p.evaluate(() => ({ ende: location.pathname + location.search + location.hash, h1: (document.querySelector("h1") || {}).textContent || "", t: document.querySelector("#bought").innerText, lang: document.documentElement.lang, portal: !!document.querySelector('#bought a[href^="client.html"]') }));
  ok(v.ende === "/compra-confirmada", "pagamento confirmado leva para /compra-confirmada, sem número de pedido nem sessão no endereço (" + v.ende + ")");
  ok(v.h1.length > 3 && /Pacote Essencial/.test(v.t) && /m\*\*\*@teste\.invalid/.test(v.t) && v.portal && v.lang === "pt-BR", "a página mostra a confirmação em português, o produto e o botão do portal (" + v.h1 + ")");
  ok(p.tags.length === 1 && p.tags[0] === "/compra-confirmada", "o Google tag carrega só na página de confirmação, não no checkout com o número do pedido (" + p.tags.join() + ")");
  await p.screenshot({ path: OUT + "/compra-confirmada.png" });
  await p.reload(); await p.waitForTimeout(500);
  ok(p.tags.length === 1 && await p.evaluate(() => /Pacote Essencial/.test(document.querySelector("#bought").innerText)), "recarregar a página não conta a compra de novo");
  ok(p.erros.length === 0, "sem erro de script" + (p.erros.length ? " -> " + p.erros.join(" | ") : "")); await p.context().close();
}
{
  const p = await nova({ status: "fulfilled" }); await p.goto(BASE + "/compra-confirmada"); await p.waitForURL(BASE + "/"); await p.waitForTimeout(400);
  ok(!p.tags.includes("/compra-confirmada"), "abrir /compra-confirmada sem ter comprado volta para a home e não conta compra"); await p.context().close();
}
{
  const p = await nova({ status: "pending" }); await p.goto(BASE + "/comprar.html?lang=pt&o=11111111-2222-3333-4444-555555555555&session_id=cs_test_abc");
  await p.waitForTimeout(3500); ok(/comprar/.test(p.url()) && p.tags.length === 0, "pagamento ainda não confirmado: fica no checkout e não conta nada"); await p.context().close();
}
await b.close();
console.log(falhas ? "\n" + falhas + " falha(s)" : "\nTudo certo");
process.exit(falhas ? 1 : 0);
