/* Endeavor Business Hub — script.js
   Minimal, dependency-free behavior: navigation, reveal, accessibility tools, form validation. */
(function () {
  'use strict';

  var doc = document.documentElement;
  var reduceMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

  /* ---------- Safe storage ---------- */
  var store = {
    get: function (k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ignore */ } },
    del: function (k) { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } }
  };


  /* ---------- Languages (EN / PT-BR / ES) ---------- */
  var I18N = window.ENDEAVOR_I18N || { text: {}, ui: { en: {} }, meta: {} };
  var LANG_KEY = 'endeavor-lang';
  var LANGS = { en: { html: 'en', code: 'EN', flag: '#flag-us' }, pt: { html: 'pt-BR', code: 'PT', flag: '#flag-br' }, es: { html: 'es', code: 'ES', flag: '#flag-py' } };
  var lang = 'en';
  function ui(k) { var d = I18N.ui[lang] || {}; return d[k] || (I18N.ui.en || {})[k] || k; }
  function tr(s) { if (lang === 'en') return s; var d = I18N.text[lang] || {}; return d[s] || s; }

  // Collect translatable text nodes and aria-labels once (English source)
  var textEntries = [];
  var walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
    acceptNode: function (n) {
      var p = n.parentElement;
      if (!p || p.closest('script, style, svg, [translate="no"], [data-i18n-skip]')) return NodeFilter.FILTER_REJECT;
      return n.nodeValue.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
    }
  });
  var tn;
  while ((tn = walker.nextNode())) {
    var raw = tn.nodeValue;
    textEntries.push({ node: tn, key: raw.replace(/\s+/g, ' ').trim(), lead: (raw.match(/^\s*/) || [''])[0], trail: (raw.match(/\s*$/) || [''])[0] });
  }
  var ariaEntries = Array.prototype.slice.call(document.querySelectorAll('[aria-label]'))
    .filter(function (el) { return !el.closest('[translate="no"]'); })
    .map(function (el) { return { el: el, key: el.getAttribute('aria-label') }; });

  var langToggle = document.getElementById('lang-toggle');
  var langMenu = document.getElementById('lang-menu');
  var metaDesc = document.querySelector('meta[name="description"]');
  var ogLocale = document.querySelector('meta[property="og:locale"]');

  function setLanguage(next, persist) {
    if (!LANGS[next]) next = 'en';
    lang = next;
    textEntries.forEach(function (e) { e.node.nodeValue = e.lead + tr(e.key) + e.trail; });
    ariaEntries.forEach(function (e) { e.el.setAttribute('aria-label', tr(e.key)); });
    doc.lang = LANGS[lang].html;
    var m = (I18N.meta && I18N.meta[lang]) || null;
    // product pages (formation.html, tax.html...) carry their own title and description
    var pgKey = document.body.getAttribute('data-page'), pm = pgKey && I18N.pages && I18N.pages[pgKey] && I18N.pages[pgKey][lang];
    if (m) { document.title = (pm || m).title; if (metaDesc) metaDesc.content = (pm || m).description; if (ogLocale) ogLocale.content = m.locale; }
    // switcher state
    document.getElementById('lang-current-flag').setAttribute('href', LANGS[lang].flag);
    document.getElementById('lang-current-code').textContent = LANGS[lang].code;
    langToggle.querySelector('[data-i18n-ui="language"]').textContent = ui('language');
    langMenu.querySelectorAll('[data-lang]').forEach(function (b) {
      if (b.getAttribute('data-lang') === lang) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
    });
    // dynamic UI
    if (typeof toggleLabel !== 'undefined' && toggleLabel) toggleLabel.textContent = nav.classList.contains('is-open') ? ui('close') : ui('menu');
    // seções que só aparecem em alguns idiomas (data-lang-only="pt es"): somem também os links do menu que levam a elas
    document.querySelectorAll('[data-lang-only]').forEach(function (sec) {
      var off = sec.getAttribute('data-lang-only').split(/\s+/).indexOf(lang) < 0;
      sec.hidden = off;
      if (sec.id) document.querySelectorAll('a[href="#' + sec.id + '"]').forEach(function (l) { var li = l.closest('li'); (li && li.children.length === 1 ? li : l).hidden = off; });
    });
    // bandeira de origem na seção do Paraguai: Brasil em português, EUA nos outros idiomas
    document.querySelectorAll('[data-flag-pt]').forEach(function (u) { u.setAttribute('href', u.getAttribute(lang === 'pt' ? 'data-flag-pt' : 'data-flag')); });
    // a numeração das seções de serviço segue só as que estão à mostra
    var numSec = 0;
    document.querySelectorAll('.eyebrow__num').forEach(function (n) { if (n.closest('[hidden]')) return; numSec++; n.textContent = (numSec < 10 ? '0' : '') + numSec; });
    // WhatsApp links carry a greeting in the current language
    document.querySelectorAll('.js-sched').forEach(function (l) { l.href = 'schedule'; });
        // clean addresses: the language is remembered, so links carry no "?lang=" and no ".html"
    document.querySelectorAll('.js-partners').forEach(function (l) { l.href = 'partners'; });
    document.querySelectorAll('.js-partners-signup').forEach(function (l) { l.href = 'partners#cadastro'; });
    document.querySelectorAll('.js-login').forEach(function (l) { l.href = 'login.html?lang=' + lang; });
    document.querySelectorAll('.js-community').forEach(function (l) { l.href = 'community'; });
    document.querySelectorAll('.js-client').forEach(function (l) { l.href = 'client.html?lang=' + lang; });
    document.querySelectorAll('.js-buy').forEach(function (l) { l.href = 'comprar?p=' + l.getAttribute('data-p'); });
    document.querySelectorAll('.js-partner').forEach(function (l) { l.href = 'partner.html?lang=' + lang; });
    document.querySelectorAll('#wa-float, .js-wa').forEach(function (l) {
      l.href = 'https://wa.me/' + ((window.ENDEAVOR_CFG || {}).whatsapp || '') + '?text=' + encodeURIComponent(ui('waText'));
    });
    if (typeof rules !== 'undefined') {
      rules.forEach(function (r) { if (document.getElementById(r.id).getAttribute('aria-invalid') === 'true') validateField(r); });
      renderSummary();
      if (formSent) statusEl.textContent = ui('success');
      var sl = document.getElementById('form-submit-label'); if (sl && !document.getElementById('form-submit').disabled) sl.textContent = tr('Send Request');
    }
    if (persist) {
      store.set(LANG_KEY, lang);
      // pages with their own text engine (Community) are reloaded so everything switches together
      if (document.body.hasAttribute('data-reload-lang')) window.location.reload();
    }
  }
  function openLangMenu() { langMenu.hidden = false; langToggle.setAttribute('aria-expanded', 'true'); var cur = langMenu.querySelector('[aria-current="true"]'); (cur || langMenu.querySelector('button')).focus(); }
  function closeLangMenu(returnFocus) { langMenu.hidden = true; langToggle.setAttribute('aria-expanded', 'false'); if (returnFocus) langToggle.focus(); }
  langToggle.addEventListener('click', function () { langMenu.hidden ? openLangMenu() : closeLangMenu(false); });
  langMenu.addEventListener('click', function (e) {
    var b = e.target.closest('[data-lang]');
    if (b) { setLanguage(b.getAttribute('data-lang'), true); closeLangMenu(true); }
  });
  langMenu.addEventListener('keydown', function (e) {
    var items = Array.prototype.slice.call(langMenu.querySelectorAll('button'));
    var i = items.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length].focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
    else if (e.key === 'Escape') { e.stopPropagation(); closeLangMenu(true); }
  });
  document.addEventListener('click', function (e) { if (!langMenu.hidden && !e.target.closest('#lang')) closeLangMenu(false); });
  document.addEventListener('focusin', function (e) { if (!langMenu.hidden && !e.target.closest('#lang')) closeLangMenu(false); });

  /* ---------- Login dropdown (Client Portal / Admin) ---------- */
  var loginToggle = document.getElementById('login-toggle');
  var loginMenu = document.getElementById('login-menu');
  if (loginToggle && loginMenu) {
    var openLogin = function () { closeLangMenu(false); loginMenu.hidden = false; loginToggle.setAttribute('aria-expanded', 'true'); loginMenu.querySelector('a').focus(); };
    var closeLogin = function (focus) { loginMenu.hidden = true; loginToggle.setAttribute('aria-expanded', 'false'); if (focus) loginToggle.focus(); };
    loginToggle.addEventListener('click', function () { loginMenu.hidden ? openLogin() : closeLogin(false); });
    loginMenu.addEventListener('keydown', function (e) {
      var items = Array.prototype.slice.call(loginMenu.querySelectorAll('a')), i = items.indexOf(document.activeElement);
      if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length].focus(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
      else if (e.key === 'Escape') { e.stopPropagation(); closeLogin(true); }
    });
    document.addEventListener('click', function (e) { if (!loginMenu.hidden && !e.target.closest('#login')) closeLogin(false); });
    document.addEventListener('focusin', function (e) { if (!loginMenu.hidden && !e.target.closest('#login')) closeLogin(false); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !loginMenu.hidden) closeLogin(true); });
  }

  function initialLanguage() {
    var q = null;
    try { q = new URL(window.location.href).searchParams.get('lang'); } catch (e) { /* ignore */ }
    if (q && LANGS[q]) { store.set(LANG_KEY, q); return q; }   // ?lang= (ad links) becomes the visitor's remembered choice
    var saved = store.get(LANG_KEY);
    if (saved && LANGS[saved]) return saved;
    var geo = window.ENDEAVOR_GEO_LANG && window.ENDEAVOR_GEO_LANG();
    if (geo && LANGS[geo]) return geo;
    var nl = (navigator.language || 'en').toLowerCase();
    if (nl.indexOf('pt') === 0) return 'pt';
    if (nl.indexOf('es') === 0) return 'es';
    return 'en';
  }

  /* ---------- Header: scrolled state ---------- */
  var header = document.getElementById('site-header');
  var onScroll = function () { header.classList.toggle('is-scrolled', window.scrollY > 8); };
  // Keep the mobile menu and anchor offsets aligned with the real header height (it can wrap at large text sizes)
  var syncHeader = function () { doc.style.setProperty('--header-offset', header.offsetHeight + 'px'); };
  if ('ResizeObserver' in window) new ResizeObserver(syncHeader).observe(header);
  syncHeader();
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  /* ---------- Mobile navigation ---------- */
  var nav = document.getElementById('primary-nav');
  var toggle = document.querySelector('.menu-toggle');
  var toggleLabel = toggle.querySelector('.menu-toggle__label');
  var desktopQuery = window.matchMedia('(min-width: 1360px)');

  function setMenu(open, returnFocus) {
    toggle.setAttribute('aria-expanded', String(open));
    toggleLabel.textContent = open ? ui('close') : ui('menu');
    nav.classList.toggle('is-open', open);
    document.body.style.overflow = open ? 'hidden' : '';
    if (open) {
      var first = nav.querySelector('a');
      if (first) first.focus();
    } else if (returnFocus) {
      toggle.focus();
    }
  }
  toggle.addEventListener('click', function () {
    setMenu(toggle.getAttribute('aria-expanded') !== 'true');
  });
  nav.addEventListener('click', function (e) {
    if (e.target.closest('a')) setMenu(false);
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && nav.classList.contains('is-open')) setMenu(false, true);
  });
  // Keep focus inside the open mobile menu (header + nav)
  document.addEventListener('focusin', function (e) {
    if (nav.classList.contains('is-open') && !header.contains(e.target) && !e.target.closest('.a11y')) {
      var first = nav.querySelector('a');
      if (first) first.focus();
    }
  });
  var onBreakpoint = function () { if (desktopQuery.matches && !doc.classList.contains('a11y-large')) setMenu(false); };
  if (desktopQuery.addEventListener) desktopQuery.addEventListener('change', onBreakpoint);

  /* ---------- Current section in nav ---------- */
  var navLinks = Array.prototype.slice.call(nav.querySelectorAll('.nav__list a[href^="#"]'));
  if ('IntersectionObserver' in window) {
    var sectionMap = {};
    navLinks.forEach(function (a) {
      var id = a.getAttribute('href').slice(1);
      var el = id === 'top' ? null : document.getElementById(id);
      if (el) sectionMap[id] = a;
    });
    var navObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          navLinks.forEach(function (a) { a.removeAttribute('aria-current'); });
          var link = sectionMap[entry.target.id];
          if (link) link.setAttribute('aria-current', 'true');
        }
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    Object.keys(sectionMap).forEach(function (id) { navObserver.observe(document.getElementById(id)); });
  }

  /* ---------- Reveal on scroll (motion only) ---------- */
  function motionAllowed() { return !reduceMotionQuery.matches && !doc.classList.contains('a11y-motion'); }
  var reveals = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window && motionAllowed()) {
    doc.classList.add('js-reveal');
    var revealObserver = new IntersectionObserver(function (entries, obs) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) { entry.target.classList.add('is-visible'); obs.unobserve(entry.target); }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    reveals.forEach(function (el) { revealObserver.observe(el); });
  }

  /* ---------- Prefill "Type of Assistance" from CTAs ---------- */
  var assistSelect = document.getElementById('f-assist');
  document.querySelectorAll('[data-assist]').forEach(function (a) {
    a.addEventListener('click', function () { if (assistSelect) assistSelect.value = a.getAttribute('data-assist'); });
  });
  // arriving from a product page: the "Talk to us" button there remembers the subject, and the contact page preselects it
  document.querySelectorAll('a[data-assist-q]').forEach(function (a) { a.addEventListener('click', function () { try { sessionStorage.setItem('endeavor-assist', a.getAttribute('data-assist-q')); } catch (e) { /* ignore */ } }); });
  try {
    var qa = new URL(window.location.href).searchParams.get('assist') || sessionStorage.getItem('endeavor-assist');
    if (qa && assistSelect && Array.prototype.some.call(assistSelect.options, function (o) { return o.value === qa; })) { assistSelect.value = qa; sessionStorage.removeItem('endeavor-assist'); }
  } catch (e) { /* ignore */ }

  /* ---------- Accessibility tools ---------- */
  var A11Y_KEY = 'endeavor-a11y';
  var sizes = [90, 100, 112.5, 125, 137.5, 150];
  var state = store.get(A11Y_KEY) || {};
  if (typeof state.size !== 'number' || sizes.indexOf(state.size) === -1) state.size = 100;
  state.modes = state.modes || {};

  var panel = document.getElementById('a11y-panel');
  var a11yToggle = document.getElementById('a11y-toggle');
  var a11yClose = document.getElementById('a11y-close');
  var sizeOut = document.getElementById('a11y-size-value');
  var btnDown = panel.querySelector('[data-a11y="text-down"]');
  var btnUp = panel.querySelector('[data-a11y="text-up"]');
  var modeButtons = panel.querySelectorAll('[data-a11y-toggle]');

  function applyA11y() {
    doc.style.fontSize = state.size === 100 ? '' : state.size + '%';
    // Also covers visitors whose browser default font size is larger than 16px
    doc.classList.toggle('a11y-large', parseFloat(getComputedStyle(doc).fontSize) > 17);
    sizeOut.textContent = (state.size % 1 ? state.size.toFixed(1) : state.size) + '%';
    btnDown.disabled = state.size === sizes[0];
    btnUp.disabled = state.size === sizes[sizes.length - 1];
    modeButtons.forEach(function (b) {
      var m = b.getAttribute('data-a11y-toggle');
      var on = !!state.modes[m];
      doc.classList.toggle('a11y-' + m, on);
      b.setAttribute('aria-pressed', String(on));
    });
    if (state.modes.motion) {
      doc.classList.remove('js-reveal');
    }
  }
  function save() { store.set(A11Y_KEY, state); }

  function openPanel() {
    panel.hidden = false;
    a11yToggle.setAttribute('aria-expanded', 'true');
    a11yClose.focus();
  }
  function closePanel(returnFocus) {
    panel.hidden = true;
    a11yToggle.setAttribute('aria-expanded', 'false');
    if (returnFocus) a11yToggle.focus();
  }
  a11yToggle.addEventListener('click', function () { panel.hidden ? openPanel() : closePanel(false); });
  a11yClose.addEventListener('click', function () { closePanel(true); });
  panel.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { e.stopPropagation(); closePanel(true); }
  });
  document.addEventListener('click', function (e) {
    if (!panel.hidden && !e.target.closest('#a11y')) closePanel(false);
  });

  btnDown.addEventListener('click', function () {
    var i = sizes.indexOf(state.size); if (i > 0) { state.size = sizes[i - 1]; applyA11y(); save(); }
  });
  btnUp.addEventListener('click', function () {
    var i = sizes.indexOf(state.size); if (i < sizes.length - 1) { state.size = sizes[i + 1]; applyA11y(); save(); }
  });
  modeButtons.forEach(function (b) {
    b.addEventListener('click', function () {
      var m = b.getAttribute('data-a11y-toggle');
      state.modes[m] = !state.modes[m];
      applyA11y(); save();
    });
  });
  panel.querySelector('[data-a11y="reset"]').addEventListener('click', function () {
    state = { size: 100, modes: {} };
    store.del(A11Y_KEY);
    applyA11y();
    sizeOut.textContent = '100%';
  });
  applyA11y();

  /* ---------- Business Loan: the block and the menu item appear only when the Admin switches them on ---------- */
  (function () {
    var C = window.ENDEAVOR_CFG, box = document.getElementById('loan-site'), onLoanPage = document.body.getAttribute('data-page') === 'business-loan'; if (!C || !C.supabaseUrl || !box) return;
    fetch(C.supabaseUrl + '/rest/v1/rpc/loan_public_info', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: C.supabaseKey }, body: '{}' })
      .then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
        if (!d || !d.show) { if (onLoanPage) location.replace('./#financing'); return; }
        box.hidden = false;
        Array.prototype.forEach.call(document.querySelectorAll('.js-loan-li, [data-loan-more]'), function (li) { li.hidden = false; });
      }).catch(function () { if (onLoanPage) location.replace('./#financing'); });
  })();

  /* ---------- Contact form validation ---------- */
  var form = document.getElementById('contact-form');
  var summary = document.getElementById('form-summary');
  var statusEl = document.getElementById('form-status');
  var emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  var rules = [
    { id: 'f-name', label: 'Name', test: function (v) { return v.trim().length > 1; }, msg: 'errName' },
    { id: 'f-email', label: 'Email', test: function (v) { return emailRe.test(v.trim()); }, msg: 'errEmail' },
    { id: 'f-assist', label: 'Type of Assistance', test: function (v) { return v !== ''; }, msg: 'errAssist' },
    { id: 'f-message', label: 'Message', test: function (v) { return v.trim().length >= 10; }, msg: 'errMessage' }
  ];
  if (!form) rules = [];   // product pages have no contact form
  var lastFailed = null;
  var formSent = false;

  function validateField(rule) {
    var el = document.getElementById(rule.id);
    var err = document.getElementById(rule.id + '-err');
    var ok = rule.test(el.value);
    el.setAttribute('aria-invalid', ok ? 'false' : 'true');
    err.textContent = ok ? '' : ui(rule.msg);
    return ok;
  }

  rules.forEach(function (rule) {
    var el = document.getElementById(rule.id);
    el.addEventListener('blur', function () { if (el.getAttribute('aria-invalid') === 'true' || el.value) validateField(rule); });
    el.addEventListener('input', function () { if (el.getAttribute('aria-invalid') === 'true') validateField(rule); });
  });

  if (form) form.addEventListener('submit', function (e) {
    e.preventDefault();
    statusEl.textContent = '';
    var failed = rules.filter(function (r) { return !validateField(r); });
    formSent = false;
    if (failed.length) {
      lastFailed = failed;
      renderSummary();
      summary.focus();
      return;
    }
    lastFailed = null;
    summary.hidden = true;
    summary.innerHTML = '';
    sendForm();
  });

  var FORM_ENDPOINT = 'https://formsubmit.co/ajax/support@endeavorbiz.com';
  var submitBtn = document.getElementById('form-submit');
  var submitLabel = document.getElementById('form-submit-label');
  function sendForm() {
    var data = new FormData(form);
    if (data.get('_honey')) return; // bot filled the hidden field
    var payload = {};
    data.forEach(function (v, k) { if (k !== '_honey') payload[k] = v; });
    payload.language = doc.lang;
    payload._replyto = payload.email;
    submitBtn.disabled = true;
    submitBtn.setAttribute('aria-busy', 'true');
    submitLabel.textContent = ui('sending');
    statusEl.classList.remove('is-error');
    // Also record the lead in the CRM (best effort, never blocks the email delivery)
    var CFG = window.ENDEAVOR_CFG;
    var crm = Promise.resolve(false); // true when the lead was saved in the CRM
    if (CFG && CFG.supabaseUrl) {
      try {
        crm = fetch(CFG.supabaseUrl + '/rest/v1/rpc/submit_lead', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', apikey: CFG.supabaseKey },
          body: JSON.stringify({ p_name: payload.name || '', p_email: payload.email || '', p_phone: payload.phone || null, p_country: payload.country || null,
            p_company: payload.company || null, p_assistance: payload.assistance || null, p_message: payload.message || null,
            p_language: lang, p_marketing_consent: payload.marketing_consent === 'yes' })
        }).then(function (r) { return r.ok; }).catch(function () { return false; });
      } catch (e) { /* ignore */ }
    }
    // The e-mail relay can be slow or fail. If the lead is already saved in the CRM, the visitor is not kept waiting for it.
    var mail = fetch(FORM_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify(payload)
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (json) {
        if (!res.ok || String(json.success) === 'false') throw new Error(json.message || 'send failed');
      });
    });
    var saved = function () { return crm.then(function (ok) { if (!ok) throw new Error('not saved'); }); };
    Promise.race([
      mail.catch(saved),
      new Promise(function (res, rej) { setTimeout(function () { saved().then(res, function () { mail.then(res, rej); }); }, 6000); })
    ]).then(function () {
      formSent = true;
      statusEl.textContent = ui('success');
      form.reset();
      // confirmation page: Google Ads counts the lead when it loads
      location.assign('obrigado.html?t=contato&lang=' + lang);
      rules.forEach(function (r) { document.getElementById(r.id).removeAttribute('aria-invalid'); });
    }).catch(function () {
      formSent = false;
      statusEl.classList.add('is-error');
      statusEl.innerHTML = ui('sendError') + ' <a href="mailto:support@endeavorbiz.com">support@endeavorbiz.com</a>';
    }).then(function () {
      submitBtn.disabled = false;
      submitBtn.removeAttribute('aria-busy');
      submitLabel.textContent = tr('Send Request');
    });
  }
  function renderSummary() {
    if (!lastFailed) return;
    var n = lastFailed.length;
    summary.hidden = false;
    summary.innerHTML = '<strong>' + (n > 1 ? ui('correctN').replace('{n}', n) : ui('correct1')) + '</strong><ul>' +
      lastFailed.map(function (r) { return '<li><a href="#' + r.id + '">' + tr(r.label) + '</a></li>'; }).join('') + '</ul>';
  }
  if (summary) summary.addEventListener('click', function (e) {
    var a = e.target.closest('a');
    if (a) { e.preventDefault(); var t = document.getElementById(a.getAttribute('href').slice(1)); if (t) t.focus(); }
  });

  setLanguage(initialLanguage(), false);
  (function () {
    try {
      var u = new URL(window.location.href), p = u.pathname;
      u.searchParams.delete('lang'); u.searchParams.delete('assist');
      p = p.replace(/\/index\.html$/, '/').replace(/\.html$/, '');
      var h = u.hash === '#top' ? '' : u.hash;
      var limpo = p + u.search + h;
      if (limpo !== window.location.pathname + window.location.search + window.location.hash) history.replaceState(null, '', limpo);
    } catch (e) { /* ignore */ }
  })();

  /* ---------- Year ---------- */
  var y = document.getElementById('year');
  if (y) y.textContent = new Date().getFullYear();

  /* Floating buttons (accessibility, WhatsApp) move above the hero trust bar while it is visible */
  (function () {
    var bar = document.querySelector('.trustbar'), root = document.documentElement;
    if (!bar) return;
    function update() {
      var r = bar.getBoundingClientRect(), vh = window.innerHeight, zone = 96; // the buttons live in the bottom ~96px
      if (r.top < vh && r.bottom > vh - zone) { root.style.setProperty('--fab-raise', Math.round(vh - r.top) + 'px'); root.classList.add('fab-raise'); }
      else root.classList.remove('fab-raise');
    }
    var queued = false;
    function onScroll() { if (queued) return; queued = true; requestAnimationFrame(function () { queued = false; update(); }); }
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    update();
  })();

  /* ---------- Serviços avulsos: carrossel com flechas, que passa sozinho a cada 5 s, em loop ---------- */
  (function () {
    var box = document.getElementById('shop-carousel'), tr = document.getElementById('shop-track'), ant = document.getElementById('shop-ant'), prox = document.getElementById('shop-prox'), pausa = document.getElementById('shop-pausa');
    if (!box || !tr || !ant || !prox) return;
    var TEMPO = 5000, calmo = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    var parado = calmo, segura = 0, naTela = false, relogio = null;   // parado = botão de pausa; segura = mouse, teclado ou dedo em cima
    function passo() { var c = tr.querySelector('.shop-card:not([hidden])'); return c ? c.getBoundingClientRect().width + parseFloat(getComputedStyle(tr).columnGap || 16) : 300; }
    function fim() { return tr.scrollLeft + tr.clientWidth > tr.scrollWidth - 4; }
    function rola(x) { tr.scrollTo({ left: x, behavior: calmo ? 'auto' : 'smooth' }); }
    // um card para a frente; depois do último, volta para o primeiro
    function avanca() { if (fim()) rola(0); else rola(Math.round(tr.scrollLeft / passo() + 1) * passo()); }
    // flechas: um grupo completo por clique, também dando a volta
    function grupo(d) {
      var n = Math.max(1, Math.round((tr.clientWidth + parseFloat(getComputedStyle(tr).columnGap || 16)) / passo()));
      if (d > 0 && fim()) return rola(0);
      if (d < 0 && tr.scrollLeft < 4) return rola(tr.scrollWidth);
      rola((Math.round(tr.scrollLeft / passo()) + d * n) * passo());
    }
    function liga() { clearInterval(relogio); relogio = null; if (!parado && !segura && naTela && !document.hidden) relogio = setInterval(avanca, TEMPO); }
    function segurar(v) { segura = Math.max(0, segura + v); liga(); }
    ant.disabled = false; prox.disabled = false;
    ant.addEventListener('click', function () { grupo(-1); }); prox.addEventListener('click', function () { grupo(1); });
    tr.addEventListener('keydown', function (e) { if (e.target !== tr) return; if (e.key === 'ArrowRight') { e.preventDefault(); grupo(1); } if (e.key === 'ArrowLeft') { e.preventDefault(); grupo(-1); } });
    box.addEventListener('mouseenter', function () { segurar(1); }); box.addEventListener('mouseleave', function () { segurar(-1); });
    box.addEventListener('focusin', function (e) { if (!box.contains(e.relatedTarget)) segurar(1); }); box.addEventListener('focusout', function (e) { if (!box.contains(e.relatedTarget)) segurar(-1); });
    var dedo = null;
    box.addEventListener('touchstart', function () { clearTimeout(dedo); if (!box._dedo) { box._dedo = true; segurar(1); } }, { passive: true });
    box.addEventListener('touchend', function () { clearTimeout(dedo); dedo = setTimeout(function () { if (box._dedo) { box._dedo = false; segurar(-1); } }, 4000); }, { passive: true });
    if (pausa) { pausa.setAttribute('aria-pressed', String(parado)); pausa.addEventListener('click', function () { parado = !parado; pausa.setAttribute('aria-pressed', String(parado)); liga(); }); }
    document.addEventListener('visibilitychange', liga);
    if (window.IntersectionObserver) new IntersectionObserver(function (es) { naTela = es[0].isIntersecting; liga(); }, { threshold: 0.4 }).observe(box); else { naTela = true; liga(); }
  })();

  /* ---------- Hire online: current prices from the catalog (Admin > Pagamentos > Loja) ---------- */
  (function () {
    var C = window.ENDEAVOR_CFG; if (!C || !document.querySelector('[data-price]') || !window.fetch) return;
    var H = { headers: { apikey: C.supabaseKey, Authorization: 'Bearer ' + C.supabaseKey } };
    var dolar = function (c) { return '$' + (c / 100).toLocaleString('en-US', { minimumFractionDigits: c % 100 ? 2 : 0 }); };
    // nome (em inglês, a fonte das traduções) de cada serviço que um pacote criado no Admin pode incluir
    var SVC = { registered_agent: 'Registered Agent', virtual_address: 'Business Address with Mailing Service', operating_agreement: 'Operating Agreement', bookkeeping: 'Bookkeeping', telefone: 'U.S. business phone number',
      crm: 'CRM', agenda: 'Online Scheduling', esign: 'Electronic Signature', webmeeting: 'Web Meeting', webinar: 'Live Webinar', whatsapp: 'WhatsApp Manager', sitebuilder: 'Site Builder' };
    // nome do pacote nos três idiomas: a chave é o nome em inglês (a fonte das traduções) e as outras versões entram no dicionário
    function chaveNome(p) {
      var k = p.name_en || p.name;
      if (I18N.text) { if (I18N.text.pt) I18N.text.pt[k] = p.name; if (I18N.text.es) I18N.text.es[k] = p.name_es || p.name; }
      return k;
    }
    // pacotes criados no Admin › Add-ons: o card é montado aqui, só quando o pacote está À venda
    function novosPacotes(pk) {
      var grid = document.querySelector('.pkgs__grid'); if (!grid || !pk.length) return;
      fetch(C.supabaseUrl + '/rest/v1/store_package_items?select=package_code,product_code&mode=eq.included', H).then(function (r) { return r.ok ? r.json() : []; }).catch(function () { return []; }).then(function (it) {
        var antes = grid.querySelector('[data-product="pkg_holding"]');
        pk.forEach(function (p) {
          if (grid.querySelector('[data-product="' + p.code + '"]')) return;
          var li = document.createElement('li'); li.className = 'shop-card pkg'; li.setAttribute('data-product', p.code);
          var feats = ['LLC formation (single member or with partners)', 'EIN (federal tax ID)'].concat(it.filter(function (x) { return x.package_code === p.code && SVC[x.product_code]; }).map(function (x) { return SVC[x.product_code]; }), ['Client Portal to manage your company']);
          li.innerHTML = '<h3></h3><ul class="shop-card__feats" role="list">' + feats.map(function (f) { return '<li><svg class="icon" aria-hidden="true"><use href="#i-check"/></svg>' + f + '</li>'; }).join('') + '</ul>' +
            '<p class="pkg__price"><span class="pkg__setup"><span translate="no">' + dolar(p.setup_cents) + '</span> <span class="pkg__unit">setup</span></span><span class="pkg__note">+ monthly subscription</span></p>' +
            '<a class="btn btn--navy shop-card__cta" href="comprar.html?p=' + p.code + '">Get started <svg class="icon" aria-hidden="true"><use href="#i-arrow"/></svg></a>';
          li.querySelector('h3').textContent = chaveNome(p);
          grid.insertBefore(li, antes);
          // o texto novo entra na lista de traduções e já sai no idioma da página
          var w = document.createTreeWalker(li, NodeFilter.SHOW_TEXT, null), n;
          while ((n = w.nextNode())) { if (!n.nodeValue.trim() || n.parentElement.closest('svg, [translate="no"]')) continue; var e = { node: n, key: n.nodeValue.replace(/\s+/g, ' ').trim(), lead: (n.nodeValue.match(/^\s*/) || [''])[0], trail: (n.nodeValue.match(/\s*$/) || [''])[0] }; textEntries.push(e); n.nodeValue = e.lead + tr(e.key) + e.trail; }
        });
      });
    }
    fetch(C.supabaseUrl + '/rest/v1/store_products?select=code,name,name_en,name_es,kind,price_cents,setup_cents,interval,status', H)
      .then(function (r) { if (!r.ok) throw new Error('catalog'); return r.json(); }).then(function (rows) {
        // pacote "Só por link" fica fora do site: só compra quem tem o endereço do carrinho
        rows = (rows || []).filter(function (p) { return p.status !== 'link'; });
        // pacote oculto ou deletado no Admin não vem na lista: o card dele some do site
        if (rows && rows.length) document.querySelectorAll('.shop-card[data-hide-missing]').forEach(function (card) { card.hidden = !rows.some(function (p) { return p.code === card.getAttribute('data-product'); }); });
        // pacote de fábrica renomeado no Admin: o cartão mostra o nome novo, no idioma da página, e o botão vira "Começar"
        (rows || []).forEach(function (p) {
          var card = p.name && document.querySelector('.shop-card.pkg[data-hide-missing][data-product="' + p.code + '"]'); if (!card) return;
          var troca = function (el, key) { var e = el && textEntries.filter(function (x) { return el.contains(x.node) && x.key; })[0]; if (e) { e.key = key; e.node.nodeValue = e.lead + tr(key) + e.trail; } };
          troca(card.querySelector('h3'), chaveNome(p)); troca(card.querySelector('.shop-card__cta'), 'Get started');
        });
        novosPacotes((rows || []).filter(function (p) { return p.kind === 'package' && p.name && p.status === 'active'; }));
        (rows || []).forEach(function (p) {
          var card = document.querySelector('.shop-card[data-product="' + p.code + '"]'); if (!card) return;
          var a = card.querySelector('[data-price]'); if (a) a.textContent = '$' + (p.price_cents / 100).toLocaleString('en-US', { minimumFractionDigits: p.price_cents % 100 ? 2 : 0 });
          var st = card.querySelector('[data-setup]'); if (st && p.setup_cents) st.textContent = '$' + (p.setup_cents / 100).toLocaleString('en-US', { minimumFractionDigits: p.setup_cents % 100 ? 2 : 0 });
          card.querySelectorAll('[data-int]').forEach(function (x) { x.hidden = x.getAttribute('data-int') !== p.interval; });
          // cards que seguem a situação da loja: "Em breve" (sem compra) ou "À venda"; escondido some do site
          if (card.hasAttribute('data-live')) {
            var vende = p.status === 'active';
            card.hidden = p.status === 'hidden';
            card.classList.toggle('shop-card--soon', !vende);
            card.querySelectorAll('[data-when]').forEach(function (x) { x.hidden = (x.getAttribute('data-when') === 'active') !== vende; });
          }
        });
        // serviços à la carte: os que estão à venda aparecem primeiro quando a página abre; os "Em breve" vêm depois, na ordem de sempre
        var trilho = document.getElementById('shop-track');
        if (trilho) {
          var cards = [].slice.call(trilho.children), vendem = cards.filter(function (c) { return c.hasAttribute('data-live') && !c.hidden && !c.classList.contains('shop-card--soon'); });
          if (vendem.length && vendem.length < cards.length) {
            vendem.concat(cards.filter(function (c) { return vendem.indexOf(c) < 0; })).forEach(function (c) { trilho.appendChild(c); });
            var zera = function () { trilho.scrollTo({ left: 0, behavior: 'auto' }); }; zera(); if (window.requestAnimationFrame) requestAnimationFrame(zera); setTimeout(zera, 120);
          }
        }
      }).catch(function () { /* keep the printed prices */ });
  })();

  // Comunidade: o link só aparece quando a página está ligada no admin
  (function () {
    var c = window.ENDEAVOR_CFG || {}; if (!c.supabaseUrl || !window.fetch) return;
    fetch(c.supabaseUrl + '/rest/v1/rpc/community_on', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: c.supabaseKey, Authorization: 'Bearer ' + c.supabaseKey }, body: '{}' })
      .then(function (r) { return r.ok ? r.json() : false; }).then(function (on) { if (on === true) document.querySelectorAll('.js-community-li').forEach(function (li) { li.hidden = false; }); }).catch(function () {});
  })();
})();
