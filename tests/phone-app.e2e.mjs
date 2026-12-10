// Endeavor Phone (phone.html) no celular: ocupa a tela inteira, sem rolagem, em telas pequenas e grandes.  node tests/phone-app.e2e.mjs [pasta-capturas] [http://localhost:8113]
import { createRequire } from "node:module"; const require = createRequire(import.meta.url); const { chromium, devices } = require("playwright");
const b = await chromium.launch(); const B = process.argv[3] || "http://localhost:8113", OUT = process.argv[2] || "."; let falhas = 0;
for (const nome of ["iPhone SE", "iPhone 13", "iPhone 14 Pro Max", "Pixel 7", "Galaxy S9+"]) {
  const ctx = await b.newContext({ ...devices[nome] }); const p = await ctx.newPage(); const erros = [];
  p.on("pageerror", (e) => erros.push(e.message));
  await p.route("**/supabase-js@*/**", (r) => r.fulfill({ contentType: "application/javascript", body: `window.supabase={createClient:function(){return{auth:{getSession:function(){return Promise.resolve({data:{session:{access_token:"t"}}})},mfa:{getAuthenticatorAssuranceLevel:function(){return Promise.resolve({data:{currentLevel:"aal2"}})}}}}}};` }));
  await p.route("**/functions/v1/telephony", (r) => { const j = JSON.parse(r.request().postData() || "{}");
    if (j.acao === "p_inicio") return r.fulfill({ json: { demo: true, estado: {}, empresas: [{ company_id: "co1", nome: "Empresa TESTE", plano: { id: "professional" }, numeros: [{ e164: "+14075550100", status: "ativo" }], routing: [], pode: { ligar: true, sms: true }, permissoes: {}, consumo: {} }] } });
    return r.fulfill({ json: {} }); });
  await p.addInitScript(() => { localStorage.setItem("endeavor-client-id", "c1"); });
  await p.goto(B + "/phone.html"); await p.waitForSelector(".tp-tela button");
  const med = () => p.evaluate(() => { const t = document.querySelector(".tp").getBoundingClientRect(), tl = document.querySelector(".tp-tela"); const fora = [...tl.querySelectorAll("button")].filter((x) => { const r = x.getBoundingClientRect(); return r.width && (r.bottom > innerHeight + 1 || r.right > innerWidth + 1 || r.left < -1 || r.top < -1); }).length;
    return { cheia: Math.round(t.x) === 0 && Math.round(t.y) === 0 && Math.round(t.width) === innerWidth && Math.round(t.height) === innerHeight, rolaPag: document.scrollingElement.scrollHeight > innerHeight + 1 || document.scrollingElement.scrollWidth > innerWidth + 1, botoesFora: fora, tela: innerWidth + "x" + innerHeight }; });
  const casa = await med();
  await p.locator(".tp-tela button").first().click(); await p.waitForTimeout(500);
  const disc = await med(); const arq = OUT + "/phone-" + nome.replace(/[^a-z0-9]+/gi, "-") + ".png"; await p.screenshot({ path: arq });
  const certo = [casa, disc].every((m) => m.cheia && !m.rolaPag && !m.botoesFora) && !erros.length; if (!certo) falhas++;
  console.log((certo ? "✓ " : "✗ ") + nome + " (" + casa.tela + "): início e discador na tela inteira, sem rolagem e sem botão cortado", certo ? "" : JSON.stringify({ casa, disc, erros }));
  await ctx.close();
}
await b.close(); console.log(falhas ? falhas + " falha(s)" : "tudo certo");
