/* Site do cliente (Site Builder): carrega o site publicado (?s=endereço) ou recebe a prévia do editor do portal.
   Formulário e chat criam o contato no CRM do dono do site. O chat é respondido por IA e avisa isso. */
(function () {
  'use strict';
  var CFG = window.ENDEAVOR_CFG, T0 = window.ESiteT, root = document.getElementById('sx-root');
  var preview = /[?&]preview=1/.test(location.search), slug = (/[?&]s=([a-z0-9-]{3,50})/.exec(location.search) || [])[1] || '';
  // endereço curto: endeavorbiz.com/nome-do-negocio (a página 404.html do site entrega esta mesma tela)
  if (!slug && !preview) slug = (/^\/([a-z0-9][a-z0-9-]{1,48}[a-z0-9])\/?$/.exec(location.pathname) || [])[1] || '';
  var site = null, R = null, aberto = Date.now(), conversa = [], mapa = null, marcas = [];
  var store = { get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) { /* sem armazenamento */ } } };
  function $(s) { return document.querySelector(s); }
  function $$(s) { return Array.prototype.slice.call(document.querySelectorAll(s)); }

  /* ---------- acessibilidade (letra, contraste, links): fica guardada no aparelho da pessoa ---------- */
  var ac = { fs: 1, hc: false, links: false };
  try { var g = JSON.parse(store.get('sx-a11y') || 'null'); if (g) ac = { fs: Math.min(1.5, Math.max(.9, +g.fs || 1)), hc: !!g.hc, links: !!g.links }; } catch (e) { /* ignore */ }
  function aplicaAc() {
    var h = document.documentElement; h.style.setProperty('--fs', ac.fs); h.classList.toggle('sx-hc', ac.hc); h.classList.toggle('sx-links', ac.links);
    var b = $('[data-a="contrast"]'), l = $('[data-a="links"]'); if (b) b.setAttribute('aria-pressed', String(ac.hc)); if (l) l.setAttribute('aria-pressed', String(ac.links));
    if (!preview) store.set('sx-a11y', JSON.stringify(ac));
  }
  aplicaAc();

  function desenha(pagina) {
    R = T0.render(site, { preview: preview });
    document.documentElement.lang = R.lang === 'pt' ? 'pt-BR' : R.lang; document.title = R.title || 'Site';
    document.getElementById('sx-vars').textContent = R.css; document.body.className = R.cls;
    root.innerHTML = R.html;
    if (pagina === 'terms' || pagina === 'privacy') { $('#sx-main').innerHTML = T0.legal(site, pagina); document.title = (pagina === 'terms' ? T0.ui(R.lang).terms : T0.ui(R.lang).privacy) + ' · ' + R.title; }
    liga(); aplicaAc();
    if (pagina) { window.scrollTo(0, 0); var m = $('#sx-main'); if (m && !preview) m.focus({ preventScroll: true }); }
  }
  function rota() { var h = location.hash; desenha(h === '#/terms' ? 'terms' : h === '#/privacy' ? 'privacy' : ''); }
  window.addEventListener('hashchange', function () { if (!site) return; var h = location.hash; if (h === '#/terms' || h === '#/privacy' || $('.sx-legal')) rota(); });

  function post(body) { return fetch(CFG.functionsUrl + '/sites', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: CFG.supabaseKey }, body: JSON.stringify(body) }); }

  function liga() {
    var T = T0.ui(R.lang);
    var menu = $('.sx-menu'), nav = $('#sx-nav');
    if (menu) { menu.onclick = function () { var on = nav.classList.toggle('is-open'); menu.setAttribute('aria-expanded', String(on)); }; $$('#sx-nav a').forEach(function (a) { a.addEventListener('click', function () { nav.classList.remove('is-open'); menu.setAttribute('aria-expanded', 'false'); }); }); }
    // acessibilidade
    var ab = $('#sx-a11y-b'), ap = $('#sx-a11y-p');
    if (ab) {
      ab.onclick = function () { ap.hidden = !ap.hidden; ab.setAttribute('aria-expanded', String(!ap.hidden)); };
      $$('#sx-a11y-p [data-a]').forEach(function (b) { b.onclick = function () {
        var a = b.dataset.a;
        if (a === 'bigger') ac.fs = Math.min(1.5, +(ac.fs + .1).toFixed(2)); else if (a === 'smaller') ac.fs = Math.max(.9, +(ac.fs - .1).toFixed(2)); else if (a === 'contrast') ac.hc = !ac.hc; else if (a === 'links') ac.links = !ac.links; else ac = { fs: 1, hc: false, links: false };
        aplicaAc();
      }; });
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { if (ap && !ap.hidden) { ap.hidden = true; ab.setAttribute('aria-expanded', 'false'); ab.focus(); } var c = $('#sx-chat'); if (c && !c.hidden) fechaChat(); } });
    }
    // formulário de contato -> contato no CRM do dono do site
    var f = $('#sx-form');
    if (f) {
      $$('[data-ask]').forEach(function (a) { a.addEventListener('click', function () { var m = f.querySelector('[name=message]'); if (m && !m.value) m.value = a.dataset.ask; }); });
      f.onsubmit = async function (e) {
        e.preventDefault();
        var m = $('#sx-msg'), v = function (n) { return (f.querySelector('[name=' + n + ']').value || '').trim(); }, b = f.querySelector('button[type=submit]');
        var say = function (t, ok) { m.className = 'sx-msg ' + (ok ? 'is-ok' : 'is-err'); m.textContent = t; };
        var mail = v('email'), fone = v('phone').replace(/\D/g, '');
        if (v('name').length < 2 || (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(mail) && fone.length < 7)) return say(T.bad, false);
        if (preview) return say(T.preview, true);
        b.disabled = true;
        try {
          var r = await post({ action: 'lead', slug: site.slug, name: v('name'), email: mail, phone: v('phone'), message: v('message'), website: v('website'), elapsed_ms: Date.now() - aberto, source: 'site' });
          if (!r.ok) throw new Error('http');
          f.reset(); say(T.sent, true); setTimeout(function () { b.disabled = false; }, 8000);
        } catch (er) { b.disabled = false; say(T.err, false); }
      };
    }
    // chat com IA
    var cb = $('#sx-chat-b'), cx = $('#sx-chat');
    if (cb && cx) {
      var log = $('#sx-chat-log');
      var fala = function (txt, eu) { var p = document.createElement('p'); p.className = eu ? 'is-me' : 'is-bot'; p.textContent = txt; log.appendChild(p); log.scrollTop = log.scrollHeight; return p; };
      cb.onclick = function () { cx.hidden = !cx.hidden; cb.setAttribute('aria-expanded', String(!cx.hidden)); if (!cx.hidden) { if (!log.children.length) fala(T.chatHi, false); $('#sx-chat-i').focus(); } };
      $('#sx-chat-x').onclick = fechaChat;
      $('#sx-chat-lead').onclick = function () { fechaChat(); var m = $('#sx-form [name=message]'); if (m && !m.value && conversa.length) m.value = conversa.filter(function (c) { return c.role === 'user'; }).map(function (c) { return c.content; }).slice(-3).join('\n'); };
      $('#sx-chat-f').onsubmit = async function (e) {
        e.preventDefault();
        var i = $('#sx-chat-i'), q = i.value.trim(); if (!q) return;
        i.value = ''; fala(q, true); conversa.push({ role: 'user', content: q });
        if (preview) { fala(T.preview, false); return; }
        var espera = fala('…', false); i.disabled = true;
        try {
          var r = await post({ action: 'chat', slug: site.slug, messages: conversa.slice(-8), lang: R.lang });
          var j = await r.json(); if (!r.ok || !j.reply) throw new Error('http');
          espera.textContent = j.reply; conversa.push({ role: 'assistant', content: j.reply });
        } catch (er) { espera.textContent = T.chatOff; }
        i.disabled = false; i.focus();
      };
    }
    // imobiliária: busca, filtro e mapa
    var q = $('#sx-q');
    if (q) {
      var kind = '', filtra = function () {
        var k = q.value.trim().toLowerCase(), n = 0;
        $$('#sx-lsg .sx-lst').forEach(function (li) { var ok = (!kind || li.dataset.kind === kind) && (!k || li.dataset.q.indexOf(k) > -1); li.hidden = !ok; if (ok) n++; if (marcas[+li.dataset.i]) { if (ok) marcas[+li.dataset.i].addTo(mapa); else marcas[+li.dataset.i].remove(); } });
        var none = $('#sx-none'); if (none) none.hidden = n > 0 || !$('#sx-lsg');
      };
      q.addEventListener('input', filtra);
      $$('.sx-seg button').forEach(function (b) { b.onclick = function () { kind = b.dataset.k; $$('.sx-seg button').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); }); filtra(); }; });
    }
    if (R.mapa) carregaMapa();
  }
  function fechaChat() { var cx = $('#sx-chat'), cb = $('#sx-chat-b'); if (cx) { cx.hidden = true; cb.setAttribute('aria-expanded', 'false'); cb.focus(); } }

  // mapa dos imóveis (Leaflet + OpenStreetMap), carregado só quando o site tem imóveis com localização
  function carregaMapa() {
    var faz = function () {
      var el = $('#sx-map'); if (!el || !window.L) return;
      mapa = window.L.map(el, { scrollWheelZoom: false }); marcas = [];
      window.L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(mapa);
      var pts = [];
      R.listings.forEach(function (x, i) {
        var la = parseFloat(x.lat), lo = parseFloat(x.lng); if (!isFinite(la) || !isFinite(lo) || x.lat === '' || x.lat == null) return;
        var m = window.L.marker([la, lo], { title: x.title, alt: x.title, keyboard: true }).addTo(mapa); m.bindPopup('<strong>' + T0.esc(x.title) + '</strong>' + (x.address ? '<br>' + T0.esc(x.address) : ''));
        m.on('click', function () { $$('.sx-lst').forEach(function (li) { li.classList.toggle('is-on', +li.dataset.i === i); }); var li = $('.sx-lst[data-i="' + i + '"]'); if (li && window.innerWidth >= 980) li.scrollIntoView({ block: 'nearest' }); });
        marcas[i] = m; pts.push([la, lo]);
      });
      if (pts.length === 1) mapa.setView(pts[0], 14); else if (pts.length) mapa.fitBounds(pts, { padding: [30, 30] });
    };
    if (window.L) return faz();
    var c = document.createElement('link'); c.rel = 'stylesheet'; c.href = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css'; document.head.appendChild(c);
    var s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js'; s.onload = faz; document.head.appendChild(s);
  }

  if (preview) {
    // o editor do portal manda o rascunho; só aceita mensagem da própria plataforma
    window.addEventListener('message', function (e) {
      if (e.origin !== location.origin || !e.data || e.data.type !== 'sx-preview') return;
      var y = window.scrollY; site = e.data.site; var pg = e.data.page || ''; desenha(pg); if (!pg) window.scrollTo(0, y);
    });
    try { window.parent.postMessage({ type: 'sx-ready' }, location.origin); } catch (e) { /* ignore */ }
  } else if (!slug) { root.innerHTML = '<p class="sx-none">' + T0.ui('en').notFound + '</p>' + (window.SX_404 ? '<p class="sx-none"><a href="/">Endeavor Business Hub</a></p>' : ''); }
  else {
    fetch(CFG.supabaseUrl + '/rest/v1/rpc/site_get', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: CFG.supabaseKey, Authorization: 'Bearer ' + CFG.supabaseKey }, body: JSON.stringify({ p_slug: slug }) })
      .then(function (r) { return r.ok ? r.json() : null; }).then(function (s) {
        if (!s || !s.template) { root.innerHTML = '<p class="sx-none">' + T0.ui('en').notFound + '</p>' + (window.SX_404 ? '<p class="sx-none"><a href="/">Endeavor Business Hub</a></p>' : ''); return; }
        site = s; rota();
      }).catch(function () { root.innerHTML = '<p class="sx-none">' + T0.ui('en').notFound + '</p>'; });
  }
})();
