// Site Builder com IA: regras puras (sem banco nem rede), testadas em tests/sites-ai.test.ts.
// A IA devolve o conteúdo do site; aqui ele é conferido e cortado antes de chegar ao editor do cliente.
// deno-lint-ignore no-explicit-any
type Row = Record<string, any>;
export const PALETAS = ["navy", "ocean", "teal", "forest", "burgundy", "terracotta", "plum", "charcoal"];
const CAT: Record<string, string> = { general: "general", realestate: "agent", brokerage: "broker" };
const CAT_INV: Record<string, string> = { agent: "realestate", broker: "brokerage" };

/** Texto simples: sem marcação, sem links, sem quebras estranhas, cortado no tamanho. */
export function texto(v: unknown, max: number): string {
  return String(v ?? "").replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\bhttps?:\/\/\S+/gi, "").replace(/\bwww\.\S+/gi, "").replace(/[*_`#]{2,}/g, "").replace(/\s+/g, " ").trim().slice(0, max);
}

/** O que a IA devolveu vira o que o editor aplica. Campo ausente ou inválido não entra (o editor mantém o que tinha). */
export function limpaIa(out: Row | null | undefined, atual?: { template?: string; palette?: string }) {
  const o: Row = out && typeof out === "object" ? out : {};
  const catAtual = String(atual?.template || "").split("-")[0], layAtual = String(atual?.template || "").split("-")[1];
  // um site antigo (construção, limpeza) continua no modelo dele; a IA só escolhe entre geral, corretor e imobiliária
  const cat = CAT[String(o.kind)] || (["build", "cleanbiz", "cleanhome"].includes(catAtual) ? catAtual : CAT[CAT_INV[catAtual]] || "general");
  const manter = ["build", "cleanbiz", "cleanhome"].includes(catAtual) && !["realestate", "brokerage"].includes(String(o.kind));
  const layout = o.layout === "a" || o.layout === "b" ? o.layout : layAtual === "b" ? "b" : "a";
  const patch: Row = {};
  const tagline = texto(o.tagline, 110); if (tagline.length >= 3) patch.tagline = tagline;
  const about = texto(o.about, 900); if (about.length >= 20) patch.about = about;
  if (Array.isArray(o.services)) {
    const sv = o.services.map((s: Row) => ({ t: texto(s?.t, 60), d: texto(s?.d, 140) })).filter((s: Row) => s.t.length >= 2).slice(0, 9);
    if (sv.length) patch.services = sv;
  }
  if (Array.isArray(o.highlights)) patch.highlights = o.highlights.map((h: unknown) => texto(h, 100)).filter((h: string) => h.length >= 3).slice(0, 4);
  const cta = texto(o.cta, 28); if (cta.length >= 2) patch.cta = cta;
  return { template: (manter ? catAtual : cat) + "-" + layout, palette: PALETAS.includes(String(o.palette)) ? String(o.palette) : PALETAS.includes(String(atual?.palette)) ? String(atual?.palette) : "navy", patch, note: texto(o.note, 240) };
}

/** O conteúdo atual do site, resumido para a IA revisar (só o que ela pode mudar). */
export function resumoAtual(site: Row | null | undefined) {
  const d: Row = site?.data && typeof site.data === "object" ? site.data : {};
  const [cat, lay] = String(site?.template || "general-a").split("-");
  return { kind: CAT_INV[cat] || "general", layout: lay === "b" ? "b" : "a", palette: PALETAS.includes(String(site?.palette)) ? site!.palette : "navy", tagline: texto(d.tagline, 110), about: texto(d.about, 900),
    services: (Array.isArray(d.services) ? d.services : []).slice(0, 9).map((s: Row) => ({ t: texto(s?.t, 60), d: texto(s?.d, 140) })), highlights: (Array.isArray(d.highlights) ? d.highlights : []).slice(0, 4).map((h: unknown) => texto(h, 100)), cta: texto(d.cta, 28) };
}

/** Primeiro dia do mês (UTC): o limite de pedidos à IA é por mês. */
export const inicioDoMes = (agora = new Date()) => new Date(Date.UTC(agora.getUTCFullYear(), agora.getUTCMonth(), 1)).toISOString();
