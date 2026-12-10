/* Admin > Registered Agent (Registered Agent & Mail Management).
   Fornecedor wholesale: Registered Agents Inc. (Corporate Tools API). As chaves são digitadas na aba Integração,
   vão direto para o cofre (Vault) e nunca voltam para a tela. Testar e sincronizar só fazem consultas de leitura. */
(function () {
  'use strict';
  var SVC = { ra_service: 'Registered Agent Service', ra_renewal: 'Registered Agent Renewal', ra_change: 'Change of Registered Agent', formation_essencial: 'Business Formation · Essencial', formation_completo: 'Business Formation · Completo', virtual_mailbox: 'Business Address com Mailing Service', mail_forwarding: 'Mail Forwarding', doc_scanning: 'Document Scanning' };
  var CAT = { government: 'Governo', irs: 'IRS', state: 'Estado', legal: 'Documento legal', sop: 'Service of Process', business: 'Comercial', annual_report: 'Annual Report', other: 'Outros' };
  var OST = { requested: 'Pedido (aguarda pagamento)', awaiting_payment: 'Aguardando pagamento', paid: 'Pago (enviar ao fornecedor)', sent: 'Enviado ao fornecedor', active: 'Ativo', failed: 'Falhou', canceled: 'Cancelado' };
  var MST = { 'new': 'Na fila', ready: 'Liberada', unmatched: 'Sem empresa', error: 'Erro' };
  var CST = { not_configured: 'Chaves não cadastradas', untested: 'Chaves salvas, conexão ainda não testada', ok: 'Conectado', error: 'Erro' };
  var BIL = { year: 'Anual', month: 'Mensal', once: 'Única' };
  var VM = { api: 'Pela API', manual: 'Manual (fora da API)', unknown: 'A confirmar com o fornecedor' };
  var ERR = { not_configured: 'Cadastre as chaves primeiro.', writes_off: 'As operações no fornecedor estão desligadas (aba Integração).', company_not_linked: 'Ligue a empresa da Endeavor à empresa do fornecedor antes (aba Empresas).', manual_only: 'Este serviço não é enviado pela API. Faça o pedido direto com o fornecedor e mude a situação aqui.', not_payable_state: 'Só um pedido Pago e ainda não enviado pode ser enviado.', jurisdiction: 'Informe o ID da jurisdição no fornecedor.', busy: 'Já existe uma sincronização em andamento.', forbidden: 'Sem permissão.', vendor_401: 'O fornecedor recusou as chaves (401).', vendor_403: 'O fornecedor recusou o acesso (403).', vendor_404: 'O fornecedor não encontrou esse recurso (404).', vendor_network: 'Não foi possível falar com o fornecedor.' };
  var money = function (c) { return '$' + ((c || 0) / 100).toLocaleString('en-US', { minimumFractionDigits: 2 }); };

  async function view(el, X) {
    var sb = X.sb, esc = X.esc, aba = (location.hash.match(/[?&]aba=([a-z]+)/) || [])[1] || 'integracao';
    if (aba === 'correio') aba = 'empresas';   // as correspondências agora ficam dentro de cada empresa
    async function call(action, extra) {
      var sess = (await sb.auth.getSession()).data.session;
      var r = await fetch(X.CFG.functionsUrl + '/regagent', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: X.CFG.supabaseKey, Authorization: 'Bearer ' + sess.access_token }, body: JSON.stringify(Object.assign({ action: action }, extra || {})) });
      var j = await r.json().catch(function () { return {}; });
      if (!r.ok || j.error) { var e = new Error(ERR[j.error] || j.detail || ('Erro: ' + (j.error || r.status))); e.code = j.error; throw e; }
      return j;
    }
    var st; try { st = await call('status'); } catch (e) { el.innerHTML = '<div class="console__head"><h1>Registered Agent</h1></div><div class="portal-alert portal-alert--error is-visible" style="display:block">' + esc(e.message) + '</div>'; return; }
    var S = st.settings, N = st.counts;
    var tab = function (k, label, n) { return '<a href="#/regagent' + (k === 'integracao' ? '' : '?aba=' + k) + '"' + (aba === k ? ' aria-current="page"' : '') + '>' + label + (n ? ' (' + n + ')' : '') + '</a>'; };
    el.innerHTML = '<div class="console__head"><div><h1>Registered Agent & Mail Management</h1><p class="portal-muted">Fornecedor wholesale: Registered Agents Inc. (Corporate Tools API). O cliente só vê a Endeavor.</p></div>' +
      '<span class="pill' + (S.status === 'ok' ? ' pill--done' : '') + '" id="ra-pill">' + esc(CST[S.status]) + '</span></div>' +
      '<div class="portal-alert" id="ra-m" role="status"></div>' +
      '<nav class="subtabs" aria-label="Registered Agent">' + tab('integracao', 'Integração') + tab('empresas', 'Empresas', N.unlinked + N.mail_unmatched + N.forwards + (N.shreds || 0)) + tab('servicos', 'Serviços') + tab('pedidos', 'Pedidos', N.orders_open) + tab('atividade', 'Atividade da API') + '</nav><div id="ra-body"></div>';
    var body = el.querySelector('#ra-body'), m = el.querySelector('#ra-m'), de = function () { return view(el, X); };
    var faz = async function (p, ok, btn) { if (btn) btn.disabled = true; try { var r = await p(); if (r && r.error) throw new Error(X.errText(r.error)); await de(); X.msg(el.querySelector('#ra-m'), typeof ok === 'function' ? ok(r) : ok, 'ok'); } catch (e) { if (btn) btn.disabled = false; X.msg(m, e.message, 'error'); } };
    var fmt = function (d) { return d ? X.fmtDT(d) : 'nunca'; };

    /* ---------- Integração ---------- */
    if (aba === 'integracao') {
      var ls = S.last_sync || {};
      body.innerHTML = '<div class="portal-grid2" style="align-items:start">' +
        '<section class="portal-card"><h2 class="portal-h2">Chaves da API</h2><p class="portal-muted">Digite as chaves aqui. Elas vão direto para o cofre do Supabase, só o servidor lê e nunca voltam para esta tela.</p>' +
        '<form id="ra-keys" class="portal-form" autocomplete="off" novalidate>' +
        '<div class="field"><label for="ra-ak">Access Key' + (S.configured ? ' <span class="portal-muted">(salva, termina em ' + esc(S.key_hint || '') + ')</span>' : '') + '</label><input id="ra-ak" type="password" autocomplete="off" maxlength="300" placeholder="' + (S.configured ? 'Deixe vazio para manter' : '') + '"></div>' +
        '<div class="field"><label for="ra-sk">Secret Key' + (S.configured ? ' <span class="portal-muted">(salva)</span>' : '') + '</label><input id="ra-sk" type="password" autocomplete="off" maxlength="600" placeholder="' + (S.configured ? 'Deixe vazio para manter' : '') + '"></div>' +
        '<div class="field"><label for="ra-url">API Base URL</label><input id="ra-url" type="url" maxlength="200" value="' + esc(S.base_url) + '"></div>' +
        '<div class="portal-btn-row"><button class="btn btn--navy btn--sm" type="submit">Salvar chaves</button><button class="btn btn--ghost btn--sm" type="button" id="ra-test"' + (S.configured ? '' : ' disabled') + '>Testar conexão</button>' + (S.configured ? '<button class="btn btn--ghost btn--sm btn--danger-text" type="button" id="ra-clear">Apagar chaves</button>' : '') + '</div></form>' +
        '<dl class="ra-dl"><dt>Situação</dt><dd>' + esc(CST[S.status]) + (S.status_detail ? ' · ' + esc(S.status_detail) : '') + '</dd><dt>Último teste</dt><dd>' + esc(fmt(S.last_test_at)) + '</dd></dl>' +
        '<p class="portal-muted" style="font-size:.85rem">Testar conexão faz uma única consulta de leitura (GET /account). Não cria pedido nem cobrança.</p></section>' +
        '<section class="portal-card"><h2 class="portal-h2">Sincronização</h2><dl class="ra-dl"><dt>Última sincronização</dt><dd>' + esc(fmt(S.last_sync_at)) + '</dd>' +
        (S.last_sync_at ? '<dt>Resultado</dt><dd>' + (ls.companies || 0) + ' empresas · ' + (ls.services || 0) + ' serviços · ' + (ls.documents || 0) + ' documentos (' + (ls.new_documents || 0) + ' novos, ' + (ls.processed || 0) + ' baixados' + (ls.pending ? ', ' + ls.pending + ' na fila' : '') + ')' + ((ls.errors || []).length ? '<br><span style="color:#b42318">Erros: ' + esc(ls.errors.join(', ')) + '</span>' : '') + '</dd>' : '') + '</dl>' +
        '<div class="portal-btn-row" style="margin:.6rem 0"><button class="btn btn--navy btn--sm" type="button" id="ra-sync"' + (S.configured ? '' : ' disabled') + '>Sincronizar agora</button></div>' +
        '<div class="check-row"><input type="checkbox" id="ra-auto"' + (S.auto_sync ? ' checked' : '') + '><label for="ra-auto">Sincronizar sozinho a cada hora</label></div>' +
        '<div class="check-row"><input type="checkbox" id="ra-ai"' + (S.ai_enabled ? ' checked' : '') + '><label for="ra-ai">IA classifica e resume as correspondências' + (st.ai ? '' : ' <span class="portal-muted">(HUB AI não configurado)</span>') + '</label></div>' +
        '<p class="portal-muted" style="font-size:.85rem">A sincronização só lê: empresas, serviços e documentos. Os arquivos ficam no armazenamento privado da Endeavor.</p>' +
        '<h2 class="portal-h2" style="margin-top:1.1rem">Operações no fornecedor</h2><div class="check-row"><input type="checkbox" id="ra-write"' + (S.write_enabled ? ' checked' : '') + '><label for="ra-write"><strong>Permitir enviar pedidos ao fornecedor</strong></label></div>' +
        '<p class="portal-muted" style="font-size:.85rem">Desligado, nada que crie pedido ou cobrança na conta wholesale pode sair daqui. Ligado, cada pedido ainda precisa do seu clique em Pedidos. O fornecedor não tem ambiente de teste: um pedido enviado é real.</p>' +
        '<h2 class="portal-h2" style="margin-top:1.1rem">Aviso do fornecedor (callback)</h2><dl class="ra-dl"><dt>Situação</dt><dd>' + (S.webhook_id ? 'Cadastrado em ' + esc(fmt(S.webhook_at)) : 'Não cadastrado') + '</dd><dt>Último aviso recebido</dt><dd>' + esc(fmt(S.hook_hit_at)) + '</dd></dl>' +
        '<div class="portal-btn-row"><button class="btn btn--ghost btn--xs" type="button" id="ra-hk"' + (S.configured ? '' : ' disabled') + '>' + (S.webhook_id ? 'Remover o aviso' : 'Cadastrar o aviso') + '</button></div>' +
        '<p class="portal-muted" style="font-size:.85rem">A API tem cadastro de callback, mas a documentação pública não descreve o que é enviado. Por isso o aviso só dispara uma sincronização; o conteúdo dele não é usado.</p></section></div>';
      body.querySelector('#ra-keys').addEventListener('submit', function (ev) { ev.preventDefault();
        var ak = body.querySelector('#ra-ak').value.trim(), sk = body.querySelector('#ra-sk').value.trim(), u = body.querySelector('#ra-url').value.trim().replace(/\/+$/, '');
        if (!/^https:\/\/[a-z0-9.-]+/i.test(u)) return X.msg(m, 'A API Base URL precisa começar com https://', 'error');
        if (!ak && !sk && S.configured) return faz(function () { return sb.from('ra_settings').update({ base_url: u, updated_at: new Date().toISOString() }).eq('id', 1); }, 'Endereço da API salvo.');
        if (ak.length < 8 || sk.length < 8) return X.msg(m, 'Preencha a Access Key e a Secret Key.', 'error');
        faz(function () { return sb.rpc('ra_set_keys', { p_access: ak, p_secret: sk, p_base: u }); }, 'Chaves salvas no cofre. Agora clique em Testar conexão.', ev.submitter);
      });
      body.querySelector('#ra-test').onclick = function () { var b = this; b.disabled = true; call('test').then(async function (r) { await de(); X.msg(el.querySelector('#ra-m'), r.ok ? 'Conexão confirmada' + (r.account ? ' (conta: ' + r.account + ').' : '.') : (r.detail || 'A conexão falhou.'), r.ok ? 'ok' : 'error'); }, function (e) { b.disabled = false; X.msg(m, e.message, 'error'); }); };
      if (body.querySelector('#ra-clear')) body.querySelector('#ra-clear').onclick = function () { if (window.confirm('Apagar as chaves da API do cofre? A sincronização para até você cadastrar de novo.')) faz(function () { return sb.rpc('ra_clear_keys'); }, 'Chaves apagadas.'); };
      body.querySelector('#ra-sync').onclick = function () { var b = this; b.disabled = true; b.textContent = 'Sincronizando…'; call('sync').then(async function (r) { await de(); X.msg(el.querySelector('#ra-m'), r.ok ? 'Sincronizado: ' + r.companies + ' empresas, ' + r.services + ' serviços, ' + r.new_documents + ' documentos novos.' : 'A sincronização terminou com erro: ' + (ERR[r.error] || r.error), r.ok ? 'ok' : 'error'); }, function (e) { b.disabled = false; b.textContent = 'Sincronizar agora'; X.msg(m, e.message, 'error'); }); };
      var chave = function (id, col, sim, nao, perg) { body.querySelector(id).onchange = function () { var on = this.checked, c = this; if (on && perg && !window.confirm(perg)) { c.checked = false; return; } var u = { updated_at: new Date().toISOString() }; u[col] = on; faz(function () { return sb.from('ra_settings').update(u).eq('id', 1); }, on ? sim : nao); }; };
      chave('#ra-auto', 'auto_sync', 'Sincronização automática ligada.', 'Sincronização automática desligada.');
      chave('#ra-ai', 'ai_enabled', 'IA ligada para as correspondências.', 'IA desligada para as correspondências.');
      chave('#ra-write', 'write_enabled', 'Envio de pedidos ao fornecedor permitido.', 'Envio de pedidos ao fornecedor bloqueado.', 'Permitir o envio de pedidos ao fornecedor? Um pedido enviado é real e pode gerar cobrança na conta wholesale.');
      body.querySelector('#ra-hk').onclick = function () { var rm = !!S.webhook_id; if (!window.confirm(rm ? 'Remover o aviso cadastrado no fornecedor?' : 'Cadastrar o endereço de aviso na conta do fornecedor? Isso muda a configuração da conta (não gera cobrança).')) return; faz(function () { return call(rm ? 'webhook_remove' : 'webhook_register', { confirm: true }); }, rm ? 'Aviso removido.' : 'Aviso cadastrado.', this); };
      return;
    }

    var cos = (await sb.from('companies').select('id, legal_name, client_id, clients(name)').order('legal_name').limit(2000)).data || [];
    var coOpt = function (sel) { return '<option value="">Sem empresa</option>' + cos.map(function (c) { return '<option value="' + c.id + '"' + (c.id === sel ? ' selected' : '') + '>' + esc(c.legal_name) + (c.clients ? ' · ' + esc(c.clients.name) : '') + '</option>'; }).join(''); };
    var coNome = function (id) { var c = cos.filter(function (x) { return x.id === id; })[0]; return c ? c.legal_name : ''; };

    /* ---------- Empresas (com as correspondências de cada uma) ---------- */
    if (aba === 'empresas') {
      var coSel = (location.hash.match(/[?&]co=([0-9a-f-]{36})/) || [])[1];
      var MCOLS = 'id, title, sender, received_at, created_at, category, priority, status, ra_company_id, company_id, client_id, read_at, ai, error, forward_status, forward_note, shred_status, hidden_at, path, mime, pages';
      var r = await Promise.all([sb.from('ra_companies').select('*').eq('gone', false).order('name'), sb.from('ra_vendor_services').select('*').eq('gone', false), sb.from('mail_items').select(MCOLS).order('created_at', { ascending: false }).limit(1000)]);
      var todas = r[0].data || [], vs = r[1].data || [], mails = r[2].data || [];
      // empresa excluída da lista: não aparece e não volta na sincronização; nada é apagado no fornecedor
      var ocultas = todas.filter(function (c) { return c.hidden_at; }), rcs = todas.filter(function (c) { return !c.hidden_at; });
      var norm = function (x) { return String(x || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').replace(/\b(llc|inc|corp|co|ltd)\b/g, '').replace(/\s+/g, ' ').trim(); };
      var doCo = function (c) { return mails.filter(function (i) { return i.ra_company_id === c.id || (c.company_id && i.company_id === c.company_id); }); };
      var pend = function (l) { return l.filter(function (i) { return i.forward_status === 'requested' || i.shred_status === 'requested'; }).length; };
      var dataBR = function (d) { return d ? d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4) : '—'; };
      var selo = function (i) { return (i.priority === 'urgent' ? '<strong style="color:#b42318"> · URGENTE</strong>' : '') + (i.shred_status === 'requested' ? '<strong style="color:#8a5a00"> · Marcada para shred</strong>' : i.shred_status === 'done' ? ' · Shred feito' : '') + (i.forward_status === 'requested' ? '<strong style="color:#8a5a00"> · Encaminhar original</strong>' : i.forward_status === 'done' ? ' · Original enviado' : '') + (i.hidden_at ? ' · Escondida do cliente' : ''); };
      var cur = coSel && rcs.filter(function (c) { return c.id === coSel; })[0];

      /* ----- uma empresa: aba Correspondências, com a prévia na própria página ----- */
      if (cur) {
        var lista = doCo(cur), sv0 = vs.filter(function (v) { return v.ra_company_id === cur.id; }), selId = (location.hash.match(/[?&]doc=([0-9a-f-]{36})/) || [])[1] || (lista[0] && lista[0].id);
        body.innerHTML = '<p style="margin:0 0 .6rem"><a href="#/regagent?aba=empresas">‹ Todas as empresas</a></p>' +
          '<div class="portal-card ra-cab"><div><h2 class="portal-h2" style="margin:0">' + esc(cur.company_id ? coNome(cur.company_id) || cur.name : cur.name) + '</h2><p class="portal-muted" style="margin:.2rem 0 0">' + esc([cur.home_state || (sv0[0] && sv0[0].jurisdiction), cur.address, sv0.map(function (v) { return v.kind; }).filter(Boolean).join(', ')].filter(Boolean).join(' · ') || 'Sem serviço registrado no fornecedor') + '</p></div></div>' +
          '<nav class="subtabs ra-subtabs" aria-label="Empresa"><a href="#/regagent?aba=empresas&co=' + cur.id + '" aria-current="page">Correspondências (' + lista.length + ')</a></nav>' +
          (lista.length ? '<div class="ra-mail2"><ul class="ra-docs" id="ra-docs">' + lista.map(function (i) { return '<li><button type="button" data-doc="' + i.id + '"' + (i.id === selId ? ' aria-current="true"' : '') + '><strong>' + esc(i.title) + '</strong><span>' + esc(X.fmtDT(i.received_at || i.created_at)) + ' · ' + CAT[i.category] + selo(i) + '</span></button></li>'; }).join('') + '</ul><section class="portal-card ra-prev" id="ra-prev" aria-live="polite"></section></div>'
            : '<div class="empty-state portal-card"><strong>Nenhuma correspondência desta empresa</strong>Elas entram na sincronização, quando o fornecedor recebe um documento.</div>');
        var mostra = async function (id) {
          var i = lista.filter(function (x) { return x.id === id; })[0], pv = body.querySelector('#ra-prev'); if (!i || !pv) return;
          body.querySelectorAll('[data-doc]').forEach(function (b) { if (b.dataset.doc === id) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
          var res = i.ai && i.ai.summary && i.ai.summary.pt, legal = i.category === 'sop' || i.category === 'legal';
          pv.innerHTML = '<div class="ra-prev__top"><div><strong>' + esc(i.title) + '</strong><div class="portal-muted" style="font-size:.85rem">' + MST[i.status] + (i.status === 'ready' ? (i.read_at ? ' · lida pelo cliente' : ' · não lida') : '') + selo(i) + '</div></div>' +
            '<div class="portal-btn-row">' +
            (i.forward_status === 'requested' ? '<button class="btn btn--navy btn--xs" type="button" data-fw="done">Original enviado</button><button class="btn btn--ghost btn--xs" type="button" data-fw="unavailable">Envio indisponível</button>' : !i.forward_status && i.shred_status !== 'requested' ? '<button class="btn btn--ghost btn--xs" type="button" data-fw="requested">Encaminhar original</button>' : '') +
            (i.shred_status === 'requested' ? '<button class="btn btn--navy btn--xs" type="button" data-sh="done">Shred feito</button><button class="btn btn--ghost btn--xs" type="button" data-sh="unavailable">Shred indisponível</button>' : !i.shred_status && i.forward_status !== 'requested' ? '<button class="btn btn--ghost btn--xs" type="button" data-sh="requested">Shred</button>' : '') +
            '<button class="btn btn--ghost btn--xs' + (i.hidden_at ? '' : ' btn--danger-text') + '" type="button" id="ra-hide">' + (i.hidden_at ? 'Mostrar ao cliente' : 'Excluir') + '</button></div></div>' +
            (i.forward_status === 'requested' && i.forward_note ? '<p class="ra-nota"><strong>Entrega pedida pelo cliente:</strong> ' + esc(i.forward_note) + '</p>' : '') +
            (res ? '<p class="ra-nota"><strong>Resumo da IA:</strong> ' + esc(res) + '</p>' : '') +
            '<div class="ra-prev__barra"><label for="ra-pcat">Categoria</label><select id="ra-pcat">' + Object.keys(CAT).map(function (k2) { return '<option value="' + k2 + '"' + (i.category === k2 ? ' selected' : '') + '>' + CAT[k2] + '</option>'; }).join('') + '</select><button class="btn btn--ghost btn--xs" type="button" id="ra-rep">' + (i.path ? 'Reprocessar' : 'Baixar do fornecedor') + '</button></div>' +
            '<div class="ra-prev__doc" id="ra-pdoc">' + (i.path ? '<p class="portal-muted">Abrindo a prévia…</p>' : '<p class="portal-muted">O arquivo ainda não foi baixado.</p>') + '</div>';
          var volta = function () { location.hash = '#/regagent?aba=empresas&co=' + cur.id + '&doc=' + i.id; return de(); };
          var grava = function (u, ok) { return async function () { var r2 = await sb.from('mail_items').update(Object.assign({ updated_at: new Date().toISOString() }, u)).eq('id', i.id); if (r2.error) return X.msg(m, X.errText(r2.error), 'error'); await volta(); X.msg(el.querySelector('#ra-m'), ok, 'ok'); }; };
          pv.querySelectorAll('[data-fw]').forEach(function (b) { b.onclick = grava(Object.assign({ forward_status: b.dataset.fw }, b.dataset.fw === 'requested' ? { forward_requested_at: new Date().toISOString(), forward_note: 'Marcado pela equipe' } : {}), b.dataset.fw === 'requested' ? 'Marcado para encaminhar o original. Faça o pedido ao fornecedor e depois marque Original enviado.' : 'Envio do original atualizado.'); });
          pv.querySelectorAll('[data-sh]').forEach(function (b) { b.onclick = function () { if (b.dataset.sh === 'requested' && !window.confirm(legal ? 'Este é um documento legal. Destruir o original pode prejudicar o cliente num processo. Marcar para shred mesmo assim?' : 'Marcar esta correspondência para shred (destruir o papel original)?')) return; grava(Object.assign({ shred_status: b.dataset.sh }, b.dataset.sh === 'requested' ? { shred_requested_at: new Date().toISOString() } : {}), b.dataset.sh === 'requested' ? 'Marcada para shred. Faça o pedido ao fornecedor e depois marque Shred feito.' : 'Shred atualizado.')(); }; });
          pv.querySelector('#ra-hide').onclick = function () { if (!i.hidden_at && !window.confirm('Excluir esta correspondência da caixa do cliente? O cliente deixa de ver. O arquivo continua guardado aqui e pode voltar.')) return; grava({ hidden_at: i.hidden_at ? null : new Date().toISOString() }, i.hidden_at ? 'A correspondência voltou a aparecer para o cliente.' : 'Correspondência excluída da caixa do cliente. O arquivo continua guardado.')(); };
          pv.querySelector('#ra-pcat').onchange = function () { var lg2 = this.value === 'sop' || this.value === 'legal'; grava(Object.assign({ category: this.value, category_by: 'admin' }, lg2 ? { priority: 'urgent' } : {}), 'Categoria atualizada.')(); };
          pv.querySelector('#ra-rep').onclick = function () { var b = this; b.disabled = true; call('reprocess', { id: i.id }).then(async function () { await volta(); X.msg(el.querySelector('#ra-m'), 'Correspondência processada.', 'ok'); }, function (e) { b.disabled = false; X.msg(m, e.message, 'error'); }); };
          if (i.path) call('mail_url', { id: i.id }).then(function (u) { var d = pv.querySelector('#ra-pdoc'); if (!d) return; d.innerHTML = /png$/.test(i.path) ? '<img src="' + esc(u.url) + '" alt="' + esc(i.title) + '">' : '<iframe src="' + esc(u.url) + '#toolbar=1&view=FitH" title="' + esc(i.title) + '"></iframe>'; }, function (e) { var d = pv.querySelector('#ra-pdoc'); if (d) d.innerHTML = '<p style="color:#b42318">' + esc(e.message) + '</p>'; });
        };
        body.querySelectorAll('[data-doc]').forEach(function (b) { b.onclick = function () { mostra(b.dataset.doc); }; });
        if (selId) mostra(selId);
        return;
      }

      /* ----- lista de empresas ----- */
      var soltas = mails.filter(function (i) { return i.status === 'unmatched' || (!i.company_id && !i.ra_company_id); });
      body.innerHTML = (soltas.length ? '<section class="portal-card ra-soltas" id="ra-soltas"><h2 class="portal-h2">Correspondências sem empresa (' + soltas.length + ')</h2><p class="portal-muted">O cliente só vê uma correspondência depois que ela é ligada a uma empresa.</p>' + soltas.map(function (i) { return '<div class="ra-solta"><div><strong>' + esc(i.title) + '</strong><span class="portal-muted"> · ' + esc(X.fmtDT(i.received_at || i.created_at)) + ' · ' + CAT[i.category] + '</span></div><div class="portal-btn-row"><label class="sr-only" for="mk-' + i.id + '">Empresa</label><select id="mk-' + i.id + '" data-mk="' + i.id + '" style="max-width:16rem">' + coOpt(i.company_id) + '</select></div></div>'; }).join('') + '</section>' : '') +
        (rcs.length ? '<div class="table-wrap"><table class="data" id="ra-cos"><thead><tr><th>Empresa</th><th>Estado</th><th>Endereço no fornecedor (suite)</th><th>Serviço</th><th>Abertura</th><th>Renovação</th><th>Correspondência</th></tr></thead><tbody>' + rcs.map(function (c) {
          var sv = vs.filter(function (v) { return v.ra_company_id === c.id; }), l2 = doCo(c), p2 = pend(l2), nova = l2.filter(function (i) { return i.status === 'ready' && !i.read_at; }).length, igual = c.company_id && norm(coNome(c.company_id)) === norm(c.name);
          var col = function (f) { return sv.length ? sv.map(f).join('<br>') : '<span class="portal-muted">—</span>'; };
          return '<tr><td>' + (c.company_id ? '<strong>' + esc(igual ? c.name : coNome(c.company_id)) + '</strong>' + (igual ? '' : '<div class="portal-muted" style="font-size:.82rem">No fornecedor: ' + esc(c.name) + '</div>') + '<button class="ra-link" type="button" data-troca="' + c.id + '">Trocar a ligação</button>'
              : '<strong>' + esc(c.name) + '</strong><div><label class="sr-only" for="lk-' + c.id + '">Empresa na Endeavor</label><select id="lk-' + c.id + '" data-lk="' + c.id + '" style="max-width:18rem">' + coOpt(null) + '</select></div>') + '</td>' +
            '<td>' + esc(c.home_state || (sv[0] && sv[0].jurisdiction) || '—') + '</td>' +
            '<td><span>' + (c.address ? esc(c.address) : '<span class="portal-muted">Não informado</span>') + '</span> <button class="ra-link" type="button" data-end="' + c.id + '">' + (c.address ? 'Editar' : 'Informar a suite') + '</button></td>' +
            '<td>' + col(function (v) { return esc([v.kind || 'Registered Agent', v.status].filter(Boolean).join(' · ')); }) + '</td><td>' + col(function (v) { return dataBR(v.started_on); }) + '</td><td>' + col(function (v) { return dataBR(v.renewal_date); }) + '</td>' +
            '<td><div class="portal-btn-row"><a class="btn btn--ghost btn--xs" href="#/regagent?aba=empresas&co=' + c.id + '">' + l2.length + (l2.length === 1 ? ' documento' : ' documentos') + '</a><button class="btn btn--ghost btn--xs btn--danger-text" type="button" data-exc="' + c.id + '">Excluir</button></div>' + (p2 ? '<div style="font-size:.8rem;font-weight:700;color:#8a5a00">' + p2 + ' pedido(s) do cliente</div>' : '') + (nova ? '<div class="portal-muted" style="font-size:.8rem">' + nova + ' não lida(s)</div>' : '') + '</td></tr>'; }).join('') + '</tbody></table></div>'
          : '<div class="empty-state portal-card"><strong>' + (ocultas.length ? 'Nenhuma empresa na lista' : 'Nenhuma empresa sincronizada') + '</strong>' + (ocultas.length ? 'As empresas excluídas estão logo abaixo.' : 'Cadastre as chaves e clique em Sincronizar agora na aba Integração.') + '</div>') +
        (ocultas.length ? '<details class="portal-card ra-ocultas" id="ra-ocultas"><summary>Empresas excluídas da lista (' + ocultas.length + ')</summary><p class="portal-muted">Elas continuam na conta do fornecedor e as correspondências recebidas continuam guardadas. Só não aparecem na lista acima.</p>' + ocultas.map(function (c) { return '<div class="ra-solta"><div><strong>' + esc(c.name) + '</strong><span class="portal-muted"> · excluída em ' + esc(X.fmtDT(c.hidden_at)) + '</span></div><button class="btn btn--ghost btn--xs" type="button" data-volta="' + c.id + '">Voltar para a lista</button></div>'; }).join('') + '</details>' : '');
      body.querySelectorAll('[data-exc]').forEach(function (b) { b.onclick = function () { var c = rcs.filter(function (x) { return x.id === b.dataset.exc; })[0];
        if (!window.confirm('Excluir "' + c.name + '" da lista da Endeavor?\n\nEla não volta nas próximas sincronizações. Nada é apagado nem cancelado na conta da Registered Agents, e as correspondências já recebidas continuam guardadas.')) return;
        faz(function () { return sb.from('ra_companies').update({ hidden_at: new Date().toISOString(), hidden_by: 'admin' }).eq('id', c.id); }, 'Empresa excluída da lista. Ela fica em Empresas excluídas da lista, no fim da página.', b); }; });
      body.querySelectorAll('[data-volta]').forEach(function (b) { b.onclick = function () { faz(function () { return sb.from('ra_companies').update({ hidden_at: null, hidden_by: null }).eq('id', b.dataset.volta); }, 'Empresa de volta na lista.', b); }; });
      var liga = function (id, co2) { faz(function () { return call('link', { id: id, company_id: co2 || null }); }, function (x) { return 'Ligação salva.' + (x.released ? ' ' + x.released + ' correspondência(s) liberada(s) e avisada(s) ao cliente.' : ''); }); };
      body.querySelectorAll('[data-lk]').forEach(function (s2) { s2.onchange = function () { liga(s2.dataset.lk, s2.value); }; });
      body.querySelectorAll('[data-mk]').forEach(function (s2) { s2.onchange = function () { faz(function () { return call('mail_assign', { id: s2.dataset.mk, company_id: s2.value || null }); }, function (x) { return 'Correspondência ligada à empresa.' + (x.released ? ' O cliente foi avisado.' : ''); }); }; });
      body.querySelectorAll('[data-troca]').forEach(function (b) { b.onclick = function () { var c = rcs.filter(function (x) { return x.id === b.dataset.troca; })[0];
        var o = X.openOverlay('<div class="drawer__head"><h2 class="portal-h2" style="margin:0">Ligação da empresa</h2><button class="close-x" type="button" aria-label="Fechar">×</button></div><form class="portal-form" id="ra-tr" novalidate><p class="portal-muted">No fornecedor: <strong>' + esc(c.name) + '</strong></p><div class="field"><label for="tr-co">Empresa na Endeavor</label><select id="tr-co">' + coOpt(c.company_id) + '</select></div><div class="portal-btn-row"><button class="btn btn--navy btn--sm" type="submit">Salvar</button></div></form>');
        o.querySelector('#ra-tr').addEventListener('submit', function (ev) { ev.preventDefault(); var v = o.querySelector('#tr-co').value; X.closeOverlay(); liga(c.id, v); }); }; });
      body.querySelectorAll('[data-end]').forEach(function (b) { b.onclick = function () { var c = rcs.filter(function (x) { return x.id === b.dataset.end; })[0];
        var o = X.openOverlay('<div class="drawer__head"><h2 class="portal-h2" style="margin:0">Endereço no fornecedor</h2><button class="close-x" type="button" aria-label="Fechar">×</button></div><form class="portal-form" id="ra-en" novalidate><p class="portal-muted">' + esc(c.name) + '</p><div class="field"><label for="en-a">Endereço com a suite desta empresa</label><input id="en-a" type="text" maxlength="300" value="' + esc(c.address || '') + '" placeholder="30 N Gould St, Ste 0000, Sheridan, WY 82801"><p class="portal-muted" style="font-size:.85rem">O cliente vê este endereço no portal, em Serviços. O que você digitar aqui não é trocado pela sincronização.</p></div><div class="portal-btn-row"><button class="btn btn--navy btn--sm" type="submit">Salvar</button></div></form>');
        o.querySelector('#ra-en').addEventListener('submit', function (ev) { ev.preventDefault(); var v = o.querySelector('#en-a').value.trim(); X.closeOverlay(); faz(function () { return sb.from('ra_companies').update({ address: v || null, address_by: v ? 'admin' : null }).eq('id', c.id); }, 'Endereço salvo.'); }); }; });
      return;
    }

    /* ---------- Serviços (catálogo) ---------- */
    if (aba === 'servicos') {
      var rr = await Promise.all([sb.from('ra_catalog').select('*').order('sort'), sb.from('store_products').select('code, price_cents, setup_cents, interval, status, deleted_at').in('code', ['registered_agent', 'virtual_address', 'pkg_essencial', 'pkg_completo'])]);
      var sp = rr[1].data || [];
      // pacote deletado em Add-ons › Serviços no site some também daqui
      var cat = (rr[0].data || []).filter(function (c) { var p = sp.filter(function (x) { return x.code === c.store_code; })[0]; return !(p && p.deleted_at); });
      body.innerHTML = '<p class="portal-muted">O que a Endeavor vende e por quanto. O custo wholesale nunca aparece para o cliente. Os serviços ligados à loja (Registered Agent, Business Address com Mailing Service e os pacotes Essencial e Completo) usam o preço da loja: o que você digitar aqui é o mesmo preço de Cobrança › Loja, e o site e o portal atualizam na hora. O preço novo vale para as compras novas; quem já assinou continua com o valor contratado. Os outros add-ons mudam de preço em Cobrança › Loja. Neles, a caixa <strong>Ativo</strong> também controla a venda: marcada, o serviço fica À venda no site e no portal, com cobrança de verdade; desmarcada, fica Em breve. O pacote Operacional com Holding não entra aqui: continua por proposta.</p>' +
        '<div class="table-wrap"><table class="data" id="ra-cat"><thead><tr><th>Serviço</th><th class="num">Custo wholesale</th><th class="num">Preço de venda</th><th class="num">Margem</th><th>Cobrança</th><th>No fornecedor</th><th>Ativo</th><th></th></tr></thead><tbody>' + cat.map(function (c) {
          var p = sp.filter(function (x) { return x.code === c.store_code; })[0], pac = !!(p && p.setup_cents), preco = p ? (pac ? p.setup_cents : p.price_cents) : c.retail_cents, mg = preco - c.wholesale_cents;   // pacote: a margem é sobre a abertura
          return '<tr><td><strong>' + SVC[c.code] + '</strong>' + (p ? '<div class="portal-muted" style="font-size:.8rem">Loja: ' + ({ active: 'à venda', coming_soon: 'em breve', hidden: 'escondido' })[p.status] + '</div>' : '') + '</td>' +
            '<td class="num"><input type="number" min="0" step="0.01" style="width:6.5rem" data-w="' + c.code + '" value="' + (c.wholesale_cents / 100).toFixed(2) + '" aria-label="Custo wholesale"></td>' +
            '<td class="num">' + (p ? (pac ? '<label class="ra-pl">Abertura <input type="number" min="0" step="0.01" style="width:6.5rem" data-ps="' + c.code + '" value="' + (p.setup_cents / 100).toFixed(2) + '"></label><label class="ra-pl">Mensal <input type="number" min="0" step="0.01" style="width:6.5rem" data-pp="' + c.code + '" value="' + (p.price_cents / 100).toFixed(2) + '"></label>' : '<input type="number" min="0" step="0.01" style="width:6.5rem" data-pp="' + c.code + '" value="' + (p.price_cents / 100).toFixed(2) + '" aria-label="Preço de venda">') : '<input type="number" min="0" step="0.01" style="width:6.5rem" data-r="' + c.code + '" value="' + (c.retail_cents / 100).toFixed(2) + '" aria-label="Preço de venda">') + '</td>' +
            '<td class="num">' + (preco ? money(mg) + ' (' + Math.round(mg / preco * 100) + '%)' : '—') + '</td>' +
            '<td>' + (p ? (pac ? 'Abertura + mensal' : '<select data-pi="' + c.code + '" aria-label="Cobrança"><option value="year"' + (p.interval === 'year' ? ' selected' : '') + '>Anual</option><option value="month"' + (p.interval === 'month' ? ' selected' : '') + '>Mensal</option></select>') : '<select data-b="' + c.code + '" aria-label="Cobrança">' + Object.keys(BIL).map(function (k) { return '<option value="' + k + '"' + (c.billing === k ? ' selected' : '') + '>' + BIL[k] + '</option>'; }).join('') + '</select>') + '</td>' +
            '<td><select data-v="' + c.code + '" aria-label="No fornecedor">' + Object.keys(VM).map(function (k) { return '<option value="' + k + '"' + (c.vendor_mode === k ? ' selected' : '') + '>' + VM[k] + '</option>'; }).join('') + '</select></td>' +
            '<td><input type="checkbox" data-a="' + c.code + '"' + ((p ? p.status === 'active' : c.active) ? ' checked' : '') + ' aria-label="Ativo"' + (p ? ' data-loja="1"' : '') + '></td>' +
            '<td><div class="portal-btn-row" style="justify-content:flex-end"><button class="btn btn--ghost btn--xs" type="button" data-det="' + c.code + '">Estados e descrição</button><button class="btn btn--navy btn--xs" type="button" data-sv="' + c.code + '">Salvar</button></div></td></tr>'; }).join('') + '</tbody></table></div>';
      var q = function (a, c) { return body.querySelector('[data-' + a + '="' + c + '"]'); };
      body.querySelectorAll('[data-sv]').forEach(function (b) { b.onclick = function () { var c = b.dataset.sv, u = { wholesale_cents: Math.round((+q('w', c).value || 0) * 100), vendor_mode: q('v', c).value, active: q('a', c).checked, updated_at: new Date().toISOString() };
        if (q('r', c)) u.retail_cents = Math.round((+q('r', c).value || 0) * 100); if (q('b', c)) u.billing = q('b', c).value;
        var loja = q('a', c).dataset.loja === '1', era = cat.filter(function (x) { return x.code === c; })[0].active;
        if (loja && u.active && !era && !window.confirm(SVC[c] + ': colocar À venda no site e no portal?\n\nA compra passa a ser de verdade, com cobrança no cartão do cliente.')) return;
        // serviço ligado à loja: o preço digitado aqui é o da loja; o site e o portal leem de lá
        var linha = cat.filter(function (x) { return x.code === c; })[0], pl = sp.filter(function (x) { return x.code === linha.store_code; })[0], lu = null;
        if (pl) {
          lu = { price_cents: Math.round((+q('pp', c).value || 0) * 100), updated_at: new Date().toISOString() };
          if (q('ps', c)) lu.setup_cents = Math.round((+q('ps', c).value || 0) * 100); if (q('pi', c)) lu.interval = q('pi', c).value;
          var mudou = lu.price_cents !== pl.price_cents || (lu.setup_cents != null && lu.setup_cents !== pl.setup_cents) || (lu.interval && lu.interval !== pl.interval);
          if (!mudou) lu = null;
          else if (!lu.price_cents && !lu.setup_cents) return X.msg(m, 'Preencha o preço de venda.', 'error');
          else if ((u.active || pl.status === 'active') && !window.confirm(SVC[c] + ': mudar o preço para ' + (lu.setup_cents != null ? money(lu.setup_cents) + ' de abertura + ' + money(lu.price_cents) + '/mês' : money(lu.price_cents) + ' ' + ((lu.interval || pl.interval) === 'year' ? 'por ano' : 'por mês')) + '?\n\nO serviço está à venda: o preço novo aparece no site e no portal na hora e vale para as compras novas.')) return;
        }
        faz(async function () { if (lu) { var r1 = await sb.from('store_products').update(lu).eq('code', linha.store_code); if (r1.error) return r1; } return sb.from('ra_catalog').update(u).eq('code', c); }, SVC[c] + ': salvo.' + (lu ? ' Preço novo no site e no portal.' : '') + (loja ? (u.active ? ' Está À venda no site e no portal.' : ' Está como Em breve no site e no portal.') : ''), b); }; });
      body.querySelectorAll('[data-det]').forEach(function (b) { b.onclick = function () { var c = cat.filter(function (x) { return x.code === b.dataset.det; })[0], d = c.description || {};
        var o = X.openOverlay('<div class="drawer__head"><h2 class="portal-h2" style="margin:0">' + SVC[c.code] + '</h2><button class="close-x" type="button" aria-label="Fechar">×</button></div><form class="portal-form" id="ra-det" novalidate>' +
          '<div class="field"><label for="rd-st">Estados onde é vendido (siglas separadas por vírgula; vazio = todos)</label><input id="rd-st" maxlength="300" value="' + esc((c.states || []).join(', ')) + '" placeholder="FL, DE, WY"></div>' +
          ['pt', 'en', 'es'].map(function (l) { return '<div class="field"><label for="rd-' + l + '">Descrição (' + l.toUpperCase() + ')</label><textarea id="rd-' + l + '" rows="2" maxlength="400">' + esc(d[l] || '') + '</textarea></div>'; }).join('') +
          '<div class="portal-alert" id="rd-m" role="status"></div><div class="portal-btn-row"><button class="btn btn--navy btn--sm" type="submit">Salvar</button></div></form>');
        o.querySelector('#ra-det').addEventListener('submit', async function (ev) { ev.preventDefault();
          var sts = o.querySelector('#rd-st').value.toUpperCase().split(/[\s,;]+/).filter(Boolean);
          if (sts.some(function (s) { return !/^[A-Z]{2}$/.test(s); })) return X.msg(o.querySelector('#rd-m'), 'Use siglas de duas letras, como FL, DE.', 'error');
          var r2 = await sb.from('ra_catalog').update({ states: sts, description: { pt: o.querySelector('#rd-pt').value.trim(), en: o.querySelector('#rd-en').value.trim(), es: o.querySelector('#rd-es').value.trim() }, updated_at: new Date().toISOString() }).eq('code', c.code);
          if (r2.error) return X.msg(o.querySelector('#rd-m'), X.errText(r2.error), 'error'); X.closeOverlay(); await de(); X.msg(el.querySelector('#ra-m'), SVC[c.code] + ': salvo.', 'ok'); }); }; });
      return;
    }

    /* ---------- Pedidos ---------- */
    if (aba === 'pedidos') {
      var ords = (await sb.from('ra_orders').select('*, clients(name)').order('created_at', { ascending: false }).limit(300)).data || [];
      body.innerHTML = '<p class="portal-muted">Pedidos feitos pelos clientes no portal. O pagamento segue pela loja ou por fatura em Cobrança. Enviar ao fornecedor cria o serviço na conta wholesale: só funciona com as operações ligadas na aba Integração, uma vez por pedido.</p>' +
        (ords.length ? '<div class="table-wrap"><table class="data" id="ra-ord"><thead><tr><th>Data</th><th>Cliente e empresa</th><th>Serviço</th><th>Estado</th><th class="num">Preço</th><th>Situação</th><th><span class="sr-only">Ações</span></th></tr></thead><tbody>' + ords.map(function (o) {
          return '<tr><td>' + esc(X.fmtDT(o.created_at)) + '</td><td><strong>' + esc(o.clients ? o.clients.name : '') + '</strong><div class="portal-muted" style="font-size:.85rem">' + esc(coNome(o.company_id)) + '</div></td><td>' + esc(SVC[o.service_code] || o.service_code) + (o.kind === 'change' ? '<div class="portal-muted" style="font-size:.85rem">Troca de agente' + (o.details && o.details.current_agent ? ': hoje ' + esc(o.details.current_agent) : '') + '</div>' : '') + '</td><td>' + esc(o.state || '') + '</td><td class="num">' + money(o.price_cents) + '</td>' +
            '<td><label class="sr-only" for="os-' + o.id + '">Situação</label><select id="os-' + o.id + '" data-os="' + o.id + '">' + Object.keys(OST).map(function (k) { return '<option value="' + k + '"' + (o.status === k ? ' selected' : '') + '>' + OST[k] + '</option>'; }).join('') + '</select>' + (o.error ? '<div style="color:#b42318;font-size:.8rem">' + esc(o.error) + '</div>' : '') + (o.external_id ? '<div class="portal-muted" style="font-size:.8rem">No fornecedor: ' + esc(o.external_id) + '</div>' : '') + '</td>' +
            '<td><div class="portal-btn-row" style="justify-content:flex-end">' + (o.status === 'paid' && o.service_code === 'ra_service' && !o.external_id ? '<button class="btn btn--navy btn--xs" type="button" data-send="' + o.id + '"' + (S.write_enabled ? '' : ' disabled title="Operações no fornecedor desligadas"') + '>Enviar ao fornecedor</button>' : '') + '</div></td></tr>'; }).join('') + '</tbody></table></div>'
          : '<div class="empty-state portal-card"><strong>Nenhum pedido ainda</strong>Os pedidos aparecem quando um cliente contrata pelo portal, em Registered Agent & Mailbox.</div>');
      body.querySelectorAll('[data-os]').forEach(function (s) { s.onchange = function () { faz(function () { return sb.from('ra_orders').update({ status: s.value, updated_at: new Date().toISOString() }).eq('id', s.dataset.os); }, 'Situação do pedido atualizada.'); }; });
      body.querySelectorAll('[data-send]').forEach(function (b) { b.onclick = function () {
        var o = X.openOverlay('<div class="drawer__head"><h2 class="portal-h2" style="margin:0">Enviar ao fornecedor</h2><button class="close-x" type="button" aria-label="Fechar">×</button></div><form class="portal-form" id="ra-send" novalidate><div class="portal-alert portal-alert--error is-visible" style="display:block">Este envio é real: cria o serviço de Registered Agent na conta wholesale e pode gerar cobrança. Não há ambiente de teste.</div>' +
          '<div class="field"><label for="rs-j">ID da jurisdição no fornecedor (jurisdiction_id)</label><input id="rs-j" maxlength="64" required><p class="portal-muted" style="font-size:.85rem">Esse ID vem da conta do fornecedor. A documentação pública não traz a lista; confirme com eles antes do primeiro envio.</p></div>' +
          '<div class="check-row"><input type="checkbox" id="rs-ok"><label for="rs-ok">Confirmo que o pedido está pago e quero enviá-lo.</label></div><div class="portal-alert" id="rs-m" role="status"></div><div class="portal-btn-row"><button class="btn btn--navy btn--sm" type="submit">Enviar pedido</button></div></form>');
        o.querySelector('#ra-send').addEventListener('submit', async function (ev) { ev.preventDefault(); if (!o.querySelector('#rs-ok').checked) return X.msg(o.querySelector('#rs-m'), 'Marque a confirmação.', 'error');
          ev.submitter.disabled = true; try { await call('order_send', { id: b.dataset.send, jurisdiction_id: o.querySelector('#rs-j').value.trim(), confirm: true }); X.closeOverlay(); await de(); X.msg(el.querySelector('#ra-m'), 'Pedido enviado ao fornecedor.', 'ok'); } catch (e) { X.closeOverlay(); await de(); X.msg(el.querySelector('#ra-m'), e.message, 'error'); } }); }; });
      return;
    }

    /* ---------- Atividade da API ---------- */
    var logs = (await sb.from('ra_api_log').select('*').order('at', { ascending: false }).limit(200)).data || [];
    body.innerHTML = '<p class="portal-muted">As últimas 200 chamadas à API do fornecedor. O registro não guarda chaves, tokens nem o conteúdo das respostas.</p>' +
      (logs.length ? '<div class="table-wrap"><table class="data" id="ra-log"><thead><tr><th>Quando</th><th>Ação</th><th>Chamada</th><th class="num">Resposta</th><th class="num">Tempo</th><th>Quem</th></tr></thead><tbody>' + logs.map(function (l) {
        return '<tr><td>' + esc(X.fmtDT(l.at)) + '</td><td>' + esc(l.action || '') + '</td><td><code>' + esc(l.method + ' ' + l.path) + '</code>' + (l.error ? '<div style="color:#b42318;font-size:.8rem">' + esc(l.error) + '</div>' : '') + '</td><td class="num">' + (l.status || '—') + '</td><td class="num">' + (l.ms != null ? l.ms + ' ms' : '') + '</td><td>' + esc(l.actor || '') + '</td></tr>'; }).join('') + '</tbody></table></div>'
        : '<div class="empty-state portal-card"><strong>Nenhuma chamada ainda</strong>O registro começa no primeiro Testar conexão.</div>');
  }
  window.EAdminRegAgent = { view: view };
})();
