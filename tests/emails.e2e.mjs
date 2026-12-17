// Admin › Teste de e-mails: lista dos e-mails automáticos e envio de teste. Funções simuladas.
//   1. python3 tests/serve.py 8113   2. node tests/emails.e2e.mjs [http://localhost:8113] [pasta-capturas]
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const BASE = process.argv[2] || "http://localhost:8113", OUT = process.argv[3] || ".";
let falhas = 0; const ok = (c, n) => { console.log((c ? "✓ " : "✗ ") + n); if (!c) falhas++; };
const HTML = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><link rel="stylesheet" href="${BASE}/styles.css"><link rel="stylesheet" href="${BASE}/portal.css"></head><body class="portal"><main id="v" style="padding:1.5rem 2rem;max-width:1060px;box-sizing:border-box"></main>
<script src="${BASE}/admin-hub.js"></script><script src="${BASE}/admin-emails.js"></script><script>
var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; }); };
var ctx = { sb: { auth: { getSession: function () { return Promise.resolve({ data: { session: { access_token: "tok" } } }); } } }, CFG: { functionsUrl: "https://fx.test/functions/v1", supabaseKey: "k" }, esc: esc,
  msg: function (el, t, k) { el.style.display = "block"; el.className = "portal-alert portal-alert--" + (k || "info"); el.textContent = t; }, $: function (s, r) { return (r || document).querySelector(s); } };
window.go = function () { return AdminEmails.render(document.getElementById("v"), ctx); };
</script></body></html>`;
const b = await chromium.launch();
for (const alt of [800, 640]) {
  const p = await (await b.newContext({ viewport: { width: 1366, height: alt } })).newPage(); const ped = [];
  p.on("pageerror", (e) => { console.log("pageerror", e.message); falhas++; });
  await p.route("**/emails-teste.html*", (r) => r.fulfill({ contentType: "text/html", body: HTML }));
  await p.route("https://fx.test/**", (r) => { if (r.request().method() === "OPTIONS") return r.fulfill({ status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" } });
    const body = JSON.parse(r.request().postData() || "{}"); ped.push({ fn: new URL(r.request().url()).pathname.split("/").pop(), ...body, auth: r.request().headers()["authorization"] });
    return r.fulfill({ status: body.key === "failed" ? 503 : 200, headers: { "access-control-allow-origin": "*" }, json: body.key === "failed" ? { error: "mail_not_configured" } : { ok: true, subject: "x" } }); });
  await p.goto(BASE + "/emails-teste.html"); await p.evaluate(() => window.go()); await p.waitForSelector("#et-box tbody tr");
  const rola = () => p.evaluate(() => document.scrollingElement.scrollHeight > innerHeight + 1);
  const v = await p.evaluate(() => ({ n: document.querySelector("#et-n").textContent, linhas: document.querySelectorAll("#et-box tbody tr").length, pg: document.querySelector("#et-box [data-pg] span").textContent, total: AdminEmails.lista.length, comBotao: AdminEmails.lista.filter((x) => x[0]).length }));
  ok(!(await rola()) && v.linhas < v.total && /^1\/\d+$/.test(v.pg), `Tela fixa em ${alt}px: ${v.linhas} e-mails por página (${v.pg}), sem rolagem`);
  if (alt === 800) {
    ok(v.total === 31 && v.comBotao === 29 && v.n === "31 e-mails", "A lista traz 31 e-mails; 29 têm o botão Enviar teste");
    await p.screenshot({ path: OUT + "/emails-teste.png" });
    await p.click("#et-box [data-et]"); ok((await p.textContent("#et-m")).includes("Digite um e-mail válido") && ped.length === 0, "Sem endereço, nada é enviado e a tela pede o e-mail");
    await p.fill("#et-to", "Eu@Exemplo.com"); await p.selectOption("#et-lang", "en"); await p.click('#et-box [data-et="receipt"]'); await p.waitForFunction(() => /Enviado às/.test(document.querySelector('[data-st="receipt"]').textContent));
    ok(ped.length === 1 && ped[0].fn === "payments" && ped[0].action === "email_test" && ped[0].key === "receipt" && ped[0].to === "eu@exemplo.com" && ped[0].lang === "en" && ped[0].auth === "Bearer tok", "Enviar teste do recibo: vai para a função de pagamentos, com o endereço e o idioma escolhidos, usando a sessão do admin");
    ok((await p.textContent("#et-m")).includes("Teste enviado para eu@exemplo.com"), "A tela confirma o envio e lembra de olhar o spam");
    await p.selectOption("#et-g", "parceiros"); await p.waitForTimeout(100);
    const g = await p.evaluate(() => ({ n: document.querySelector("#et-n").textContent, fns: [...document.querySelectorAll("#et-box [data-et]")].map((x) => x.dataset.fn) }));
    ok(g.n === "8 e-mails" && g.fns.every((f) => f === "partner-invite" || f === "crm"), "Filtro Parceiros: 8 e-mails, das funções de parceiros e de avisos");
    await p.click('#et-box [data-et="partner_invite"]'); await p.waitForFunction(() => /Enviado às/.test(document.querySelector('[data-st="partner_invite"]').textContent));
    ok(ped[1].fn === "partner-invite" && ped[1].key === "partner_invite", "O convite do parceiro vai para a função de parceiros");
    await p.selectOption("#et-g", "cobranca"); await p.waitForSelector('#et-box [data-et="failed"]'); await p.click('#et-box [data-et="failed"]'); await p.waitForFunction(() => document.querySelector('[data-st="failed"]').textContent === "Não saiu");
    ok((await p.textContent("#et-m")).includes("O envio de e-mail não está configurado"), "Quando a função recusa, a linha mostra Não saiu e a tela diz o motivo");
    await p.selectOption("#et-g", "outros"); await p.waitForTimeout(100);
    const o = await p.evaluate(() => ({ botoes: document.querySelectorAll("#et-box [data-et]").length, telas: [...document.querySelectorAll("#et-box a.btn")].map((a) => a.getAttribute("href")).join(","), sem: document.querySelector("#et-n").textContent }));
    ok(o.botoes === 4 && o.sem === "6 e-mails", "Outros módulos: correspondência, assinatura, webinar e Agenda têm botão; Marketing aponta para a tela dele; Web Meeting fica sem teste");
    await p.fill("#et-to", "eu@exemplo.com"); const n0 = ped.length;
    for (const k of ["correio", "esign", "webinar", "agenda"]) { await p.click('#et-box [data-et="' + k + '"]'); await p.waitForFunction((x) => /Enviado às/.test(document.querySelector('[data-st="' + x + '"]').textContent), k); }
    const u = ped.slice(n0);
    ok(u[0].fn === "regagent" && u[0].action === "email_test" && u[1].fn === "tools" && u[1].action === "email_test" && u[2].fn === "webinar" && u[2].acao === "lw_email_teste" && u[2].to === "eu@exemplo.com" && u[3].fn === "booking-notify" && u[3].action === "test", "Cada um vai para a função certa: regagent, tools, webinar e booking-notify");
    await p.selectOption("#et-g", "compra"); await p.waitForSelector('#et-box [data-et]'); ok(await p.evaluate(() => AdminEmails.lista.some((x) => x[0] === "payments" && x[1] === "addon_active" && x[5] === "compra")), "Serviço ativado (add-on) entrou no grupo Compra pela loja, com botão");
  }
  await p.context().close();
}
await b.close();
console.log(falhas ? falhas + " falha(s)" : "tudo certo"); process.exit(falhas ? 1 : 0);
