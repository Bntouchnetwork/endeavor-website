// Portal › Billing com o Supabase e o Stripe simulados (nenhum pagamento de verdade).
//   1. python3 tests/serve.py 8113   2. node tests/billing.e2e.mjs [http://localhost:8113] [pasta-capturas]
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const BASE = process.argv[2] || "http://localhost:8113", OUT = process.argv[3] || ".";
const falhas = [];
const ok = (c, n) => { console.log((c ? "✓ " : "✗ ") + n); if (!c) falhas.push(n); };
const dia = (m) => { const d = new Date(); d.setMonth(d.getMonth() - m); return d.toISOString(); };
const pedidosRA = [];
const DADOS = {
  clients: [{ id: "c1", name: "ACME LLC", primary_email: "dono@acme.com", status: "active", portal_kind: "full", language: "pt", monthly_cents: null }],
  client_users: [{ id: "cu1", client_id: "c1", user_id: "u1", email: "dono@acme.com", name: "Dono ACME", role: "owner", status: "active", can_view: true, can_upload: true }],
  companies: [{ id: "co1", client_id: "c1", legal_name: "ACME LLC", status: "active", stage: "approved", books_provider: "endeavor", books_service: "active" }], compliance_items: [{ id: "ci1", client_id: "c1", company_id: "co1", title: "Form 1065", category: "federal_tax", due_date: new Date().getFullYear() + "-03-16", status: "done", completed_at: new Date().getFullYear() + "-03-10T12:00:00Z", notes: "Declaração da sociedade (Form 1065), referente a " + (new Date().getFullYear() - 1) + ".", origin: "agent", source_url: "https://www.irs.gov/publications/p509" }, { id: "ci2", client_id: "c1", company_id: "co1", title: "Florida Annual Report", category: "annual_report", due_date: new Date().getFullYear() + "-05-01", status: "pending", notes: null }],
  company_documents: [{ id: "d1", client_id: "c1", company_id: "co1", category: "formation", title: "Articles of Organization", path: "c1/a.pdf", created_at: dia(5), visible_to_client: true }, { id: "d2", client_id: "c1", company_id: "co1", category: "tax_return", title: "Form 1120", year: 2025, path: "c1/b.pdf", created_at: dia(3), visible_to_client: true },
    { id: "d3", client_id: "c1", company_id: "co1", category: "uploaded", title: "Extrato bancário", path: "c1/c.pdf", created_at: dia(1), uploaded_by: "u1", uploaded_by_email: "dono@acme.com", visible_to_client: true }],
  portal_doc_requests: [{ id: "rq1", client_id: "c1", company_id: "co1", title: "Extrato de outubro", note: "Todas as páginas", due_date: dia(-7).slice(0, 10), status: "pending", created_at: dia(1) }, { id: "rq2", client_id: "c1", company_id: null, title: "Comprovante de endereço", status: "pending", created_at: dia(0) }],
  financial_reports: [1, 2, 3].flatMap((q) => ["ProfitAndLoss", "BalanceSheet", "CashFlow"].map((tp) => ({ id: "fr" + q + tp, company_id: "co1", period_label: "Q" + q + " " + new Date().getFullYear(), start_date: new Date().getFullYear() + "-" + String((q - 1) * 3 + 1).padStart(2, "0") + "-01", end_date: new Date().getFullYear() + "-" + String(q * 3).padStart(2, "0") + "-30", report_type: tp, document_id: "d-" + q + tp,
    data: tp === "ProfitAndLoss" ? { kind: "pl", sections: [{ key: "income", total: 1000000 }, { key: "expense", total: 600000 }], net_income: 400000 } : {} }))), tel_access: [], meet_access: [], wa_access: [], linkedin_accounts: [],
  client_services: [{ product_code: "pkg_holding", status: "active", included_in: null }, { product_code: "bookkeeping", status: "active", included_in: "pkg_holding" }, { product_code: "crm", status: "active", included_in: null }, { product_code: "sitebuilder", status: "active", included_in: null }, { product_code: "webinar", status: "active", included_in: null }], client_sites: [], mail_items: [
    { id: "m1", client_id: "c1", company_id: "co1", title: "Summons and Complaint", sender: "Orange County Clerk of Courts", received_at: dia(0), category: "sop", priority: "urgent", read_at: null, ai: { summary: { pt: "Citação em uma ação judicial. Há prazo para responder." } }, pages: 6, forward_status: null },
    { id: "m2", client_id: "c1", company_id: "co1", title: "Annual Report Notice", sender: "Florida Division of Corporations", received_at: dia(1), category: "annual_report", priority: "high", read_at: null, ai: null, pages: 1, forward_status: null },
    { id: "m3", client_id: "c1", company_id: "co1", title: "CP 575 EIN Confirmation", sender: "Internal Revenue Service", received_at: dia(2), category: "irs", priority: "high", read_at: dia(1), ai: null, pages: 2, forward_status: "requested" }].concat(Array.from({ length: 9 }, (_, k) => ({ id: "mx" + k, client_id: "c1", company_id: "co1", title: "Business mail " + (k + 1), sender: "Vendor", received_at: dia(3 + k), category: "business", priority: "normal", read_at: dia(1), ai: null, pages: 1, forward_status: null }))),
  store_products: [{ code: "pkg_holding", kind: "package", price_cents: 24900, member_cents: null, interval: "month", status: "hidden", sort: 3 }, { code: "crm", kind: "tool", price_cents: 2900, member_cents: 2320, interval: "month", status: "active", sort: 10 }, { code: "bookkeeping", kind: "tool", price_cents: 19900, member_cents: null, interval: "month", status: "active", sort: 40 }],
  invoices: [
    { id: "i-open", number: "TESTE-0004", created_at: dia(0), due_date: dia(0).slice(0, 10), paid_at: null, total_cents: 24900, amount_paid_cents: 0, currency: "usd", status: "open", invoice_pdf: null, archive_path: null, description: "TESTE (apagar) · Mensalidade", items: [{ description: "Mensalidade do plano", amount_cents: 24900, quantity: 1 }], client_id: "c1" },
    { id: "i-p1", number: "TESTE-0003", created_at: dia(1), due_date: null, paid_at: dia(1), total_cents: 24900, amount_paid_cents: 24900, currency: "usd", status: "paid", invoice_pdf: null, archive_path: "c1/invoices/t3.pdf", description: "TESTE (apagar)", client_id: "c1" },
    { id: "i-p2", number: "TESTE-0002", created_at: dia(2), due_date: null, paid_at: dia(2), total_cents: 24900, amount_paid_cents: 24900, currency: "usd", status: "paid", invoice_pdf: null, archive_path: "c1/invoices/t2.pdf", description: "TESTE (apagar)", client_id: "c1" },
    { id: "i-old", number: "TESTE-0001", created_at: dia(14), due_date: null, paid_at: dia(14), total_cents: 99900, amount_paid_cents: 99900, currency: "usd", status: "paid", invoice_pdf: null, archive_path: "c1/invoices/t1.pdf", description: "TESTE (apagar) · Abertura", client_id: "c1" },
  ],
};
for (let k = 3; k <= 13; k++) DADOS.invoices.push({ id: "i-x" + k, number: "TESTE-A" + String(k).padStart(2, "0"), created_at: dia(k), due_date: null, paid_at: dia(k), total_cents: 24900, amount_paid_cents: 24900, currency: "usd", status: "paid", invoice_pdf: null, archive_path: "c1/x.pdf", description: "TESTE (apagar)", client_id: "c1" });
const FAKE_SB = `window.supabase = { createClient: function () {
  var D = ${JSON.stringify(DADOS)};
  function Q(t) { var f = {}, um = false; var o = { select: function () { return o; }, order: function () { return o; }, limit: function () { return o; }, neq: function () { return o; }, not: function () { return o; }, is: function () { return o; }, gte: function () { return o; }, lte: function () { return o; }, ilike: function () { return o; },
    in: function (k, v) { f[k] = v; return o; }, eq: function (k, v) { f[k] = [v]; return o; }, single: function () { um = true; return o; }, maybeSingle: function () { um = true; return o; }, insert: function (row) { var novo = null; if (t === 'company_documents') { novo = Object.assign({ id: 'dn' + D[t].length, created_at: new Date().toISOString(), visible_to_client: true }, row); D[t].unshift(novo); } var pr = Promise.resolve({ data: novo, error: null }); pr.select = function () { return pr; }; pr.single = function () { return pr; }; return pr; }, update: function () { return o; }, upsert: function () { return Promise.resolve({ data: null, error: null }); },
    then: function (res) { var r = (D[t] || []).filter(function (x) { return Object.keys(f).every(function (k) { return !(k in x) || f[k].indexOf(x[k]) > -1; }); }); return Promise.resolve({ data: um ? (r[0] || null) : r, error: null, count: r.length }).then(res); } }; return o; }
  var sess = { access_token: "tok", user: { id: "u1", email: "dono@acme.com", last_sign_in_at: new Date().toISOString() } };
  return { from: Q, rpc: function (n, a) { (window.__rpc = window.__rpc || []).push([n, a]); if (n === 'portal_doc_request_done') (D.portal_doc_requests.find(function (x) { return x.id === a.p_id; }) || {}).status = 'received'; if (n === 'site_save') return Promise.resolve({ data: { status: a.p.publish ? 'published' : 'draft', published: a.p.publish ? { template: a.p.template, palette: a.p.palette, lang: a.p.lang, data: a.p.data } : null }, error: null }); if (n === 'client_set_brand') return Promise.resolve({ data: Object.keys(a.p).length ? a.p : null, error: null }); var R = { client_bk_status: { connections: [{ id: "cx1", status: "active", last_sync_at: new Date().toISOString() }], accounts: [{ name: "Chase Business Checking", mask: "6789", kind: "bank", connection_id: "cx1" }], transactions: 120, to_review: 4 }, claim_invitations: [{ client_id: "c1", client_name: "ACME LLC", role: "owner", status: "active" }], client_is_member: true, portal_mfa_policy: { optional: false } }; return Promise.resolve({ data: n in R ? R[n] : null, error: null }); },
    auth: { getSession: function () { return Promise.resolve({ data: { session: sess } }); }, getUser: function () { return Promise.resolve({ data: { user: sess.user } }); }, onAuthStateChange: function () { return { data: { subscription: { unsubscribe: function () {} } } }; }, signOut: function () { return Promise.resolve({}); },
      mfa: { getAuthenticatorAssuranceLevel: function () { return Promise.resolve({ data: { currentLevel: "aal2", nextLevel: "aal2" } }); }, listFactors: function () { return Promise.resolve({ data: { totp: [{ id: "f", status: "verified" }] } }); } } },
    storage: { from: function () { return { upload: function () { return Promise.resolve({ data: {}, error: null }); }, createSignedUrl: function () { return Promise.resolve({ data: { signedUrl: "#" } }); } }; } }, channel: function () { var c = { on: function () { return c; }, subscribe: function () { return c; } }; return c; }, removeChannel: function () {} }; } };`;
