// Serviços por empresa e "Adicionar nova empresa" no portal, com o Supabase e o Stripe simulados.
//   1. python3 -m http.server 8113   2. node tests/empresas.e2e.mjs [http://localhost:8113] [pasta-capturas]
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const BASE = process.argv[2] || "http://localhost:8113", OUT = process.argv[3] || ".";
let falhas = 0; const ok = (c, n) => { console.log((c ? "✓ " : "✗ ") + n); if (!c) falhas++; };
const P = (code, kind, price, setup, interval, status, extra = {}) => ({ code, kind, price_cents: price, setup_cents: setup, member_cents: null, category: "empresa", interval, status, portal_status: status, sort: 1, ...extra });
const CAT = [P("pkg_essencial", "package", 5900, 99900, "month", "active"), P("pkg_completo", "package", 19900, 149700, "month", "coming_soon"), P("pkg_so_link", "package", 100, 100, "month", "link", { name: "Pacote Só Link" }),
  P("crm", "tool", 2900, 0, "month", "active"), P("agenda", "tool", 1900, 0, "month", "active"), P("registered_agent", "tool", 14900, 0, "year", "active"), P("virtual_address", "tool", 4900, 0, "month", "active")];
const FAKE_STRIPE = "window.Stripe = function () { return { initEmbeddedCheckout: async function (o) { window.__completa = o.onComplete; return { mount: function (el) { (typeof el === 'string' ? document.querySelector(el) : el).innerHTML = '<p id=\"stripe-ok\">Stripe (teste)</p>'; }, destroy: function () {} }; } }; };";
const browser = await chromium.launch();
async function pagina(url) {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage(); const pedidos = [];
  page.on("pageerror", (e) => { console.log("pageerror:", e.message); falhas++; });
  await page.route("**/rest/v1/store_products*", (r) => r.fulfill({ json: CAT }));
  await page.route("**/rest/v1/store_package_items*", (r) => r.fulfill({ json: [] }));
  await page.route("**/functions/v1/payments", async (r) => { const b = JSON.parse(r.request().postData() || "{}"); pedidos.push(b);
    await r.fulfill({ json: b.action === "store_status" ? { status: "fulfilled", product: "pkg_essencial" } : { client_secret: "cs_test", publishable_key: "pk_test_x", order_id: "o1", product: b.product } }); });
  await page.route("**/functions/v1/regagent", async (r) => { const b = JSON.parse(r.request().postData() || "{}"); pedidos.push(b);
    await r.fulfill({ json: b.action === "overview" ? { catalog: [{ code: "ra_service", store_code: "registered_agent", states: [] }, { code: "virtual_mailbox", store_code: "virtual_address", states: ["FL", "DE"] }], states: ["FL", "TX", "DE"], companies: [], orders: [], store: [] } : { ok: true, id: "ord1", status: "requested" } }); });
  await page.route("https://js.stripe.com/**", (r) => r.fulfill({ contentType: "application/javascript", body: FAKE_STRIPE }));
  await page.goto(BASE + url); await page.waitForSelector("#sv-grid .sv-card"); await page.waitForTimeout(300);
  return { page, pedidos };
}
const fecha = (p) => p.evaluate(() => { const o = document.querySelector("#overlay"); o.hidden = true; o.innerHTML = ""; });
const ultimo = (ps, a) => ps.filter((b) => b.action === a).pop();

