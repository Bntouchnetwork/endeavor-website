/* Admin > Registered Agent (Registered Agent & Mail Management).
   Fornecedor wholesale: Registered Agents Inc. (Corporate Tools API). As chaves são digitadas na aba Integração,
   vão direto para o cofre (Vault) e nunca voltam para a tela. Testar e sincronizar só fazem consultas de leitura. */
(function () {
  'use strict';
  var SVC = { ra_service: 'Registered Agent Service', ra_renewal: 'Registered Agent Renewal', ra_change: 'Change of Registered Agent', formation: 'Business Formation', virtual_mailbox: 'Virtual Mailbox', business_address: 'Business Address', mail_forwarding: 'Mail Forwarding', doc_scanning: 'Document Scanning' };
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
      '<nav class="subtabs" aria-label="Registered Agent">' + tab('integracao', 'Integração') + tab('empresas', 'Empresas', N.unlinked) + tab('servicos', 'Serviços') + tab('pedidos', 'Pedidos', N.orders_open) + tab('correio', 'Correspondências', N.mail_unmatched + N.mail_urgent + N.forwards) + tab('atividade', 'Atividade da API') + '</nav><div id="ra-body"></div>';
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

    /* ---------- Empresas ---------- */
    if (aba === 'empresas') {
      var r = await Promise.all([sb.from('ra_companies').select('*').eq('gone', false).order('name'), sb.from('ra_vendor_services').select('*').eq('gone', false)]);
      var rcs = r[0].data || [], vs = r[1].data || [];
      body.innerHTML = '<p class="portal-muted">Empresas como estão na conta da Registered Agents Inc. Ligue cada uma à empresa do cliente na Endeavor: é essa ligação que entrega as correspondências ao cliente certo. A ligação automática só acontece quando o nome é igual e único.</p>' +
        (rcs.length ? '<div class="table-wrap"><table class="data" id="ra-cos"><thead><tr><th>Empresa no fornecedor</th><th>Estado</th><th>Serviços e renovação</th><th>Empresa na Endeavor</th></tr></thead><tbody>' + rcs.map(function (c) {
          var sv = vs.filter(function (v) { return v.ra_company_id === c.id; });
          return '<tr><td><strong>' + esc(c.name) + '</strong><div class="portal-muted" style="font-size:.85rem">' + esc(c.entity_type || '') + '</div></td><td>' + esc(c.home_state || '') + '</td><td>' + (sv.length ? sv.map(function (v) { return esc([v.kind, v.jurisdiction, v.status].filter(Boolean).join(' · ')) + (v.renewal_date ? '<div class="portal-muted" style="font-size:.85rem">Renova em ' + esc(v.renewal_date) + '</div>' : ''); }).join('<br>') : '<span class="portal-muted">Nenhum</span>') + '</td>' +
            '<td><label class="sr-only" for="lk-' + c.id + '">Empresa na Endeavor</label><select id="lk-' + c.id + '" data-lk="' + c.id + '" style="max-width:20rem">' + coOpt(c.company_id) + '</select>' + (c.matched_by === 'auto' ? '<div class="portal-muted" style="font-size:.8rem">Ligada sozinha pelo nome. Confira.</div>' : '') + '</td></tr>'; }).join('') + '</tbody></table></div>'
          : '<div class="empty-state portal-card"><strong>Nenhuma empresa sincronizada</strong>Cadastre as chaves e clique em Sincronizar agora na aba Integração.</div>');
      body.querySelectorAll('[data-lk]').forEach(function (s) { s.onchange = function () { faz(function () { return call('link', { id: s.dataset.lk, company_id: s.value || null }); }, function (x) { return 'Ligação salva.' + (x.released ? ' ' + x.released + ' correspondência(s) liberada(s) e avisada(s) ao cliente.' : ''); }); }; });
      return;
    }

    /* ---------- Serviços (catálogo) ---------- */
    if (aba === 'servicos') {
      var rr = await Promise.all([sb.from('ra_catalog').select('*').order('sort'), sb.from('store_products').select('code, price_cents, interval, status').in('code', ['registered_agent', 'virtual_address'])]);
      var cat = rr[0].data || [], sp = rr[1].data || [];
      body.innerHTML = '<p class="portal-muted">O que a Endeavor vende e por quanto. O custo wholesale nunca aparece para o cliente. Os serviços ligados à loja (Registered Agent e Endereço Virtual) usam o preço e a cobrança da loja, em Cobrança › Loja.</p>' +
        '<div class="table-wrap"><table class="data" id="ra-cat"><thead><tr><th>Serviço</th><th class="num">Custo wholesale</th><th class="num">Preço de venda</th><th class="num">Margem</th><th>Cobrança</th><th>No fornecedor</th><th>Ativo</th><th></th></tr></thead><tbody>' + cat.map(function (c) {
          var p = sp.filter(function (x) { return x.code === c.store_code; })[0], preco = p ? p.price_cents : c.retail_cents, mg = preco - c.wholesale_cents;
          return '<tr><td><strong>' + SVC[c.code] + '</strong>' + (p ? '<div class="portal-muted" style="font-size:.8rem">Loja: ' + ({ active: 'à venda', coming_soon: 'em breve', hidden: 'escondido' })[p.status] + '</div>' : '') + '</td>' +
            '<td class="num"><input type="number" min="0" step="0.01" style="width:6.5rem" data-w="' + c.code + '" value="' + (c.wholesale_cents / 100).toFixed(2) + '" aria-label="Custo wholesale"></td>' +
            '<td class="num">' + (p ? money(preco) : '<input type="number" min="0" step="0.01" style="width:6.5rem" data-r="' + c.code + '" value="' + (c.retail_cents / 100).toFixed(2) + '" aria-label="Preço de venda">') + '</td>' +
            '<td class="num">' + (preco ? money(mg) + ' (' + Math.round(mg / preco * 100) + '%)' : '—') + '</td>' +
            '<td>' + (p ? BIL[p.interval] : '<select data-b="' + c.code + '" aria-label="Cobrança">' + Object.keys(BIL).map(function (k) { return '<option value="' + k + '"' + (c.billing === k ? ' selected' : '') + '>' + BIL[k] + '</option>'; }).join('') + '</select>') + '</td>' +
            '<td><select data-v="' + c.code + '" aria-label="No fornecedor">' + Object.keys(VM).map(function (k) { return '<option value="' + k + '"' + (c.vendor_mode === k ? ' selected' : '') + '>' + VM[k] + '</option>'; }).join('') + '</select></td>' +
            '<td><input type="checkbox" data-a="' + c.code + '"' + (c.active ? ' checked' : '') + ' aria-label="Ativo"></td>' +
            '<td><div class="portal-btn-row" style="justify-content:flex-end"><button class="btn btn--ghost btn--xs" type="button" data-det="' + c.code + '">Estados e descrição</button><button class="btn btn--navy btn--xs" type="button" data-sv="' + c.code + '">Salvar</button></div></td></tr>'; }).join('') + '</tbody></table></div>';
      var q = function (a, c) { return body.querySelector('[data-' + a + '="' + c + '"]'); };
      body.querySelectorAll('[data-sv]').forEach(function (b) { b.onclick = function () { var c = b.dataset.sv, u = { wholesale_cents: Math.round((+q('w', c).value || 0) * 100), vendor_mode: q('v', c).value, active: q('a', c).checked, updated_at: new Date().toISOString() };
        if (q('r', c)) u.retail_cents = Math.round((+q('r', c).value || 0) * 100); if (q('b', c)) u.billing = q('b', c).value;
        faz(function () { return sb.from('ra_catalog').update(u).eq('code', c); }, SVC[c] + ': salvo.', b); }; });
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

    /* ---------- Correspondências ---------- */
    if (aba === 'correio') {
      var its = (await sb.from('mail_items').select('id, title, sender, received_at, created_at, category, priority, status, company_id, client_id, read_at, ai, error, forward_status, forward_note, path').order('created_at', { ascending: false }).limit(300)).data || [];
      body.innerHTML = '<p class="portal-muted">Tudo o que chegou pelo fornecedor. Uma correspondência só aparece para o cliente depois de ligada a uma empresa. Documentos legais ficam marcados como urgentes e avisam a equipe por e-mail.</p>' +
        (its.length ? '<div class="table-wrap"><table class="data" id="ra-mail"><thead><tr><th>Recebida</th><th>Documento</th><th>Categoria</th><th>Empresa</th><th>Situação</th><th><span class="sr-only">Ações</span></th></tr></thead><tbody>' + its.map(function (i) {
          var res = i.ai && i.ai.summary && i.ai.summary.pt;
          return '<tr' + (i.priority === 'urgent' ? ' style="background:#fff5f4"' : '') + '><td>' + esc(X.fmtDT(i.received_at || i.created_at)) + '</td><td><strong>' + esc(i.title) + '</strong>' + (i.sender ? '<div class="portal-muted" style="font-size:.85rem">' + esc(i.sender) + '</div>' : '') + (res ? '<div style="font-size:.85rem;max-width:26rem">' + esc(res) + '</div>' : i.ai && i.ai.no_text ? '<div class="portal-muted" style="font-size:.8rem">Sem texto no arquivo (digitalização): classificada só pelo título.</div>' : '') + '</td>' +
            '<td><label class="sr-only" for="mc-' + i.id + '">Categoria</label><select id="mc-' + i.id + '" data-mc="' + i.id + '">' + Object.keys(CAT).map(function (k) { return '<option value="' + k + '"' + (i.category === k ? ' selected' : '') + '>' + CAT[k] + '</option>'; }).join('') + '</select>' + (i.priority !== 'normal' ? '<div style="font-size:.8rem;font-weight:700;color:' + (i.priority === 'urgent' ? '#b42318' : '#8a5a00') + '">' + (i.priority === 'urgent' ? 'URGENTE' : 'Prioridade alta') + '</div>' : '') + '</td>' +
            '<td><label class="sr-only" for="mk-' + i.id + '">Empresa</label><select id="mk-' + i.id + '" data-mk="' + i.id + '" style="max-width:15rem">' + coOpt(i.company_id) + '</select></td>' +
            '<td><span class="pill' + (i.status === 'ready' ? ' pill--done' : '') + '">' + MST[i.status] + '</span>' + (i.status === 'ready' ? '<div class="portal-muted" style="font-size:.8rem">' + (i.read_at ? 'Lida pelo cliente' : 'Não lida') + '</div>' : '') + (i.error ? '<div style="color:#b42318;font-size:.8rem">' + esc(i.error) + '</div>' : '') + (i.forward_status === 'requested' ? '<div style="font-size:.8rem;color:#8a5a00"><strong>Cliente pediu o envio físico</strong>' + (i.forward_note ? ': ' + esc(i.forward_note) : '') + '</div>' : i.forward_status ? '<div class="portal-muted" style="font-size:.8rem">Envio físico: ' + (i.forward_status === 'done' ? 'feito' : 'indisponível') + '</div>' : '') + '</td>' +
            '<td><div class="portal-btn-row" style="justify-content:flex-end">' + (i.path ? '<button class="btn btn--ghost btn--xs" type="button" data-ver="' + i.id + '">Abrir</button>' : '') + '<button class="btn btn--ghost btn--xs" type="button" data-rep="' + i.id + '">' + (i.path ? 'Reprocessar' : 'Baixar') + '</button>' +
            (i.forward_status === 'requested' ? '<button class="btn btn--navy btn--xs" type="button" data-fw="' + i.id + '" data-s="done">Envio feito</button><button class="btn btn--ghost btn--xs" type="button" data-fw="' + i.id + '" data-s="unavailable">Indisponível</button>' : '') + '</div></td></tr>'; }).join('') + '</tbody></table></div>'
          : '<div class="empty-state portal-card"><strong>Nenhuma correspondência ainda</strong>Elas entram na sincronização, quando o fornecedor recebe um documento.</div>');
      body.querySelectorAll('[data-mc]').forEach(function (s) { s.onchange = function () { var leg = s.value === 'sop' || s.value === 'legal'; faz(function () { return sb.from('mail_items').update(Object.assign({ category: s.value, category_by: 'admin', updated_at: new Date().toISOString() }, leg ? { priority: 'urgent' } : {})).eq('id', s.dataset.mc); }, 'Categoria atualizada.'); }; });
      body.querySelectorAll('[data-mk]').forEach(function (s) { s.onchange = function () { faz(function () { return call('mail_assign', { id: s.dataset.mk, company_id: s.value || null }); }, function (x) { return s.value ? 'Correspondência ligada à empresa.' + (x.released ? ' O cliente foi avisado.' : '') : 'Correspondência sem empresa: o cliente não vê.'; }); }; });
      body.querySelectorAll('[data-ver]').forEach(function (b) { b.onclick = function () { call('mail_url', { id: b.dataset.ver }).then(function (r) { window.open(r.url, '_blank', 'noopener'); }, function (e) { X.msg(m, e.message, 'error'); }); }; });
      body.querySelectorAll('[data-rep]').forEach(function (b) { b.onclick = function () { faz(function () { return call('reprocess', { id: b.dataset.rep }); }, 'Correspondência processada.', b); }; });
      body.querySelectorAll('[data-fw]').forEach(function (b) { b.onclick = function () { faz(function () { return sb.from('mail_items').update({ forward_status: b.dataset.s, updated_at: new Date().toISOString() }).eq('id', b.dataset.fw); }, 'Pedido de envio físico atualizado.'); }; });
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
