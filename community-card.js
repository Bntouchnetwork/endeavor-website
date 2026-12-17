/* Comunidade: o card e o perfil, iguais na página pública, na prévia do portal e no admin. */
(function () {
  'use strict';
  var TX = {
    en: { company: 'Company', professional: 'Professional', reviews: '{n} reviews', review1: '1 review', noReviews: 'No reviews yet', view: 'View profile', site: 'Website', stars: '{n} out of 5 stars', phone: 'Phone', address: 'Address', license: 'License', whatsapp: 'WhatsApp', waOpen: 'opens WhatsApp in a new tab', country: 'Country', languages: 'Languages' },
    pt: { company: 'Empresa', professional: 'Profissional', reviews: '{n} avaliações', review1: '1 avaliação', noReviews: 'Ainda sem avaliações', view: 'Ver perfil', site: 'Site', stars: '{n} de 5 estrelas', phone: 'Telefone', address: 'Endereço', license: 'Licença', whatsapp: 'WhatsApp', waOpen: 'abre o WhatsApp em uma nova aba', country: 'País', languages: 'Idiomas' },
    es: { company: 'Empresa', professional: 'Profesional', reviews: '{n} reseñas', review1: '1 reseña', noReviews: 'Aún sin reseñas', view: 'Ver perfil', site: 'Sitio web', stars: '{n} de 5 estrellas', phone: 'Teléfono', address: 'Dirección', license: 'Licencia', whatsapp: 'WhatsApp', waOpen: 'abre WhatsApp en una nueva pestaña', country: 'País', languages: 'Idiomas' }
  };
  // Área de atuação: lista fechada de segmentos (o perfil guarda o código; o nome sai no idioma de quem vê)
  var AREAS = [
    ['mortgage', { pt: 'Financiamento imobiliário', en: 'Mortgage', es: 'Financiamiento inmobiliario' }],
    ['commercial_finance', { pt: 'Financiamento comercial', en: 'Commercial financing', es: 'Financiamiento comercial' }],
    ['accounting', { pt: 'Contabilidade e impostos', en: 'Accounting and tax', es: 'Contabilidad e impuestos' }],
    ['legal', { pt: 'Advocacia', en: 'Legal services', es: 'Abogacía' }],
    ['real_estate', { pt: 'Imóveis (corretagem)', en: 'Real estate (brokerage)', es: 'Bienes raíces (corretaje)' }],
    ['insurance', { pt: 'Seguros', en: 'Insurance', es: 'Seguros' }],
    ['logistics', { pt: 'Logística e importação', en: 'Logistics and import', es: 'Logística e importación' }],
    ['marketing_tech', { pt: 'Marketing e tecnologia', en: 'Marketing and technology', es: 'Marketing y tecnología' }],
    ['consulting', { pt: 'Consultoria empresarial', en: 'Business consulting', es: 'Consultoría empresarial' }],
    ['other', { pt: 'Outros', en: 'Other', es: 'Otros' }]
  ];
  function areas(l) { return AREAS.map(function (a) { return [a[0], a[1][l] || a[1].en]; }); }
  function areaName(v, l) { for (var i = 0; i < AREAS.length; i++) if (AREAS[i][0] === v) return AREAS[i][1][l] || AREAS[i][1].en; return v || ''; } // texto antigo (fora da lista) aparece como está
  // Países (código ISO de duas letras; o nome sai no idioma de quem vê) e idiomas de atendimento
  var PAISES = ['US', 'BR', 'AR', 'BO', 'CA', 'CL', 'CO', 'CR', 'DO', 'EC', 'ES', 'GT', 'MX', 'PA', 'PE', 'PT', 'PY', 'UY', 'VE'];
  function countryName(c, l) { if (!/^[A-Z]{2}$/.test(c || '')) return ''; try { return new Intl.DisplayNames([l === 'pt' ? 'pt-BR' : l], { type: 'region' }).of(c) || c; } catch (e) { return c; } }
  function countries(l) { var r = PAISES.slice(2).map(function (c) { return [c, countryName(c, l)]; }).sort(function (a, b) { return a[1].localeCompare(b[1]); }); return [['US', countryName('US', l)], ['BR', countryName('BR', l)]].concat(r); }
  var LINGUAS = { pt: { pt: 'Português', en: 'Portuguese', es: 'Portugués' }, en: { pt: 'Inglês', en: 'English', es: 'Inglés' }, es: { pt: 'Espanhol', en: 'Spanish', es: 'Español' } };
  function langs(l) { return ['pt', 'en', 'es'].map(function (c) { return [c, LINGUAS[c][l] || LINGUAS[c].en]; }); }
  function langNames(v, l) { return (Array.isArray(v) ? v : []).filter(function (c) { return LINGUAS[c]; }).map(function (c) { return LINGUAS[c][l] || LINGUAS[c].en; }).join(', '); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function tx(l, k, v) { var s = (TX[l] || TX.en)[k]; Object.keys(v || {}).forEach(function (n) { s = s.split('{' + n + '}').join(v[n]); }); return s; }
  function img(path) { var c = window.ENDEAVOR_CFG || {}; return path && /^[0-9a-f-]{36}\/[A-Za-z0-9._-]+$/.test(path) ? c.supabaseUrl + '/storage/v1/object/public/community/' + path : ''; }
  function site(u) { return /^https?:\/\/[^\s"'<>]+$/i.test(u || '') ? u : ''; }
  function initials(n) { return String(n || '?').trim().split(/\s+/).slice(0, 2).map(function (w) { return w.charAt(0).toUpperCase(); }).join(''); }
  function stars(l, r) {
    var n = Math.round((+r || 0) * 2) / 2, h = '';
    for (var i = 1; i <= 5; i++) h += '<span class="cm-star' + (n >= i ? ' is-on' : n >= i - .5 ? ' is-half' : '') + '" aria-hidden="true">★</span>';
    return '<span class="cm-stars" role="img" aria-label="' + esc(r == null ? tx(l, 'noReviews') : tx(l, 'stars', { n: (+r || 0).toFixed(1) })) + '">' + h + '</span>';
  }
  function rating(l, p) {
    var n = +p.reviews || 0; if (Array.isArray(p.reviews)) n = p.reviews.length;
    return n ? stars(l, p.rating) + ' <span class="cm-nota">' + (+p.rating || 0).toFixed(1) + ' · ' + esc(n === 1 ? tx(l, 'review1') : tx(l, 'reviews', { n: n })) + '</span>' : stars(l, null); // sem avaliações: as cinco estrelas vazias
  }
  function avatar(p, cls) {
    var u = img(p.kind === 'professional' ? (p.photo_path || p.logo_path) : (p.logo_path || p.photo_path));
    return '<span class="cm-avatar ' + (cls || '') + (p.kind === 'professional' ? ' cm-avatar--round' : '') + '">' + (u ? '<img src="' + esc(u) + '" alt="" loading="lazy">' : '<span aria-hidden="true">' + esc(initials(p.display_name)) + '</span>') + '</span>';
  }
  function place(p) { return [p.city, p.state].filter(Boolean).join(', '); }
  // card do diretório, sem banner (ele aparece só no perfil aberto): logo e nome na mesma linha, a área embaixo do nome, o trecho curto de descrição, a cidade em cima da linha do rodapé e as estrelas
  function card(p, l, o) {
    o = o || {};
    var tag = o.preview ? 'div' : 'button', attrs = o.preview ? '' : ' type="button" data-p="' + esc(p.id) + '"';
    return '<' + tag + ' class="cm-card cm-card--mini"' + attrs + '>' + avatar(p) +
      '<span class="cm-card__top"><strong class="cm-card__nome">' + esc(p.display_name || '—') + '</strong></span>' +
      '<span class="cm-card__meta"><span class="cm-card__onde">' + esc(areaName(p.area, l)) + '</span></span>' +
      '<span class="cm-card__txt">' + esc(p.headline || '') + '</span>' +
      '<span class="cm-card__local">' + esc(place(p)) + '</span>' +
      '<span class="cm-card__pe"><span class="cm-card__aval">' + rating(l, p) + '</span>' + (o.preview ? '' : '<span class="cm-card__ver">' + esc(tx(l, 'view')) + ' →</span>') + '</span></' + tag + '>';
  }
  // topo do perfil: banner; logo abaixo o logo ou a foto com o nome, o segmento e as estrelas (os contatos vão depois do Sobre)
  function profileHead(p, l) {
    var b = img(p.banner_path), foto = p.kind !== 'professional' && p.photo_path && p.logo_path ? img(p.photo_path) : '';
    return '<div class="cm-banner"' + (b ? ' style="background-image:url(\'' + esc(b) + '\')"' : '') + '></div>' +
      '<div class="cm-perfil__id">' + avatar(p, 'cm-avatar--lg') + '<div class="cm-perfil__info"><h2 class="cm-perfil__nome" id="cm-nome">' + esc(p.display_name || '—') + '</h2>' +
      '<p class="cm-perfil__meta"><span class="cm-tipo">' + esc(tx(l, p.kind === 'professional' ? 'professional' : 'company')) + '</span> ' + esc([areaName(p.area, l), place(p)].filter(Boolean).join(' · ')) + '</p>' +
      '<p class="cm-perfil__aval">' + rating(l, p) + '</p></div>' +
      (foto ? '<img class="cm-perfil__foto" src="' + esc(foto) + '" alt="">' : '') + '</div>';
  }
  // número para o link do WhatsApp: só dígitos, com o código do país (10 dígitos sem "+" = número dos EUA)
  function waNum(v) { var t = String(v || '').trim(), d = t.replace(/\D/g, ''); if (d.length === 10 && t.charAt(0) !== '+') d = '1' + d; return d.length >= 8 && d.length <= 15 ? d : ''; }
  // contatos do perfil, um embaixo do outro, sempre na mesma ordem: telefone e WhatsApp (clicáveis), site, licença, endereço, país e idiomas. Campo vazio não aparece.
  function contact(p, l) {
    var tel = String(p.phone || '').trim(), num = tel.replace(/[^\d+]/g, ''), cidade = [p.city, [p.state, p.zip].filter(Boolean).join(' ')].filter(Boolean).join(', ');
    var end = p.address ? [p.address, cidade].filter(Boolean).join(', ') : '', wa = String(p.whatsapp || '').trim(), wn = waNum(wa), s = site(p.website);
    var li = [];
    if (tel) li.push('<div><dt>' + esc(tx(l, 'phone')) + '</dt><dd>' + (num.replace(/\D/g, '').length >= 7 ? '<a href="tel:' + esc(num) + '">' + esc(tel) + '</a>' : esc(tel)) + '</dd></div>');
    if (wa) li.push('<div class="cm-dados__wa"><dt>' + esc(tx(l, 'whatsapp')) + '</dt><dd>' + (wn ? '<a href="https://wa.me/' + wn + '" target="_blank" rel="noopener noreferrer nofollow">' + esc(wa) + '<span class="cm-sr"> (' + esc(tx(l, 'waOpen')) + ')</span></a>' : esc(wa)) + '</dd></div>');
    if (s) li.push('<div><dt>' + esc(tx(l, 'site')) + '</dt><dd><a href="' + esc(s) + '" target="_blank" rel="noopener noreferrer nofollow">' + esc(s.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '')) + '</a></dd></div>');
    if (p.license) li.push('<div><dt>' + esc(tx(l, 'license')) + '</dt><dd>' + esc(p.license) + '</dd></div>');
    if (end) li.push('<div class="cm-dados__end"><dt>' + esc(tx(l, 'address')) + '</dt><dd>' + esc(end) + '</dd></div>');
    var pais = countryName(p.country, l), ling = langNames(p.languages, l);
    if (pais) li.push('<div><dt>' + esc(tx(l, 'country')) + '</dt><dd>' + esc(pais) + '</dd></div>');
    if (ling) li.push('<div><dt>' + esc(tx(l, 'languages')) + '</dt><dd>' + esc(ling) + '</dd></div>');
    return li.length ? '<dl class="cm-dados">' + li.join('') + '</dl>' : '';
  }
  window.ECommunity = { areas: areas, areaName: areaName, countries: countries, countryName: countryName, langs: langs, langNames: langNames, card: card, profileHead: profileHead, contact: contact, stars: stars, img: img, esc: esc, site: site };
})();
