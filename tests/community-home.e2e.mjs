// Comunidade · página inicial: cabeçalho, coluna da esquerda (filtros + últimas avaliações), cards em linhas de quatro e cards "Em breve".
//   1. python3 tests/serve.py 8113   2. node tests/community-home.e2e.mjs [http://localhost:8113] [pasta-capturas]
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const BASE = process.argv[2] || "http://localhost:8113", OUT = process.argv[3] || ".";
let falhas = 0; const ok = (c, n) => { console.log((c ? "✓ " : "✗ ") + n); if (!c) falhas++; };
const id = (n) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
const P = (i, o) => ({ id: id(i), kind: "company", display_name: "Empresa " + i, headline: "Chamada " + i, area: "accounting", city: "Miami", state: "FL", country: "US", languages: ["pt", "en"], rating: null, reviews: 0, ...o });
const TODOS = [P(1, { area: "logistics", city: "Orlando", country: "BR", languages: ["es"], rating: 3, reviews: 1 }), P(2, { rating: 5, reviews: 1 }), P(3, { kind: "professional", display_name: "Ana Souza" }), P(4, { area: "logistics" }), P(5), P(6, { city: "Tampa", rating: 2, reviews: 1 })];
const AVAL = [{ profile_id: id(2), profile: "Empresa 2", author: "Carlos M.", rating: 5, comment: "Atendimento muito bom.", at: "2026-12-10T12:00:00Z" }];
const TODAS = [...AVAL, { profile_id: id(1), profile: "Empresa 1", author: "Ana P.", rating: 3, comment: "Bom, mas demorou.", at: "2026-12-08T12:00:00Z" }, { profile_id: id(6), profile: "Empresa 6", author: "João R.", rating: 2, comment: "Não gostei.", at: "2026-12-07T12:00:00Z" }];
const b = await chromium.launch();
async function abre(lista, aval, vp, lang) {
  const ctx = await b.newContext({ viewport: vp || { width: 1366, height: 800 } }); const p = await ctx.newPage();
  p.on("pageerror", (e) => { console.log("pageerror:", e.message); falhas++; });
  await ctx.route("**/rest/v1/rpc/community_on", (r) => r.fulfill({ json: true }));
  await ctx.route("**/rest/v1/rpc/community_list", (r) => r.fulfill({ json: lista }));
  await ctx.route("**/rest/v1/rpc/community_latest_reviews", (r) => r.fulfill({ json: aval }));
  await ctx.route("**/rest/v1/rpc/community_reviews_all", (r) => r.fulfill({ json: aval.length ? TODAS : [] }));
  await ctx.route("**/rest/v1/rpc/community_profile", (r) => r.fulfill({ json: { ...lista[0], bio: "x", reviews: [] } }));
  await p.goto(BASE + "/community.html?lang=" + (lang || "pt")); await p.waitForSelector(".cm-card"); await p.waitForTimeout(400);
  return p;
}
try {
  let p = await abre(TODOS, AVAL);
  const g = await p.evaluate(() => { const r = (s) => document.querySelector(s).getBoundingClientRect(), h = r(".cm-hero"), s = r(".cm-side"), l = r(".cm-lista"); const tops = [...document.querySelectorAll(".cm-grade > li")].map((x) => Math.round(x.getBoundingClientRect().top));
    return { hero: document.querySelector(".cm-hero h1").textContent, img: getComputedStyle(document.querySelector(".cm-hero")).backgroundImage.includes("hero.svg"), esq: s.right <= l.left && s.top >= h.bottom + 12, linha1: tops.filter((t) => t === tops[0]).length, fixo: document.querySelector(".cm-tela").getBoundingClientRect().bottom <= innerHeight + 1,
      rot: [document.querySelector("#cm-q").placeholder, ...[...document.querySelectorAll(".cm-side__filtros select")].map((x) => x.options[0].textContent)].join("|"), semTitulo: !document.querySelector(".cm-side__filtros h2") && !document.querySelector("#cm-filtro") && [...document.querySelectorAll(".cm-side__filtros label")].every((x) => x.offsetWidth <= 1), areas: [...document.querySelectorAll("#cm-area option")].map((o) => o.textContent).join("|"), cid: [...document.querySelectorAll("#cm-city option")].map((o) => o.textContent).join("|"),
      ult: document.querySelector(".cm-side__ult").innerText, ordem: document.querySelector(".cm-side__filtros").getBoundingClientRect().bottom <= document.querySelector(".cm-side__ult").getBoundingClientRect().top + 1, breve: document.querySelectorAll(".cm-card--breve").length }; });
  ok(g.hero === "Comunidade" && g.img && g.esq, "cabeçalho com título e imagem; coluna dos filtros à esquerda dos cards, com espaço abaixo do cabeçalho");
  ok(g.linha1 === 3 && g.fixo && g.breve === 0, "cards em linhas de três, na primeira tela; com três perfis ou mais não há card de exemplo (" + g.linha1 + ")");
  ok(g.rot === "Empresa ou profissional|Área de atuação|Cidade|País|Idioma|Avaliação" && g.semTitulo && g.areas === "Área de atuação|Financiamento imobiliário|Financiamento comercial|Contabilidade e impostos|Advocacia|Imóveis (corretagem)|Seguros|Logística e importação|Marketing e tecnologia|Consultoria empresarial|Outros" && g.cid === "Cidade|Miami, FL|Orlando, FL|Tampa, FL", "filtros sem título e sem rótulo em cima, com o nome dentro do campo: busca, área (lista fechada), cidade, país, idioma e avaliação; sem o seletor de tipo (" + g.rot + ")");
  ok(g.ordem && /Últimas avaliações/.test(g.ult) && /Atendimento muito bom\./.test(g.ult) && /Carlos M\. · Empresa 2/.test(g.ult) && !/@/.test(g.ult), "embaixo dos filtros, depois da divisão: últimas avaliações com estrelas, trecho, quem avaliou e o perfil");
  await p.screenshot({ path: OUT + "/comunidade-home.png" });
  await p.selectOption("#cm-area", "logistics"); ok(await p.locator(".cm-card").count() === 2 && (await p.textContent("#cm-total")) === "2 perfis" && await p.locator("#cm-limpar").isVisible(), "filtro por área");
  await p.selectOption("#cm-city", "Orlando, FL"); ok(await p.locator(".cm-card").count() === 1 && (await p.textContent(".cm-card")).includes("Empresa 1"), "área + cidade juntas");
  await p.selectOption("#cm-area", ""); await p.selectOption("#cm-city", ""); await p.selectOption("#cm-pais", "BR"); ok(await p.locator(".cm-card").count() === 1, "filtro por país"); await p.selectOption("#cm-pais", ""); await p.selectOption("#cm-idioma", "es"); ok(await p.locator(".cm-card").count() === 1 && (await p.textContent(".cm-card")).includes("Empresa 1"), "filtro por idioma"); await p.selectOption("#cm-idioma", ""); await p.fill("#cm-q", "ana"); ok(await p.locator(".cm-card").count() === 1 && (await p.textContent(".cm-card")).includes("Ana Souza"), "busca por nome");
  await p.click("#cm-limpar"); ok((await p.textContent("#cm-total")) === "6 perfis" && await p.locator("#cm-limpar").isHidden() && await p.inputValue("#cm-q") === "", "Limpar filtros volta a mostrar todos");
  await p.selectOption("#cm-nota", "4"); const n4 = await p.textContent("#cm-total"); await p.selectOption("#cm-nota", "3"); const n3 = await p.textContent("#cm-total"); await p.selectOption("#cm-nota", "any"); const nA = await p.textContent("#cm-total"); await p.selectOption("#cm-nota", "");
  ok(n4 === "1 perfil" && n3 === "2 perfis" && nA === "3 perfis" && (await p.locator("#cm-nota option").allTextContents()).join("|") === "Avaliação|4 estrelas ou mais|3 estrelas ou mais|Com avaliações", "filtro por avaliação: 4 ou mais, 3 ou mais e com avaliações (" + [n4, n3, nA].join(", ") + ")");
  ok((await p.textContent("#cm-vertodas")) === "Ver todas" && await p.locator("#cm-modo").isHidden(), "botão Ver todas no bloco das últimas avaliações");
  await p.click("#cm-vertodas"); await p.waitForSelector(".cm-rcard");
  const tv = await p.evaluate(() => ({ titulo: document.querySelector("#cm-modo h2").textContent, voltar: document.querySelector("#cm-voltar").textContent, n: document.querySelectorAll(".cm-rcard").length, perfis: document.querySelectorAll("button.cm-card").length, total: document.querySelector("#cm-total").textContent, c1: document.querySelector(".cm-rcard").innerText.replace(/\n+/g, " | "), fixo: document.querySelector(".cm-tela").getBoundingClientRect().bottom <= innerHeight + 1, sobra: [...document.querySelectorAll(".cm-rcard")].every((c) => c.scrollHeight <= c.clientHeight + 1) }));
  ok(tv.titulo === "Todas as avaliações" && tv.n === 3 && tv.perfis === 0 && tv.total === "3 avaliações" && /Atendimento muito bom\. \| Carlos M\. · 10 de dez\.? de 2026 \| Empresa 2/.test(tv.c1) && !/@/.test(tv.c1) && tv.fixo && tv.sobra, "Ver todas: o lado direito mostra todas as avaliações em cards, com estrelas, comentário, quem avaliou, data e a empresa (" + tv.c1 + ")");
  await p.screenshot({ path: OUT + "/comunidade-avaliacoes.png" });
  await p.selectOption("#cm-nota", "3"); const a3 = await p.locator(".cm-rcard").count(); await p.selectOption("#cm-nota", ""); await p.selectOption("#cm-area", "logistics"); const aL = await p.locator(".cm-rcard").count(); await p.selectOption("#cm-area", ""); await p.fill("#cm-q", "ana"); const aQ = await p.locator(".cm-rcard").count(); await p.fill("#cm-q", "zzz"); const vazio = await p.textContent("#cm-grade"); await p.click("#cm-limpar");
  ok(a3 === 2 && aL === 1 && aQ === 1 && /Nenhuma avaliação com esses filtros/.test(vazio) && await p.locator(".cm-rcard").count() === 3, "na tela de avaliações os filtros da coluna também valem (nota, área e busca)");
  await p.click(".cm-rcard__perfil"); await p.waitForSelector(".cm-perfil__nome"); await p.click(".cm-fechar"); ok(await p.locator(".cm-rcard").count() === 3, "a empresa da avaliação abre o perfil, e ao fechar a tela de avaliações continua");
  await p.click("#cm-voltar"); ok(await p.locator("#cm-modo").isHidden() && await p.locator("button.cm-card").count() > 0 && (await p.textContent("#cm-total")) === "6 perfis", "Voltar para as empresas mostra a lista de novo");
  await p.click(".cm-ult__perfil"); await p.waitForSelector(".cm-perfil__nome"); ok(true, "clicar no perfil de uma avaliação abre o perfil");
  await p.context().close();

  p = await abre([TODOS[0]], []);
  const u = await p.evaluate(() => ({ cards: document.querySelectorAll(".cm-grade > li").length, breve: [...document.querySelectorAll(".cm-card--breve")].map((c) => c.innerText.replace(/\n+/g, " | ")), clic: document.querySelectorAll("button.cm-card").length, ult: document.querySelector("#cm-ult").innerText, total: document.querySelector("#cm-total").textContent,
    linha: new Set([...document.querySelectorAll(".cm-grade > li")].map((x) => Math.round(x.getBoundingClientRect().top))).size, cabe: [...document.querySelectorAll(".cm-grade > li")].every((x) => x.getBoundingClientRect().bottom <= document.querySelector("#cm-grade").getBoundingClientRect().bottom + 1) && document.querySelector("#cm-pager").hidden }));
  ok(u.cards % 3 === 0 && u.cards >= 6 && u.breve.length === u.cards - 1 && u.clic === 1 && u.linha === u.cards / 3 && u.cabe && u.breve.every((t) => /^EM BREVE \| Sua empresa aqui$/i.test(t)) && u.total === "1 perfil", "com um perfil só: os cards \"Em breve\" preenchem todas as linhas que cabem na tela, sem nome de empresa e sem abrir nada (" + u.breve[0] + ")");
  ok(/Ainda não há avaliações/.test(u.ult), "sem avaliações publicadas, o bloco avisa");
  await p.screenshot({ path: OUT + "/comunidade-home-1.png" });
  await p.click("#cm-vertodas"); await p.waitForSelector(".cm-vazio"); ok(/Ainda não há avaliações/.test(await p.textContent("#cm-grade")) && await p.locator(".cm-card--breve").count() === 0, "Ver todas sem avaliações mostra o aviso"); await p.click("#cm-voltar");
  await p.fill("#cm-q", "empresa"); ok(await p.locator(".cm-card--breve").count() === 0, "com filtro ligado os cards de exemplo somem");
  await p.context().close();

  for (const [l, h, s] of [["en", "Community", "COMING SOON | Your company here"], ["es", "Comunidad", "PRÓXIMAMENTE | Su empresa aquí"]]) {
    p = await abre([TODOS[0]], [], null, l);
    const t = await p.evaluate(() => [document.querySelector(".cm-hero h1").textContent, document.querySelector(".cm-card--breve").innerText.replace(/\n+/g, " | "), document.querySelector(".cm-side").innerText].join(" ## "));
    ok(t.startsWith(h + " ## " + s) && (l === "en" ? /Latest reviews/ : /Últimas reseñas/).test(t), "página em " + l); await p.context().close();
  }
  p = await abre([TODOS[0]], AVAL, { width: 390, height: 800 });
  const m = await p.evaluate(() => { const y = (s) => document.querySelector(s).getBoundingClientRect().top; return { larg: document.scrollingElement.scrollWidth <= innerWidth + 1, ordem: y(".cm-hero") < y(".cm-side__filtros") && y(".cm-side__filtros") < y(".cm-lista") && y(".cm-lista") < y(".cm-side__ult"), cards: document.querySelectorAll(".cm-grade > li").length }; });
  ok(m.larg && m.ordem && m.cards === 3, "celular: cabeçalho, filtros, cards e últimas avaliações, um embaixo do outro, sem rolagem horizontal");
  await p.screenshot({ path: OUT + "/comunidade-home-m.png", fullPage: true });
} catch (e) { console.log("erro:", e.message); falhas++; }
await b.close();
console.log(falhas ? falhas + " falha(s)" : "tudo certo"); process.exit(falhas ? 1 : 0);
