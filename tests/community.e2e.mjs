// Comunidade (página pública): diretório, filtro, busca, perfil, contato e avaliação.
//   1. python3 tests/serve.py 8113   2. node tests/community.e2e.mjs [http://localhost:8113] [pasta-capturas]
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const BASE = process.argv[2] || "http://localhost:8113", OUT = process.argv[3] || ".";
let falhas = 0; const ok = (c, m) => { console.log((c ? "✓ " : "✗ ") + m); if (!c) falhas++; };
const id = (n) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
const PERFIS = Array.from({ length: 11 }, (_, i) => ({ id: id(i + 1), kind: i % 3 === 2 ? "professional" : "company", display_name: i % 3 === 2 ? "Ana Souza " + (i + 1) : "Acme Logistics " + (i + 1), headline: "Importação e exportação entre o Brasil e os EUA, com armazém em Orlando.", area: i % 2 ? "accounting" : "logistics", country: i % 2 ? "US" : "BR", languages: i % 2 ? ["pt", "en"] : ["es"], city: i % 2 ? "Miami" : "Orlando", state: "FL", website: "https://example.com", photo_path: null, logo_path: null, banner_path: i === 2 ? id(3) + "/banner.png" : null, rating: i ? 4.5 : null, reviews: i ? 3 : 0 }));
const PERFIL = { phone: "(888) 694-5458", whatsapp: "(407) 555-0100", address: "4700 Millenia Blvd. Suite 500", zip: "32839", license: "NMLS #2544747", ...PERFIS[1], bio: "Somos uma empresa de logística.\nAtendemos importadores brasileiros desde 2019.", reviews: [1, 2, 3].map((n) => ({ id: "r" + n, author: "Carlos M.", rating: 6 - n, comment: "Atendimento muito bom " + n, at: "2026-10-0" + n + "T12:00:00Z", reply: n === 1 ? "Obrigado!" : null })) };
const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1366, height: 800 } }); const p = await ctx.newPage();
const enviados = []; let ligada = true;
await ctx.route("**/rest/v1/rpc/community_on", (r) => r.fulfill({ json: ligada }));
await ctx.route("**/rest/v1/rpc/community_list", (r) => r.fulfill({ json: PERFIS }));
await ctx.route("**/rest/v1/rpc/community_profile", (r) => r.fulfill({ json: PERFIL }));
await ctx.route("**/functions/v1/crm", (r) => { enviados.push(JSON.parse(r.request().postData() || "{}")); r.fulfill({ json: { ok: true } }); });
p.on("pageerror", (e) => { console.log("pageerror:", e.message); falhas++; });
const semRolar = () => p.evaluate(() => document.scrollingElement.scrollHeight <= innerHeight + 1 && document.scrollingElement.scrollWidth <= innerWidth + 1);
try {
  await p.setViewportSize({ width: 1366, height: 760 });
  await p.goto(BASE + "/community.html?lang=pt"); await p.waitForSelector(".cm-card");
  const g = await p.evaluate(() => ({ h1: document.querySelector("h1").textContent, cards: document.querySelectorAll(".cm-card").length, pg: document.querySelector("#cm-pg").textContent, pager: !document.querySelector("#cm-pager").hidden, total: document.querySelector("#cm-total").textContent, email: /@/.test(document.querySelector("#cm-grade").textContent) }));
  ok(g.h1 === "Comunidade" && g.cards >= 4 && g.cards < 11 && g.pager && /^1\/\d$/.test(g.pg) && g.total === "11 perfis" && !g.email, "diretório: cards em páginas com flechas, sem e-mail de ninguém (" + JSON.stringify(g) + ")");
  await p.waitForTimeout(600);
  const topo = await p.evaluate(() => ({ menu: [...document.querySelectorAll("#site-header .nav__list a")].filter((a) => !a.closest("[hidden]")).map((a) => a.textContent.trim()), logo: document.querySelector("#site-header a.brand").getAttribute("href"), atual: (document.querySelector('#site-header a[aria-current="page"]') || {}).textContent || "",
    rodape: !!document.querySelector("footer.site-footer"), tela: document.querySelector(".cm-tela").getBoundingClientRect().bottom <= innerHeight + 1, larg: document.scrollingElement.scrollWidth <= innerWidth + 1, ende: location.pathname + location.search, titulo: document.title }));
  ok(topo.menu.includes("Abrir Empresa") && topo.menu.includes("Sobre") && topo.menu.includes("Contato") && topo.logo === "./" && topo.atual.trim() === "Comunidade", "Comunidade com o topo do site: logo para a home, menu completo em português e Comunidade marcada (" + topo.menu.join(", ") + ")");
  ok(topo.rodape && topo.tela && topo.larg, "a lista cabe na primeira tela, abaixo do topo, e o rodapé do site vem depois");
  ok(topo.ende === "/community" && topo.titulo === "Comunidade | Endeavor Business Hub", "endereço limpo (/community) e título em português");
  await p.screenshot({ path: OUT + "/comunidade-topo.png" });
  const c1 = await p.textContent(".cm-card"); ok(c1.includes("Acme Logistics 1") && c1.includes("Logística e importação · Orlando, FL") && c1.includes("Importação e exportação") && !c1.includes("sem avaliações") && await p.locator(".cm-card").first().locator(".cm-star").count() === 5 && await p.locator(".cm-card").first().locator(".cm-star.is-on, .cm-star.is-half").count() === 0 && (await p.locator(".cm-card").first().locator(".cm-stars").getAttribute("aria-label")) === "Ainda sem avaliações" && (await p.textContent(".cm-grade li:nth-child(2) .cm-card")).includes("4.5 · 3 avaliações"), "card: nome, área com a cidade, trecho de descrição e média das avaliações; sem avaliações mostra as cinco estrelas vazias");
  ok(await p.locator(".cm-card__ban, .cm-card--ban").count() === 0 && await p.evaluate(() => [...document.querySelectorAll(".cm-card")].every((c) => c.scrollHeight <= c.clientHeight + 1 && c.offsetWidth > c.offsetHeight && c.querySelector(".cm-avatar").getBoundingClientRect().right <= c.querySelector(".cm-card__nome").getBoundingClientRect().left && c.querySelector(".cm-card__txt").getBoundingClientRect().top >= c.querySelector(".cm-avatar").getBoundingClientRect().bottom && Math.abs(c.querySelector(".cm-card__txt").getBoundingClientRect().left - c.querySelector(".cm-avatar").getBoundingClientRect().left) <= 1)), "card da lista deitado: logo e nome na mesma linha, trecho de descrição embaixo do logo na largura toda, e sem banner, mesmo para quem tem banner (ele aparece só no perfil aberto)");
  await p.screenshot({ path: OUT + "/comunidade.png" });
  await p.click("#cm-prox"); ok((await p.textContent("#cm-pg")).startsWith("2/"), "flecha passa para a página seguinte");
  await p.selectOption("#cm-area", "accounting"); ok((await p.textContent("#cm-total")) === "5 perfis" && (await p.textContent("#cm-grade")).includes("Contabilidade e impostos") && !(await p.textContent("#cm-grade")).includes("Logística"), "filtro por área de atuação");
  await p.selectOption("#cm-area", ""); await p.selectOption("#cm-pais", "BR"); const nBR = await p.locator("#cm-total").textContent(); await p.selectOption("#cm-pais", ""); await p.selectOption("#cm-idioma", "en"); ok(nBR === "6 perfis" && (await p.textContent("#cm-total")) === "5 perfis" && (await p.locator("#cm-pais option").allTextContents()).join("|") === "País|Brasil|Estados Unidos" && (await p.locator("#cm-idioma option").allTextContents()).join("|") === "Idioma|Português|Inglês|Espanhol", "filtros por país e por idioma"); await p.selectOption("#cm-idioma", "");
  await p.fill("#cm-q", "miami"); { const n = +(await p.textContent("#cm-total")).split(" ")[0]; ok(n === 5, "busca por cidade (" + n + " " + await p.evaluate(() => [document.querySelector("#cm-grade").clientHeight, document.querySelector("#cm-grade").style.cssText, document.querySelector("#cm-pg").textContent, document.querySelector("#cm-total").textContent].join("|")) + ")"); }
  await p.fill("#cm-q", "zzzz"); ok((await p.textContent("#cm-grade")).includes("Nenhum perfil encontrado"), "busca sem resultado mostra o aviso");
  await p.setViewportSize({ width: 1366, height: 800 }); await p.waitForTimeout(300);
  await p.fill("#cm-q", "Acme Logistics 2"); await p.click(".cm-card"); await p.waitForSelector(".cm-perfil #cm-fc");
  const pf = await p.textContent(".cm-perfil");
  ok(pf.includes("Acme Logistics 2") && pf.includes("Somos uma empresa de logística.") && pf.includes("Site") && !/@/.test(pf) && /[?&]p=/.test(p.url()) && await p.locator(".cm-banner").count() === 1, "clicar no card abre o perfil: banner, nome, dados, bio, contato e avaliações, sem e-mail");
  const dados = await p.evaluate(() => ({ t: (document.querySelector(".cm-dados") || {}).innerText || "", tel: (document.querySelector('.cm-dados a[href^="tel:"]') || { getAttribute() {} }).getAttribute("href"), wa: (document.querySelector('.cm-dados__wa a') || { getAttribute() {} }).getAttribute("href"), site: (document.querySelector('.cm-dados a[href^="https://example.com"]') || {}).textContent, ordem: [...document.querySelectorAll(".cm-dados dt")].map((d) => d.textContent).join(","), umPorLinha: new Set([...document.querySelectorAll(".cm-dados > div")].map((d) => Math.round(d.getBoundingClientRect().top))).size === 7, naInfo: !!document.querySelector(".cm-bio + .cm-dados") && !document.querySelector(".cm-perfil__info .cm-dados"), aval: (document.querySelector(".cm-perfil__aval") || {}).innerText || "" }));
  ok(/Telefone\s*\(888\) 694-5458/i.test(dados.t) && /Endereço\s*4700 Millenia Blvd\. Suite 500, [A-Za-z ]+, FL 32839/i.test(dados.t) && /Licença\s*NMLS #2544747/i.test(dados.t) && /Site\s*example\.com/i.test(dados.t) && dados.site === "example.com" && !/site/i.test(dados.aval) && dados.tel === "tel:8886945458" && dados.wa === "https://wa.me/14075550100" && dados.naInfo && dados.ordem === "Telefone,WhatsApp,Site,Licença,Endereço,País,Idiomas" && /País\s*Estados Unidos/i.test(dados.t) && /Idiomas\s*Português, Inglês/i.test(dados.t) && dados.umPorLinha, "perfil aberto: depois do Sobre, um embaixo do outro: telefone, WhatsApp, site, licença e endereço (o site saiu de perto das avaliações) (" + dados.t.replace(/\n/g, " ") + ")");
  await p.screenshot({ path: OUT + "/comunidade-perfil.png" });
  await p.screenshot({ path: OUT + "/comunidade-perfil.png" });
  await p.click('#cm-fc button[type="submit"]'); ok((await p.textContent("#cm-cmsg")).includes("Preencha"), "contato vazio é recusado");
  await p.fill("#cm-cn", "Maria Teste"); await p.fill("#cm-ce", "maria@example.com"); await p.fill("#cm-cm", "Olá, gostaria de um orçamento de frete.");
  await p.click('#cm-fc button[type="submit"]'); await p.waitForSelector("#cm-cmsg.cm-msg--ok");
  const env = enviados.pop();
  ok(env && env.public === "community_contact" && env.profile_id === PERFIL.id && env.email === "maria@example.com" && env.website === "" && env.elapsed_ms > 0, "mensagem enviada ao servidor com o campo isca vazio e o tempo de preenchimento");
  const hAntes = await p.evaluate(() => document.querySelector(".cm-perfil").offsetHeight);
  await p.click("#cm-t-r"); const rl = await p.textContent("#cm-rl");
  ok(Math.abs(await p.evaluate(() => document.querySelector(".cm-perfil").offsetHeight) - hAntes) <= 1, "trocar para a aba Avaliações não muda o tamanho da janela do perfil");
  ok(rl.includes("Carlos M.") && rl.includes("Resposta de Acme Logistics 2") && await p.locator("#cm-rl .cm-aval").count() === 2 && (await p.textContent("#cm-rn")) === "1/2", "avaliações em páginas, com a resposta do perfil");
  await p.click("#cm-rb"); ok((await p.textContent("#cm-rf")).includes("entre primeiro no seu portal") && await p.locator('#cm-rf a[href^="login.html"]').count() === 1, "avaliar sem estar logado pede o login");
  await p.keyboard.press("Escape"); ok(await p.locator("#cm-veu").isHidden() && !/[?&]p=/.test(p.url()), "Esc fecha o perfil");
  for (const [l, t] of [["en", "Community"], ["es", "Comunidad"]]) { await p.goto(BASE + "/community.html?lang=" + l); await p.waitForSelector(".cm-card"); ok((await p.textContent("h1")) === t, "página em " + l); }
  // trocar o idioma pelo menu do topo recarrega a página inteira no idioma novo
  await p.click("#lang-toggle"); await p.click('#lang-menu [data-lang="pt"]'); await p.waitForFunction(() => document.querySelector("h1") && document.querySelector("h1").textContent === "Comunidade" && document.querySelectorAll(".cm-card").length > 0);
  ok(await p.evaluate(() => document.documentElement.lang === "pt-BR" && /Empresas e profissionais/.test(document.querySelector(".cm-hero").textContent) && [...document.querySelectorAll("#site-header .nav__list a")].some((a) => a.textContent.trim() === "Sobre")), "trocar o idioma no topo muda o menu e o conteúdo da Comunidade");
  await p.setViewportSize({ width: 390, height: 800 }); await p.goto(BASE + "/community.html?lang=pt"); await p.waitForSelector(".cm-card");
  ok(await p.locator(".cm-card").count() === 11 && await p.evaluate(() => document.scrollingElement.scrollWidth <= innerWidth + 1), "celular: todos os cards, rolagem normal, sem rolagem horizontal");
  // home: o link aparece só com a Comunidade ligada
  await p.setViewportSize({ width: 1366, height: 800 }); await p.goto(BASE + "/index.html?lang=pt"); await p.waitForFunction(() => { const l = document.querySelector(".js-community-li"); return l && !l.hidden; });
  ok((await p.textContent(".js-community")).trim() === "Comunidade" && (await p.getAttribute(".js-community", "href")) === "community", "home: link Comunidade no menu, no idioma");
  ligada = false; await p.reload(); await p.waitForTimeout(800); ok(await p.evaluate(() => [...document.querySelectorAll(".js-community-li")].every((l) => l.hidden)), "Comunidade desligada no admin: o link some da home");
  await p.goto(BASE + "/community.html?lang=pt"); await p.waitForSelector(".cm-vazio"); ok((await p.textContent("#cm-grade")).includes("não está disponível"), "e a página avisa que não está disponível");
} catch (e) { console.log("erro:", e.message.slice(0, 400)); falhas++; }
await b.close(); console.log(falhas ? falhas + " falha(s)" : "tudo certo"); process.exit(falhas ? 1 : 0);
