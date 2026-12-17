// Master Partner: aba "Meus parceiros" no portal do parceiro, comissões registradas e a ficha do master no Admin. Supabase simulado.
//   1. python3 tests/serve.py 8113   2. node tests/master.e2e.mjs [http://localhost:8113] [pasta-capturas]
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const BASE = process.argv[2] || "http://localhost:8113", OUT = process.argv[3] || ".";
let falhas = 0; const ok = (c, n) => { console.log((c ? "✓ " : "✗ ") + n); if (!c) falhas++; };
const MID = "99999999-2222-4333-8444-555555555555", SOLO = "88888888-2222-4333-8444-555555555555";
const sub = (i) => "aaaaaaaa-2222-4333-8444-" + String(i).padStart(12, "0");
const hoje = new Date().toISOString();
const subs = Array.from({ length: 14 }, (_, i) => ({ id: sub(i), name: "Parceiro " + String(i + 1).padStart(2, "0"), company: i % 2 ? "Contábil " + i : null, status: "active", program_status: i === 3 ? "pending" : "approved", master_id: MID, created_at: "2026-10-01", country: i < 3 ? "BR" : i < 10 ? "US" : null, state: i === 0 ? "SP" : i < 3 ? "RJ" : i < 6 ? "FL" : i < 10 ? "TX" : null, payout_method: i === 1 ? "global_payouts" : null, global_payouts_status: i === 1 ? "link_sent" : "none", payout_country: i === 1 ? "BR" : null, stripe_transfers_active: i === 2 }));
const DADOS = { partners: [{ id: MID, name: "Ana Master", company: "Rede Ana", email: "ana@teste.com", status: "active", program_status: "approved", default_share_pct: 10, monthly_pct: 10, master_pct: 5, is_master: true, master_id: null, invite_code: "abc123def456", onboarding_done_at: hoje, user_id: "u1", contract_status: "signed" },
    { id: SOLO, name: "Beto Solto", email: "beto@teste.com", status: "active", program_status: "approved", default_share_pct: 10, monthly_pct: 10, master_pct: 5, is_master: false, master_id: null, onboarding_done_at: hoje, user_id: "u2", contract_status: "signed" }, ...subs],
  referrals: [{ id: "r1", partner_id: sub(0), name: "CLIENTE SECRETO DA SILVA", email: "secreto@x.com", status: "onboarding", service: "LLC", created_at: hoje }, { id: "r2", partner_id: sub(0), name: "OUTRO SECRETO", status: "completed", service: "Corp", created_at: "2026-09-01T00:00:00Z" }, { id: "r3", partner_id: sub(1), name: "TERCEIRO SECRETO", status: "submitted", service: null, created_at: hoje }],
  partner_earnings: [{ id: "e1", partner_id: MID, kind: "master_opening", source_partner_id: sub(0), client_id: "c1", base_cents: 99900, pct: 5, amount_cents: 4995, currency: "usd", status: "pending", created_at: hoje, clients: { name: "CLIENTE SECRETO DA SILVA" }, origem: { name: "Parceiro 01" } },
    { id: "e2", partner_id: MID, kind: "monthly", source_partner_id: MID, client_id: "c9", base_cents: 5900, pct: 10, amount_cents: 590, currency: "usd", status: "paid", created_at: hoje, clients: { name: "Cliente Direto LLC" }, origem: { name: "Ana Master" } }],
  invoices: [], leads: [], admins: [], stripe_settings: [], clients: [], client_users: [], companies: [] };
