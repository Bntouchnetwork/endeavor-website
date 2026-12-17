// Admin: o menu da esquerda fica fixo, sem rolagem, em qualquer altura de janela de computador. Supabase simulado.
//   1. python3 -m http.server 8113   2. node tests/menu.e2e.mjs [http://localhost:8113] [pasta-capturas]
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const BASE = process.argv[2] || "http://localhost:8113", OUT = process.argv[3] || ".";
let falhas = 0; const ok = (c, n) => { console.log((c ? "✓ " : "✗ ") + n); if (!c) falhas++; };
const como = readFileSync(new URL("./como.e2e.mjs", import.meta.url), "utf8");
const fakeSb = new Function("DADOS", como.slice(como.indexOf("const fakeSb ="), como.indexOf("const browser =")) + "; return fakeSb;")({ admins: [{ email: "admin@endeavor.test" }] });
const b = await chromium.launch();
for (const [w, h] of [[1440, 1000], [1366, 768], [1366, 640], [1280, 560]]) {
  const p = await (await b.newContext({ viewport: { width: w, height: h } })).newPage();
  await p.route("**/supabase-js@*/**", (r) => r.fulfill({ contentType: "application/javascript", body: fakeSb(true) }));
  await p.route("**/*.supabase.co/**", (r) => r.fulfill({ json: {} }));
  await p.goto(BASE + "/admin.html"); 
  try { await p.waitForSelector("#console-nav ul li", { timeout: 8000 }); } catch (e) { console.log("o console não abriu:", (await p.evaluate(() => document.body.innerText)).slice(0, 200)); falhas++; await p.context().close(); continue; }
  await p.waitForTimeout(300);
  const v = await p.evaluate(() => { const nav = document.getElementById("console-nav"), its = [...nav.querySelectorAll("ul a")], pe = nav.querySelector(".console__nav-foot").getBoundingClientRect(), nr = nav.getBoundingClientRect();
    return { n: its.length, rola: nav.scrollHeight > nav.clientHeight + 1, fora: its.filter((a) => { const r = a.getBoundingClientRect(); return r.bottom > pe.top + 1 || r.top < nr.top; }).length, peFora: pe.bottom > nr.bottom + 1, alt: Math.round(its[0].getBoundingClientRect().height), fonte: parseFloat(getComputedStyle(its[0]).fontSize), cols: nav.classList.contains("nav-2col") ? 2 : 1,
      cortados: its.filter((a) => { const r = document.createRange(); r.selectNodeContents(a); const t = r.getBoundingClientRect(), c = a.getBoundingClientRect(); return t.right > c.right + 1 || t.bottom > c.bottom + 1 || a.scrollWidth > a.clientWidth + 1 || a.scrollHeight > a.clientHeight + 1; }).map((a) => a.textContent.trim()), ultimo: its[its.length - 1].textContent.trim() }; });
  ok(!v.rola && v.fora === 0 && !v.peFora, `Janela ${w}x${h}: os ${v.n} itens do menu cabem sem rolagem (${v.cols} coluna${v.cols > 1 ? "s" : ""}, item de ${v.alt}px, letra ${v.fonte}px)`);
  ok(v.fonte >= 11 && v.cortados.length === 0, `Janela ${w}x${h}: letra legível e nenhum nome cortado` + (v.cortados.length ? " · cortados: " + v.cortados.join(", ") : ""));
  await p.screenshot({ path: OUT + `/menu-${h}.png`, clip: { x: 0, y: 0, width: 300, height: h } });
  if (h === 640) { await p.click('#console-nav a[data-view="emails"]'); await p.waitForTimeout(400); ok(await p.evaluate(() => /Teste de e-mails/.test(document.querySelector("#view h1")?.textContent || "") && document.querySelector('#console-nav a[data-view="emails"]').getAttribute("aria-current") === "page"), "Clicar num item continua abrindo a tela e marcando o item atual"); }
  await p.context().close();
}
await b.close();
console.log(falhas ? falhas + " falha(s)" : "tudo certo"); process.exit(falhas ? 1 : 0);
