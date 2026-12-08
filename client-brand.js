/* Portal do cliente > Configurações > Marca (CRM White Label): o logo e a cor do cliente no portal dele e da equipe.
   O login continua pelo site da Endeavor; a marca aparece depois de entrar. */
(function () {
  'use strict';
  var D = {
    en: { tab: 'Brand', h: 'Your brand in the portal', lead: 'Your logo and color appear in the portal for you and your team. Everyone still signs in on the Endeavor site.', logo: 'Logo', up: 'Upload logo', change: 'Change logo', remove: 'Remove', name: 'Name shown next to the logo (optional)', color: 'Main color', other: 'Another color', save: 'Save brand', reset: 'Back to the Endeavor look', saved: 'Brand saved.', cleared: 'The portal is back to the Endeavor look.', imgBad: 'Choose a PNG, JPG or WebP image of up to 3 MB.', weak: 'This color is too light for white text. Choose a darker one.', prev: 'Preview', btn: 'Button', by: 'Platform by Endeavor Business Hub' },
    pt: { tab: 'Marca', h: 'A sua marca no portal', lead: 'O seu logo e a sua cor aparecem no portal para você e a sua equipe. Todos continuam entrando pelo site da Endeavor.', logo: 'Logo', up: 'Enviar logo', change: 'Trocar logo', remove: 'Remover', name: 'Nome ao lado do logo (opcional)', color: 'Cor principal', other: 'Outra cor', save: 'Salvar marca', reset: 'Voltar ao visual da Endeavor', saved: 'Marca salva.', cleared: 'O portal voltou ao visual da Endeavor.', imgBad: 'Escolha uma imagem PNG, JPG ou WebP de até 3 MB.', weak: 'Esta cor é clara demais para texto branco. Escolha uma mais escura.', prev: 'Prévia', btn: 'Botão', by: 'Plataforma da Endeavor Business Hub' },
    es: { tab: 'Marca', h: 'Su marca en el portal', lead: 'Su logo y su color aparecen en el portal para usted y su equipo. Todos siguen entrando por el sitio de Endeavor.', logo: 'Logo', up: 'Subir logo', change: 'Cambiar logo', remove: 'Quitar', name: 'Nombre junto al logo (opcional)', color: 'Color principal', other: 'Otro color', save: 'Guardar marca', reset: 'Volver al aspecto de Endeavor', saved: 'Marca guardada.', cleared: 'El portal volvió al aspecto de Endeavor.', imgBad: 'Elija una imagen PNG, JPG o WebP de hasta 3 MB.', weak: 'Este color es demasiado claro para texto blanco. Elija uno más oscuro.', prev: 'Vista previa', btn: 'Botón', by: 'Plataforma de Endeavor Business Hub' }
  };
  var CORES = ['#16335b', '#0b5cab', '#0f6e6e', '#1f6b3a', '#7a1f2e', '#a4481f', '#5b2a6e', '#30363d'];
  function lum(h) { var c = [1, 3, 5].map(function (i) { var v = parseInt(h.substr(i, 2), 16) / 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; }
  function forte(h) { return /^#[0-9a-f]{6}$/.test(h) && 1.05 / (lum(h) + .05) >= 4.5; }
  function url(sb, path) { var c = window.ENDEAVOR_CFG || {}; return path && /^[0-9a-f-]{36}\/[A-Za-z0-9._-]+$/.test(path) ? c.supabaseUrl + '/storage/v1/object/public/sites/' + path : ''; }

  // aplica a marca no cabeçalho e nos botões do portal (ou volta ao visual da Endeavor)
  function apply(S, sb) {
    var b = S && S.client && S.client.brand, img = document.querySelector('.portal-top__logo'), root = document.documentElement, nm = document.getElementById('marca-nome');
    if (!img) return;
    if (!img.dataset.orig) img.dataset.orig = img.getAttribute('src');
    var on = !!(b && (b.logo_path || b.color || b.name) && (S.services || []).indexOf('crm') > -1);
    document.body.classList.toggle('has-marca', on);
    if (on && b.color && forte(b.color)) root.style.setProperty('--marca', b.color); else root.style.removeProperty('--marca');
    img.src = on && b.logo_path ? url(sb, b.logo_path) : img.dataset.orig; img.alt = on && b.logo_path ? (b.name || S.client.name || '') : '';
    img.classList.toggle('portal-top__logo--marca', !!(on && b.logo_path));
    if (on && b.name) { if (!nm) { nm = document.createElement('span'); nm.id = 'marca-nome'; nm.className = 'portal-top__marca'; img.closest('a').after(nm); } nm.textContent = b.name; } else if (nm) nm.remove();
  }

  function render(box, X) {
    var L = D[X.L] ? X.L : 'en', T = D[L], S = X.S, sb = X.sb, esc = X.esc, cid = S.client.id, b = Object.assign({ logo_path: '', color: '', name: '' }, S.client.brand || {});
    function desenha() {
      var lu = url(sb, b.logo_path), cor = b.color || '#16335b';
      box.innerHTML = '<div class="mk-grid"><section class="portal-card mk-form"><h2 class="portal-h2">' + T.h + '</h2><p class="portal-muted">' + T.lead + '</p>' +
        '<div class="sb-img"><span class="sb-thumb mk-thumb"' + (lu ? ' style="background-image:url(\'' + esc(lu) + '\')"' : '') + '></span><div><strong>' + T.logo + '</strong><div class="portal-btn-row"><label class="btn btn--ghost btn--xs" for="mk-f">' + (lu ? T.change : T.up) + '</label><input type="file" class="sr-only" id="mk-f" accept="image/png,image/jpeg,image/webp">' + (lu ? '<button class="btn btn--ghost btn--xs" type="button" id="mk-rm">' + T.remove + '</button>' : '') + '</div></div></div>' +
        '<div class="field"><label for="mk-n">' + T.name + '</label><input id="mk-n" type="text" maxlength="60" value="' + esc(b.name || '') + '"></div>' +
        '<fieldset class="sb-set"><legend>' + T.color + '</legend><div class="mk-cores">' + CORES.map(function (c) { return '<button type="button" class="mk-cor" data-cor="' + c + '" aria-pressed="' + (cor === c) + '" style="background:' + c + '"><span class="sr-only">' + c + '</span></button>'; }).join('') +
        '<label class="mk-outra" for="mk-c">' + T.other + ' <input type="color" id="mk-c" value="' + esc(cor) + '"></label></div></fieldset>' +
        '<div class="portal-alert" id="mk-m" role="status"></div><div class="portal-btn-row"><button class="btn btn--navy btn--sm" type="button" id="mk-save">' + T.save + '</button><button class="btn btn--ghost btn--sm" type="button" id="mk-reset">' + T.reset + '</button></div></section>' +
        '<section class="portal-card mk-prev" aria-label="' + T.prev + '"><h2 class="portal-h2">' + T.prev + '</h2><div class="mk-mock"><div class="mk-mock__top" style="box-shadow:inset 0 -3px 0 ' + esc(cor) + '">' + (lu ? '<img src="' + esc(lu) + '" alt="">' : '<span class="mk-mock__ph">' + T.logo + '</span>') + '<strong>' + esc(b.name || '') + '</strong></div><div class="mk-mock__body"><span class="mk-mock__btn" style="background:' + esc(cor) + '">' + T.btn + '</span><i></i><i></i><i></i></div></div><p class="portal-muted mk-by">' + T.by + '</p></section></div>';
      var m = box.querySelector('#mk-m');
      box.querySelector('#mk-n').addEventListener('input', function () { b.name = this.value.trim(); box.querySelector('.mk-mock__top strong').textContent = b.name; });
      box.querySelectorAll('[data-cor]').forEach(function (x) { x.onclick = function () { b.color = x.dataset.cor; desenha(); }; });
      box.querySelector('#mk-c').addEventListener('change', function () { var v = this.value.toLowerCase(); if (!forte(v)) { X.msg(m, T.weak, 'error'); return; } b.color = v; desenha(); });
      if (box.querySelector('#mk-rm')) box.querySelector('#mk-rm').onclick = function () { b.logo_path = ''; desenha(); };
      box.querySelector('#mk-f').onchange = async function () {
        var f = this.files[0]; if (!f || !/^image\/(png|jpeg|webp)$/.test(f.type) || f.size > 3 * 1024 * 1024) return X.msg(m, T.imgBad, 'error');
        var path = cid + '/marca-' + crypto.randomUUID().slice(0, 10) + '.' + ({ 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' })[f.type];
        var up = await sb.storage.from('sites').upload(path, f, { contentType: f.type, cacheControl: '3600' });
        if (up.error) return X.msg(m, X.errText(up.error), 'error');
        b.logo_path = path; desenha();
      };
      var grava = async function (p, ok) {
        var r = await sb.rpc('client_set_brand', { p_client: cid, p: p });
        if (r.error) return X.msg(box.querySelector('#mk-m'), X.errText(r.error), 'error');
        S.client.brand = r.data || null; b = Object.assign({ logo_path: '', color: '', name: '' }, S.client.brand || {}); apply(S, sb); desenha(); X.msg(box.querySelector('#mk-m'), ok, 'ok');
      };
      box.querySelector('#mk-save').onclick = function () { b.name = box.querySelector('#mk-n').value.trim(); if (b.color && !forte(b.color)) return X.msg(m, T.weak, 'error'); grava({ logo_path: b.logo_path, color: b.color, name: b.name }, T.saved); };
      box.querySelector('#mk-reset').onclick = function () { grava({}, T.cleared); };
    }
    desenha();
  }
  window.EBrand = { apply: apply, render: render, label: function (l) { return (D[l] || D.en).tab; }, strong: forte };
})();
