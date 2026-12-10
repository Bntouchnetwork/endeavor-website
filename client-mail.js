/* Portal do cliente > Registered Agent & Mailbox.
   Correspondências: a caixa de entrada digital de cada empresa (ver, baixar, pedir o envio físico).
   Serviços (titular): o que está contratado, o endereço, contratar um serviço e pedir a troca do Registered Agent.
   O pagamento segue pela loja e pela cobrança que já existem no portal. */
(function () {
  'use strict';
  var D = {
    en: { nav: 'Registered Agent & Mailbox', short: 'Agent & Mailbox', lead: 'Your registered agent services and the mail received for your companies.', tMail: 'Mail', tSvc: 'Services', all: 'All companies', allCat: 'All types', unread: 'Unread only', none: 'No mail yet', noneP: 'Scanned mail for your companies appears here as soon as it arrives.', noneF: 'Nothing matches this filter.', view: 'View', down: 'Download', fwd: 'Forward original', fwdT: 'Forward the original by mail', shred: 'Shred', shredQ: 'Ask us to destroy the paper original of this document? This cannot be undone. The scanned copy stays here.', shredOk: 'Marked for shred. We will have the original destroyed.', shredReq: 'Marked for shred', shredDone: 'Original destroyed', shredNo: 'Shred not available for this document', shredLegal: 'Legal documents cannot be shredded from here. Talk to Endeavor.', close: 'Close', loading: 'Opening the preview…', addrV: 'Your address (with suite)', fwdP: 'Tell us the delivery address. Physical forwarding depends on the type of document and may have a cost; we will confirm before sending.', fwdL: 'Delivery address and notes', send: 'Send request', fwdOk: 'Request sent. We will contact you to confirm.', fwdReq: 'Physical mail requested', fwdDone: 'Physical mail sent', fwdNo: 'Physical mail not available for this document', urgent: 'Urgent', high: 'Important', isNew: 'New', pages: 'p.', sum: 'AI summary', sumNote: 'Summary written by AI. Read the document itself before acting.', from: 'From',
      cat: { government: 'Government', irs: 'IRS notice', state: 'State notice', legal: 'Legal document', sop: 'Service of process', business: 'Business mail', annual_report: 'Annual report notice', other: 'Other' },
      yours: 'Your services', agent: 'Registered agent', addr: 'Address on file', noAddr: 'Endeavor will show the address here when the service is active.', renews: 'Renews on', autoRenew: 'Renews automatically. Payments are in Billing.', active: 'Active', since: 'since', noSvc: 'No registered agent service on file for this company yet.', billing: 'Open Billing',
      hire: 'Order a service', svc: 'Service', co: 'Company', state: 'State of registration', kind: 'What do you need?', kNew: 'New service', kChange: 'Change my registered agent to Endeavor', cur: 'Current registered agent (name)', order: 'Send order', noCat: 'No services are open for online orders yet. Talk to Endeavor.', per: { year: '/year', month: '/month', once: 'one-time' }, ask: 'Price on request',
      orders: 'Your orders', noOrd: 'No orders yet.', ost: { requested: 'Received: waiting for payment', awaiting_payment: 'Waiting for payment', paid: 'Paid: being set up', sent: 'Being set up', active: 'Active', failed: 'Being reviewed by Endeavor', canceled: 'Canceled' }, pay: 'Pay now', payLater: 'Endeavor will send you the invoice.', ordOk: 'Order received.', ordDup: 'You already have an open order for this service, company and state.', ordCov: 'Order received. It is covered by your active plan.', eState: 'This service is not available in this state.', eGen: 'Could not complete this now. Try again.', eSel: 'Choose the service, the company and the state.', prev: 'Previous', next: 'Next' },
    pt: { nav: 'Registered Agent & Mailbox', short: 'Agent & Mailbox', lead: 'Os seus serviços de Registered Agent e as correspondências recebidas para as suas empresas.', tMail: 'Correspondências', tSvc: 'Serviços', all: 'Todas as empresas', allCat: 'Todos os tipos', unread: 'Só as não lidas', none: 'Nenhuma correspondência ainda', noneP: 'As correspondências digitalizadas das suas empresas aparecem aqui assim que chegam.', noneF: 'Nada corresponde a este filtro.', view: 'Ver', down: 'Baixar', fwd: 'Encaminhar original', fwdT: 'Encaminhar o original pelo correio', shred: 'Shred', shredQ: 'Pedir a destruição do papel original deste documento? Isso não pode ser desfeito. A cópia digitalizada continua aqui.', shredOk: 'Marcada para shred. Vamos providenciar a destruição do original.', shredReq: 'Marcada para shred', shredDone: 'Original destruído', shredNo: 'Shred indisponível para este documento', shredLegal: 'Documentos legais não podem ser destruídos por aqui. Fale com a Endeavor.', close: 'Fechar', loading: 'Abrindo a prévia…', addrV: 'O seu endereço (com a suite)', fwdP: 'Informe o endereço de entrega. O envio físico depende do tipo de documento e pode ter custo; confirmamos antes de enviar.', fwdL: 'Endereço de entrega e observações', send: 'Enviar pedido', fwdOk: 'Pedido enviado. Entraremos em contato para confirmar.', fwdReq: 'Envio físico pedido', fwdDone: 'Envio físico feito', fwdNo: 'Envio físico indisponível para este documento', urgent: 'Urgente', high: 'Importante', isNew: 'Nova', pages: 'p.', sum: 'Resumo da IA', sumNote: 'Resumo escrito por IA. Leia o documento antes de agir.', from: 'De',
      cat: { government: 'Governo', irs: 'Aviso do IRS', state: 'Aviso do estado', legal: 'Documento legal', sop: 'Citação judicial', business: 'Correspondência comercial', annual_report: 'Aviso de Annual Report', other: 'Outros' },
      yours: 'Os seus serviços', agent: 'Registered agent', addr: 'Endereço cadastrado', noAddr: 'A Endeavor mostra o endereço aqui quando o serviço estiver ativo.', renews: 'Renova em', autoRenew: 'Renova automaticamente. Os pagamentos estão em Cobrança.', active: 'Ativo', since: 'desde', noSvc: 'Ainda não há serviço de Registered Agent registrado para esta empresa.', billing: 'Abrir Cobrança',
      hire: 'Contratar um serviço', svc: 'Serviço', co: 'Empresa', state: 'Estado de registro', kind: 'O que você precisa?', kNew: 'Serviço novo', kChange: 'Trocar o meu Registered Agent para a Endeavor', cur: 'Registered agent atual (nome)', order: 'Enviar pedido', noCat: 'Ainda não há serviços abertos para pedido online. Fale com a Endeavor.', per: { year: '/ano', month: '/mês', once: 'pagamento único' }, ask: 'Preço sob consulta',
      orders: 'Os seus pedidos', noOrd: 'Nenhum pedido ainda.', ost: { requested: 'Recebido: aguardando pagamento', awaiting_payment: 'Aguardando pagamento', paid: 'Pago: em preparação', sent: 'Em preparação', active: 'Ativo', failed: 'Em revisão pela Endeavor', canceled: 'Cancelado' }, pay: 'Pagar agora', payLater: 'A Endeavor envia a fatura.', ordOk: 'Pedido recebido.', ordDup: 'Você já tem um pedido aberto para este serviço, empresa e estado.', ordCov: 'Pedido recebido. Ele já está coberto pelo seu plano ativo.', eState: 'Este serviço não está disponível neste estado.', eGen: 'Não foi possível concluir agora. Tente de novo.', eSel: 'Escolha o serviço, a empresa e o estado.', prev: 'Anterior', next: 'Próxima' },
    es: { nav: 'Registered Agent & Mailbox', short: 'Agent & Mailbox', lead: 'Sus servicios de Registered Agent y la correspondencia recibida para sus empresas.', tMail: 'Correspondencia', tSvc: 'Servicios', all: 'Todas las empresas', allCat: 'Todos los tipos', unread: 'Solo no leídas', none: 'Aún no hay correspondencia', noneP: 'La correspondencia digitalizada de sus empresas aparece aquí en cuanto llega.', noneF: 'Nada coincide con este filtro.', view: 'Ver', down: 'Descargar', fwd: 'Reenviar original', fwdT: 'Reenviar el original por correo', shred: 'Shred', shredQ: '¿Pedir la destrucción del papel original de este documento? No se puede deshacer. La copia digitalizada sigue aquí.', shredOk: 'Marcada para shred. Gestionaremos la destrucción del original.', shredReq: 'Marcada para shred', shredDone: 'Original destruido', shredNo: 'Shred no disponible para este documento', shredLegal: 'Los documentos legales no se pueden destruir desde aquí. Hable con Endeavor.', close: 'Cerrar', loading: 'Abriendo la vista previa…', addrV: 'Su dirección (con la suite)', fwdP: 'Indique la dirección de entrega. El envío físico depende del tipo de documento y puede tener costo; confirmamos antes de enviar.', fwdL: 'Dirección de entrega y notas', send: 'Enviar pedido', fwdOk: 'Pedido enviado. Nos pondremos en contacto para confirmar.', fwdReq: 'Envío físico pedido', fwdDone: 'Envío físico hecho', fwdNo: 'Envío físico no disponible para este documento', urgent: 'Urgente', high: 'Importante', isNew: 'Nueva', pages: 'p.', sum: 'Resumen de la IA', sumNote: 'Resumen escrito por IA. Lea el documento antes de actuar.', from: 'De',
      cat: { government: 'Gobierno', irs: 'Aviso del IRS', state: 'Aviso del estado', legal: 'Documento legal', sop: 'Citación judicial', business: 'Correspondencia comercial', annual_report: 'Aviso de Annual Report', other: 'Otros' },
      yours: 'Sus servicios', agent: 'Registered agent', addr: 'Dirección registrada', noAddr: 'Endeavor muestra la dirección aquí cuando el servicio esté activo.', renews: 'Renueva el', autoRenew: 'Se renueva automáticamente. Los pagos están en Cobros.', active: 'Activo', since: 'desde', noSvc: 'Aún no hay servicio de Registered Agent registrado para esta empresa.', billing: 'Abrir Cobros',
      hire: 'Contratar un servicio', svc: 'Servicio', co: 'Empresa', state: 'Estado de registro', kind: '¿Qué necesita?', kNew: 'Servicio nuevo', kChange: 'Cambiar mi Registered Agent a Endeavor', cur: 'Registered agent actual (nombre)', order: 'Enviar pedido', noCat: 'Aún no hay servicios abiertos para pedido en línea. Hable con Endeavor.', per: { year: '/año', month: '/mes', once: 'pago único' }, ask: 'Precio a consultar',
      orders: 'Sus pedidos', noOrd: 'Aún no hay pedidos.', ost: { requested: 'Recibido: esperando el pago', awaiting_payment: 'Esperando el pago', paid: 'Pagado: en preparación', sent: 'En preparación', active: 'Activo', failed: 'En revisión por Endeavor', canceled: 'Cancelado' }, pay: 'Pagar ahora', payLater: 'Endeavor le envía la factura.', ordOk: 'Pedido recibido.', ordDup: 'Ya tiene un pedido abierto para este servicio, empresa y estado.', ordCov: 'Pedido recibido. Ya está cubierto por su plan activo.', eState: 'Este servicio no está disponible en este estado.', eGen: 'No se pudo completar ahora. Intente de nuevo.', eSel: 'Elija el servicio, la empresa y el estado.', prev: 'Anterior', next: 'Siguiente' }
  };
  var SVC = { ra_service: 'Registered Agent', ra_renewal: 'Registered Agent Renewal', ra_change: 'Change of Registered Agent', formation: 'Business Formation', virtual_mailbox: 'Virtual Address + Mailing Service', business_address: 'Business Address', mail_forwarding: 'Mail Forwarding', doc_scanning: 'Document Scanning' };
  var lg = function (L) { return D[L] ? L : 'en'; };
  var money = function (c) { return '$' + (c / 100).toLocaleString('en-US', { minimumFractionDigits: c % 100 ? 2 : 0 }); };
  async function call(X, action, extra) {
    var sess = (await X.sb.auth.getSession()).data.session;
    var r = await fetch(X.CFG.functionsUrl + '/regagent', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: X.CFG.supabaseKey, Authorization: 'Bearer ' + sess.access_token }, body: JSON.stringify(Object.assign({ action: action, client_id: X.S.client.id }, extra || {})) });
    var j = await r.json().catch(function () { return {}; });
    if (!r.ok || j.error) { var e = new Error(j.error || 'error'); e.code = j.error; throw e; }
    return j;
  }
  // páginas com flechas: no computador a lista cabe na tela, sem rolagem
  function pager(box, itens, porPag, desenha, T) {
    var pg = 0, n = Math.max(1, Math.ceil(itens.length / porPag));
    function mostra() {
      pg = Math.max(0, Math.min(pg, n - 1));
      box.innerHTML = itens.slice(pg * porPag, pg * porPag + porPag).map(desenha).join('') + (n > 1 ? '<nav class="sv-pager mb-pg" aria-label="' + T.next + '"><button type="button" class="sv-seta" data-p="-1" aria-label="' + T.prev + '"' + (pg === 0 ? ' disabled' : '') + '>‹</button><span aria-live="polite">' + (pg + 1) + '/' + n + '</span><button type="button" class="sv-seta" data-p="1" aria-label="' + T.next + '"' + (pg >= n - 1 ? ' disabled' : '') + '>›</button></nav>' : '');
      box.querySelectorAll('[data-p]').forEach(function (b) { b.onclick = function () { pg += +b.dataset.p; mostra(); if (box.onpage) box.onpage(); }; });
      if (box.onpage) box.onpage();
    }
    mostra();
  }
  var porTela = function (alt, min) { return window.innerWidth < 1000 ? 50 : Math.max(min, Math.floor((window.innerHeight - 330) / alt)); };

  async function render(view, X) {
    var L = lg(X.L), T = D[L], S = X.S, sb = X.sb, esc = X.esc, dono = !!S.perms.owner, aba = dono && X.param('tab') === 'servicos' ? 'svc' : 'mail';
    var abas = dono ? '<nav class="subtabs" aria-label="' + esc(T.nav) + '"><a href="#/mailbox"' + (aba === 'mail' ? ' aria-current="page"' : '') + '>' + T.tMail + '</a><a href="#/mailbox?tab=servicos"' + (aba === 'svc' ? ' aria-current="page"' : '') + '>' + T.tSvc + '</a></nav>' : '';
    var coNome = function (id) { var c = (S.companies || []).filter(function (x) { return x.id === id; })[0]; return c ? c.legal_name : ''; };

    if (aba === 'mail') {
      var its = (await sb.from('mail_items').select('id, title, sender, received_at, created_at, category, priority, read_at, ai, company_id, pages, forward_status, shred_status, path').eq('client_id', S.client.id).order('received_at', { ascending: false, nullsFirst: false }).limit(300)).data || [];
      var peso = function (i) { return !i.read_at && i.priority === 'urgent' ? 0 : 1; };
      its.sort(function (a, b) { return peso(a) - peso(b); });   // urgente não lida sempre no topo; o resto por data
      var f = { co: '', cat: '', un: false };
      view.innerHTML = X.head(T.nav, T.lead) + abas + '<div class="sv-fit mb-fit"><div class="doc-barra mb-barra">' +
        ((S.companies || []).length > 1 ? '<label class="sr-only" for="mb-co">' + T.co + '</label><select id="mb-co"><option value="">' + T.all + '</option>' + S.companies.map(function (c) { return '<option value="' + c.id + '">' + esc(c.legal_name) + '</option>'; }).join('') + '</select>' : '') +
        '<label class="sr-only" for="mb-cat">' + T.allCat + '</label><select id="mb-cat"><option value="">' + T.allCat + '</option>' + Object.keys(T.cat).map(function (k) { return '<option value="' + k + '">' + T.cat[k] + '</option>'; }).join('') + '</select>' +
        '<span class="check-row mb-un"><input type="checkbox" id="mb-un"><label for="mb-un">' + T.unread + '</label></span></div><div class="portal-alert" id="mb-m" role="status"></div><div class="portal-card mb-lista" id="mb-list"></div></div>';
      var box = view.querySelector('#mb-list'), m = view.querySelector('#mb-m');
      var linha = function (i) {
        var res = i.ai && i.ai.summary && (i.ai.summary[L] || i.ai.summary.en), dt = i.received_at || i.created_at;
        return '<article class="mb-item' + (i.read_at ? '' : ' mb-item--nova') + (i.priority === 'urgent' ? ' mb-item--urg' : '') + '" data-id="' + i.id + '"><div class="mb-item__t"><h3>' + (i.read_at ? '' : '<span class="mb-dot" title="' + T.isNew + '"></span><span class="sr-only">' + T.isNew + ': </span>') + esc(i.title) + '</h3>' +
          '<p class="mb-meta"><span class="pill mb-cat mb-cat--' + i.category + '">' + T.cat[i.category] + '</span>' + (i.priority !== 'normal' ? '<strong class="mb-pri mb-pri--' + i.priority + '">' + (i.priority === 'urgent' ? T.urgent : T.high) + '</strong>' : '') + '<span>' + esc(X.fmtDate(dt)) + '</span>' + (coNome(i.company_id) ? '<span>' + esc(coNome(i.company_id)) + '</span>' : '') + (i.sender ? '<span>' + T.from + ': ' + esc(i.sender) + '</span>' : '') + (i.pages ? '<span>' + i.pages + ' ' + T.pages + '</span>' : '') + '</p>' +
          (res ? '<p class="mb-sum" title="' + esc(T.sumNote) + '"><strong>' + T.sum + ':</strong> ' + esc(res) + '</p>' : '') +
          (i.forward_status ? '<p class="mb-fw">' + (i.forward_status === 'requested' ? T.fwdReq : i.forward_status === 'done' ? T.fwdDone : T.fwdNo) + '</p>' : '') +
          (i.shred_status ? '<p class="mb-fw">' + (i.shred_status === 'requested' ? T.shredReq : i.shred_status === 'done' ? T.shredDone : T.shredNo) + '</p>' : '') + '</div>' +
          '<div class="portal-btn-row mb-acoes"><button class="btn btn--navy btn--xs" type="button" data-ver="' + i.id + '">' + T.view + '</button><button class="btn btn--ghost btn--xs" type="button" data-down="' + i.id + '">' + T.down + '</button>' + (dono && !i.forward_status && !i.shred_status ? '<button class="btn btn--ghost btn--xs" type="button" data-fwd="' + i.id + '">' + T.fwd + '</button>' : '') + (dono && !i.shred_status && i.forward_status !== 'requested' && i.category !== 'sop' && i.category !== 'legal' ? '<button class="btn btn--ghost btn--xs" type="button" data-shred="' + i.id + '">' + T.shred + '</button>' : '') + '</div></article>';
      };
      var lido = function (id) { var i = its.filter(function (x) { return x.id === id; })[0]; if (i && !i.read_at) { i.read_at = new Date().toISOString(); var a = box.querySelector('[data-id="' + id + '"]'); if (a) { a.classList.remove('mb-item--nova'); var d = a.querySelector('.mb-dot'); if (d) d.remove(); } badge(X); } };
      var baixa = function (id) { call(X, 'mail_url', { id: id, download: true }).then(function (r) { lido(id); var a = document.createElement('a'); a.href = r.url; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove(); }, function () { X.msg(m, T.eGen, 'error'); }); };
      // Visualizar: a prévia abre dentro da própria página
      var abre = function (id, down) {
        if (down) return baixa(id);
        var i = its.filter(function (x) { return x.id === id; })[0];
        var o = X.openOverlay('<div class="mb-pv"><div class="drawer__head"><h2 class="portal-h2" style="margin:0">' + esc(i.title) + '</h2><button class="close-x" type="button" aria-label="' + T.close + '">×</button></div><div class="mb-pv__doc" id="mb-pv-doc"><p class="portal-muted">' + T.loading + '</p></div><div class="portal-btn-row"><button class="btn btn--navy btn--sm" type="button" id="mb-pv-down">' + T.down + '</button></div></div>');
        o.classList.add('overlay--largo');
        o.querySelector('#mb-pv-down').onclick = function () { baixa(id); };
        call(X, 'mail_url', { id: id }).then(function (r) { lido(id); var d = o.querySelector('#mb-pv-doc'); if (d) d.innerHTML = /png$/.test(i.path || '') ? '<img src="' + esc(r.url) + '" alt="' + esc(i.title) + '">' : '<iframe src="' + esc(r.url) + '#view=FitH" title="' + esc(i.title) + '"></iframe>'; }, function () { var d = o.querySelector('#mb-pv-doc'); if (d) d.innerHTML = '<p>' + T.eGen + '</p>'; });
      };
      box.onpage = function () {
        box.querySelectorAll('[data-ver]').forEach(function (b) { b.onclick = function () { abre(b.dataset.ver); }; });
        box.querySelectorAll('[data-down]').forEach(function (b) { b.onclick = function () { abre(b.dataset.down, true); }; });
        box.querySelectorAll('[data-fwd]').forEach(function (b) { b.onclick = function () {
          var o = X.openOverlay('<div class="drawer__head"><h2 class="portal-h2" style="margin:0">' + T.fwdT + '</h2><button class="close-x" type="button" aria-label="×">×</button></div><form class="portal-form" id="mb-fw" novalidate><p class="portal-muted">' + T.fwdP + '</p><div class="field"><label for="mb-fw-n">' + T.fwdL + '</label><textarea id="mb-fw-n" rows="4" maxlength="500" required></textarea></div><div class="portal-alert" id="mb-fw-m" role="status"></div><div class="portal-btn-row"><button class="btn btn--navy btn--sm" type="submit">' + T.send + '</button></div></form>');
          o.querySelector('#mb-fw').addEventListener('submit', async function (ev) { ev.preventDefault(); var nota = o.querySelector('#mb-fw-n').value.trim(); if (nota.length < 8) return o.querySelector('#mb-fw-n').focus();
            try { await call(X, 'mail_request', { id: b.dataset.fwd, kind: 'forward', note: nota }); } catch (e) { return X.msg(o.querySelector('#mb-fw-m'), T.eGen, 'error'); }
            its.filter(function (x) { return x.id === b.dataset.fwd; })[0].forward_status = 'requested'; X.closeOverlay(); desenha(); X.msg(m, T.fwdOk, 'ok'); }); }; });
        box.querySelectorAll('[data-shred]').forEach(function (b) { b.onclick = function () {
          if (!window.confirm(T.shredQ)) return;
          call(X, 'mail_request', { id: b.dataset.shred, kind: 'shred' }).then(function () { its.filter(function (x) { return x.id === b.dataset.shred; })[0].shred_status = 'requested'; desenha(); X.msg(m, T.shredOk, 'ok'); }, function (e) { X.msg(m, e.code === 'legal_document' ? T.shredLegal : T.eGen, 'error'); }); }; });
      };
      var desenha = function () {
        var l = its.filter(function (i) { return (!f.co || i.company_id === f.co) && (!f.cat || i.category === f.cat) && (!f.un || !i.read_at); });
        if (!l.length) { box.innerHTML = '<div class="empty-state"><strong>' + (its.length ? T.noneF : T.none) + '</strong>' + (its.length ? '' : T.noneP) + '</div>'; return; }
        pager(box, l, porTela(104, 3), linha, T);
      };
      if (view.querySelector('#mb-co')) view.querySelector('#mb-co').onchange = function () { f.co = this.value; desenha(); };
      view.querySelector('#mb-cat').onchange = function () { f.cat = this.value; desenha(); };
      view.querySelector('#mb-un').onchange = function () { f.un = this.checked; desenha(); };
      desenha(); return;
    }

    /* ----- Serviços (titular) ----- */
    view.innerHTML = X.head(T.nav, T.lead) + abas + '<div class="sv-fit mb-fit"><div class="portal-alert" id="mb-m" role="status"></div><div class="mb-svc" id="mb-svc"></div></div>';
    var m2 = view.querySelector('#mb-m'), ov;
    try { ov = await call(X, 'overview'); } catch (e) { X.msg(m2, T.eGen, 'error'); return; }
    var cos = ov.companies || [], porCo = function (c) {
      var vs = (ov.services || []).filter(function (v) { return v.company_id === c.id; }), end = c.vendor_address || '';
      return '<article class="mb-co"><h3>' + esc(c.legal_name) + '</h3><dl><dt>' + T.agent + '</dt><dd>' + esc(c.registered_agent || '—') + '</dd><dt>' + T.addrV + '</dt><dd>' + (end ? esc(end) : '<span class="portal-muted">' + T.noAddr + '</span>') + '</dd></dl>' +
        (vs.length ? '<ul class="mb-vs">' + vs.map(function (v) { return '<li><strong>' + esc([v.kind || 'Registered Agent', v.jurisdiction].filter(Boolean).join(' · ')) + '</strong>' + (v.status ? ' <span class="pill' + (/active/i.test(v.status) ? ' pill--done' : '') + '">' + esc(v.status) + '</span>' : '') + (v.renewal_date ? '<span class="portal-muted"> · ' + T.renews + ' ' + esc(X.fmtDate(v.renewal_date + 'T12:00:00')) + '</span>' : '') + '</li>'; }).join('') + '</ul>' : '<p class="portal-muted mb-nosvc">' + T.noSvc + '</p>') + '</article>';
    };
    var loja = (ov.store || []).map(function (s) { return '<li><strong>' + (s.product_code === 'registered_agent' ? 'Registered Agent' : 'Virtual Address + Mailing Service') + '</strong> <span class="pill pill--done">' + T.active + '</span> <span class="portal-muted">' + T.since + ' ' + esc(X.fmtDate(s.started_at)) + '</span></li>'; }).join('');
    var cat = ov.catalog || [], preco = function (c) { return c.price_cents ? money(c.price_cents) + ' ' + T.per[c.billing] : T.ask; };
    view.querySelector('#mb-svc').innerHTML =
      '<section class="portal-card mb-col"><h2 class="portal-h2">' + T.yours + '</h2>' + (loja ? '<ul class="mb-vs mb-loja">' + loja + '</ul><p class="portal-muted mb-auto">' + T.autoRenew + ' <a href="#/invoices">' + T.billing + '</a></p>' : '') + '<div id="mb-cos"></div><h2 class="portal-h2 mb-h2">' + T.orders + '</h2><div id="mb-ord"></div></section>' +
      '<section class="portal-card mb-col"><h2 class="portal-h2">' + T.hire + '</h2>' + (cat.length && cos.length ? '<form class="portal-form mb-form" id="mb-f" novalidate>' +
        '<div class="mb-2 mb-2--igual"><div class="field"><label for="mb-s">' + T.svc + '</label><select id="mb-s">' + cat.map(function (c) { return '<option value="' + c.code + '">' + esc(SVC[c.code] || c.code) + ' · ' + preco(c) + '</option>'; }).join('') + '</select></div>' +
        '<div class="field"><label for="mb-k">' + T.kind + '</label><select id="mb-k"><option value="new">' + T.kNew + '</option><option value="change">' + T.kChange + '</option></select></div></div><p class="portal-muted mb-desc" id="mb-desc"></p>' +
        '<div class="mb-2"><div class="field"><label for="mb-c">' + T.co + '</label><select id="mb-c">' + cos.map(function (c) { return '<option value="' + c.id + '">' + esc(c.legal_name) + '</option>'; }).join('') + '</select></div><div class="field"><label for="mb-st">' + T.state + '</label><select id="mb-st"></select></div></div>' +
        '<div class="field" id="mb-cur-box" hidden><label for="mb-cur">' + T.cur + '</label><input id="mb-cur" type="text" maxlength="200"></div>' +
        '<div class="portal-btn-row"><button class="btn btn--navy btn--sm" type="submit">' + T.order + '</button></div></form>' : '<p class="portal-muted">' + T.noCat + '</p>') + '</section>';
    pager(view.querySelector('#mb-cos'), cos, window.innerWidth < 1000 ? 50 : Math.max(1, Math.floor((window.innerHeight - 520 - (loja ? 90 : 0)) / 175)), porCo, T);
    var ords = ov.orders || [];
    var ordLi = function (o) { var c = cat.filter(function (x) { return x.code === o.service_code; })[0], pode = o.status === 'requested' && c && c.store_code && c.store_status === 'active';
      return '<div class="mb-ord"><div><strong>' + esc(SVC[o.service_code] || o.service_code) + (o.state ? ' · ' + esc(o.state) : '') + '</strong><span class="portal-muted"> · ' + esc(coNome(o.company_id)) + '</span><br><span class="pill' + (o.status === 'active' ? ' pill--done' : '') + '">' + T.ost[o.status] + '</span>' + (o.status === 'requested' && !pode ? ' <span class="portal-muted">' + T.payLater + '</span>' : '') + '</div>' + (pode ? '<a class="btn btn--gold btn--xs" href="#/servicos?tab=addons">' + T.pay + '</a>' : '') + '</div>'; };
    if (ords.length) pager(view.querySelector('#mb-ord'), ords, window.innerWidth < 1000 ? 50 : 2, ordLi, T); else view.querySelector('#mb-ord').innerHTML = '<p class="portal-muted">' + T.noOrd + '</p>';
    var fm = view.querySelector('#mb-f'); if (!fm) return;
    var $ = function (s) { return fm.querySelector(s); };
    function aoServico() { var c = cat.filter(function (x) { return x.code === $('#mb-s').value; })[0], co = cos.filter(function (x) { return x.id === $('#mb-c').value; })[0], sts = (c.states || []).length ? c.states : ov.states, pref = co && /^[A-Z]{2}$/.test(co.state || '') ? co.state : 'FL';
      $('#mb-st').innerHTML = sts.map(function (s) { return '<option' + (s === pref ? ' selected' : '') + '>' + s + '</option>'; }).join(''); $('#mb-desc').textContent = (c.description && (c.description[L] || c.description.en)) || ''; }
    $('#mb-s').onchange = aoServico; $('#mb-c').onchange = aoServico; aoServico();
    $('#mb-k').onchange = function () { $('#mb-cur-box').hidden = this.value !== 'change'; };
    var chave = crypto.randomUUID();   // a mesma chave em cliques repetidos: o pedido entra uma única vez
    fm.addEventListener('submit', async function (ev) { ev.preventDefault();
      if (!$('#mb-s').value || !$('#mb-c').value || !$('#mb-st').value) return X.msg(m2, T.eSel, 'error');
      var b = ev.submitter; if (b) b.disabled = true;
      try { var r = await call(X, 'order_create', { service_code: $('#mb-s').value, company_id: $('#mb-c').value, state: $('#mb-st').value, kind: $('#mb-k').value, current_agent: $('#mb-cur').value, key: chave });
        await render(view, X); X.msg(view.querySelector('#mb-m'), r.duplicate ? T.ordDup : r.status === 'paid' ? T.ordCov : T.ordOk, r.duplicate ? 'info' : 'ok');
      } catch (e) { if (b) b.disabled = false; X.msg(m2, e.code === 'state_off' ? T.eState : T.eGen, 'error'); }
    });
  }
  // contador de correspondências não lidas ao lado do item do menu
  async function badge(X) {
    var b = document.getElementById('mail-badge'); if (!b || !X.S.client) return;
    var r = await X.sb.from('mail_items').select('id', { count: 'exact', head: true }).eq('client_id', X.S.client.id).is('read_at', null);
    var n = r.count || 0; b.hidden = !n; b.textContent = n > 9 ? '9+' : String(n);
  }
  window.EMail = { render: render, badge: badge, label: function (l) { return D[lg(l)].short; } };
})();