/* ---------- duas empresas ---------- */
{
  const { page: p, pedidos } = await pagina("/tests/fixtures/empresas.html#/servicos");
  const plano = await p.textContent("#sv-grid");
  ok(plano.includes("Alfa LLC") && plano.includes("Beta LLC") && await p.locator("#sv-grid .sv-card").count() === 3, "Meu plano: o pacote de cada empresa e o add-on com o nome da empresa (" + await p.locator("#sv-grid .sv-card").count() + " cards)");
  await p.screenshot({ path: OUT + "/servicos-por-empresa.png" });
  p.once("dialog", (d) => d.accept()); await p.locator('#sv-grid .sv-card:has-text("Beta LLC") [data-cancel]').click(); await p.waitForFunction(() => document.querySelector("#sv-m").textContent.length > 3);
  const cc = ultimo(pedidos, "store_cancel"); ok(cc && cc.service_id === "s4" && cc.product === "pkg_essencial", "Cancelar manda a linha exata do serviço (a da empresa escolhida)");

  await p.click('.subtabs a[href$="tab=addons"]'); await p.waitForSelector("#ad-q");
  const crm = p.locator("#sv-grid .sv-card", { hasText: "CRM" });
  ok((await crm.textContent()).includes("Ativo") && (await crm.locator("[data-buy]").textContent()) === "Contratar para outra empresa", "Add-on já ativo numa empresa: botão Contratar para outra empresa");
  await crm.locator("[data-buy]").click(); await p.waitForSelector("#tl-emp");
  ok((await p.locator("#tl-emp option").allTextContents()).join("|") === "Beta LLC", "A escolha mostra só a empresa que ainda não tem o add-on (a compra antiga vale para a primeira)");
  await p.click("#tl-qual button[type=submit]"); await p.waitForSelector("#stripe-ok");
  let ck = ultimo(pedidos, "store_checkout"); ok(ck.product === "crm" && ck.company_id === "co2" && ck.client_id === "c1", "O pagamento do add-on vai com a empresa escolhida");

  await fecha(p); await p.locator("#sv-grid .sv-card", { hasText: "Agenda" }).locator("[data-buy]").click(); await p.waitForSelector("#tl-emp");
  ok((await p.locator("#tl-emp option").allTextContents()).join("|") === "Alfa LLC|Beta LLC", "Add-on novo: pergunta para qual empresa, com as duas");
  await p.screenshot({ path: OUT + "/addon-qual-empresa.png" });
  await p.selectOption("#tl-emp", "co1"); await p.click("#tl-qual button[type=submit]"); await p.waitForSelector("#stripe-ok");
  ck = ultimo(pedidos, "store_checkout"); ok(ck.product === "agenda" && ck.company_id === "co1", "Agenda para a Alfa: pagamento com a empresa certa");

  // Registered Agent: o pedido (empresa, estado, serviço novo ou trocar o registro) agora mora nos Add-ons
  await fecha(p); await p.fill("#ad-q", "registered");
  const ra = p.locator("#sv-grid .sv-card", { hasText: "Registered Agent" });
  ok((await ra.locator("[data-buy]").textContent()) === "Pedir para outra empresa ou estado", "Registered Agent ativo: botão para pedir para outra empresa ou estado");
  await ra.locator("[data-buy]").click(); await p.waitForSelector("#tl-raf");
  const f = await p.evaluate(() => ({ cos: [...document.querySelectorAll("#tl-emp option")].map((o) => o.textContent), st: document.querySelector("#tl-st").value, k: [...document.querySelectorAll("#tl-k option")].map((o) => o.textContent), cur: document.querySelector("#tl-cur-box").hidden }));
  ok(f.cos.join("|") === "Alfa LLC|Beta LLC" && f.st === "FL" && f.k.join("|") === "Serviço novo|Trocar o registro para a Endeavor" && f.cur, "Pedido de Registered Agent nos Add-ons: empresa, estado e Trocar o registro para a Endeavor " + JSON.stringify(f));
  await p.selectOption("#tl-emp", "co2"); ok(await p.inputValue("#tl-st") === "TX", "O estado acompanha a empresa escolhida");
  await p.selectOption("#tl-k", "change"); await p.fill("#tl-cur", "Outro Agente Inc"); await p.screenshot({ path: OUT + "/addon-registered-agent.png" });
  await p.click("#tl-raf button[type=submit]"); await p.waitForSelector("#stripe-ok");
  const oc = ultimo(pedidos, "order_create"); ck = ultimo(pedidos, "store_checkout");
  ok(oc && oc.service_code === "ra_service" && oc.company_id === "co2" && oc.state === "TX" && oc.kind === "change" && oc.current_agent === "Outro Agente Inc" && /^[0-9a-f-]{36}$/.test(oc.key) && ck.product === "registered_agent" && ck.company_id === "co2", "O pedido vai com empresa, estado, troca e chave única; depois abre o pagamento da mesma empresa");
  await fecha(p); await p.fill("#ad-q", "business address"); await p.locator("#sv-grid [data-buy]").first().click(); await p.waitForSelector("#tl-raf");
  ok((await p.locator("#tl-st option").allTextContents()).join("|") === "FL|DE", "Business Address: só os estados onde o serviço é vendido");

  // Minhas empresas › Adicionar nova empresa
  await p.evaluate(() => window.novaEmpresa()); await p.waitForSelector("#tl-ncf");
  const nc = await p.evaluate(() => ({ pk: [...document.querySelectorAll(".nc-pk")].map((x) => x.textContent.replace(/\s+/g, " ").trim()), t: document.querySelector("#overlay h2").textContent, antigo: !!document.querySelector("#ac-n, input[name=ac-x]") }));
  ok(nc.t === "Adicionar nova empresa" && nc.pk.length === 1 && nc.pk[0].includes("Pacote Essencial") && nc.pk[0].includes("$999 abertura + $59/mês") && !nc.antigo, "Adicionar nova empresa: só os pacotes à venda (Em breve e Só por link ficam fora), com preço; sem o cadastro de empresa existente " + JSON.stringify(nc.pk));
  await p.screenshot({ path: OUT + "/nova-empresa.png" });
  await p.click("#tl-ncf button[type=submit]"); ok((await p.textContent("#tl-com")).includes("nome"), "Sem o nome da empresa, não segue para o pagamento");
  await p.fill("#nc-n", "Gama Holdings LLC"); await p.check('input[name="nc-s"][value="multi"]'); await p.click("#tl-ncf button[type=submit]"); await p.waitForSelector("#stripe-ok");
  ck = ultimo(pedidos, "store_checkout"); ok(ck.product === "pkg_essencial" && ck.new_company === "Gama Holdings LLC" && ck.socios === "multi" && ck.client_id === "c1" && ck.company_id === undefined, "O pacote é pago dentro do portal, com o nome da empresa nova e os sócios");
  await p.evaluate(() => window.__completa()); await p.waitForFunction(() => window.__depois === true, null, { timeout: 8000 });
  ok(await p.evaluate(() => window.__reloads >= 1 && document.querySelector("#overlay").hidden), "Depois do pagamento: confirma o pedido, recarrega a conta e devolve para Minhas empresas");
  ok(await p.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1), "Tela sem rolagem no computador");
}
/* ---------- uma empresa só ---------- */
{
  const { page: p, pedidos } = await pagina("/tests/fixtures/empresas.html?cos=1#/servicos?tab=addons");
  const crm = p.locator("#sv-grid .sv-card", { hasText: "CRM" });
  ok(await crm.locator("[data-buy]").count() === 0 && !(await p.textContent("#sv-grid")).includes("outra empresa\n"), "Uma empresa só: add-on ativo não oferece outra empresa");
  await p.locator("#sv-grid .sv-card", { hasText: "Agenda" }).locator("[data-buy]").click(); await p.waitForSelector("#stripe-ok");
  const ck = ultimo(pedidos, "store_checkout"); ok(ck.product === "agenda" && ck.company_id === "co1" && !(await p.locator("#tl-emp").count()), "Uma empresa só: vai direto ao pagamento, já com a empresa");
}
await browser.close();
console.log(falhas ? falhas + " falha(s)" : "tudo certo"); process.exit(falhas ? 1 : 0);
