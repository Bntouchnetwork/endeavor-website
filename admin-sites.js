/* Admin > Sites (Site Builder): quem tem o add-on, os sites criados, abrir, suspender e reativar. */
(function () {
  'use strict';
  var ST = { draft: 'Rascunho', published: 'Publicado', suspended: 'Suspenso' };
  async function view(el, X) {
    var sb = X.sb, esc = X.esc;
    var res = await Promise.all([sb.from('client_sites').select('*, clients(name, primary_email), companies(legal_name)').order('updated_at', { ascending: false }),
      sb.from('client_services').select('id, client_id, status, started_at, clients(name, primary_email)').eq('product_code', 'sitebuilder').in('status', ['active', 'past_due']),
      sb.from('clients').select('id, name, primary_email').order('name').limit(1000),
      sb.from('site_events').select('site_id, kind').gte('created_at', new Date(Date.now() - 30 * 864e5).toISOString()).limit(5000),
      sb.from('site_settings').select('ai_monthly_limit').eq('id', 1).maybeSingle(),
      sb.from('site_ai_log').select('client_id').gte('created_at', new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1)).toISOString()).limit(5000)]);
    var limite = res[4].data ? res[4].data.ai_monthly_limit : 20, usoIa = {}; (res[5].data || []).forEach(function (x) { usoIa[x.client_id] = (usoIa[x.client_id] || 0) + 1; });
    var sites = res[0].data || [], svcs = res[1].data || [], clientes = res[2].data || [], ev = {};
    (res[3].data || []).forEach(function (e) { var k = e.site_id; ev[k] = ev[k] || { lead: 0, chat: 0 }; ev[k][e.kind] = (ev[k][e.kind] || 0) + 1; });
    var tem = {}; svcs.forEach(function (s) { tem[s.client_id] = s; });
    var livres = clientes.filter(function (c) { return !tem[c.id]; });
    el.innerHTML = '<div class="console__head"><div><h1>Sites</h1><p class="portal-muted">Add-on Site Builder: o cliente cria o site com IA no portal dele, ajusta e publica. Aqui você libera o add-on, define o limite de pedidos à IA, abre os sites e suspende um site se for preciso.</p></div></div>' +
      '<div class="portal-alert" id="sx-m" role="status"></div>' +
      '<section class="portal-card" style="margin-bottom:1rem"><h2 class="portal-h2">IA do site</h2><form id="sx-lim" class="portal-btn-row" style="align-items:flex-end"><div class="field" style="margin:0"><label for="sx-lim-n">Pedidos à IA por cliente, por mês</label><input id="sx-lim-n" type="number" min="0" max="1000" step="1" value="' + limite + '" style="width:8rem"></div><button class="btn btn--ghost btn--sm" type="submit">Salvar limite</button></form>' +
      '<p class="portal-muted" style="font-size:.85rem;margin-top:.5rem">Cada criação de site e cada pedido de mudança conta 1. Com o limite em 0, a IA do site fica desligada para todos; o cliente ainda edita os campos à mão.</p></section>' +
      '<section class="portal-card" style="margin-bottom:1rem"><h2 class="portal-h2">Clientes com o Site Builder (' + svcs.length + ')</h2>' +
      '<div class="portal-btn-row" style="margin-bottom:.75rem"><label class="sr-only" for="sx-cli">Cliente</label><select id="sx-cli"><option value="">Escolha um cliente…</option>' + livres.map(function (c) { return '<option value="' + c.id + '">' + esc(c.name) + ' · ' + esc(c.primary_email || '') + '</option>'; }).join('') + '</select><button class="btn btn--navy btn--sm" type="button" id="sx-add">Liberar o Site Builder</button></div>' +
      (svcs.length ? '<div class="table-wrap"><table class="data"><thead><tr><th>Cliente</th><th>Desde</th><th class="num">IA neste mês</th><th><span class="sr-only">Ações</span></th></tr></thead><tbody>' + svcs.map(function (s) { return '<tr><td><strong>' + esc(s.clients ? s.clients.name : '') + '</strong><div class="portal-muted" style="font-size:.85rem">' + esc(s.clients ? s.clients.primary_email : '') + '</div></td><td>' + esc(X.fmtDT(s.started_at)) + '</td><td class="num">' + (usoIa[s.client_id] || 0) + ' de ' + limite + '</td><td><div class="portal-btn-row" style="justify-content:flex-end"><button class="btn btn--ghost btn--xs" type="button" data-off=""' + s.id + '">Retirar o add-on</button></div></td></tr>'; }).join('') + '</tbody></table></div>' : '<p class="portal-muted">Nenhum cliente com o add-on ainda.</p>') +
      '<p class="portal-muted" style="font-size:.85rem;margin-top:.6rem">O preço do Site Builder ainda não foi definido: o add-on está escondido da loja e só entra numa conta por aqui.</p></section>' +
      '<section class="portal-card"><h2 class="portal-h2">Sites (' + sites.length + ')</h2>' + (sites.length ? '<div class="table-wrap"><table class="data" id="sx-tab"><thead><tr><th>Empresa</th><th>Cliente</th><th>Endereço</th><th>Modelo</th><th>Situação</th><th class="num">Contatos (30 dias)</th><th><span class="sr-only">Ações</span></th></tr></thead><tbody>' + sites.map(function (s) {
        var e = ev[s.id] || { lead: 0, chat: 0 };
        return '<tr><td><strong>' + esc(s.companies ? s.companies.legal_name : '') + '</strong></td><td>' + esc(s.clients ? s.clients.name : '') + '</td><td>' + esc(s.slug) + '</td><td>' + esc(s.template) + ' · ' + esc(s.palette) + '</td><td><span class="pill' + (s.status === 'published' ? ' pill--done' : '') + '">' + ST[s.status] + '</span></td><td class="num">' + e.lead + ' formulário · ' + e.chat + ' chat</td>' +
          '<td><div class="portal-btn-row" style="justify-content:flex-end">' + (s.status === 'published' ? '<a class="btn btn--ghost btn--xs" href="site.html?s=' + encodeURIComponent(s.slug) + '" target="_blank" rel="noopener">Abrir</a>' : '') +
          (s.status === 'suspended' ? '<button class="btn btn--navy btn--xs" type="button" data-rea="' + s.id + '">Reativar</button>' : '<button class="btn btn--ghost btn--xs" type="button" data-sus="' + s.id + '">Suspender</button>') + '</div></td></tr>';
      }).join('') + '</tbody></table></div>' : '<div class="empty-state"><strong>Nenhum site ainda</strong>Os sites aparecem aqui quando um cliente salva o primeiro rascunho.</div>') + '</section>';
    var m = el.querySelector('#sx-m'), de = function () { return view(el, X); };
    var faz = async function (p, ok) { var r = await p; if (r.error) return X.msg(m, X.errText(r.error), 'error'); await de(); X.msg(el.querySelector('#sx-m'), ok, 'ok'); };
    el.querySelector('#sx-lim').onsubmit = function (ev) { ev.preventDefault(); var n = Math.round(+el.querySelector('#sx-lim-n').value); if (!(n >= 0 && n <= 1000)) return X.msg(m, 'Use um número de 0 a 1000.', 'error'); faz(sb.from('site_settings').update({ ai_monthly_limit: n, updated_at: new Date().toISOString() }).eq('id', 1), 'Limite salvo: ' + n + ' pedido(s) à IA por cliente, por mês.'); };
    el.querySelector('#sx-add').onclick = function () { var c = el.querySelector('#sx-cli').value; if (!c) return X.msg(m, 'Escolha o cliente.', 'error'); faz(sb.from('client_services').upsert({ client_id: c, product_code: 'sitebuilder', status: 'active', canceled_at: null, started_at: new Date().toISOString() }, { onConflict: 'client_id,product_code' }), 'Site Builder liberado. O cliente já vê "Site" no menu do portal.'); };
    el.querySelectorAll('[data-off]').forEach(function (b) { b.onclick = function () { faz(sb.from('client_services').update({ status: 'canceled', canceled_at: new Date().toISOString() }).eq('id', b.dataset.off), 'Add-on retirado. O site publicado continua no ar até você suspender.'); }; });
    el.querySelectorAll('[data-sus]').forEach(function (b) { b.onclick = function () { faz(sb.from('client_sites').update({ status: 'suspended' }).eq('id', b.dataset.sus), 'Site suspenso: saiu do ar.'); }; });
    el.querySelectorAll('[data-rea]').forEach(function (b) { b.onclick = function () { faz(sb.from('client_sites').update({ status: 'draft' }).eq('id', b.dataset.rea), 'Site reativado como rascunho. O cliente publica de novo quando quiser.'); }; });
  }
  window.EAdminSites = { view: view };
})();
