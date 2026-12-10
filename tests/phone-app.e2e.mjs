// Endeavor Phone (phone.html) no celular: ocupa a tela inteira, sem rolagem, em telas pequenas e grandes.  node tests/phone-app.e2e.mjs [pasta-capturas] [http://localhost:8113]
import { createRequire } from "node:module"; const require = createRequire(import.meta.url); const { chromium, devices } = require("playwright");
const b = await chromium.launch(); const B = process.argv[3] || "http://localhost:8113", OUT = process.argv[2] || "."; let falhas = 0;
const innerW = (t) => +t.split("x")[0];
for (const nome of ["iPhone SE", "iPhone 13", "iPhone 14 Pro Max", "Pixel 7", "Galaxy S9+"]) {
  const ctx = await b.newContext({ ...devices[nome] }); const p = await ctx.newPage(); const erros = [];
  p.on("pageerror", (e) => erros.push(e.message));
  await p.route("**/supabase-js@*/**", (r) => r.fulfill({ contentType: "application/javascript", body: `window.supabase={createClient:function(){return{auth:{getSession:function(){return Promise.resolve({data:{session:{access_token:"t"}}})},mfa:{getAuthenticatorAssuranceLevel:function(){return Promise.resolve({data:{currentLevel:"aal2"}})}}}}}};` }));
  await p.route("**/functions/v1/telephony", (r) => { const j = JSON.parse(r.request().postData() || "{}");
    if (j.acao === "p_inicio") return r.fulfill({ json: { demo: true, estado: {}, empresas: [{ company_id: "co1", nome: "Empresa TESTE", plano: { id: "professional" }, numeros: [{ e164: "+14075550100", status: "ativo" }], routing: [], pode: { ligar: true, sms: true }, permissoes: {}, consumo: {} }] } });
    if (j.acao === "p_saudacoes") return r.fulfill({ json: { number_id: "n1", numero: "+14075550100", pode: true, max_s: 45, greeting: { dur: 12, em: new Date().toISOString() }, away: null } });
    if (j.acao === "p_saudacao_url") return r.fulfill({ json: { url: "about:blank", dur: 12 } });
    return r.fulfill({ json: {} }); });
  await p.addInitScript(() => { localStorage.setItem("endeavor-client-id", "c1"); });
  await p.goto(B + "/phone.html"); await p.waitForSelector(".tp-tela button");
  const med = () => p.evaluate(() => { const t = document.querySelector(".tp").getBoundingClientRect(), tl = document.querySelector(".tp-tela"); const fora = [...tl.querySelectorAll("button")].filter((x) => { const r = x.getBoundingClientRect(); return r.width && (r.bottom > innerHeight + 1 || r.right > innerWidth + 1 || r.left < -1 || r.top < -1); }).length;
    return { cheia: Math.round(t.x) === 0 && Math.round(t.y) === 0 && Math.round(t.width) === innerWidth && Math.round(t.height) === innerHeight, rolaPag: document.scrollingElement.scrollHeight > innerHeight + 1 || document.scrollingElement.scrollWidth > innerWidth + 1, botoesFora: fora, tela: innerWidth + "x" + innerHeight }; });
  const casa = await med();
  const traco = await p.evaluate(() => { const t = document.querySelector(".tp-home").getBoundingClientRect(), d = document.querySelector(".tp-dock").getBoundingClientRect(); return { visivel: t.height > 0, abaixo: t.top >= d.bottom + 2, naTela: t.bottom <= innerHeight }; });
  const tam = await p.evaluate(() => { const i = document.querySelector('.tp-grade [data-app="telefone"] .tp-ico').getBoundingClientRect(), n = document.querySelector(".tp-saudacao span"), a = document.querySelector(".tp-aparelho").getBoundingClientRect(); return { icone: Math.round(i.width), numero: Math.round(parseFloat(getComputedStyle(n).fontSize) * (a.width / document.querySelector(".tp-aparelho").offsetWidth)), apps: document.querySelectorAll(".tp-grade [data-app]").length, enche: Math.round(a.width) === innerWidth && Math.abs(Math.round(a.height) - innerHeight) <= 1 }; });
  await p.locator('.tp-grade [data-app="saudacoes"]').click(); await p.waitForSelector(".tp-sd-card");
  const sd = await med(); const sdTxt = await p.textContent(".tp-sd");
  // sem botão Voltar nas telas principais: arrastar a barrinha de baixo para cima volta para a tela inicial
  const semVoltar = await p.locator(".tp-voltar").count() === 0;
  const bb = await p.locator(".tp-home").boundingBox(); await p.mouse.move(bb.x + bb.width / 2, bb.y + 2); await p.mouse.down(); await p.mouse.move(bb.x + bb.width / 2, bb.y - 40, { steps: 4 }); await p.mouse.move(bb.x + bb.width / 2, bb.y - 90, { steps: 4 }); await p.mouse.up();
  await p.waitForSelector(".tp-grade"); const voltou = await p.locator(".tp-grade").count() === 1;
  // numa tela de dentro (formulário de contato) o Voltar continua
  await p.locator('.tp-grade [data-app="contatos"]').click(); await p.waitForSelector(".tp-mais"); await p.locator(".tp-mais").click(); await p.waitForSelector("#tp-cf");
  const dentro = await p.locator(".tp-voltar").count() === 1; await p.locator(".tp-voltar").click(); await p.waitForSelector("#tp-cl"); const contSemVoltar = await p.locator(".tp-voltar").count() === 0;
  await p.locator(".tp-home").click(); await p.waitForSelector(".tp-grade");
  await p.locator('.tp-grade [data-app="telefone"]').click(); await p.waitForSelector(".tp-tecla");
  const disc = await med(); await p.locator('.tp-tecla[data-k="5"]').click(); await p.locator('.tp-tecla[data-k="0"]').click();
  const bips = await p.evaluate(() => ({ n: window.__telBips || 0, visor: document.querySelector("#tp-num").value })); const tecla = await p.evaluate(() => Math.round(document.querySelector(".tp-tecla").getBoundingClientRect().width)); const arq = OUT + "/phone-" + nome.replace(/[^a-z0-9]+/gi, "-") + ".png"; await p.screenshot({ path: arq });
  await p.locator(".tp-home").click(); await p.waitForSelector(".tp-grade"); await p.screenshot({ path: arq.replace(".png", "-inicio.png") });
  const larga = innerW(casa.tela) >= 375;
  const certo = [casa, sd, disc].every((m) => m.cheia && !m.rolaPag && !m.botoesFora) && tam.enche && tam.apps === 6 && (!larga || (tam.icone >= 68 && tecla >= 70 && tam.numero >= 20)) && semVoltar && voltou && dentro && contSemVoltar && traco.visivel && traco.abaixo && traco.naTela && bips.n === 2 && bips.visor === "50" && /voicemail/i.test(sdTxt) && /Gravar|Record|Grabar/.test(sdTxt) && !erros.length; if (!certo) falhas++;
  console.log((certo ? "✓ " : "✗ ") + nome + " (" + casa.tela + "): início, Saudações e discador na tela inteira, sem rolagem; sem Voltar nas telas principais e arrastar a barrinha volta ao início; bip ao digitar; ícone " + tam.icone + "px, número " + tam.numero + "px, tecla " + tecla + "px", certo ? "" : JSON.stringify({ casa, sd, disc, tam, traco, semVoltar, voltou, dentro, contSemVoltar, erros }));
  await ctx.close();
}
await b.close(); console.log(falhas ? falhas + " falha(s)" : "tudo certo");
