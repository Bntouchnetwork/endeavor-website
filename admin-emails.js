/* Admin › Teste de e-mails: a lista dos e-mails automáticos da plataforma, com "Enviar teste" em cada um.
   O teste usa dados de exemplo, vai para o endereço digitado aqui e sai com [TESTE] no assunto. Nada é gravado e nenhum link real é criado. */
(function () {
  'use strict';
  // [função, chave, e-mail, quando é enviado, quem recebe, grupo]
  var LISTA = [
    ['payments', 'receipt', 'Recibo de pagamento', 'Logo depois de o cliente pagar uma fatura ou uma compra da loja.', 'Cliente', 'compra'],
    ['payments', 'access_store', 'Acesso ao portal (compra pela loja)', 'Depois da primeira compra: link para criar a senha e ativar o autenticador.', 'Cliente', 'compra'],
    ['payments', 'intake', 'Questionário de abertura', 'Depois da compra de um pacote: link do questionário da empresa.', 'Cliente', 'compra'],
    ['payments', 'intake_reminder', 'Lembrete do questionário', 'Quando o questionário de abertura é reenviado.', 'Cliente', 'compra'],
    ['payments', 'team', 'Aviso de compra para a equipe', 'A cada compra ou evento de cobrança que a equipe precisa ver.', 'support@', 'compra'],
    ['payments', 'invoice', 'Fatura enviada', 'Quando uma fatura é enviada ao cliente.', 'Cliente', 'cobranca'],
    ['payments', 'invoice_reminder', 'Lembrete de fatura', 'Antes do vencimento de uma fatura em aberto.', 'Cliente', 'cobranca'],
    ['payments', 'invoice_overdue', 'Fatura em atraso', 'Depois do vencimento, enquanto a fatura não é paga.', 'Cliente', 'cobranca'],
    ['payments', 'failed', 'Pagamento recusado', 'Quando a cobrança da mensalidade no cartão falha.', 'Cliente', 'cobranca'],
    ['payments', 'proposal', 'Proposta', 'Quando você envia uma proposta.', 'Cliente', 'cobranca'],
    ['payments', 'ach', 'Autorização de débito automático', 'Quando você pede a autorização de débito em conta.', 'Cliente', 'cobranca'],
    ['payments', 'doc_request', 'Pedido de documentos', 'Quando você pede documentos pelo portal.', 'Cliente', 'acesso'],
    ['payments', 'access_client', 'Convite para o Portal do Cliente', 'Quando você convida um cliente para o portal.', 'Cliente', 'acesso'],
    ['payments', 'access_reset', 'Redefinir senha do portal', 'Quando você reenvia o acesso de quem já tem conta.', 'Cliente', 'acesso'],
    ['partner-invite', 'partner_invite', 'Convite do parceiro', 'Quando você cria um parceiro no Admin ou reenvia o convite.', 'Parceiro', 'parceiros'],
    ['partner-invite', 'partner_welcome', 'Boas-vindas do parceiro', 'Quando o parceiro se cadastra pelo site (ou pelo link de um master).', 'Parceiro', 'parceiros'],
    ['partner-invite', 'partner_contract', 'Contrato de parceiro para assinar', 'Quando você envia o contrato.', 'Parceiro', 'parceiros'],
    ['partner-invite', 'partner_contract_done', 'Contrato assinado pelas duas partes', 'Quando a Endeavor assina depois do parceiro.', 'Parceiro', 'parceiros'],
    ['crm', 'ref_step', 'Etapa da indicação', 'Quando a indicação muda de etapa (exemplo: Em contato).', 'Parceiro', 'parceiros'],
    ['crm', 'client_paid', 'Cliente pagou, comissão reservada', 'Quando o cliente indicado paga a abertura.', 'Parceiro', 'parceiros'],
    ['crm', 'commission_paid', 'Comissão enviada (payout)', 'Quando a comissão do parceiro é paga.', 'Parceiro', 'parceiros'],
    ['crm', 'master_paid', 'Master: pagamento de indicação de um parceiro dele', 'Quando o cliente de um parceiro do master paga a abertura.', 'Master', 'parceiros'],
    ['crm', 'followup_1', 'Follow-up 1 do lead', 'Dias depois do contato pelo site, se o lead não agendou.', 'Lead', 'crm'],
    ['crm', 'followup_2', 'Follow-up 2 do lead', 'Segundo lembrete para o lead que não agendou.', 'Lead', 'crm'],
    ['payments', 'addon_active', 'Serviço ativado no portal', 'Depois da compra de um add-on pela loja.', 'Cliente', 'compra'],
    ['regagent', 'correio', 'Correspondência recebida (Registered Agent)', 'Quando chega carta para a empresa do cliente.', 'Cliente', 'outros'],
    ['tools', 'esign', 'Pedido de assinatura eletrônica', 'Quando um documento é enviado para assinar.', 'Signatário', 'outros'],
    ['webinar', 'webinar', 'Live Webinar: inscrição confirmada', 'Quando alguém se inscreve num webinar. Sai sempre em português.', 'Inscrito', 'outros'],
    ['booking-notify', 'agenda', 'Agenda: teste de envio', 'Confere se os e-mails da Agenda estão saindo. Vai para o e-mail de avisos da Agenda, não para o endereço digitado.', 'Equipe', 'outros'],
    [null, 'marketing', 'Campanhas de marketing', 'Teste dentro de cada campanha, em Marketing.', 'Lista da campanha', 'outros', '#/marketing'],
    [null, 'meet', 'Web Meeting: e-mails do painel de ações', 'Enviados à mão pelo anfitrião durante a reunião (convite, contrato, documentos). Não são automáticos.', 'Convidados', 'outros']
  ];
  var GRUPOS = [['', 'Todos os e-mails'], ['compra', 'Compra pela loja'], ['cobranca', 'Faturas e cobrança'], ['acesso', 'Portal e documentos'], ['parceiros', 'Parceiros'], ['crm', 'Leads (CRM)'], ['outros', 'Outros módulos']];
  var ERRO = { invalid_email: 'Digite um e-mail válido no campo "Enviar para".', mail_not_configured: 'O envio de e-mail não está configurado nesta função.', unknown_email: 'Este e-mail ainda não tem teste. Recarregue a página.', forbidden: 'Somente o admin pode enviar testes.', unauthorized: 'Sessão vencida. Entre de novo.' };
  var M = window.__emailsTeste = window.__emailsTeste || { to: '', lang: 'pt', g: '', feitos: {} };
  async function enviar(ctx, fn, key) {
    var sess = (await ctx.sb.auth.getSession()).data.session;
    var r = await fetch(ctx.CFG.functionsUrl + '/' + fn, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: ctx.CFG.supabaseKey, Authorization: 'Bearer ' + sess.access_token }, body: JSON.stringify(fn === 'booking-notify' ? { action: 'test' } : fn === 'webinar' ? { acao: 'lw_email_teste', to: M.to } : { action: 'email_test', key: key, to: M.to, lang: M.lang }) });
    var j = await r.json().catch(function () { return {}; });
    var falha = j.error || j.erro || (j.email === false ? 'mail_not_configured' : '');
    if (!r.ok || falha) { var e = new Error(ERRO[falha] || j.detail || falha || ('Erro ' + r.status)); throw e; }
    return j;
  }
  async function render(view, ctx) {
    var esc = ctx.esc;
    view.innerHTML = '<div class="console__head"><div><h1>Teste de e-mails</h1><p class="portal-muted">Envie para você mesmo cada e-mail automático da plataforma, com dados de exemplo e [TESTE] no assunto. Os links do teste são de exemplo.</p></div></div>' +
      '<div class="toolbar" style="gap:.6rem;align-items:end;flex-wrap:wrap;margin-bottom:.75rem"><div class="field" style="margin:0;min-width:17rem"><label for="et-to">Enviar para</label><input id="et-to" type="email" autocomplete="off" placeholder="seu@email.com" maxlength="200"></div>' +
      '<div class="field" style="margin:0"><label for="et-lang">Idioma</label><select id="et-lang"><option value="pt">Português</option><option value="en">English</option><option value="es">Español</option></select></div>' +
      '<div class="field" style="margin:0"><label for="et-g">Mostrar</label><select id="et-g">' + GRUPOS.map(function (g) { return '<option value="' + g[0] + '">' + g[1] + '</option>'; }).join('') + '</select></div>' +
      '<span class="portal-muted" id="et-n" aria-live="polite" style="padding-bottom:.6rem"></span></div><div class="portal-alert" id="et-m" role="status"></div><div id="et-box"></div>';
    var to = ctx.$('#et-to'), lg = ctx.$('#et-lang'), gr = ctx.$('#et-g'), box = ctx.$('#et-box'), m = ctx.$('#et-m');
    to.value = M.to; lg.value = M.lang; gr.value = M.g;
    to.oninput = function () { M.to = to.value.trim().toLowerCase(); }; lg.onchange = function () { M.lang = lg.value; };
    function lista() {
      var ls = LISTA.filter(function (x) { return !M.g || x[5] === M.g; });
      ctx.$('#et-n').textContent = ls.length + ' e-mail' + (ls.length === 1 ? '' : 's');
      box.innerHTML = window.AdminHub ? AdminHub.tabela([['E-mail'], ['Quando é enviado'], ['Quem recebe'], ['Teste']], 'Nenhum e-mail neste grupo.') : '';
      var linhas = ls.map(function (x) {
        var feito = M.feitos[x[1]];
        return '<tr><td><strong>' + esc(x[2]) + '</strong></td><td>' + esc(x[3]) + '</td><td>' + esc(x[4]) + '</td><td style="white-space:nowrap">' +
          (x[0] ? '<button type="button" class="btn btn--navy btn--xs" data-et="' + x[1] + '" data-fn="' + x[0] + '">Enviar teste</button> <span class="portal-muted" data-st="' + x[1] + '">' + esc(feito || '') + '</span>'
            : (x[6] ? '<a class="btn btn--ghost btn--xs" href="' + x[6] + '">Abrir a tela</a>' : '<span class="portal-muted">Sem teste</span>')) + '</td></tr>';
      });
      var ligar = function () { box.querySelectorAll('[data-et]').forEach(function (b) { b.onclick = async function () {
        if (b.dataset.fn !== 'booking-notify' && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(M.to)) { ctx.msg(m, ERRO.invalid_email, 'error'); return to.focus(); }
        var st = box.querySelector('[data-st="' + b.dataset.et + '"]'); b.disabled = true; st.textContent = 'Enviando…';
        try { var r = await enviar(ctx, b.dataset.fn, b.dataset.et); M.feitos[b.dataset.et] = 'Enviado às ' + new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); st.textContent = M.feitos[b.dataset.et]; ctx.msg(m, 'Teste enviado para ' + ((r && r.to && b.dataset.fn === 'booking-notify') ? r.to : M.to) + '. Olhe a caixa de entrada e também o spam.', 'ok'); }
        catch (e) { st.textContent = 'Não saiu'; ctx.msg(m, 'O teste não saiu: ' + (e.message || 'erro'), 'error'); }
        b.disabled = false;
      }; }); };
      var sec = box.firstElementChild; if (!sec) return;
      sec.querySelector('.hb-vazio').hidden = !!linhas.length; sec.querySelector('.table-wrap').hidden = !linhas.length;
      if (linhas.length) { sec.onpagina = ligar; AdminHub.paginas(sec, linhas, 52); }
    }
    gr.onchange = function () { M.g = gr.value; lista(); };
    lista();
  }
  window.AdminEmails = { render: render, lista: LISTA };
})();
