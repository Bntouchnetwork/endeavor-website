// Regras da Telefonia (sem banco nem rede): deno test --allow-read --no-lock tests/telefonia.test.ts
import { decidirChamada, e164, ehDemo, estimarEncaminhamento, limparRouting, numerosDemo, paisDe, palavraChave, partesSms, podeEnviarSms, situacaoConsumo, tipoDoNumero } from "../supabase/functions/telephony/regras.ts";
import { demo, telnyx } from "../supabase/functions/telephony/provedor.ts";

const eq = (a: unknown, b: unknown, m = "") => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m} esperado ${JSON.stringify(b)}, veio ${JSON.stringify(a)}`); };
const sim = (v: unknown, m: string) => { if (!v) throw new Error(m); };

Deno.test("números: E.164, tipo, país e faixa de demonstração", () => {
  eq(e164("(407) 555-0123"), "+14075550123");
  eq(e164("+55 11 91234-5678"), "+5511912345678");
  eq(e164("123"), "");
  eq(tipoDoNumero("+18885550100"), "tollfree");
  eq(tipoDoNumero("+14075550100"), "local");
  eq(tipoDoNumero("+5511912345678"), "");
  eq(paisDe("+5511912345678"), "BR");
  const d = numerosDemo("tollfree", "833");
  sim(d.length === 6 && d.every((n) => n.startsWith("+1833") && ehDemo(n)), "toll-free de demonstração na faixa 555-01XX");
  sim(numerosDemo("local", "305").every((n) => n.startsWith("+1305555") && ehDemo(n)), "local de demonstração");
  sim(!ehDemo("+14075551234"), "número fora da faixa de ficção não é demonstração");
});

Deno.test("atendimento: horário comercial, feriado, não perturbe e destino", () => {
  const r = limparRouting({ horario: { ativo: true, tz: "America/New_York", dias: { 1: [["09:00", "18:00"]], 9: [["01:00", "02:00"]] } }, feriados: [{ data: "2026-11-26", nome: "Thanksgiving" }],
    destino: "numero", encaminhar_para: "+5511912345678", gravar: true, greeting: { pt: "Obrigado por ligar <b>", xx: "não" } }, { encaminhamento: false, gravacao: false });
  eq(r.destino, "app", "sem permissão de encaminhamento volta para o app");
  eq(r.gravar, false, "sem permissão, sem gravação");
  eq(Object.keys(r.horario.dias), ["1"]);
  eq(r.greeting, { pt: "Obrigado por ligar b" });
  const seg10h = Date.UTC(2026, 10, 16, 15, 0), seg20h = Date.UTC(2026, 10, 17, 1, 0), feriado = Date.UTC(2026, 10, 26, 15, 0);
  eq(decidirChamada(r, seg10h).acao, "app");
  eq(decidirChamada(r, seg20h), { aberto: false, motivo: "fora_do_horario", acao: "voicemail" });
  eq(decidirChamada(r, feriado).motivo, "feriado");
  eq(decidirChamada({ ...r, nao_perturbe: true }, seg10h).motivo, "nao_perturbe");
  const enc = limparRouting({ destino: "numero", encaminhar_para: "+14075550111" }, { encaminhamento: true, gravacao: true });
  eq([enc.destino, enc.encaminhar_para], ["numero", "+14075550111"]);
  eq(decidirChamada(enc, seg10h).acao, "encaminhar");
});

Deno.test("encaminhamento: soma as duas pernas e aplica a margem; sem tarifa conferida não estima", () => {
  const rates = [
    { item: "voz_entrada_tollfree", custo: 0.02, verificado_em: "2026-11-18" }, { item: "voz_entrada_local", custo: 0.005, verificado_em: "2026-11-18" },
    { item: "voz_saida_US", custo: 0.007, verificado_em: "2026-11-18" }, { item: "voz_saida_BR", custo: 0.05, verificado_em: "2026-11-10" }];
  const br = estimarEncaminhamento(rates, "tollfree", "+5511912345678", 30) as any;
  sim(br.ok && Math.abs(br.custo_minuto - 0.07) < 1e-9 && Math.abs(br.preco_minuto - 0.091) < 1e-9 && br.verificado_em === "2026-11-10", "Brasil: entrada toll-free + saída BR, com 30%");
  const us = estimarEncaminhamento(rates, "local", "+14075550111", 30) as any;
  sim(us.ok && Math.abs(us.custo_minuto - 0.012) < 1e-9 && us.preco_minuto < br.preco_minuto, "EUA custa diferente do Brasil");
  const mx = estimarEncaminhamento(rates, "local", "+525512345678", 30) as any;
  sim(!mx.ok && mx.falta.includes("saída para MX"), "sem tarifa do México: não estima");
});

Deno.test("consumo: franquia, alertas de 80% e 100% e limite de gasto", () => {
  const plano = { minutos: 500, sms: 250 };
  eq(situacaoConsumo({ minutos_entrada: 300, minutos_saida: 100, sms_entrada: 10 }, plano, null).alerta, 80);
  eq(situacaoConsumo({ minutos_entrada: 500, sms_saida: 1 }, plano, null).alerta, 100);
  eq(situacaoConsumo({ minutos_entrada: 10 }, plano, null).alerta, 0);
  sim(situacaoConsumo({ preco: 50 }, plano, 5000).bloqueado, "gasto extra no limite bloqueia");
  sim(situacaoConsumo({}, plano, null).estimado, "sem reconciliação é estimado");
});

Deno.test("SMS: STOP/HELP, opt-out e registro A2P/toll-free", () => {
  eq(palavraChave("STOP"), "stop"); eq(palavraChave(" parar! "), "stop"); eq(palavraChave("Start"), "start"); eq(palavraChave("ajuda"), "help"); eq(palavraChave("stop by tomorrow"), "");
  sim(!podeEnviarSms({ tipo: "local", sms_registro: "aprovado" }, { estado: "opt_out" }, false).ok, "opt-out bloqueia");
  sim(/10DLC/.test(podeEnviarSms({ tipo: "local", sms_registro: "pendente" }, null, false).motivo), "local sem 10DLC aprovado não envia");
  sim(/toll-free/.test(podeEnviarSms({ tipo: "tollfree", sms_registro: "nao_iniciado" }, null, false).motivo), "toll-free sem verificação não envia");
  sim(podeEnviarSms({ tipo: "local", sms_registro: "nao_aplicavel" }, null, true).ok, "demonstração envia (fictício)");
  eq(partesSms("a".repeat(160)), 1); eq(partesSms("a".repeat(161)), 2); eq(partesSms("ç".repeat(71)), 2);
});

Deno.test("provedor: demonstração identificada; Telnyx nunca compra na fase 1", async () => {
  eq((await demo.estado()).estado, "demonstracao");
  sim((await demo.buscarNumeros("local", "407")).every((n) => n.demo), "busca de demonstração marca demo");
  const semChave = telnyx(() => undefined);
  eq((await semChave.estado()).estado, "nao_configurado");
  const comChave = telnyx((k) => k === "TELNYX_API_KEY" ? "x" : undefined);
  eq((await comChave.estado()).estado, "configurado_nao_verificado");
  let erro = ""; try { await comChave.comprarNumero("+14075550100"); } catch (e) { erro = (e as Error).message; }
  sim(/bloqueada/.test(erro), "compra real bloqueada");
});

Deno.test("saudação gravada pelo celular: tipo, tamanho e duração conferidos", async () => {
  const { conferirSaudacao, tipoSaudacao } = await import("../supabase/functions/telephony/regras.ts");
  eq(conferirSaudacao("audio/webm;codecs=opus", 80_000, 12.4), { ok: true, mime: "audio/webm", ext: "webm", dur: 12 });
  eq(conferirSaudacao("audio/mp4", 300_000, 46), { ok: true, mime: "audio/mp4", ext: "m4a", dur: 45 });
  eq(conferirSaudacao("video/mp4", 80_000, 10).ok, false);
  eq(conferirSaudacao("audio/webm", 50, 10).ok, false);
  eq(conferirSaudacao("audio/webm", 2_000_000, 10).ok, false);
  eq(conferirSaudacao("audio/webm", 80_000, 0).ok, false);
  eq(conferirSaudacao("audio/webm", 80_000, 90).ok, false);
  eq([tipoSaudacao("greeting"), tipoSaudacao("away"), tipoSaudacao("outro")], ["greeting", "away", null]);
});

Deno.test("contatos do telefone: os do CRM entram sozinhos, sem repetir o mesmo telefone", async () => {
  const { juntarContatos } = await import("../supabase/functions/telephony/regras.ts");
  const r = juntarContatos([{ id: "a", nome: "Zé Manual", telefone: "+14075550101", origem: "manual" }],
    [{ id: "c1", name: "Ana CRM", phone: "(407) 555-0102", email: "ana@x.com" }, { id: "c2", name: "Zé no CRM", phone: "+1 407 555 0101" }, { id: "c3", name: "Sem fone", phone: "abc" }, { id: "c4", name: "Ana repetida", phone: "4075550102" }]);
  eq(r.map((c: { nome: string }) => c.nome), ["Ana CRM", "Zé Manual"]);
  eq([r[0].id, r[0].telefone, r[0].crm, r[0].email], ["crm:c1", "+14075550102", true, "ana@x.com"]);
  eq(juntarContatos([], []), []);
});

Deno.test("arquivo de contatos (vCard) do iPhone", async () => {
  const { lerVcard } = await import("../supabase/functions/telephony/regras.ts");
  const vcf = "BEGIN:VCARD\r\nVERSION:3.0\r\nN:Silva;Maria;;;\r\nFN:Maria Silva\r\nORG:Padaria Sol;\r\nEMAIL;type=INTERNET;type=HOME:maria@sol.com\r\nTEL;type=CELL;type=VOICE;type=pref:+55 11 98888-7777\r\nitem1.TEL:(407) 555-0123\r\nEND:VCARD\r\n" +
    "BEGIN:VCARD\nVERSION:3.0\nN:Souza;João;;;\nTEL;type=CELL:407-555-0123\nEND:VCARD\nBEGIN:VCARD\nFN:Sem Telefone\nEMAIL:x@y.com\nEND:VCARD\nBEGIN:VCARD\nORG:Só Empresa LLC\nTEL:+1 321 555 0000\nEND:VCARD\n";
  const r = lerVcard(vcf);
  eq(r, [{ nome: "Maria Silva", telefone: "+5511988887777", email: "maria@sol.com", empresa: "Padaria Sol" }, { nome: "Maria Silva", telefone: "+14075550123", email: "maria@sol.com", empresa: "Padaria Sol" },
    { nome: "Só Empresa LLC", telefone: "+13215550000", email: null, empresa: "Só Empresa LLC" }]);
  eq(lerVcard("isto não é um vcard"), []);
  eq(lerVcard(vcf, 1).length, 1);
});
