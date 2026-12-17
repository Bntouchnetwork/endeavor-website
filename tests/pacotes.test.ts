// Pacotes de abertura: deno test --allow-read --no-lock tests/pacotes.test.ts
import { coberto, ErroCarrinho, montarCarrinho, PACOTES, precoCliente, primeiroAno, type Produto, regrasDe } from "../supabase/functions/payments/pacotes.ts";

const eq = (a: unknown, b: unknown, m = "") => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m} esperado ${JSON.stringify(b)}, veio ${JSON.stringify(a)}`); };
const P = (code: string, kind: string, price: number, setup: number, interval: string, member: number | null = null): Produto => ({ code, kind, price_cents: price, setup_cents: setup, interval, status: "active", member_cents: member });
const CAT: Record<string, Produto> = {
  pkg_essencial: P("pkg_essencial", "package", 5900, 99900, "month"), pkg_completo: P("pkg_completo", "package", 19900, 149700, "month"),
  operating_agreement: P("operating_agreement", "addon", 29700, 0, "once"), bookkeeping: P("bookkeeping", "tool", 19900, 0, "month"), telefone: P("telefone", "tool", 1999, 0, "month"),
  crm: P("crm", "tool", 2900, 0, "month", 2300),
};
const erro = (f: () => unknown) => { try { f(); } catch (e) { return e instanceof ErroCarrinho ? e.message : "outro"; } return ""; };

Deno.test("Essencial sozinho: abertura $999 + $59/mês (hoje cobra abertura + 1º mês)", () => {
  const c = montarCarrinho("pkg_essencial", CAT, []);
  eq([c.abertura, c.mensal, c.hoje], [99900, 5900, 105800]);
  eq(c.linhas.map((l) => [l.code, l.recorrente, !!l.abertura]), [["pkg_essencial", false, true], ["pkg_essencial", true, false]]);
});

Deno.test("Essencial com os três add-ons soma certo e na ordem do upsell", () => {
  const c = montarCarrinho("pkg_essencial", CAT, ["telefone", "operating_agreement", "bookkeeping", "telefone"]);
  eq(c.itens, ["operating_agreement", "bookkeeping", "telefone"]);
  eq([c.abertura, c.mensal], [99900 + 29700, 5900 + 19900 + 1999]);
});

Deno.test("Completo: $1,497 + $199/mês, sem add-ons; sai mais barato que o Essencial com tudo", () => {
  const comp = montarCarrinho("pkg_completo", CAT, []);
  eq([comp.abertura, comp.mensal], [149700, 19900]);
  eq(erro(() => montarCarrinho("pkg_completo", CAT, ["bookkeeping"])), "invalid_item");
  const ess = montarCarrinho("pkg_essencial", CAT, ["operating_agreement", "bookkeeping", "telefone"]);
  if (!(primeiroAno(comp) < primeiroAno(ess))) throw new Error("o Completo precisa ser mais barato no primeiro ano");
  // com só Operating Agreement + telefone, o Completo NÃO compensa: a tela não deve oferecer a troca
  const pouco = montarCarrinho("pkg_essencial", CAT, ["operating_agreement", "telefone"]);
  if (!(primeiroAno(comp) > primeiroAno(pouco))) throw new Error("sem bookkeeping o Completo fica mais caro");
});

Deno.test("carrinho recusa item que não é add-on do pacote e pacote fora de venda", () => {
  eq(erro(() => montarCarrinho("pkg_essencial", CAT, ["crm"])), "invalid_item");
  eq(erro(() => montarCarrinho("crm", CAT, [])), "not_available");
  eq(erro(() => montarCarrinho("pkg_essencial", { ...CAT, pkg_essencial: { ...CAT.pkg_essencial, status: "coming_soon" } }, [])), "not_available");
});

Deno.test("abertura nunca sozinha; preço de cliente só para quem tem pacote", () => {
  for (const k of Object.keys(PACOTES)) for (const x of ["registered_agent", "virtual_address"]) if (!PACOTES[k].incluidos.includes(x)) throw new Error(k + " sem " + x);
  eq(precoCliente(CAT.crm, true), 2300); eq(precoCliente(CAT.crm, false), 2900); eq(precoCliente(CAT.bookkeeping, true), 19900);
});

Deno.test("regras dos pacotes vindas do admin (Add-ons > Pacotes)", () => {
  // sem linhas no banco vale a regra padrão
  eq(regrasDe([]), PACOTES); eq(regrasDe(null), PACOTES);
  const r = regrasDe([{ package_code: "pkg_essencial", product_code: "registered_agent", mode: "included" }, { package_code: "pkg_essencial", product_code: "crm", mode: "included" }, { package_code: "pkg_essencial", product_code: "agenda", mode: "extra" }]);
  eq(r.pkg_essencial, { incluidos: ["registered_agent", "crm"], addons: ["agenda"] });
  eq(r.pkg_completo, PACOTES.pkg_completo, "pacote sem linhas continua com o padrão");
  const prod: Record<string, Produto> = { pkg_essencial: P("pkg_essencial", "package", 5900, 99900, "month"), agenda: P("agenda", "tool", 1900, 0, "month"), bookkeeping: P("bookkeeping", "tool", 19900, 0, "month") };
  const c = montarCarrinho("pkg_essencial", prod, ["agenda"], r);
  eq([c.itens, c.mensal, c.hoje], [["agenda"], 7800, 107700]);
  // o que deixou de ser extra não entra mais no carrinho
  let erro = ""; try { montarCarrinho("pkg_essencial", prod, ["bookkeeping"], r); } catch (e) { erro = (e as Error).message; }
  eq(erro, "invalid_item");
});

Deno.test("pacote criado no Admin (só existe na tabela)", () => {
  const r = regrasDe([{ package_code: "pkg_premium_abcd", product_code: "registered_agent", mode: "included" }, { package_code: "pkg_premium_abcd", product_code: "crm", mode: "included" }]);
  eq(r.pkg_premium_abcd, { incluidos: ["registered_agent", "crm"], addons: [] });
  eq(r.pkg_essencial, PACOTES.pkg_essencial, "os de fábrica continuam com a regra padrão");
  const prod: Record<string, Produto> = { pkg_premium_abcd: P("pkg_premium_abcd", "package", 9900, 199900, "month") };
  const c = montarCarrinho("pkg_premium_abcd", prod, [], r);
  eq([c.mensal, c.hoje, c.abertura], [9900, 209800, 199900]);
  // pacote novo não aceita extra no carrinho; pacote sem regra nenhuma não é vendido
  let erro = ""; try { montarCarrinho("pkg_premium_abcd", prod, ["crm"], r); } catch (e) { erro = (e as Error).message; } eq(erro, "invalid_item");
  erro = ""; try { montarCarrinho("pkg_outro", { pkg_outro: P("pkg_outro", "package", 100, 100, "month") }, [], r); } catch (e) { erro = (e as Error).message; } eq(erro, "not_available");
});

Deno.test("Só por link: o carrinho aceita pacote com situação link; em breve e escondido continuam recusados", () => {
  const cat = { ...CAT, pkg_essencial: { ...CAT.pkg_essencial, status: "link" } };
  eq(montarCarrinho("pkg_essencial", cat, []).hoje, 105800);
  for (const st of ["coming_soon", "hidden"]) eq(erro(() => montarCarrinho("pkg_essencial", { ...CAT, pkg_essencial: { ...CAT.pkg_essencial, status: st } }, [])), "not_available");
});

Deno.test("Serviço por empresa: a linha da empresa cobre só ela; a linha sem empresa vale para a primeira empresa da conta", () => {
  eq(coberto([{ company_id: "a" }], "a", "a"), true);
  eq(coberto([{ company_id: "a" }], "b", "a"), false);
  eq(coberto([{ company_id: null }], "a", "a"), true, "compra antiga cobre a primeira empresa");
  eq(coberto([{ company_id: null }], "b", "a"), false, "compra antiga não cobre a segunda empresa");
  eq(coberto([{ company_id: null }], null, null), true, "conta sem empresa");
  eq(coberto([{ company_id: "a" }], null, "a"), true, "sem empresa escolhida vale a primeira");
  eq(coberto([], "a", "a"), false);
});

Deno.test("Completo não inclui o telefone: ele fica como adicional à parte", () => {
  const m = PACOTES.pkg_completo;
  if (m.incluidos.includes("telefone") || !m.addons.includes("telefone") || !m.incluidos.includes("bookkeeping")) throw new Error(JSON.stringify(m));
});
