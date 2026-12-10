/* Admin › Add-ons: criar add-ons, mudanças pequenas e correções com IA (plano B de manutenção da plataforma).
   Fluxo: criar (conversa com a IA) → gerar (branch de teste no GitHub) → testar (prévia) → publicar (só com aprovação; dá para desfazer).
   Preço e situação de venda continuam em Pagamentos › Loja online. Fala com a função addon-builder. */
(function () {
  'use strict';
  var EXTRA = [['webmeeting', 'Web Meeting'], ['webinar', 'Live Webinar'], ['whatsapp', 'WhatsApp Manager']];
  var NOMES = { crm: 'CRM', agenda: 'Agenda Online', esign: 'Assinatura Eletrônica', bookkeeping: 'Bookkeeping', operating_agreement: 'Operating Agreement', telefone: 'Telefone Comercial',
    registered_agent: 'Registered Agent', virtual_address: 'Business Address com Mailing Service' };
  var RA = ['registered_agent', 'virtual_address'];   // estes ficam em Registered Agent › Serviços
  var SIT = { active: ['À venda', 'pill--report'], coming_soon: ['Em breve', ''], hidden: ['Escondido', 'pill--draft'], link: ['Só por link', 'pill--report'] };
  var enderecoDe = function (code) { return new URL('comprar.html?p=' + code, location.href).href; };
  var INT = { month: 'mensal', year: 'anual', once: 'pagamento único' };
  var KIND = { addon: 'Novo add-on', change: 'Mudança pequena', bugfix: 'Correção de bug' };
  var ST = { chatting: ['Conversando', ''], queued: ['Na fila', 'pill--draft'], building: ['Gerando', 'pill--draft'], preview: ['Prévia pronta', 'pill--report'], publishing: ['Publicando', 'pill--draft'],
    published: ['Publicado', 'pill--paid'], failed: ['Falhou', 'pill--overdue'], discarded: ['Descartado', ''], reverting: ['Desfazendo', 'pill--draft'], reverted: ['Desfeito', ''] };
  var ERR = { github_not_configured: 'O GitHub ainda não está ligado: falta o GITHUB_TOKEN nos Secrets do Supabase.', ai_not_configured: 'A IA ainda não está ligada: falta o HUB_AI_API_KEY nos Secrets do Supabase.',
    ai_limit_reached: 'O limite de custo do mês foi atingido. Aumente o limite abaixo para continuar.', task_limit_reached: 'Esta criação passou do limite de custo por tarefa. Aumente o limite para gerar de novo.',
    confirm_sensitive: 'Esta mudança mexe em área sensível: digite PUBLICAR para confirmar.', no_plan: 'Converse com a IA até ela montar o plano antes de gerar.', locked: 'Não dá para fazer isso agora (veja a situação).',
    no_changes: 'A geração não mudou nenhum arquivo: não há o que publicar.', github_error: 'O GitHub recusou o pedido.', ai_error: 'A IA não respondeu. Tente de novo em instantes.', forbidden: 'Só o super admin com autenticador usa esta página.' };
  var timer = null;

  function param(k) { var m = ERoute.get().match(new RegExp('[?&]' + k + '=([^&]+)')); return m ? decodeURIComponent(m[1]) : null; }
  var usd = function (n) { return 'US$ ' + Number(n || 0).toFixed(2); };
  var money = function (c) { return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format((c || 0) / 100); };
  function pill(esc, st) { var s = ST[st] || [st, '']; return '<span class="pill ' + s[1] + '">' + esc(s[0]) + '</span>'; }
  async function call(ctx, payload) {
    var s = (await ctx.sb.auth.getSession()).data.session;
    var r = await fetch(ctx.CFG.functionsUrl + '/addon-builder', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: ctx.CFG.supabaseKey, Authorization: 'Bearer ' + (s ? s.access_token : '') }, body: JSON.stringify(payload) });
    var j = await r.json().catch(function () { return {}; });
    if (!r.ok || j.error) { var e = new Error(ERR[j.error] || j.error || 'HTTP ' + r.status); e.code = j.error; e.detail = j.detail; throw e; }
    return j;
  }
  function msg(el, t, k) { if (!el) return; el.hidden = false; el.className = 'portal-alert portal-alert--' + (k || 'info'); el.textContent = t; }
  function errMsg(e) { return e.message + (e.code === 'github_error' && e.detail ? ' (' + e.detail + ')' : ''); }
  var NOMEDB = {}, aviso = null;   // nome dos pacotes criados aqui (vem da tabela) e o aviso que sobrevive a redesenhar a tela
  function nome(code) { if (NOMEDB[code]) return NOMEDB[code]; if (code.indexOf('pkg_') === 0 && NOMES[code]) return NOMES[code]; var i = window.EStore && EStore.info(code, 'pt'); return (i && i.name) || NOMES[code] || code; }
  // pacotes desta tela: os de abertura e os criados aqui (o Operacional com Holding é só por proposta); deletado não aparece
  function ehPacote(p) { return p.kind === 'package' && p.code !== 'pkg_holding'; }
  // nome do pacote em inglês e espanhol: o da tabela ou, nos pacotes de fábrica, o que o site já usa
  function nomeEm(p, l) { if (p['name_' + l]) return p['name_' + l]; if (p.name) return ''; var i = window.EStore && EStore.info(p.code, l); return (i && i.name) || ''; }
  // tradução automática do nome (IA): devolve {en, es}; se a IA falhar, devolve null e quem chamou avisa
  async function traduz(ctx, nomePt) { try { var r = await call(ctx, { action: 'translate_name', name: nomePt }); return r && r.en && r.es ? r : null; } catch (e) { return null; } }
  function vivos(rows) { rows = (rows || []).filter(function (p) { return !p.deleted_at; }); rows.forEach(function (p) { if (p.name) NOMEDB[p.code] = p.name; }); return rows; }

  async function render(view, ctx) {
    if (timer) { clearTimeout(timer); timer = null; }
    var id = param('id');
    if (!id && param('aba') === 'pacotes') return pacotes(view, ctx);
    return id ? detalhe(view, ctx, id) : lista(view, ctx);
  }

  /* ---------------- lista: o que existe, o que está sendo criado e o que falta configurar ---------------- */
  var ABAS = function (k) { return '<nav class="subtabs" aria-label="Add-ons">' + [['servicos', 'Serviços no site', '#/addons'], ['pacotes', 'Pacotes', '#/addons?aba=pacotes'], ['criacoes', 'Criações', '#/addons?aba=criacoes'], ['config', 'Configuração', '#/addons?aba=config']].map(function (a) { return '<a href="' + a[2] + '"' + (k === a[0] ? ' aria-current="page"' : '') + '>' + a[1] + '</a>'; }).join('') + '</nav>'; };
  NOMES.pkg_essencial = 'Pacote Essencial'; NOMES.pkg_completo = 'Pacote Completo';
  var CAB = function (extra) { return '<div class="console__head"><div><h1>Add-ons</h1></div>' + (extra || '') + '</div>'; };
  // no computador a tela não rola: as linhas da tabela ficam em páginas com flechas
  var cabe = function (alturaLinha, fora, minimo) { return window.innerWidth < 1000 ? 999 : Math.max(minimo || 3, Math.floor((window.innerHeight - fora) / alturaLinha)); };
  function paginar(linhas, porPag, nav, aoMudar) {
    var pg = 0, n = Math.max(1, Math.ceil(linhas.length / porPag));
    function mostra() {
      pg = Math.max(0, Math.min(pg, n - 1));
      linhas.forEach(function (tr, i) { tr.hidden = Math.floor(i / porPag) !== pg; });
      if (nav) { nav.innerHTML = n > 1 ? '<button type="button" class="sv-seta" data-p="-1" aria-label="Página anterior"' + (pg === 0 ? ' disabled' : '') + '>‹</button><span aria-live="polite">' + (pg + 1) + '/' + n + '</span><button type="button" class="sv-seta" data-p="1" aria-label="Próxima página"' + (pg >= n - 1 ? ' disabled' : '') + '>›</button>' : '';
        nav.querySelectorAll('[data-p]').forEach(function (b) { b.onclick = function () { pg += +b.dataset.p; mostra(); }; }); }
      if (aoMudar) aoMudar();
    }
    mostra();
  }
  var num = function (v) { return Math.round((+String(v).replace(',', '.') || 0) * 100); };

  /* ----- Pacotes: preço do pacote, o que ele liga sozinho no portal e o que oferece como extra no carrinho ----- */
  async function pacotes(view, ctx) {
    var esc = ctx.esc;
    var res = await Promise.all([ctx.q(ctx.sb.from('store_products').select('*').order('sort')), ctx.q(ctx.sb.from('store_package_items').select('*'))]);
    var todos = vivos(res[0]), prods = todos.filter(function (p) { return p.kind !== 'package'; }), itens = res[1] || [], pk = todos.filter(ehPacote);
    var PKG = pk.map(function (p) { return [p.code, NOMES[p.code] || nome(p.code)]; });
    var modo = function (pc, c) { var i = itens.filter(function (x) { return x.package_code === pc && x.product_code === c; })[0]; return i ? i.mode : ''; };
    view.innerHTML = CAB('<div class="ad-pk-cab"><div class="ad-pg" id="ad-pk-nav"></div><button class="btn btn--gold" id="ad-pk-new" type="button"><svg class="icon" aria-hidden="true"><use href="#i-plus"/></svg> Criar novo pacote</button></div>') + ABAS('pacotes') + '<div id="ad-m" hidden></div>' +
      '<div class="ad-pacotes ad-fit">' + PKG.map(function (k) {
        var p = pk.filter(function (x) { return x.code === k[0]; })[0] || {}, ess = k[0] === 'pkg_essencial';
        return '<section class="portal-card" data-pacote="' + k[0] + '"><h2 class="sr-only">' + esc(k[1]) + '</h2><div class="ad-pk-top">' +
          '<form class="ad-pk-preco" data-preco="' + k[0] + '" novalidate><label class="ad-pk-nome">Nome do pacote <input type="text" name="n" maxlength="80" value="' + esc(k[1]) + '" autocomplete="off" title="Escreva em português: o inglês e o espanhol são traduzidos sozinhos ao salvar"></label>' +
          '<input type="hidden" name="ne" value="' + esc(nomeEm(p, 'en')) + '"><input type="hidden" name="nes" value="' + esc(nomeEm(p, 'es')) + '">' +
          '<label class="ad-pk-q">Abertura (US$) <input type="number" min="0" step="0.01" name="s" value="' + ((p.setup_cents || 0) / 100).toFixed(2) + '"></label><label>Mensal (US$) <input type="number" min="0" step="0.01" name="m" value="' + ((p.price_cents || 0) / 100).toFixed(2) + '"></label><button class="btn btn--ghost btn--sm" type="submit">Salvar</button></form></div>' +
          '<div class="table-wrap"><table class="data ad-compacta"><thead><tr><th>Serviço</th><th>Incluído</th>' + (ess ? '<th>Extra no carrinho</th>' : '') + '</tr></thead><tbody>' + prods.map(function (a) {
            var md = modo(k[0], a.code), anual = a.interval === 'year', esc0 = a.status === 'hidden';
            return '<tr><td><strong>' + esc(nome(a.code)) + '</strong><span class="sub">' + money(a.price_cents) + ' ' + esc(INT[a.interval] || a.interval) + (a.status !== 'active' ? ' · ' + (esc0 ? 'escondido' : 'em breve') : '') + '</span></td>' +
              '<td><input type="checkbox" data-inc="' + a.code + '"' + (md === 'included' ? ' checked' : '') + ' aria-label="' + esc(nome(a.code)) + ': incluído"></td>' +
              (ess ? '<td>' + (anual || esc0 ? '<span class="portal-muted" style="font-size:.8rem" title="' + (anual ? 'A cobrança é anual e o pacote é mensal' : 'Está escondido') + '">Não dá</span>' : '<input type="checkbox" data-ext="' + a.code + '"' + (md === 'extra' ? ' checked' : '') + (md === 'included' ? ' disabled' : '') + ' aria-label="' + esc(nome(a.code)) + ': extra no carrinho">') + '</td>' : '') + '</tr>'; }).join('') +
          '</tbody></table></div><div class="ad-pk-pe"><span class="portal-muted" style="font-size:.85rem">' + (p.status === 'active' ? 'À venda' : p.status === 'link' ? 'Só por link' : p.status === 'hidden' ? 'Oculto' : 'Em breve') + '</span><div class="ad-pg" data-pg></div><button class="btn btn--navy btn--sm" type="button" data-salvar="' + k[0] + '">Salvar a lista</button></div></section>'; }).join('') + '</div>' +
      '<p class="portal-muted ad-nota">Incluído = ligado sozinho no portal quando o cliente compra. Vale para as compras novas. O texto "o que inclui" do cartão no site é escrito à mão. Web Meeting e Live Webinar são liberados sozinhos depois do pagamento; o WhatsApp Manager ainda precisa ser liberado na ficha do cliente.</p>';
    var porPag = cabe(42, 570, 3);
    if (aviso) { msg(view.querySelector('#ad-m'), aviso[0], aviso[1]); aviso = null; }
    view.querySelector('#ad-pk-new').onclick = function () { novoPacote(ctx, todos); };
    // no computador cabem dois pacotes lado a lado: com mais de dois, os outros ficam nas flechas do topo
    if (window.innerWidth >= 1100 && PKG.length > 2) paginar([].slice.call(view.querySelectorAll('[data-pacote]')), 2, view.querySelector('#ad-pk-nav'));
    view.querySelectorAll('[data-pacote]').forEach(function (sec) {
      // as caixas de todas as páginas continuam no formulário: a página só esconde as linhas
      paginar([].slice.call(sec.querySelectorAll('tbody tr')), porPag, sec.querySelector('[data-pg]'));
      // um serviço incluído não pode ser também extra
      sec.querySelectorAll('[data-inc]').forEach(function (c) { c.onchange = function () { var e = sec.querySelector('[data-ext="' + c.dataset.inc + '"]'); if (e) { e.disabled = c.checked; if (c.checked) e.checked = false; } }; });
      sec.querySelector('[data-preco]').onsubmit = async function (ev) {
        ev.preventDefault();
        var f = this, code = f.dataset.preco, m = view.querySelector('#ad-m'), p = pk.filter(function (x) { return x.code === code; })[0] || {}, u = { setup_cents: num(f.s.value), price_cents: num(f.m.value), updated_at: new Date().toISOString() };
        var limpa = function (v) { return v.replace(/\s+/g, ' ').trim(); }, en = limpa(f.ne.value), es = limpa(f.nes.value);
        var antigo = nome(code), novoNome = limpa(f.n.value), mudouNome = novoNome !== antigo || en !== nomeEm(p, 'en') || es !== nomeEm(p, 'es'), mudouPreco = u.setup_cents !== p.setup_cents || u.price_cents !== p.price_cents;
        if (novoNome.length < 2) return msg(m, 'Escreva o nome do pacote em português.', 'error');
        if ((en && en.length < 2) || (es && es.length < 2)) return msg(m, 'O nome em inglês ou em espanhol está curto demais.', 'error');
        if (mudouNome && todos.some(function (x) { return x.kind === 'package' && x.code !== code && nome(x.code).toLowerCase() === novoNome.toLowerCase(); })) return msg(m, 'Já existe um pacote com este nome.', 'error');
        if (!u.price_cents) return msg(m, 'Preencha a mensalidade do pacote.', 'error');
        if (!mudouNome && !mudouPreco) return msg(m, 'Nada mudou.', 'info');
        // o português mudou: a IA traduz o que você não escreveu à mão (campo em branco ou ainda com a tradução antiga)
        var bt0 = f.querySelector('button'), semTrad = false;
        if (novoNome !== antigo) {
          var pedeEn = !en || en === nomeEm(p, 'en'), pedeEs = !es || es === nomeEm(p, 'es');
          if (pedeEn || pedeEs) {
            bt0.disabled = true; bt0.textContent = 'Traduzindo…';
            var tr0 = await traduz(ctx, novoNome);
            bt0.disabled = false; bt0.textContent = 'Salvar';
            if (tr0) { if (pedeEn) { en = tr0.en; f.ne.value = en; } if (pedeEs) { es = tr0.es; f.nes.value = es; } }
            else { semTrad = true; if (pedeEn) { en = ''; f.ne.value = ''; } if (pedeEs) { es = ''; f.nes.value = ''; } }
          }
        }
        if (mudouNome) { u.name = novoNome; u.name_en = en || null; u.name_es = es || null; }
        if (p.status === 'active' && !window.confirm(antigo + ':' + (mudouNome ? ' mudar o nome para "' + novoNome + '"' + (en || es ? ' (' + [en, es].filter(Boolean).join(' / ') + ')' : '') : '') + (mudouNome && mudouPreco ? ' e' : '') + (mudouPreco ? ' mudar para ' + money(u.setup_cents) + ' de abertura + ' + money(u.price_cents) + ' por mês' : '') + '?\n\nO pacote está à venda: a mudança aparece no site na hora' + (mudouPreco ? ' e o preço novo vale para as compras novas.' : '.'))) return;
        var r = await ctx.sb.from('store_products').update(u).eq('code', code);
        if (r.error) return msg(m, r.error.message, 'error');
        p.setup_cents = u.setup_cents; p.price_cents = u.price_cents;
        if (mudouNome) { p.name = novoNome; p.name_en = en || null; p.name_es = es || null; NOMEDB[code] = novoNome; sec.querySelector('h2').textContent = novoNome; }
        msg(m, novoNome + ':' + (mudouNome ? ' nome salvo' + (en || es ? ' (' + [en, es].filter(Boolean).join(' / ') + ').' : '.') + (semTrad ? ' A IA não conseguiu traduzir agora: o inglês e o espanhol mostram o nome em português. Para tentar de novo, mude o nome e salve outra vez.' : en && es ? '' : ' Sem ' + (!en && !es ? 'inglês e espanhol' : !en ? 'inglês' : 'espanhol') + ', esse idioma mostra o nome em português.') : '') + (mudouPreco ? ' preço salvo. O site já mostra ' + money(u.setup_cents) + ' + ' + money(u.price_cents) + '/mês.' : ''), 'ok');
      };
      sec.querySelector('[data-salvar]').onclick = async function () {
        var b = this, code = sec.dataset.pacote, m = view.querySelector('#ad-m'), linhas = [];
        sec.querySelectorAll('[data-inc]').forEach(function (c) { if (c.checked) linhas.push({ package_code: code, product_code: c.dataset.inc, mode: 'included' }); });
        sec.querySelectorAll('[data-ext]').forEach(function (c) { if (c.checked && !c.disabled) linhas.push({ package_code: code, product_code: c.dataset.ext, mode: 'extra' }); });
        if (!linhas.some(function (l) { return l.mode === 'included'; })) return msg(m, 'Marque pelo menos um serviço como incluído.', 'error');
        if (!window.confirm('Salvar a lista deste pacote?\n\nAs próximas compras passam a ligar no portal exatamente os serviços marcados como incluídos.')) return;
        b.disabled = true;
        var up = await ctx.sb.from('store_package_items').upsert(linhas.map(function (l) { return Object.assign({ updated_at: new Date().toISOString() }, l); }), { onConflict: 'package_code,product_code' });
        var manter = linhas.map(function (l) { return l.product_code; });
        var del = up.error ? up : await ctx.sb.from('store_package_items').delete().eq('package_code', code).not('product_code', 'in', '(' + manter.join(',') + ')');
        b.disabled = false;
        if (up.error || del.error) return msg(m, (up.error || del.error).message, 'error');
        msg(m, 'Lista salva: ' + linhas.filter(function (l) { return l.mode === 'included'; }).length + ' incluído(s)' + (code === 'pkg_essencial' ? ' e ' + linhas.filter(function (l) { return l.mode === 'extra'; }).length + ' extra(s) no carrinho' : '') + '. Vale para as compras novas.', 'ok');
      };
    });
  }

  /* ----- Serviços no site (abre primeiro), Criações e Configuração: uma aba para cada, para a tela não rolar ----- */
  async function lista(view, ctx) {
    var esc = ctx.esc, aba = param('aba') === 'criacoes' ? 'criacoes' : param('aba') === 'config' ? 'config' : 'servicos';
    var chave = function (p, col) { var on = (p[col] || p.status) === 'active'; return '<label class="ad-chave"><input type="checkbox" role="switch" data-venda="' + p.code + '" data-col="' + col + '"' + (on ? ' checked' : '') + ' aria-label="' + esc(nome(p.code)) + (col === 'status' ? ': no site' : ': no portal') + '"> <span>' + (on ? 'À venda' : 'Em breve') + '</span></label>'; };
    var criar = '<button class="btn btn--gold" id="ad-new" type="button"><svg class="icon" aria-hidden="true"><use href="#i-plus"/></svg> Criar add-on</button>';

    if (aba === 'servicos') {
      var rs = await Promise.all([ctx.q(ctx.sb.from('store_products').select('*').order('sort')), ctx.sb.rpc('addon_usage_counts')]);
      var usos = {}; ((rs[1] && rs[1].data) || []).forEach(function (u) { usos[u.product_code] = u.clientes; });
      // primeiro os serviços; os pacotes ficam nas últimas linhas
      var ehPk = ehPacote, todos = vivos(rs[0]);
      var prods = todos.filter(function (p) { return p.kind !== 'package'; }).concat(todos.filter(ehPk));
      view.innerHTML = CAB(criar) + ABAS('servicos') + '<div id="ad-m" hidden></div>' +
        '<section class="portal-card ad-fit" id="ad-loja"><p class="portal-muted ad-nota" style="margin-top:0">Preço e chaves de cada serviço. <strong>No site</strong> e <strong>No portal</strong>: ligada, fica À venda (cobrança de verdade); desligada, fica Em breve. O preço novo vale para as compras novas. Os pacotes ficam nas últimas linhas e só têm a chave do site: pacote de abertura não se compra pelo portal. <strong>Só por link</strong>: o pacote fica fora do site e só compra quem abrir o endereço do carrinho. <strong>Ocultar</strong> tira o pacote do site por enquanto; <strong>Deletar</strong> é de vez. O custo wholesale do Registered Agent e do Business Address fica em <a href="#/regagent?aba=servicos">Registered Agent › Serviços</a>.</p>' +
        '<div class="table-wrap"><table class="data ad-compacta"><thead><tr><th>Serviço</th><th>Cobrança</th><th class="num">Preço (US$)</th><th class="num">Preço de cliente (US$)</th><th>No site</th><th>No portal / link</th><th class="num">Clientes</th><th><span class="sr-only">Salvar</span></th></tr></thead><tbody>' +
        prods.map(function (p) { var s = SIT[p.status] || [p.status, ''], n = esc(nome(p.code));
          var oculto = p.status === 'hidden';
          if (ehPk(p)) return '<tr data-linha="' + p.code + '" class="ad-linha-pk"><td><strong>' + n + '</strong></td>' +
            '<td class="num" colspan="2"><label class="ad-duplo">Abertura <input type="number" min="0" step="0.01" data-setup="' + p.code + '" value="' + ((p.setup_cents || 0) / 100).toFixed(2) + '"></label><label class="ad-duplo">Mensal <input type="number" min="0" step="0.01" data-preco="' + p.code + '" value="' + (p.price_cents / 100).toFixed(2) + '"></label></td>' +
            '<td class="num">—</td><td>' + (oculto ? '<span class="pill pill--draft">Oculto</span>' : p.status === 'link' ? '<button class="btn btn--ghost btn--xs" type="button" data-copia="' + p.code + '">Copiar link</button>' : chave(p, 'status')) + '</td><td>' + (oculto ? '—' : '<button class="btn btn--ghost btn--xs" type="button" data-link="' + p.code + '" aria-pressed="' + (p.status === 'link') + '">' + (p.status === 'link' ? 'Desligar link' : 'Só por link') + '</button>') + '</td><td class="num">' + (usos[p.code] || 0) + '</td>' +
            '<td><span class="ad-pk-bts"><button class="btn btn--navy btn--xs" type="button" data-salva="' + p.code + '">Salvar</button>' +
            '<button class="btn btn--ghost btn--xs" type="button" data-oculta="' + p.code + '">' + (oculto ? 'Mostrar' : 'Ocultar') + '</button>' +
            '<button class="btn btn--ghost btn--xs ad-del" type="button" data-deleta="' + p.code + '">Deletar</button></span></td></tr>';
          return '<tr data-linha="' + p.code + '"><td><strong>' + n + '</strong></td>' +
            '<td><select data-int="' + p.code + '" aria-label="' + n + ': cobrança">' + Object.keys(INT).map(function (k) { return '<option value="' + k + '"' + (p.interval === k ? ' selected' : '') + '>' + INT[k] + '</option>'; }).join('') + '</select></td>' +
            '<td class="num"><input type="number" min="0" step="0.01" data-preco="' + p.code + '" value="' + (p.price_cents / 100).toFixed(2) + '" aria-label="' + n + ': preço"></td>' +
            '<td class="num"><input type="number" min="0" step="0.01" data-membro="' + p.code + '" value="' + (p.member_cents != null ? (p.member_cents / 100).toFixed(2) : '') + '" placeholder="—" aria-label="' + n + ': preço de cliente"></td>' +
            '<td>' + (p.status === 'hidden' ? '<span class="pill ' + s[1] + '">' + esc(s[0]) + '</span>' : chave(p, 'status')) + '</td><td>' + (p.status === 'hidden' ? '—' : chave(p, 'portal_status')) + '</td><td class="num">' + (usos[p.code] || 0) + '</td>' +
            '<td><button class="btn btn--navy btn--xs" type="button" data-salva="' + p.code + '">Salvar</button></td></tr>'; }).join('') +
        '</tbody></table></div><div class="ad-pg" id="ad-loja-pg"></div></section>';
      paginar([].slice.call(view.querySelectorAll('#ad-loja tbody tr')), cabe(52, 520, 4), view.querySelector('#ad-loja-pg'));
      if (aviso && !aviso[2]) { msg(view.querySelector('#ad-m'), aviso[0], aviso[1]); aviso = null; }
      // Ocultar tira o pacote do site e da loja por enquanto (Mostrar devolve como Em breve); Deletar é de vez
      view.querySelectorAll('[data-oculta]').forEach(function (b) { b.onclick = async function () {
        var code = b.dataset.oculta, p = prods.filter(function (x) { return x.code === code; })[0], oculto = p.status === 'hidden', m = view.querySelector('#ad-m');
        if (!oculto && (p.status === 'active' || p.status === 'link') && !window.confirm(nome(code) + ': ocultar?\n\nO pacote sai do site e da loja agora. Quem já comprou continua com tudo. Para voltar, clique em Mostrar.')) return;
        b.disabled = true;
        var r = await ctx.sb.from('store_products').update({ status: oculto ? 'coming_soon' : 'hidden', updated_at: new Date().toISOString() }).eq('code', code);
        if (r.error) { b.disabled = false; return msg(m, r.error.message, 'error'); }
        aviso = [nome(code) + (oculto ? ': voltou para a lista, como Em breve. Para vender, ligue a chave No site.' : ': oculto. Saiu do site e da loja; continua aqui, com o botão Mostrar.'), 'ok']; ctx.route();
      }; });
      // Só por link: fora do site, comprável pelo endereço direto do carrinho; a tela mostra o endereço para copiar
      var mostraLink = function (code, antes) {
        var m = view.querySelector('#ad-m'), url = enderecoDe(code); m.hidden = false; m.className = 'portal-alert portal-alert--ok ad-link';
        m.innerHTML = '<span>' + esc((antes || '') + nome(code) + ': só por link.') + '</span> <input type="text" readonly id="ad-link-url" aria-label="Endereço do carrinho" value="' + esc(url) + '"> <button class="btn btn--navy btn--xs" type="button" id="ad-link-cp">Copiar</button>';
        var i = m.querySelector('#ad-link-url'), bt = m.querySelector('#ad-link-cp'); i.onfocus = function () { i.select(); };
        bt.onclick = async function () { try { await navigator.clipboard.writeText(url); } catch (e) { i.select(); try { document.execCommand('copy'); } catch (e2) { /* fica selecionado */ } } bt.textContent = 'Copiado'; };
      };
      if (aviso && aviso[2]) { mostraLink(aviso[2]); aviso = null; }
      view.querySelectorAll('[data-copia]').forEach(function (b) { b.onclick = function () { mostraLink(b.dataset.copia); view.querySelector('#ad-link-cp').click(); }; });
      view.querySelectorAll('[data-link]').forEach(function (b) { b.onclick = async function () {
        var code = b.dataset.link, p = prods.filter(function (x) { return x.code === code; })[0], ligado = p.status === 'link', m = view.querySelector('#ad-m');
        if (!ligado && !p.price_cents) return msg(m, 'Preencha a mensalidade do pacote e salve antes.', 'error');
        if (!ligado && !window.confirm(nome(code) + ': vender só por link?\n\nO pacote ' + (p.status === 'active' ? 'sai do site' : 'continua fora do site') + ', mas quem abrir o endereço do carrinho compra de verdade, com cobrança no cartão: ' + money(p.setup_cents || 0) + ' de abertura + ' + money(p.price_cents) + ' por mês.')) return;
        b.disabled = true;
        var r = await ctx.sb.from('store_products').update({ status: ligado ? 'coming_soon' : 'link', updated_at: new Date().toISOString() }).eq('code', code);
        if (r.error) { b.disabled = false; return msg(m, ctx.errText ? ctx.errText(r.error) : r.error.message, 'error'); }
        aviso = ligado ? [nome(code) + ': link desligado. O endereço do carrinho parou de vender; o pacote ficou como Em breve.', 'ok'] : ['', 'ok', code]; ctx.route();
      }; });
      view.querySelectorAll('[data-deleta]').forEach(function (b) { b.onclick = async function () {
        var code = b.dataset.deleta, m = view.querySelector('#ad-m'), n = usos[code] || 0;
        if (!window.confirm('Deletar ' + nome(code) + ' de vez?\n\nO pacote sai do site, da loja e desta tela, e não dá para trazer de volta por aqui.' + (n ? '\n\n' + n + ' cliente(s) têm este pacote: eles continuam com tudo o que compraram.' : '') + '\n\nAs compras já feitas continuam guardadas.')) return;
        b.disabled = true;
        var r = await ctx.sb.from('store_products').update({ deleted_at: new Date().toISOString(), status: 'hidden', portal_status: 'hidden', updated_at: new Date().toISOString() }).eq('code', code);
        if (r.error) { b.disabled = false; return msg(m, r.error.message, 'error'); }
        aviso = [nome(code) + ': deletado. As compras já feitas continuam guardadas.', 'ok']; ctx.route();
      }; });
      view.querySelectorAll('[data-salva]').forEach(function (b) { b.onclick = async function () {
        var code = b.dataset.salva, m = view.querySelector('#ad-m'), p = prods.filter(function (x) { return x.code === code; })[0], tr = view.querySelector('[data-linha="' + code + '"]');
        if (ehPk(p)) {
          var up = { setup_cents: num(tr.querySelector('[data-setup]').value), price_cents: num(tr.querySelector('[data-preco]').value), updated_at: new Date().toISOString() };
          if (!up.price_cents) return msg(m, 'Preencha a mensalidade do pacote.', 'error');
          if (up.setup_cents === p.setup_cents && up.price_cents === p.price_cents) return msg(m, nome(code) + ': nada mudou.', 'info');
          if (p.status === 'active' && !window.confirm(nome(code) + ': mudar para ' + money(up.setup_cents) + ' de abertura + ' + money(up.price_cents) + ' por mês?\n\nO pacote está à venda: o preço novo aparece no site na hora e vale para as compras novas.')) return;
          b.disabled = true; var rp = await ctx.sb.from('store_products').update(up).eq('code', code); b.disabled = false;
          if (rp.error) return msg(m, rp.error.message, 'error');
          Object.assign(p, up); return msg(m, nome(code) + ': preço salvo. O site já mostra ' + money(up.setup_cents) + ' + ' + money(up.price_cents) + '/mês.', 'ok');
        }
        var mv = tr.querySelector('[data-membro]').value.trim(), u = { price_cents: num(tr.querySelector('[data-preco]').value), member_cents: mv === '' ? null : num(mv), interval: tr.querySelector('[data-int]').value, updated_at: new Date().toISOString() };
        if (u.member_cents != null && u.member_cents > u.price_cents) return msg(m, 'O preço de cliente não pode ser maior que o preço.', 'error');
        if (u.price_cents === p.price_cents && u.member_cents === (p.member_cents == null ? null : p.member_cents) && u.interval === p.interval) return msg(m, nome(code) + ': nada mudou.', 'info');
        var vende = p.status === 'active' || p.portal_status === 'active';
        if (vende && !window.confirm(nome(code) + ': mudar o preço para ' + money(u.price_cents) + ' (' + INT[u.interval] + ')?\n\nO serviço está à venda: o preço novo aparece na hora e vale para as compras novas.')) return;
        b.disabled = true; var r = await ctx.sb.from('store_products').update(u).eq('code', code); b.disabled = false;
        if (r.error) return msg(m, r.error.message, 'error');
        Object.assign(p, u); msg(m, nome(code) + ': preço salvo (' + money(u.price_cents) + ', ' + INT[u.interval] + '). O site e o portal já mostram o valor novo.', 'ok');
      }; });
      // chaves de venda: "No site" grava status; "No portal" grava portal_status. Ligada = À venda; desligada = Em breve
      view.querySelectorAll('[data-venda]').forEach(function (c) { c.onchange = async function () {
        var on = c.checked, code = c.dataset.venda, col = c.dataset.col, onde = col === 'status' ? 'no site' : 'no portal do cliente', m = view.querySelector('#ad-m');
        if (on && !window.confirm(nome(code) + ': colocar À venda ' + onde + '?\n\nA compra passa a ser de verdade, com cobrança no cartão do cliente.')) { c.checked = false; return; }
        c.disabled = true;
        var u = { updated_at: new Date().toISOString() }; u[col] = on ? 'active' : 'coming_soon';
        var r = await ctx.sb.from('store_products').update(u).eq('code', code);
        c.disabled = false;
        if (r.error) { c.checked = !on; return msg(m, ctx.errText ? ctx.errText(r.error) : r.error.message, 'error'); }
        var pp = prods.filter(function (x) { return x.code === code; })[0]; if (pp) pp[col] = u[col];
        c.parentNode.querySelector('span').textContent = on ? 'À venda' : 'Em breve';
        msg(m, nome(code) + (on ? ': à venda ' + onde + '.' : ': em breve ' + onde + '. Quem já tem o serviço continua usando.'), 'ok');
      }; });
      view.querySelector('#ad-new').onclick = function () { novo(ctx); };
      return;
    }

    if (aba === 'criacoes') {
      var builds = await ctx.q(ctx.sb.from('addon_builds').select('id, title, kind, status, cost_usd, updated_at, product_code').order('updated_at', { ascending: false }).limit(50));
      view.innerHTML = CAB(criar) + ABAS('criacoes') + '<div id="ad-m" hidden></div>' + '<section class="portal-card ad-fit"><h2 class="portal-h2">Criações</h2>' + (builds.length ? '<div class="table-wrap"><table class="data" id="ad-cri"><thead><tr><th>Pedido</th><th>Tipo</th><th>Situação</th><th class="num">Custo</th><th>Atualizado</th></tr></thead><tbody>' + builds.map(function (b) {
        return '<tr class="row-link" data-href="#/addons?id=' + b.id + '"><td><a href="#/addons?id=' + b.id + '"><strong>' + esc(b.title) + '</strong></a></td><td>' + esc(KIND[b.kind] || b.kind) + '</td><td>' + pill(esc, b.status) + '</td><td class="num">' + usd(b.cost_usd) + '</td><td>' + esc(ctx.fmtDT(b.updated_at)) + '</td></tr>';
      }).join('') + '</tbody></table></div><div class="ad-pg" id="ad-cri-pg"></div>' : '<p class="portal-muted">Nenhuma criação ainda. Clique em "Criar add-on" e descreva o que você quer.</p>') + '</section>';
      if (view.querySelector('#ad-cri')) paginar([].slice.call(view.querySelectorAll('#ad-cri tbody tr')), cabe(50, 470, 4), view.querySelector('#ad-cri-pg'));
      view.querySelectorAll('tr[data-href]').forEach(function (tr) { tr.onclick = function (e) { if (e.target.tagName !== 'A') ERoute.go(tr.dataset.href); }; });
      view.querySelector('#ad-new').onclick = function () { novo(ctx); };
      return;
    }

    var st = await call(ctx, { action: 'status' }).catch(function (e) { return { erro: e.message }; });
    var faltam = st.falta || [], bloqueio = !st.erro && (!st.ai || !st.github || !st.hook);
    view.innerHTML = CAB() + ABAS('config') + '<div id="ad-m" hidden></div><p class="portal-muted ad-nota">Criar add-ons, mudanças pequenas e correções com IA: criar, gerar, testar e publicar. Nada vai para o site sem a sua aprovação.</p>' + (st.erro ? '<div class="portal-alert portal-alert--error">Não foi possível ler a configuração: ' + esc(st.erro) + '</div>' :
        '<section class="portal-card ad-cfg"><div class="ad-cfg__top"><div><h2 class="portal-h2" style="margin:0">Configuração</h2><p class="portal-muted" style="margin:.25rem 0 0">' +
          [['IA (Hub AI)', st.ai], ['GitHub', st.github], ['Chave do gancho', st.hook], ['Workflows', st.workflow]].map(function (x) { return '<span class="ad-ok ' + (x[1] ? 'is-on' : 'is-off') + '">' + (x[1] ? '✓ ' : '✗ ') + x[0] + '</span>'; }).join('') + '</p></div>' +
          '<div class="ad-gasto"><span>Custo da IA no mês</span><strong>' + usd(st.gasto_mes) + '</strong><small>de ' + usd(st.limites.mes) + ' (' + st.situacao.pct + '%)</small><div class="tel-barra' + (st.situacao.bloqueado ? ' cheio' : st.situacao.alerta ? ' alerta' : '') + '"><i style="width:' + Math.min(100, st.situacao.pct) + '%"></i></div></div></div>' +
          (faltam.length ? '<details class="ad-falta"' + (bloqueio ? ' open' : '') + '><summary>O que falta configurar (' + faltam.length + ')</summary><ol>' + faltam.map(function (f) { return '<li>' + esc(f) + '</li>'; }).join('') + '</ol><p class="portal-muted">Chaves e tokens você mesmo digita no Supabase ou no GitHub; nunca no chat.</p></details>' : '') +
          '<form class="ad-lim" id="ad-lim"><label>Limite por tarefa (US$) <input type="number" min="1" max="500" step="1" name="t" value="' + st.limites.tarefa + '"></label><label>Limite por mês (US$) <input type="number" min="5" max="5000" step="1" name="m" value="' + st.limites.mes + '"></label><button class="btn btn--ghost btn--sm" type="submit">Salvar limites</button></form></section>');
    var lim = view.querySelector('#ad-lim');
    if (lim) lim.onsubmit = async function (ev) {
      ev.preventDefault();
      try { await call(ctx, { action: 'limits_save', task_cap: +lim.t.value, monthly_cap: +lim.m.value }); msg(view.querySelector('#ad-m'), 'Limites salvos.', 'ok'); }
      catch (e) { msg(view.querySelector('#ad-m'), errMsg(e), 'error'); }
    };
  }

  /* Novo pacote: nome, abertura, mensalidade e os serviços incluídos. Nasce como Em breve; a chave No site põe à venda. */
  function novoPacote(ctx, todos) {
    var esc = ctx.esc, svs = todos.filter(function (p) { return p.kind !== 'package' && p.status !== 'hidden'; });
    ctx.openOverlay('<h2 id="pkn-t">Criar novo pacote</h2><form id="pkn-f" class="portal-form" novalidate>' +
      '<div class="field"><label for="pkn-n">Nome do pacote</label><input id="pkn-n" name="n" required minlength="2" maxlength="80" placeholder="Ex.: Pacote Premium" autocomplete="off"><input type="hidden" name="ne" value=""><input type="hidden" name="nes" value=""></div>' +
      '<div class="ad-pkn-precos"><div class="field"><label for="pkn-s">Abertura (US$)</label><input id="pkn-s" name="s" type="number" min="0" step="0.01" required></div>' +
      '<div class="field"><label for="pkn-m">Mensalidade (US$)</label><input id="pkn-m" name="m" type="number" min="0" step="0.01" required></div></div>' +
      '<fieldset class="ad-pkn-svs"><legend>Serviços incluídos</legend>' + svs.map(function (p) { return '<label><input type="checkbox" name="i" value="' + p.code + '"> ' + esc(nome(p.code)) + '</label>'; }).join('') + '</fieldset>' +
      '<p class="portal-muted" style="font-size:.85rem">O pacote nasce como Em breve, fora do site. Para vender, ligue a chave No site. Escreva o nome em português: o inglês e o espanhol são traduzidos sozinhos ao criar. O cartão no site lista a abertura da LLC, o EIN e os serviços marcados.</p>' +
      '<div id="pkn-m2" hidden></div><div class="portal-btn-row"><button class="btn btn--gold" type="submit">Criar pacote</button><button class="btn btn--ghost" type="button" id="pkn-c">Cancelar</button></div></form>', true);
    var f = document.getElementById('pkn-f'), m = document.getElementById('pkn-m2');
    document.getElementById('pkn-c').onclick = ctx.closeOverlay;
    f.onsubmit = async function (ev) {
      ev.preventDefault();
      var n = f.n.value.replace(/\s+/g, ' ').trim(), inc = [].slice.call(f.querySelectorAll('[name=i]:checked')).map(function (c) { return c.value; });
      var en = f.ne.value.replace(/\s+/g, ' ').trim(), es = f.nes.value.replace(/\s+/g, ' ').trim();
      if (n.length < 2) return msg(m, 'Escreva o nome do pacote.', 'error');
      if ((en && en.length < 2) || (es && es.length < 2)) return msg(m, 'O nome em inglês ou em espanhol está curto demais.', 'error');
      if (todos.some(function (p) { return p.kind === 'package' && nome(p.code).toLowerCase() === n.toLowerCase(); })) return msg(m, 'Já existe um pacote com este nome.', 'error');
      if (f.s.value === '' || !num(f.m.value)) return msg(m, 'Preencha a abertura e a mensalidade.', 'error');
      if (!inc.length) return msg(m, 'Marque pelo menos um serviço incluído.', 'error');
      // código interno: só letras minúsculas e sublinhado
      var slug = n.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 24), rnd = '';
      for (var k = 0; k < 4; k++) rnd += 'abcdefghijklmnopqrstuvwxyz'.charAt(Math.floor(Math.random() * 26));
      var code = 'pkg_' + (slug ? slug + '_' : '') + rnd, bt = f.querySelector('[type=submit]');
      var ordem = Math.min(9, Math.max.apply(null, [3].concat(todos.filter(function (p) { return p.kind === 'package'; }).map(function (p) { return p.sort || 0; }))) + 1);
      bt.disabled = true;
      var semTrad = false;
      if (!en || !es) { bt.textContent = 'Traduzindo…'; var tr0 = await traduz(ctx, n); bt.textContent = 'Criar pacote'; if (tr0) { en = en || tr0.en; es = es || tr0.es; } else semTrad = true; }
      var r = await ctx.sb.from('store_products').insert({ code: code, name: n, name_en: en || null, name_es: es || null, kind: 'package', category: 'empresa', interval: 'month', price_cents: num(f.m.value), setup_cents: num(f.s.value), status: 'coming_soon', portal_status: 'hidden', sort: ordem });
      if (r.error) { bt.disabled = false; return msg(m, r.error.message, 'error'); }
      var ri = await ctx.sb.from('store_package_items').insert(inc.map(function (c) { return { package_code: code, product_code: c, mode: 'included' }; }));
      if (ri.error) { await ctx.sb.from('store_products').delete().eq('code', code); bt.disabled = false; return msg(m, ri.error.message, 'error'); }
      NOMEDB[code] = n;
      aviso = [n + ': pacote criado' + (en || es ? ' (' + [en, es].filter(Boolean).join(' / ') + ')' : '') + ', como Em breve.' + (semTrad ? ' A IA não conseguiu traduzir o nome agora: o inglês e o espanhol mostram o nome em português. Para tentar de novo, mude o nome do pacote e salve.' : '') + ' Para vender, ligue a chave No site em Serviços no site (últimas linhas da tabela). A lista de serviços se muda aqui na aba Pacotes.', 'ok'];
      ctx.closeOverlay(); ctx.route();
    };
  }

  function novo(ctx) {
    var esc = ctx.esc, ov = ctx.openOverlay('<h2 id="adn-t">Criar com IA</h2>' +
      '<form id="adn-f" class="portal-form"><fieldset class="ad-tipos"><legend>O que você quer?</legend>' + Object.keys(KIND).map(function (k, i) {
        return '<label class="ad-tipo"><input type="radio" name="k" value="' + k + '"' + (i === 0 ? ' checked' : '') + '><span>' + esc(KIND[k]) + '</span></label>'; }).join('') + '</fieldset>' +
      '<div class="field"><label for="adn-x">Descreva com as suas palavras</label><textarea id="adn-x" name="x" rows="6" required minlength="5" maxlength="6000" placeholder="Ex.: um add-on de cartão de visita digital para o cliente compartilhar o contato da empresa por link e QR code."></textarea></div>' +
      '<p class="portal-muted" style="font-size:.85rem">A IA faz perguntas e monta o plano. Nada é gerado nem publicado sem você clicar. Não escreva senhas, chaves ou dados de clientes.</p>' +
      '<div id="adn-m" hidden></div><div class="portal-btn-row"><button class="btn btn--gold" type="submit">Começar a conversa</button><button class="btn btn--ghost" type="button" id="adn-c">Cancelar</button></div></form>', true);
    var f = document.getElementById('adn-f');
    document.getElementById('adn-c').onclick = ctx.closeOverlay;
    f.onsubmit = async function (ev) {
      ev.preventDefault();
      var bt = f.querySelector('[type=submit]'); bt.disabled = true; bt.textContent = 'A IA está lendo…';
      try {
        var r = await call(ctx, { action: 'create', kind: (f.querySelector('[name=k]:checked') || {}).value, text: f.x.value });
        ctx.closeOverlay(); ERoute.go('#/addons?id=' + r.id);
      } catch (e) { bt.disabled = false; bt.textContent = 'Começar a conversa'; msg(document.getElementById('adn-m'), errMsg(e), 'error'); }
    };
    return ov;
  }

  /* ---------------- detalhe: conversa, plano, prévia, publicar, desfazer, histórico ---------------- */
  async function detalhe(view, ctx, id) {
    var esc = ctx.esc;
    var res = await Promise.all([ctx.q(ctx.sb.from('addon_builds').select('*').eq('id', id).single()), ctx.q(ctx.sb.from('addon_build_messages').select('*').eq('build_id', id).order('id')),
      ctx.q(ctx.sb.from('addon_build_events').select('*').eq('build_id', id).order('id', { ascending: false }))]);
    var b = res[0], msgs = res[1], evs = res[2], p = b.plan || {};
    var passo = { chatting: 0, failed: 1, queued: 1, building: 1, preview: 2, publishing: 3, published: 3, reverting: 3, reverted: 3, discarded: 0 }[b.status] || 0;
    var repo = 'Bntouchnetwork/endeavor-website', prUrl = b.pr_number ? 'https://github.com/' + repo + '/pull/' + b.pr_number : '';
    var sens = Array.isArray(b.sensitive) ? b.sensitive : [], files = Array.isArray(b.files) ? b.files : [];
    var aberto = ['chatting', 'preview', 'failed'].indexOf(b.status) > -1;
    view.innerHTML = '<p style="margin:0 0 .5rem"><a href="#/addons">← Add-ons</a></p><div class="console__head"><div><h1>' + esc(b.title) + '</h1><p class="portal-muted">' + esc(KIND[b.kind] || b.kind) + ' · ' + pill(esc, b.status) + ' · custo ' + usd(b.cost_usd) + '</p></div></div>' +
      '<ol class="ad-passos">' + ['Criar', 'Gerar', 'Testar', 'Publicar'].map(function (n, i) { return '<li class="' + (i < passo ? 'feito' : i === passo ? 'agora' : '') + '"' + (i === passo ? ' aria-current="step"' : '') + '><span>' + (i + 1) + '</span>' + n + '</li>'; }).join('') + '</ol>' +
      '<div id="ad-m" hidden></div><div class="ad-grid">' +
      '<section class="portal-card ad-chat"><h2 class="portal-h2">Conversa com a IA</h2><div class="ad-msgs" id="ad-msgs" aria-live="polite">' + msgs.map(function (m) {
        return '<div class="ad-msg ad-msg--' + m.role + '"><span class="ad-msg__q">' + (m.role === 'ai' ? 'IA' : m.role === 'admin' ? 'Você' : 'Sistema') + '</span><p>' + esc(m.content) + '</p></div>'; }).join('') + '</div>' +
      (aberto ? '<form id="ad-f" class="ad-compor"><label for="ad-x" class="sr-only">Mensagem para a IA</label><textarea id="ad-x" rows="3" maxlength="6000" placeholder="Responda ou peça mudanças no plano…"></textarea><button class="btn btn--navy" type="submit">Enviar</button></form>' : '') + '</section>' +
      '<div class="ad-lado"><section class="portal-card"><h2 class="portal-h2">Plano</h2>' + (p.summary ? '<p>' + esc(p.summary) + '</p>' +
        (p.tasks && p.tasks.length ? '<h3 class="ad-h3">Tarefas</h3><ul>' + p.tasks.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>' : '') +
        (p.product ? '<h3 class="ad-h3">Add-on na loja</h3><p class="portal-muted">' + esc((p.product.names && p.product.names.pt) || p.product.code) + ' · ' + esc(p.product.code) + ' · ' + esc(INT[p.product.interval] || '') + '. Entra escondido; o preço você define na Loja.</p>' : '') +
        (p.risks && p.risks.length ? '<h3 class="ad-h3">Atenção</h3><ul class="ad-risco">' + p.risks.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>' : '') +
        (!p.ready && b.status === 'chatting' ? '<p class="portal-alert portal-alert--info">A IA ainda tem perguntas. Dá para gerar assim mesmo, mas o resultado tende a sair melhor depois de responder.</p>' : '')
        : '<p class="portal-muted">O plano aparece aqui quando a IA tiver entendido o pedido.</p>') + '</section>' +
      acoes(esc, b, p, sens, files, prUrl) +
      '<section class="portal-card"><h2 class="portal-h2">Histórico</h2><ul class="ad-hist">' + evs.map(function (e) {
        return '<li><time>' + esc(ctx.fmtDT(e.created_at)) + '</time> ' + esc(e.title) + (e.actor ? ' <span class="portal-muted">· ' + esc(e.actor) + '</span>' : '') + (e.detail ? '<div class="portal-muted ad-det">' + esc(e.detail) + '</div>' : '') + '</li>'; }).join('') + '</ul></section></div></div>';
    var box = view.querySelector('#ad-msgs'); if (box) box.scrollTop = box.scrollHeight;
    var m = view.querySelector('#ad-m');
    var f = view.querySelector('#ad-f');
    if (f) {
      var x = f.querySelector('textarea');
      x.onkeydown = function (e) { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) f.requestSubmit(); };
      f.onsubmit = async function (ev) {
        ev.preventDefault(); if (!x.value.trim()) return;
        var bt = f.querySelector('button'); bt.disabled = true; bt.textContent = 'A IA está pensando…';
        box.insertAdjacentHTML('beforeend', '<div class="ad-msg ad-msg--admin"><span class="ad-msg__q">Você</span><p>' + esc(x.value) + '</p></div>');
        try { await call(ctx, { action: 'message', id: id, text: x.value }); ctx.route(); }
        catch (e) { bt.disabled = false; bt.textContent = 'Enviar'; msg(m, errMsg(e), 'error'); }
      };
    }
    function acao(sel, fn) { var el = view.querySelector(sel); if (el) el.onclick = async function () { el.disabled = true; try { await fn(el); ctx.route(); } catch (e) { el.disabled = false; msg(m, errMsg(e), 'error'); } }; }
    acao('#ad-gerar', function () { return call(ctx, { action: 'generate', id: id }); });
    acao('#ad-desc', function () { if (!confirm('Descartar? A branch de teste é apagada e nada é publicado.')) return Promise.reject(new Error('Cancelado.')); return call(ctx, { action: 'discard', id: id }); });
    acao('#ad-pub', function () {
      var c = view.querySelector('#ad-conf');
      if (!c && !confirm('Publicar no site real agora?')) return Promise.reject(new Error('Cancelado.'));
      return call(ctx, { action: 'publish', id: id, confirm: c ? c.value : '' }).then(function (r) { if (r.server_pending) alert('Publicado. Atenção: a parte do servidor ou do banco só passa a valer depois da publicação técnica.'); });
    });
    acao('#ad-undo', function () { if (!confirm('Desfazer? O site volta à versão anterior a esta publicação.')) return Promise.reject(new Error('Cancelado.')); return call(ctx, { action: 'revert', id: id }); });
    var aj = view.querySelector('#ad-aj');
    if (aj) aj.onsubmit = async function (ev) {
      ev.preventDefault(); var bt = aj.querySelector('button'); bt.disabled = true;
      try { await call(ctx, { action: 'feedback', id: id, text: aj.querySelector('textarea').value }); ctx.route(); } catch (e) { bt.disabled = false; msg(m, errMsg(e), 'error'); }
    };
    // acompanha a geração, a publicação e o desfazer sem precisar recarregar
    if (['queued', 'building', 'publishing', 'reverting'].indexOf(b.status) > -1) timer = setTimeout(function () { if (ERoute.get().indexOf('id=' + id) > -1) ctx.route(); }, 8000);
  }

  function acoes(esc, b, p, sens, files, prUrl) {
    var h = '<section class="portal-card ad-acoes"><h2 class="portal-h2">' + ({ chatting: 'Gerar', failed: 'Gerar de novo', queued: 'Gerando', building: 'Gerando', preview: 'Testar e publicar', publishing: 'Publicando', published: 'Publicado', reverting: 'Desfazendo', reverted: 'Desfeito', discarded: 'Descartado' }[b.status] || '') + '</h2>';
    if (b.error && ['chatting', 'failed', 'preview', 'published'].indexOf(b.status) > -1) h += '<p class="portal-alert portal-alert--error">' + esc(b.error) + (b.run_url ? ' <a href="' + esc(b.run_url) + '" target="_blank" rel="noopener">Ver o log</a>' : '') + '</p>';
    if (b.status === 'chatting' || b.status === 'failed') {
      h += '<p class="portal-muted">A IA escreve o código numa branch de teste (' + esc(b.branch || 'addon/…') + '), roda os testes e prepara a prévia. O site real não muda.</p>' +
        '<div class="portal-btn-row"><button class="btn btn--gold" id="ad-gerar" type="button"' + (p.summary ? '' : ' disabled') + '>Gerar na branch de teste</button><button class="btn btn--ghost btn--sm" id="ad-desc" type="button">Descartar</button></div>';
    } else if (b.status === 'queued' || b.status === 'building') {
      h += '<p><span class="ad-spin" aria-hidden="true"></span> ' + (b.status === 'queued' ? 'Na fila do GitHub…' : 'A IA está programando e testando…') + ' Isto costuma levar de 5 a 30 minutos; você pode sair da página.</p>' + (b.run_url ? '<p><a href="' + esc(b.run_url) + '" target="_blank" rel="noopener">Acompanhar no GitHub</a></p>' : '');
    } else if (b.status === 'preview') {
      h += (b.preview_url ? '<p><a class="btn btn--navy" href="' + esc(b.preview_url) + '" target="_blank" rel="noopener">Abrir a prévia</a></p><p class="portal-muted" style="font-size:.85rem">A prévia usa os dados reais do sistema: teste sem apagar nem enviar nada para clientes.</p>'
        : '<p class="portal-alert portal-alert--info">Sem link de prévia (falta configurar a prévia). Confira as mudanças no GitHub' + (prUrl ? ': <a href="' + esc(prUrl) + '" target="_blank" rel="noopener">ver mudanças</a>' : '') + '.</p>') +
        (b.summary ? '<h3 class="ad-h3">O que a IA fez</h3><p class="ad-sum">' + esc(b.summary) + '</p>' : '') +
        '<details><summary>' + files.length + ' arquivo(s) mudado(s)' + (prUrl ? '' : '') + '</summary><ul class="ad-files">' + files.map(function (f) { return '<li><code>' + esc(f) + '</code></li>'; }).join('') + '</ul>' + (prUrl ? '<p><a href="' + esc(prUrl) + '" target="_blank" rel="noopener">Ver as mudanças linha a linha no GitHub</a></p>' : '') + '</details>' +
        (sens.length ? '<div class="portal-alert portal-alert--error ad-sens"><strong>Área sensível:</strong> ' + esc([].concat.apply([], sens.map(function (s) { return [s.area]; })).filter(function (v, i, a) { return a.indexOf(v) === i; }).join(', ')) + '.' +
          (sens.some(function (s) { return s.servidor; }) ? ' A parte do servidor ou do banco só passa a valer depois da publicação técnica.' : '') +
          '<label for="ad-conf" style="display:block;margin-top:.5rem">Para publicar, digite PUBLICAR</label><input id="ad-conf" autocomplete="off" style="max-width:12rem"></div>' : '') +
        '<div class="portal-btn-row"><button class="btn btn--gold" id="ad-pub" type="button"' + (files.length ? '' : ' disabled') + '>Aprovar e publicar</button><button class="btn btn--ghost btn--sm" id="ad-desc" type="button">Descartar</button></div>' +
        '<form id="ad-aj" class="ad-aj"><label for="ad-ajx">Pedir ajuste</label><textarea id="ad-ajx" rows="3" minlength="3" maxlength="4000" required placeholder="O que mudar na prévia…"></textarea><button class="btn btn--ghost btn--sm" type="submit">Pedir ajuste e gerar de novo</button></form>';
    } else if (b.status === 'publishing' || b.status === 'reverting') {
      h += '<p><span class="ad-spin" aria-hidden="true"></span> ' + (b.status === 'publishing' ? 'Publicando…' : 'Voltando o site à versão anterior…') + '</p>';
    } else if (b.status === 'published') {
      h += '<p>Publicado por ' + esc(b.approved_by || '') + '. O site atualiza em alguns minutos.</p>' +
        (b.kind === 'addon' && b.product_code ? '<p class="portal-alert portal-alert--info">O add-on entrou escondido na loja. Defina o preço e coloque à venda em <a href="#/pagamentos?tab=loja">Pagamentos › Loja online</a>; aí ele aparece na página Add-ons dos clientes.</p>' : '') +
        '<div class="portal-btn-row"><button class="btn btn--ghost" id="ad-undo" type="button">Desfazer</button></div>';
    } else if (b.status === 'reverted') {
      h += '<p>O site voltou à versão anterior.' + (b.product_code ? ' O add-on foi escondido na loja.' : '') + '</p>';
    } else if (b.status === 'discarded') {
      h += '<p>Descartado. Nada foi publicado.</p>';
    }
    return h + '</section>';
  }

  window.EAddonsAdmin = { render: render };
})();
