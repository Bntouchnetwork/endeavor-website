// Comunidade · página inicial: cabeçalho, coluna da esquerda (filtros + últimas avaliações), cards em linhas de quatro e cards "Em breve".
//   1. python3 tests/serve.py 8113   2. node tests/community-home.e2e.mjs [http://localhost:8113] [pasta-capturas]
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const BASE = process.argv[2] || "http://localhost:8113", OUT = process.argv[3] || ".";
let falhas = 0; const ok = (c, n) => { console.log((c ? "✓ " : "✗ ") + n); if (!c) falhas++; };
const id = (n) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
const P = (i, o) => ({ id: id(i), kind: "company", display_name: "Empresa " + i, headline: "Chamada " + i, area: "accounting", city: "Miami", state: "FL", country: "US", languages: ["pt", "en"], rating: null, reviews: 0, ...o });
const TODOS = [P(1, { area: "logistics", city: "Orlando", country: "BR", languages: ["es"] }), P(2), P(3, { kind: "professional", display_name: "Ana Souza" }), P(4, { area: "logistics" }), P(5), P(6, { city: "Tampa" })];
const AVAL = [{ profile_id: id(2), profile: "Empresa 2", author: "Carlos M.", rating: 5, comment: "Atendimento muito bom.", at: "2026-12-10T12:00:00Z" }];
const b = await chromium.launch();
async function abre(lista, aval, vp, lang) {
  const ctx = await b.newContext({ viewport: vp || { width: 1366, height: 800 } }); const p = await ctx.newPage();
  p.on("pageerror", (e) => { console.log("pageerror:", e.message); falhas++; });
  await ctx.route("**/rest/v1/rpc/community_on", (r) => r.fulfill({ json: true }));
  await ctx.route("**/rest/v1/rpc/community_list", (r) => r.fulfill({ json: lista }));
  await ctx.route("**/rest/v1/rpc/community_latest_reviews", (r) => r.fulfill({ json: aval }));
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
  ok(g.linha1 === 4 && g.fixo && g.breve === 0, "cards em linhas de quatro, na primeira tela; com quatro perfis ou mais não há card de exemplo (" + g.linha1 + ")");
  ok(g.rot === "Empresa ou profissional|Área de atuação|Cidade|País|Idioma" && g.semTitulo && g.areas === "Área de atuação|Financiamento imobiliário|Financiamento comercial|Contabilidade e impostos|Advocacia|Imóveis (corretagem)|Seguros|Logística e importação|Marketing e tecnologia|Consultoria empresarial|Outros" && g.cid === "Cidade|Miami, FL|Orlando, FL|Tampa, FL", "filtros sem título e sem rótulo em cima, com o nome dentro do campo: busca, área (lista fechada), cidade, país e idioma; sem o seletor de tipo (" + g.rot + ")");
  ok(g.ordem && /Últimas avaliações/.test(g.ult) && /Atendimento muito bom\./.test(g.ult) && /Carlos M\. · Empresa 2/.test(g.ult) && !/@/.test(g.ult), "embaixo dos filtros, depois da divisão: últimas avaliações com estrelas, trecho, quem avaliou e o perfil");
  await p.screenshot({ path: OUT + "/comunidade-home.png" });
  await p.selectOption("#cm-area", "logistics"); ok(await p.locator(".cm-card").count() === 2 && (await p.textContent("#cm-total")) === "2 perfis" && await p.locator("#cm-limpar").isVisible(), "filtro por área");
  await p.selectOption("#cm-city", "Orlando, FL"); ok(await p.locator(".cm-card").count() === 1 && (await p.textContent(".cm-card")).includes("Empresa 1"), "área + cidade juntas");
  await p.selectOption("#cm-area", ""); await p.selectOption("#cm-city", ""); await p.selectOption("#cm-pais", "BR"); ok(await p.locator(".cm-card").count() === 1, "filtro por país"); await p.selectOption("#cm-pais", ""); await p.selectOption("#cm-idioma", "es"); ok(await p.locator(".cm-card").count() === 1 && (await p.textContent(".cm-card")).includes("Empresa 1"), "filtro por idioma"); await p.selectOption("#cm-idioma", ""); await p.fill("#cm-q", "ana"); ok(await p.locator(".cm-card").count() === 1 && (await p.textContent(".cm-card")).includes("Ana Souza"), "busca por nome");
  await p.click("#cm-limpar"); ok((await p.textContent("#cm-total")) === "6 perfis" && await p.locator("#cm-limpar").isHidden() && await p.inputValue("#cm-q") === "", "Limpar filtros volta a mostrar todos");
  await p.click(".cm-ult__perfil"); await p.waitForSelector(".cm-perfil__nome"); ok(true, "clicar no perfil de uma avaliação abre o perfil");
  await p.context().close();

  p = await abre([TODOS[0]], []);
  const u = await p.evaluate(() => ({ cards: document.querySelectorAll(".cm-grade > li").length, breve: [...document.querySelectorAll(".cm-card--breve")].map((c) => c.innerText.replace(/\n+/g, " | ")), clic: document.querySelectorAll("button.cm-card").length, ult: document.querySelector("#cm-ult").innerText, total: document.querySelector("#cm-total").textContent,
    linha: new Set([...document.querySelectorAll(".cm-grade > li")].map((x) => Math.round(x.getBoundingClientRect().top))).size }));
  ok(u.cards === 4 && u.breve.length === 3 && u.clic === 1 && u.linha === 1 && u.breve.every((t) => /^EM BREVE \| Sua empresa aqui$/i.test(t)) && u.total === "1 perfil", "com um perfil só: três cards \"Em breve\" completam a linha de quatro, sem nome de empresa e sem abrir nada (" + u.breve[0] + ")");
  ok(/Ainda não há avaliações/.test(u.ult), "sem avaliações publicadas, o bloco avisa");
  await p.screenshot({ path: OUT + "/comunidade-home-1.png" });
  await p.fill("#cm-q", "empresa"); ok(await p.locator(".cm-card--breve").count() === 0, "com filtro ligado os cards de exemplo somem");
  await p.context().close();

  for (const [l, h, s] of [["en", "Community", "COMING SOON | Your company here"], ["es", "Comunidad", "PRÓXIMAMENTE | Su empresa aquí"]]) {
    p = await abre([TODOS[0]], [], null, l);
    const t = await p.evaluate(() => [document.querySelector(".cm-hero h1").textContent, document.querySelector(".cm-card--breve").innerText.replace(/\n+/g, " | "), document.querySelector(".cm-side").innerText].join(" ## "));
    ok(t.startsWith(h + " ## " + s) && (l === "en" ? /Latest reviews/ : /Últimas reseñas/).test(t), "página em " + l); await p.context().close();
  }
  p = await abre([TODOS[0]], AVAL, { width: 390, height: 800 });
  const m = await p.evaluate(() => { const y = (s) => document.querySelector(s).getBoundingClientRect().top; return { larg: document.scrollingElement.scrollWidth <= innerWidth + 1, ordem: y(".cm-hero") < y(".cm-side__filtros") && y(".cm-side__filtros") < y(".cm-lista") && y(".cm-lista") < y(".cm-side__ult"), cards: document.querySelectorAll(".cm-grade > li").length }; });
  ok(m.larg && m.ordem && m.cards === 4, "celular: cabeçalho, filtros, cards e últimas avaliações, um embaixo do outro, sem rolagem horizontal");
  await p.screenshot({ path: OUT + "/comunidade-home-m.png", fullPage: true });
} catch (e) { console.log("erro:", e.message); falhas++; }
await b.close();
console.log(falhas ? falhas + " falha(s)" : "tudo certo"); process.exit(falhas ? 1 : 0);
