/* Admin › Hub AI: cadastro completo do HUB AI (motor de IA da Endeavor) controlado daqui:
   provedores, modelos, agentes, empresas conectadas, chaves de acesso e limites.
   Fala direto com a API de administração do motor, com a sessão do próprio admin da Endeavor (o motor confere com a Endeavor quem é admin). */
(function () {
  'use strict';
  var ABAS = [['consumo', 'Consumo'], ['provedores', 'Provedores'], ['modelos', 'Modelos'], ['agentes', 'Agentes'], ['empresas', 'Empresas conectadas'], ['chaves', 'Chaves de acesso'], ['limites', 'Limites']];
  var ST = { connected: ['Conectado', 'pill--done'], ready_to_connect: ['Falta testar', ''], error: ['Com erro', 'pill--draft'], disabled: ['Desligado', 'pill--draft'], active: ['Ativo', 'pill--done'], inactive: ['Inativo', 'pill--draft'], suspended: ['Suspenso', 'pill--draft'], revoked: ['Revogada', 'pill--draft'], rotated: ['Trocada', 'pill--draft'], expired: ['Vencida', 'pill--draft'] };
  var ROTA = { '': 'Padrão da plataforma', balanced: 'Equilibrado', cost: 'Menor custo', speed: 'Mais rápido', capability: 'Mais capaz' };
  function param(k) { var m = ERoute.get().match(new RegExp('[?&]' + k + '=([^&]+)')); return m ? decodeURIComponent(m[1]) : null; }
  // o motor mora no próprio projeto da Endeavor (função hub), ao lado das outras funções
  function base(ctx) { return String(ctx.CFG.hubUrl || (ctx.CFG.functionsUrl + '/hub')).replace(/\/$/, ''); }
  var usd = function (n) { return n == null || n === '' ? '—' : 'US$ ' + Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
  var pill = function (st) { var s = ST[st] || [st || '—', '']; return '<span class="pill ' + s[1] + '">' + s[0] + '</span>'; };
  async function api(ctx, method, path, body) {
    var s = (await ctx.sb.auth.getSession()).data.session;
    var r;
    try { r = await fetch(base(ctx) + path, { method: method, headers: { Authorization: 'Bearer ' + (s ? s.access_token : ''), 'x-hub-idp': 'endeavor', 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }); }
    catch (e) { throw new Error('O motor do HUB AI não respondeu. Confira a conexão e tente de novo.'); }
    var j = await r.json().catch(function () { return {}; });
    if (!r.ok) { var d = j.detail; throw new Error(r.status === 401 ? 'O motor não reconheceu a sua sessão de admin. Saia e entre de novo no Admin, com o autenticador.' : typeof d === 'string' ? d : (d && d.message) || 'Erro ' + r.status); }
    return j;
  }
  function nav(aba) { return '<nav class="subtabs" aria-label="Hub AI">' + ABAS.map(function (a) { return '<a href="#/hubai' + (a[0] === 'consumo' ? '' : '?aba=' + a[0]) + '"' + (a[0] === aba ? ' aria-current="page"' : '') + '>' + a[1] + '</a>'; }).join('') + '</nav>'; }
  function cab(esc, lead, botao) { return '<div class="console__head"><div><h1>Hub AI</h1><p class="portal-muted">' + esc(lead) + '</p></div>' + (botao || '') + '</div>'; }
  // listas em páginas com flechas (a tela não rola no computador); no celular, todas as linhas
  function paginas(box, linhas, alturaLinha) {
    var nav = box.querySelector('[data-pg]'), tb = box.querySelector('tbody'), por = 500, pg = 0, n = Math.max(1, Math.ceil(linhas.length / por));
    // mede uma linha de verdade e onde a tabela começa: cabe o que sobra até o fim da janela, menos as flechas e a margem do cartão
    if (window.innerWidth >= 900 && linhas.length) { tb.innerHTML = linhas[0]; var h = tb.firstElementChild.getBoundingClientRect().height || alturaLinha || 52; por = Math.max(2, Math.floor((window.innerHeight - tb.getBoundingClientRect().top - 120) / h)); n = Math.max(1, Math.ceil(linhas.length / por)); }
    function mostra() { pg = Math.max(0, Math.min(pg, n - 1)); tb.innerHTML = linhas.slice(pg * por, pg * por + por).join('');
      nav.hidden = n < 2; nav.innerHTML = '<button type="button" class="sv-seta" data-p="-1" aria-label="Página anterior"' + (pg === 0 ? ' disabled' : '') + '>‹</button><span aria-live="polite">' + (pg + 1) + '/' + n + '</span><button type="button" class="sv-seta" data-p="1" aria-label="Próxima página"' + (pg >= n - 1 ? ' disabled' : '') + '>›</button>';
      nav.querySelectorAll('[data-p]').forEach(function (b) { b.onclick = function () { pg += +b.dataset.p; mostra(); if (box.onpagina) box.onpagina(); }; }); if (box.onpagina) box.onpagina(); }
    mostra();
    // garantia: se a tela ainda rolar (cabeçalho mais alto, avisos, janela baixa), tira linhas da página até caber
    var rola = function () { var e = box.parentElement; while (e && e !== document.body) { var o = getComputedStyle(e).overflowY; if ((o === 'auto' || o === 'scroll') && e.scrollHeight > e.clientHeight + 1) return true; e = e.parentElement; } return document.scrollingElement.scrollHeight > window.innerHeight + 1; };
    if (window.innerWidth >= 900) for (var v = 0; v < 12 && por > 2 && rola(); v++) { por--; n = Math.max(1, Math.ceil(linhas.length / por)); mostra(); }
  }
  function tabela(cols, vazio) { return '<section class="portal-card hb-card"><div class="table-wrap"><table class="data hb-tab"><thead><tr>' + cols.map(function (c) { return '<th' + (c[1] ? ' class="num"' : '') + '>' + c[0] + '</th>'; }).join('') + '</tr></thead><tbody></tbody></table></div><p class="portal-muted hb-vazio" hidden>' + vazio + '</p><nav class="sv-pager" data-pg hidden></nav></section>'; }
  function gaveta(ctx, titulo, corpo) {
    var o = ctx.openOverlay('<div class="drawer__head"><h2 class="portal-h2" style="margin:0">' + ctx.esc(titulo) + '</h2><button class="close-x" type="button" aria-label="Fechar">×</button></div>' + corpo + '<div class="portal-alert" id="hb-fm" role="alert"></div>');
    o.querySelectorAll('.close-x').forEach(function (x) { x.onclick = ctx.closeOverlay; }); return o;
  }
  var campo = function (id, rot, attrs, val) { return '<div class="field"><label for="' + id + '">' + rot + '</label><input id="' + id + '" ' + (attrs || '') + ' value="' + (val == null ? '' : String(val).replace(/"/g, '&quot;')) + '"></div>'; };
  var numOuNada = function (v) { return v === '' || v == null ? null : Number(v); };
  // envia o formulário da gaveta; fecha e redesenha a aba quando dá certo
  function aoEnviar(ctx, o, fazer, depois) {
    o.querySelector('form').onsubmit = async function (e) {
      e.preventDefault(); var b = this.querySelector('button[type=submit]'); b.disabled = true;
      try { var r = await fazer(); if (depois && depois(r) === false) return; ctx.closeOverlay(); ctx.route(); }
      catch (x) { b.disabled = false; ctx.msg(o.querySelector('#hb-fm'), x.message, 'error'); }
    };
  }
  var salvar = '<div class="portal-btn-row"><button class="btn btn--navy" type="submit">Salvar</button></div>';

  /* ---------------- Provedores ---------------- */
  async function provedores(view, ctx) {
    var esc = ctx.esc, d = await api(ctx, 'GET', '/api/admin/providers'), ps = d.providers || [], tipos = d.provider_types || [];
    view.innerHTML = cab(esc, 'Os provedores de IA que o motor usa. A chave de cada um fica guardada cifrada no cofre do motor: a tela nunca mostra a chave de volta.', '<button class="btn btn--gold" type="button" id="hb-novo">Novo provedor</button>') + nav('provedores') + '<div class="portal-alert" id="hb-m" role="status"></div>' +
      tabela([['Provedor'], ['Tipo'], ['Situação'], ['Chave'], ['Modelos', 1], ['Uso no mês', 1], ['']], 'Nenhum provedor cadastrado.');
    var box = view.querySelector('.hb-card'); box.querySelector('.hb-vazio').hidden = !!ps.length;
    box.onpagina = liga;
    paginas(box, ps.map(function (p) { return '<tr><td><strong>' + esc(p.name) + '</strong>' + (p.last_test_message && p.status === 'error' ? '<span class="sub">' + esc(String(p.last_test_message).slice(0, 80)) + '</span>' : '') + '</td><td>' + esc(p.provider_type) + '</td><td>' + pill(p.status) + '</td><td>' + (p.has_api_key ? '•••• ' + esc(p.api_key_last4 || '') : '<span class="portal-muted">sem chave</span>') + '</td><td class="num">' + (p.models || []).length + '</td><td class="num">' + (p.usage_mtd ? p.usage_mtd.requests + ' · ' + usd(p.usage_mtd.estimated_cost) : '—') + '</td>' +
      '<td><span class="ad-pk-bts"><button class="btn btn--ghost btn--xs" type="button" data-testa="' + p.id + '">Testar</button><button class="btn btn--navy btn--xs" type="button" data-edita="' + p.id + '">Editar</button></span></td></tr>'; }));
    function form(p) {
      var o = gaveta(ctx, p ? p.name : 'Novo provedor', '<form class="portal-form" novalidate>' + campo('hp-n', 'Nome', 'required maxlength="120"', p && p.name) +
        (p ? '' : '<div class="field"><label for="hp-t">Tipo</label><select id="hp-t">' + tipos.map(function (t) { return '<option>' + esc(t) + '</option>'; }).join('') + '</select></div>') +
        campo('hp-e', 'Endereço da API (vazio = o padrão do provedor)', 'maxlength="300" placeholder="https://"', p && p.endpoint) + campo('hp-d', 'Modelo padrão', 'maxlength="120"', p && p.default_model) +
        campo('hp-k', p && p.has_api_key ? 'Chave nova (deixe vazio para manter a atual)' : 'Chave da API', 'type="password" autocomplete="off" maxlength="400"', '') +
        (p ? '<div class="check-row"><input type="checkbox" id="hp-off"' + (p.status === 'disabled' ? ' checked' : '') + '><label for="hp-off">Desligar este provedor (o motor para de usar)</label></div>' : '') + salvar + '</form>');
      aoEnviar(ctx, o, function () {
        var b = { name: o.querySelector('#hp-n').value.trim(), endpoint: o.querySelector('#hp-e').value.trim(), default_model: o.querySelector('#hp-d').value.trim() }, k = o.querySelector('#hp-k').value.trim();
        if (k) b.api_key = k;
        if (!p) { b.provider_type = o.querySelector('#hp-t').value; return api(ctx, 'POST', '/api/admin/providers', b); }
        var off = o.querySelector('#hp-off').checked; if (off !== (p.status === 'disabled')) b.status = off ? 'disabled' : 'ready_to_connect';
        return api(ctx, 'PATCH', '/api/admin/providers/' + p.id, b);
      });
    }
    function liga() {
      box.querySelectorAll('[data-edita]').forEach(function (b) { b.onclick = function () { form(ps.filter(function (x) { return x.id === b.dataset.edita; })[0]); }; });
      box.querySelectorAll('[data-testa]').forEach(function (b) { b.onclick = async function () { b.disabled = true; var m = view.querySelector('#hb-m');
        try { var r = await api(ctx, 'POST', '/api/admin/providers/' + b.dataset.testa + '/test'); ctx.msg(m, (r.ok ? 'Conexão certa. ' : 'O teste falhou: ') + String(r.message || '').slice(0, 300), r.ok ? 'ok' : 'error'); setTimeout(function () { ctx.route(); }, r.ok ? 900 : 4000); }
        catch (e) { b.disabled = false; ctx.msg(m, e.message, 'error'); } }; });
    }
    view.querySelector('#hb-novo').onclick = function () { form(null); };
  }

  /* ---------------- Modelos ---------------- */
  async function modelos(view, ctx) {
    var esc = ctx.esc, r = await Promise.all([api(ctx, 'GET', '/api/admin/models'), api(ctx, 'GET', '/api/admin/providers')]), ms = r[0] || [], ps = r[1].providers || [];
    view.innerHTML = cab(esc, 'Os modelos de cada provedor, com a nota que o motor usa para escolher (capacidade e velocidade) e o preço por milhão de tokens, que entra na conta do custo.', '<button class="btn btn--gold" type="button" id="hb-novo">Novo modelo</button>') + nav('modelos') +
      tabela([['Modelo'], ['Provedor'], ['Capacidade', 1], ['Velocidade', 1], ['Entrada / Mtok', 1], ['Saída / Mtok', 1], ['Situação'], ['']], 'Nenhum modelo cadastrado.');
    var box = view.querySelector('.hb-card'); box.querySelector('.hb-vazio').hidden = !!ms.length; box.onpagina = liga;
    paginas(box, ms.map(function (m) { var pr = m.current_price || {}; return '<tr><td><strong>' + esc(m.display_name || m.model_name) + '</strong><span class="sub">' + esc(m.model_name) + '</span></td><td>' + esc(m.provider_name || '') + '</td><td class="num">' + m.capability_score + '</td><td class="num">' + m.speed_score + '</td><td class="num">' + usd(pr.input_per_mtok) + '</td><td class="num">' + usd(pr.output_per_mtok) + '</td><td>' + pill(m.is_active ? 'active' : 'inactive') + '</td>' +
      '<td><button class="btn btn--navy btn--xs" type="button" data-edita="' + m.id + '">Editar</button></td></tr>'; }), 56);
    function form(m) {
      var pr = (m && m.current_price) || {};
      var o = gaveta(ctx, m ? (m.display_name || m.model_name) : 'Novo modelo', '<form class="portal-form" novalidate>' +
        (m ? '' : '<div class="field"><label for="hm-p">Provedor</label><select id="hm-p">' + ps.map(function (p) { return '<option value="' + p.id + '">' + esc(p.name) + '</option>'; }).join('') + '</select></div>' + campo('hm-n', 'Nome técnico do modelo (como o provedor chama)', 'required maxlength="120"', '')) +
        campo('hm-d', 'Nome para mostrar', 'maxlength="120"', m && m.display_name) +
        '<div class="portal-grid2">' + campo('hm-c', 'Capacidade (1 a 10)', 'type="number" min="1" max="10"', m ? m.capability_score : 5) + campo('hm-s', 'Velocidade (1 a 10)', 'type="number" min="1" max="10"', m ? m.speed_score : 5) + '</div>' +
        '<div class="portal-grid2">' + campo('hm-i', 'Preço de entrada por milhão de tokens (US$)', 'type="number" min="0" step="0.0001"', pr.input_per_mtok) + campo('hm-o', 'Preço de saída por milhão de tokens (US$)', 'type="number" min="0" step="0.0001"', pr.output_per_mtok) + '</div>' +
        (m ? '<div class="check-row"><input type="checkbox" id="hm-a"' + (m.is_active ? ' checked' : '') + '><label for="hm-a">Modelo ativo (o motor pode usar)</label></div>' : '') + salvar + '</form>');
      aoEnviar(ctx, o, function () {
        var b = { display_name: o.querySelector('#hm-d').value.trim(), capability_score: +o.querySelector('#hm-c').value, speed_score: +o.querySelector('#hm-s').value }, i = o.querySelector('#hm-i').value, s = o.querySelector('#hm-o').value;
        if (i !== '' && s !== '') { b.input_per_mtok = +i; b.output_per_mtok = +s; }
        if (!m) { b.provider_id = o.querySelector('#hm-p').value; b.model_name = o.querySelector('#hm-n').value.trim(); return api(ctx, 'POST', '/api/admin/models', b); }
        b.is_active = o.querySelector('#hm-a').checked; return api(ctx, 'PATCH', '/api/admin/models/' + m.id, b);
      });
    }
    function liga() { box.querySelectorAll('[data-edita]').forEach(function (b) { b.onclick = function () { form(ms.filter(function (x) { return x.id === b.dataset.edita; })[0]); }; }); }
    view.querySelector('#hb-novo').onclick = function () { if (!ps.length) return; form(null); };
  }

  /* ---------------- Agentes ---------------- */
  async function agentes(view, ctx) {
    var esc = ctx.esc, r = await Promise.all([api(ctx, 'GET', '/api/admin/agents'), api(ctx, 'GET', '/api/admin/platforms'), api(ctx, 'GET', '/api/admin/models')]), as = r[0] || [], pls = r[1] || [], ms = r[2] || [];
    var fp = param('plat') || '', q = '';
    view.innerHTML = cab(esc, 'Os agentes de cada plataforma: o que cada um faz (instruções), quais modelos pode usar e os limites de resposta.', '<button class="btn btn--gold" type="button" id="hb-novo">Novo agente</button>') + nav('agentes') +
      '<div class="toolbar hb-filtro"><label class="sr-only" for="ha-q">Buscar agente</label><input id="ha-q" type="search" placeholder="Buscar agente…" autocomplete="off"><label class="sr-only" for="ha-p">Plataforma</label><select id="ha-p"><option value="">Todas as plataformas</option>' + pls.map(function (p) { return '<option value="' + p.id + '"' + (p.id === fp ? ' selected' : '') + '>' + esc(p.name) + '</option>'; }).join('') + '</select><span class="portal-muted" id="ha-n"></span></div>' +
      tabela([['Agente'], ['Plataforma'], ['Modelos'], ['Escolha do modelo'], ['Situação'], ['']], 'Nenhum agente com esse filtro.');
    var box = view.querySelector('.hb-card'); box.onpagina = liga;
    function desenha() {
      var k = q.trim().toLowerCase(), lista = as.filter(function (a) { return (!fp || a.platform_id === fp) && (!k || (a.name + ' ' + a.slug + ' ' + (a.description || '')).toLowerCase().indexOf(k) > -1); });
      box.querySelector('.hb-vazio').hidden = !!lista.length; view.querySelector('#ha-n').textContent = lista.length + ' de ' + as.length;
      paginas(box, lista.map(function (a) { return '<tr><td><strong>' + esc(a.name) + '</strong><span class="sub">' + esc(a.slug) + '</span></td><td>' + esc(a.platform_name || '') + '</td><td>' + ((a.models || []).length ? esc(a.models.map(function (m) { return m.model_name; }).join(', ')) : '<span class="portal-muted">os da plataforma</span>') + (a.routable_models ? '' : ' <span class="pill pill--draft">sem modelo disponível</span>') + '</td><td>' + (ROTA[a.routing_strategy || '']) + '</td><td>' + pill(a.status) + '</td>' +
        '<td><button class="btn btn--navy btn--xs" type="button" data-edita="' + a.id + '">Editar</button></td></tr>'; }), 56);
    }
    function form(a) {
      var marc = (a && a.model_ids) || [];
      var o = gaveta(ctx, a ? a.name : 'Novo agente', '<form class="portal-form" novalidate>' +
        (a ? '' : '<div class="field"><label for="hg-p">Plataforma</label><select id="hg-p">' + pls.map(function (p) { return '<option value="' + p.id + '"' + (p.id === fp ? ' selected' : '') + '>' + esc(p.name) + '</option>'; }).join('') + '</select></div>') +
        campo('hg-n', 'Nome', 'required maxlength="160"', a && a.name) + (a ? '' : campo('hg-s', 'Código do agente (é o que a plataforma chama; vazio = feito do nome)', 'maxlength="80" pattern="[a-z0-9-]*"', '')) +
        campo('hg-d', 'Descrição', 'maxlength="400"', a && a.description) +
        '<div class="field"><label for="hg-sp">Instruções do agente (system prompt)</label><textarea id="hg-sp" rows="7" maxlength="60000">' + esc((a && a.system_prompt) || '') + '</textarea></div>' +
        '<fieldset class="hb-modelos"><legend>Modelos que este agente pode usar (nenhum marcado = os da plataforma)</legend>' + ms.map(function (m) { return '<label class="check-row"><input type="checkbox" name="hg-m" value="' + m.id + '"' + (marc.indexOf(m.id) > -1 ? ' checked' : '') + '> ' + esc((m.display_name || m.model_name) + ' · ' + (m.provider_name || '')) + '</label>'; }).join('') + '</fieldset>' +
        '<div class="portal-grid2"><div class="field"><label for="hg-r">Escolha do modelo</label><select id="hg-r">' + Object.keys(ROTA).map(function (k) { return '<option value="' + k + '"' + (((a && a.routing_strategy) || '') === k ? ' selected' : '') + '>' + ROTA[k] + '</option>'; }).join('') + '</select></div>' + campo('hg-t', 'Temperatura (0 a 2)', 'type="number" min="0" max="2" step="0.1"', a ? a.temperature : 0.3) + '</div>' +
        '<div class="portal-grid2">' + campo('hg-x', 'Máximo de tokens por resposta', 'type="number" min="1" max="200000"', a ? a.max_output_tokens : 1024) + '<div class="field"><span class="hb-rot">Opções</span><label class="check-row"><input type="checkbox" id="hg-h"' + (a && a.requires_human_review ? ' checked' : '') + '> Resposta passa por uma pessoa antes</label>' + (a ? '<label class="check-row"><input type="checkbox" id="hg-on"' + (a.status === 'active' ? ' checked' : '') + '> Agente ativo</label>' : '') + '</div></div>' + salvar + '</form>');
      o.querySelector('.drawer').classList.add('drawer--wide');
      aoEnviar(ctx, o, function () {
        var b = { name: o.querySelector('#hg-n').value.trim(), description: o.querySelector('#hg-d').value.trim(), system_prompt: o.querySelector('#hg-sp').value, model_ids: [].map.call(o.querySelectorAll('input[name=hg-m]:checked'), function (x) { return x.value; }),
          routing_strategy: o.querySelector('#hg-r').value || null, temperature: +o.querySelector('#hg-t').value, max_output_tokens: +o.querySelector('#hg-x').value, requires_human_review: o.querySelector('#hg-h').checked };
        if (!a) { b.platform_id = o.querySelector('#hg-p').value; var sl = o.querySelector('#hg-s').value.trim(); if (sl) b.slug = sl; return api(ctx, 'POST', '/api/admin/agents', b); }
        b.status = o.querySelector('#hg-on').checked ? 'active' : 'inactive'; return api(ctx, 'PATCH', '/api/admin/agents/' + a.id, b);
      });
    }
    function liga() { box.querySelectorAll('[data-edita]').forEach(function (b) { b.onclick = function () { form(as.filter(function (x) { return x.id === b.dataset.edita; })[0]); }; }); }
    view.querySelector('#ha-q').oninput = function () { q = this.value; desenha(); };
    view.querySelector('#ha-p').onchange = function () { fp = this.value; desenha(); };
    view.querySelector('#hb-novo').onclick = function () { if (pls.length) form(null); };
    desenha();
  }

  /* ---------------- Empresas conectadas (cada uma com as suas plataformas) ---------------- */
  async function empresas(view, ctx) {
    var esc = ctx.esc, cs = await api(ctx, 'GET', '/api/admin/companies');
    view.innerHTML = cab(esc, 'As empresas que usam o motor de IA da Endeavor, cada uma com as suas plataformas, as suas chaves e o seu consumo. Suspender corta o uso na hora; desativar também revoga as chaves.', '<button class="btn btn--gold" type="button" id="hb-novo">Nova empresa</button>') + nav('empresas') + '<div class="portal-alert" id="hb-m" role="status"></div>' +
      tabela([['Empresa'], ['Plataformas'], ['Situação'], ['Chamadas no mês', 1], ['A faturar no mês', 1], ['Chaves ativas', 1], ['']], 'Nenhuma empresa conectada.');
    var box = view.querySelector('.hb-card'); box.querySelector('.hb-vazio').hidden = !!cs.length; box.onpagina = liga;
    paginas(box, cs.map(function (c) { return '<tr><td><strong>' + esc(c.name) + '</strong>' + (c.email ? '<span class="sub">' + esc(c.email) + '</span>' : '') + '</td><td>' + ((c.platforms || []).length ? esc(c.platforms.map(function (p) { return p.name; }).join(', ')) : '<span class="portal-muted">nenhuma</span>') + '</td><td>' + pill(c.status) + '</td><td class="num">' + (c.mtd_requests || 0) + '</td><td class="num">' + usd(c.mtd_billable) + '</td><td class="num">' + (c.active_keys || 0) + '</td>' +
      '<td><span class="ad-pk-bts"><button class="btn btn--ghost btn--xs" type="button" data-plat="' + c.id + '">+ Plataforma</button><button class="btn btn--navy btn--xs" type="button" data-edita="' + c.id + '">Editar</button></span></td></tr>'; }), 56);
    function form(c) {
      var o = gaveta(ctx, c ? c.name : 'Nova empresa', '<form class="portal-form" novalidate>' + campo('he-n', 'Nome da empresa', 'required maxlength="200"', c && c.name) + campo('he-e', 'E-mail de contato', 'type="email" maxlength="200"', c && c.email) + campo('he-w', 'Site', 'maxlength="200"', c && c.website) +
        (c ? '<div class="field"><label for="he-s">Situação</label><select id="he-s"><option value="active"' + (c.status === 'active' ? ' selected' : '') + '>Ativa</option><option value="suspended"' + (c.status === 'suspended' ? ' selected' : '') + '>Suspensa (o motor recusa as chamadas)</option>' + (c.status === 'inactive' ? '<option value="inactive" selected>Inativa</option>' : '') + '</select></div>' : '') + salvar +
        (c && c.status !== 'inactive' ? '<p class="portal-muted hb-perigo">Desativar encerra a empresa no motor e revoga todas as chaves dela. <button class="btn btn--ghost btn--xs ad-del" type="button" id="he-off">Desativar empresa</button></p>' : '') + '</form>');
      aoEnviar(ctx, o, function () {
        var b = { name: o.querySelector('#he-n').value.trim(), email: o.querySelector('#he-e').value.trim(), website: o.querySelector('#he-w').value.trim() };
        if (!c) return api(ctx, 'POST', '/api/admin/companies', b);
        b.status = o.querySelector('#he-s').value; return api(ctx, 'PATCH', '/api/admin/companies/' + c.id, b);
      });
      var off = o.querySelector('#he-off'); if (off) off.onclick = async function () {
        if (!window.confirm('Desativar ' + c.name + '?\n\nTodas as chaves de acesso dela são revogadas agora, e as plataformas dela param de usar a IA.')) return;
        off.disabled = true; try { await api(ctx, 'POST', '/api/admin/companies/' + c.id + '/deactivate'); ctx.closeOverlay(); ctx.route(); } catch (e) { off.disabled = false; ctx.msg(o.querySelector('#hb-fm'), e.message, 'error'); }
      };
    }
    function plataforma(c) {
      var o = gaveta(ctx, 'Nova plataforma de ' + c.name, '<form class="portal-form" novalidate>' + campo('hl-n', 'Nome da plataforma', 'required maxlength="200"', '') + campo('hl-d', 'Domínio', 'maxlength="200" placeholder="exemplo.com"', '') + campo('hl-x', 'Descrição', 'maxlength="400"', '') + salvar + '</form>');
      aoEnviar(ctx, o, function () { return api(ctx, 'POST', '/api/admin/platforms', { company_id: c.id, name: o.querySelector('#hl-n').value.trim(), domain: o.querySelector('#hl-d').value.trim(), description: o.querySelector('#hl-x').value.trim() }); });
    }
    function liga() {
      var de = function (id) { return cs.filter(function (x) { return x.id === id; })[0]; };
      box.querySelectorAll('[data-edita]').forEach(function (b) { b.onclick = function () { form(de(b.dataset.edita)); }; });
      box.querySelectorAll('[data-plat]').forEach(function (b) { b.onclick = function () { plataforma(de(b.dataset.plat)); }; });
    }
    view.querySelector('#hb-novo').onclick = function () { form(null); };
  }

  /* ---------------- Chaves de acesso ---------------- */
  async function chaves(view, ctx) {
    var esc = ctx.esc, r = await Promise.all([api(ctx, 'GET', '/api/admin/api-keys'), api(ctx, 'GET', '/api/admin/platforms'), api(ctx, 'GET', '/api/admin/settings')]), todas = r[0].keys || [], pls = r[1] || [];
    // chaves ocultas: só uma lista de ids guardada no motor; nada é apagado, e a chave ativa nunca fica oculta
    var ocultas = ((r[2].general || {}).hidden_api_key_ids || []).filter(function (id) { return todas.some(function (k) { return k.id === id && k.status !== 'active'; }); });
    var verOcultas = param('ocultas') === '1', ehOculta = function (k) { return ocultas.indexOf(k.id) > -1; }, ks = todas.filter(function (k) { return verOcultas || !ehOculta(k); });
    view.innerHTML = cab(esc, 'A chave que cada plataforma usa para chamar o motor. A chave completa aparece uma única vez, quando é criada ou trocada: o motor guarda só um resumo dela.', '<span class="ad-pk-bts">' + (ocultas.length ? '<a class="btn btn--ghost" id="hb-ocultas" href="#/hubai?aba=chaves' + (verOcultas ? '' : '&ocultas=1') + '">' + (verOcultas ? 'Esconder ocultas' : 'Mostrar ocultas (' + ocultas.length + ')') + '</a>' : '') + '<button class="btn btn--gold" type="button" id="hb-novo">Nova chave</button></span>') + nav('chaves') + '<div class="portal-alert" id="hb-m" role="status"></div>' +
      tabela([['Chave'], ['Empresa · Plataforma'], ['Começa com'], ['Situação'], ['Chamadas / min', 1], ['Gasto máximo no mês', 1], ['']], todas.length ? 'Todas as chaves desta lista estão ocultas.' : 'Nenhuma chave criada.');
    var box = view.querySelector('.hb-card'); box.querySelector('.hb-vazio').hidden = !!ks.length; box.onpagina = liga;
    paginas(box, ks.map(function (k) { var viva = k.status === 'active'; return '<tr' + (ehOculta(k) ? ' class="hb-oculta"' : '') + '><td><strong>' + esc(k.name) + '</strong>' + (ehOculta(k) ? '<span class="sub">oculta</span>' : '') + '</td><td>' + esc((k.company_name || '') + ' · ' + (k.platform_name || '')) + '</td><td><code>' + esc(k.prefix || '') + '…</code></td><td>' + pill(k.status) + '</td><td class="num">' + (k.rate_limit_per_minute || '—') + '</td><td class="num">' + usd(k.monthly_spend_limit) + '</td>' +
      '<td>' + (viva ? '<span class="ad-pk-bts"><button class="btn btn--ghost btn--xs" type="button" data-troca="' + k.id + '">Trocar</button><button class="btn btn--ghost btn--xs ad-del" type="button" data-revoga="' + k.id + '">Revogar</button></span>' : '<button class="btn btn--ghost btn--xs" type="button" data-oculta="' + k.id + '">' + (ehOculta(k) ? 'Mostrar' : 'Ocultar') + '</button>') + '</td></tr>'; }));
    // a chave completa aparece uma vez só, aqui, para copiar; depois disso ninguém a vê de novo
    function mostraSegredo(titulo, segredo, aviso) {
      var o = gaveta(ctx, titulo, '<p>' + esc(aviso) + '</p><div class="hb-segredo"><input type="text" readonly id="hk-seg" aria-label="Chave de acesso" value="' + esc(segredo) + '"><button class="btn btn--navy btn--sm" type="button" id="hk-cp">Copiar</button></div><p class="portal-muted">Cole a chave nos segredos da plataforma. Não mande por e-mail nem por WhatsApp.</p><div class="portal-btn-row"><button class="btn btn--ghost" type="button" id="hk-ok">Já copiei, fechar</button></div>');
      var i = o.querySelector('#hk-seg'); i.onfocus = function () { i.select(); };
      o.querySelector('#hk-cp').onclick = async function () { try { await navigator.clipboard.writeText(segredo); } catch (e) { i.select(); try { document.execCommand('copy'); } catch (e2) { /* fica selecionada */ } } this.textContent = 'Copiada'; };
      var fim = function () { ctx.closeOverlay(); ctx.route(); }; o.querySelector('#hk-ok').onclick = fim; o.querySelectorAll('.close-x').forEach(function (x) { x.onclick = fim; });
    }
    function nova() {
      var o = gaveta(ctx, 'Nova chave de acesso', '<form class="portal-form" novalidate><div class="field"><label for="hk-p">Plataforma</label><select id="hk-p">' + pls.map(function (p) { return '<option value="' + p.id + '">' + esc((p.company_name ? p.company_name + ' · ' : '') + p.name) + '</option>'; }).join('') + '</select></div>' +
        campo('hk-n', 'Nome da chave', 'required maxlength="120" placeholder="Ex.: Produção"', '') + '<div class="portal-grid2">' + campo('hk-r', 'Chamadas por minuto', 'type="number" min="1" max="100000"', 60) + campo('hk-g', 'Gasto máximo no mês (US$, vazio = sem teto)', 'type="number" min="0" step="1"', '') + '</div>' +
        '<div class="portal-btn-row"><button class="btn btn--navy" type="submit">Criar chave</button></div></form>');
      aoEnviar(ctx, o, function () { return api(ctx, 'POST', '/api/admin/api-keys', { platform_id: o.querySelector('#hk-p').value, name: o.querySelector('#hk-n').value.trim(), rate_limit_per_minute: +o.querySelector('#hk-r').value || 60, monthly_spend_limit: numOuNada(o.querySelector('#hk-g').value) }); },
        function (r) { mostraSegredo('Chave criada', r.secret, 'Copie a chave agora. Ela não aparece de novo.'); return false; });
    }
    function liga() {
      var m = view.querySelector('#hb-m'), de = function (id) { return ks.filter(function (x) { return x.id === id; })[0]; };
      box.querySelectorAll('[data-troca]').forEach(function (b) { b.onclick = async function () { var k = de(b.dataset.troca);
        if (!window.confirm('Trocar a chave "' + k.name + '"?\n\nA chave atual para de funcionar agora. A plataforma só volta a usar a IA depois que a chave nova for colada nos segredos dela.')) return;
        b.disabled = true; try { var r = await api(ctx, 'POST', '/api/admin/api-keys/' + k.id + '/rotate'); mostraSegredo('Chave trocada', r.secret, 'Copie a chave nova agora. A anterior já não funciona.'); } catch (e) { b.disabled = false; ctx.msg(m, e.message, 'error'); } }; });
      box.querySelectorAll('[data-oculta]').forEach(function (b) { b.onclick = async function () { var id = b.dataset.oculta, nova = ocultas.indexOf(id) > -1 ? ocultas.filter(function (x) { return x !== id; }) : ocultas.concat([id]);
        b.disabled = true; try { await api(ctx, 'PUT', '/api/admin/settings', { hidden_api_key_ids: nova }); if (!nova.length && verOcultas) return ERoute.go('#/hubai?aba=chaves'); ctx.route(); } catch (e) { b.disabled = false; ctx.msg(m, e.message, 'error'); } }; });
      box.querySelectorAll('[data-revoga]').forEach(function (b) { b.onclick = async function () { var k = de(b.dataset.revoga);
        if (!window.confirm('Revogar a chave "' + k.name + '" (' + (k.platform_name || '') + ')?\n\nA plataforma para de usar a IA agora, e isso não dá para desfazer: para voltar, é preciso criar outra chave.')) return;
        b.disabled = true; try { await api(ctx, 'POST', '/api/admin/api-keys/' + k.id + '/revoke'); ctx.route(); } catch (e) { b.disabled = false; ctx.msg(m, e.message, 'error'); } }; });
    }
    view.querySelector('#hb-novo').onclick = function () { if (pls.length) nova(); };
  }

  /* ---------------- Limites ---------------- */
  async function limites(view, ctx) {
    var esc = ctx.esc, bs = await api(ctx, 'GET', '/api/admin/budgets');
    view.innerHTML = cab(esc, 'O quanto cada empresa pode gastar com IA. O limite rígido corta o uso quando é atingido; os alertas avisam antes.') + nav('limites') +
      tabela([['Empresa'], ['Plataforma'], ['Orçamento do mês', 1], ['Limite por dia', 1], ['Limite rígido', 1], ['Gasto no mês', 1], ['Hoje', 1], ['Ao atingir'], ['']], 'Nenhum limite cadastrado. Crie uma empresa em Empresas conectadas: o limite dela nasce junto.');
    var box = view.querySelector('.hb-card'); box.querySelector('.hb-vazio').hidden = !!bs.length; box.onpagina = liga;
    paginas(box, bs.map(function (b) { return '<tr><td><strong>' + esc(b.company_name) + '</strong></td><td>' + esc(b.platform_id ? b.platform_name : 'Todas') + '</td><td class="num">' + usd(b.monthly_budget) + '</td><td class="num">' + usd(b.daily_limit) + '</td><td class="num">' + usd(b.hard_limit) + '</td><td class="num">' + usd(b.mtd_spend) + '</td><td class="num">' + usd(b.today_spend) + '</td><td>' + (b.auto_suspend ? 'Suspende sozinho' : 'Só avisa') + '</td>' +
      '<td><button class="btn btn--navy btn--xs" type="button" data-edita="' + b.id + '">Editar</button></td></tr>'; }));
    function form(b) {
      var o = gaveta(ctx, 'Limites de ' + b.company_name, '<form class="portal-form" novalidate><p class="portal-muted" style="margin-top:0">Deixe vazio o que não deve ter teto.</p>' + campo('hl-m', 'Orçamento do mês (US$)', 'type="number" min="0" step="1"', b.monthly_budget) + campo('hl-d', 'Limite por dia (US$)', 'type="number" min="0" step="1"', b.daily_limit) + campo('hl-h', 'Limite rígido do mês (US$): ao atingir, o uso é cortado', 'type="number" min="0" step="1"', b.hard_limit) +
        campo('hl-a', 'Avisar em (% do orçamento, separados por vírgula)', 'maxlength="40"', (b.alert_thresholds || [50, 80, 100]).join(', ')) +
        '<div class="field"><label for="hl-q">O que conta para o limite</label><select id="hl-q"><option value="billable"' + (b.measure === 'billable' ? ' selected' : '') + '>O valor a faturar da empresa</option><option value="provider_cost"' + (b.measure === 'provider_cost' ? ' selected' : '') + '>O custo no provedor</option></select></div>' +
        '<div class="check-row"><input type="checkbox" id="hl-s"' + (b.auto_suspend ? ' checked' : '') + '><label for="hl-s">Suspender a empresa sozinho ao atingir o limite rígido</label></div>' + salvar + '</form>');
      aoEnviar(ctx, o, function () { return api(ctx, 'PUT', '/api/admin/budgets', { company_id: b.company_id, platform_id: b.platform_id || null, monthly_budget: numOuNada(o.querySelector('#hl-m').value), daily_limit: numOuNada(o.querySelector('#hl-d').value), hard_limit: numOuNada(o.querySelector('#hl-h').value),
        alert_thresholds: o.querySelector('#hl-a').value.split(',').map(function (x) { return parseInt(x, 10); }).filter(function (x) { return x > 0; }), measure: o.querySelector('#hl-q').value, auto_suspend: o.querySelector('#hl-s').checked }); });
    }
    function liga() { box.querySelectorAll('[data-edita]').forEach(function (x) { x.onclick = function () { form(bs.filter(function (b) { return b.id === x.dataset.edita; })[0]); }; }); }
  }

  var TELAS = { provedores: provedores, modelos: modelos, agentes: agentes, empresas: empresas, chaves: chaves, limites: limites };
  async function render(view, ctx, aba) {
    view.innerHTML = cab(ctx.esc, 'Carregando…') + nav(aba);
    try { await TELAS[aba](view, ctx); }
    catch (e) { view.innerHTML = cab(ctx.esc, 'O motor de IA da Endeavor, controlado daqui.') + nav(aba) + '<div class="portal-alert portal-alert--error" style="display:block" role="alert">' + ctx.esc(e.message) + '</div>'; }
  }
  window.AdminHub = { render: render, nav: nav, tem: function (aba) { return !!TELAS[aba]; }, paginas: paginas, tabela: tabela };
})();
