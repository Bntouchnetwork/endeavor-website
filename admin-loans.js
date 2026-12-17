/* Admin > Financiamento: pedidos dos clientes, documentos, envios aos lenders, ofertas, cadastro de lenders, lista de espera e configurações.
   A Endeavor é broker. O envio ao lender é feito à mão (portal ou e-mail do lender); o envio por API ainda não existe. O portal não guarda SSN. */
(function () {
  'use strict';
  var ST = { draft: 'Rascunho', submitted: 'Enviado pelo cliente', in_review: 'Em análise', sent: 'Com os lenders', offers: 'Ofertas disponíveis', accepted: 'Oferta escolhida', funded: 'Liberado', declined: 'Não aprovado', withdrawn: 'Retirado' };
  var SUB = { queued: 'A enviar', sent: 'Enviado', in_review: 'Em análise', offer: 'Com oferta', declined: 'Recusado', funded: 'Liberado', withdrawn: 'Retirado' };
  var PROD = { loc: 'Linha de crédito', term: 'Term loan', mca: 'MCA', unsure: 'Ainda não sabe' };
  var PURP = { working_capital: 'Capital de giro', equipment: 'Equipamentos', inventory: 'Estoque', expansion: 'Expansão', payroll: 'Folha de pagamento', refinance: 'Refinanciar dívida', marketing: 'Marketing', other: 'Outra' };
  var MET = { api: 'API', portal: 'Portal do lender', email: 'E-mail' }, FREQ = { daily: 'Diário', weekly: 'Semanal', biweekly: 'A cada 2 semanas', monthly: 'Mensal' };
  var DOC = { pending: 'Pendente', approved: 'Aprovado', rejected: 'Rejeitado' }, OFF = { offered: 'Oferecida', chosen: 'Escolhida pelo cliente', declined: 'Recusada', expired: 'Vencida', funded: 'Liberada' };
  var usd = function (c) { return c == null ? '—' : new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: c % 100 ? 2 : 0 }).format(c / 100); };
  var dia = function (d) { return d ? new Date(d).toLocaleDateString('pt-BR') : '—'; };
  var cents = function (v) { v = String(v == null ? '' : v).replace(/[^\d.]/g, ''); return v === '' ? null : Math.round(parseFloat(v) * 100); };
  var num = function (v) { v = String(v == null ? '' : v).replace(',', '.').trim(); return v === '' || isNaN(+v) ? null : +v; };
  var opts = function (map, val, vazio) { return (vazio != null ? '<option value="">' + vazio + '</option>' : '') + Object.keys(map).map(function (k) { return '<option value="' + k + '"' + (k === val ? ' selected' : '') + '>' + map[k] + '</option>'; }).join(''); };
  function param(k) { var m = location.hash.match(new RegExp('[?&]' + k + '=([^&]+)')); return m ? decodeURIComponent(m[1]) : null; }
  // tabela fixa: divide as linhas em páginas pelo que cabe na altura da janela
  function pager(el, sel, navEl, reserva) {
    var tr = Array.prototype.slice.call(el.querySelectorAll(sel)), i = 0;
    function mostra() {
      var n = window.innerWidth >= 1000 ? Math.max(3, Math.floor((window.innerHeight - (reserva || 330)) / 49)) : tr.length || 1, pgs = Math.max(1, Math.ceil(tr.length / n)); i = Math.max(0, Math.min(i, pgs - 1));
      tr.forEach(function (r, k) { r.hidden = k < i * n || k >= (i + 1) * n; }); navEl.hidden = pgs < 2; navEl.querySelector('span').textContent = (i + 1) + '/' + pgs;
      navEl.querySelector('[data-d="-1"]').disabled = i === 0; navEl.querySelector('[data-d="1"]').disabled = i >= pgs - 1;
    }
    navEl.querySelectorAll('[data-d]').forEach(function (b) { b.onclick = function () { i += +b.dataset.d; mostra(); }; });
    window.addEventListener('resize', function () { if (document.body.contains(el)) mostra(); }); mostra();
  }
  var NAV = '<nav class="sv-pager" id="lo-pg" aria-label="Páginas" hidden><button type="button" class="sv-seta" data-d="-1" aria-label="Página anterior">‹</button><span aria-live="polite"></span><button type="button" class="sv-seta" data-d="1" aria-label="Próxima página">›</button></nav>';

  async function view(el, X) {
    var sb = X.sb, esc = X.esc, tab = param('tab') || 'pedidos', abrir = param('id');
    var abas = [['pedidos', 'Pedidos'], ['lenders', 'Lenders'], ['espera', 'Lista de espera'], ['config', 'Configurações']];
    var topo = '<div class="console__head"><div><h1>Financiamento</h1><p class="portal-muted">Pedidos de financiamento empresarial. A Endeavor é broker: monta o pedido, envia aos lenders parceiros e libera as ofertas para o cliente comparar.</p></div></div>' +
      '<nav class="subtabs" aria-label="Financiamento">' + abas.map(function (a) { return '<a href="#/financiamento?tab=' + a[0] + '"' + (a[0] === tab ? ' aria-current="page"' : '') + '>' + a[1] + '</a>'; }).join('') + '</nav><div class="portal-alert" id="lo-m" role="status"></div>';
    var de = function () { return view(el, X); }, m = function () { return el.querySelector('#lo-m'); };
    var faz = async function (p, ok) { var r = await p; if (r.error) { X.msg(m(), X.errText(r.error), 'error'); return false; } await de(); if (ok) X.msg(m(), ok, 'ok'); return true; };

    if (tab === 'lenders') {
      var ls = (await sb.from('lenders').select('*').order('name')).data || [];
      el.innerHTML = topo + '<section class="portal-card"><div class="lo-row"><h2 class="portal-h2">Lenders (' + ls.length + ')</h2><button class="btn btn--navy btn--sm" type="button" id="lo-novo">Novo lender</button></div>' +
        '<p class="portal-muted" style="font-size:.85rem">O envio por API ainda não está ligado para nenhum lender. Até lá, o pedido é enviado à mão pelo portal ou e-mail de cada lender, e você registra aqui o que foi enviado.</p>' +
        '<div class="table-wrap"><table class="data lo-tab"><thead><tr><th>Lender</th><th>Produtos</th><th>Envio</th><th>Estados</th><th>Situação</th><th><span class="sr-only">Ações</span></th></tr></thead><tbody>' + ls.map(function (l) {
          return '<tr><td><strong>' + esc(l.name) + '</strong></td><td>' + (l.product_types.length ? l.product_types.map(function (p) { return PROD[p]; }).join(', ') : '<span class="portal-muted">A definir</span>') + '</td><td>' + (l.submit_method ? MET[l.submit_method] : '<span class="portal-muted">A definir</span>') + '</td><td>' + esc((l.states || []).join(', ')) + '</td><td><span class="pill' + (l.active ? ' pill--done' : '') + '">' + (l.active ? 'Ativo' : 'Inativo') + '</span></td><td style="text-align:right"><button class="btn btn--ghost btn--xs" type="button" data-ed="' + l.id + '">Editar</button></td></tr>'; }).join('') + '</tbody></table></div>' + NAV + '</section>';
      pager(el, '.lo-tab tbody tr', el.querySelector('#lo-pg'), 400);
      var form = function (l) {
        l = l || { product_types: [], states: ['FL'], active: true };
        var o = X.openOverlay('<div class="drawer__head"><h2 class="portal-h2" style="margin:0">' + (l.id ? 'Editar lender' : 'Novo lender') + '</h2><button class="close-x" type="button" aria-label="Fechar">×</button></div><form class="portal-form" id="lo-lf" novalidate>' +
          '<div class="field"><label for="ll-n">Nome</label><input id="ll-n" maxlength="120" required value="' + esc(l.name || '') + '"></div>' +
          '<fieldset class="field"><legend>Produtos</legend>' + ['loc', 'term', 'mca'].map(function (p) { return '<label style="margin-right:1rem;font-weight:400"><input type="checkbox" name="pt" value="' + p + '"' + (l.product_types.indexOf(p) > -1 ? ' checked' : '') + '> ' + PROD[p] + '</label>'; }).join('') + '</fieldset>' +
          '<div class="field"><label for="ll-m">Como o pedido é enviado</label><select id="ll-m">' + opts(MET, l.submit_method, 'A definir') + '</select></div>' +
          '<div class="field"><label for="ll-t">Endereço do portal ou e-mail de envio</label><input id="ll-t" maxlength="300" value="' + esc(l.submit_target || '') + '"><p class="field__hint">Nunca coloque senha, chave ou token aqui.</p></div>' +
          '<div class="field"><label for="ll-s">Estados atendidos (siglas separadas por vírgula)</label><input id="ll-s" maxlength="200" value="' + esc((l.states || []).join(', ')) + '"></div>' +
          '<div class="field"><label for="ll-o">Observações</label><textarea id="ll-o" rows="3" maxlength="2000">' + esc(l.notes || '') + '</textarea></div>' +
          '<label style="display:flex;gap:.5rem;align-items:center"><input type="checkbox" id="ll-a"' + (l.active ? ' checked' : '') + '> Ativo (aparece para receber pedidos)</label>' +
          '<div class="portal-alert" id="ll-msg" role="alert"></div><button class="btn btn--navy" type="submit">Salvar</button></form>');
        o.querySelector('#lo-lf').onsubmit = async function (ev) {
          ev.preventDefault(); var nome = o.querySelector('#ll-n').value.trim(); if (nome.length < 2) return X.msg(o.querySelector('#ll-msg'), 'Informe o nome do lender.', 'error');
          var row = { name: nome, product_types: Array.prototype.map.call(o.querySelectorAll('input[name=pt]:checked'), function (c) { return c.value; }), submit_method: o.querySelector('#ll-m').value || null, submit_target: o.querySelector('#ll-t').value.trim() || null,
            states: o.querySelector('#ll-s').value.split(',').map(function (s) { return s.trim().toUpperCase(); }).filter(function (s) { return /^[A-Z]{2}$/.test(s); }), notes: o.querySelector('#ll-o').value.trim() || null, active: o.querySelector('#ll-a').checked };
          var r = await (l.id ? sb.from('lenders').update(row).eq('id', l.id) : sb.from('lenders').insert(row)); if (r.error) return X.msg(o.querySelector('#ll-msg'), X.errText(r.error), 'error');
          X.closeOverlay(); await de(); X.msg(m(), 'Lender salvo.', 'ok');
        };
      };
      el.querySelector('#lo-novo').onclick = function () { form(null); };
      el.querySelectorAll('[data-ed]').forEach(function (b) { b.onclick = function () { form(ls.find(function (l) { return l.id === b.dataset.ed; })); }; });
      return;
    }

    if (tab === 'espera') {
      var ws = (await sb.from('loan_waitlist').select('*, companies(legal_name)').order('created_at', { ascending: false })).data || [];
      el.innerHTML = topo + '<section class="portal-card"><h2 class="portal-h2">Lista de espera (' + ws.length + ')</h2><p class="portal-muted" style="font-size:.85rem">Clientes com empresa fora dos estados atendidos que pediram para ser avisados.</p>' +
        (ws.length ? '<div class="table-wrap"><table class="data lo-tab"><thead><tr><th>Nome</th><th>Empresa</th><th>Estado</th><th>E-mail</th><th>Telefone</th><th>Desde</th></tr></thead><tbody>' + ws.map(function (w) { return '<tr><td><strong>' + esc(w.name || '') + '</strong></td><td>' + esc(w.companies ? w.companies.legal_name : '') + '</td><td>' + esc(w.state || '') + '</td><td>' + esc(w.email || '') + '</td><td>' + esc(w.phone || '') + '</td><td>' + dia(w.created_at) + '</td></tr>'; }).join('') + '</tbody></table></div>' + NAV
          : '<div class="empty-state"><strong>Ninguém na lista ainda</strong>Quando um cliente de outro estado pedir para ser avisado, ele aparece aqui.</div>') + '</section>';
      if (ws.length) pager(el, '.lo-tab tbody tr', el.querySelector('#lo-pg'), 380);
      return;
    }

    if (tab === 'config') {
      var c = (await sb.from('loan_settings').select('*').eq('id', 1).maybeSingle()).data || {};
      var campo = function (id, rot, v) { return '<div class="field"><label for="' + id + '">' + rot + '</label><input id="' + id + '" maxlength="160" value="' + esc(v || '') + '"></div>'; };
      el.innerHTML = topo + '<form class="portal-card portal-form" id="lo-cf" novalidate><div class="lo-cfg"><div><h2 class="portal-h2">Requisitos básicos</h2><p class="portal-muted" style="font-size:.85rem">Aparecem para o cliente como você escrever. Campo vazio não aparece. Escreva só o que os lenders confirmaram.</p>' +
        '<div class="lo-reqs">' + campo('lc-t', 'Tempo de empresa', c.req_time_in_business) + campo('lc-r', 'Faturamento mensal', c.req_monthly_revenue) + campo('lc-c', 'Crédito', c.req_credit) + campo('lc-o', 'Outros', c.req_other) + '</div></div>' +
        '<div><h2 class="portal-h2">Onde aparece</h2><div class="field"><label for="lc-s">Estados atendidos (siglas separadas por vírgula)</label><input id="lc-s" maxlength="120" value="' + esc((c.states_open || ['FL']).join(', ')) + '"><p class="field__hint">Fase 1: só FL. Empresa de outro estado vai para a lista de espera.</p></div>' +
        '<label style="display:flex;gap:.5rem;align-items:flex-start"><input type="checkbox" id="lc-site"' + (c.show_on_site ? ' checked' : '') + ' style="margin-top:.25rem"> <span>Mostrar a seção Business Loan na página principal do site<br><span class="portal-muted" style="font-size:.85rem">Fica pública. Ligue depois que o advogado revisar os textos e as regras da Flórida para broker.</span></span></label>' +
        '<p class="portal-muted" style="font-size:.85rem;margin-top:1rem">No Portal do Cliente a aba Financiamento aparece para o dono da conta. O formulário não pede SSN.</p></div></div><button class="btn btn--navy" type="submit">Salvar</button></form>';
      el.querySelector('#lo-cf').onsubmit = function (ev) {
        ev.preventDefault(); var v = function (id) { return el.querySelector(id).value.trim() || null; };
        var est = el.querySelector('#lc-s').value.split(',').map(function (s) { return s.trim().toUpperCase(); }).filter(function (s) { return /^[A-Z]{2}$/.test(s); }); if (!est.length) return X.msg(m(), 'Informe pelo menos um estado, por exemplo FL.', 'error');
        faz(sb.from('loan_settings').update({ req_time_in_business: v('#lc-t'), req_monthly_revenue: v('#lc-r'), req_credit: v('#lc-c'), req_other: v('#lc-o'), states_open: est, show_on_site: el.querySelector('#lc-site').checked }).eq('id', 1), 'Configurações salvas.');
      };
      return;
    }

    /* ----- pedidos ----- */
    var filtro = param('st') || 'abertos';
    var res = await Promise.all([sb.from('loan_applications').select('*, clients(name, primary_email), companies(legal_name), loan_documents(id, period, status)').order('created_at', { ascending: false }).limit(500)]);
    var todos = res[0].data || [], lista = todos.filter(function (a) { return filtro === 'todos' ? true : filtro === 'abertos' ? ['draft', 'funded', 'declined', 'withdrawn'].indexOf(a.status) < 0 : a.status === filtro; });
    var conta = function (s) { return todos.filter(function (a) { return a.status === s; }).length; };
    el.innerHTML = topo + '<section class="portal-card"><div class="lo-row"><h2 class="portal-h2">Pedidos (' + lista.length + ')</h2><div class="portal-btn-row"><label class="sr-only" for="lo-st">Situação</label><select id="lo-st"><option value="abertos"' + (filtro === 'abertos' ? ' selected' : '') + '>Em andamento</option><option value="todos"' + (filtro === 'todos' ? ' selected' : '') + '>Todos</option>' + Object.keys(ST).map(function (k) { return '<option value="' + k + '"' + (filtro === k ? ' selected' : '') + '>' + ST[k] + ' (' + conta(k) + ')</option>'; }).join('') + '</select></div></div>' +
      (lista.length ? '<div class="table-wrap"><table class="data lo-tab"><thead><tr><th>Empresa</th><th>Cliente</th><th class="num">Valor</th><th>Produto</th><th>UF</th><th>Extratos</th><th>Situação</th><th>Data</th></tr></thead><tbody>' + lista.map(function (a) {
        var per = {}; (a.loan_documents || []).forEach(function (d) { per[d.period] = 1; });
        return '<tr data-ap="' + a.id + '" tabindex="0" style="cursor:pointer"><td><strong>' + esc(a.companies ? a.companies.legal_name : '') + '</strong></td><td>' + esc(a.clients ? a.clients.name : '') + '</td><td class="num">' + usd(a.amount_cents) + '</td><td>' + (PROD[a.product] || '—') + '</td><td>' + esc(a.state || '') + '</td><td>' + Object.keys(per).length + '/4</td><td><span class="pill' + (a.status === 'funded' ? ' pill--done' : '') + '">' + ST[a.status] + '</span></td><td>' + dia(a.submitted_at || a.created_at) + '</td></tr>'; }).join('') + '</tbody></table></div>' + NAV
        : '<div class="empty-state"><strong>Nenhum pedido nesta situação</strong>Os pedidos aparecem aqui quando o cliente envia pelo portal.</div>') + '</section>';
    if (lista.length) pager(el, '.lo-tab tbody tr', el.querySelector('#lo-pg'), 380);
    el.querySelector('#lo-st').onchange = function () { location.hash = '#/financiamento?tab=pedidos&st=' + this.value; };
    el.querySelectorAll('[data-ap]').forEach(function (r) { r.onclick = function () { pedido(r.dataset.ap); }; r.onkeydown = function (e) { if (e.key === 'Enter') pedido(r.dataset.ap); }; });
    if (abrir && todos.some(function (a) { return a.id === abrir; })) pedido(abrir);

    async function pedido(id) {
      var rr = await Promise.all([sb.from('loan_applications').select('*, clients(name, primary_email, phone), companies(legal_name)').eq('id', id).maybeSingle(), sb.from('loan_documents').select('*').eq('application_id', id).order('period', { ascending: false }),
        sb.from('lender_submissions').select('*, loan_offers(*)').eq('application_id', id).order('created_at'), sb.from('lenders').select('*').order('name')]);
      var a = rr[0].data; if (!a) return; var docs = rr[1].data || [], subs = rr[2].data || [], lenders = rr[3].data || [], sn = a.company_snapshot || {}, ow = a.owner || {};
      var nomeL = function (lid) { var l = lenders.find(function (x) { return x.id === lid; }); return l ? l.name : '?'; };
      var livres = lenders.filter(function (l) { return l.active && !subs.some(function (s) { return s.lender_id === l.id; }); });
      var dd = function (k, v) { return v ? '<div><dt>' + k + '</dt><dd>' + esc(v) + '</dd></div>' : ''; };
      var o = X.openOverlay('<div class="drawer__head"><h2 class="portal-h2" style="margin:0">' + esc(a.companies ? a.companies.legal_name : 'Pedido') + '</h2><button class="close-x" type="button" aria-label="Fechar">×</button></div><div class="portal-alert" id="lp-m" role="status"></div>' +
        '<dl class="lo-dl">' + dd('Valor desejado', usd(a.amount_cents)) + dd('Produto', PROD[a.product]) + dd('Finalidade', PURP[a.purpose]) + dd('Prazo', a.term_months ? a.term_months + ' meses' : 'Não sabe') + dd('Cliente', a.clients ? a.clients.name + ' · ' + (a.clients.primary_email || '') : '') +
          dd('Empresa', [sn.legal_name, sn.entity_type, sn.state].filter(Boolean).join(' · ')) + dd('Abertura', sn.formation_date ? dia(sn.formation_date + 'T12:00:00') : '') + dd('Endereço', sn.address) + dd('Proprietário', [ow.name, ow.title, ow.ownership_pct ? ow.ownership_pct + '%' : ''].filter(Boolean).join(' · ')) + dd('Contato', [ow.email, ow.phone].filter(Boolean).join(' · ')) +
          dd('Consentimento', a.consent_at ? 'Dado em ' + X.fmtDT(a.consent_at) : '') + '</dl><p class="portal-muted" style="font-size:.82rem">O portal não guarda SSN. Se o lender exigir, o cliente informa direto no processo do lender.</p>' +
        '<form class="portal-form lo-box" id="lp-st"><div class="field"><label for="lp-s">Situação do pedido</label><select id="lp-s">' + opts(ST, a.status) + '</select></div><div class="field"><label for="lp-n">Notas internas (o cliente não vê)</label><textarea id="lp-n" rows="2" maxlength="4000">' + esc(a.admin_notes || '') + '</textarea></div><button class="btn btn--navy btn--sm" type="submit">Salvar situação</button></form>' +
        '<h3 class="lo-h3">Extratos (' + docs.length + ')</h3>' + (docs.length ? '<ul class="lo-list">' + docs.map(function (d) { return '<li><div><strong>' + esc(d.period || '') + '</strong> <span class="portal-muted">' + esc(d.file_name) + '</span>' + (d.status === 'rejected' && d.reject_reason ? '<div class="portal-muted" style="font-size:.82rem">Motivo: ' + esc(d.reject_reason) + '</div>' : '') + '</div><span class="pill' + (d.status === 'approved' ? ' pill--done' : '') + '">' + DOC[d.status] + '</span><div class="portal-btn-row"><button class="btn btn--ghost btn--xs" type="button" data-open="' + esc(d.path) + '">Abrir</button><button class="btn btn--ghost btn--xs" type="button" data-ok="' + d.id + '">Aprovar</button><button class="btn btn--ghost btn--xs" type="button" data-no="' + d.id + '">Rejeitar</button></div></li>'; }).join('') + '</ul>' : '<p class="portal-muted">Nenhum extrato enviado.</p>') +
        '<h3 class="lo-h3">Envios aos lenders (' + subs.length + ')</h3>' + subs.map(function (s) { var of = s.loan_offers || [];
          return '<div class="lo-box" data-sub="' + s.id + '"><div class="lo-row"><strong>' + esc(nomeL(s.lender_id)) + '</strong><span class="portal-muted" style="font-size:.82rem">' + (s.sent_at ? 'Enviado em ' + dia(s.sent_at) : 'Ainda não enviado') + '</span></div>' +
            '<div class="lo-grid"><div class="field"><label>Situação<select data-f="status">' + opts(SUB, s.status) + '</select></label></div><div class="field"><label>Número no lender<input data-f="external_id" maxlength="120" value="' + esc(s.external_id || '') + '"></label></div><div class="field lo-wide"><label>Resposta do lender (resumo)<input data-f="note" maxlength="500" value="' + esc((s.response && s.response.note) || '') + '"></label></div></div>' +
            '<div class="portal-btn-row"><button class="btn btn--navy btn--xs" type="button" data-sv="' + s.id + '">Salvar envio</button><button class="btn btn--ghost btn--xs" type="button" data-of="' + s.id + '">Registrar oferta</button></div>' +
            (of.length ? '<ul class="lo-list" style="margin-top:.6rem">' + of.map(function (f) { return '<li><div><strong>' + usd(f.amount_cents) + '</strong> <span class="portal-muted">' + [PROD[f.product], f.total_cost_cents != null ? 'custo ' + usd(f.total_cost_cents) : '', f.factor_rate != null ? 'fator ' + (+f.factor_rate) : '', f.rate_pct != null ? (+f.rate_pct) + '%' : '', f.term_months ? f.term_months + ' meses' : '', FREQ[f.payment_frequency], f.payment_cents != null ? 'parcela ' + usd(f.payment_cents) : ''].filter(Boolean).join(' · ') + '</span></div><span class="pill' + (f.status === 'chosen' || f.status === 'funded' ? ' pill--done' : '') + '">' + OFF[f.status] + '</span><div class="portal-btn-row"><button class="btn btn--' + (f.visible ? 'ghost' : 'navy') + ' btn--xs" type="button" data-vis="' + f.id + '" data-v="' + (f.visible ? '0' : '1') + '">' + (f.visible ? 'Esconder do cliente' : 'Mostrar ao cliente') + '</button><button class="btn btn--ghost btn--xs" type="button" data-delof="' + f.id + '">Apagar</button></div></li>'; }).join('') + '</ul>' : '') + '</div>'; }).join('') +
        (livres.length ? '<div class="portal-btn-row" style="margin-top:.6rem"><label class="sr-only" for="lp-l">Lender</label><select id="lp-l">' + livres.map(function (l) { return '<option value="' + l.id + '">' + esc(l.name) + (l.submit_method ? ' · ' + MET[l.submit_method] : '') + '</option>'; }).join('') + '</select><button class="btn btn--ghost btn--sm" type="button" id="lp-add">Adicionar envio</button></div>' : '') +
        '<div id="lp-of"></div>');
      var pm = function () { return o.querySelector('#lp-m'); }, re = async function (txt) { await pedido(id); if (txt) X.msg(document.querySelector('#lp-m'), txt, 'ok'); };
      var go = async function (p, txt) { var r = await p; if (r.error) return X.msg(pm(), X.errText(r.error), 'error'); await re(txt); };
      o.querySelector('#lp-st').onsubmit = function (ev) { ev.preventDefault(); go(sb.from('loan_applications').update({ status: o.querySelector('#lp-s').value, admin_notes: o.querySelector('#lp-n').value.trim() || null }).eq('id', id), 'Situação salva.').then(de0); };
      function de0() { /* a lista atrás do painel é refeita quando o painel fecha */ }
      o.querySelectorAll('[data-open]').forEach(function (b) { b.onclick = async function () { var r = await sb.storage.from('loan-docs').createSignedUrl(b.dataset.open, 300); if (r.error) return X.msg(pm(), X.errText(r.error), 'error'); window.open(r.data.signedUrl, '_blank', 'noopener'); }; });
      o.querySelectorAll('[data-ok]').forEach(function (b) { b.onclick = function () { go(sb.from('loan_documents').update({ status: 'approved', reject_reason: null, reviewed_at: new Date().toISOString() }).eq('id', b.dataset.ok), 'Extrato aprovado.'); }; });
      o.querySelectorAll('[data-no]').forEach(function (b) { b.onclick = function () {
        var li = b.closest('li'); if (li.querySelector('.lo-rej')) return;
        li.insertAdjacentHTML('beforeend', '<form class="lo-rej portal-btn-row"><label class="sr-only" for="lr-' + b.dataset.no + '">Motivo</label><input id="lr-' + b.dataset.no + '" maxlength="500" placeholder="Motivo (o cliente não é avisado sozinho)" style="flex:1;min-width:12rem"><button class="btn btn--navy btn--xs" type="submit">Confirmar</button></form>');
        li.querySelector('.lo-rej').onsubmit = function (ev) { ev.preventDefault(); go(sb.from('loan_documents').update({ status: 'rejected', reject_reason: li.querySelector('.lo-rej input').value.trim() || null, reviewed_at: new Date().toISOString() }).eq('id', b.dataset.no), 'Extrato rejeitado.'); };
        li.querySelector('.lo-rej input').focus();
      }; });
      if (o.querySelector('#lp-add')) o.querySelector('#lp-add').onclick = function () { go(sb.from('lender_submissions').insert({ application_id: id, lender_id: o.querySelector('#lp-l').value }), 'Envio adicionado. Envie o pedido pelo canal do lender e marque como Enviado.'); };
      o.querySelectorAll('[data-sv]').forEach(function (b) { b.onclick = function () {
        var box = b.closest('[data-sub]'), s = subs.find(function (x) { return x.id === b.dataset.sv; }), st = box.querySelector('[data-f=status]').value, resp = Object.assign({}, s.response || {}, { note: box.querySelector('[data-f=note]').value.trim() });
        go(sb.from('lender_submissions').update({ status: st, external_id: box.querySelector('[data-f=external_id]').value.trim() || null, response: resp, sent_at: s.sent_at || (st !== 'queued' ? new Date().toISOString() : null) }).eq('id', s.id), 'Envio salvo.');
      }; });
      o.querySelectorAll('[data-vis]').forEach(function (b) { b.onclick = async function () {
        var r = await sb.from('loan_offers').update({ visible: b.dataset.v === '1' }).eq('id', b.dataset.vis); if (r.error) return X.msg(pm(), X.errText(r.error), 'error');
        if (b.dataset.v === '1' && ['submitted', 'in_review', 'sent'].indexOf(a.status) > -1) await sb.from('loan_applications').update({ status: 'offers' }).eq('id', id);
        re(b.dataset.v === '1' ? 'Oferta liberada: o cliente já vê no portal. O aviso por e-mail não é automático.' : 'Oferta escondida do cliente.');
      }; });
      o.querySelectorAll('[data-delof]').forEach(function (b) { b.onclick = function () { if (b.dataset.c !== '1') { b.dataset.c = '1'; b.textContent = 'Confirmar apagar'; return; } go(sb.from('loan_offers').delete().eq('id', b.dataset.delof), 'Oferta apagada.'); }; });
      o.querySelectorAll('[data-of]').forEach(function (b) { b.onclick = function () {
        var box = o.querySelector('#lp-of'), s = subs.find(function (x) { return x.id === b.dataset.of; });
        var f = function (idc, rot, extra) { return '<div class="field"><label for="' + idc + '">' + rot + '</label><input id="' + idc + '" ' + (extra || '') + '></div>'; };
        box.innerHTML = '<form class="portal-form lo-box" id="lo-off"><h3 class="lo-h3" style="margin-top:0">Nova oferta: ' + esc(nomeL(s.lender_id)) + '</h3><div class="lo-grid">' +
          '<div class="field"><label for="of-p">Produto</label><select id="of-p">' + opts({ loc: PROD.loc, term: PROD.term, mca: PROD.mca }, null, 'Escolha…') + '</select></div>' + f('of-a', 'Valor (US$)', 'inputmode="decimal" required') + f('of-c', 'Custo total (US$)', 'inputmode="decimal"') + f('of-f', 'Fator (ex.: 1.30)', 'inputmode="decimal"') + f('of-r', 'Taxa (% ao ano)', 'inputmode="decimal"') + f('of-t', 'Prazo (meses)', 'inputmode="numeric"') +
          '<div class="field"><label for="of-q">Frequência de pagamento</label><select id="of-q">' + opts(FREQ, null, 'Escolha…') + '</select></div>' + f('of-y', 'Parcela (US$)', 'inputmode="decimal"') + f('of-e', 'Válida até', 'type="date"') + '<div class="field lo-wide"><label for="of-n">Observação para o cliente</label><input id="of-n" maxlength="1000"></div></div>' +
          '<p class="portal-muted" style="font-size:.82rem">Copie os números da oferta do lender. A oferta fica escondida até você clicar em Mostrar ao cliente.</p><button class="btn btn--navy btn--sm" type="submit">Salvar oferta</button></form>';
        box.scrollIntoView({ block: 'nearest' }); box.querySelector('#of-a').focus();
        box.querySelector('#lo-off').onsubmit = function (ev) {
          ev.preventDefault(); var v = function (i) { return box.querySelector(i).value; }, am = cents(v('#of-a')); if (!am) return X.msg(pm(), 'Informe o valor da oferta.', 'error');
          var fat = num(v('#of-f')); if (fat != null && (fat < 1 || fat > 3)) return X.msg(pm(), 'O fator fica entre 1 e 3 (ex.: 1.30).', 'error');
          go(sb.from('loan_offers').insert({ submission_id: s.id, product: v('#of-p') || null, amount_cents: am, total_cost_cents: cents(v('#of-c')), factor_rate: fat, rate_pct: num(v('#of-r')), term_months: num(v('#of-t')), payment_frequency: v('#of-q') || null, payment_cents: cents(v('#of-y')), expires_on: v('#of-e') || null, notes: v('#of-n').trim() || null })
            .then(function (r) { if (!r.error && s.status !== 'offer') return sb.from('lender_submissions').update({ status: 'offer', sent_at: s.sent_at || new Date().toISOString() }).eq('id', s.id); return r; }), 'Oferta registrada. Ela ainda está escondida do cliente.');
        };
      }; });
      // ao fechar o painel, a lista de pedidos é refeita
      var fechar = X.closeOverlay; o.querySelectorAll('.close-x').forEach(function (x) { x.onclick = function () { fechar(); if (param('id')) location.hash = '#/financiamento?tab=pedidos'; else de(); }; });
    }
  }
  window.EAdminLoans = { view: view };
})();
