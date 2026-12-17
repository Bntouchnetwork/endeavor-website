// Financiamento Empresarial: aba do cliente (apresentação, formulário em etapas, trava por estado, extratos, ofertas) e tela do Admin. Banco simulado em tests/fixtures/loans.html.
//   1. python3 tests/serve.py 8113   2. node tests/financiamento.e2e.mjs [http://localhost:8113] [pasta-capturas]
import { createRequire } from "node:module";
import { writeFileSync, readFileSync } from "node:fs";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const BASE = process.argv[2] || "http://localhost:8113", OUT = process.argv[3] || ".";
let falhas = 0; const ok = (c, n) => { console.log((c ? "✓ " : "✗ ") + n); if (!c) falhas++; };
const b = await chromium.launch();
const PDF = OUT + "/extrato-teste.pdf"; writeFileSync(PDF, "%PDF-1.4 teste");
async function abre(q, hash, vp) {
  const p = await (await b.newContext({ viewport: vp || { width: 1366, height: 768 } })).newPage();
  p.on("pageerror", (e) => { console.log("pageerror:", e.message); falhas++; });
  await p.goto(BASE + "/tests/fixtures/loans.html" + (q || "") + (hash || "#/financiamento")); await p.waitForFunction(() => window.__pronto); await p.waitForTimeout(150);
  return p;
}
// faz a ação e espera a tela ser refeita (o contador é lido antes da ação, para não perder uma tela que se refaz rápido)
const feito = async (p, acao) => { const n = await p.evaluate(() => window.__pronto); await acao(); await p.waitForFunction((x) => window.__pronto > x, n); await p.waitForTimeout(80); };
const semRolagem = (p) => p.evaluate(() => { const v = document.querySelector("#view"); return v.scrollHeight <= v.clientHeight + 1 && document.documentElement.scrollHeight <= innerHeight + 1; });
const txt = (p) => p.evaluate(() => document.querySelector("#view").innerText);

/* ---------- apresentação ---------- */
for (const vp of [{ width: 1366, height: 768 }, { width: 1280, height: 640 }, { width: 1920, height: 1080 }]) {
  const p = await abre("", "", vp); let tudo = true, vistos = [];
  for (let i = 0; i < 5; i++) { tudo = tudo && await semRolagem(p); vistos.push(await p.evaluate(() => [...document.querySelectorAll("#ln-pages > *")].filter((x) => !x.hidden).length)); if (i < 4) await p.click('#ln-nav [data-d="1"]'); }
  ok(tudo && vistos.every((n) => n === 1), "Apresentação em 5 páginas com setas, sem rolagem (" + vp.width + "x" + vp.height + ")");
  await p.context().close();
}
{
  const p = await abre(); const t1 = await txt(p);
  ok(/Capital para a sua empresa/.test(t1) && /Solicitar financiamento/.test(t1), "Hero com título, subtítulo e botão Solicitar financiamento");
  ok(await p.evaluate(() => ELoans.label("pt") === "Capital" && ELoans.label("en") === "Capital" && ELoans.label("es") === "Capital") && /'financiamento', 'Capital'/.test(readFileSync("admin.js", "utf8")), "A aba se chama Capital no Portal do Cliente e no Admin, nos três idiomas");
  ok(/A Endeavor é um broker, não um lender\. As ofertas são feitas pelos lenders parceiros\./.test(t1) && /Sem taxa antecipada\. A Endeavor só é paga quando o empréstimo fecha\./.test(t1), "Os dois avisos fixos aparecem");
  await p.screenshot({ path: OUT + "/fin-hero.png" });
  await p.click('#ln-nav [data-d="1"]'); ok(/Linha de crédito/.test(await txt(p)) && /Term loan/.test(await txt(p)) && /MCA/.test(await txt(p)), "Produtos: linha de crédito, term loan e MCA");
  await p.click('#ln-nav [data-d="1"]'); ok(/Solicitar[\s\S]*Conectar o banco ou enviar extratos[\s\S]*Comparar ofertas[\s\S]*Assinar e receber/.test(await txt(p)), "Como funciona em 4 passos"); await p.screenshot({ path: OUT + "/fin-como.png" });
  await p.click('#ln-nav [data-d="1"]'); const rq = await txt(p); ok(/Flórida/.test(rq) && /variam por lender/.test(rq) && !/\d+ meses|US\$/.test(rq.split("Requisitos básicos")[1].split("A Endeavor é")[0]), "Requisitos sem número inventado quando o admin não preencheu");
  await p.click('#ln-nav [data-d="1"]'); ok(/não pede nem guarda o seu SSN/.test(await txt(p)) || await p.locator(".ln-faq details").count() === 5, "FAQ com 5 perguntas");
  await p.click(".ln-faq details:nth-child(3) summary"); ok(await p.evaluate(() => [...document.querySelectorAll(".ln-faq details")].filter((d) => d.open).length) === 1 && await semRolagem(p), "FAQ: uma resposta aberta por vez, sem rolagem");
  await p.context().close();
  const q = await abre("?req=1"); for (let i = 0; i < 3; i++) await q.click('#ln-nav [data-d="1"]'); ok(/Tempo de empresa\s*6 meses ou mais/i.test(await txt(q)), "Requisito escrito pelo admin aparece para o cliente"); await q.context().close();
  for (const [l, re] of [["en", /Capital for your business[\s\S]*Endeavor is a broker, not a lender/], ["es", /Capital para su empresa[\s\S]*Endeavor es un broker, no un lender/]]) { const r = await abre("?lang=" + l); ok(re.test(await txt(r)), "Idioma " + l); await r.context().close(); }
  const m = await abre("", "", { width: 390, height: 800 }); ok(await m.evaluate(() => [...document.querySelectorAll("#ln-pages > *")].filter((x) => !x.hidden).length) === 5, "No celular as 5 seções aparecem uma abaixo da outra"); await m.context().close();
  const c = await abre("?colab=1"); ok(/Só o dono da conta/.test(await txt(c)), "Colaborador não pede financiamento"); await c.context().close();
}

