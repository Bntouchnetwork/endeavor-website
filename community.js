/* Comunidade (página pública): diretório de empresas e profissionais que ligaram a opção no portal e foram aprovados.
   Página fixa no computador (cards em páginas com flechas); no celular, rolagem normal.
   O e-mail do dono do perfil nunca aparece: o contato é por formulário. Avaliar exige estar logado no portal. */
(function () {
  'use strict';
  var CFG = window.ENDEAVOR_CFG, C = window.ECommunity, esc = C.esc;
  var T = EP.init({
    en: { docTitle: 'Community | Endeavor Business Hub', skip: 'Skip to content', title: 'Community', lead: 'Companies and professionals that are part of the Endeavor community. Find a partner for your business and get in touch.', ratingF: 'Rating', r4: '4 stars or more', r3: '3 stars or more', rAny: 'With reviews', seeAll: 'See all', allReviews: 'All reviews', backList: '← Back to companies', totalR: '{n} reviews', totalR1: '1 review', noRev: 'No reviews yet', noRevText: 'Reviews appear here after Endeavor approves them.', noRevMatch: 'No review matches the filters', byName: 'Company or professional', area: 'Field of work', city: 'City', country: 'Country', language: 'Language', clear: 'Clear filters', latest: 'Latest reviews', noLatest: 'No reviews yet. Be the first to review a profile.', soon: 'Coming soon', soonT: 'Your company here', sideLabel: 'Filters and latest reviews', search: 'Search', searchPh: 'Company or professional', all: 'All', companies: 'Companies', professionals: 'Professionals',
      total: '{n} profiles', total1: '1 profile', none: 'No profiles yet', noneText: 'The first companies and professionals will appear here soon.', noMatch: 'No profile matches your search', noMatchText: 'Try another word or clear the filter.', off: 'The Community is not available right now.',
      foot: 'Profiles are created by the companies themselves and reviewed by Endeavor before they appear. Endeavor does not endorse or guarantee the services listed.', prev: 'Previous page', next: 'Next page', pages: 'Pages', close: 'Close', about: 'About',
      tabReviews: 'Reviews', tabContact: 'Contact', contact: 'Contact', c_name: 'Your name', c_email: 'Your e-mail', c_msg: 'Message', c_send: 'Send message', c_hint: 'Your message goes by e-mail to {n}. They answer directly to your e-mail.', c_ok: 'Message sent. {n} will answer to your e-mail.', c_bad: 'Fill in your name, a valid e-mail and a message of at least 10 characters.', c_rate: 'Too many messages. Try again later.', c_err: 'We could not send the message. Try again in a few minutes.',
      noReviewsYet: 'No reviews yet.', rate: 'Write a review', r_login: 'To write a review, sign in to your Endeavor portal first.', r_signin: 'Sign in', r_rating: 'Your rating', r_comment: 'Comment (optional)', r_send: 'Send review', r_ok: 'Thank you. Your review appears after Endeavor approves it.', r_own: 'You cannot review your own profile.', r_dup: 'You already reviewed this profile.', r_pick: 'Choose a rating from 1 to 5.', r_err: 'We could not send the review. Try again.', reply: 'Answer from {n}', notFound: 'This profile is not available.' },
    pt: { docTitle: 'Comunidade | Endeavor Business Hub', skip: 'Pular para o conteúdo', title: 'Comunidade', lead: 'Empresas e profissionais que fazem parte da comunidade Endeavor. Encontre um parceiro para o seu negócio e entre em contato.', ratingF: 'Avaliação', r4: '4 estrelas ou mais', r3: '3 estrelas ou mais', rAny: 'Com avaliações', seeAll: 'Ver todas', allReviews: 'Todas as avaliações', backList: '← Voltar para as empresas', totalR: '{n} avaliações', totalR1: '1 avaliação', noRev: 'Ainda não há avaliações', noRevText: 'As avaliações aparecem aqui depois que a Endeavor aprova.', noRevMatch: 'Nenhuma avaliação com esses filtros', byName: 'Empresa ou profissional', area: 'Área de atuação', city: 'Cidade', country: 'País', language: 'Idioma', clear: 'Limpar filtros', latest: 'Últimas avaliações', noLatest: 'Ainda não há avaliações. Seja o primeiro a avaliar um perfil.', soon: 'Em breve', soonT: 'Sua empresa aqui', sideLabel: 'Filtros e últimas avaliações', search: 'Buscar', searchPh: 'Empresa ou profissional', all: 'Todos', companies: 'Empresas', professionals: 'Profissionais',
      total: '{n} perfis', total1: '1 perfil', none: 'Ainda não há perfis', noneText: 'As primeiras empresas e profissionais aparecem aqui em breve.', noMatch: 'Nenhum perfil encontrado', noMatchText: 'Tente outra palavra ou limpe o filtro.', off: 'A Comunidade não está disponível no momento.',
      foot: 'Os perfis são criados pelas próprias empresas e revisados pela Endeavor antes de aparecer. A Endeavor não endossa nem garante os serviços listados.', prev: 'Página anterior', next: 'Próxima página', pages: 'Páginas', close: 'Fechar', about: 'Sobre',
      tabReviews: 'Avaliações', tabContact: 'Contato', contact: 'Contatar', c_name: 'Seu nome', c_email: 'Seu e-mail', c_msg: 'Mensagem', c_send: 'Enviar mensagem', c_hint: 'A sua mensagem vai por e-mail para {n}. A resposta chega direto no seu e-mail.', c_ok: 'Mensagem enviada. {n} responde no seu e-mail.', c_bad: 'Preencha o seu nome, um e-mail válido e uma mensagem de pelo menos 10 caracteres.', c_rate: 'Muitas mensagens. Tente de novo mais tarde.', c_err: 'Não foi possível enviar a mensagem. Tente de novo em alguns minutos.',
      noReviewsYet: 'Ainda sem avaliações.', rate: 'Avaliar', r_login: 'Para avaliar, entre primeiro no seu portal da Endeavor.', r_signin: 'Entrar', r_rating: 'Sua nota', r_comment: 'Comentário (opcional)', r_send: 'Enviar avaliação', r_ok: 'Obrigado. A sua avaliação aparece depois que a Endeavor aprovar.', r_own: 'Você não pode avaliar o seu próprio perfil.', r_dup: 'Você já avaliou este perfil.', r_pick: 'Escolha uma nota de 1 a 5.', r_err: 'Não foi possível enviar a avaliação. Tente de novo.', reply: 'Resposta de {n}', notFound: 'Este perfil não está disponível.' },
    es: { docTitle: 'Comunidad | Endeavor Business Hub', skip: 'Ir al contenido', title: 'Comunidad', lead: 'Empresas y profesionales que forman parte de la comunidad Endeavor. Encuentre un aliado para su negocio y póngase en contacto.', ratingF: 'Calificación', r4: '4 estrellas o más', r3: '3 estrellas o más', rAny: 'Con reseñas', seeAll: 'Ver todas', allReviews: 'Todas las reseñas', backList: '← Volver a las empresas', totalR: '{n} reseñas', totalR1: '1 reseña', noRev: 'Aún no hay reseñas', noRevText: 'Las reseñas aparecen aquí después de que Endeavor las aprueba.', noRevMatch: 'Ninguna reseña con esos filtros', byName: 'Empresa o profesional', area: 'Área de actuación', city: 'Ciudad', country: 'País', language: 'Idioma', clear: 'Quitar filtros', latest: 'Últimas reseñas', noLatest: 'Aún no hay reseñas. Sea el primero en reseñar un perfil.', soon: 'Próximamente', soonT: 'Su empresa aquí', sideLabel: 'Filtros y últimas reseñas', search: 'Buscar', searchPh: 'Empresa o profesional', all: 'Todos', companies: 'Empresas', professionals: 'Profesionales',
      total: '{n} perfiles', total1: '1 perfil', none: 'Aún no hay perfiles', noneText: 'Las primeras empresas y profesionales aparecerán aquí pronto.', noMatch: 'Ningún perfil encontrado', noMatchText: 'Pruebe otra palabra o quite el filtro.', off: 'La Comunidad no está disponible en este momento.',
      foot: 'Los perfiles son creados por las propias empresas y revisados por Endeavor antes de aparecer. Endeavor no avala ni garantiza los servicios listados.', prev: 'Página anterior', next: 'Página siguiente', pages: 'Páginas', close: 'Cerrar', about: 'Acerca de',
      tabReviews: 'Reseñas', tabContact: 'Contacto', contact: 'Contactar', c_name: 'Su nombre', c_email: 'Su correo', c_msg: 'Mensaje', c_send: 'Enviar mensaje', c_hint: 'Su mensaje va por correo a {n}. La respuesta llega directo a su correo.', c_ok: 'Mensaje enviado. {n} responderá a su correo.', c_bad: 'Complete su nombre, un correo válido y un mensaje de al menos 10 caracteres.', c_rate: 'Demasiados mensajes. Intente más tarde.', c_err: 'No pudimos enviar el mensaje. Intente de nuevo en unos minutos.',
      noReviewsYet: 'Aún sin reseñas.', rate: 'Escribir una reseña', r_login: 'Para escribir una reseña, ingrese primero a su portal de Endeavor.', r_signin: 'Ingresar', r_rating: 'Su calificación', r_comment: 'Comentario (opcional)', r_send: 'Enviar reseña', r_ok: 'Gracias. Su reseña aparece después de que Endeavor la apruebe.', r_own: 'No puede reseñar su propio perfil.', r_dup: 'Ya reseñó este perfil.', r_pick: 'Elija una calificación de 1 a 5.', r_err: 'No pudimos enviar la reseña. Intente de nuevo.', reply: 'Respuesta de {n}', notFound: 'Este perfil no está disponible.' }
  });
  var L = EP.lang, $ = function (s, r) { return (r || document).querySelector(s); };
  function t(k, v) { var s = T(k); Object.keys(v || {}).forEach(function (n) { s = s.split('{' + n + '}').join(v[n]); }); return s; }
  $('#cm-q').placeholder = T('searchPh'); $('#cm-side').setAttribute('aria-label', T('sideLabel')); $('#cm-ant').setAttribute('aria-label', T('prev')); $('#cm-prox').setAttribute('aria-label', T('next')); $('#cm-pager').setAttribute('aria-label', T('pages'));
  function rpc(fn, args, token) {
    return fetch(CFG.supabaseUrl + '/rest/v1/rpc/' + fn, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: CFG.supabaseKey, Authorization: 'Bearer ' + (token || CFG.supabaseKey) }, body: JSON.stringify(args || {}) })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) { var e = new Error((j && j.message) || 'http'); throw e; } return j; }); });
  }
  var todos = [], pag = 0, porPag = 0;
  var grade = $('#cm-grade'), pager = $('#cm-pager');
  var semAc = function (v) { return String(v || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); };
  var selArea = $('#cm-area'), selCity = $('#cm-city'), selPais = $('#cm-pais'), selIdioma = $('#cm-idioma'), selNota = $('#cm-nota'), limpar = $('#cm-limpar');
  var modo = 'perfis', avals = null; // 'perfis' = lista de empresas; 'aval' = todas as avaliações (no lado direito)
  var lugar = function (p) { return [p.city, p.state].filter(Boolean).join(', '); };
  function comFiltro() { return !!($('#cm-q').value.trim() || selArea.value || selCity.value || selPais.value || selIdioma.value || selNota.value); }
  function filtrados() {
    var k = semAc($('#cm-q').value.trim()), nt = selNota.value;
    return todos.filter(function (p) { var n = +p.reviews || 0; return passa(p) && (!nt || (n > 0 && (nt === 'any' || (+p.rating || 0) >= +nt))) && (!k || semAc([p.display_name, p.headline, C.areaName(p.area, L), p.city, p.state].join(' ')).indexOf(k) > -1); });
  }
  // filtros de área, cidade, país e idioma (valem para a empresa, na lista e na tela de avaliações)
  function passa(p) { var a = selArea.value, c = selCity.value, pa = selPais.value, id = selIdioma.value; return (!a || (p.area || '') === a) && (!c || lugar(p) === c) && (!pa || p.country === pa) && (!id || (Array.isArray(p.languages) && p.languages.indexOf(id) > -1)); }
  // tela de todas as avaliações: os mesmos filtros; a nota vale para a avaliação e a busca olha a empresa, quem avaliou e o comentário
  function avalFiltradas() {
    var k = semAc($('#cm-q').value.trim()), nt = selNota.value, mapa = {}; todos.forEach(function (p) { mapa[p.id] = p; });
    return (avals || []).filter(function (r) { var p = mapa[r.profile_id]; return p && passa(p) && (!nt || nt === 'any' || (+r.rating || 0) >= +nt) && (!k || semAc([r.profile, r.author, r.comment].join(' ')).indexOf(k) > -1); });
  }
  function cardAval(r) {
    return '<li><div class="cm-card cm-rcard">' + C.stars(L, r.rating) + '<p class="cm-rcard__txt">' + esc(r.comment || '') + '</p><p class="cm-rcard__de">' + esc(r.author || '') + (r.at ? ' · ' + esc(data(r.at)) : '') + '</p>' +
      '<button type="button" class="cm-rcard__perfil" data-p="' + esc(r.profile_id) + '">' + esc(r.profile || '') + ' →</button></div></li>';
  }
  // listas dos filtros: o primeiro item é o nome do filtro (vale "todos"). Área e idioma são listas fechadas; cidade e país, só o que existe nos perfis.
  function listas() {
    var op = function (sel, rotulo, pares) { var v = sel.value; sel.innerHTML = '<option value="">' + esc(rotulo) + '</option>' + pares.map(function (x) { return '<option value="' + esc(x[0]) + '">' + esc(x[1]) + '</option>'; }).join(''); sel.value = v; if (sel.selectedIndex < 0) sel.value = ''; };
    var unico = function (vals) { return vals.filter(function (v, i) { return v && vals.indexOf(v) === i; }); };
    op(selArea, T('area'), C.areas(L));
    op(selCity, T('city'), unico(todos.map(lugar)).sort(function (x, y) { return x.localeCompare(y); }).map(function (v) { return [v, v]; }));
    op(selPais, T('country'), unico(todos.map(function (p) { return p.country || ''; })).map(function (c) { return [c, C.countryName(c, L) || c]; }).sort(function (x, y) { return x[1].localeCompare(y[1]); }));
    op(selIdioma, T('language'), C.langs(L));
    op(selNota, T('ratingF'), [['4', T('r4')], ['3', T('r3')], ['any', T('rAny')]]);
  }
  listas();
  // card de exemplo "Em breve": preenche a primeira página até completar as linhas que cabem na tela (sem nome de empresa inventado; não abre nada)
  function emBreve() { return '<li><div class="cm-card cm-card--breve"><span class="cm-breve__selo">' + esc(T('soon')) + '</span><strong>' + esc(T('soonT')) + '</strong></div></li>'; }
  // últimas avaliações publicadas (coluna da esquerda)
  function ultimas(l) {
    var ul = $('#cm-ult'); ultLista = Array.isArray(l) ? l : []; l = ultLista.slice(0, 3);
    ul.innerHTML = l.length ? l.map(function (r) {
      return '<li>' + C.stars(L, r.rating) + (r.comment ? '<p class="cm-ult__txt">' + esc(r.comment) + '</p>' : '') + '<p class="cm-ult__de">' + esc(r.author || '') + ' · <button type="button" class="cm-ult__perfil" data-p="' + esc(r.profile_id) + '">' + esc(r.profile || '') + '</button></p></li>';
    }).join('') : '<li class="cm-ult__vazio">' + esc(T('noLatest')) + '</li>';
    Array.prototype.forEach.call(ul.querySelectorAll('[data-p]'), function (b) { b.onclick = function () { abrir(b.dataset.p, b); }; });
    // no computador a coluna tem altura fixa: ficam só as avaliações que cabem inteiras
    var bloco = ul.parentNode;
    if (window.innerWidth >= 860 && window.innerHeight > 520) while (ul.children.length > 1 && (ul.scrollHeight > ul.clientHeight + 1 || bloco.scrollHeight > bloco.clientHeight + 1)) ul.removeChild(ul.lastElementChild);
  }
  var ultLista = []; ultimas([]);
  // quantos cards cabem: colunas pela largura e linhas pela altura (no celular, todos)
  function medir() {
    var w = grade.clientWidth, cols = Math.max(1, Math.min(3, Math.floor((w + 16) / 290)));
    grade.style.setProperty('--cols', cols);
    if (window.innerWidth < 860 || window.innerHeight <= 520) return 0;
    var alt = 216, rows = Math.max(1, Math.floor((grade.clientHeight + 16) / (alt + 16)));
    grade.style.setProperty('--alt', Math.floor((grade.clientHeight - (rows - 1) * 16) / rows) > 236 ? '236px' : alt + 'px');
    return cols * rows;
  }
  function desenha() {
    var av = modo === 'aval', l = av ? avalFiltradas() : filtrados(), n = medir(); porPag = n;
    $('#cm-modo').hidden = !av;
    var pags = n ? Math.max(1, Math.ceil(l.length / n)) : 1; pag = Math.max(0, Math.min(pag, pags - 1));
    var vis = n ? l.slice(pag * n, pag * n + n) : l;
    // cards "Em breve": na primeira página, sem filtro, completam todas as linhas que cabem na tela (no celular, uma linha de três)
    var cheio = n || 3, falta = !av && !comFiltro() && todos.length && pag === 0 && l.length < cheio ? cheio - l.length : 0, extra = ''; while (falta-- > 0) extra += emBreve();
    limpar.hidden = !comFiltro(); [selArea, selCity, selPais, selIdioma, selNota].forEach(function (x) { x.classList.toggle('is-vazio', !x.value); });
    if (av) grade.innerHTML = vis.length ? vis.map(cardAval).join('') : '<li class="cm-vazio"><strong>' + esc(T((avals || []).length ? 'noRevMatch' : 'noRev')) + '</strong>' + esc(T((avals || []).length ? 'noMatchText' : 'noRevText')) + '</li>';
    else grade.innerHTML = vis.length ? vis.map(function (p) { return '<li>' + C.card(p, L) + '</li>'; }).join('') + extra
      : '<li class="cm-vazio"><strong>' + esc(T(todos.length ? 'noMatch' : 'none')) + '</strong>' + esc(T(todos.length ? 'noMatchText' : 'noneText')) + '</li>';
    $('#cm-total').textContent = l.length ? (av ? (l.length === 1 ? T('totalR1') : t('totalR', { n: l.length })) : (l.length === 1 ? T('total1') : t('total', { n: l.length }))) : '';
    pager.hidden = pags < 2; $('#cm-pg').textContent = (pag + 1) + '/' + pags; $('#cm-ant').disabled = pag === 0; $('#cm-prox').disabled = pag >= pags - 1;
    Array.prototype.forEach.call(grade.querySelectorAll('[data-p]'), function (b) { b.onclick = function () { abrir(b.dataset.p, b); }; });
  }
  $('#cm-q').addEventListener('input', function () { pag = 0; desenha(); });
  selArea.onchange = selCity.onchange = selPais.onchange = selIdioma.onchange = selNota.onchange = function () { pag = 0; desenha(); };
  // "Ver todas": o lado direito troca a lista de empresas por todas as avaliações publicadas; "Voltar" desfaz
  $('#cm-vertodas').onclick = function () {
    modo = 'aval'; pag = 0; if (avals) return desenha();
    avals = []; desenha(); rpc('community_reviews_all').then(function (l) { avals = Array.isArray(l) ? l : []; desenha(); }, function () { avals = ultLista.slice(); desenha(); });
  };
  $('#cm-voltar').onclick = function () { modo = 'perfis'; pag = 0; desenha(); $('#cm-vertodas').focus(); };
  limpar.onclick = function () { $('#cm-q').value = ''; selArea.value = ''; selCity.value = ''; selPais.value = ''; selIdioma.value = ''; selNota.value = ''; pag = 0; desenha(); $('#cm-q').focus(); };
  $('#cm-ant').onclick = function () { pag--; desenha(); }; $('#cm-prox').onclick = function () { pag++; desenha(); };
  // a página fica na mesma linha do topo do site: da ponta do logo até o último botão do menu (Entrar)
  function alinhar() {
    var main = $('#main'), logo = $('#site-header .brand'), dentro = $('#site-header .header__inner'); if (!main || !logo || !dentro) return;
    // borda direita: o último item à mostra na barra do topo (o botão Entrar); itens escondidos ou fora da janela não contam
    var larg = document.documentElement.clientWidth, esq = logo.getBoundingClientRect().left, dir = 0;
    Array.prototype.forEach.call(dentro.children, function (e) { var r = e.getBoundingClientRect(), cs = getComputedStyle(e); if (r.width && r.height && cs.visibility !== 'hidden' && cs.position !== 'fixed' && cs.position !== 'absolute' && r.right <= larg + 1 && r.right > dir) dir = r.right; });
    dir = Math.min(dir, larg);
    if (!(esq >= 0 && dir > esq + 200)) { main.style.maxWidth = main.style.paddingLeft = main.style.paddingRight = ''; return; }
    main.style.maxWidth = 'none'; main.style.paddingLeft = Math.round(esq) + 'px'; main.style.paddingRight = Math.round(larg - dir) + 'px';
  }
  var pronto = false, realinha = function () { alinhar(); if (pronto) desenha(); }; // só redesenha a lista depois que ela chegou (senão apagaria o aviso de Comunidade indisponível)
  alinhar(); window.addEventListener('load', realinha); setTimeout(realinha, 400);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(realinha);
  var rt; window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(function () { alinhar(); if (pronto && medir() !== porPag) desenha(); ultimas(ultLista); }, 120); });

  /* ---------- perfil ---------- */
  var veu = $('#cm-veu'), voltaFoco = null, aberto = 0;
  function fechar() { veu.hidden = true; veu.innerHTML = ''; document.removeEventListener('keydown', tecla); try { history.replaceState(null, '', location.pathname + location.search.replace(/([?&])p=[0-9a-f-]+&?/, '$1').replace(/[?&]$/, '')); } catch (e) { /* ignore */ } if (voltaFoco) voltaFoco.focus(); }
  function tecla(e) {
    if (e.key === 'Escape') return fechar();
    if (e.key !== 'Tab') return;
    var f = veu.querySelectorAll('a[href], button:not([disabled]), input:not([tabindex="-1"]), textarea'), a = f[0], z = f[f.length - 1];
    if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
  }
  function data(d) { try { return new Intl.DateTimeFormat(EP.locale, { day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(d)); } catch (e) { return ''; } }
  async function abrir(id, de) {
    voltaFoco = de || null; aberto = Date.now();
    var p; try { p = await rpc('community_profile', { p_id: id }); } catch (e) { p = null; }
    if (!p) { veu.hidden = false; veu.innerHTML = '<div class="cm-perfil" role="dialog" aria-modal="true" style="padding:2rem"><button class="cm-fechar" type="button" aria-label="' + esc(T('close')) + '">×</button><p style="margin:0">' + esc(T('notFound')) + '</p></div>'; $('.cm-fechar', veu).onclick = fechar; return; }
    try { var u = new URL(location.href); u.searchParams.set('p', id); history.replaceState(null, '', u.pathname + u.search); } catch (e) { /* ignore */ }
    var nome = p.display_name || '', rv = p.reviews || [], rp = 0, RPP = 2;
    veu.hidden = false;
    veu.innerHTML = '<div class="cm-perfil" role="dialog" aria-modal="true" aria-labelledby="cm-nome"><button class="cm-fechar" type="button" aria-label="' + esc(T('close')) + '">×</button>' +
      '<div>' + C.profileHead(p, L) + '</div><div class="cm-perfil__corpo"><div><h3 class="portal-h2" style="margin-top:0">' + esc(T('about')) + '</h3><p class="cm-bio">' + esc(p.bio || p.headline || '') + '</p>' + C.contact(p, L) + '</div>' +
      '<div class="cm-lado"><div class="cm-abas" role="tablist"><button type="button" role="tab" id="cm-t-c" aria-controls="cm-p-c" aria-selected="true">' + esc(T('tabContact')) + '</button><button type="button" role="tab" id="cm-t-r" aria-controls="cm-p-r" aria-selected="false">' + esc(T('tabReviews')) + ' (' + rv.length + ')</button></div>' +
      '<div id="cm-p-c" role="tabpanel" aria-labelledby="cm-t-c"><form class="cm-form" id="cm-fc" novalidate><p class="cm-nota" style="margin:0">' + esc(t('c_hint', { n: nome })) + '</p>' +
        '<label>' + esc(T('c_name')) + '<input id="cm-cn" type="text" autocomplete="name" maxlength="100" required></label><label>' + esc(T('c_email')) + '<input id="cm-ce" type="email" autocomplete="email" maxlength="200" required></label>' +
        '<label>' + esc(T('c_msg')) + '<textarea id="cm-cm" rows="3" maxlength="2000" required></textarea></label>' +
        '<div class="cm-isca" aria-hidden="true"><label>Website<input id="cm-cw" type="text" tabindex="-1" autocomplete="off"></label></div>' +
        '<p class="cm-msg" id="cm-cmsg" role="status"></p><button class="cm-btn" type="submit">' + esc(T('c_send')) + '</button></form></div>' +
      '<div id="cm-p-r" role="tabpanel" aria-labelledby="cm-t-r" hidden><div id="cm-rl"></div><nav class="cm-pager" id="cm-rpg" hidden><button type="button" class="cm-seta" id="cm-ra" aria-label="' + esc(T('prev')) + '">‹</button><span id="cm-rn"></span><button type="button" class="cm-seta" id="cm-rp" aria-label="' + esc(T('next')) + '">›</button></nav>' +
        '<div id="cm-rf" style="margin-top:.6rem"><button class="cm-btn cm-btn--claro" type="button" id="cm-rb">' + esc(T('rate')) + '</button></div><p class="cm-msg" id="cm-rmsg" role="status"></p></div></div></div></div>';
    $('.cm-fechar', veu).onclick = fechar; veu.onclick = function (e) { if (e.target === veu) fechar(); };
    document.addEventListener('keydown', tecla); $('.cm-fechar', veu).focus();
    var aba = function (qual) { var jan = $('.cm-perfil', veu); if (jan && window.innerWidth >= 860) jan.style.minHeight = Math.max(parseFloat(jan.style.minHeight) || 0, jan.offsetHeight) + 'px'; /* a janela não encolhe ao trocar de aba */ ['c', 'r'].forEach(function (k) { $('#cm-t-' + k).setAttribute('aria-selected', String(k === qual)); $('#cm-p-' + k).hidden = k !== qual; }); };
    $('#cm-t-c').onclick = function () { aba('c'); }; $('#cm-t-r').onclick = function () { aba('r'); };
    function lista() {
      var pags = Math.max(1, Math.ceil(rv.length / RPP)); rp = Math.max(0, Math.min(rp, pags - 1));
      $('#cm-rl').innerHTML = rv.length ? rv.slice(rp * RPP, rp * RPP + RPP).map(function (r) {
        return '<div class="cm-aval"><div class="cm-aval__topo"><span><strong>' + esc(r.author) + '</strong> ' + C.stars(L, r.rating) + '</span><span>' + esc(data(r.at)) + '</span></div>' + (r.comment ? '<p>' + esc(r.comment) + '</p>' : '') +
          (r.reply ? '<div class="cm-resp"><strong>' + esc(t('reply', { n: nome })) + '</strong><br>' + esc(r.reply) + '</div>' : '') + '</div>'; }).join('') : '<p class="cm-nota" style="margin:0">' + esc(T('noReviewsYet')) + '</p>';
      $('#cm-rpg').hidden = pags < 2; $('#cm-rn').textContent = (rp + 1) + '/' + pags; $('#cm-ra').disabled = rp === 0; $('#cm-rp').disabled = rp >= pags - 1;
    }
    $('#cm-ra').onclick = function () { rp--; lista(); }; $('#cm-rp').onclick = function () { rp++; lista(); }; lista();
    var msg = function (el, txt, ok) { el.className = 'cm-msg ' + (ok ? 'cm-msg--ok' : 'cm-msg--erro'); el.textContent = txt; };
    // contato: vai por e-mail ao dono do perfil, sem mostrar o e-mail dele
    $('#cm-fc').onsubmit = async function (e) {
      e.preventDefault();
      var m = $('#cm-cmsg'), b = this.querySelector('button[type=submit]'), n = $('#cm-cn').value.trim(), em = $('#cm-ce').value.trim(), tx = $('#cm-cm').value.trim();
      if (n.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(em) || tx.length < 10) return msg(m, T('c_bad'), false);
      b.disabled = true;
      try {
        var r = await fetch(CFG.functionsUrl + '/crm', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: CFG.supabaseKey }, body: JSON.stringify({ public: 'community_contact', profile_id: id, name: n, email: em, message: tx, website: $('#cm-cw').value, elapsed_ms: Date.now() - aberto }) });
        if (r.status === 429) { b.disabled = false; return msg(m, T('c_rate'), false); }
        if (!r.ok) throw new Error('http');
        this.querySelectorAll('input, textarea').forEach(function (x) { x.value = ''; }); msg(m, t('c_ok', { n: nome }), true);
        setTimeout(function () { b.disabled = false; }, 8000);
      } catch (er) { b.disabled = false; msg(m, T('c_err'), false); }
    };
    // avaliar: só quem está logado no portal
    $('#cm-rb').onclick = async function () {
      var onde = window.ESession && ESession.where(), box = $('#cm-rf'), m = $('#cm-rmsg');
      if (!onde) { box.innerHTML = '<p class="cm-nota" style="margin:0 0 .5rem">' + esc(T('r_login')) + '</p><a class="cm-btn" href="login.html?lang=' + L + '">' + esc(T('r_signin')) + '</a>'; return; }
      box.innerHTML = '<form class="cm-form" id="cm-fr" novalidate><fieldset class="cm-nota-radio"><legend>' + esc(T('r_rating')) + '</legend>' + [1, 2, 3, 4, 5].map(function (i) { return '<label><input type="radio" name="cm-nota" value="' + i + '"><span>' + i + ' ★</span></label>'; }).join('') + '</fieldset>' +
        '<label>' + esc(T('r_comment')) + '<textarea id="cm-rc" rows="2" maxlength="600"></textarea></label><button class="cm-btn" type="submit">' + esc(T('r_send')) + '</button></form>';
      $('#cm-fr').onsubmit = async function (e) {
        e.preventDefault();
        var nota = (this.querySelector('input[name="cm-nota"]:checked') || {}).value, b = this.querySelector('button[type=submit]');
        if (!nota) return msg(m, T('r_pick'), false);
        b.disabled = true;
        try {
          var tok = await token(onde.route);
          if (!tok) { b.disabled = false; return msg(m, T('r_login'), false); }
          await rpc('community_review_add', { p_profile: id, p_rating: +nota, p_comment: $('#cm-rc').value.trim() }, tok);
          box.innerHTML = ''; msg(m, T('r_ok'), true);
        } catch (er) { b.disabled = false; var x = String(er.message || ''); msg(m, /own_profile/.test(x) ? T('r_own') : /already_reviewed/.test(x) ? T('r_dup') : /login_required/.test(x) ? T('r_login') : T('r_err'), false); }
      };
    };
  }
  // sessão do portal (renova o acesso se precisar); a biblioteca só é carregada quando alguém vai avaliar
  function token(rota) {
    return new Promise(function (res) {
      var usa = function () {
        try {
          var o = { persistSession: true, autoRefreshToken: false, detectSessionInUrl: false }; if (rota !== 'admin') o.storageKey = 'endeavor-client-auth';
          window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseKey, { auth: o }).auth.getSession().then(function (r) { res(r.data && r.data.session ? r.data.session.access_token : null); }, function () { res(null); });
        } catch (e) { res(null); }
      };
      if (window.supabase) return usa();
      var s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.118.0/dist/umd/supabase.js'; s.onload = usa; s.onerror = function () { res(null); }; document.head.appendChild(s);
    });
  }

  rpc('community_on').then(function (on) {
    if (!on) { grade.innerHTML = '<li class="cm-vazio"><strong>' + esc(T('off')) + '</strong></li>'; return; }
    return rpc('community_list').then(function (l) {
      todos = Array.isArray(l) ? l : []; pronto = true; listas(); desenha(); requestAnimationFrame(desenha);
      rpc('community_latest_reviews').then(ultimas, function () { ultimas([]); });
      var pid = (/[?&]p=([0-9a-f-]{36})/.exec(location.search) || [])[1]; if (pid) abrir(pid);
    });
  }).catch(function () { grade.innerHTML = '<li class="cm-vazio"><strong>' + esc(T('off')) + '</strong></li>'; });
})();