// mesmo Supabase simulado do teste de "Entrar como", com respostas de RPC por teste
const como = readFileSync(new URL("./como.e2e.mjs", import.meta.url), "utf8");
const trecho = como.slice(como.indexOf("const fakeSb ="), como.indexOf("const browser =")).replace("n === 'client_is_member' ? false : []", "n === 'client_is_member' ? false : (window.__RPC && n in window.__RPC) ? window.__RPC[n] : []");
const fakeSb = new Function("DADOS", trecho + "; return fakeSb;")(DADOS);
const browser = await chromium.launch();
async function abre(url, alt, rpc) {
  const p = await (await browser.newContext({ viewport: { width: 1366, height: alt || 900 } })).newPage();
  p.on("pageerror", (e) => { console.log("pageerror:", e.message); falhas++; });
  await p.addInitScript((r) => { window.__RPC = r; }, rpc || {});
  await p.route("**/supabase-js@*/**", (r) => r.fulfill({ contentType: "application/javascript", body: fakeSb(true) }));
  await p.route("**/*.supabase.co/**", (r) => r.fulfill({ json: { ok: true } }));
  if (process.env.DBG) p.on("console", (m) => console.log("console:", m.text().slice(0, 300)));
  await p.goto(BASE + url);
  if (process.env.DBG) { await p.waitForTimeout(2500); console.log(await p.evaluate(() => location.hash + " | " + document.body.innerText.slice(0, 500))); }
  return p;
}
const semRolar = (p) => p.evaluate(() => { const c = document.querySelector(".console__content"); return document.scrollingElement.scrollHeight <= innerHeight + 1 && (!c || c.scrollHeight <= c.clientHeight + 1); });
/* ---------- portal do master (visualização do admin: lê das tabelas) ---------- */
for (const alt of [900, 640]) {
  const p = await abre("/partner.html?lang=pt&asp=" + MID + "#/my-partners", alt);
  await p.waitForSelector("#ms-card tbody tr");
  const v = await p.evaluate(() => ({ menu: [...document.querySelectorAll(".console__nav a")].map((a) => a.textContent.trim()), link: document.querySelector("#ms-link").textContent, linhas: document.querySelectorAll("#ms-card tbody tr").length, pg: document.querySelector("#ms-pg").hidden ? "" : document.querySelector("#ms-pg span").textContent,
    kpis: [...document.querySelectorAll(".kpi__value")].map((k) => k.textContent.trim()), txt: document.querySelector(".console__content").textContent }));
  if (alt === 900) {
    ok(v.menu.some((m) => m.includes("Meus parceiros")), "Master: o menu do portal ganha a aba Meus parceiros");
    ok(v.menu.slice(0, 6).join(" › ") === "Painel › Minhas indicações › Nova indicação › Meus parceiros › Comissões › Recebimentos Stripe", "Ordem do menu do master: " + v.menu.slice(0, 6).join(" › "));
    ok((await p.textContent(".console__nav-title")).trim() === "Portal do Parceiro Master", "Master: o título no alto do menu é Portal do Parceiro Master");
    ok(/partners\.html\?m=abc123def456$/.test(v.link), "Link de convite próprio do master: " + v.link.replace(/^.*\//, ""));
    ok(v.kpis[0] === "14" && v.kpis[1] === "2" && /49[.,]95/.test(v.kpis[2]), "Resumo: 14 parceiros, 2 indicações no mês, comissão de master a receber US$ 49,95 " + JSON.stringify(v.kpis));
    ok(!/SECRETO|secreto@/.test(v.txt), "O nome e o e-mail do cliente de outro parceiro não aparecem na lista");
  }
  ok(await semRolar(p) && v.linhas < 14 && /^1\/\d+$/.test(v.pg), `Tela fixa em ${alt}px de altura: ${v.linhas} parceiros por página, flechas ${v.pg}, sem rolagem`);
  if (alt === 900) {
    await p.screenshot({ path: OUT + "/master-meus-parceiros.png" });
    await p.click('#ms-pg [data-p="1"]'); ok((await p.textContent("#ms-pg span")).startsWith("2/"), "As flechas passam para a página seguinte");
    await p.click('#ms-pg [data-p="-1"]'); await p.click('[data-ms="0"]'); await p.waitForSelector(".drawer__head");
    const g = await p.evaluate(() => document.querySelector(".drawer__head").parentElement.textContent);
    ok(g.includes("Parceiro 01") && g.includes("Cadastro") && g.includes("Concluída") && g.includes("LLC") && !/SECRETO/.test(g), "Etapas: mostra data, serviço e etapa de cada indicação do parceiro, sem o nome do cliente");
    await p.screenshot({ path: OUT + "/master-etapas.png" });
  }
  await p.context().close();
}
/* ---------- portal do master com o login dele (funções do banco) ---------- */
{
  const eu = DADOS.partners[0];
  const p = await abre("/partner.html?lang=pt#/my-partners", 900, { claim_partner: [eu], partner_sync_email: [], portal_mfa_policy: { optional: true },
    master_overview: { invite_code: "abc123def456", master_pct: 5, pending_cents: 4995, paid_cents: 0, partners: [{ id: sub(0), name: "Parceiro 01", company: null, status: "active", program_status: "approved", month: 1, open: 1, done: 1, earned_cents: 4995, referrals: [{ status: "onboarding", created_at: hoje, service: "LLC" }] }] },
    partner_earnings_list: [{ id: "e1", created_at: hoje, kind: "master_opening", source_partner: "Parceiro 01", client_label: null, base_cents: 99900, pct: 5, amount_cents: 4995, currency: "usd", status: "pending" }, { id: "e2", created_at: hoje, kind: "monthly", source_partner: null, client_label: "Cliente Direto LLC", base_cents: 5900, pct: 10, amount_cents: 590, currency: "usd", status: "paid" }], partner_commissions: [] });
  await p.waitForSelector("#ms-card tbody tr");
  const usou = await p.evaluate(() => (window.__rpc || []).map((x) => x[0]));
  ok(usou.includes("master_overview") && (await p.locator("#ms-card tbody tr").count()) === 1, "Com o login do master, a lista vem da função do banco (que não devolve nome de cliente)");
  await p.evaluate(() => { location.hash = "#/commissions"; }); await p.waitForSelector("table.data tbody tr");
  const c = await p.evaluate(() => ({ linhas: [...document.querySelectorAll("table.data tbody tr")].map((r) => r.textContent), kpis: [...document.querySelectorAll(".kpi__value")].map((k) => k.textContent.trim()) }));
  ok(c.linhas.length === 2 && c.linhas[0].includes("Master · abertura") && c.linhas[0].includes("Parceiro: Parceiro 01") && c.linhas[0].includes("(5%)") && c.linhas[1].includes("Mensalidade") && c.linhas[1].includes("(10%)"), "Comissões: entram a parte do master (5%, com o parceiro de origem) e a mensalidade (10%)");
  ok(/5[.,]90/.test(c.kpis[0]) && /49[.,]95/.test(c.kpis[1]), "Totais: recebido US$ 5,90 e a receber US$ 49,95");
  await p.screenshot({ path: OUT + "/master-comissoes.png" });
  await p.context().close();
}
/* ---------- parceiro comum ---------- */
{
  const p = await abre("/partner.html?lang=pt&asp=" + SOLO + "#/my-partners", 900);
  await p.waitForSelector(".console__nav a"); await p.waitForTimeout(400);
  const v = await p.evaluate(() => ({ menu: [...document.querySelectorAll(".console__nav a")].map((a) => a.textContent.trim()), tem: !!document.querySelector("#ms-card") }));
  ok(!v.menu.some((m) => m.includes("Meus parceiros")) && !v.tem, "Parceiro comum: sem a aba e sem acesso à tela pelo endereço");
  ok((await p.textContent(".console__nav-title")).trim() === "Portal do Parceiro", "Parceiro comum: o título continua Portal do Parceiro");
  await p.context().close();
}
/* ---------- cadastro pelo link do master ---------- */
{
  const p = await (await browser.newContext({ viewport: { width: 1366, height: 900 } })).newPage(); let corpo = null;
  await p.route("**/supabase-js@*/**", (r) => r.fulfill({ contentType: "application/javascript", body: fakeSb(false) }));
  await p.route("**/*.supabase.co/**", (r) => { if (r.request().url().includes("partner-invite")) corpo = JSON.parse(r.request().postData() || "{}"); return r.fulfill({ json: { ok: true } }); });
  await p.goto(BASE + "/partners.html?lang=pt&m=abc123def456"); await p.waitForSelector("#pf");
  await p.fill("#p-name", "Novo Parceiro"); await p.fill("#p-email", "novo@teste.com");
  const tel = p.locator("#pf input[type=tel]").first(); await tel.fill("4075550123");
  await p.selectOption("#p-type", { index: 1 });
  const sv = await p.evaluate(() => ({ p0: [...document.querySelectorAll("#p-country option")].slice(0, 3).map((o) => o.textContent).join("|"), rot: document.querySelector('label[for="p-state"]').textContent }));
  await p.selectOption("#p-country", "BR"); const nbr = await p.locator("#p-state option").count(); await p.selectOption("#p-country", "US"); const nus = await p.locator("#p-state option").count(); await p.selectOption("#p-state", "FL");
  ok(sv.p0 === "Selecione|Estados Unidos|Brasil" && sv.rot === "Estado" && nbr === 28 && nus === 52, "Formulário do site: país em lista e campo Estado que segue o país (Brasil 27 estados, Estados Unidos 50 e DC)");
  await p.evaluate(() => { document.querySelectorAll("#pf input[type=checkbox]").forEach((c) => { c.checked = true; c.dispatchEvent(new Event("change", { bubbles: true })); }); });
  await p.waitForTimeout(2700); await p.click("#p-submit"); await p.waitForTimeout(800);
  ok(corpo && corpo.action === "signup" && corpo.master === "abc123def456" && corpo.country === "US" && corpo.state === "FL", "Cadastro pelo link de convite: o código do master, o país e o estado vão junto com o cadastro" + (corpo ? "" : " (o formulário não enviou: " + (await p.textContent("#p-msg")) + ")"));
  await p.context().close();
}
/* ---------- Admin: ficha do master ---------- */
{
  const ganhos = Array.from({ length: 20 }, (_, i) => ({ id: "g" + i, partner_id: MID, kind: i % 3 === 0 ? "master_opening" : i % 3 === 1 ? "monthly" : "opening", source_partner_id: sub(0), base_cents: 99900, pct: i % 3 === 0 ? 5 : 10, amount_cents: i % 3 === 0 ? 4995 : 9990, currency: "usd", status: i === 1 ? "paid" : "pending", created_at: hoje, clients: { name: "Cliente " + i }, origem: { name: "Parceiro 01" } }));
  const D = { ...DADOS, partner_earnings: ganhos };
  const HTML = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><link rel="stylesheet" href="${BASE}/styles.css"><link rel="stylesheet" href="${BASE}/portal.css"></head><body class="portal"><main id="v" style="padding:1.5rem 2rem;max-width:1060px;box-sizing:border-box"></main><div class="overlay" id="overlay" hidden></div>
<script>window.__h = location.hash; window.ERoute = { get: function () { return window.__h; }, set: function (h) { window.__h = h; }, go: function (h) { window.__h = h; return window.go(); } };</script><script src="${BASE}/geo.js"></script><script src="${BASE}/admin-hub.js"></script><script src="${BASE}/admin-payments.js"></script><script>
var D = ${JSON.stringify(D)}, ov = document.getElementById("overlay"); window.__up = [];
function Q(t) { var f = {}, um = false, up = null; var o = new Proxy({}, { get: function (_, m) {
  if (m === 'then') return function (res) { if (up) { window.__up.push({ t: t, v: up, f: f }); return Promise.resolve({ data: null, error: window.__erro ? { message: window.__erro } : null }).then(res); }
    var r = (D[t] || []).filter(function (x) { return Object.keys(f).every(function (k) { return f[k].indexOf(x[k] == null ? null : x[k]) > -1; }); }); return Promise.resolve({ data: um ? (r[0] || null) : r, error: null, count: r.length }).then(res); };
  if (m === 'eq') return function (k, v) { f[k] = [v]; return o; }; if (m === 'in') return function (k, v) { f[k] = v; return o; };
  if (m === 'single' || m === 'maybeSingle') return function () { um = true; return o; };
  if (m === 'update' || m === 'insert') return function (v) { up = v; return o; };
  return function () { return o; }; } }); return o; }
var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; }); };
var ctx = { sb: { from: Q, auth: { getUser: function () { return Promise.resolve({ data: { user: { email: "admin@endeavor.test" } } }); }, getSession: function () { return Promise.resolve({ data: { session: { access_token: "t" } } }); } } }, q: function (x) { return Promise.resolve(x).then(function (r) { return r.data; }); },
  CFG: { functionsUrl: "https://fx.test/functions/v1", supabaseKey: "k" }, esc: esc, fmtDate: function (d) { return String(d).slice(0, 10); }, fmtDT: function (d) { return String(d || "").slice(0, 16); },
  msg: function (el, t, k) { el.hidden = false; el.style.display = "block"; el.className = "portal-alert portal-alert--" + (k || "info"); el.textContent = t; }, errText: function (e) { return e.message; }, $: function (s, r) { return (r || document).querySelector(s); },
  route: function () { return window.go(); }, openOverlay: function (h) { ov.innerHTML = '<div class="drawer" role="dialog">' + h + '</div>'; ov.hidden = false; return ov; }, closeOverlay: function () { ov.hidden = true; ov.innerHTML = ""; } };
