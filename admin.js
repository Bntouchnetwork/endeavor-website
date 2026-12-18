/* Endeavor admin console: login + MFA, dashboard, CRM, scheduling and e-signature. */
(function () {
  'use strict';
  var CFG = window.ENDEAVOR_CFG;
  var AUTH_HASH = String(location.hash || '');
  var AUTH_TYPE = (AUTH_HASH.match(/[#&]type=(invite|recovery)/) || [])[1] || null;
  var AUTH_ERR = /[#&]error_code=/.test(AUTH_HASH);
  var sb = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseKey, { auth: { persistSession: true, autoRefreshToken: true } });
  var app = document.getElementById('app');
  var state = { settings: null, leads: [], bookings: [], envelopes: [] };

  /* ---------- helpers ---------- */
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  var STATUS_PT = { new: 'Novo', contacted: 'Contatado', qualified: 'Qualificado', proposal: 'Proposta', rejected: 'Proposta rejeitada', client: 'Cliente', partner: 'Virou parceiro', lost: 'Perdido',
    sent: 'Enviado', viewed: 'Visualizado', signed: 'Assinado', voided: 'Anulado', expired: 'Expirado',
    confirmed: 'Confirmado', cancelled: 'Cancelado', completed: 'Concluído', no_show: 'Não compareceu' };
  var SOURCE_PT = { contact_form: 'Formulário', booking: 'Agendamento', manual: 'Manual', partner: 'Parceiro', chat: 'Chat do site', instagram: 'Instagram', webinar: 'Live Webinar', whatsapp: 'WhatsApp' };
  var MEET_PT = { video: 'Vídeo', phone: 'Telefone', whatsapp: 'WhatsApp' };
  function badge(s) { return '<span class="badge badge--' + esc(s) + '">' + esc(STATUS_PT[s] || s) + '</span>'; }
  function tz() { return (state.settings && state.settings.timezone) || 'America/New_York'; }
  function fmtDT(iso, opts) {
    if (!iso) return '';
    return new Intl.DateTimeFormat((window.ADMIN_LOCALE || 'pt-BR'), Object.assign({ timeZone: tz(), dateStyle: 'short', timeStyle: 'short' }, opts || {})).format(new Date(iso));
  }
  function fmtDay(iso) { return new Intl.DateTimeFormat((window.ADMIN_LOCALE || 'pt-BR'), { timeZone: tz(), weekday: 'long', day: '2-digit', month: 'long' }).format(new Date(iso)); }
  function msg(el, text, kind) { if (!el) return; el.className = 'portal-alert portal-alert--' + (kind || 'info'); el.textContent = text || ''; }
  function errText(e) {
    var m = (e && (e.message || e.error_description || e.msg)) || String(e);
    if (/Invalid login credentials/i.test(m)) return 'E-mail ou senha incorretos.';
    if (/Email not confirmed/i.test(m)) return 'Confirme seu e-mail pelo link enviado pelo Supabase antes de entrar.';
    if (/Invalid TOTP|invalid.*code/i.test(m)) return 'Código inválido. Confira o horário do celular e tente de novo.';
    if (/Password should|weak.?password|pwned|leaked/i.test(m)) return 'Senha fraca. Use pelo menos 8 caracteres, com letras maiúsculas e minúsculas, números e um símbolo.';
    if (/same.?password|different from the old/i.test(m)) return 'A nova senha precisa ser diferente da atual.';
    if (/row-level security|permission denied/i.test(m)) return 'Sem permissão. Entre novamente com verificação em duas etapas.';
    return m;
  }
  function download(name, content, type) {
    var blob = content instanceof Blob ? content : new Blob([content], { type: type || 'text/plain' });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  async function sha256Hex(buf) {
    var d = await crypto.subtle.digest('SHA-256', buf);
    return Array.prototype.map.call(new Uint8Array(d), function (b) { return b.toString(16).padStart(2, '0'); }).join('');
  }
  function siteUrl(file) { try { if (/^(https?|file):/.test(location.protocol)) return new URL(file, location.href).href.split('#')[0]; } catch (e) { /* ignore */ } return 'https://endeavorbiz.com/' + file; }
  function copy(text, btn) {
    (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(function () {
      if (btn) { var t = btn.textContent; btn.textContent = 'Copiado ✓'; setTimeout(function () { btn.textContent = t; }, 1600); }
    }).catch(function () { window.prompt('Copie o link:', text); });
  }

  /* ---------- auth flow ---------- */
  var recoveryMode = !!AUTH_TYPE, pwShown = false;
  sb.auth.onAuthStateChange(function (ev) {
    if (!pwShown && (ev === 'PASSWORD_RECOVERY' || (recoveryMode && (ev === 'SIGNED_IN' || ev === 'INITIAL_SESSION')))) { recoveryMode = true; pwShown = true; renderNewPassword(AUTH_TYPE === 'invite'); return; }
    if (ev === 'SIGNED_OUT') { renderLogin(); }
  });
  if (recoveryMode) setTimeout(async function () { if (pwShown) return; var s = (await sb.auth.getSession()).data.session; pwShown = true; if (!s) { recoveryMode = false; renderForgot(true); } else renderNewPassword(AUTH_TYPE === 'invite'); }, 2500);
  document.getElementById('btn-signout').addEventListener('click', async function () { await sb.auth.signOut(); ERoute.set('', true); renderLogin(); });

  async function boot() {
    if (recoveryMode) return;
    var s = (await sb.auth.getSession()).data.session;
    if (!s) return renderLogin();
    var u = s.user;
    $('#topbar-user').hidden = false; $('#topbar-email').textContent = u.email;
    if (String(u.email).toLowerCase() !== String(CFG.adminEmail).toLowerCase()) {
      var ok = (await sb.rpc('is_admin_email')).data;
      if (!ok) return renderDenied(u.email);
    }
    var aal = (await sb.auth.mfa.getAuthenticatorAssuranceLevel()).data;
    if (!aal || aal.currentLevel !== 'aal2') return renderMfa();
    var isAdmin = (await sb.rpc('is_admin')).data;
    if (!isAdmin) return renderDenied(u.email);
    startConsole();
  }

  function authShell(inner) {
    $('#topbar-user').hidden = true;
    app.innerHTML = '<main class="portal-main portal-main--auth"><div class="auth portal-card">' + inner + '</div></main>';
  }

  function pwField(id, label, auto) {
    return '<div class="field"><label for="' + id + '">' + label + '</label><div class="pw-wrap"><input id="' + id + '" type="password" autocomplete="' + auto + '" required>' +
      '<button type="button" class="pw-eye" data-eye="' + id + '" aria-label="Mostrar senha" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" fill="none" stroke="currentColor" stroke-width="1.7"/><circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="1.7"/></svg></button></div></div>';
  }
  function wireEyes() { $$('[data-eye]').forEach(function (b) { b.onclick = function () { var i = document.getElementById(b.dataset.eye), on = i.type === 'password'; i.type = on ? 'text' : 'password'; b.setAttribute('aria-pressed', String(on)); }; }); }
  function renderLogin() {
    if (AUTH_ERR) { AUTH_ERR = false; history.replaceState(null, '', location.pathname); return renderForgot(true); }
    // login único: quem não está logado entra por login.html (o link de nova senha continua abrindo aqui)
    if (/^https?:$/.test(location.protocol) && !window.ENDEAVOR_NO_LOGIN_REDIRECT) return location.replace('login.html?out=admin');
    authShell(
      '<h1 class="portal-h1">Console Admin</h1><p class="portal-muted">Acesso restrito à equipe da Endeavor.</p>' +
      '<form class="portal-form" id="f-login" novalidate>' +
      '<div class="field"><label for="l-email">E-mail</label><input id="l-email" type="email" autocomplete="username" required></div>' +
      pwField('l-pass', 'Senha', 'current-password') +
      '<div class="portal-alert" id="l-msg" role="alert"></div>' +
      '<button class="btn btn--navy btn--block" type="submit">Entrar</button>' +
      '<p class="auth-links"><a href="#" id="l-forgot">Esqueci a senha</a></p></form>');
    wireEyes();
    var m = $('#l-msg');
    $('#f-login').addEventListener('submit', async function (e) {
      e.preventDefault();
      msg(m, 'Entrando…', 'info');
      var r = await sb.auth.signInWithPassword({ email: $('#l-email').value.trim(), password: $('#l-pass').value });
      if (r.error) return msg(m, errText(r.error), 'error');
      boot();
    });
    $('#l-forgot').addEventListener('click', function (e) { e.preventDefault(); renderForgot(false, $('#l-email').value.trim()); });
  }

  function renderForgot(expired, email) {
    authShell('<h1 class="portal-h1">Redefinir senha</h1><p class="portal-muted">Digite o seu e-mail. Vamos enviar um link para você criar uma nova senha.</p>' +
      (expired ? '<div class="portal-alert portal-alert--error" style="display:block">Este link expirou ou já foi usado. Peça um novo abaixo.</div>' : '') +
      '<form class="portal-form" id="f-forgot" novalidate><div class="field"><label for="fg-email">E-mail</label><input id="fg-email" type="email" autocomplete="username" required value="' + esc(email || '') + '"></div>' +
      '<div class="portal-alert" id="fg-msg" role="status"></div><button class="btn btn--navy btn--block" type="submit">Enviar link</button>' +
      '<p class="auth-links"><a href="#" id="fg-back">Voltar ao login</a></p></form>');
    $('#fg-back').addEventListener('click', function (e) { e.preventDefault(); renderLogin(); });
    $('#f-forgot').addEventListener('submit', async function (e) {
      e.preventDefault();
      var em = $('#fg-email').value.trim().toLowerCase(), m = $('#fg-msg');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(em)) return msg(m, 'Digite um e-mail válido.', 'error');
      var btn = this.querySelector('button[type=submit]'); if (btn.disabled) return; btn.disabled = true;
      var r = await sb.auth.resetPasswordForEmail(em, { redirectTo: siteUrl('admin.html') });
      var limited = r.error && /rate|limit|seconds/i.test(r.error.message);
      // same message whether or not the e-mail exists (no account enumeration); the address is echoed so typos are visible
      msg(m, limited ? errText(r.error) : 'Se ' + em + ' estiver cadastrado, você vai receber em alguns minutos um link para criar uma nova senha. Confira se o endereço está certo e olhe também o spam. Você pode pedir de novo em 60 segundos.', limited ? 'error' : 'ok');
      setTimeout(function () { btn.disabled = false; }, limited ? 5000 : 60000);
    });
  }

  function renderNewPassword(invite) {
    authShell('<h1 class="portal-h1">' + (invite ? 'Crie a sua senha' : 'Crie uma nova senha') + '</h1><p class="portal-muted">' + (invite ? 'Bem-vindo ao console da Endeavor. Depois da senha você ativa o código do celular.' : 'Escolha uma nova senha para a sua conta.') + '</p>' +
      '<form class="portal-form" id="f-np" novalidate>' + pwField('np', 'Nova senha (mín. 8 caracteres)', 'new-password') + pwField('np2', 'Confirme a senha', 'new-password') +
      '<div class="field" id="np-code-wrap" hidden><label for="np-code">Código do autenticador</label><input id="np-code" class="code-input" inputmode="numeric" autocomplete="one-time-code" maxlength="6">' +
      '<p class="portal-muted" style="font-size:.85rem;margin:.35rem 0 0">Sua conta usa verificação em duas etapas. Digite o código de 6 dígitos que aparece no Google Authenticator em "Endeavor Business Hub".</p></div>' +
      '<div class="portal-alert" id="np-msg" role="alert"></div><button class="btn btn--navy btn--block" type="submit">Salvar senha</button></form>');
    wireEyes();
    var showCode = function () { $('#np-code-wrap').hidden = false; };
    // accounts with two-step verification must confirm the code (AAL2) before Supabase accepts a new password
    sb.auth.mfa.getAuthenticatorAssuranceLevel().then(function (r) { var a = r.data; if (a && a.nextLevel === 'aal2' && a.currentLevel !== 'aal2') showCode(); }, function () {});
    $('#f-np').addEventListener('submit', async function (e) {
      e.preventDefault();
      var m = $('#np-msg'), p = $('#np').value; if (p.length < 8) return msg(m, 'Use pelo menos 8 caracteres.', 'error');
      if (p !== $('#np2').value) return msg(m, 'As senhas não são iguais.', 'error');
      var btn = this.querySelector('button[type=submit]'); btn.disabled = true;
      try {
        if (!$('#np-code-wrap').hidden) {
          var code = $('#np-code').value.replace(/\D/g, '');
          if (code.length !== 6) { $('#np-code').focus(); return msg(m, 'Digite o código de 6 dígitos do autenticador.', 'error'); }
          var f = ((await sb.auth.mfa.listFactors()).data || {}).totp || [], v = f.filter(function (x) { return x.status === 'verified'; })[0];
          if (v) { var cv = await sb.auth.mfa.challengeAndVerify({ factorId: v.id, code: code }); if (cv.error) return msg(m, errText(cv.error), 'error'); }
        }
        var r = await sb.auth.updateUser({ password: p });
        if (r.error) {
          if (/aal2/i.test(r.error.message)) { showCode(); $('#np-code').focus(); return msg(m, 'Digite o código do autenticador para confirmar a troca de senha.', 'error'); }
          return msg(m, errText(r.error), 'error');
        }
        recoveryMode = false; history.replaceState(null, '', location.pathname); boot();
      } finally { btn.disabled = false; }
    });
  }

  function renderDenied(email) {
    authShell('<h1 class="portal-h1">Acesso negado</h1><p>A conta <strong>' + esc(email) + '</strong> não tem permissão de administrador.</p>' +
      '<button class="btn btn--navy" type="button" id="d-out">Sair</button>');
    $('#d-out').addEventListener('click', async function () { await sb.auth.signOut(); renderLogin(); });
  }

  async function renderMfa() {
    var f = (await sb.auth.mfa.listFactors()).data || { totp: [], all: [] };
    var verified = (f.totp || []).filter(function (x) { return x.status === 'verified'; });
    if (verified.length) {
      authShell('<h1 class="portal-h1">Verificação em duas etapas</h1><p class="portal-muted">Digite o código de 6 dígitos do seu aplicativo autenticador.</p><p class="portal-muted" style="font-size:.88rem">Abra o Google Authenticator e use o código que aparece em <strong>Endeavor Business Hub</strong>. Perdeu o celular? Peça para resetar a verificação da conta no Supabase (Authentication → Users).</p>' +
        '<form class="portal-form" id="f-mfa"><div class="field"><label for="mfa-code">Código</label><input id="mfa-code" class="code-input" inputmode="numeric" autocomplete="one-time-code" maxlength="6" required></div>' +
        '<div class="portal-alert" id="mfa-msg" role="alert"></div><button class="btn btn--navy btn--block" type="submit">Verificar</button></form>');
      $('#mfa-code').focus();
      $('#f-mfa').addEventListener('submit', async function (e) {
        e.preventDefault();
        var r = await sb.auth.mfa.challengeAndVerify({ factorId: verified[0].id, code: $('#mfa-code').value.trim() });
        if (r.error) return msg($('#mfa-msg'), errText(r.error), 'error');
        boot();
      });
      return;
    }
    // remove abandoned, unverified factors, then enroll a new one
    for (var i = 0; i < (f.all || []).length; i++) { if (f.all[i].status !== 'verified') await sb.auth.mfa.unenroll({ factorId: f.all[i].id }); }
    var en = await sb.auth.mfa.enroll({ factorType: 'totp', issuer: 'Endeavor Business Hub', friendlyName: 'Endeavor Console ' + new Date().toISOString().slice(0, 10) });
    if (en.error) { authShell('<div class="portal-alert portal-alert--error">' + esc(errText(en.error)) + '</div>'); return; }
    authShell('<div class="enroll"><div class="enroll__info"><h1 class="portal-h1">Ative a verificação em duas etapas</h1>' +
      '<p class="portal-muted">Obrigatória para acessar o console.</p>' +
      '<ol class="mfa-steps"><li>Instale no celular o app gratuito <strong>Google Authenticator</strong> (<a href="' + EndeavorInvite.IOS + '" target="_blank" rel="noopener">iPhone</a> · <a href="' + EndeavorInvite.AND + '" target="_blank" rel="noopener">Android</a>). O ícone é um asterisco colorido.</li>' +
      '<li>No app, toque no <strong>+</strong> e escolha <strong>Ler código QR</strong>. Aponte a câmera para o código abaixo.</li>' +
      '<li>Digite o código de 6 dígitos que aparece no app (muda a cada 30 segundos) e clique em <strong>Ativar e entrar</strong>.</li></ol>' +
      '<p class="portal-muted enroll__key">Sem câmera? Digite esta chave no app: <span class="mono">' + esc(en.data.totp.secret) + '</span></p></div>' +
      '<div class="enroll__act"><div class="auth__qr"><img alt="QR code para o aplicativo autenticador" src="' + esc(en.data.totp.qr_code) + '"></div>' +
      '<form class="portal-form" id="f-enroll"><div class="field"><label for="en-code">Código de 6 dígitos</label><input id="en-code" class="code-input" inputmode="numeric" autocomplete="one-time-code" maxlength="6" required></div>' +
      '<div class="portal-alert" id="en-msg" role="alert"></div><button class="btn btn--navy btn--block" type="submit">Ativar e entrar</button></form></div></div>');
    $('.auth').classList.add('auth--wide');
    $('#f-enroll').addEventListener('submit', async function (e) {
      e.preventDefault();
      var r = await sb.auth.mfa.challengeAndVerify({ factorId: en.data.id, code: $('#en-code').value.trim() });
      if (r.error) return msg($('#en-msg'), errText(r.error), 'error');
      boot();
    });
  }

  /* ---------- console shell ---------- */
  var NAV = [
    ['dashboard', 'Dashboard', 'i-grid'], ['crm', 'CRM', 'i-users'], ['agenda', 'Agenda', 'i-cal'], ['webmeeting', 'Web Meeting', 'i-video'], ['webinar', 'Live Webinar', 'i-live'], ['whatsapp', 'WhatsApp Manager', 'i-wa'], ['linkedin', 'LinkedIn Manager', 'i-linkedin'], ['telefonia', 'Telefonia', 'i-phone'],
    ['assinaturas', 'Assinaturas', 'i-pen'], ['parceiros', 'Parceiros', 'i-handshake'], ['marketing', 'Marketing', 'i-mail'], ['instagram', 'Instagram', 'i-ig'], ['projetos', 'AI Projects', 'i-code'], ['comunidade', 'Comunidade', 'i-users'], ['sites', 'Sites', 'i-globe'], ['regagent', 'Registered Agent', 'i-inbox'], ['financiamento', 'Capital', 'i-bank'], ['addons', 'Add-ons', 'i-plus'], ['agentes', 'Agentes IA', 'i-bot'], ['hubai', 'Hub AI', 'i-db'], ['conectores', 'Conectores', 'i-link'], ['bookkeeping', 'Bookkeeping', 'i-book'], ['pagamentos', 'Pagamentos', 'i-card'], ['compliance', 'Compliance', 'i-shield'], ['emails', 'Teste de e-mails', 'i-mail'], ['config', 'Configurações', 'i-gear']];

  function startConsole() {
    $('#topbar-user').hidden = false;
    document.body.classList.add('app-shell');
    app.innerHTML = '<div class="console" id="console"><nav class="console__nav" id="console-nav" aria-label="Console"><div class="console__nav-title">Endeavor Console</div><ul>' +
      NAV.map(function (n) { return '<li><a href="#/' + n[0] + '" data-view="' + n[0] + '"><svg class="icon" aria-hidden="true"><use href="#' + n[2] + '"/></svg>' + n[1] + '</a></li>'; }).join('') +
      '</ul><div class="console__nav-foot">' + (window.ENDEAVOR_FOOT ? ENDEAVOR_FOOT() : 'Endeavor Business Hub') + '<br>Acesso restrito</div></nav><div class="nav-backdrop" id="nav-backdrop"></div><main class="console__content" id="view" tabindex="-1"></main></div>' +
      '<div class="overlay" id="overlay" hidden></div>';
    // menu da esquerda fixo: a altura de cada item acompanha a janela; se nem assim couber, os itens vão para duas colunas. No celular o menu abre por cima e rola normalmente.
    var fitNav = function () {
      var nav = $('#console-nav'), ul = nav && nav.querySelector('ul'); if (!ul) return;
      nav.classList.remove('nav-fit', 'nav-2col', 'nav-compacto'); ul.style.removeProperty('--nav-h');
      if (window.innerWidth < 1000) return;
      var n = ul.children.length, pe = nav.querySelector('.console__nav-foot'), ti = nav.querySelector('.console__nav-title');
      var livre = function () { var cs = getComputedStyle(nav); return nav.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - (pe ? pe.offsetHeight : 0) - (ti ? ti.offsetHeight : 0) - 12; };
      var h = Math.floor(livre() / n) - 2;
      if (h >= 42) return;                                   // cabe no tamanho normal
      nav.classList.add('nav-fit'); h = Math.floor(livre() / n) - 2;   // no modo compacto o rodapé e as margens encolhem
      if (h < 20) { nav.classList.add('nav-2col'); h = Math.floor(livre() / Math.ceil(n / 2)) - 2; if (h < 27) nav.classList.add('nav-compacto'); }
      ul.style.setProperty('--nav-h', Math.max(20, Math.min(h, 41)) + 'px');
    };
    fitNav(); if (!window.__fitNavOn) { window.__fitNavOn = true; window.addEventListener('resize', function () { if (document.getElementById('console-nav')) fitNav(); }); }
    var tgl = $('#nav-toggle'), con = $('#console');
    tgl.hidden = false;
    function setNav(open) { con.classList.toggle('nav-open', open); tgl.setAttribute('aria-expanded', String(open)); tgl.setAttribute('aria-label', open ? 'Fechar menu' : 'Abrir menu'); }
    tgl.onclick = function () { setNav(!con.classList.contains('nav-open')); if (con.classList.contains('nav-open')) { var a = $('.console__nav a'); if (a) a.focus(); } };
    $('#nav-backdrop').onclick = function () { setNav(false); };
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && con.classList.contains('nav-open')) { setNav(false); tgl.focus(); } });
    window.addEventListener('hashchange', function () { setNav(false); route(); });
    loadSettings().then(route);
    if (window.AdminPayments && AdminPayments.bell) AdminPayments.bell(clientsCtx());
    if (window.AdminOA) AdminOA.subscribe(clientsCtx());
  }
  async function loadSettings() { var r = await sb.from('booking_settings').select('*').eq('id', 1).single(); if (!r.error) state.settings = r.data; }

  function route() {
    var v = (ERoute.get().replace(/^#\/?/, '') || 'dashboard').split('?')[0];
    if (v !== 'clientes' && !NAV.some(function (n) { return n[0] === v; })) v = 'dashboard';
    var navV = v === 'clientes' ? 'crm' : v; // client pages live inside the CRM
    $$('.console__nav a').forEach(function (a) { if (a.dataset.view === navV) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    var view = $('#view'); if (!view) return;
    view.classList.remove('is-editor'); view.innerHTML = '<p class="portal-muted">Carregando…</p>'; view.scrollTop = 0;
    ({ dashboard: viewDashboard, crm: viewCrm, clientes: viewClients, agenda: viewAgenda, assinaturas: viewEnvelopes, parceiros: viewPartners, marketing: viewMarketing, instagram: viewInstagram, bookkeeping: viewBooks, agentes: viewAgents, pagamentos: viewPayments, compliance: viewCompliance, config: viewConfig,
      regagent: function (vw) { return window.EAdminRegAgent ? EAdminRegAgent.view(vw, clientsCtx()) : Promise.reject(new Error('O módulo Registered Agent não carregou. Recarregue a página.')); },
      financiamento: function (vw) { return window.EAdminLoans ? EAdminLoans.view(vw, clientsCtx()) : Promise.reject(new Error('O módulo Financiamento não carregou. Recarregue a página.')); },
      sites: function (vw) { return window.EAdminSites ? EAdminSites.view(vw, clientsCtx()) : Promise.reject(new Error('O módulo Sites não carregou. Recarregue a página.')); },
      comunidade: function (vw) { return window.EAdminCommunity ? EAdminCommunity.view(vw, clientsCtx()) : Promise.reject(new Error('O módulo Comunidade não carregou. Recarregue a página.')); },
      projetos: function (vw) { return AdminProjects.projects(vw, clientsCtx()); }, conectores: function (vw) { return AdminProjects.connectors(vw, clientsCtx()); }, hubai: function (vw) { return AdminProjects.hub(vw, clientsCtx()); }, emails: function (vw) { return window.AdminEmails ? AdminEmails.render(vw, clientsCtx()) : Promise.reject(new Error('A tela de teste de e-mails não carregou. Recarregue a página.')); },
      webmeeting: function (vw) { return window.EMeetPanel ? EMeetPanel.render(vw, clientsCtx(), { scope: 'admin' }) : Promise.reject(new Error('O módulo Web Meeting não carregou. Recarregue a página.')); },
      webinar: function (vw) { return window.EWebinarPanel ? EWebinarPanel.render(vw, clientsCtx(), { scope: 'admin' }) : Promise.reject(new Error('O módulo Live Webinar não carregou. Recarregue a página.')); },
      addons: function (vw) { return window.EAddonsAdmin ? EAddonsAdmin.render(vw, clientsCtx()) : Promise.reject(new Error('O módulo Add-ons não carregou. Recarregue a página.')); },
      telefonia: function (vw) { return window.ETelAdmin ? ETelAdmin.render(vw, clientsCtx()) : Promise.reject(new Error('O módulo Telefonia não carregou. Recarregue a página.')); },
      linkedin: function (vw) { return window.ELiPanel ? ELiPanel.render(vw, clientsCtx(), { scope: 'admin' }) : Promise.reject(new Error('O módulo LinkedIn Manager não carregou. Recarregue a página.')); },
      whatsapp: function (vw) { var cl = (location.hash.match(/[?&]cliente=([0-9a-f-]{36})/) || [])[1]; return window.EWaPanel ? EWaPanel.render(vw, clientsCtx(), { scope: 'admin', clientId: cl }) : Promise.reject(new Error('O módulo WhatsApp Manager não carregou. Recarregue a página.')); } })[v](view).catch(function (e) {
      view.innerHTML = '<div class="portal-alert portal-alert--error">' + esc(errText(e)) + '</div>';
    });
  }
  async function q(promise) { var r = await promise; if (r.error) throw r.error; return r.data; }

  /* ---------- overlay ---------- */
  function openOverlay(html, center) {
    var o = $('#overlay');
    o.className = 'overlay' + (center ? ' overlay--center' : '');
    o.innerHTML = '<div class="' + (center ? 'modal' : 'drawer') + '" role="dialog" aria-modal="true">' + html + '</div>';
    o.hidden = false;
    var first = o.querySelector('input,select,textarea,button'); if (first) first.focus();
    o.onclick = function (e) { if (e.target === o) closeOverlay(); };
    $$('.close-x', o).forEach(function (b) { b.onclick = closeOverlay; });
    document.onkeydown = function (e) { if (e.key === 'Escape') closeOverlay(); };
    return o;
  }
  function closeOverlay() { var o = $('#overlay'); o.hidden = true; o.innerHTML = ''; document.onkeydown = null; }

  /* ---------- dashboard ---------- */
  async function viewDashboard(view) {
    var now = new Date(), week = new Date(now - 7 * 864e5).toISOString(), month = new Date(now - 30 * 864e5).toISOString();
    var res = await Promise.all([
      q(sb.from('leads').select('id,name,email,assistance,source,status,created_at').order('created_at', { ascending: false }).limit(6)),
      q(sb.from('leads').select('id', { count: 'exact', head: true }).gte('created_at', week)).catch(function () { return null; }),
      q(sb.from('bookings').select('*').eq('status', 'confirmed').gte('starts_at', now.toISOString()).order('starts_at').limit(6)),
      q(sb.from('envelopes').select('id,status,title,signer_name,signed_at,created_at').order('created_at', { ascending: false }).limit(50))
    ]);
    var newLeads = (await sb.from('leads').select('id', { count: 'exact', head: true }).gte('created_at', week)).count || 0;
    var upcoming = (await sb.from('bookings').select('id', { count: 'exact', head: true }).eq('status', 'confirmed').gte('starts_at', now.toISOString())).count || 0;
    var envs = res[3];
    var pending = envs.filter(function (e) { return e.status === 'sent' || e.status === 'viewed'; }).length;
    var signed30 = envs.filter(function (e) { return e.status === 'signed' && e.signed_at >= month; }).length;
    var schedUrl = siteUrl('schedule.html');
    view.innerHTML =
      '<div class="console__head"><div><h1>Dashboard</h1><p class="portal-muted">' + esc(new Intl.DateTimeFormat((window.ADMIN_LOCALE || 'pt-BR'), { dateStyle: 'full' }).format(now)) + '</p></div></div>' +
      '<div class="dash"><div>' +
        '<div id="dash-next" style="margin-bottom:1.25rem"></div>' +
        '<div class="kpis">' +
          kpi('Novos leads (7 dias)', newLeads) + kpi('Próximos agendamentos', upcoming) + kpi('Assinaturas pendentes', pending) + kpi('Assinados (30 dias)', signed30) +
        '</div>' +
        '<section class="portal-card" style="margin-top:1.5rem"><h2 class="portal-h2">Próximos agendamentos</h2>' +
          (res[2].length ? '<ul class="list">' + res[2].map(function (b) {
            return '<li><div class="list__main"><strong>' + esc(fmtDT(b.starts_at)) + ' · ' + esc(b.name) + '</strong><span>' + esc(b.topic || '') + ' · ' + esc(MEET_PT[b.meeting_type] || '') + ' · ' + esc(b.email) + '</span></div>' + badge(b.status) + '</li>';
          }).join('') + '</ul>' : '<p class="empty">Nenhum agendamento futuro.</p>') +
          '<a class="btn btn--ghost btn--xs" href="#/agenda">Abrir agenda</a></section>' +
        '<section class="portal-card"><h2 class="portal-h2">Leads recentes</h2>' +
          (res[0].length ? '<ul class="list">' + res[0].map(function (l) {
            return '<li><div class="list__main"><strong>' + esc(l.name) + '</strong><span>' + esc(l.email) + ' · ' + esc(l.assistance || '') + ' · ' + esc(SOURCE_PT[l.source]) + ' · ' + esc(fmtDT(l.created_at)) + '</span></div>' + badge(l.status) + '</li>';
          }).join('') + '</ul>' : '<p class="empty">Nenhum lead ainda.</p>') +
          '<a class="btn btn--ghost btn--xs" href="#/crm">Abrir CRM</a></section>' +
      '</div>' +
      '<aside class="links-panel portal-card" aria-label="Links rápidos"><h2 class="portal-h2">Links rápidos</h2><ul>' +
        '<li><a href="#/assinaturas?novo=1"><svg class="icon" aria-hidden="true"><use href="#i-plus"/></svg>Enviar documento para assinatura</a></li>' +
        '<li><a href="#/crm?novo=1"><svg class="icon" aria-hidden="true"><use href="#i-plus"/></svg>Adicionar lead</a></li>' +
        '<li><a href="#/crm?cliente=1"><svg class="icon" aria-hidden="true"><use href="#i-brief"/></svg>Novo cliente no portal</a></li>' +
        '<li><button type="button" id="ql-copy"><svg class="icon" aria-hidden="true"><use href="#i-link"/></svg>Copiar link de agendamento</button></li>' +
        '<li><a href="schedule.html" target="_blank" rel="noopener"><svg class="icon" aria-hidden="true"><use href="#i-cal"/></svg>Página pública de agendamento</a></li>' +
        '<li><a href="#/agenda?tab=disp"><svg class="icon" aria-hidden="true"><use href="#i-gear"/></svg>Definir dias e horários</a></li>' +
        '<li><button type="button" id="ql-csv"><svg class="icon" aria-hidden="true"><use href="#i-down"/></svg>Exportar CRM (CSV)</button></li>' +
        '<li><a href="index.html" target="_blank" rel="noopener"><svg class="icon" aria-hidden="true"><use href="#i-globe"/></svg>Ver o site</a></li>' +
        '<li><a href="https://supabase.com/dashboard/project/onaewjlozioderwlvgfm" target="_blank" rel="noopener"><svg class="icon" aria-hidden="true"><use href="#i-db"/></svg>Banco de dados (Supabase)</a></li>' +
        '<li><a href="https://us-east-2.console.aws.amazon.com/ses/home?region=us-east-2#/account" target="_blank" rel="noopener"><svg class="icon" aria-hidden="true"><use href="#i-mail"/></svg>Envio de e-mails (Amazon SES)</a></li>' +
        '<li><a href="https://github.com/Bntouchnetwork/endeavor-website" target="_blank" rel="noopener"><svg class="icon" aria-hidden="true"><use href="#i-code"/></svg>Código do site (GitHub)</a></li>' +
        '<li><a href="https://platform.claude.com/" target="_blank" rel="noopener"><svg class="icon" aria-hidden="true"><use href="#i-code"/></svg>IA (Claude Console)</a></li>' +
      '</ul></aside></div>';
    $('#ql-copy').addEventListener('click', function (e) { copy(schedUrl, e.currentTarget); });
    if (window.AdminCRM) sb.from('leads').select('*').order('created_at', { ascending: false }).limit(1000).then(function (r) { state.leads = r.data || []; return AdminCRM.nextActions(clientsCtx(), $('#dash-next'), state.leads, function (lid) { ERoute.go('#/crm?lead=' + lid); }); }).catch(function (e) { console.error(e); });
    $('#ql-csv').addEventListener('click', exportCsv);
  }
  function kpi(label, value) { return '<div class="kpi"><div class="kpi__label">' + esc(label) + '</div><div class="kpi__value">' + esc(value) + '</div></div>'; }

  async function exportCsv() {
    var rows = await q(sb.from('leads').select('*').order('created_at', { ascending: false }).limit(5000));
    var cols = ['created_at', 'name', 'email', 'phone', 'country', 'company', 'assistance', 'source', 'status', 'marketing_consent', 'language', 'message', 'notes'];
    var csv = cols.join(',') + '\n' + rows.map(function (r) {
      return cols.map(function (c) { var v = r[c] == null ? '' : String(r[c]); if (/^[=+\-@]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; }).join(',');
    }).join('\n');
    download('endeavor-crm-' + new Date().toISOString().slice(0, 10) + '.csv', '﻿' + csv, 'text/csv;charset=utf-8');
  }

  /* ---------- CRM ---------- */
  // CRM types and the statuses of each type
  var KIND_PT = { lead: 'Lead', prospect: 'Prospect', partner: 'Parceiro (prospect)', client: 'Cliente' };
  var KIND_ST = { lead: ['new', 'contacted', 'lost'], prospect: ['qualified', 'proposal', 'rejected', 'lost'], partner: ['new', 'contacted', 'qualified', 'partner', 'lost'], client: ['active', 'archived'] };
  var CST_PT = { active: 'Ativo', archived: 'Arquivado' };
  function kindOf(l) { return l.status === 'client' ? 'client' : l.kind === 'partner' || l.status === 'partner' ? 'partner' : /qualified|proposal|rejected/.test(l.status) ? 'prospect' : /new|contacted/.test(l.status) ? 'lead' : (l.kind === 'prospect' ? 'prospect' : 'lead'); }
  function stLabel(st) { return CST_PT[st] || STATUS_PT[st] || st; }
  function crmBadges(kind, st) {
    return '<span class="pill pill--kind-' + kind + '">' + KIND_PT[kind] + '</span> <span class="badge badge--' + (st === 'active' ? 'client' : st === 'archived' ? 'lost' : esc(st)) + '">' + esc(stLabel(st)) + '</span>';
  }

  async function viewCrm(view) {
    var res = await Promise.all([
      q(sb.from('leads').select('*').order('created_at', { ascending: false }).limit(1000)),
      q(sb.from('clients').select('*').not('status', 'in', '(prospect,internal)').order('created_at', { ascending: false })),
      q(sb.from('companies').select('id, client_id')),
      q(sb.from('compliance_items').select('client_id, due_date, status').neq('status', 'done').neq('status', 'not_applicable'))
    ]);
    state.leads = res[0]; state.clients = res[1];
    var cos = res[2], dls = res[3], linked = {};
    state.clients.forEach(function (c) { if (c.lead_id) linked[c.lead_id] = c; });
    var today = new Date(); today.setHours(0, 0, 0, 0);
    var soon = function (cid) { return dls.filter(function (d) { return d.client_id === cid && (new Date(d.due_date + 'T00:00:00') - today) / 864e5 <= 30; }).length; };
    var rows = state.clients.map(function (c) {
      var l = state.leads.find(function (x) { return x.id === c.lead_id; }) || {};
      var n = cos.filter(function (x) { return x.client_id === c.id; }).length, d = soon(c.id);
      return { ref: 'client', id: c.id, at: c.created_at || l.created_at, name: c.name, sub: l.company || '', email: c.primary_email, phone: c.phone || l.phone || '', country: l.country || '',
        info: (n ? n + (n === 1 ? ' empresa' : ' empresas') : 'Sem empresa ainda') + (d ? ' · ' + d + ' prazo' + (d > 1 ? 's' : '') + ' em 30 dias' : ''), source: l.source || 'manual', kind: 'client', status: c.status === 'active' ? 'active' : 'archived' };
    }).concat(state.leads.filter(function (l) { return !linked[l.id]; }).map(function (l) {
      var k = kindOf(l);
      return { ref: 'lead', id: l.id, at: l.created_at, name: l.name, sub: l.company || '', email: l.email, phone: l.phone || '', country: l.country || '', info: (k === 'client' ? 'Sem conta no portal · ' : '') + (l.assistance || ''), source: l.source, kind: k, status: k === 'client' ? 'active' : l.status };
    })).sort(function (x, y) { return String(y.at || '').localeCompare(String(x.at || '')); });

    view.innerHTML = '<div class="console__head"><div><h1>CRM</h1><p class="portal-muted">Leads, prospects e clientes. Em <strong>Novo</strong> você escolhe o tipo; como Cliente, a conta do portal é criada e o convite sai na hora.</p></div>' +
      '<div class="portal-btn-row"><button class="btn btn--ghost btn--xs" type="button" id="crm-auto">Automações</button><button class="btn btn--ghost btn--xs" type="button" id="crm-csv">Exportar CSV</button><button class="btn btn--ghost btn--xs" type="button" id="crm-newco">Nova empresa</button><button class="btn btn--navy btn--xs" type="button" id="crm-new">Novo</button></div></div>' +
      '<div id="crm-next"></div>' +
      '<div class="toolbar"><input type="search" id="crm-q" placeholder="Buscar nome, e-mail, empresa…" aria-label="Buscar">' +
      '<select id="crm-kind" aria-label="Filtrar por tipo"><option value="">Todos os tipos</option>' + Object.keys(KIND_PT).map(function (k) { return '<option value="' + k + '">' + KIND_PT[k] + '</option>'; }).join('') + '</select>' +
      '<select id="crm-status" aria-label="Filtrar por status"></select>' +
      '<select id="crm-source" aria-label="Filtrar por origem"><option value="">Todas as origens</option><option value="contact_form">Formulário</option><option value="booking">Agendamento</option><option value="manual">Manual</option><option value="chat">Chat do site</option><option value="partner">Parceiro</option><option value="webinar">Live Webinar</option><option value="whatsapp">WhatsApp</option></select></div>' +
      '<div class="table-wrap"><table class="data"><thead><tr><th>Data</th><th>Nome</th><th>Contato</th><th>Assistência / empresas</th><th>Origem</th><th>Tipo e status</th></tr></thead><tbody id="crm-body"></tbody></table></div>';
    function fillStatus() {
      var k = $('#crm-kind').value, cur = $('#crm-status').value;
      var list = k ? KIND_ST[k] : ['new', 'contacted', 'qualified', 'proposal', 'rejected', 'lost', 'active', 'archived'];
      $('#crm-status').innerHTML = '<option value="">Todos os status</option>' + list.map(function (x) { return '<option value="' + x + '">' + stLabel(x) + '</option>'; }).join('');
      if (list.indexOf(cur) > -1) $('#crm-status').value = cur;
    }
    var pre = (ERoute.get().match(/[?&](?:tipo|status)=([a-z]+)/) || [])[1]; if (pre) $('#crm-kind').value = KIND_PT[pre] ? pre : '';
    fillStatus();
    function draw() {
      var term = $('#crm-q').value.trim().toLowerCase(), k = $('#crm-kind').value, st = $('#crm-status').value, so = $('#crm-source').value;
      var list = rows.filter(function (r) {
        return (!k || r.kind === k) && (!st || r.status === st) && (!so || r.source === so) &&
          (!term || [r.name, r.email, r.sub, r.phone, r.country].join(' ').toLowerCase().indexOf(term) > -1);
      });
      $('#crm-body').innerHTML = list.length ? list.map(function (r) {
        return '<tr data-ref="' + r.ref + '" data-id="' + esc(r.id) + '" tabindex="0"><td>' + esc(fmtDT(r.at, { timeStyle: undefined })) + '</td><td><strong>' + esc(r.name) + '</strong><span class="sub">' + esc(r.sub) + '</span></td>' +
          '<td>' + esc(r.email) + '<span class="sub">' + esc(r.phone) + ' ' + esc(r.country) + '</span></td><td>' + esc(r.info) + '</td><td>' + esc(SOURCE_PT[r.source] || '') + '</td><td class="crm-st">' + crmBadges(r.kind, r.status) + '</td></tr>';
      }).join('') : '<tr><td colspan="6" class="empty">Nada encontrado.</td></tr>';
      $$('#crm-body tr[data-id]').forEach(function (tr) {
        var go = function () { if (tr.dataset.ref === 'client') openClientCard(tr.dataset.id); else openLead(tr.dataset.id); };
        tr.onclick = go; tr.onkeydown = function (e) { if (e.key === 'Enter') go(); };
      });
    }
    $('#crm-kind').addEventListener('input', function () { fillStatus(); draw(); });
    ['#crm-q', '#crm-status', '#crm-source'].forEach(function (x) { $(x).addEventListener('input', draw); });
    $('#crm-csv').addEventListener('click', exportCsv);
    $('#crm-new').addEventListener('click', function () { openLead(null); });
    $('#crm-newco').addEventListener('click', function () { openNewCompany(); });
    $('#crm-auto').addEventListener('click', function () { AdminCRM.automations(clientsCtx()); });
    draw();
    if (window.AdminCRM) AdminCRM.nextActions(clientsCtx(), $('#crm-next'), state.leads, function (id) { openLead(id); }).catch(function (e) { console.error(e); });
    if (/[?&]auto=1/.test(ERoute.get()) && window.AdminCRM) AdminCRM.automations(clientsCtx());
    if (/novo=1/.test(ERoute.get())) openLead(null);
    if (/cliente=1/.test(ERoute.get())) openLead(null, 'client');
    var lq = (ERoute.get().match(/[?&]lead=([0-9a-f-]{36})/) || [])[1]; if (lq && state.leads.some(function (x) { return x.id === lq; })) openLead(lq);
    var cq = (ERoute.get().match(/[?&]card=([0-9a-f-]{36})/) || [])[1]; if (cq) openClientCard(cq);
  }

  /* A company that already exists. It does not go through the formation flow:
     no stages, no document requests. It is recorded as it stands today. */
  async function openNewCompany() {
    if (!window.AdminClients) return;
    var ctx = clientsCtx();
    var clients = [];
    try { clients = await AdminClients.pickClients(ctx); } catch (err) { clients = []; }
    var o = openOverlay('<div class="drawer__head"><div><h2 class="portal-h2" style="margin:0">Nova empresa</h2>' +
      '<p class="portal-muted">Empresa que já existe. Entra como ativa, sem passar pelas etapas de formação.</p></div>' +
      '<button class="close-x" type="button" aria-label="Fechar">×</button></div>' +
      '<form class="portal-form" id="nco-form" novalidate>' +
      '<div class="field"><label for="nco-client">De quem é a empresa</label><select id="nco-client">' +
        '<option value="">— criar um cliente novo —</option>' +
        clients.map(function (c) { return '<option value="' + c.id + '">' + esc(c.name) +
          (c.primary_email ? ' · ' + esc(c.primary_email) : '') + '</option>'; }).join('') +
      '</select></div>' +
      '<div id="nco-new"><div class="portal-grid2">' +
        fld('nco-name', 'Nome do cliente', '', 'text') + fld('nco-email', 'E-mail do titular', '', 'email') +
      '</div><p class="portal-muted" style="font-size:.84rem;margin:-.2rem 0 .6rem">' +
        'O cliente é criado sem convite. Mande o acesso depois, pelo card dele, se fizer sentido.</p></div>' +
      '<div class="portal-alert" id="nco-msg" role="alert"></div>' +
      '<button class="btn btn--navy" type="submit">Continuar para os dados da empresa</button></form>');

    var sel = $('#nco-client', o), novo = $('#nco-new', o);
    var sync = function () { novo.hidden = !!sel.value; };
    sel.onchange = sync; sync();

    $('#nco-form', o).onsubmit = async function (e) {
      e.preventDefault();
      var m = $('#nco-msg', o);
      try {
        var client;
        if (sel.value) {
          client = clients.find(function (c) { return c.id === sel.value; });
        } else {
          var nome = $('#nco-name', o).value.trim(), mail = $('#nco-email', o).value.trim().toLowerCase();
          if (nome.length < 2) return msg(m, 'Dê um nome ao cliente.', 'error');
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(mail)) return msg(m, 'Informe um e-mail válido para o titular.', 'error');
          msg(m, 'Criando o cliente…', 'info');
          var done = await AdminClients.createAccount(ctx, { name: nome, email: mail, lang: 'pt', invite: false });
          client = done.client;
        }
        if (!client) return msg(m, 'Escolha um cliente ou crie um novo.', 'error');
        closeOverlay();
        /* the company form, already set to a company that exists and is operating */
        AdminClients.companyForm(ctx, client, { state: 'FL', entity_type: 'llc_foreign', status: 'active',
          stage: 'approved', fiscal_year_end: '12-31', registered_agent: 'Endeavor Business Hub' });
      } catch (err) { msg(m, errText(err), 'error'); }
    };
  }

  /* card for a new contact, a lead or a prospect; choosing Cliente creates the portal account and sends the invite */
  async function openLead(id, kindPre) {
    var l = id ? state.leads.find(function (x) { return x.id === id; }) : { status: 'new', source: 'manual', language: 'pt' };
    var kind0 = kindPre || kindOf(l);
    var related = id ? await Promise.all([
      q(sb.from('bookings').select('*').eq('lead_id', id).order('starts_at', { ascending: false })),
      q(sb.from('envelopes').select('id,title,status,created_at').eq('lead_id', id).order('created_at', { ascending: false }))
    ]) : [[], []];
    var o = openOverlay('<div class="drawer__head"><div><h2 class="portal-h2" style="margin:0">' + (id ? esc(l.name) : 'Novo') + '</h2>' +
      (id ? '<p class="portal-muted">' + esc(SOURCE_PT[l.source]) + ' · ' + esc(fmtDT(l.created_at)) + (l.marketing_consent ? ' · Aceitou marketing' : '') + '</p>' : '') + '</div><button class="close-x" type="button" aria-label="Fechar">×</button></div>' +
      '<form class="portal-form" id="lead-form" novalidate>' +
      '<div class="portal-grid2">' +
        '<div class="field"><label for="ld-kind">Tipo</label><select id="ld-kind">' + Object.keys(KIND_PT).map(function (k) { return '<option value="' + k + '"' + (k === kind0 ? ' selected' : '') + '>' + KIND_PT[k] + '</option>'; }).join('') + '</select></div>' +
        '<div class="field"><label for="ld-status">Status</label><select id="ld-status"></select></div>' +
        fld('ld-name', 'Nome', l.name, 'text', true) + fld('ld-email', 'E-mail', l.email, 'email') + fld('ld-email2', 'Segundo e-mail', l.email2, 'email') +
        fld('ld-phone', 'Telefone', l.phone, 'tel') + fld('ld-country', 'País', l.country) +
        fld('ld-company', 'Empresa', l.company) + fld('ld-assist', 'Assistência', l.assistance) +
        '<div class="field"><label for="ld-lang">Idioma</label><select id="ld-lang"><option value="pt">Português</option><option value="en">English</option><option value="es">Español</option></select></div>' +
      '</div>' +
      '<div id="ld-client" class="portal-card ld-client" hidden><div class="check-row"><input type="checkbox" id="ld-inv" checked><label for="ld-inv">Enviar agora o convite de acesso ao portal (link para criar a senha)</label></div>' +
        '<p class="portal-muted" style="font-size:.86rem;margin:.4rem 0 0">A conta é criada sem empresa. A empresa e os prazos você adiciona depois, no card do cliente, quando a empresa for registrada.</p></div>' +
      (id && l.message ? '<div class="field"><span class="portal-muted">Mensagem enviada</span><p style="white-space:pre-wrap;margin:0">' + esc(l.message) + '</p></div>' : '') +
      '<div class="field"><label for="ld-notes">Notas internas</label><textarea id="ld-notes" rows="4">' + esc(l.notes || '') + '</textarea></div>' +
      '<div class="portal-alert" id="ld-msg" role="alert"></div>' +
      '<div class="portal-btn-row"><button class="btn btn--navy" type="submit">Salvar</button>' +
      (id ? '<a class="btn btn--ghost" href="#/assinaturas?novo=1&lead=' + esc(id) + '">Enviar documento</a>' : '') + (id && (kind0 === 'lead' || kind0 === 'prospect') ? '<button class="btn btn--gold" type="button" id="ld-prop">Enviar proposta</button>' : '') + (id && kind0 === 'partner' && !l.partner_id ? '<a class="btn btn--ghost" id="ld-mkpartner" href="#/parceiros?novo=1&lead=' + esc(id) + '">Criar parceiro e enviar convite</a>' : '') + '</div></form>' +
      (id ? '<div id="ld-crm" style="margin-top:1.25rem"></div>' : '') +
      (id ? '<h3 style="margin-top:1.5rem">Agendamentos</h3>' + (related[0].length ? '<ul class="list">' + related[0].map(function (b) { return '<li><div class="list__main"><strong>' + esc(fmtDT(b.starts_at)) + '</strong><span>' + esc(b.topic || '') + '</span></div>' + badge(b.status) + '</li>'; }).join('') + '</ul>' : '<p class="empty">Nenhum.</p>') +
        '<h3>Documentos</h3>' + (related[1].length ? '<ul class="list">' + related[1].map(function (e) { return '<li><div class="list__main"><strong>' + esc(e.title) + '</strong><span>' + esc(fmtDT(e.created_at)) + '</span></div>' + badge(e.status) + '</li>'; }).join('') + '</ul>' : '<p class="empty">Nenhum.</p>') : ''));
    $('#ld-lang', o).value = l.language && /^(pt|en|es)$/.test(l.language) ? l.language : 'pt';
    var kSel = $('#ld-kind', o), sSel = $('#ld-status', o), save = $('#lead-form button[type=submit]', o);
    function sync() {
      var k = kSel.value, cur = sSel.value || (k === kindOf(l) ? (k === 'client' ? 'active' : l.status) : '');
      sSel.innerHTML = KIND_ST[k].map(function (x) { return '<option value="' + x + '">' + stLabel(x) + '</option>'; }).join('');
      if (KIND_ST[k].indexOf(cur) > -1) sSel.value = cur;
      $('#ld-client', o).hidden = k !== 'client';
      save.textContent = k === 'client' ? 'Salvar e criar conta do cliente' : 'Salvar';
    }
    kSel.onchange = function () { sSel.value = ''; sync(); }; sync();
    if (id && window.AdminCRM) AdminCRM.leadPanel(clientsCtx(), l, $('#ld-crm', o), function (r) { if (KIND_ST[r.kind]) { kSel.value = r.kind; sSel.value = ''; sync(); if (KIND_ST[r.kind].indexOf(r.status) > -1) sSel.value = r.status; } }).catch(function (e) { console.error(e); });
    if ($('#ld-mkpartner', o)) $('#ld-mkpartner', o).onclick = function () { closeOverlay(); };
    // lead -> prospect: a prospect record holds the proposal; it becomes a client (with portal access) only when the proposal is accepted
    if ($('#ld-prop', o)) $('#ld-prop', o).onclick = async function () {
      var btn = this; btn.disabled = true; btn.textContent = 'Preparando…';
      var r = await sb.rpc('admin_prospect_for_proposal', { p_lead: id });
      if (r.error) { btn.disabled = false; btn.textContent = 'Enviar proposta'; return msg($('#ld-msg', o), errText(r.error), 'error'); }
      closeOverlay(); ERoute.set('#/pagamentos?tab=nova-proposta&client=' + r.data);
    };
    $('#lead-form', o).addEventListener('submit', async function (e) {
      e.preventDefault();
      var m = $('#ld-msg', o), k = kSel.value;
      var row = { name: $('#ld-name').value.trim(), email: $('#ld-email').value.trim().toLowerCase() || null, email2: $('#ld-email2').value.trim().toLowerCase() || null, phone: $('#ld-phone').value.trim() || null,
        country: $('#ld-country').value.trim() || null, company: $('#ld-company').value.trim() || null, assistance: $('#ld-assist').value.trim() || null,
        language: $('#ld-lang').value, kind: k, status: k === 'client' ? 'client' : sSel.value, notes: $('#ld-notes').value };
      var okMail = function (e) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e || ''); };
      if (row.name.length < 2 || (row.email ? !okMail(row.email) : !row.phone) || (row.email2 && !okMail(row.email2))) return msg(m, 'Preencha o nome e um e-mail válido (ou, sem e-mail, o telefone).', 'error');
      if (k === 'client' && !row.email) return msg(m, 'Para virar cliente com acesso ao portal, o lead precisa de e-mail.', 'error');
      save.disabled = true; var label = save.textContent; save.textContent = k === 'client' ? 'Criando a conta…' : 'Salvando…';
      try {
        var r = id ? await sb.from('leads').update(row).eq('id', id) : await sb.from('leads').insert(Object.assign(row, { source: 'manual' })).select('id').single();
        if (r.error) throw r.error;
        var lid = id || (r.data && r.data.id);
        if (k !== 'client') { closeOverlay(); if (/novo=1/.test(ERoute.get())) ERoute.set('#/crm'); else route(); return; }
        var inv = $('#ld-inv', o).checked;
        var done = await AdminClients.createAccount(clientsCtx(), { leadId: lid, name: row.name, email: row.email, phone: row.phone, lang: row.language, status: sSel.value, invite: inv });
        closeOverlay(); route();
        openClientCard(done.client.id, { created: true, invited: inv, sent: done.sent });
      } catch (err) { save.disabled = false; save.textContent = label; msg(m, /duplicate|unique/i.test(err.message || '') ? 'Já existe uma conta de cliente com este e-mail.' : errText(err), 'error'); }
    });
  }

  /* client card: access, proposal, invoice, companies and the full client page */
  async function openClientCard(cid, info) {
    info = info || {};
    var o = openOverlay('<div class="drawer__head"><h2 class="portal-h2" style="margin:0">Cliente</h2><button class="close-x" type="button" aria-label="Fechar">×</button></div><p class="portal-muted">Carregando…</p>');
    var res = await Promise.all([q(sb.from('clients').select('*').eq('id', cid).single()), q(sb.from('client_users').select('*').eq('client_id', cid).eq('role', 'owner')), q(sb.from('companies').select('id, legal_name, state, status').eq('client_id', cid).order('legal_name'))]);
    var c = res[0], owner = res[1][0], cos = res[2];
    var access = !owner ? 'Sem usuário titular' : owner.status === 'active' ? 'Ativo no portal' + (owner.accepted_at ? ' desde ' + fmtDT(owner.accepted_at, { timeStyle: undefined }) : '') : owner.status === 'revoked' ? 'Acesso revogado' : 'Convite enviado' + (owner.invited_at ? ' em ' + fmtDT(owner.invited_at) : '') + ', aguardando o primeiro acesso';
    var banner = info.created ? (info.invited ? (info.sent ? '<div class="portal-alert portal-alert--ok" style="display:block"><strong>Conta criada.</strong> O convite foi enviado para ' + esc(c.primary_email) + '.</div>' : '<div class="portal-alert portal-alert--error" style="display:block"><strong>Conta criada, mas o convite não saiu.</strong> Use "Reenviar convite".</div>') : '<div class="portal-alert portal-alert--ok" style="display:block"><strong>Conta criada.</strong> O convite ainda não foi enviado.</div>') : '';
    o.querySelector('.drawer, .modal').innerHTML = '<div class="drawer__head"><div><h2 class="portal-h2" style="margin:0">' + esc(c.name) + '</h2><p class="portal-muted">' + esc(c.primary_email) + (c.phone ? ' · ' + esc(c.phone) : '') + ' · idioma ' + esc((c.language || 'pt').toUpperCase()) + '</p></div><button class="close-x" type="button" aria-label="Fechar">×</button></div>' +
      banner + '<p>' + crmBadges('client', c.status === 'active' ? 'active' : 'archived') + '</p>' +
      '<section class="portal-card cc-acesso"><div><h3 class="portal-h2" style="font-size:1rem">Acesso ao portal</h3><p class="portal-muted" style="margin:.2rem 0 .7rem">' + esc(access) + '</p><div class="portal-btn-row">' +
        (owner && owner.status !== 'revoked' ? '<button class="btn btn--ghost btn--xs" type="button" id="cc-inv">' + (owner.status === 'active' ? 'Enviar link de acesso' : 'Reenviar convite') + '</button>' : '') + '</div><div class="portal-alert" id="cc-inv-msg" role="status"></div></div>' +
        '<div class="cc-como"><h3 class="portal-h2" style="font-size:1rem">Entrar como cliente</h3><p class="portal-muted" style="margin:.2rem 0 .7rem">Abre o portal como o cliente vê. Somente leitura.</p><a class="btn btn--navy btn--xs" id="cc-como" href="client.html?as=' + cid + '" target="_blank" rel="noopener">Entrar como cliente</a></div></section>' +
      '<section class="portal-card"><h3 class="portal-h2" style="font-size:1rem">Ações</h3><div class="portal-btn-row cc-acoes">' +
        '<a class="btn btn--navy btn--xs" href="#/pagamentos?tab=nova-proposta&client=' + cid + '">Enviar proposta</a><a class="btn btn--ghost btn--xs" href="#/pagamentos?tab=nova&client=' + cid + '">Nova fatura</a>' +
        '<a class="btn btn--ghost btn--xs" href="#/assinaturas?novo=1' + (c.lead_id ? '&lead=' + c.lead_id : '') + '">Enviar documento</a><a class="btn btn--ghost btn--xs" href="mailto:' + esc(c.primary_email) + '">Enviar e-mail</a></div></section>' +
      '<section class="portal-card"><h3 class="portal-h2" style="font-size:1rem">Empresas</h3>' + (cos.length ? '<ul class="list">' + cos.map(function (x) { return '<li><div class="list__main"><strong>' + esc(x.legal_name) + '</strong><span>' + esc(x.state || '') + '</span></div></li>'; }).join('') + '</ul>' : '<p class="portal-muted" style="margin:.2rem 0 .7rem">Nenhuma empresa ainda. Adicione quando a empresa for registrada.</p>') +
        '<div class="portal-btn-row"><a class="btn btn--ghost btn--xs" href="#/clientes?id=' + cid + '&tab=empresas">' + (cos.length ? 'Gerenciar empresas' : 'Adicionar empresa') + '</a></div></section>' +
      '<form class="portal-form" id="cc-form"><div class="portal-grid2"><div class="field"><label for="cc-status">Status</label><select id="cc-status"><option value="active">Ativo</option><option value="archived">Arquivado (bloqueia o portal)</option></select></div>' +
        '<div class="field"><label for="cc-lang">Idioma do portal</label><select id="cc-lang"><option value="pt">Português</option><option value="en">English</option><option value="es">Español</option></select></div></div>' +
        '<div class="field"><label for="cc-notes">Notas internas</label><textarea id="cc-notes" rows="3">' + esc(c.notes || '') + '</textarea></div><div class="portal-alert" id="cc-msg" role="alert"></div>' +
        '<div class="portal-btn-row"><button class="btn btn--navy" type="submit">Salvar</button><a class="btn btn--ghost" href="#/clientes?id=' + cid + '">Abrir página completa</a></div></form>';
    $('#cc-status', o).value = c.status === 'active' ? 'active' : 'archived'; $('#cc-lang', o).value = c.language || 'pt';
    o.querySelectorAll('.close-x').forEach(function (b) { b.onclick = closeOverlay; });
    o.querySelectorAll('a[href^="#/"]').forEach(function (a) { a.addEventListener('click', function () { closeOverlay(); }); });
    if ($('#cc-inv', o)) $('#cc-inv', o).onclick = async function () {
      var b = this; b.disabled = true; var t = b.textContent; b.textContent = 'Enviando…';
      var ok = await AdminClients.invite(clientsCtx(), { clientId: cid, email: owner.email, name: owner.name || c.name, clientName: c.name, role: 'owner', lang: c.language });
      b.disabled = false; b.textContent = t;
      msg($('#cc-inv-msg', o), ok ? 'Enviado para ' + owner.email + '. Peça para olhar também o spam.' : 'O e-mail não saiu. Tente de novo em alguns segundos.', ok ? 'ok' : 'error');
    };
    $('#cc-form', o).onsubmit = async function (e) {
      e.preventDefault();
      var r = await sb.from('clients').update({ status: $('#cc-status', o).value, language: $('#cc-lang', o).value, notes: $('#cc-notes', o).value }).eq('id', cid);
      if (r.error) return msg($('#cc-msg', o), errText(r.error), 'error');
      closeOverlay(); route();
    };
  }
  function fld(id, label, val, type, req) {
    return '<div class="field"><label for="' + id + '">' + esc(label) + (req ? ' <span class="req" aria-hidden="true">*</span>' : '') + '</label><input id="' + id + '" type="' + (type || 'text') + '" value="' + esc(val || '') + '"' + (req ? ' required' : '') + '></div>';
  }

  /* ---------- Agenda ---------- */
  async function viewAgenda(view) {
    var tab = /tab=disp/.test(ERoute.get()) ? 'disp' : 'prox';
    view.innerHTML = '<div class="console__head"><div><h1>Agenda</h1><p class="portal-muted">Horários no fuso ' + esc(tz()) + '.</p></div>' +
      '<div class="portal-btn-row"><button class="btn btn--ghost btn--xs" type="button" id="ag-copy">Copiar link público</button><a class="btn btn--ghost btn--xs" href="schedule.html" target="_blank" rel="noopener">Abrir página</a></div></div>' +
      '<div class="tabs" role="tablist"><button role="tab" type="button" data-tab="prox" aria-selected="' + (tab === 'prox') + '">Próximos</button><button role="tab" type="button" data-tab="hist" aria-selected="false">Histórico</button><button role="tab" type="button" data-tab="disp" aria-selected="' + (tab === 'disp') + '">Disponibilidade</button></div>' +
      '<div id="ag-body"></div>';
    $('#ag-copy').addEventListener('click', function (e) { copy(siteUrl('schedule.html'), e.currentTarget); });
    $$('.tabs button', view).forEach(function (b) { b.onclick = function () { $$('.tabs button', view).forEach(function (x) { x.setAttribute('aria-selected', String(x === b)); }); drawTab(b.dataset.tab); }; });
    drawTab(tab);
  }
  async function drawTab(tab) {
    var body = $('#ag-body'); body.innerHTML = '<p class="portal-muted">Carregando…</p>';
    if (tab === 'disp') return drawAvailability(body);
    var nowIso = new Date().toISOString();
    var query = sb.from('bookings').select('*');
    // Upcoming: only confirmed calls still ahead. History: past calls plus any call cancelled, completed or marked no-show (even if its date is ahead)
    query = tab === 'prox' ? query.eq('status', 'confirmed').gte('ends_at', nowIso).order('starts_at')
      : query.or('ends_at.lt.' + nowIso + ',status.neq.confirmed').order('starts_at', { ascending: false }).limit(200);
    var rows = await q(query);
    if (!rows.length) { body.innerHTML = '<p class="empty">Nenhum agendamento.</p>'; return; }
    var msgs = await q(sb.from('booking_messages').select('booking_id, version, kind, offset_min, channel, audience, status').in('booking_id', rows.map(function (b) { return b.id; })).eq('audience', 'client'));
    var attIds = rows.map(function (b) { return b.attorney_id; }).filter(Boolean), attName = {};
    if (attIds.length) (await q(sb.from('partners').select('id, name').in('id', attIds))).forEach(function (p) { attName[p.id] = p.name; });
    function sentLine(b) {
      var mine = msgs.filter(function (m) { return m.booking_id === b.id; }); if (!mine.length) return '';
      var lbl = function (m) { return m.kind === 'reminder' ? 'Lembrete ' + (m.offset_min % 1440 === 0 ? m.offset_min / 1440 + 'd' : m.offset_min % 60 === 0 ? m.offset_min / 60 + 'h' : m.offset_min + 'min') : { confirmation: 'Confirmação', cancelled: 'Cancelamento', rescheduled: 'Remarcação' }[m.kind]; };
      var groups = {}; mine.forEach(function (m) { var k = lbl(m); (groups[k] = groups[k] || []).push(m); });
      return '<span class="sent-line">' + Object.keys(groups).map(function (k) {
        return esc(k) + ': ' + groups[k].map(function (m) { return (m.channel === 'email' ? 'e-mail' : 'WhatsApp') + (m.status === 'sent' ? ' ✓' : m.status === 'failed' ? ' ✗' : ' …'); }).join(', ');
      }).join(' · ') + '</span>';
    }
    var html = '', lastDay = '';
    rows.forEach(function (b) {
      var d = fmtDay(b.starts_at);
      if (d !== lastDay) { html += (lastDay ? '</ul></section>' : '') + '<section class="portal-card"><h2 class="portal-h2">' + esc(d.charAt(0).toUpperCase() + d.slice(1)) + '</h2><ul class="list">'; lastDay = d; }
      html += '<li><div class="list__main"><strong>' + esc(fmtDT(b.starts_at, { dateStyle: undefined })) + ' – ' + esc(fmtDT(b.ends_at, { dateStyle: undefined })) + ' · ' + esc(b.name) + '</strong>' + (b.attorney_id ? '<span class="att-tag"><span>Consulta com o advogado</span> ' + esc(attName[b.attorney_id] || '') + '</span>' : '') +
        '<span>' + esc(MEET_PT[b.meeting_type]) + ' · ' + esc(b.email) + (b.phone ? ' · ' + esc(b.phone) : '') + ' · ' + esc(b.topic || '') + (b.language ? ' · ' + esc(b.language) : '') + '</span>' +
        (b.notes ? '<span>“' + esc(b.notes) + '”</span>' : '') + (b.status === 'cancelled' ? '<span class="cancel-line">' + (b.cancelled_by === 'client' ? 'Cancelado pelo cliente' : b.cancelled_by === 'attorney' ? 'Cancelado pelo advogado' : 'Cancelado pela Endeavor') + (b.cancel_reason ? ' · Motivo: ' + esc(b.cancel_reason) : ' · Motivo não informado') + '</span>' : '') + sentLine(b) + '</div><div class="portal-btn-row">' + badge(b.status) +
        (tab === 'hist' ? '<button class="btn btn--danger btn--xs" data-delbk="' + esc(b.id) + '">Excluir</button>'
          : (b.status === 'confirmed' ? '<button class="btn btn--ghost btn--xs" data-act="completed" data-id="' + esc(b.id) + '">Concluir</button><button class="btn btn--ghost btn--xs" data-act="no_show" data-id="' + esc(b.id) + '">Não veio</button><button class="btn btn--danger btn--xs" data-act="cancelled" data-id="' + esc(b.id) + '">Cancelar</button>' : '') +
            '<a class="btn btn--ghost btn--xs" href="mailto:' + esc(b.email) + '">E-mail</a>') + '</div></li>';
    });
    body.innerHTML = html + '</ul></section>';
    $$('button[data-act]', body).forEach(function (btn) {
      btn.onclick = async function () {
        if (btn.dataset.act === 'cancelled' && !confirm('Cancelar este agendamento? O horário volta a ficar disponível e o cliente recebe o aviso de cancelamento.')) return;
        var r = await sb.from('bookings').update({ status: btn.dataset.act }).eq('id', btn.dataset.id);
        if (r.error) return alert(errText(r.error));
        drawTab(tab);
      };
    });
    // History: delete the record only (no e-mail is sent)
    $$('button[data-delbk]', body).forEach(function (btn) {
      btn.onclick = async function () {
        if (!confirm('Excluir este agendamento do histórico? Nenhum e-mail é enviado. Esta ação não pode ser desfeita.')) return;
        btn.disabled = true;
        var r = await sb.from('bookings').delete().eq('id', btn.dataset.delbk);
        if (r.error) { btn.disabled = false; return alert(errText(r.error)); }
        drawTab(tab);
      };
    });
  }

  var DAYS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
  async function drawAvailability(body) {
    var res = await Promise.all([q(sb.from('availability_rules').select('*').order('weekday').order('start_time')), q(sb.from('blackout_dates').select('*').order('day')), q(sb.from('booking_settings').select('*').eq('id', 1).single())]);
    var rules = res[0], blk = res[1], s = res[2];
    var zones = ['America/New_York', 'America/Chicago', 'America/Denver', 'America/Los_Angeles', 'America/Sao_Paulo', 'America/Asuncion'];
    var AVT = [['horarios', 'Horários semanais'], ['regras', 'Regras'], ['avisos', 'Confirmações e lembretes'], ['bloqueios', 'Datas bloqueadas']];
    body.innerHTML = '<div class="subtabs av-tabs" role="tablist" aria-label="Disponibilidade">' + AVT.map(function (t, i) { return '<button type="button" role="tab" data-av="' + t[0] + '" aria-selected="' + (i === 0) + '">' + t[1] + '</button>'; }).join('') + '</div>' +
      '<section class="portal-card" data-avp="horarios"><h2 class="portal-h2">Horários semanais</h2><p class="portal-muted">Defina os intervalos em que clientes podem agendar.</p><div class="week" id="week">' +
      DAYS.map(function (d, i) {
        var mine = rules.filter(function (r) { return r.weekday === i; });
        return '<div class="week__day" data-day="' + i + '"><strong>' + d + '</strong><div class="week__slots">' + mine.map(slotRow).join('') +
          '<button class="btn btn--ghost btn--xs add-slot" type="button" style="align-self:flex-start">+ Intervalo</button></div></div>';
      }).join('') + '</div></section>' +
      '<section class="portal-card" data-avp="regras" hidden><h2 class="portal-h2">Regras</h2><div class="portal-grid2">' +
        '<div class="field"><label for="st-tz">Fuso horário</label><select id="st-tz">' + zones.map(function (z) { return '<option' + (z === s.timezone ? ' selected' : '') + '>' + z + '</option>'; }).join('') + '</select></div>' +
        '<div class="field"><label for="st-slot">Duração da chamada (min)</label><input id="st-slot" type="number" min="15" max="240" step="5" value="' + s.slot_minutes + '"></div>' +
        '<div class="field"><label for="st-buf">Intervalo entre chamadas (min)</label><input id="st-buf" type="number" min="0" max="120" step="5" value="' + s.buffer_minutes + '"></div>' +
        '<div class="field"><label for="st-notice">Antecedência mínima (horas)</label><input id="st-notice" type="number" min="0" max="720" value="' + s.min_notice_hours + '"></div>' +
        '<div class="field"><label for="st-max">Agendar até (dias à frente)</label><input id="st-max" type="number" min="1" max="180" value="' + s.max_days_ahead + '"></div>' +
      '</div><div class="field" style="margin-top:1rem"><label for="st-note">Mensagem mostrada na confirmação</label><textarea id="st-note" rows="2">' + esc(s.meeting_note || '') + '</textarea></div></section>' +
      '<section class="portal-card" data-avp="avisos" hidden><h2 class="portal-h2">Confirmações e lembretes</h2><p class="portal-muted">Quem agenda recebe a confirmação e os lembretes por e-mail e WhatsApp, com os botões Reagendar e Cancelar. Você recebe os mesmos avisos.</p>' +
        '<ul class="list" style="margin-bottom:1rem"><li><div class="list__main"><strong>E-mail automático</strong><span id="nt-email">' + (s.server_email ? 'Ligado' : 'Desligado: falta a senha de app do Gmail (SMTP_PASS) nos segredos das funções do Supabase. Enquanto isso, a confirmação sai pelo formulário antigo e não há lembretes.') + '</span></div>' +
          '<button class="btn btn--ghost btn--xs" type="button" id="nt-test">Enviar e-mail de teste</button></li>' +
        '<li><div class="list__main"><strong>WhatsApp</strong><span>' + (s.whatsapp_connected ? 'Conectado' : 'Aguardando a conta da API do WhatsApp Business (WHATSAPP_TOKEN e WHATSAPP_PHONE_ID). Até lá, tudo vai só por e-mail.') + '</span></div>' + (s.whatsapp_connected ? '<span class="badge badge--client">Ativo</span>' : '<span class="badge">Pendente</span>') + '</li></ul>' +
        '<div class="field"><span style="font-weight:600">Lembretes antes da conversa</span><div id="rm-list" class="rm-list"></div><button class="btn btn--ghost btn--xs" type="button" id="rm-add" style="align-self:flex-start">+ Lembrete</button></div>' +
        '<div class="portal-grid2" style="margin-top:1rem"><div class="field"><label for="st-nemail">Seu e-mail para os avisos</label><input id="st-nemail" type="email" value="' + esc(s.notify_email || '') + '"></div>' +
        '<div class="field"><label for="st-nwa">Seu WhatsApp para os avisos (opcional)</label><div id="st-nwa-box"></div></div></div></section>' +
      '<section class="portal-card" data-avp="bloqueios" hidden><h2 class="portal-h2">Datas bloqueadas</h2><p class="portal-muted">Feriados, viagens ou dias sem atendimento.</p><ul class="list" id="blk-list">' +
        blk.map(function (b) { return '<li><div class="list__main"><strong>' + esc(b.day) + '</strong><span>' + esc(b.reason || '') + '</span></div><button class="btn btn--danger btn--xs" data-del-day="' + esc(b.day) + '">Remover</button></li>'; }).join('') +
      '</ul><div class="portal-btn-row" style="margin-top:.75rem"><input type="date" id="blk-day" aria-label="Data bloqueada" class="toolbar-like"><input type="text" id="blk-reason" placeholder="Motivo (opcional)" aria-label="Motivo"><button class="btn btn--ghost btn--xs" type="button" id="blk-add">Bloquear data</button></div></section>' +
      '<div class="portal-alert" id="av-msg" role="status"></div><button class="btn btn--navy" type="button" id="av-save">Salvar disponibilidade</button>';
    // one panel at a time; edits in other panels are kept until "Salvar"
    var avShow = function (k) {
      $$('[data-av]', body).forEach(function (b) { b.setAttribute('aria-selected', String(b.dataset.av === k)); if (b.dataset.av === k && b.scrollIntoView) b.scrollIntoView({ block: 'nearest', inline: 'nearest' }); });
      $$('[data-avp]', body).forEach(function (p) { p.hidden = p.dataset.avp !== k; });
      $('#av-save').hidden = k === 'bloqueios'; // blocked dates save on their own buttons
      try { sessionStorage.setItem('endeavor-av-tab', k); } catch (e) { /* ignore */ }
    };
    $$('[data-av]', body).forEach(function (b) { b.onclick = function () { avShow(b.dataset.av); }; });
    var avLast = null; try { avLast = sessionStorage.getItem('endeavor-av-tab'); } catch (e) { /* ignore */ }
    avShow(AVT.some(function (t) { return t[0] === avLast; }) ? avLast : 'horarios');
    // reminders: value + unit rows
    var UNITS = [[1440, 'dias'], [60, 'horas'], [1, 'minutos']];
    function rmRow(min) { var u = UNITS.filter(function (x) { return min % x[0] === 0; })[0]; return '<div class="rm-row"><input type="number" min="1" max="336" value="' + (min / u[0]) + '" aria-label="Quantidade"><select aria-label="Unidade">' + UNITS.map(function (x) { return '<option value="' + x[0] + '"' + (x === u ? ' selected' : '') + '>' + x[1] + ' antes</option>'; }).join('') + '</select><button class="btn btn--danger btn--xs" type="button" aria-label="Remover lembrete">Remover</button></div>'; }
    function rmWire() { $$('.rm-row button', body).forEach(function (b) { b.onclick = function () { b.closest('.rm-row').remove(); }; }); }
    $('#rm-list').innerHTML = (s.reminder_offsets || []).slice().sort(function (a, c) { return c - a; }).map(rmRow).join(''); rmWire();
    $('#rm-add').onclick = function () { if ($$('.rm-row', body).length >= 6) return msg($('#av-msg'), 'No máximo 6 lembretes.', 'error'); $('#rm-list').insertAdjacentHTML('beforeend', rmRow(60)); rmWire(); };
    var nwa = window.EPhone ? EPhone.mount($('#st-nwa-box'), { id: 'st-nwa', lang: 'pt', value: s.notify_whatsapp || '', ccLabel: 'Código do país' }) : null;
    $('#nt-test').onclick = async function () {
      var b = this; b.disabled = true; b.textContent = 'Enviando…';
      try {
        var sess = (await sb.auth.getSession()).data.session;
        var r = await fetch(CFG.functionsUrl + '/booking-notify', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: CFG.supabaseKey, Authorization: 'Bearer ' + sess.access_token }, body: JSON.stringify({ action: 'test' }) });
        var j = await r.json().catch(function () { return {}; });
        msg($('#av-msg'), j.email ? 'E-mail de teste enviado para ' + j.to + '.' : j.error === 'smtp_not_configured' ? 'O e-mail automático ainda não está ligado: falta a senha de app (SMTP_PASS) nos segredos das funções do Supabase.' : 'O teste falhou: ' + (j.error || r.status), j.email ? 'ok' : 'error');
      } catch (e) { msg($('#av-msg'), errText(e), 'error'); }
      b.disabled = false; b.textContent = 'Enviar e-mail de teste';
    };
    $$('#blk-day, #blk-reason', body).forEach(function (i) { i.style.cssText = 'min-height:2.5rem;padding:.3rem .6rem;border:1.5px solid #8a95a8;border-radius:6px'; });
    function wireRows() {
      $$('.add-slot', body).forEach(function (b) { b.onclick = function () { b.insertAdjacentHTML('beforebegin', slotRow({ start_time: '09:00', end_time: '12:00' })); wireRows(); }; });
      $$('.rm-slot', body).forEach(function (b) { b.onclick = function () { b.closest('.week__slot').remove(); }; });
    }
    wireRows();
    $('#blk-add').onclick = async function () {
      var d = $('#blk-day').value; if (!d) return;
      var r = await sb.from('blackout_dates').upsert({ day: d, reason: $('#blk-reason').value.trim() || null });
      if (r.error) return msg($('#av-msg'), errText(r.error), 'error');
      drawAvailability(body);
    };
    $$('[data-del-day]', body).forEach(function (b) { b.onclick = async function () { await sb.from('blackout_dates').delete().eq('day', b.dataset.delDay); drawAvailability(body); }; });
    $('#av-save').onclick = async function () {
      var out = [], bad = false;
      $$('.week__day', body).forEach(function (d) {
        $$('.week__slot', d).forEach(function (r) {
          var a = $('input[data-k=start]', r).value, z = $('input[data-k=end]', r).value;
          if (!a || !z || z <= a) bad = true; else out.push({ weekday: +d.dataset.day, start_time: a, end_time: z });
        });
      });
      if (bad) return msg($('#av-msg'), 'Confira os intervalos: o horário final precisa ser depois do inicial.', 'error');
      var offs = [], badRm = false;
      $$('.rm-row', body).forEach(function (r) { var n = +$('input', r).value, u = +$('select', r).value; if (!(n > 0)) badRm = true; else offs.push(n * u); });
      offs = offs.filter(function (v, i) { return offs.indexOf(v) === i && v <= 20160; }).sort(function (a, c) { return c - a; });
      if (badRm) return msg($('#av-msg'), 'Confira os lembretes: use números maiores que zero.', 'error');
      var nemail = $('#st-nemail').value.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(nemail)) return msg($('#av-msg'), 'Informe um e-mail válido para os avisos.', 'error');
      if (nwa && !nwa.empty() && !nwa.valid()) return msg($('#av-msg'), 'Confira o seu WhatsApp para os avisos.', 'error');
      var settings = { timezone: $('#st-tz').value, slot_minutes: +$('#st-slot').value, buffer_minutes: +$('#st-buf').value, min_notice_hours: +$('#st-notice').value, max_days_ahead: +$('#st-max').value, meeting_note: $('#st-note').value.trim(),
        reminder_offsets: offs, notify_email: nemail, notify_whatsapp: nwa && !nwa.empty() ? nwa.e164() : null };
      var r1 = await sb.from('booking_settings').update(settings).eq('id', 1); if (r1.error) return msg($('#av-msg'), errText(r1.error), 'error');
      var r2 = await sb.from('availability_rules').delete().gte('weekday', 0); if (r2.error) return msg($('#av-msg'), errText(r2.error), 'error');
      if (out.length) { var r3 = await sb.from('availability_rules').insert(out); if (r3.error) return msg($('#av-msg'), errText(r3.error), 'error'); }
      state.settings = Object.assign(state.settings || {}, settings);
      msg($('#av-msg'), 'Disponibilidade salva. A página pública já mostra os novos horários.', 'ok');
    };
  }
  function slotRow(r) {
    return '<div class="week__slot"><input type="time" data-k="start" value="' + esc(String(r.start_time).slice(0, 5)) + '" aria-label="Início"> até <input type="time" data-k="end" value="' + esc(String(r.end_time).slice(0, 5)) + '" aria-label="Fim"><button class="btn btn--danger btn--xs rm-slot" type="button" aria-label="Remover intervalo" title="Remover intervalo">×</button></div>';
  }

  /* ---------- E-signature ---------- */
  async function viewEnvelopes(view) {
    if (/novo=1/.test(ERoute.get())) return viewEditor(view);
    state.envelopes = await q(sb.from('envelopes').select('*').order('created_at', { ascending: false }).limit(500));
    view.innerHTML = '<div class="console__head"><div><h1>Assinaturas</h1><p class="portal-muted">Prepare documentos, posicione os campos de assinatura e acompanhe tudo por aqui.</p></div>' +
      '<a class="btn btn--navy btn--xs" href="#/assinaturas?novo=1" id="env-new">Novo documento</a></div>' +
      '<div class="toolbar"><input type="search" id="env-q" placeholder="Buscar título ou signatário…" aria-label="Buscar documentos"><select id="env-st" aria-label="Filtrar por status"><option value="">Todos</option><option value="sent">Enviado</option><option value="viewed">Visualizado</option><option value="signed">Assinado</option><option value="voided">Anulado</option><option value="expired">Expirado</option></select></div>' +
      '<div class="table-wrap"><table class="data"><thead><tr><th>Documento</th><th>Signatário</th><th>Status</th><th>Enviado</th><th>Assinado</th><th><span class="sr-only">Ações</span></th></tr></thead><tbody id="env-body"></tbody></table></div>';
    function draw() {
      var t = $('#env-q').value.trim().toLowerCase(), st = $('#env-st').value;
      var rows = state.envelopes.filter(function (e) { return (!st || e.status === st) && (!t || (e.title + ' ' + e.signer_name + ' ' + e.signer_email).toLowerCase().indexOf(t) > -1); });
      $('#env-body').innerHTML = rows.length ? rows.map(function (e) {
        return '<tr data-id="' + esc(e.id) + '" tabindex="0"><td><strong>' + esc(e.title) + '</strong></td><td>' + esc(e.signer_name) + '<span class="sub">' + esc(e.signer_email) + '</span></td><td>' + badge(e.status) + '</td><td>' + esc(fmtDT(e.created_at)) + '</td><td>' + esc(fmtDT(e.signed_at)) + '</td>' +
          '<td><button type="button" class="btn btn--danger btn--xs" data-envdel="' + esc(e.id) + '" aria-label="Excluir ' + esc(e.title) + '">Excluir</button></td></tr>';
      }).join('') : '<tr><td colspan="6" class="empty">Nenhum documento.</td></tr>';
      $$('#env-body tr[data-id]').forEach(function (tr) { tr.onclick = function () { openEnvelope(tr.dataset.id); }; tr.onkeydown = function (ev) { if (ev.key === 'Enter' && ev.target === tr) openEnvelope(tr.dataset.id); }; });
      $$('#env-body [data-envdel]').forEach(function (b) { b.onclick = async function (ev) {
        ev.stopPropagation();
        var e = state.envelopes.find(function (x) { return x.id === b.dataset.envdel; });
        if (await deleteEnvelope(e)) { state.envelopes = state.envelopes.filter(function (x) { return x.id !== e.id; }); draw(); }
      }; });
    }
    $('#env-q').addEventListener('input', draw); $('#env-st').addEventListener('input', draw);
    draw();
  }

  function signLink(e) { return siteUrl('sign.html') + '?t=' + encodeURIComponent(e.token); }

  /* Emails the signing link through the account's FormSubmit form: the signer receives the auto-response with the link,
     and support@endeavorbiz.com receives the notification copy. */
  async function emailSigner(e) {
    var link = signLink(e), exp = new Date(e.token_expires_at).toLocaleDateString('pt-BR');
    var text = 'Olá ' + e.signer_name + ', a Endeavor Business Hub enviou o documento "' + e.title + '" para sua assinatura eletrônica. ' +
      (e.message ? e.message + ' ' : '') + 'Abra o link para revisar e assinar: ' + link + ' (link pessoal, válido até ' + exp + '). ' +
      '— Hello ' + e.signer_name + ', Endeavor Business Hub sent you "' + e.title + '" for electronic signature. Review and sign here: ' + link + ' — ' +
      'Hola ' + e.signer_name + ', Endeavor Business Hub le envió "' + e.title + '" para firma electrónica. Revise y firme aquí: ' + link +
      ' — Endeavor Business Hub · ' + CFG.adminEmail + ' · +1 (407) 436-9567';
    try {
      var r = await fetch(CFG.formEndpoint, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ _subject: 'Documento enviado para assinatura: ' + e.title + ' → ' + e.signer_name, _template: 'table', _captcha: 'false',
          name: e.signer_name, email: e.signer_email, documento: e.title, link_de_assinatura: link, expira_em: exp, mensagem: e.message || '', _autoresponse: text }) });
      var j = await r.json().catch(function () { return {}; });
      if (!r.ok || String(j.success) === 'false') throw new Error(j.message || 'send failed');
      await sb.from('envelope_events').insert({ envelope_id: e.id, event: 'emailed', details: { to: e.signer_email, cc: CFG.adminEmail } });
      return true;
    } catch (err) { console.warn(err); return false; }
  }

  async function viewEditor(view) {
    var leads = await q(sb.from('leads').select('id,name,email').order('created_at', { ascending: false }).limit(500));
    var pre = (ERoute.get().match(/lead=([0-9a-f-]{36})/) || [])[1];
    view.innerHTML = '<p class="portal-muted">Carregando editor…</p>';
    if (!window.EPdf || !window.pdfjsLib || !window.PDFLib || !window.EndeavorEditor) {
      view.innerHTML = '<div class="portal-alert portal-alert--error">Não foi possível carregar o editor de PDF. Verifique a conexão e recarregue a página.</div>'; return;
    }
    view.classList.add('is-editor');
    EndeavorEditor.mount(view, {
      sb: sb, CFG: CFG, esc: esc, msg: msg, errText: errText, sha256Hex: sha256Hex, leads: leads, preLeadId: pre,
      preLead: leads.find(function (l) { return l.id === pre; }), emailSigner: emailSigner,
      onCancel: function () { ERoute.set('#/assinaturas'); },
      onDone: function (e, mailed) {
        ERoute.set('#/assinaturas', true);
        view.classList.remove('is-editor');
        view.innerHTML = '<div class="console__head"><h1>Documento enviado</h1></div><section class="portal-card esx-done">' +
          '<p class="portal-alert portal-alert--ok">' + (mailed ? 'O link de assinatura foi enviado para <strong>' + esc(e.signer_email) + '</strong> e uma cópia foi para ' + esc(CFG.adminEmail) + '.' : 'Documento criado. Copie o link abaixo e envie ao signatário.') + '</p>' +
          '<dl class="kv"><dt>ID do envelope</dt><dd class="mono">' + esc(String(e.id).toUpperCase()) + '</dd><dt>Documento</dt><dd>' + esc(e.title) + '</dd><dt>Signatário</dt><dd>' + esc(e.signer_name) + ' · ' + esc(e.signer_email) + '</dd><dt>Campos</dt><dd>' + (e.fields || []).length + '</dd><dt>Expira</dt><dd>' + esc(fmtDT(e.token_expires_at)) + '</dd></dl>' +
          '<div class="field"><label for="ev-link">Link de assinatura</label><input id="ev-link" readonly value="' + esc(signLink(e)) + '"></div>' +
          '<div class="portal-btn-row"><button class="btn btn--navy" type="button" id="ev-copy">Copiar link</button>' +
          (mailed ? '' : '<button class="btn btn--ghost" type="button" id="ev-mail">Enviar por e-mail</button>') +
          '<button class="btn btn--ghost" type="button" id="ev-view">Ver documento</button><a class="btn btn--ghost" href="#/assinaturas?novo=1">Novo documento</a><a class="btn btn--ghost" href="#/assinaturas">Ver lista</a></div>' +
          '<div class="portal-alert" id="ev-out" role="status"></div></section>';
        $('#ev-copy').onclick = function (b) { copy(signLink(e), b.currentTarget); sb.from('envelope_events').insert({ envelope_id: e.id, event: 'link_copied' }).then(function () {}); };
        $('#ev-view').onclick = function () { viewPdf(e.document_path, e.title, e); };
        if ($('#ev-mail')) $('#ev-mail').onclick = async function (b) { var ok = await emailSigner(e); msg($('#ev-out'), ok ? 'E-mail enviado.' : 'Não foi possível enviar o e-mail agora. Copie o link e envie manualmente.', ok ? 'ok' : 'error'); };
      }
    });
  }

  function clientsCtx() {
    return { sb: sb, CFG: CFG, esc: esc, q: q, msg: msg, errText: errText, fmtDT: fmtDT, openOverlay: openOverlay, closeOverlay: closeOverlay,
      copy: copy, download: download, viewFile: viewFile, sha256Hex: sha256Hex, siteUrl: siteUrl, route: route, $: $ };
  }
  function viewPartners(view) {
    if (!window.AdminPayments) { view.innerHTML = '<div class="portal-alert portal-alert--error">Módulo de parceiros não carregou. Recarregue a página.</div>'; return Promise.resolve(); }
    return AdminPayments.partners(view, clientsCtx());
  }
  function viewCompliance(view) {
    if (!window.AdminOA) { view.innerHTML = '<div class="portal-alert portal-alert--error">Módulo de compliance não carregou. Recarregue a página.</div>'; return Promise.resolve(); }
    return AdminOA.compliance(view, clientsCtx());
  }
  function viewMarketing(view) {
    if (!window.AdminMkt) { view.innerHTML = '<div class="portal-alert portal-alert--error">Módulo de marketing não carregou. Recarregue a página.</div>'; return Promise.resolve(); }
    return AdminMkt.view(view, clientsCtx());
  }
  function viewBooks(view) {
    if (!window.AdminBooks) { view.innerHTML = '<div class="portal-alert portal-alert--error">Módulo de Bookkeeping não carregou. Recarregue a página.</div>'; return Promise.resolve(); }
    return AdminBooks.view(view, clientsCtx());
  }
  function viewInstagram(view) {
    if (!window.AdminIG) { view.innerHTML = '<div class="portal-alert portal-alert--error">Módulo do Instagram não carregou. Recarregue a página.</div>'; return Promise.resolve(); }
    return AdminIG.view(view, clientsCtx());
  }
  function viewAgents(view) {
    if (!window.AdminCRM) { view.innerHTML = '<div class="portal-alert portal-alert--error">Módulo de agentes não carregou. Recarregue a página.</div>'; return Promise.resolve(); }
    return AdminCRM.agents(view, clientsCtx());
  }
  function viewPayments(view) {
    if (!window.AdminPayments) { view.innerHTML = '<div class="portal-alert portal-alert--error">Módulo de pagamentos não carregou. Recarregue a página.</div>'; return Promise.resolve(); }
    return AdminPayments.payments(view, clientsCtx());
  }
  async function viewClients(view) {
    if (!window.AdminClients) { view.innerHTML = '<div class="portal-alert portal-alert--error">Módulo de clientes não carregou. Recarregue a página.</div>'; return; }
    var id = (ERoute.get().match(/[?&]id=([0-9a-f-]{36})/) || [])[1];
    if (id) return AdminClients.detail(view, clientsCtx(), id);
    ERoute.set('#/crm?tipo=client' + (/novo=1/.test(ERoute.get()) ? '&cliente=1' : ''), true); // the client list now lives in the CRM
    $$('.console__nav a').forEach(function (a) { if (a.dataset.view === 'crm') a.setAttribute('aria-current', 'page'); });
    return viewCrm(view);
  }

  /* Generic in-console file viewer for any private bucket: PDFs and images render inline, other types download. */
  async function viewFile(bucket, path, title, opts) {
    opts = opts || {};
    var isImg = /\.(png|jpe?g|webp|gif)$/i.test(path), isPdf = /\.pdf$/i.test(path) || opts.mime === 'application/pdf';
    var o = openOverlay('<div class="viewer"><div class="viewer__bar"><strong>' + esc(title) + '</strong><div class="portal-btn-row"><button class="btn btn--ghost btn--xs" type="button" id="vw-print"' + (isPdf ? '' : ' hidden') + '>Imprimir</button><button class="btn btn--ghost btn--xs" type="button" id="vw-dl">Baixar</button><button class="close-x" type="button" aria-label="Fechar">×</button></div></div>' +
      '<div class="viewer__pages" id="vw-pages"><p class="portal-muted">Carregando…</p></div></div>', true);
    o.querySelector('.modal').classList.add('modal--wide');
    var r = await sb.storage.from(bucket).createSignedUrl(path, 600);
    if (r.error) { $('#vw-pages').innerHTML = '<div class="portal-alert portal-alert--error">' + esc(errText(r.error)) + '</div>'; return; }
    var blob = null;
    try {
      blob = await (await fetch(r.data.signedUrl)).blob();
      if (isPdf) { var doc = await EPdf.open(new Uint8Array(await blob.arrayBuffer())); await EPdf.render(doc, $('#vw-pages'), { maxWidth: 900, pageLabel: 'Página' }); }
      else if (isImg) { $('#vw-pages').innerHTML = '<img alt="' + esc(title) + '" style="max-width:100%;display:block;margin:0 auto;background:#fff" src="' + URL.createObjectURL(blob) + '">'; }
      else $('#vw-pages').innerHTML = '<div class="empty-state"><strong>Pré-visualização indisponível para este tipo de arquivo.</strong>Use o botão Baixar.</div>';
    } catch (err) { $('#vw-pages').innerHTML = '<div class="portal-alert portal-alert--error">Não foi possível exibir o arquivo.</div>'; }
    var name = (title.replace(/[\\/:*?"<>|]+/g, '-') + (path.match(/\.[a-z0-9]+$/i) || [''])[0]);
    $('#vw-dl').onclick = function () { if (blob) download(name, blob); if (opts.onDownload) opts.onDownload(); };
    $('#vw-print').onclick = function () {
      if (!blob) return;
      var f = document.createElement('iframe'); f.style.cssText = 'position:fixed;width:0;height:0;border:0;right:0;bottom:0';
      f.src = URL.createObjectURL(blob); document.body.appendChild(f);
      f.onload = function () { try { f.contentWindow.focus(); f.contentWindow.print(); } catch (e) { download(name, blob); } setTimeout(function () { f.remove(); }, 60000); };
    };
  }

  /* In-console PDF viewer with download (no new tabs). */
  async function viewPdf(path, title, e) {
    var o = openOverlay('<div class="viewer"><div class="viewer__bar"><strong>' + esc(title) + '</strong><div class="portal-btn-row"><button class="btn btn--ghost btn--xs" type="button" id="vw-dl">Baixar PDF</button><button class="close-x" type="button" aria-label="Fechar">×</button></div></div>' +
      '<div class="viewer__pages" id="vw-pages"><p class="portal-muted">Carregando documento…</p></div></div>', true);
    o.querySelector('.modal').classList.add('modal--wide');
    var r = await sb.storage.from('documents').createSignedUrl(path, 600);
    if (r.error) { $('#vw-pages').innerHTML = '<div class="portal-alert portal-alert--error">' + esc(errText(r.error)) + '</div>'; return; }
    var bytes;
    try {
      bytes = new Uint8Array(await (await fetch(r.data.signedUrl)).arrayBuffer());
      var doc = await EPdf.open(bytes);
      await EPdf.render(doc, $('#vw-pages'), { maxWidth: 900, pageLabel: 'Página' });
    } catch (err) { $('#vw-pages').innerHTML = '<div class="portal-alert portal-alert--error">Não foi possível exibir o PDF.</div>'; }
    $('#vw-dl').onclick = function () {
      if (!bytes) return;
      download(title.replace(/[\\/:*?"<>|]+/g, '-') + '.pdf', new Blob([bytes], { type: 'application/pdf' }));
      if (e) sb.from('envelope_events').insert({ envelope_id: e.id, event: 'downloaded', details: { file: path.split('/')[0] } }).then(function () {});
    };
  }

  /* Permanently deletes an envelope: original PDF, signed PDF, the record and its audit trail. */
  async function deleteEnvelope(e) {
    if (!e) return false;
    if (e.status === 'signed') {
      var typed = prompt('Excluir definitivamente o documento ASSINADO "' + e.title + '" de ' + e.signer_name + '?\n\nO PDF assinado, o certificado e a trilha de auditoria serão apagados e não podem ser recuperados. Se precisar guardar, baixe antes.\n\nPara confirmar, digite EXCLUIR:');
      if (!typed || typed.trim().toUpperCase() !== 'EXCLUIR') return false;
    } else if (!confirm('Excluir o documento "' + e.title + '"?' + (e.status === 'sent' || e.status === 'viewed' ? ' O link de assinatura deixa de funcionar.' : '') + ' Esta ação não pode ser desfeita.')) return false;
    var paths = [e.document_path, e.signed_document_path].filter(Boolean);
    if (paths.length) {
      var rm = await sb.storage.from('documents').remove(paths);
      if (rm.error) { alert('Não foi possível apagar os arquivos: ' + errText(rm.error)); return false; }
    }
    var r = await sb.from('envelopes').delete().eq('id', e.id);
    if (r.error) { alert('Não foi possível excluir: ' + errText(r.error)); return false; }
    return true;
  }

  async function openEnvelope(id) {
    var e = await q(sb.from('envelopes').select('*').eq('id', id).single());
    var evs = await q(sb.from('envelope_events').select('*').eq('envelope_id', id).order('at'));
    var EV = { created: 'Criado', sent: 'Enviado', emailed: 'E-mail enviado ao signatário', viewed: 'Visualizado', consented: 'Consentiu com registros eletrônicos', signed: 'Assinado', completed: 'Concluído (PDF final gerado)', voided: 'Anulado', downloaded: 'Baixado', link_copied: 'Link copiado' };
    var open = e.status === 'sent' || e.status === 'viewed';
    var o = openOverlay('<div class="drawer__head"><div><h2 class="portal-h2" style="margin:0">' + esc(e.title) + '</h2><p>' + badge(e.status) + '</p></div><button class="close-x" type="button" aria-label="Fechar">×</button></div>' +
      '<dl class="kv"><dt>ID do envelope</dt><dd class="mono">' + esc(String(e.id).toUpperCase()) + '</dd><dt>Signatário</dt><dd>' + esc(e.signer_name) + '<br>' + esc(e.signer_email) + '</dd><dt>Criado</dt><dd>' + esc(fmtDT(e.created_at)) + ' por ' + esc(e.created_by || '') + '</dd>' +
      '<dt>Campos</dt><dd>' + ((e.fields || []).length || 'Bloco de assinatura padrão') + '</dd>' +
      '<dt>Expira</dt><dd>' + esc(fmtDT(e.token_expires_at)) + '</dd>' + (e.signed_at ? '<dt>Assinado</dt><dd>' + esc(fmtDT(e.signed_at)) + ' · IP ' + esc(e.signer_ip) + '</dd><dt>Nome adotado</dt><dd>' + esc(e.signature_name) + '</dd>' : '') +
      '<dt>SHA-256 original</dt><dd class="mono">' + esc(e.document_sha256) + '</dd>' + (e.signed_document_sha256 ? '<dt>SHA-256 assinado</dt><dd class="mono">' + esc(e.signed_document_sha256) + '</dd>' : '') + '</dl>' +
      '<div class="portal-btn-row">' +
        (e.signed_document_path ? '<button class="btn btn--navy btn--xs" type="button" id="e-signed">Ver assinado</button>' : '') +
        '<button class="btn btn--ghost btn--xs" type="button" id="e-orig">Ver original</button>' +
        (open ? '<button class="btn btn--ghost btn--xs" type="button" id="e-copy">Copiar link</button><button class="btn btn--ghost btn--xs" type="button" id="e-mail">Reenviar e-mail</button>' : '') +
        '<button class="btn btn--ghost btn--xs" type="button" id="e-audit">Exportar trilha</button>' +
        (open ? '<button class="btn btn--danger btn--xs" type="button" id="e-void">Anular</button>' : '') +
        '<button class="btn btn--danger btn--xs" type="button" id="e-del">Excluir documento</button>' +
      '</div><div class="portal-alert" id="e-msg" role="status"></div>' +
      '<h3 style="margin-top:1.25rem">Trilha de auditoria</h3><ul class="timeline">' + evs.map(function (x) {
        return '<li><strong>' + esc(EV[x.event] || x.event) + '</strong> · ' + esc(fmtDT(x.at, { timeStyle: 'medium' })) + (x.ip ? '<br><span class="portal-muted">IP ' + esc(x.ip) + ' · ' + esc(String(x.user_agent || '').slice(0, 90)) + '</span>' : '') + '</li>';
      }).join('') + '</ul>');
    if ($('#e-copy', o)) $('#e-copy', o).onclick = function (b) { copy(signLink(e), b.currentTarget); sb.from('envelope_events').insert({ envelope_id: e.id, event: 'link_copied' }).then(function () {}); };
    if ($('#e-mail', o)) $('#e-mail', o).onclick = async function () { var ok = await emailSigner(e); msg($('#e-msg'), ok ? 'E-mail reenviado para ' + e.signer_email + '.' : 'Não foi possível enviar agora. Use "Copiar link".', ok ? 'ok' : 'error'); };
    $('#e-orig', o).onclick = function () { viewPdf(e.document_path, e.title + ' - original', e); };
    if ($('#e-signed', o)) $('#e-signed', o).onclick = function () { viewPdf(e.signed_document_path, e.title + ' - assinado', e); };
    $('#e-audit', o).onclick = function () {
      download('trilha-' + e.id + '.json', JSON.stringify({ envelope: { id: e.id, title: e.title, signer_name: e.signer_name, signer_email: e.signer_email, status: e.status, created_at: e.created_at, signed_at: e.signed_at, signer_ip: e.signer_ip, signer_user_agent: e.signer_user_agent, signature_name: e.signature_name, document_sha256: e.document_sha256, signed_document_sha256: e.signed_document_sha256, fields: e.fields, field_values: e.field_values }, events: evs }, null, 2), 'application/json');
    };
    $('#e-del', o).onclick = async function () { if (await deleteEnvelope(e)) { closeOverlay(); route(); } };
    if ($('#e-void', o)) $('#e-void', o).onclick = async function () {
      if (!confirm('Anular este documento? O link deixa de funcionar.')) return;
      var r = await sb.from('envelopes').update({ status: 'voided' }).eq('id', e.id);
      if (r.error) return msg($('#e-msg'), errText(r.error), 'error');
      await sb.from('envelope_events').insert({ envelope_id: e.id, event: 'voided' });
      closeOverlay(); route();
    };
  }

  /* ---------- Settings ---------- */
  async function viewConfig(view) {
    var u = (await sb.auth.getUser()).data.user;
    var f = (await sb.auth.mfa.listFactors()).data || { totp: [] };
    view.innerHTML = '<div class="console__head"><h1>Configurações</h1></div>' +
      '<section class="portal-card"><h2 class="portal-h2">Conta</h2><dl class="kv"><dt>E-mail</dt><dd>' + esc(u.email) + '</dd><dt>Último acesso</dt><dd>' + esc(fmtDT(u.last_sign_in_at)) + '</dd>' +
      '<dt>Duas etapas</dt><dd>' + ((f.totp || []).filter(function (x) { return x.status === 'verified'; }).length ? 'Ativa (aplicativo autenticador)' : 'Inativa') + '</dd></dl></section>' +
      '<section class="portal-card"><h2 class="portal-h2">Alterar senha</h2><form class="portal-form" id="pw-form"><div class="field"><label for="pw-new">Nova senha (mín. 8 caracteres)</label><input id="pw-new" type="password" autocomplete="new-password" minlength="8" required></div>' +
      '<div class="portal-alert" id="pw-msg" role="status"></div><button class="btn btn--navy" type="submit">Salvar nova senha</button></form></section>' +
      '<section class="portal-card"><h2 class="portal-h2">Segurança</h2><ul class="list"><li><div class="list__main"><strong>Acesso restrito</strong><span>Só o e-mail autorizado, com verificação em duas etapas, consegue ver os dados. As regras ficam no banco de dados.</span></div></li>' +
      '<li><div class="list__main"><strong>Documentos privados</strong><span>Os PDFs ficam em armazenamento privado e só abrem por links temporários.</span></div></li>' +
      '<li><div class="list__main"><strong>Notificações</strong><span>Novos contatos e agendamentos também chegam em ' + esc(CFG.adminEmail) + '.</span></div></li></ul></section>';
    $('#pw-form').addEventListener('submit', async function (e) {
      e.preventDefault();
      var p = $('#pw-new').value; if (p.length < 8) return msg($('#pw-msg'), 'Use pelo menos 8 caracteres.', 'error');
      var r = await sb.auth.updateUser({ password: p });
      msg($('#pw-msg'), r.error ? errText(r.error) : 'Senha alterada.', r.error ? 'error' : 'ok');
    });
  }

  boot();
})();
