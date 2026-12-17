/* País e estado: listas para os cadastros (parceiros). O país é guardado pelo código (US, BR…) e o estado pela sigla (FL, SP…);
   nos países sem lista de estados o estado é texto digitado. Nomes dos países vêm do próprio navegador, no idioma da tela. */
(function () {
  'use strict';
  var CODES = 'US BR CA MX AR CO CL PE UY PY BO EC VE CR PA DO GT HN SV NI CU PR JM BS TT PT ES FR IT DE GB IE NL BE CH AT SE NO DK FI PL CZ GR TR IL AE SA IN CN JP KR SG AU NZ ZA NG EG MA AO MZ CV'.split(' ');
  var US = 'AL:Alabama AK:Alaska AZ:Arizona AR:Arkansas CA:California CO:Colorado CT:Connecticut DE:Delaware DC:District_of_Columbia FL:Florida GA:Georgia HI:Hawaii ID:Idaho IL:Illinois IN:Indiana IA:Iowa KS:Kansas KY:Kentucky LA:Louisiana ME:Maine MD:Maryland MA:Massachusetts MI:Michigan MN:Minnesota MS:Mississippi MO:Missouri MT:Montana NE:Nebraska NV:Nevada NH:New_Hampshire NJ:New_Jersey NM:New_Mexico NY:New_York NC:North_Carolina ND:North_Dakota OH:Ohio OK:Oklahoma OR:Oregon PA:Pennsylvania RI:Rhode_Island SC:South_Carolina SD:South_Dakota TN:Tennessee TX:Texas UT:Utah VT:Vermont VA:Virginia WA:Washington WV:West_Virginia WI:Wisconsin WY:Wyoming';
  var BR = 'AC:Acre AL:Alagoas AP:Amapá AM:Amazonas BA:Bahia CE:Ceará DF:Distrito_Federal ES:Espírito_Santo GO:Goiás MA:Maranhão MT:Mato_Grosso MS:Mato_Grosso_do_Sul MG:Minas_Gerais PA:Pará PB:Paraíba PR:Paraná PE:Pernambuco PI:Piauí RJ:Rio_de_Janeiro RN:Rio_Grande_do_Norte RS:Rio_Grande_do_Sul RO:Rondônia RR:Roraima SC:Santa_Catarina SP:São_Paulo SE:Sergipe TO:Tocantins';
  var lista = function (s) { return s.split(' ').map(function (x) { var p = x.split(':'); return [p[0], p[1].replace(/_/g, ' ')]; }); };
  var STATES = { US: lista(US), BR: lista(BR) };
  var FIXO = { en: { US: 'United States', BR: 'Brazil' }, pt: { US: 'Estados Unidos', BR: 'Brasil' }, es: { US: 'Estados Unidos', BR: 'Brasil' } };
  var dn = {};
  function countryName(code, lang) {
    if (!code) return '';
    lang = /^(en|pt|es)$/.test(lang || '') ? lang : 'pt';
    if (!/^[A-Z]{2}$/.test(code)) return code;                       // cadastro antigo, com o país escrito por extenso
    if (FIXO[lang][code]) return FIXO[lang][code];
    try { dn[lang] = dn[lang] || new Intl.DisplayNames([lang], { type: 'region' }); return dn[lang].of(code) || code; } catch (e) { return code; }
  }
  function countries(lang) {
    var r = CODES.slice(2).map(function (c) { return [c, countryName(c, lang)]; }).sort(function (a, b) { return a[1].localeCompare(b[1], lang); });
    return [['US', countryName('US', lang)], ['BR', countryName('BR', lang)]].concat(r);
  }
  function stateName(country, st) { var l = STATES[country], a = l && l.filter(function (x) { return x[0] === st; })[0]; return a ? a[1] : (st || ''); }
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); };
  // Liga um <select> de país a um campo de estado: com lista (EUA, Brasil) o estado vira <select>; nos outros países, texto.
  // box = elemento que recebe o campo de estado; o campo sempre tem o id dado em idEstado.
  function wire(selPais, box, idEstado, opts) {
    opts = opts || {};
    var lang = opts.lang || 'pt', vazio = opts.empty || '—';
    var atual = function () { var e = box.querySelector('#' + idEstado); return e ? e.value.trim() : (opts.state || ''); };
    function paises(v) {
      var ls = countries(lang), tem = !v || ls.some(function (c) { return c[0] === v; });
      selPais.innerHTML = '<option value="">' + esc(vazio) + '</option>' + (tem ? '' : '<option value="' + esc(v) + '">' + esc(v) + '</option>') + ls.map(function (c) { return '<option value="' + c[0] + '">' + esc(c[1]) + '</option>'; }).join('');
      selPais.value = v || '';
    }
    function estados(v) {
      var l = STATES[selPais.value];
      box.innerHTML = l ? '<select id="' + idEstado + '"><option value="">' + esc(vazio) + '</option>' + l.map(function (s) { return '<option value="' + s[0] + '">' + esc(s[1]) + '</option>'; }).join('') + '</select>'
        : '<input id="' + idEstado + '" maxlength="80" autocomplete="address-level1">';
      var e = box.querySelector('#' + idEstado); if (l) e.value = l.some(function (s) { return s[0] === v; }) ? v : ''; else e.value = v || '';
    }
    var c0 = opts.country || '';
    if (c0 && !/^[A-Z]{2}$/.test(c0)) { var achou = CODES.filter(function (c) { return ['en', 'pt', 'es'].some(function (l) { return countryName(c, l).toLowerCase() === c0.toLowerCase(); }); })[0]; if (achou) c0 = achou; }
    paises(c0); estados(opts.state || '');
    selPais.addEventListener('change', function () { estados(''); });
    return { country: function () { return selPais.value; }, state: atual, relang: function (l) { lang = l; var v = selPais.value, s = atual(); paises(v); estados(s); } };
  }
  window.EGeo = { countries: countries, countryName: countryName, states: STATES, stateName: stateName, wire: wire };
})();