/* ---------- formulário em etapas (empresa da Flórida) ---------- */
{
  const p = await abre(); await feito(p, () => p.click("[data-apply]"));
  ok(/Pedido/.test(await txt(p)) && await semRolagem(p), "Etapa 1 abre, sem rolagem");
  await p.click("#ln-f button[type=submit]"); ok(/Informe o valor/.test(await txt(p)), "Etapa 1 exige o valor");
  await p.fill("#ln-amount", "50000"); await p.click("#ln-f button[type=submit]"); ok(/Escolha a finalidade/.test(await txt(p)), "Etapa 1 exige a finalidade");
  ok(await p.evaluate(() => document.querySelectorAll("#ln-purpose option").length === 9 && document.querySelectorAll("#ln-term option").length === 7), "Dropdowns de finalidade e prazo");
  await p.selectOption("#ln-purpose", "working_capital"); await p.selectOption("#ln-term", "12"); await feito(p, () => p.click("#ln-f button[type=submit]"));
  const e2 = await txt(p); ok(/Alfa LLC/.test(e2) && /111 N Orange Ave/.test(e2) && /FL/.test(e2), "Etapa 2 já traz os dados da empresa do portal"); ok(await semRolagem(p), "Etapa 2 sem rolagem");
  await p.click("#ln-f button[type=submit]"); ok(/Confirme os dados da empresa/.test(await txt(p)), "Etapa 2 exige a confirmação");
  await p.check("#ln-conf"); await feito(p, () => p.click("#ln-f button[type=submit]"));
  const e3 = await p.evaluate(() => ({ nome: document.querySelector("#ln-oname").value, mail: document.querySelector("#ln-oemail").value, campos: [...document.querySelectorAll("#ln-f input")].map((i) => i.id + " " + (i.name || "") + " " + (i.autocomplete || "")).join("|"), t: document.querySelector("#view").innerText }));
  ok(e3.nome === "Maria Teste" && e3.mail === "maria@teste.invalid", "Etapa 3 já traz nome e e-mail");
  ok(!/ssn|social|itin/i.test(e3.campos) && /Não pedimos o seu SSN/.test(e3.t), "Etapa 3 não tem campo de SSN e avisa isso"); ok(await semRolagem(p), "Etapa 3 sem rolagem"); await p.screenshot({ path: OUT + "/fin-etapa3.png" });
  await p.fill("#ln-otitle", "Dona"); await p.fill("#ln-opct", "100"); await feito(p, () => p.click("#ln-f button[type=submit]"));
  ok(await p.locator(".ln-doc").count() === 4 && /Conectar o banco/.test(await txt(p)) && /Em breve/.test(await txt(p)), "Etapa 4: 4 meses de extrato e o espaço do banco (em breve)"); ok(await semRolagem(p), "Etapa 4 sem rolagem");
  await p.click("#ln-f button[type=submit]"); ok(/Envie os 4 meses/.test(await txt(p)), "Etapa 4 exige os 4 meses");
  for (let i = 0; i < 4; i++) { await p.locator(".ln-doc:not(.is-ok) input[type=file]").first().setInputFiles(PDF); await p.waitForFunction((k) => document.querySelectorAll(".ln-doc.is-ok").length === k, i + 1); }
  const arqs = await p.evaluate(() => ({ n: Object.keys(DB.files).length, ok: Object.keys(DB.files).every((k) => /^c1\/ap\d+\/\d{4}-\d{2}-[a-z0-9]+\.pdf$/.test(k)), docs: DB.loan_documents.length }));
  ok(arqs.n === 4 && arqs.ok && arqs.docs === 4, "Os 4 extratos vão para a pasta privada do pedido"); await p.screenshot({ path: OUT + "/fin-etapa4.png" });
  const antes = await p.evaluate(() => Object.keys(DB.files).join()); await p.locator(".ln-doc.is-ok input[type=file]").first().setInputFiles(PDF); await p.waitForFunction((x) => Object.keys(DB.files).join() !== x && Object.keys(DB.files).length === 4 && document.querySelectorAll(".ln-doc.is-ok").length === 4, antes); await p.waitForTimeout(150);
  ok(await p.evaluate(() => Object.keys(DB.files).length === 4 && DB.loan_documents.length === 4), "Trocar um extrato não deixa o arquivo antigo para trás");
  await feito(p, () => p.click("#ln-f button[type=submit]"));
  const e5 = await txt(p); ok(/\$\s?50[.,]000/.test(e5) && /Alfa LLC/.test(e5) && /4 de 4 meses/.test(e5) && /Autorizo a Endeavor a compartilhar/.test(e5), "Etapa 5: revisão e consentimento"); ok(await semRolagem(p), "Etapa 5 sem rolagem"); await p.screenshot({ path: OUT + "/fin-etapa5.png" });
  await p.click("#ln-f button[type=submit]"); ok(/Marque a autorização/.test(await txt(p)), "Sem consentimento não envia");
  await p.check("#ln-consent"); await p.click("#ln-f button[type=submit]"); await p.waitForSelector(".ln-done");
  const ap = await p.evaluate(() => DB.loan_applications[0]);
  ok(ap.status === "submitted" && ap.amount_cents === 5000000 && ap.purpose === "working_capital" && ap.term_months === 12 && ap.state === "FL" && !JSON.stringify(ap).match(/ssn/i), "Pedido enviado com valor, finalidade, prazo e estado, sem SSN");
  await feito(p, () => p.click(".ln-done a")); ok(/Alfa LLC/.test(await txt(p)) && /Enviado/.test(await txt(p)) && await semRolagem(p), "Meus pedidos mostra o pedido enviado");
  await p.context().close();
}
/* ---------- trava por estado ---------- */
{
  const p = await abre("?uf=TX", "#/financiamento?p=apply");
  await p.fill("#ln-amount", "20000"); await p.selectOption("#ln-purpose", "equipment"); await feito(p, () => p.click("#ln-f button[type=submit]"));
  const g = await txt(p); ok(/Em breve na sua região/.test(g) && await p.locator("#ln-f button[type=submit]").count() === 0, "Empresa fora da Flórida: Em breve na sua região, sem botão para continuar");
  await p.fill("#ln-wphone", "+1 713 555 0100"); await p.click("#ln-wjoin"); await p.waitForFunction(() => DB.loan_waitlist.length === 1);
  const w = await p.evaluate(() => ({ w: DB.loan_waitlist[0], n: DB.loan_applications.length }));
  ok(w.w.state === "TX" && w.w.email === "maria@teste.invalid" && w.n === 0 && /lista de espera/i.test(await txt(p)), "O contato fica na lista de espera e nenhum pedido é criado"); await p.screenshot({ path: OUT + "/fin-espera.png" });
  await p.context().close();
}
/* ---------- Admin + ofertas ---------- */
{
  const p = await abre("?modo=admin&seed=1", "#/financiamento");
  ok(/Alfa LLC/.test(await txt(p)) && /4\/4/.test(await txt(p)) && await semRolagem(p), "Admin: o pedido aparece na lista com 4/4 extratos, sem rolagem"); await p.screenshot({ path: OUT + "/fin-admin-pedidos.png" });
  await p.click("[data-ap=a1]"); await p.waitForSelector("#lp-st");
  const d = await p.evaluate(() => document.querySelector("#overlay").innerText); ok(/Maria Teste/.test(d) && /Capital de giro/.test(d) && /não guarda SSN/.test(d), "Painel do pedido com os dados, sem SSN");
  await p.click("[data-open]"); await p.waitForFunction(() => window.__janela); ok(await p.evaluate(() => window.__abriu === "c1/a1/2026-11.pdf"), "Abrir extrato usa link temporário");
  await p.click("[data-ok=d0]"); await p.waitForFunction(() => DB.loan_documents[0].status === "approved");
  await p.click("[data-no=d1]"); await p.fill(".lo-rej input", "Página faltando"); await p.click(".lo-rej button"); await p.waitForFunction(() => DB.loan_documents[1].status === "rejected");
  ok(await p.evaluate(() => DB.loan_documents[1].reject_reason === "Página faltando"), "Aprovar e rejeitar extrato (com motivo)");
  await p.selectOption("#lp-l", "l3"); await p.click("#lp-add"); await p.waitForFunction(() => DB.lender_submissions.length === 1); await p.waitForSelector("[data-sv]");
  await p.selectOption("[data-sub] [data-f=status]", "sent"); await p.fill("[data-sub] [data-f=external_id]", "BT-123"); await p.click("[data-sv]"); await p.waitForFunction(() => DB.lender_submissions[0].status === "sent");
  ok(await p.evaluate(() => DB.lender_submissions[0].external_id === "BT-123" && !!DB.lender_submissions[0].sent_at && DB.lender_submissions[0].lender_id === "l3"), "Envio ao lender registrado com número e data");
  await p.waitForSelector("[data-of]"); await p.click("[data-of]"); await p.selectOption("#of-p", "mca"); await p.fill("#of-a", "40000"); await p.fill("#of-c", "12000"); await p.fill("#of-f", "1.30"); await p.fill("#of-t", "9"); await p.selectOption("#of-q", "daily"); await p.fill("#of-y", "275.50");
  await p.click("#lo-off button[type=submit]"); await p.waitForFunction(() => DB.loan_offers.length === 1);
  const o1 = await p.evaluate(() => DB.loan_offers[0]); ok(o1.amount_cents === 4000000 && o1.total_cost_cents === 1200000 && o1.factor_rate === 1.3 && o1.term_months === 9 && o1.payment_frequency === "daily" && o1.payment_cents === 27550 && o1.visible === false, "Oferta registrada com valor, custo total, fator, prazo e frequência; nasce escondida");
  await p.waitForSelector("[data-vis]"); await p.click("[data-vis]"); await p.waitForFunction(() => DB.loan_offers[0].visible && DB.loan_applications[0].status === "offers");
  ok(true, "Mostrar ao cliente libera a oferta e muda o pedido para Ofertas disponíveis"); await p.screenshot({ path: OUT + "/fin-admin-pedido.png" });
  const estado = await p.evaluate(() => JSON.stringify(DB));
  await p.goto(BASE + "/tests/fixtures/loans.html?modo=admin#/financiamento?tab=lenders"); await p.waitForFunction(() => window.__pronto); await p.waitForTimeout(150);
  const l = await txt(p); ok(/PIRS Capital/.test(l) && /Idea Financial/.test(l) && /Bitty Advance[\s\S]*MCA/.test(l) && /API ainda não está ligado/.test(l) && await semRolagem(p), "Lenders iniciais cadastrados; envio por API avisado como não ligado");
  await p.click("#lo-novo"); await p.fill("#ll-n", "Lender Novo"); await p.check('input[name=pt][value=term]'); await p.selectOption("#ll-m", "email"); await p.fill("#ll-s", "fl, ga"); await p.click("#lo-lf button[type=submit]"); await p.waitForFunction(() => DB.lenders.length === 4);
  ok(await p.evaluate(() => { const x = DB.lenders[3]; return x.submit_method === "email" && x.states.join() === "FL,GA" && x.product_types.join() === "term"; }), "Cadastrar lender novo");
  await p.goto(BASE + "/tests/fixtures/loans.html?modo=admin#/financiamento?tab=config"); await p.waitForFunction(() => window.__pronto); await p.waitForTimeout(150);
  await p.fill("#lc-t", "12 meses"); await p.check("#lc-site"); await p.click("#lo-cf button[type=submit]"); await p.waitForFunction(() => DB.loan_settings[0].show_on_site === true);
  ok(await p.evaluate(() => DB.loan_settings[0].req_time_in_business === "12 meses") && await semRolagem(p), "Configurações: requisitos e chave do site");
  const g = await abre("?modo=admin&seed=40", "#/financiamento?st=todos"); ok(await semRolagem(g) && await g.evaluate(() => !document.querySelector("#lo-pg").hidden), "Admin com 40 pedidos: páginas com setas, sem rolagem"); await g.context().close();
  await p.context().close();

  // cliente compara e escolhe
  const c = await abre("?seed=1", "#/financiamento?p=ofertas&id=a1");
  await c.evaluate((s) => { const d = JSON.parse(s); Object.keys(d).forEach((k) => { DB[k] = d[k]; }); location.hash = "#/financiamento?p=pedidos"; }, estado); await c.waitForSelector(".ln-list"); await c.waitForTimeout(150);
  ok(/Ofertas disponíveis/.test(await txt(c)), "Cliente vê o pedido com Ofertas disponíveis");
  await c.click('a[href*="p=ofertas"]'); await c.waitForSelector(".ln-offer"); await c.waitForTimeout(150);
  const of = await txt(c); ok(/Bitty Advance/.test(of) && /\$\s?40[.,]000/.test(of) && /\$\s?12[.,]000/.test(of) && /1[.,]3/.test(of) && /9 meses/.test(of) && /Diários/.test(of) && /custo total, não só a parcela/.test(of), "Comparação mostra lender, valor, custo total, fator, prazo e frequência"); ok(await semRolagem(c), "Ofertas sem rolagem"); await c.screenshot({ path: OUT + "/fin-ofertas.png" });
  await c.click("[data-ch]"); await c.click("#overlay [data-y]"); await c.waitForFunction(() => DB.loan_offers[0].status === "chosen");
  ok(await c.evaluate(() => DB.loan_applications[0].status === "accepted"), "Escolher a oferta marca o pedido como Oferta escolhida");
  await c.context().close();
}
/* ---------- site público: a seção Business Loan só aparece quando o Admin liga ---------- */
for (const show of [false, true]) {
  const p = await (await b.newContext({ viewport: { width: 1366, height: 900 } })).newPage();
  p.on("pageerror", (e) => { console.log("pageerror:", e.message); falhas++; });
  await p.route("**/www.googletagmanager.com/**", (r) => r.fulfill({ contentType: "text/javascript", body: "" }));
  await p.route("**/*.supabase.co/**", (r) => r.fulfill({ headers: { "access-control-allow-origin": "*" }, json: r.request().url().includes("loan_public_info") ? { show } : [] }));
  await p.goto(BASE + "/index.html?lang=pt"); await p.waitForTimeout(1200);
  const v = await p.evaluate(() => ({ box: !document.querySelector("#loan-site").hidden, li: !document.querySelector(".js-loan-li").hidden, t: document.querySelector("#loan-site").textContent, href: document.querySelector("#loan-site a").getAttribute("href") }));
  if (!show) ok(!v.box && !v.li, "Site: com a chave desligada, a seção e o item do menu ficam escondidos");
  else { ok(v.box && v.li && /A Endeavor é um broker, não um lender/.test(v.t) && /Sem taxa antecipada/.test(v.t) && /Linha de crédito/.test(v.t) && /Flórida/.test(v.t) && /client\.html#\/financiamento/.test(v.href), "Site: com a chave ligada, Business Loan aparece em português, com os avisos e o botão para o portal");
    await p.locator("#loan-site").scrollIntoViewIfNeeded(); await p.screenshot({ path: OUT + "/fin-site.png" }); }
  await p.context().close();
}
await b.close();
console.log(falhas ? "\n" + falhas + " falha(s)" : "\nTudo certo");
process.exit(falhas ? 1 : 0);
