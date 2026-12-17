// Google tag + página de confirmação ("obrigado"): o contato e o agendamento levam para lá; o tag fica só nas páginas públicas.
//   1. python3 -m http.server 8113   2. node tests/obrigado.e2e.mjs [http://localhost:8113] [pasta-capturas]
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const BASE = process.argv[2] || "http://localhost:8113", OUT = process.argv[3] || ".";
let falhas = 0; const ok = (c, n) => { console.log((c ? "✓ " : "✗ ") + n); if (!c) falhas++; };
const ID = "GTM-W3PZFXG2";
const com = ["index", "partners", "community", "privacy-policy", "terms-of-use", "schedule", "comprar", "obrigado"];
const sem = ["admin", "client", "partner", "login", "booking", "proposal", "sign", "intake", "autorizar", "docs", "enviar-documentos", "unsubscribe", "agendar", "webinar", "reuniao", "site", "404", "phone"];
ok(com.every((f) => readFileSync(f + ".html", "utf8").split(ID).length === 2), "O tag está uma vez em cada página pública");
ok(sem.every((f) => !readFileSync(f + ".html", "utf8").includes("googletagmanager")), "Admin, portais e páginas com link privado ficam sem o tag");
const b = await chromium.launch();
async function pagina(vp) {
  const p = await (await b.newContext({ viewport: vp || { width: 1366, height: 768 } })).newPage();
  p.on("pageerror", (e) => { console.log("pageerror:", e.message); falhas++; });
  const tags = []; await p.route("**/www.googletagmanager.com/**", (r) => { tags.push(r.request().url()); r.fulfill({ contentType: "text/javascript", body: "" }); });
  await p.route("**/*.supabase.co/**", (r) => { const u = r.request().url();
    const j = u.includes("book_slot_v2") ? [{ starts_at: "2027-01-12T15:00:00Z", ends_at: "2027-01-12T15:30:00Z" }] : u.includes("booking_server_email") ? true
      : u.includes("get_booking_info") ? [{ timezone: "America/New_York", meeting_note: "Link da chamada no e-mail." }]
      : u.includes("get_available_slots") || u.includes("slots") ? [{ starts_at: "2027-01-12T15:00:00Z", ends_at: "2027-01-12T15:30:00Z" }] : [];
    r.fulfill({ headers: { "access-control-allow-origin": "*" }, json: j }); });
  await p.route("**/formsubmit.co/**", (r) => r.fulfill({ headers: { "access-control-allow-origin": "*" }, json: { success: "true" } }));
  return { p, tags };
}
const semRolagem = (p) => p.evaluate(() => document.documentElement.scrollHeight <= innerHeight && document.body.scrollHeight <= innerHeight);
{ // contato
  const { p, tags } = await pagina();
  await p.goto(BASE + "/index.html?lang=pt"); await p.waitForTimeout(800);
  ok(tags.some((u) => u.includes(ID)), "A página inicial carrega o Google tag");
  await p.fill("#f-name", "Maria Teste"); await p.fill("#f-email", "maria@teste.invalid"); await p.selectOption("#f-assist", { index: 1 }); await p.fill("#f-message", "Quero abrir uma empresa nos Estados Unidos.");
  await p.click("#form-submit"); await p.waitForURL("**/obrigado.html?t=contato&lang=pt");
  await p.waitForTimeout(500);
  const v = await p.evaluate(() => ({ h: document.querySelector("#th-title").textContent, t: document.querySelector("#th-text").textContent, ag: !document.querySelector("#th-sched").hidden, ics: document.querySelector("#th-ics").hidden, u: location.href }));
  ok(v.h === "Obrigado" && /Recebemos sua solicitação/.test(v.t) && v.ag && v.ics, "Contato enviado abre a página de confirmação em português, com o botão para agendar");
  ok(!/maria|teste\.invalid/i.test(v.u), "O endereço da confirmação não leva nome nem e-mail");
  ok(tags.filter((u) => u.includes(ID)).length === 2, "A página de confirmação carrega o Google tag");
  ok(await semRolagem(p), "Confirmação sem rolagem (1366x768)"); await p.screenshot({ path: OUT + "/obrigado-contato.png" });
  await p.setViewportSize({ width: 1280, height: 560 }); ok(await semRolagem(p), "Confirmação sem rolagem (1280x560)"); await p.context().close();
}
{ // agendamento
  const { p } = await pagina();
  await p.goto(BASE + "/obrigado.html?lang=pt"); 
  await p.evaluate(() => sessionStorage.setItem("endeavor-booked", JSON.stringify({ start: "2027-01-12T15:00:00Z", end: "2027-01-12T15:30:00Z", when: "terça-feira, 12 de janeiro de 2027 às 12:00", note: "Link da chamada no e-mail.", text: "Enviamos a confirmação para o seu e-mail e WhatsApp.", title: "Conversa com a Endeavor Business Hub", details: "Abertura de empresa · Vídeo" })));
  await p.goto(BASE + "/obrigado.html?t=agenda&lang=pt"); await p.waitForTimeout(500);
  const v = await p.evaluate(() => ({ h: document.querySelector("#th-title").textContent, w: document.querySelector("#th-when").textContent, n: document.querySelector("#th-note").textContent, g: document.querySelector("#th-gcal").href, ics: !document.querySelector("#th-ics").hidden, ag: document.querySelector("#th-sched").hidden, s: sessionStorage.getItem("endeavor-booked") }));
  ok(v.h === "Agendamento confirmado" && /12 de janeiro/.test(v.w) && /Link da chamada/.test(v.n) && v.ics && v.ag, "Agendamento mostra a data, a observação e os botões de calendário");
  ok(/dates=20270112T150000Z\/20270112T153000Z/.test(v.g) && v.s === null, "Google Agenda com a data certa; os dados somem do navegador depois de usados");
  ok(await semRolagem(p), "Confirmação do agendamento sem rolagem"); await p.screenshot({ path: OUT + "/obrigado-agenda.png" });
  await p.reload(); await p.waitForTimeout(400);
  ok(await p.evaluate(() => document.querySelector("#th-title").textContent === "Agendamento confirmado" && document.querySelector("#th-when").hidden), "Recarregar a página não quebra (sem os dados, mostra só a confirmação)");
  await p.context().close();
}
{ // endereços com dado privado não carregam o tag
  for (const u of ["/schedule.html?reschedule=11111111-1111-1111-1111-111111111111", "/schedule.html?embed=1&name=Maria&email=m%40teste.invalid", "/comprar.html?session_id=cs_test_x", "/comprar.html?o=abc"]) {
    const { p, tags } = await pagina(); await p.goto(BASE + u); await p.waitForTimeout(700);
    ok(tags.length === 0, "Sem tag em " + u.split("=")[0] + "=…"); await p.context().close();
  }
  for (const u of ["/schedule.html?lang=pt", "/comprar.html?p=pkg_essencial"]) {
    const { p, tags } = await pagina(); await p.goto(BASE + u); await p.waitForTimeout(700);
    ok(tags.some((x) => x.includes(ID)), "Com tag em " + u); await p.context().close();
  }
}
await b.close();
console.log(falhas ? "\n" + falhas + " falha(s)" : "\nTudo certo");
process.exit(falhas ? 1 : 0);
