// regagent/core: funções puras da integração Registered Agent & Mail (sem rede, sem banco), cobertas por testes.
// Autenticação da Corporate Tools API conforme os exemplos oficiais (github.com/corptools-api/CorpTools-API-Examples):
//   JWT HS256 assinado com a Secret Key; cabeçalho { access_key }; payload { path, content },
//   onde content = SHA-256 (hex) do corpo JSON, ou da string vazia quando não há corpo; path sem a query string.

// deno-lint-ignore no-explicit-any
export type Row = Record<string, any>;
const te = new TextEncoder();
const b64u = (b: Uint8Array | string) => btoa(typeof b === "string" ? unescape(encodeURIComponent(b)) : String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export async function sha256Hex(s: string) { return [...new Uint8Array(await crypto.subtle.digest("SHA-256", te.encode(s)))].map((x) => x.toString(16).padStart(2, "0")).join(""); }
export async function signToken(accessKey: string, secretKey: string, path: string, body?: unknown) {
  const head = b64u(JSON.stringify({ typ: "JWT", alg: "HS256", access_key: accessKey }));
  const pay = b64u(JSON.stringify({ path: path.split("?")[0], content: await sha256Hex(body == null ? "" : JSON.stringify(body)) }));
  const key = await crypto.subtle.importKey("raw", te.encode(secretKey), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return `${head}.${pay}.${b64u(new Uint8Array(await crypto.subtle.sign("HMAC", key, te.encode(`${head}.${pay}`))))}`;
}
// query string como nos exemplos oficiais (listas viram chave[]=valor)
export function qs(params: Row = {}) {
  const out: string[] = [];
  for (const [k, v] of Object.entries(params)) {
    if (v == null || v === "") continue;
    if (Array.isArray(v)) v.forEach((x) => out.push(`${encodeURIComponent(k)}[]=${encodeURIComponent(String(x))}`));
    else out.push(`${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`);
  }
  return out.length ? "?" + out.join("&") : "";
}

/* ---------- leitura tolerante das respostas (o formato exato não está na documentação pública) ---------- */
export function list(j: unknown, ...keys: string[]): Row[] {
  if (Array.isArray(j)) return j as Row[];
  if (!j || typeof j !== "object") return [];
  const o = j as Row;
  for (const k of [...keys, "result", "results", "data", "items"]) { if (Array.isArray(o[k])) return o[k]; if (o[k] && typeof o[k] === "object") { const in2 = list(o[k], ...keys); if (in2.length) return in2; } }
  for (const v of Object.values(o)) if (Array.isArray(v) && v.length && typeof v[0] === "object") return v as Row[];
  return [];
}
const str = (...v: unknown[]) => { for (const x of v) { if (typeof x === "string" && x.trim()) return x.trim(); if (typeof x === "number") return String(x); } return ""; };
const iso = (...v: unknown[]) => { for (const x of v) { if (!x) continue; const d = new Date(String(x)); if (!isNaN(d.getTime()) && d.getFullYear() > 1990) return d.toISOString(); } return null; };
export function parseCompany(c: Row) {
  return { external_id: str(c.id, c.company_id, c.uuid), name: str(c.name, c.company_name, c.legal_name).slice(0, 300), home_state: str(c.home_state, c.domestic_jurisdiction, c.jurisdiction?.state_province_region, c.jurisdiction).slice(0, 60) || null, entity_type: str(c.entity_type, c.entity_type_name, c.type).slice(0, 80) || null };
}
export function parseService(s: Row) {
  const j = s.jurisdiction ?? s.state ?? s.jurisdiction_name;
  return { external_id: str(s.id, s.service_id, s.uuid), company_external_id: str(s.company_id, s.company?.id), company_name: str(s.company_name, s.company?.name, typeof s.company === "string" ? s.company : ""),
    kind: str(s.type, s.kind, s.service_type, s.product?.kind, s.product?.name, s.name).slice(0, 80) || null,
    jurisdiction: str(typeof j === "object" && j ? str(j.abbreviation, j.state_province_region, j.name) : j).slice(0, 60) || null,
    status: str(s.status, s.state_status).slice(0, 40) || null,
    renewal_date: (iso(s.renewal_date, s.next_renewal_date, s.next_renewal, s.expires_at, s.expiration_date, s.stop_date) || "").slice(0, 10) || null,
    started_on: (iso(s.start_date, s.started_at, s.started_on, s.signup_date, s.created_at) || "").slice(0, 10) || null };
}
// endereço que o fornecedor dá à empresa (com a suite), quando a resposta traz esse dado
export function parseAddress(o: Row): string | null {
  const a = o?.registered_agent_address ?? o?.registered_office ?? o?.mailing_address ?? o?.address ?? o?.addresses?.[0];
  if (!a) return null;
  if (typeof a === "string") return a.trim().slice(0, 300) || null;
  const l = [str(a.line1, a.address1, a.street, a.street_address), str(a.line2, a.address2, a.suite, a.unit), [str(a.city), str(a.state_province_region, a.state), str(a.postal_code, a.zip, a.zip_code)].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  return l.slice(0, 300) || null;
}
export function parseDocument(d: Row) {
  return { external_id: str(d.id, d.document_id, d.uuid), company_external_id: str(d.company_id, d.company?.id), company_name: str(d.company_name, d.company?.name, typeof d.company === "string" ? d.company : ""),
    title: str(d.title, d.name, d.document_type, d.type, d.category, d.description).slice(0, 200) || "Document",
    type: str(d.type, d.document_type, d.category, d.kind).slice(0, 80), sender: str(d.sender, d.from, d.agency?.name, d.agency_name).slice(0, 200) || null,   // "source" é como o arquivo entrou (ex.: manual), não o remetente
    received_at: iso(d.received_at, d.received_on, d.date_received, d.created_at, d.created, d.date, d.uploaded_at), pages: Number(d.page_count ?? d.pages ?? d.num_pages) || null, status: str(d.status) };
}

/* ---------- ligação com as empresas da Endeavor: só quando o nome bate com uma única empresa ---------- */
export const normName = (s: unknown) => String(s ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/&/g, " and ").replace(/\b(l\.?l\.?c\.?|inc\.?|incorporated|corp\.?|corporation|co\.?|ltd\.?|limited|company|l\.?p\.?|pllc)\b/g, " ").replace(/[^a-z0-9]+/g, " ").trim();
export function matchCompany(name: string, companies: { id: string; client_id: string; legal_name: string }[]) {
  const n = normName(name); if (n.length < 3) return null;
  const hit = companies.filter((c) => normName(c.legal_name) === n);
  return hit.length === 1 ? hit[0] : null;
}

/* ---------- classificação por regra (título, tipo e remetente); a IA pode refinar, mas nunca rebaixa um documento legal ---------- */
export type Cat = "government" | "irs" | "state" | "legal" | "sop" | "business" | "annual_report" | "other";
export type Prio = "normal" | "high" | "urgent";
export const CATS: Cat[] = ["government", "irs", "state", "legal", "sop", "business", "annual_report", "other"];
export function classify(o: { title?: string; type?: string; sender?: string | null }): { category: Cat; priority: Prio } {
  const t = `${o.title || ""} ${o.type || ""} ${o.sender || ""}`.toLowerCase();
  if (/service of process|\bsop\b|summons|subpoena|complaint|lawsuit|garnishment|writ\b|citation|petition/.test(t)) return { category: "sop", priority: "urgent" };
  if (/\bcourt\b|legal notice|attorney general|judgment|\blien\b|levy|demand letter|cease and desist/.test(t)) return { category: "legal", priority: "urgent" };
  if (/\birs\b|internal revenue|\bcp ?\d{2,4}[a-z]?\b|\b147c\b|form 1120|form 1065|form 5472|ein (confirmation|assignment)|department of the treasury/.test(t)) return { category: "irs", priority: "high" };
  if (/annual report|franchise tax|statement of information|biennial report|periodic report|annual registration/.test(t)) return { category: "annual_report", priority: "high" };
  if (/secretary of state|division of corporations|department of (state|revenue|labor)|sunbiz|comptroller|state tax|reemployment|unemployment/.test(t)) return { category: "state", priority: "high" };
  if (/\bcounty\b|\bcity of\b|municipal|federal|government|agency|\bfincen\b|\bboi\b|census|department of/.test(t)) return { category: "government", priority: "normal" };
  if (/invoice|statement|bank|insurance|vendor|solicitation|advert|offer/.test(t)) return { category: "business", priority: "normal" };
  return { category: "other", priority: "normal" };
}
const PR: Record<Prio, number> = { normal: 0, high: 1, urgent: 2 };
export function mergeAi(rule: { category: Cat; priority: Prio }, ai: Row | null): { category: Cat; priority: Prio; by: "rule" | "ai" } {
  if (!ai || !CATS.includes(ai.category)) return { ...rule, by: "rule" };
  const legalRule = rule.category === "sop" || rule.category === "legal";
  const category: Cat = legalRule ? rule.category : ai.category;
  let priority: Prio = ["normal", "high", "urgent"].includes(ai.priority) ? ai.priority : rule.priority;
  if (PR[priority] < PR[rule.priority]) priority = rule.priority;
  if (category === "sop" || category === "legal") priority = "urgent";
  return { category, priority, by: legalRule ? "rule" : "ai" };
}

/* ---------- texto para a IA: sem números sensíveis ---------- */
export function scrub(t: string) {
  return t.replace(/\b\d{3}-\d{2}-\d{4}\b/g, "[removed]").replace(/\b9\d{2}-\d{2}-\d{4}\b/g, "[removed]").replace(/\b\d{2}-\d{7}\b/g, "[removed]").replace(/\b\d[\d -]{7,}\d\b/g, (m) => (m.replace(/\D/g, "").length >= 9 ? "[removed]" : m));
}
// prazos que a IA apontou: só valem com data válida, não muito antiga, e com o trecho literal presente no texto
export function validDeadlines(ai: Row | null, text: string, today = new Date()) {
  const flat = text.replace(/\s+/g, " ").toLowerCase(), min = new Date(today.getTime() - 30 * 864e5), max = new Date(today.getTime() + 3 * 365 * 864e5);
  const out: { title: string; date: string; quote: string }[] = [];
  for (const d of Array.isArray(ai?.deadlines) ? ai!.deadlines : []) {
    const date = String(d?.date || ""), title = String(d?.title || "").trim().slice(0, 180), quote = String(d?.quote || "").replace(/\s+/g, " ").trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || title.length < 3 || quote.length < 6) continue;
    const dt = new Date(date + "T12:00:00Z"); if (isNaN(dt.getTime()) || dt < min || dt > max) continue;
    if (!flat.includes(quote.toLowerCase())) continue;
    if (!out.some((x) => x.date === date)) out.push({ title, date, quote: quote.slice(0, 300) });
  }
  return out.slice(0, 4);
}
export const STATES = "AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY".split(" ");
// operações da API que criam pedido, cobrança ou mudam a conta no fornecedor: nunca rodam em teste nem em sincronização
export const WRITES = ["POST /services", "POST /services/:id/cancel-request", "POST /services/:id/info", "POST /shopping-cart", "POST /shopping-cart/checkout", "POST /invoices/pay", "POST /payment-methods", "PATCH /payment-methods", "DELETE /payment-methods", "POST /companies", "PATCH /companies", "POST /order-items/requiring-attention"];
export const READS = ["GET /account", "GET /companies", "GET /services", "GET /documents", "GET /documents/:id", "GET /documents/:id/download", "GET /callbacks"];