window.go = function (h) { if (h) window.__h = h; return AdminPayments.partners(document.getElementById("v"), ctx); };
</script></body></html>`;
  const p = await (await browser.newContext({ viewport: { width: 1366, height: 800 } })).newPage();
  p.on("pageerror", (e) => { console.log("pageerror", e.message); falhas++; });
  await p.route("**/admin-teste.html*", (r) => r.fulfill({ contentType: "text/html", body: HTML }));
  const fx = [];
  await p.route("https://fx.test/**", (r) => { const b = JSON.parse(r.request().postData() || "{}"); fx.push(b); return r.fulfill({ headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" }, json: r.request().method() === "OPTIONS" ? {} : b.action === "referral_payout" ? { ok: true, sent: 1, sent_cents: 9970, waiting: 1, waiting_cents: 4985, failed: 0, errors: [], status: "completed" } : { ok: true } }); });
  const rola = () => p.evaluate(() => document.scrollingElement.scrollHeight > innerHeight + 1);
  await p.goto(BASE + "/admin-teste.html#/parceiros"); await p.evaluate(() => window.go()); await p.waitForSelector("tr[data-id]");
  const lista = () => p.evaluate(() => ({ vis: window.__tudo ? window.__tudo() : [...document.querySelectorAll("tr[data-id]")].filter((r) => !r.hidden).map((r) => r.children[0].querySelector("strong").textContent + "=" + r.children[1].textContent), n: document.querySelector("#pt-n").textContent, vazio: !document.querySelector("#pt-vazio").hidden, th: document.querySelectorAll("table.data--partners th")[1].textContent }));
  let l = await lista();
  { const f = await p.evaluate(() => { const w = document.querySelector(".table-wrap"), t = w.querySelector("table"); return { lado: t.getBoundingClientRect().width > w.clientWidth + 1 || w.scrollWidth > w.clientWidth + 1, baixo: document.scrollingElement.scrollHeight > innerHeight + 1, pg: document.querySelector("#pt-pg span") ? document.querySelector("#pt-pg span").textContent : "", cols: t.querySelectorAll("th").length, corta: [...t.querySelectorAll("th, td")].filter((c) => c.getBoundingClientRect().right > w.getBoundingClientRect().right + 1).length }; });
    ok(!f.lado && f.corta === 0 && f.cols === 13, "Lista de parceiros: as 13 colunas cabem dentro do cartão, sem barra lateral e sem coluna cortada");
    ok(!f.baixo && /^1\/\d+$/.test(f.pg) && l.vis.length < 16, `Lista em tela fixa: ${l.vis.length} parceiros por página (${f.pg}), sem rolagem`); }
  await p.evaluate(() => { window.__tudo = () => { let v = []; const nx = () => document.querySelector('#pt-pg [data-p="1"]'); const pega = () => [...document.querySelectorAll("tr[data-id]")].filter((r) => !r.hidden).forEach((r) => v.push(r.children[0].querySelector("strong").textContent + "=" + r.children[1].textContent)); const volta = () => { let b; while ((b = document.querySelector('#pt-pg [data-p="-1"]')) && !b.disabled) b.click(); }; volta(); pega(); while (nx() && !nx().disabled) { nx().click(); pega(); } volta(); return v; }; });
  l.vis = await p.evaluate(() => window.__tudo());
  ok(l.th === "Nível" && l.vis.length === 16 && l.vis.includes("Ana Master=Master") && l.vis.includes("Beto Solto=Partner") && l.vis.includes("Parceiro 01=Partner"), "Lista de parceiros: a coluna Nível mostra só Master ou Partner");
  { const c = await p.evaluate(() => { const r = [...document.querySelectorAll("tr[data-id]")].map((x) => [...x.children].map((y) => y.textContent.trim())); const th = [...document.querySelectorAll("table.data--partners th")].map((x) => x.textContent); return { th, pt1: [...document.querySelectorAll("tr[data-id]")].find((x) => x.children[0].textContent.startsWith("Parceiro 01")).children[th.indexOf("País")].title, p1: r.find((x) => x[0].startsWith("Parceiro 01")), p2: r.find((x) => x[0].startsWith("Parceiro 02")), p3: r.find((x) => x[0].startsWith("Parceiro 03")), p5: r.find((x) => x[0].startsWith("Parceiro 05")), p12: r.find((x) => x[0].startsWith("Parceiro 12")), lv: [...document.querySelectorAll("#pt-lv option")].map((o) => o.textContent), pais: [...document.querySelectorAll("#pt-pais option")].map((o) => o.textContent), uf: [...document.querySelectorAll("#pt-uf option")].map((o) => o.textContent) }; });
    const iP = c.th.indexOf("País"), iE = c.th.indexOf("Estado"), iS = c.th.indexOf("Stripe"), iM = c.th.indexOf("Master");
    ok(iM === 2 && c.p1[iM] === "Ana Master" && c.p12[iM] === "Ana Master" && [...c.th].length === 13, "Coluna Master ao lado do Nível, com o nome do master de quem tem");
    ok(iP > 0 && iE === iP + 1 && c.p1[iP] === "BR" && c.pt1 === "Brasil" && c.p1[iE] === "SP" && c.p5[iP] === "US" && c.p5[iE] === "FL" && c.p12[iP] === "—" && c.p12[iE] === "—", "Colunas País e Estado em sigla (BR · SP, US · FL), com o nome completo ao passar o mouse; sem cadastro mostra um traço");
    ok(c.p2[iS] === "Não conectado" && c.p3[iS] === "Conectado" && c.p1[iS] === "Não conectado", "Coluna Stripe: só Conectado ou Não conectado (o aviso do Global Payouts não aparece mais na lista)");
    ok(c.lv.join("|") === "Todos os níveis|Master|Partner" && c.pais.join("|") === "Todos os países|Brasil|Estados Unidos" && c.uf.join("|") === "Todos os estados|Florida|Rio de Janeiro|São Paulo|Texas", "Filtros: nível (Master, Partner), país e estado trazem só o que existe na lista"); }
  await p.screenshot({ path: OUT + "/master-admin-lista.png" });
  await p.selectOption("#pt-lv", "master"); l = await lista(); ok(l.vis.length === 1 && l.vis[0].startsWith("Ana Master") && l.n === "1 de 16", "Filtro por nível: Master mostra só o master (" + l.n + ")");
  await p.selectOption("#pt-lv", "partner"); l = await lista(); ok(l.vis.length === 15 && !l.vis.some((x) => x.startsWith("Ana Master")), "Filtro por nível: Partner mostra os 15 parceiros comuns");
  await p.selectOption("#pt-lv", ""); await p.fill("#pt-q", "BETO"); l = await lista(); ok(l.vis.length === 1 && l.vis[0].startsWith("Beto Solto"), "Busca por nome: acha sem diferenciar maiúsculas");
  await p.fill("#pt-q", "contabil 5"); l = await lista(); ok(l.vis.length === 1 && l.vis[0].startsWith("Parceiro 06"), "Busca: acha também pelo nome da empresa, sem acento");
  await p.fill("#pt-q", "zzz"); l = await lista(); ok(l.vis.length === 0 && l.vazio, "Busca sem resultado: mostra o aviso em vez da tabela vazia");
  await p.fill("#pt-q", "");
  await p.selectOption("#pt-pais", "BR"); l = await lista(); const ufBR = await p.evaluate(() => [...document.querySelectorAll("#pt-uf option")].map((o) => o.textContent).join("|"));
  ok(l.vis.length === 3 && ufBR === "Todos os estados|Rio de Janeiro|São Paulo", "Filtro por país: Brasil mostra 3 parceiros e o filtro de estado passa a trazer só os estados do Brasil");
  await p.selectOption("#pt-uf", "RJ"); l = await lista(); ok(l.vis.length === 2 && l.n === "2 de 16", "Filtro por estado: Rio de Janeiro mostra 2 (" + l.n + ")");
  await p.selectOption("#pt-pais", "US"); l = await lista(); ok(l.vis.length === 7 && (await p.inputValue("#pt-uf")) === "", "Trocar o país limpa o estado escolhido e mostra os 7 dos Estados Unidos");
  await p.selectOption("#pt-pais", "");
  await p.evaluate((u) => window.go(u), "#/parceiros?id=" + MID + "&tab=comissoes&ver=registradas"); await p.waitForSelector("#pe-box tbody tr");
  let v = await p.evaluate(() => ({ selos: [...document.querySelectorAll(".badge")].map((b) => b.textContent), abas: [...document.querySelectorAll(".subtabs a")].map((a) => a.textContent), linhas: document.querySelectorAll("#pe-box tbody tr").length, pg: document.querySelector("#pe-box [data-pg] span").textContent, apagar: document.querySelector("#pe-apagar").textContent, l0: document.querySelector("#pe-box tbody tr").textContent }));
  ok(v.selos.some((x) => x === "Master · 5%") && v.selos.some((x) => x.startsWith("Mensalidade 10%")) && v.abas.includes("Parceiros dele"), "Admin, ficha do master: selos Master 5% e Mensalidade 10%, e a aba Parceiros dele");
  ok(v.l0.includes("Master · abertura") && v.l0.includes("Parceiro: Parceiro 01") && v.l0.includes("Marcar como paga") && v.linhas < 20 && !(await rola()), `Comissões registradas: ${v.linhas} por página (${v.pg}), a pagar ${v.apagar}, sem rolagem`);
  await p.screenshot({ path: OUT + "/master-admin-comissoes.png" });
  await p.click('#pe-box [data-pe="paid"]'); await p.waitForTimeout(300);
  let up = await p.evaluate(() => window.__up.pop());
  ok(up && up.t === "partner_earnings" && up.v.status === "paid" && up.v.paid_by === "admin@endeavor.test" && up.v.paid_at && up.f.id[0] === "g0", "Marcar como paga grava a data e quem marcou");
  await p.click('#pe-box [data-pg] [data-p="1"]'); await p.click('#pe-box [data-pe]');  await p.waitForTimeout(300);
  ok(await p.evaluate(() => window.__up.length === 1), "Os botões continuam valendo depois de trocar de página");
  await p.evaluate((id) => window.go("#/parceiros?id=" + id + "&tab=rede"), MID); await p.waitForSelector("#rd-box tbody tr");
  v = await p.evaluate(() => ({ link: document.querySelector("#rd-link").textContent, linhas: document.querySelectorAll("#rd-box tbody tr").length, l0: [...document.querySelector("#rd-box tbody tr").children].map((c) => c.textContent.trim()) }));
  ok(v.link.endsWith("partners.html?m=abc123def456") && v.l0[0] === "Parceiro 01" && v.l0[2] === "1" && v.l0[3] === "1" && v.l0[4] === "1" && /349\.65/.test(v.l0[5]) && !(await rola()), `Parceiros dele: link de convite, ${v.linhas} parceiros na página com indicações do mês, em andamento e concluídas, sem rolagem ` + JSON.stringify(v.l0));
  await p.screenshot({ path: OUT + "/master-admin-rede.png" });
  // editar: virar master, trocar master, porcentagens
  await p.evaluate((id) => window.go("#/parceiros?id=" + id + "&tab=dados"), SOLO); await p.waitForSelector('.row-actions--head [data-act="edit"]'); await p.click('.row-actions--head [data-act="edit"]'); await p.waitForSelector("#pf-level");
  await p.waitForFunction(() => document.querySelectorAll("#pf-master option").length === 2);
  v = await p.evaluate(() => ({ ops: [...document.querySelectorAll("#pf-master option")].map((o) => o.textContent), msHid: document.querySelector("#pf-mspct-f").hidden, mHid: document.querySelector("#pf-master-f").hidden }));
  ok(v.ops.join("|") === "Sem master|Ana Master · Rede Ana" && v.msHid && !v.mHid, "Editar parceiro: lista só os Masters para ligar à mão; a comissão de master fica escondida para o parceiro comum");
  { const g = await p.evaluate(() => ({ p0: [...document.querySelectorAll("#pf-country option")].slice(0, 3).map((o) => o.textContent).join("|"), tipo: document.querySelector("#pf-state").tagName, nv: [...document.querySelectorAll("#pf-level option")].map((o) => o.textContent).join("|") }));
    await p.selectOption("#pf-country", "US"); const us = await p.evaluate(() => document.querySelectorAll("#pf-state option").length);
    await p.selectOption("#pf-country", "BR"); const br = await p.evaluate(() => [...document.querySelectorAll("#pf-state option")].map((o) => o.textContent));
    await p.selectOption("#pf-country", "PT"); const pt = await p.evaluate(() => document.querySelector("#pf-state").tagName);
    ok(g.p0 === "Não informado|Estados Unidos|Brasil" && g.tipo === "INPUT" && us === 52 && br.length === 28 && br.includes("São Paulo") && pt === "INPUT" && g.nv === "Partner|Master", "Cadastro no Admin: país em lista; Estados Unidos traz os 50 estados e DC, Brasil os 27, outros países o estado é digitado; níveis Partner e Master");
    await p.selectOption("#pf-country", "BR"); await p.selectOption("#pf-state", "MG"); }
  await p.selectOption("#pf-master", MID); await p.fill("#pf-pct", "12"); await p.fill("#pf-mpct", "8"); await p.screenshot({ path: OUT + "/master-admin-editar.png" }); await p.click("#pf button[type=submit]"); await p.waitForTimeout(300);
  up = await p.evaluate(() => window.__up.pop());
  ok(up && up.t === "partners" && up.v.master_id === MID && up.v.is_master === false && up.v.default_share_pct === 12 && up.v.monthly_pct === 8 && up.v.country === "BR" && up.v.state === "MG", "Salvar grava o master escolhido, as porcentagens (abertura 12%, mensalidade 8%) e o país e estado (BR, MG)");
  await p.evaluate((id) => window.go("#/parceiros?id=" + id + "&tab=dados"), SOLO); await p.waitForSelector('.row-actions--head [data-act="edit"]'); await p.click('.row-actions--head [data-act="edit"]'); await p.waitForSelector("#pf-level");
  await p.selectOption("#pf-level", "master"); v = await p.evaluate(() => ({ msHid: document.querySelector("#pf-mspct-f").hidden, mHid: document.querySelector("#pf-master-f").hidden }));
  await p.fill("#pf-mspct", "7"); await p.evaluate(() => { window.__erro = "master_cannot_have_master"; }); await p.click("#pf button[type=submit]"); await p.waitForTimeout(300);
  const erro = await p.textContent("#pf-msg"); up = await p.evaluate(() => window.__up.pop());
  ok(!v.msHid && v.mHid && up.v.is_master === true && up.v.master_id === null && up.v.master_pct === 7 && erro.includes("Só um nível"), "Tornar Master: some o campo de master, grava a comissão de master (7%); a recusa do banco por causa do nível único aparece em português");
  /* etapas da indicação e liberação da comissão */
  await p.evaluate(() => { window.__erro = null; window.__up = []; const o = document.getElementById("overlay"); o.hidden = true; o.innerHTML = ""; });
  await p.evaluate((u) => window.go(u), "#/parceiros?id=" + sub(0) + "&tab=indicacoes"); await p.waitForSelector("tr[data-r]"); await p.click("tr[data-r]"); await p.waitForSelector("#rd-st");
  const et = await p.evaluate(() => [...document.querySelectorAll("#rd-st option")].map((o) => o.textContent).join(" › "));
  ok(et === "Recebida › Em contato › Proposta › Pagamento › Cadastro › Em processamento › Concluída › Payout enviado › Encerrada", "Admin, etapas da indicação na ordem nova: " + et);
  await p.selectOption("#rd-st", "in_process"); await p.click("#rd-f button[type=submit]"); await p.waitForTimeout(400);
  ok(fx.filter((x) => x.action === "referral_payout").length === 0, "Mudar para outra etapa não dispara repasse");
  await p.waitForSelector("#rd-st"); await p.selectOption("#rd-st", "completed"); await p.click("#rd-f button[type=submit]"); await p.waitForFunction(() => document.querySelector("#rd-m") && document.querySelector("#rd-m").textContent.length > 10);
  const pm = await p.textContent("#rd-m"), pedido = fx.filter((x) => x.action === "referral_payout");
  ok(pedido.length === 1 && pedido[0].referral_id === "r1" && pm.includes("Payout enviado pelo Stripe: $99.70") && pm.includes("$49.85") && pm.includes("A pagar"), "Salvar como Concluída pede a liberação da comissão e mostra o resultado: " + pm.slice(0, 70) + "…");
  await p.screenshot({ path: OUT + "/etapas-admin-concluida.png" }); await p.evaluate(() => { const o = document.getElementById("overlay"); o.hidden = true; o.innerHTML = ""; });
  await p.evaluate((u) => window.go(u), "#/parceiros?id=" + MID + "&tab=comissoes&ver=registradas"); await p.waitForSelector('#pe-box [data-pe="paid"]');
  await p.evaluate(() => { window.__erro = "commission_held"; }); await p.click('#pe-box [data-pe="paid"]'); await p.waitForTimeout(300);
  ok((await p.textContent("#pe-m")).includes("Comissão retida"), "Marcar como paga antes da hora: o banco recusa e a tela explica que a comissão está retida até a indicação ficar Concluída");
  await p.context().close();
}
await browser.close();
console.log(falhas ? falhas + " falha(s)" : "tudo certo"); process.exit(falhas ? 1 : 0);
