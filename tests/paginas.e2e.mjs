// Páginas de produto do site (geradas por tools/build_pages.py): abrem sem erro nos três idiomas, traduzidas, com o Google tag,
// com os botões de agendar e de contato, e a home leva a elas pelo menu e pelo "Saiba mais".
//   1. python3 -m http.server 8113   2. node tests/paginas.e2e.mjs [http://localhost:8113] [pasta-capturas]
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const BASE = process.argv[2] || "http://localhost:8113", OUT = process.argv[3] || ".";
let falhas = 0; const ok = (c, n) => { console.log((c ? "✓ " : "✗ ") + n); if (!c) falhas++; };
const PAGS = ["formation", "registered-agent", "us-expansion", "about", "business-loan", "compliance", "tax", "paraguay", "real-estate"];
global.window = {}; await import("../i18n.js"); const base = { pt: { ...window.ENDEAVOR_I18N.text.pt }, es: { ...window.ENDEAVOR_I18N.text.es } }; await import("../pages-i18n.js");
const I = window.ENDEAVOR_I18N, novos = Object.keys(I.text.pt).filter((k) => !(k in base.pt));
ok(novos.length > 100 && novos.every((k) => I.text.pt[k] && I.text.es[k]), "Todo texto novo tem tradução em português e espanhol (" + novos.length + " textos)");
ok(PAGS.every((p) => readFileSync(p + ".html", "utf8").split("GTM-W3PZFXG2").length === 2), "As nove páginas têm o Google tag");
const b = await chromium.launch();
async function abre(url, show) {
  const p = await (await b.newContext({ viewport: { width: 1366, height: 800 } })).newPage(); p.erros = [];
  p.on("pageerror", (e) => p.erros.push(e.message));
  await p.route("**/www.googletagmanager.com/**", (r) => r.fulfill({ contentType: "text/javascript", body: "" }));
  await p.route("**/*.supabase.co/**", (r) => r.fulfill({ headers: { "access-control-allow-origin": "*" }, json: r.request().url().includes("loan_public_info") ? { show: !!show } : [] }));
  await p.goto(BASE + url); await p.waitForTimeout(700); return p;
}
// texto visível que ficou em inglês numa página em outro idioma
const emIngles = (p, lang) => p.evaluate(([chaves]) => { const out = [], w = document.createTreeWalker(document.querySelector("main"), NodeFilter.SHOW_TEXT); let n;
  while ((n = w.nextNode())) { const t = n.nodeValue.replace(/\s+/g, " ").trim(); if (!t || n.parentElement.closest("script,style,svg,[translate=no],[data-i18n-skip],[hidden]")) continue; if (chaves.includes(t)) out.push(t); } return out; },
  [Object.keys(I.text[lang]).filter((k) => I.text[lang][k] !== k)]);
