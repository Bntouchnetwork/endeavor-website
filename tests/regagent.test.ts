const assert = (c: unknown, m = "assert") => { if (!c) throw new Error(m); };
const assertEquals = (a: unknown, b: unknown) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error("esperado " + JSON.stringify(b) + ", veio " + JSON.stringify(a)); };
import { parseAddress, classify, list, matchCompany, mergeAi, parseCompany, parseDocument, parseService, qs, scrub, sha256Hex, signToken, validDeadlines } from "../supabase/functions/regagent/core.ts";

const dec = (s: string) => JSON.parse(atob(s.replace(/-/g, "+").replace(/_/g, "/")));
Deno.test("token: HS256, access_key no cabeçalho, path sem query e hash do corpo", async () => {
  const t = await signToken("AK123", "segredo", "/documents?status=unread");
  const [h, p, s] = t.split(".");
  assertEquals(dec(h), { typ: "JWT", alg: "HS256", access_key: "AK123" });
  assertEquals(dec(p), { path: "/documents", content: await sha256Hex("") });
  assertEquals(dec(p).content, "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode("segredo"), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  const sig = Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
  assert(await crypto.subtle.verify("HMAC", key, sig, new TextEncoder().encode(h + "." + p)));
  const body = { url: "https://x.test/h" };
  assertEquals(dec((await signToken("AK123", "segredo", "/callbacks", body)).split(".")[1]).content, await sha256Hex(JSON.stringify(body)));
  assert(!t.includes("segredo"));
});
Deno.test("query string como nos exemplos oficiais", () => {
  assertEquals(qs({ company_id: "a b", ids: ["1", "2"], vazio: "" }), "?company_id=a%20b&ids[]=1&ids[]=2");
  assertEquals(qs({}), "");
});
Deno.test("leitura tolerante das respostas", () => {
  assertEquals(list([{ id: 1 }]).length, 1);
  assertEquals(list({ result: [{ id: 1 }, { id: 2 }] }).length, 2);
  assertEquals(list({ success: true, result: { companies: [{ id: 1 }] } }, "companies").length, 1);
  assertEquals(list(null).length, 0);
  assertEquals(parseAddress({ address: { line1: "30 N Gould St", suite: "Ste 4521", city: "Sheridan", state: "WY", zip: "82801" } }), "30 N Gould St, Ste 4521, Sheridan WY 82801");
  assertEquals(parseAddress({ name: "x" }), null);
  assertEquals(parseCompany({ id: "c1", name: "Acme LLC", home_state: "Florida", entity_type: "Limited Liability Company" }).external_id, "c1");
  assertEquals(parseService({ id: "s1", company: { id: "c1", name: "Acme LLC" }, jurisdiction: { abbreviation: "FL" }, status: "active", renewal_date: "2027-03-01" }), { external_id: "s1", company_external_id: "c1", company_name: "Acme LLC", kind: null, jurisdiction: "FL", status: "active", renewal_date: "2027-03-01", started_on: null });
  const d = parseDocument({ id: "d1", company_id: "c1", title: "Annual Report Notice", created_at: "2026-11-02T10:00:00Z", page_count: 3 });
  assertEquals([d.external_id, d.company_external_id, d.pages, d.received_at], ["d1", "c1", 3, "2026-11-02T10:00:00.000Z"]);
});
Deno.test("ligação automática só com nome igual e único", () => {
  const cos = [{ id: "1", client_id: "a", legal_name: "Acme Holdings, LLC" }, { id: "2", client_id: "b", legal_name: "Beta Inc." }, { id: "3", client_id: "c", legal_name: "Beta Corp" }];
  assertEquals(matchCompany("ACME HOLDINGS LLC", cos)?.id, "1");
  assertEquals(matchCompany("Beta", cos), null);       // duas empresas com o mesmo nome: fica para o admin
  assertEquals(matchCompany("Outra LLC", cos), null);
});
Deno.test("classificação por regra e prioridade dos documentos legais", () => {
  assertEquals(classify({ title: "Summons and Complaint" }), { category: "sop", priority: "urgent" });
  assertEquals(classify({ title: "Notice", sender: "Internal Revenue Service" }).category, "irs");
  assertEquals(classify({ title: "Florida Annual Report reminder" }).category, "annual_report");
  assertEquals(classify({ title: "Letter", sender: "Florida Department of Revenue" }).category, "state");
  assertEquals(classify({ title: "Scan 0042" }), { category: "other", priority: "normal" });
  // a IA não rebaixa um documento legal nem a prioridade dada pela regra
  assertEquals(mergeAi({ category: "sop", priority: "urgent" }, { category: "business", priority: "normal" }), { category: "sop", priority: "urgent", by: "rule" });
  assertEquals(mergeAi({ category: "other", priority: "normal" }, { category: "irs", priority: "high" }), { category: "irs", priority: "high", by: "ai" });
  assertEquals(mergeAi({ category: "other", priority: "normal" }, { category: "legal", priority: "normal" }).priority, "urgent");
  assertEquals(mergeAi({ category: "irs", priority: "high" }, { category: "inventada" }).by, "rule");
});
Deno.test("texto para a IA sem números sensíveis; prazos só com trecho literal", () => {
  const s = scrub("SSN 123-45-6789, EIN 12-3456789, conta 0012 3456 7890, CP 2000, 2026-12-31");
  assert(!/123-45-6789|12-3456789|3456 7890/.test(s) && s.includes("CP 2000") && s.includes("2026-12-31"));
  const txt = "Your annual report is due by May 1, 2027. Failure to file results in a late fee.";
  const ai = { deadlines: [{ title: "Annual report", date: "2027-05-01", quote: "due by May 1, 2027" }, { title: "Inventado", date: "2027-06-01", quote: "pay before June 1" }, { title: "Data ruim", date: "01/05/2027", quote: "due by May 1, 2027" }] };
  assertEquals(validDeadlines(ai, txt, new Date("2026-12-07T00:00:00Z")), [{ title: "Annual report", date: "2027-05-01", quote: "due by May 1, 2027" }]);
  assertEquals(validDeadlines(null, txt), []);
});
