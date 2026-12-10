// Site Builder com IA: o que a IA devolve é conferido antes de chegar ao editor.  deno test --allow-read tests/sites-ai.test.ts
import { inicioDoMes, limpaIa, resumoAtual, texto } from "../supabase/functions/sites/ai.ts";
const eq = (a: unknown, b: unknown, m = "") => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m}\n  esperado ${JSON.stringify(b)}\n  veio     ${JSON.stringify(a)}`); };

Deno.test("texto da IA: sem marcação, sem links, cortado", () => {
  eq(texto("  <b>Olá</b>\n mundo  veja https://x.com/a e www.y.com ", 50), "b Olá /b mundo veja e");
  eq(texto("a".repeat(200), 10).length, 10);
  eq(texto(null, 10), "");
});

Deno.test("criação: tipo, layout e paleta válidos; campos cortados", () => {
  const r = limpaIa({ kind: "general", layout: "b", palette: "teal", tagline: "Contabilidade para pequenas empresas", about: "Cuidamos da contabilidade da sua empresa com atenção e clareza.", cta: "Pedir orçamento",
    services: [{ t: "Abertura", d: "x" }, { t: "", d: "sem nome" }, { t: "Folha", d: "<script>" }], highlights: ["Atendimento em português", "", "Resposta rápida"], note: "Pronto." });
  eq(r.template, "general-b"); eq(r.palette, "teal");
  eq(r.patch.services, [{ t: "Abertura", d: "x" }, { t: "Folha", d: "script" }]);
  eq(r.patch.highlights, ["Atendimento em português", "Resposta rápida"]);
  eq([r.patch.cta, r.note], ["Pedir orçamento", "Pronto."]);
});

Deno.test("resposta ruim da IA não estraga o site", () => {
  const r = limpaIa({ kind: "loja", layout: "z", palette: "rosa-choque", tagline: "", about: "curto", services: "nada" });
  eq(r.template, "general-a"); eq(r.palette, "navy"); eq(r.patch, {});
  eq(limpaIa(null).patch, {});
  // ao revisar, o que a IA não mandou direito mantém o que o site já tinha
  const e = limpaIa({ palette: "x", tagline: "Novo título" }, { template: "broker-b", palette: "forest" });
  eq([e.template, e.palette, e.patch], ["broker-b", "forest", { tagline: "Novo título" }]);
});

Deno.test("site antigo (construção, limpeza) continua no modelo dele ao revisar", () => {
  eq(limpaIa({ kind: "general", layout: "a" }, { template: "build-b", palette: "navy" }).template, "build-a");
  eq(limpaIa({ kind: "brokerage", layout: "a" }, { template: "build-b", palette: "navy" }).template, "broker-a");
});

Deno.test("imobiliária e corretor", () => {
  eq(limpaIa({ kind: "realestate", layout: "a" }).template, "agent-a");
  eq(limpaIa({ kind: "brokerage", layout: "b" }).template, "broker-b");
});

Deno.test("resumo do site atual para a IA revisar: só o que ela pode mudar", () => {
  const r = resumoAtual({ template: "agent-b", palette: "plum", data: { tagline: "T", about: "A", phone: "+1 407 555 0100", email: "a@b.com", services: [{ t: "S", d: "D" }], highlights: ["H"], cta: "C", address: "Rua" } });
  eq(r, { kind: "realestate", layout: "b", palette: "plum", tagline: "T", about: "A", services: [{ t: "S", d: "D" }], highlights: ["H"], cta: "C" });
  eq(JSON.stringify(r).includes("407"), false, "contatos não vão para a IA");
});

Deno.test("limite por mês: conta a partir do dia 1 (UTC)", () => {
  eq(inicioDoMes(new Date("2026-12-09T20:00:00Z")), "2026-12-01T00:00:00.000Z");
});