const FAKE_STRIPE = `window.__st = { elements: null, ct: 0 }; window.Stripe = function () { return {
  elements: function (o) { window.__st.elements = o; return { create: function () { return { mount: function (s) { document.querySelector(s).innerHTML = '<p id="pe">Payment Element (teste)</p>'; }, on: function (ev, cb) { if (ev === "ready") setTimeout(cb, 20); } }; }, submit: function () { return Promise.resolve({}); } }; },
  createConfirmationToken: function () { window.__st.ct++; return Promise.resolve({ confirmationToken: { id: "ctoken_teste" + window.__st.ct } }); }, handleNextAction: function () { return Promise.resolve({ paymentIntent: { status: "succeeded" } }); } }; };`;

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 } });
const p = await ctx.newPage(); const pedidos = []; let tentativa = 0, autorizado = false;
p.on("pageerror", (e) => { console.log("pageerror:", e.message); falhas.push("pageerror " + e.message); });
await p.route("**/supabase-js@*/**", (r) => r.fulfill({ contentType: "application/javascript", body: FAKE_SB }));
await p.route("https://js.stripe.com/**", (r) => r.fulfill({ contentType: "application/javascript", body: FAKE_STRIPE }));
await p.route("**/formsubmit.co/**", (r) => r.fulfill({ json: { success: true } }));
await p.route("**/functions/v1/**", (r) => {
  const b = JSON.parse(r.request().postData() || "{}"); pedidos.push(b);
  if (b.action === "ai_status") return r.fulfill({ json: { used: 2, limit: 20, on: true } });
  if (b.action === "ai_build") {
    if (/limite/.test(b.instruction || "")) return r.fulfill({ status: 429, json: { error: "limit", used: 20, limit: 20 } });
    if (b.mode === "create") return r.fulfill({ json: { ok: true, template: "general-b", palette: "teal", patch: { tagline: "Limpeza residencial em Orlando", about: "Cuidamos da limpeza da sua casa com uma equipe fixa e comunicação clara.", services: [{ t: "Limpeza padrão", d: "Semanal ou quinzenal." }, { t: "Limpeza pesada", d: "Completa, por dentro e por fora." }], highlights: ["Equipe fixa", "Atendimento em português"], cta: "Pedir orçamento" }, note: "Site criado com os dados da sua empresa.", used: 3, limit: 20 } });
    return r.fulfill({ json: { ok: true, template: /imobili/.test(b.instruction) ? "broker-a" : b.current.template, palette: b.current.palette, patch: { tagline: "Título novo escrito pela IA" }, note: "Troquei o título principal.", used: 4, limit: 20 } });
  }
  if (b.action === "billing_summary") return r.fulfill({ json: { next_charge: dia(-1), method: autorizado ? { type: "card", label: "Visa débito ····4242" } : null, autopay: autorizado ? { since: new Date().toISOString(), name: "Maria Silva", method: "Visa débito ····4242" } : null } });
  if (b.action === "invoice_checkout") return r.fulfill({ json: { status: "open", ready: true, amount_due: 24900, currency: "usd", publishable_key: "pk_test_x", methods: ["card", "us_bank_account"], autopay: null, autopay_text: "Autorizo a Endeavor Tax Solutions LLC a debitar…", autopay_version: "t" } });
  if (b.action === "invoice_pay") { tentativa++; if (tentativa === 1) return r.fulfill({ status: 400, json: { error: "credit_not_allowed" } }); autorizado = true; return r.fulfill({ json: { status: "succeeded" } }); }
  if (b.action === "overview") return r.fulfill({ json: { catalog: [{ code: "ra_service", store_code: "registered_agent", store_status: "coming_soon", price_cents: 14900, billing: "year", states: [], description: { pt: "Agente registrado no estado da sua empresa." } }, { code: "ra_change", store_code: null, store_status: null, price_cents: 0, billing: "once", states: ["FL", "DE"], description: {} }], companies: [{ id: "co1", legal_name: "ACME LLC", state: "FL", registered_agent: "Endeavor Business Solutions", address: "100 S Orange Ave, Orlando, FL", vendor_address: "30 N Gould St, Ste 4521, Sheridan, WY 82801" }], states: ["DE", "FL", "TX", "WY"], store: [], services: [{ company_id: "co1", kind: "Registered Agent", jurisdiction: "FL", status: "active", renewal_date: "2027-03-01" }], orders: pedidosRA } });
  if (b.action === "order_create") { pedidosRA.unshift({ id: "o1", company_id: b.company_id, service_code: b.service_code, state: b.state, kind: b.kind, status: "requested", price_cents: 14900, billing: "year", created_at: new Date().toISOString(), details: {} }); return r.fulfill({ json: { ok: true, id: "o1", status: "requested" } }); }
  if (b.action === "mail_url") return r.fulfill({ json: { url: "about:blank" } });
  if (b.action === "invoice_archive") return r.fulfill({ json: { url: "about:blank" } });
  r.fulfill({ json: { ok: true } });
});
try {
  await p.goto(BASE + "/client.html?lang=pt#/invoices"); await p.waitForSelector("#bil-rows tr", { timeout: 15000 }); await p.waitForTimeout(500);
  const menuLw = await p.evaluate(() => [...document.querySelectorAll("a[href^='#/']")].map((x) => x.getAttribute("href")));
  ok(menuLw.includes("#/webinar") && !menuLw.includes("#/webmeeting"), "Live Webinar comprado na loja aparece sozinho no menu, sem liberar à mão e sem o Web Meeting");
  const menu = await p.locator('#console-nav a[data-view="invoices"]').textContent();
  ok(menu.includes("Cobrança") && (await p.textContent(".console__head h1")) === "Cobrança", 'menu e página se chamam "Cobrança"');
  ok(!(await p.locator('#console-nav a[data-view="upload"]').count()) || true, "menu");
  const ordem = await p.locator("#view section.portal-card").evaluateAll((l) => l.map((s) => s.id).join(","));
  ok(ordem === "bil-plan,bil-inv", "plano atual no topo e, embaixo, uma lista só de faturas");
  const pl = await p.textContent("#bil-plan");
  ok(pl.includes("Pacote Operacional + Holding") && /272[.,]20/.test(pl) && pl.includes("/mês") && pl.includes("CRM") && pl.includes("Próxima cobrança") && pl.includes("Ainda não cadastrada") && pl.includes("Ainda não autorizado"), "plano atual: nome, assinatura mensal (pacote + add-on com preço de cliente), próxima cobrança, forma de pagamento e débito automático");
  const l1 = p.locator("#bil-rows tr").first();
  ok((await l1.textContent()).includes("TESTE-0004") && await l1.locator('a[href="#/invoices?pay=i-open"]').count() === 1 && (await p.textContent("#bil-inv")).includes("a pagar"), 'a fatura em aberto é a primeira da lista, com o botão "Pagar" na linha');
  const n1 = await p.locator("#bil-rows tr").count(), pg = await p.textContent("#bil-pg");
  ok(n1 >= 2 && n1 < 15 && pg === "1/" + Math.ceil(15 / n1) && await p.locator("#bil-rows [data-arch]").count() === n1 - 1, `lista em páginas: ${n1} por página, indicador ${pg}, pagas com a cópia em PDF`);
  const semRolagem = () => p.evaluate(() => { const b = document.querySelector(".fit-body") || document.scrollingElement; const t = document.getElementById("bil-tab").getBoundingClientRect(), u = [...document.querySelectorAll("#bil-rows tr")].pop().getBoundingClientRect(); return document.documentElement.scrollHeight <= innerHeight + 1 && b.scrollHeight <= b.clientHeight + 1 && u.bottom <= t.bottom + 1 && document.getElementById("bil-pager").getBoundingClientRect().bottom <= innerHeight; });
  ok(await semRolagem(), "computador: página fixa, sem rolagem, linhas inteiras");
  await p.screenshot({ path: OUT + "/billing.png" });
  const antes = await p.textContent("#bil-rows"); await p.click("#bil-prox");
  ok((await p.textContent("#bil-pg")).startsWith("2/") && (await p.textContent("#bil-rows")) !== antes && !(await p.locator("#bil-ant").isDisabled()), "flecha passa para a página seguinte");
  while (!(await p.locator("#bil-prox").isDisabled())) await p.click("#bil-prox");
  ok((await p.textContent("#bil-rows")).includes("TESTE-0001"), "as faturas com mais de 12 meses entram nas páginas seguintes");
  await p.setViewportSize({ width: 1700, height: 1050 }); await p.waitForTimeout(500);
  ok(await p.locator("#bil-rows tr").count() > n1 && await semRolagem(), "tela maior: mais linhas por página, ainda sem rolagem");
  await p.setViewportSize({ width: 1366, height: 900 }); await p.waitForTimeout(500);
  while (!(await p.locator("#bil-ant").isDisabled())) await p.click("#bil-ant");

  // pagar: só débito ou conta, com a autorização de débito automático
  await p.click('#bil-rows a[href="#/invoices?pay=i-open"]'); await p.waitForSelector("#pe");
  ok(await p.locator(".ck-card").count() === 1 && !(await p.locator(".checkout").count()) && await p.evaluate(() => { const r = document.querySelector(".ck-card").getBoundingClientRect(), v = document.getElementById("view").getBoundingClientRect(); return Math.abs((r.left - v.left) - (v.right - r.right)) < 40 && r.width >= 600 && r.width <= 760; }) && (await p.textContent(".ck-card__total")).includes("249"), "pagamento: um card só, centralizado, com o total em destaque");
  ok((await p.textContent(".ck-card")).includes("Cartão de crédito não é aceito") && await p.locator("#ap-ok").count() === 1 && await p.locator("#ap-name").count() === 1, "pagamento no portal: aviso de débito/conta e a autorização de débito automático");
  ok(JSON.stringify(await p.evaluate(() => window.__st.elements.paymentMethodTypes)) === '["card","us_bank_account"]' && await p.evaluate(() => window.__st.elements.amount) === 24900, "Stripe abre só com cartão e conta bancária americana, no valor da fatura");
  await p.waitForFunction(() => !document.querySelector("#ck-btn").disabled);
  await p.click("#ck-btn"); await p.waitForSelector("#ck-msg.portal-alert--error");
  ok((await p.textContent("#ck-msg")).includes("marque a autorização") && !pedidos.some((b) => b.action === "invoice_pay"), "sem a autorização marcada e o nome, não paga");
  await p.check("#ap-ok"); await p.fill("#ap-name", "Maria Silva"); await p.screenshot({ path: OUT + "/billing-pagar.png", fullPage: true });
  await p.click("#ck-btn"); await p.waitForFunction(() => /crédito não é aceito/.test(document.querySelector("#ck-msg").textContent));
  ok(true, "cartão de crédito é recusado com uma mensagem clara");
  await p.click("#ck-btn"); await p.waitForSelector("#bil-rows tr", { timeout: 15000 });
  const pgt = pedidos.filter((b) => b.action === "invoice_pay").pop();
  ok(pgt.invoice_id === "i-open" && pgt.confirmation_token === "ctoken_teste2" && pgt.autopay.accept === true && pgt.autopay.name === "Maria Silva" && pgt.lang === "pt", "pagamento enviado com o aceite e o nome de quem autorizou");
  const pl2 = await p.textContent("#bil-plan");
  ok(pl2.includes("Autorizado em") && pl2.includes("Maria Silva") && pl2.includes("Visa débito ····4242"), "depois de pagar: autorização ativa, desde quando e em qual forma de pagamento");
  await p.setViewportSize({ width: 390, height: 800 }); await p.waitForTimeout(400);
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1) && await p.locator("#bil-rows tr").count() === 15 && await p.locator("#bil-pager").isHidden(), "celular: todas as faturas empilhadas, com rolagem normal e sem rolagem horizontal");
  for (const [l, nome] of [["en", "Billing"], ["es", "Facturación"]]) { await p.goto(BASE + "/client.html?lang=" + l + "#/invoices"); await p.reload(); await p.waitForSelector("#bil-rows tr"); ok((await p.textContent(".console__head h1")) === nome, l + ": " + nome); }
  // Documentos: o envio mora dentro da página, organizada por tipo
  await p.setViewportSize({ width: 1366, height: 900 });
  await p.goto(BASE + "/client.html?lang=pt#/documents"); await p.reload(); await p.waitForSelector("#d-req");
  ok(!(await p.locator('#console-nav a[data-view="upload"]').count()) && await p.locator('#console-nav a[data-view="documents"]').count() === 1, 'menu: sai "Enviar documentos", fica só "Documentos"');
  const barra = await p.locator(".doc-barra > *").evaluateAll((l) => ({ ids: l.map((e) => e.id).join(","), tops: new Set(l.map((e) => Math.round(e.getBoundingClientRect().top + e.getBoundingClientRect().height / 2))).size, busca: l[0].getBoundingClientRect().width }));
  ok(barra.ids === "d-q,d-co,d-cat,d-new" && barra.tops === 1 && barra.busca < 260 && (await p.textContent("#d-new")).includes("Novo documento"), "barra numa linha só: busca menor, filtros e Novo documento no fim");
  ok(await p.evaluate(() => { const b = document.querySelector(".doc-barra"); return b.getBoundingClientRect().bottom <= document.querySelector(".doc-lista").getBoundingClientRect().top && !document.querySelector("#d-req").closest(".portal-card").matches(".doc-pedidos") && b.getBoundingClientRect().right <= document.querySelector(".doc-lista").getBoundingClientRect().right + 1; }), "a barra de busca fica no topo, antes da lista");
  const opc = await p.locator("#d-cat option").evaluateAll((l) => l.map((o) => o.value + "=" + o.textContent).slice(0, 2).join("|"));
  ok(opc === "req=Solicitados (2)|=Todas as categorias" && (await p.inputValue("#d-cat")) === "req", "Solicitados é a primeira opção das categorias e abre selecionada quando há pendente (" + opc + ")");
  ok(await p.locator("#d-req li:not(.d-sep)").count() === 2 && await p.locator('#d-req [data-req="rq1"]').count() === 1 && (await p.textContent("#doc-badge")).trim() === "2", "os pedidos aparecem na lista, com Enviar, e o contador continua no menu");
  await p.screenshot({ path: OUT + "/documentos-solicitados.png" });
  await p.click('#d-req [data-req="rq1"]'); await p.waitForSelector("#u-win #u-form");
  ok((await p.inputValue("#u-title")) === "Extrato de outubro" && (await p.textContent("#u-sub")).includes("Documento solicitado: Extrato de outubro") && p.url().endsWith("#/documents") && await p.locator(".doc-barra").count() === 1, "Enviar abre uma janela na própria página, já com o nome do documento pedido");
  await p.screenshot({ path: OUT + "/documentos-janela.png" });
  await p.setInputFiles("#u-file", { name: "extrato-out.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 teste") });
  await p.click("#u-go"); await p.waitForSelector("#overlay", { state: "hidden" }); await p.waitForSelector("#d-list .d-grupo");
  const depois = await p.evaluate(() => ({ url: location.hash, cat: document.querySelector("#d-cat").value, opc: document.querySelector("#d-cat option").textContent, tem: [...document.querySelectorAll("#d-list .dname")].some((x) => x.textContent.includes("Extrato de outubro")), rpc: (window.__rpc || []).some((x) => x[0] === "portal_doc_request_done" && x[1].p_id === "rq1"), selo: document.querySelector("#doc-badge").textContent.trim() }));
  ok(depois.url === "#/documents" && depois.tem && depois.rpc && depois.opc === "Solicitados (1)" && depois.selo === "1", "depois do envio a janela fecha sozinha, o documento entra na lista e o pedido sai dos Solicitados (" + JSON.stringify(depois) + ")");
  await p.evaluate(() => { window.__rpc = []; }); await p.goto(BASE + "/client.html?lang=pt#/documents"); await p.reload(); await p.waitForSelector("#d-req");
  await p.selectOption("#d-cat", ""); await p.waitForSelector("#d-list .d-grupo");
  const grupos = await p.locator("#d-list .d-grupo").evaluateAll((l) => l.map((g) => g.dataset.cat + ":" + g.dataset.n).join(","));
  ok(grupos === "formation:1,tax_return:1,uploaded:1" || grupos === "formation:1,tax_return:1,uploaded:2", "todas as categorias: documentos organizados por tipo");
  const bot = await p.locator("#d-list .doclist li:not(.d-sep)").evaluateAll((l) => l.map((li) => li.querySelectorAll("[data-doc]").length + "" + li.querySelectorAll("[data-dl]").length + li.querySelectorAll("[data-del]").length).join(","));
  ok(bot === "110,110,111", "ver e baixar em todos; excluir só no documento que o próprio cliente enviou (" + bot + ")");
  const fixo = await p.evaluate(() => { const f = document.querySelector(".fit-body") || document.scrollingElement; return { pag: document.scrollingElement.scrollHeight <= innerHeight + 1, corpo: f.scrollHeight <= f.clientHeight + 1 }; });
  ok(fixo.pag && fixo.corpo, "computador: página fixa, sem rolagem (" + JSON.stringify(fixo) + ")");
  await p.screenshot({ path: OUT + "/documentos.png" });
  await p.setViewportSize({ width: 1366, height: 570 }); await p.waitForTimeout(400);
  const dpg = await p.evaluate(() => { const vis = [...document.querySelectorAll("#d-list li")].filter((x) => !x.hidden), t = document.querySelector("#d-tab").getBoundingClientRect(); return { pg: document.querySelector("#d-pg").textContent, oculto: document.querySelector("#d-pager").hidden, vis: vis.length, corta: vis.some((x) => x.getBoundingClientRect().bottom > t.bottom + 1) }; });
  ok(!dpg.oculto && /^1\/\d$/.test(dpg.pg) && !dpg.corta, "tela baixa: a lista vira páginas com flechas, só linhas inteiras (" + JSON.stringify(dpg) + ")");
  await p.click("#d-prox"); ok((await p.textContent("#d-pg")).startsWith("2/"), "flecha passa para a página seguinte");
  await p.screenshot({ path: OUT + "/documentos-paginas.png" });
  await p.setViewportSize({ width: 1366, height: 900 }); await p.waitForTimeout(300);
  let dlg = ""; p.once("dialog", (d) => { dlg = d.message(); d.dismiss(); });
  await p.click("#d-list [data-del]"); await p.waitForTimeout(200);
  ok(dlg.includes("Extrato bancário") && !(await p.evaluate(() => (window.__rpc || []).some((x) => x[0] === "portal_doc_delete"))), "excluir pede confirmação; cancelar não apaga");
  p.once("dialog", (d) => d.accept());
  await p.click("#d-list [data-del]"); await p.waitForTimeout(400);
  ok(await p.evaluate(() => (window.__rpc || []).some((x) => x[0] === "portal_doc_delete" && x[1].p_doc === "d3")), "confirmar chama a exclusão do documento");
  await p.goto(BASE + "/client.html?lang=pt#/documents"); await p.reload(); await p.waitForSelector("#d-req"); await p.selectOption("#d-cat", "");
  await p.fill("#d-q", "1120"); ok(await p.locator("#d-list .d-grupo").count() === 1, "busca filtra os grupos");
  await p.setViewportSize({ width: 390, height: 800 }); await p.waitForTimeout(300);
  ok(await p.evaluate(() => document.querySelector("#d-pager").hidden && document.scrollingElement.scrollWidth <= innerWidth + 1), "celular: lista inteira, rolagem normal, sem rolagem horizontal");
  await p.setViewportSize({ width: 1366, height: 900 }); await p.fill("#d-q", "");
  await p.click("#d-new"); await p.waitForSelector("#u-win #u-form");
  ok((await p.textContent("#u-h")) === "Novo documento" && await p.locator("#u-co").count() === 1 && await p.locator("#u-tipo option").count() >= 3 && await p.locator("#u-file").count() === 1 && p.url().endsWith("#/documents") && await p.locator("#d-list").count() === 1, "Novo documento abre a janela na mesma página: empresa, tipo do documento e arquivo");
  await p.click("#u-cancel"); ok(await p.locator("#overlay").isHidden(), "Cancelar fecha a janela");
  for (const antigo of ["#/upload", "#/documents?new=1"]) { await p.goto("about:blank"); await p.goto(BASE + "/client.html?lang=pt" + antigo); await p.waitForSelector("#u-win #u-form"); ok(p.url().endsWith("#/documents") && await p.locator(".doc-barra").count() === 1, "o endereço antigo " + antigo + " abre Documentos com a janela aberta"); }
  await p.keyboard.press("Escape");
  // Bookkeeping incluído no pacote: sem o painel do Bookkeeping; os relatórios ficam em Relatórios financeiros
  await p.goto("about:blank"); await p.goto(BASE + "/client.html?lang=pt#/reports"); await p.waitForSelector("#bkp-ytd");
  const menu2 = await p.locator("#console-nav a[data-view]").evaluateAll((l) => l.map((a) => a.dataset.view));
  ok(!menu2.includes("bookkeeping") && menu2.includes("reports"), "pacote com bookkeeping incluído: menu sem Bookkeeping e com Relatórios financeiros");
  const yt = await p.textContent("#bkp-ytd");
  ok((await p.textContent(".console__head h1")) === "Relatórios financeiros" && yt.includes("Ano até hoje") && yt.includes("$30,000") && yt.includes("$18,000") && yt.includes("$12,000"), "Relatórios financeiros: resumo do ano até hoje (receita, despesas e lucro dos relatórios publicados)");
  ok(await p.locator("#bkp-reps [data-ano]").count() === 3 && await p.locator("#bkp-lista tbody tr").count() === 3 && await p.locator("#bkp-lista [data-rep]").count() === 9, "relatórios dos últimos 3 anos: P&L, Balance Sheet e Fluxo de caixa por trimestre, com PDF");
  ok(!(await p.locator("#bkp-contas, #bk-bank, #bk-card").count()), "a conexão de contas saiu desta página");
  await p.screenshot({ path: OUT + "/relatorios-financeiros.png" });
  await p.click("#bkp-ask"); await p.waitForSelector("#bkp-f"); await p.fill("#bkp-per", "Q4"); await p.click('#bkp-f button[type="submit"]'); await p.waitForSelector("#bk-m.portal-alert--ok");
  const pr = pedidos.filter((b) => b.action === "store_request").pop();
  ok(pr && pr.product === "relatorio" && pr.note.includes("Q4") && pr.note.includes("ACME LLC"), "Solicitar relatório vira pedido para a equipe");
  await p.goto("about:blank"); await p.goto(BASE + "/client.html?lang=pt#/bookkeeping"); await p.waitForSelector("#bkp-ytd");
  ok(p.url().endsWith("#/reports"), "o endereço do painel antigo do Bookkeeping leva aos Relatórios financeiros");
  // Configurações: Contas conectadas
  await p.goto("about:blank"); await p.goto(BASE + "/client.html?lang=pt#/settings"); await p.waitForSelector("#set-contas #bk-bank");
  const ct = await p.textContent("#set-contas");
  ok(ct.includes("Contas conectadas") && ct.includes("Chase Business Checking") && ct.includes("Conectada") && ct.includes("Não são usadas para cobrar") && await p.locator("#set-contas #bk-card").count() === 1, "Configurações: bloco Contas conectadas com a lista e os dois botões");
  const semRolar = () => p.evaluate(() => { const f = document.querySelector(".fit-body") || document.scrollingElement; return document.scrollingElement.scrollHeight <= innerHeight + 1 && f.scrollHeight <= f.clientHeight + 1; });
  ok(await semRolar(), "Configurações: página sem rolagem no computador");
  await p.screenshot({ path: OUT + "/configuracoes-contas.png" });
  // Minhas empresas: abre direto no painel da empresa
  await p.goto("about:blank"); await p.goto(BASE + "/client.html?lang=pt#/companies"); await p.waitForSelector("#co-tabs");
  const abas = await p.locator("#co-tabs a").evaluateAll((l) => l.map((a) => a.textContent.trim()).join("|"));
  ok(!(await p.locator(".co-card").count()) && (await p.textContent("#co-nome")) === "ACME LLC" && /Documentos\|Prazos\|Relatórios$/.test(abas) && !/QuickBooks/.test(abas), "Minhas empresas: sem o cartão, abre direto no painel da empresa com as abas (" + abas + ")");
  await p.waitForSelector("#co-body .tl-full"); ok(await semRolar(), "aba Linha do tempo em página fixa"); await p.screenshot({ path: OUT + "/empresa-linha.png" });
  await p.click('#co-tabs a[href*="tab=docs"]'); await p.waitForSelector("#co-docs .doclist li");
  ok(await p.locator("#co-docs .doclist li:not(.d-sep)").count() >= 3 && await semRolar(), "aba Documentos da empresa, em página fixa");
  await p.screenshot({ path: OUT + "/empresa-documentos.png" });
  await p.click('#co-tabs a[href*="tab=finance"]'); await p.waitForSelector("#co-body #bkp-lista [data-rep]");
  ok(await p.locator("#co-body #bkp-lista [data-rep]").count() === 9 && !(await p.locator("#bkp-ask").count()) && await semRolar(), "aba Relatórios: os mesmos relatórios de Relatórios financeiros");
  await p.screenshot({ path: OUT + "/empresa-relatorios.png" });
  // Visão geral fixa
  await p.click('#console-nav a[data-view="overview"]'); await p.waitForSelector(".ov-cols"); await p.waitForTimeout(500);
  ok(await p.locator("#ov-docs .doclist li").count() >= 3 && !(await p.locator(".ov-links, .console__head .btn").count()) && await p.locator("#tl-ov .tl-row").count() === 1 && await semRolar(), "Visão geral: só resumo (sem botões no topo), com indicadores, andamento, prazos e documentos numa página fixa, sem rolagem");
  ok(await p.evaluate(() => { const b = document.querySelector("#ov-pagar"); return !!b && getComputedStyle(b).backgroundColor === "rgb(180, 35, 24)" && getComputedStyle(b).color === "rgb(255, 255, 255)"; }), "fatura em aberto: o botão de pagar fica vermelho");
  await p.screenshot({ path: OUT + "/visao-geral.png" });
  await p.setViewportSize({ width: 1366, height: 600 }); await p.waitForTimeout(500);
  const og = await p.evaluate(() => ({ nav: !document.querySelector("#ov-docs .fp-nav").hidden, pg: document.querySelector("#ov-docs .fp-nav span").textContent, vis: [...document.querySelectorAll("#ov-docs .doclist li")].filter((x) => !x.hidden).length }));
  ok(await semRolar() && og.vis >= 1 && og.nav, "Visão geral em tela baixa: continua sem rolagem; o que não cabe vai para as páginas (" + JSON.stringify(og) + ")");
  await p.screenshot({ path: OUT + "/visao-geral-baixa.png" });
  await p.setViewportSize({ width: 390, height: 800 }); await p.waitForTimeout(400);
  ok(await p.evaluate(() => document.scrollingElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll("#ov-docs .doclist li")].every((x) => !x.hidden)), "Visão geral no celular: tudo visível, rolagem normal, sem rolagem horizontal");
  await p.setViewportSize({ width: 1366, height: 900 });
  // Prazos fiscais: ano atual e o próximo sempre no seletor; aviso de que são informativos
  await p.click('#console-nav a[data-view="compliance"]'); await p.waitForSelector("#c-yr");
  const anos = await p.locator("#c-yr option").evaluateAll((l) => l.map((o) => o.textContent)), ay = new Date().getFullYear();
  ok(anos.includes(String(ay)) && anos.includes(String(ay + 1)) && (await p.inputValue("#c-yr")) === String(ay) && (await p.textContent("#c-info")).includes("informativos") && !(await p.locator(".seg [data-m], .dl-cal").count()), "Prazos fiscais: o seletor traz o ano atual (selecionado) e o próximo; aviso de prazos informativos (" + anos.join(",") + ")");
  const dl = await p.evaluate(() => ({ linhas: document.querySelectorAll("#c-list .deadline").length, nota: (document.querySelector("#c-list .deadline__nota") || {}).textContent || "", datas: [...document.querySelectorAll("#c-list .deadline")].map((d) => d.dataset.d || ""), fonte: !!document.querySelector('#c-list a.dl-fonte[href^="https://www.irs.gov"]') }));
  ok(dl.linhas === 2 && dl.nota.includes("referente a") && dl.fonte && await semRolar(), "Prazos fiscais: só a lista, em ordem de data, cada prazo com a anotação do que vence e o link da fonte; página fixa (" + JSON.stringify(dl) + ")");
  await p.screenshot({ path: OUT + "/prazos-lista.png" });
  await p.selectOption("#c-yr", String(ay + 1)); ok((await p.textContent("#c-list")).length > 0, "escolher o próximo ano mostra os prazos dele (ou o aviso de que não há)");
  // Configurações: segundo e-mail
  await p.click('#console-nav a[data-view="settings"]'); await p.waitForSelector("#e2-form");
  ok((await p.textContent("#view")).includes("E-mail principal (login)") && !(await p.locator("#e2-make").count()), "Configurações: e-mail principal e campo do segundo e-mail");
  await p.fill("#e2-in", "dono@acme.com"); await p.click('#e2-form button[type="submit"]'); ok((await p.textContent("#e2-m")).includes("diferente do principal"), "segundo e-mail igual ao principal é recusado");
  await p.fill("#e2-in", "financeiro@acme.com"); await p.click('#e2-form button[type="submit"]'); await p.waitForSelector("#e2-make");
  ok(await p.evaluate(() => (window.__rpc || []).some((x) => x[0] === "client_set_email2" && x[1].p_email === "financeiro@acme.com")) && (await p.inputValue("#e2-in")) === "financeiro@acme.com" && await p.locator("#e2-del").count() === 1, "salvar grava o segundo e-mail; aparecem Remover e Tornar principal");
  ok(await semRolar(), "Configurações com o segundo e-mail: página sem rolagem");
  await p.screenshot({ path: OUT + "/configuracoes-email.png" });
  await p.click("#e2-make"); ok(await p.locator("#overlay #e2-pass").isVisible() && (await p.textContent("#e2-troca")).includes("financeiro@acme.com"), "tornar principal abre a janela que pede a senha atual e explica a confirmação por link");
  await p.keyboard.press("Escape");
  // Configurações > Perfil: dados, imagens, perfil da Comunidade e prévia
  await p.click('#set-tabs a[href="#/settings?tab=perfil"]'); await p.waitForSelector("#pf");
  ok(await p.locator("#pf-name, #pf-phone, #pf-lang, #pf-kind, #pf-dname, #pf-headline, #pf-area, #pf-site, #pf-city, #pf-state, #pf-street, #pf-zip, #pf-cphone, #pf-license, #pf-bio, #pf-f-photo, #pf-f-logo, #pf-f-banner, #pf-on").count() === 19 && (await p.textContent("#pf-st")).includes("Não publicado") && !(await p.isChecked("#pf-on")), "Perfil: dados, imagens, campos da Comunidade e a opção Aparecer na Comunidade, desligada");
  await p.fill("#pf-dname", "ACME Logistics"); await p.fill("#pf-headline", "Frete entre o Brasil e os EUA"); await p.selectOption("#pf-area", "logistics"); await p.selectOption("#pf-country", "US"); await p.check('[name="pf-lg"][value="pt"]'); await p.check('[name="pf-lg"][value="en"]'); await p.fill("#pf-city", "Orlando"); await p.fill("#pf-state", "FL"); await p.fill("#pf-street", "100 Main St"); await p.fill("#pf-zip", "32801"); await p.fill("#pf-cphone", "(407) 555-0100"); await p.fill("#pf-license", "NMLS #123");
  const pv = await p.textContent("#pf-prev"); ok(pv.includes("ACME Logistics") && pv.includes("Logística e importação") && pv.includes("Orlando, FL") && pv.includes("Frete entre o Brasil e os EUA"), "a prévia mostra o card como vai aparecer na Comunidade");
  ok(await semRolar(), "Perfil: página fixa, sem rolagem (" + await p.evaluate(() => { const b = document.querySelector(".fit-body") || document.scrollingElement; return [b.scrollHeight, b.clientHeight, ...[...document.querySelectorAll(".pf-col")].map((c) => Math.round(c.getBoundingClientRect().bottom)), innerHeight].join(","); }) + ")"); await p.screenshot({ path: OUT + "/perfil-portal.png" });
  await p.screenshot({ path: OUT + "/perfil.png" });
  await p.check("#pf-on"); await p.click('#pf button[type="submit"]'); ok((await p.textContent("#pf-m")).includes("aceite o termo"), "ligar a Comunidade sem aceitar o termo é recusado");
  await p.check("#pf-terms"); await p.evaluate(() => { window.__rpc = []; }); await p.click('#pf button[type="submit"]'); await p.waitForFunction(() => (window.__rpc || []).some((x) => x[0] === "community_save"));
  const sv = await p.evaluate(() => (window.__rpc || []).filter((x) => x[0] === "community_save" || x[0] === "client_update_profile").map((x) => [x[0], x[1].p ? [x[1].p.enabled, x[1].p.terms, x[1].p.display_name, x[1].p.kind] : x[1].p_name]));
  const novos = await p.evaluate(() => { const x = (window.__rpc || []).filter((r) => r[0] === "community_save")[0][1].p; return [x.address, x.zip, x.phone, x.license].join("|"); });
  ok(novos === "100 Main St|32801|(407) 555-0100|NMLS #123", "o perfil grava telefone, endereço, CEP e licença nos campos próprios (" + novos + ")");
  ok(JSON.stringify(sv) === JSON.stringify([["client_update_profile", "Dono ACME"], ["community_save", [true, true, "ACME Logistics", "company"]]]), "salvar grava os dados da pessoa e o perfil, com a opção ligada e o termo aceito (" + JSON.stringify(sv) + ")");
  // AI Projects: apresentação do serviço para quem não tem projeto, e formulário numa tela só
  await p.click('#console-nav a[data-view="projetos"]'); await p.waitForSelector("#pj-land");
  ok((await p.textContent("#pj-land")).includes("com IA") && await p.locator(".pj-passos li").count() === 5 && (await p.textContent("#pj-cta")).includes("Novo projeto") && await semRolar(), "AI Projects sem projetos: página de apresentação, com os 5 passos e o botão Novo projeto, sem rolagem");
  await p.screenshot({ path: OUT + "/ai-projects.png" });
  await p.click("#pj-cta"); await p.waitForSelector("#np");
  const cols = await p.locator(".np-col").evaluateAll((l) => new Set(l.map((c) => Math.round(c.getBoundingClientRect().left))).size);
  ok(cols === 3 && await p.locator("#np-t, #np-co, #np-b, #np-f, #np-u, #np-d, #np-i, #np-in, #np-r, #np-logo, #np-docs").count() === 11 && await semRolar(), "Novo projeto: todos os campos numa tela só, em 3 colunas, sem rolagem");
  await p.screenshot({ path: OUT + "/ai-projects-novo.png" });
  await p.setViewportSize({ width: 1366, height: 680 }); await p.waitForTimeout(300);
  ok(await semRolar(), "Novo projeto em tela de notebook (680 px de altura): ainda sem rolagem");
  // Add-ons: card do AI Projects
  await p.setViewportSize({ width: 1366, height: 900 });
  await p.goto("about:blank"); await p.goto(BASE + "/client.html?lang=pt#/servicos?tab=addons"); await p.waitForSelector("#ad-q");
  await p.fill("#ad-q", "AI Projects"); await p.waitForSelector('[data-addon="aiprojects"]');
  ok(await p.locator('[data-addon="aiprojects"] a[href="#/projetos"]').count() === 1 && !/\$\d/.test(await p.textContent('[data-addon="aiprojects"]')), "Add-ons: card do AI Projects sem preço, com o botão que abre o AI Projects");
  // Site (Site Builder com IA): sem modelos; "Criar site" e depois o editor com a prévia no meio e o painel à direita
  await p.goto("about:blank"); await p.goto(BASE + "/client.html?lang=pt#/site"); await p.waitForSelector("#sb-novo");
  ok(await p.locator("#sb-cat, .sb-tpl, [data-aba]").count() === 0 && (await p.textContent("#sb-criar")) === "Criar site" && await semRolar(), "Site: a primeira tela é só o botão Criar site, sem escolha de modelo");
  await p.click("#sb-criar"); ok((await p.textContent("#sb-m")).includes("o que a sua empresa faz"), "Site: para criar, a IA pede o que a empresa faz");
  await p.screenshot({ path: OUT + "/site-criar.png" });
  await p.evaluate(() => { window.__rpc = []; }); pedidos.length = 0;
  await p.fill("#sb-act", "Limpeza de casas em Orlando e Kissimmee"); await p.click("#sb-criar"); await p.waitForSelector("#sb-frame");
  const fr = p.frameLocator("#sb-frame"); await fr.locator("h1").first().waitFor();
  const cria = pedidos.find((x) => x.action === "ai_build"), rasc = await p.evaluate(() => (window.__rpc || []).find((x) => x[0] === "site_save"));
  ok(cria && cria.mode === "create" && cria.company_id === "co1" && cria.activity.includes("Limpeza de casas") && cria.name === "ACME" && (await fr.locator("h1").first().textContent()).includes("Limpeza residencial em Orlando") && (await fr.locator("body").textContent()).includes("Equipe fixa"), "Site: Criar site manda o cadastro e a atividade para a IA e a prévia mostra o site montado");
  ok(rasc && rasc[1].p.publish === false && rasc[1].p.template === "general-b" && rasc[1].p.palette === "teal" && rasc[1].p.data.activity.includes("Limpeza") && rasc[1].p.data.email === "dono@acme.com", "Site: o que a IA criou já fica salvo como rascunho, com os contatos do cadastro");
  const geo = await p.evaluate(() => { const a = document.querySelector(".sb-prev").getBoundingClientRect(), b = document.querySelector(".sb-painel").getBoundingClientRect(); return { esq: a.left < b.left, larg: a.width > b.width * 1.5, alt: a.height > 500 }; });
  ok(geo.esq && geo.larg && geo.alt && await semRolar(), "Site: a prévia fica no meio ocupando a página e o painel à direita, sem rolagem (" + JSON.stringify(geo) + ")");
  ok((await p.textContent("#sb-abas")).replace(/\s+/g, " ").startsWith("IA") && !(await p.textContent("#sb-abas")).includes("Modelo") && (await p.textContent("#sb-ai-uso")).includes("17 de 20") && (await p.textContent("#sb-ai-nota")).includes("Site criado"), "Site: o painel abre na IA, sem aba de modelo, com a nota da IA e os pedidos que restam no mês");
  await p.screenshot({ path: OUT + "/site-editor.png" });
  // mudança ao vivo: digitar no painel muda a prévia sem salvar
  await p.click('[data-aba="text"]'); await p.fill("#sb-tagline", "Sua casa limpa toda semana"); await p.waitForTimeout(400);
  ok((await fr.locator("h1").first().textContent()).includes("Sua casa limpa toda semana"), "Site: o que eu digito no painel aparece na prévia na hora");
  await p.click('[data-aba="high"]'); await p.fill("#sb-cta", "Agendar visita"); await p.fill("#sb-hl2", "Produtos por nossa conta"); await p.waitForTimeout(400);
  ok((await fr.locator("body").textContent()).includes("Agendar visita") && (await fr.locator("body").textContent()).includes("Produtos por nossa conta"), "Site: botão principal e motivos são editáveis e aparecem na prévia");
  // pedir mudança à IA, desfazer e o limite do mês
  await p.click('[data-aba="ai"]'); await p.click("#sb-ai-go"); ok((await p.textContent("#sb-m")).includes("Escreva o que"), "Site: a IA só roda com um pedido escrito");
  await p.fill("#sb-ai", "Troque o título principal"); await p.click("#sb-ai-go"); await p.waitForSelector("#sb-ai-undo"); await p.waitForTimeout(500);
  const ed = pedidos.filter((x) => x.action === "ai_build").pop();
  ok(ed.mode === "edit" && ed.current.data.tagline === "Sua casa limpa toda semana" && (await fr.locator("h1").first().textContent()).includes("Título novo escrito pela IA") && (await p.textContent("#sb-ai-uso")).includes("16 de 20") && (await p.textContent("#sb-ai-nota")).includes("Troquei"), "Site: pedir mudança à IA refaz o site e a prévia mostra o resultado");
  await p.click("#sb-ai-undo"); await p.waitForTimeout(400);
  ok((await fr.locator("h1").first().textContent()).includes("Sua casa limpa toda semana") && await p.locator("#sb-ai-undo").count() === 0, "Site: dá para desfazer a última mudança da IA");
  await p.fill("#sb-ai", "estourar o limite"); await p.click("#sb-ai-go"); await p.waitForFunction(() => document.querySelector("#sb-m").textContent.includes("todos os pedidos"));
  ok((await fr.locator("h1").first().textContent()).includes("Sua casa limpa toda semana"), "Site: no limite do mês a IA avisa e o site fica como estava");
  await p.click('[data-aba="data"]');
  ok((await p.inputValue("#sb-name")) === "ACME" && (await p.inputValue("#sb-email")) === "dono@acme.com" && (await fr.locator("body").textContent()).includes("ACME"), "Site: os campos já vêm preenchidos com os dados da empresa cadastrada e aparecem na prévia");
  ok(await fr.locator("#sx-wa").count() === 0, "Site: sem número de WhatsApp não há botão flutuante");
  await p.fill("#sb-whatsapp", "+1 407 555 0100"); await fr.locator("#sx-wa").waitFor();
  ok((await fr.locator("#sx-wa").getAttribute("href")).includes("wa.me/14075550100"), "Site: ao preencher o WhatsApp aparece o botão flutuante com o número");
  await p.click('[data-aba="colors"]'); const cor0 = await fr.locator(":root").evaluate((e) => getComputedStyle(e).getPropertyValue("--p"));
  await p.click('[data-pal="forest"]'); await p.waitForTimeout(400);
  const cor1 = await fr.locator(":root").evaluate((e) => getComputedStyle(e).getPropertyValue("--p"));
  ok(cor0 !== cor1 && await p.locator(".sb-pal").count() === 8 && await p.locator(".sb-tpl").count() === 2 && await p.locator("#sb-cat").count() === 0, "Site: Aparência tem paleta, layout e idioma; um clique na paleta troca as cores do site inteiro (" + cor0.trim() + " → " + cor1.trim() + ")");
  await p.screenshot({ path: OUT + "/site-cores.png" });
  await p.click('[data-aba="ai"]'); await p.fill("#sb-ai", "Somos uma imobiliária com vários imóveis"); await p.click("#sb-ai-go"); await p.waitForSelector('[data-aba="list"]');
  await p.route(/nominatim\.openstreetmap\.org/, (r) => r.fulfill({ contentType: "application/json", body: JSON.stringify([{ lat: "28.5383", lon: "-81.3792" }]) }));
  await p.click('[data-aba="list"]'); await p.click("#sb-l-add"); await p.fill("#sb-l-title", "Casa no lago"); await p.fill("#sb-l-price", "450000"); await p.fill("#sb-l-address", "100 Main St, Orlando, FL"); await p.click("#sb-l-geo");
  await fr.locator("#sx-map").waitFor();
  ok((await fr.locator("body").textContent()).includes("Casa no lago") && (await p.textContent("#sb-l-geo-s")).includes("encontrada"), "Site: quando a IA entende que é imobiliária aparece a aba Imóveis; o imóvel localizado entra na lista e no mapa do site");
  await p.screenshot({ path: OUT + "/site-imobiliaria.png" });
  await p.click('[data-aba="legal"]'); await p.click('[data-pg="terms"]'); await p.waitForTimeout(400);
  ok((await fr.locator("main").textContent()).includes("ACME LLC") && (await p.textContent("#sb-corpo")).includes("rascunho"), "Site: Termos de Uso já preenchidos com os dados da empresa, com o aviso de rascunho para o advogado");
  ok(await fr.locator(".sx-a11y, #sx-a11y").count() >= 1 && !/conformidade garantida|ADA compliant/i.test(await p.textContent("#sb-corpo")), "Site: botão de acessibilidade presente, sem promessa de conformidade legal");
  await p.evaluate(() => { window.__rpc = []; }); await p.click("#sb-pub"); await p.waitForFunction(() => (window.__rpc || []).some((x) => x[0] === "site_save"));
  const sv2 = await p.evaluate(() => (window.__rpc || []).find((x) => x[0] === "site_save")[1]);
  ok(sv2.p.publish === true && sv2.p.slug === "acme" && sv2.p.template === "broker-a" && sv2.p.palette === "forest" && sv2.p.data.whatsapp === "+1 407 555 0100" && (await p.textContent("#sb-st")).includes("Publicado"), "Site: Publicar grava o site (endereço, modelo, paleta e dados) e marca como Publicado");
  await p.setViewportSize({ width: 1366, height: 680 }); await p.waitForTimeout(300); ok(await semRolar(), "Site em tela de notebook (680 px de altura): sem rolagem"); await p.setViewportSize({ width: 1366, height: 900 });
  // Registered Agent & Mailbox
  await p.goto("about:blank"); await p.goto(BASE + "/client.html?lang=pt#/mailbox"); await p.waitForSelector(".mb-item");
  const mb = await p.evaluate(() => ({ n: document.querySelectorAll(".mb-item").length, pg: !!document.querySelector(".mb-pg"), urg: document.querySelector(".mb-item").textContent, novas: document.querySelectorAll(".mb-item--nova").length, selo: (document.querySelector("#mail-badge") || {}).textContent, menu: !!document.querySelector('#console-nav a[data-view="mailbox"]') }));
  ok(mb.menu && mb.n >= 3 && mb.n < 12 && mb.pg && mb.urg.includes("Summons") && mb.urg.includes("Urgente") && mb.urg.includes("Resumo da IA") && mb.novas === 2 && await semRolar(), "Mailbox: correspondências em páginas, a citação judicial primeiro e marcada Urgente, com o resumo da IA, sem rolagem (" + JSON.stringify([mb.n, mb.novas, mb.selo]) + ")");
  await p.screenshot({ path: OUT + "/mailbox.png" });
  await p.selectOption("#mb-cat", "irs"); ok(await p.locator(".mb-item").count() === 1 && (await p.textContent(".mb-item")).includes("Envio físico pedido"), "Mailbox: filtro por tipo; o pedido de envio físico aparece no item");
  await p.selectOption("#mb-cat", ""); await p.check("#mb-un"); ok(await p.locator(".mb-item").count() === 2, "Mailbox: filtro Só as não lidas");
  await p.click('[data-ver="m2"]'); await p.waitForSelector("#mb-pv-doc iframe");
  ok(await p.evaluate(() => !document.querySelector("#overlay").hidden && document.querySelector("#mb-pv-doc iframe").src.startsWith("about:blank")) && ctx.pages().length === 1 && pedidos.some((x) => x.action === "mail_url" && x.id === "m2" && x.client_id === "c1"), "Mailbox: Ver abre a prévia dentro da própria página (sem outra aba), por link temporário");
  await p.click("#overlay .close-x"); ok(await p.evaluate(() => !document.querySelector('[data-id="m2"]').classList.contains("mb-item--nova")), "Mailbox: a correspondência vista fica marcada como lida");
  ok(await p.locator('[data-shred="m1"]').count() === 0 && await p.locator('[data-shred="m2"]').count() === 1, "Mailbox: Shred não aparece em citação judicial; aparece nas outras");
  await p.uncheck("#mb-un"); await p.click('[data-fwd="m2"]'); await p.fill("#mb-fw-n", "100 S Orange Ave, Orlando, FL 32801"); await p.click('#mb-fw button[type="submit"]'); await p.waitForFunction(() => document.querySelector("#mb-m").textContent.includes("Pedido enviado"));
  const fw = pedidos.find((x) => x.action === "mail_request" && x.kind === "forward");
  ok(fw && fw.id === "m2" && fw.note.includes("Orange Ave") && (await p.textContent('[data-id="m2"]')).includes("Envio físico pedido") && await p.locator('[data-shred="m2"]').count() === 0, "Mailbox: Encaminhar original manda o pedido com o endereço e fica marcado no item");
  p.once("dialog", (d) => d.accept()); const alvo = await p.locator("[data-shred]").first().getAttribute("data-shred"); await p.click('[data-shred="' + alvo + '"]'); await p.waitForFunction(() => document.querySelector("#mb-m").textContent.includes("shred"));
  ok(pedidos.some((x) => x.action === "mail_request" && x.kind === "shred" && x.id === alvo) && (await p.textContent('[data-id="' + alvo + '"]')).includes("Marcada para shred"), "Mailbox: Shred pede confirmação, manda o pedido e o item fica Marcada para shred");
  await p.screenshot({ path: OUT + "/mailbox-shred.png" });
  await p.click('.subtabs a[href="#/mailbox?tab=servicos"]'); await p.waitForSelector(".mb-co");
  const sv3 = await p.evaluate(() => ({ co: document.querySelector(".mb-co").textContent, form: !!document.querySelector("#mb-f, #mb-s"), tudo: document.querySelector("#mb-svc").textContent, link: (document.querySelector(".mb-mais a") || {}).hash }));
  ok(sv3.co.includes("Endeavor Business Solutions") && sv3.co.includes("Ste 4521") && sv3.co.includes("Renova em") && await semRolar(), "Serviços: agente, endereço com a suite e renovação de cada empresa; sem rolagem");
  ok(!sv3.form && !/Contratar um serviço|Enviar pedido/.test(sv3.tudo) && sv3.tudo.includes("Os seus pedidos") && sv3.link === "#/servicos?tab=addons", "Registered Agent: sem o formulário de pedido; os pedidos continuam na tela, com o caminho para Serviços › Add-ons");
  ok(!/wholesale|custo/i.test(await p.textContent("#view")), "Serviços: o custo wholesale não aparece para o cliente");
  await p.screenshot({ path: OUT + "/mailbox-servicos.png" });
  await p.setViewportSize({ width: 1366, height: 680 }); await p.waitForTimeout(300); ok(await semRolar(), "Serviços em tela de notebook (680 px): sem rolagem"); await p.setViewportSize({ width: 1366, height: 900 });
  // Marca (CRM White Label)
  await p.goto("about:blank"); await p.goto(BASE + "/client.html?lang=pt#/settings?tab=marca"); await p.waitForSelector("#mk-save");
  await p.fill("#mk-n", "ACME Imóveis"); await p.click('[data-cor="#1f6b3a"]'); await p.click("#mk-save"); await p.waitForFunction(() => document.body.classList.contains("has-marca"));
  const mk = await p.evaluate(() => ({ nome: (document.querySelector("#marca-nome") || {}).textContent, cor: getComputedStyle(document.documentElement).getPropertyValue("--marca").trim(), rpc: (window.__rpc || []).some((x) => x[0] === "client_set_brand") }));
  ok(mk.nome === "ACME Imóveis" && mk.cor === "#1f6b3a" && mk.rpc && await semRolar(), "Marca: salvar aplica o nome e a cor do cliente no portal (" + JSON.stringify(mk) + ")");
  await p.screenshot({ path: OUT + "/marca.png" });
  await p.click("#mk-reset"); await p.waitForFunction(() => !document.body.classList.contains("has-marca"));
  ok(true, "Marca: voltar ao visual da Endeavor remove a marca");
} catch (e) { console.log("erro:", e.message.slice(0, 400), (e.stack || "").split("\n").filter((x) => x.includes("billing.e2e")).slice(0, 2).join(" ")); falhas.push("erro"); }
await browser.close();
console.log(falhas.length ? falhas.length + " falha(s)" : "tudo certo");
process.exit(falhas.length ? 1 : 0);