for (const pg of PAGS) {
  const res = {};
  for (const lang of ["en", "pt", "es"]) {
    const p = await abre("/" + pg + ".html?lang=" + lang, true);
    res[lang] = await p.evaluate(() => ({ h1: document.querySelector("h1").textContent, title: document.title, lang: document.documentElement.lang, sched: document.querySelector("main .js-sched").getAttribute("href"),
      home: [...document.querySelectorAll("main .js-home")].map((a) => a.getAttribute("href")), cur: (document.querySelector('.nav__list a[aria-current="page"]') || {}).textContent || "", largura: document.documentElement.scrollWidth <= innerWidth }));
    res[lang].erros = p.erros; res[lang].ingles = lang === "en" ? [] : await emIngles(p, lang);
    if (lang === "pt") await p.screenshot({ path: OUT + "/pg-" + pg + ".png" });
    if (lang === "pt" && pg === "formation") { await p.locator(".page-faq").scrollIntoViewIfNeeded(); await p.screenshot({ path: OUT + "/pg-formation-faq.png" }); }
    await p.context().close();
  }
  const semErro = ["en", "pt", "es"].every((l) => !res[l].erros.length), trad = I.pages[pg];
  ok(semErro, pg + ": abre sem erro nos três idiomas" + (semErro ? "" : " -> " + JSON.stringify(res.en.erros.concat(res.pt.erros))));
  ok(res.pt.title === trad.pt.title && res.es.title === trad.es.title && res.en.title === trad.en.title && res.pt.h1 !== res.en.h1 && res.es.h1 !== res.en.h1 && res.pt.lang === "pt-BR", pg + ": título e H1 no idioma certo");
  ok(!res.pt.ingles.length && !res.es.ingles.length, pg + ": nada ficou em inglês" + (res.pt.ingles.length || res.es.ingles.length ? " -> " + JSON.stringify(res.pt.ingles.concat(res.es.ingles).slice(0, 4)) : ""));
  ok(res.pt.sched === "schedule.html?lang=pt" && res.pt.home.some((h) => /^index\.html\?lang=pt.*#contact$/.test(h)) && res.pt.largura, pg + ": botões de agendar e de contato, mantendo o idioma, sem barra lateral");
}
{ // home -> páginas
  const p = await abre("/index.html?lang=pt", false);
  const v = await p.evaluate(() => ({ menu: [...document.querySelectorAll(".nav__list a.js-pg")].filter((a) => !a.closest("[hidden]")).map((a) => a.getAttribute("href")), mais: [...document.querySelectorAll("main a.link-more")].filter((a) => !a.hidden && !a.closest("[hidden]")).map((a) => a.textContent.trim() + "|" + a.getAttribute("href")), rodape: [...document.querySelectorAll("footer a.js-pg")].length }));
  ok(v.menu.join() === "formation.html?lang=pt,registered-agent.html?lang=pt,us-expansion.html?lang=pt,about.html?lang=pt", "Home: os links do menu abrem as páginas (Business Loan escondido)");
  ok(v.mais.length === 9 && v.mais.every((m) => /^Saiba mais\|[a-z-]+\.html\?lang=pt$/.test(m)) && ["formation", "registered-agent", "compliance", "tax", "us-expansion", "paraguay", "real-estate", "about"].every((k) => v.mais.some((m) => m.includes(k + ".html"))) && !v.mais.some((m) => m.includes("business-loan")), "Home: cada seção tem o botão Saiba mais (o de financiamento fica escondido)");
  ok(p.erros.length === 0, "Home sem erro de script"); await p.context().close();
  const q = await abre("/index.html?lang=pt", true);
  ok(await q.evaluate(() => !document.querySelector(".js-loan-li").hidden && !document.querySelector("[data-loan-more]").hidden && document.querySelector(".js-loan-li a").getAttribute("href") === "business-loan.html?lang=pt"), "Home com a chave ligada: Business Loan no menu e Saiba mais levam à página"); await q.context().close();
  const r = await abre("/business-loan.html?lang=pt", false); await r.waitForURL("**/index.html#financing"); ok(true, "business-loan.html com a chave desligada volta para a home"); await r.context().close();
  const s = await abre("/tax.html?lang=es", true); await s.click("main .page-hero .js-home[data-h=contact]"); await s.waitForURL("**/index.html?lang=es&assist=EIN%20%2F%20ITIN#contact"); await s.waitForTimeout(500);
  ok(await s.evaluate(() => document.querySelector("#f-assist").value === "EIN / ITIN" && document.documentElement.lang === "es"), "Da página para o contato: chega na home no mesmo idioma, com o assunto já escolhido"); await s.context().close();
  const m = await abre("/formation.html?lang=pt", true); await m.setViewportSize({ width: 390, height: 800 }); await m.waitForTimeout(300);
  ok(await m.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "No celular a página não estoura a largura"); await m.screenshot({ path: OUT + "/pg-formation-cel.png" }); await m.context().close();
}
await b.close();
console.log(falhas ? "\n" + falhas + " falha(s)" : "\nTudo certo");
process.exit(falhas ? 1 : 0);
