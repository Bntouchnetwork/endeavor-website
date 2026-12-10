/* Portal do cliente > Site (Site Builder com IA): não há modelos para escolher.
   1. "Criar site": o dono diz o que a empresa faz e a IA monta o site com os dados do cadastro (função sites, ai_build).
   2. Editor: a prévia do site no meio e, à direita, o painel com tudo editável; cada mudança aparece na prévia na hora.
   3. No painel, a caixa "Pedir à IA" refaz o site seguindo o pedido do dono (dá para desfazer).
   Salvar guarda o rascunho; Publicar põe no ar em endeavorbiz.com/<endereço>. */
(function () {
  'use strict';
  var D = {
    en: { title: 'Website', lead: 'Choose a template, adjust your details and publish your site.', lead2: 'Create your site with AI, adjust the details and publish.', t_ai: 'AI', t_look: 'Look', t_high: 'Highlights',
      start_t: 'Create your website', start_l: 'Tell us what your business does. The AI writes the site using your company details. Afterwards you can change everything.', act: 'What does your business do?', actPh: 'E.g.: house cleaning in Orlando and Kissimmee, weekly and one-time deep cleaning.', create: 'Create site', creating: 'The AI is creating your site…',
      ai_l: 'Ask the AI to change the site', aiPh: 'E.g.: make the texts more formal; add a pressure washing service.', aiGo: 'Apply with AI', aiBusy: 'The AI is working…', aiRedo: 'Create again from scratch', aiRedoQ: 'Create the site again from scratch? The texts written by the AI are replaced. Your contacts, photos and listings stay.', aiLeft: '{n} of {t} AI requests left this month', aiDone: 'Done. Check the preview.', aiUndo: 'Undo the last AI change', aiUndone: 'Undone.',
      aiHint: 'The AI does not invent prices, guarantees or facts about your business. Review the texts before you publish.', e_ai_limit: 'You have used all the AI requests of this month. You can still edit every field by hand.', e_ai_off: 'The AI is not available right now. You can edit every field by hand.', e_ai: 'The AI could not answer. Try again in a moment.', e_act: 'Describe in a few words what your business does.', e_ins: 'Write what you want to change.',
      cta: 'Main button text', highlights: 'Reasons to choose you', hl: 'Reason', urlHint: 'Short address of your site at Endeavor, to test and share.', company: 'Company', save: 'Save draft', publish: 'Publish', saved: 'Draft saved.', published: 'Site published.', unpublish: 'Take offline', unpublished: 'Site taken offline.', open: 'Open the site',
      t_model: 'Template', t_colors: 'Colors', t_data: 'Details', t_text: 'Texts', t_list: 'Listings', t_legal: 'Pages and chat', t_pub: 'Publish',
      biz: 'Type of business', style: 'Layout', lang: 'Site language', palette: 'Color palette', paletteHint: 'One click changes the colors of the whole site.', logo: 'Logo', hero: 'Main photo', gallery: 'Photos of your work', up: 'Upload', change: 'Change', remove: 'Remove', imgBad: 'Choose a JPG, PNG or WebP image of up to 3 MB.', addPhoto: 'Add photo',
      name: 'Business name', phone: 'Phone', email: 'E-mail', address: 'Address', hours: 'Hours', wa: 'WhatsApp number', waHint: 'With the country code. Filling it in shows the floating WhatsApp button on the site.', area: 'Service area', license: 'License number (optional)',
      tagline: 'Headline', about: 'About', services: 'Services', svT: 'Service', svD: 'Short description', add: 'Add', prev: 'Previous', next: 'Next',
      l_title: 'Title', l_kind: 'Type', sale: 'For sale', rent: 'For rent', l_price: 'Price (US$)', l_beds: 'Bedrooms', l_baths: 'Bathrooms', l_sqft: 'Area (sq ft)', l_addr: 'Address', l_find: 'Find on the map', l_found: 'Location found.', l_nf: 'Address not found. Check it and try again.', l_photo: 'Photo', l_new: 'New listing', l_del: 'Remove listing', l_none: 'No listings yet. Add the first one.', l_of: 'Listing {i} of {n}', l_onmap: 'On the map', l_nomap: 'Not on the map yet',
      legalLead: 'Terms of Use and Privacy Policy are already on your site, filled in with your company details.', legalWarn: 'These texts are a draft. Ask your attorney to review them before you publish.', seeTerms: 'See Terms of Use', seePriv: 'See Privacy Policy', seeHome: 'Back to the home page', chat: 'AI chat on the site', chatHint: 'The assistant answers visitors with the information on your site and says it is an AI. Interested visitors go to your CRM.', a11y: 'Every site has the accessibility button (text size, contrast) and is built to be accessible. This does not guarantee legal compliance.',
      slug: 'Site address', slugHint: 'Letters, numbers and hyphens.', url: 'Your site', st_draft: 'Not published', st_published: 'Published', st_suspended: 'Suspended by Endeavor', changed: 'There are changes not published yet.', e_slug: 'Use 3 to 50 letters, numbers or hyphens.', e_taken: 'This address is already in use. Choose another one.', e_name: 'Fill in the business name.', noCo: 'Register a company first to create its site.', domain: 'Your own domain (yourcompany.com) is not available yet.' },
    pt: { title: 'Site', lead: 'Escolha um modelo, ajuste os seus dados e publique o seu site.', lead2: 'Crie o seu site com IA, ajuste os detalhes e publique.', t_ai: 'IA', t_look: 'Aparência', t_high: 'Destaques',
      start_t: 'Crie o seu site', start_l: 'Conte o que a sua empresa faz. A IA escreve o site com os dados do seu cadastro. Depois você pode mudar tudo.', act: 'O que a sua empresa faz?', actPh: 'Ex.: limpeza de casas em Orlando e Kissimmee, semanal e limpeza pesada avulsa.', create: 'Criar site', creating: 'A IA está criando o seu site…',
      ai_l: 'Peça uma mudança à IA', aiPh: 'Ex.: deixe os textos mais formais; acrescente o serviço de lavagem de calçada.', aiGo: 'Aplicar com IA', aiBusy: 'A IA está trabalhando…', aiRedo: 'Criar de novo do zero', aiRedoQ: 'Criar o site de novo do zero? Os textos escritos pela IA são trocados. Os seus contatos, fotos e imóveis ficam.', aiLeft: 'Restam {n} de {t} pedidos à IA neste mês', aiDone: 'Pronto. Confira a prévia.', aiUndo: 'Desfazer a última mudança da IA', aiUndone: 'Desfeito.',
      aiHint: 'A IA não inventa preços, garantias nem fatos sobre a sua empresa. Revise os textos antes de publicar.', e_ai_limit: 'Você usou todos os pedidos à IA deste mês. Dá para editar todos os campos à mão.', e_ai_off: 'A IA não está disponível agora. Dá para editar todos os campos à mão.', e_ai: 'A IA não respondeu. Tente de novo em instantes.', e_act: 'Descreva em poucas palavras o que a sua empresa faz.', e_ins: 'Escreva o que você quer mudar.',
      cta: 'Texto do botão principal', highlights: 'Motivos para escolher você', hl: 'Motivo', urlHint: 'Endereço curto do seu site na Endeavor, para testar e divulgar.', company: 'Empresa', save: 'Salvar rascunho', publish: 'Publicar', saved: 'Rascunho salvo.', published: 'Site publicado.', unpublish: 'Tirar do ar', unpublished: 'Site fora do ar.', open: 'Abrir o site',
      t_model: 'Modelo', t_colors: 'Cores', t_data: 'Dados', t_text: 'Textos', t_list: 'Imóveis', t_legal: 'Páginas e chat', t_pub: 'Publicar',
      biz: 'Tipo de negócio', style: 'Layout', lang: 'Idioma do site', palette: 'Paleta de cores', paletteHint: 'Um clique troca as cores do site inteiro.', logo: 'Logo', hero: 'Foto principal', gallery: 'Fotos dos seus trabalhos', up: 'Enviar', change: 'Trocar', remove: 'Remover', imgBad: 'Escolha uma imagem JPG, PNG ou WebP de até 3 MB.', addPhoto: 'Adicionar foto',
      name: 'Nome do negócio', phone: 'Telefone', email: 'E-mail', address: 'Endereço', hours: 'Horário', wa: 'Número do WhatsApp', waHint: 'Com o código do país. Ao preencher, aparece o botão flutuante do WhatsApp no site.', area: 'Área de atendimento', license: 'Número da licença (opcional)',
      tagline: 'Título principal', about: 'Sobre', services: 'Serviços', svT: 'Serviço', svD: 'Descrição curta', add: 'Adicionar', prev: 'Anterior', next: 'Próximo',
      l_title: 'Título', l_kind: 'Tipo', sale: 'À venda', rent: 'Para alugar', l_price: 'Preço (US$)', l_beds: 'Quartos', l_baths: 'Banheiros', l_sqft: 'Área (pés²)', l_addr: 'Endereço', l_find: 'Localizar no mapa', l_found: 'Localização encontrada.', l_nf: 'Endereço não encontrado. Confira e tente de novo.', l_photo: 'Foto', l_new: 'Novo imóvel', l_del: 'Remover imóvel', l_none: 'Ainda não há imóveis. Adicione o primeiro.', l_of: 'Imóvel {i} de {n}', l_onmap: 'No mapa', l_nomap: 'Ainda fora do mapa',
      legalLead: 'Os Termos de Uso e a Política de Privacidade já estão no seu site, preenchidos com os dados da sua empresa.', legalWarn: 'Estes textos são um rascunho. Peça ao seu advogado para revisar antes de publicar.', seeTerms: 'Ver os Termos de Uso', seePriv: 'Ver a Política de Privacidade', seeHome: 'Voltar à página inicial', chat: 'Chat com IA no site', chatHint: 'O assistente responde aos visitantes com as informações do seu site e avisa que é uma IA. Quem mostra interesse vai para o seu CRM.', a11y: 'Todo site tem o botão de acessibilidade (tamanho da letra, contraste) e é construído para ser acessível. Isso não garante conformidade legal.',
      slug: 'Endereço do site', slugHint: 'Letras, números e hífens.', url: 'O seu site', st_draft: 'Não publicado', st_published: 'Publicado', st_suspended: 'Suspenso pela Endeavor', changed: 'Há alterações ainda não publicadas.', e_slug: 'Use de 3 a 50 letras, números ou hífens.', e_taken: 'Este endereço já está em uso. Escolha outro.', e_name: 'Preencha o nome do negócio.', noCo: 'Cadastre uma empresa primeiro para criar o site dela.', domain: 'O domínio próprio (suaempresa.com) ainda não está disponível.' },
    es: { title: 'Sitio web', lead: 'Elija una plantilla, ajuste sus datos y publique su sitio.', lead2: 'Cree su sitio con IA, ajuste los detalles y publíquelo.', t_ai: 'IA', t_look: 'Apariencia', t_high: 'Destacados',
      start_t: 'Cree su sitio web', start_l: 'Cuéntenos qué hace su empresa. La IA escribe el sitio con los datos de su registro. Después puede cambiar todo.', act: '¿Qué hace su empresa?', actPh: 'Ej.: limpieza de casas en Orlando y Kissimmee, semanal y limpieza profunda ocasional.', create: 'Crear sitio', creating: 'La IA está creando su sitio…',
      ai_l: 'Pida un cambio a la IA', aiPh: 'Ej.: haga los textos más formales; agregue el servicio de lavado a presión.', aiGo: 'Aplicar con IA', aiBusy: 'La IA está trabajando…', aiRedo: 'Crear de nuevo desde cero', aiRedoQ: '¿Crear el sitio de nuevo desde cero? Los textos escritos por la IA se reemplazan. Sus contactos, fotos y propiedades se mantienen.', aiLeft: 'Quedan {n} de {t} pedidos a la IA este mes', aiDone: 'Listo. Revise la vista previa.', aiUndo: 'Deshacer el último cambio de la IA', aiUndone: 'Deshecho.',
      aiHint: 'La IA no inventa precios, garantías ni datos sobre su empresa. Revise los textos antes de publicar.', e_ai_limit: 'Usó todos los pedidos a la IA de este mes. Puede editar todos los campos a mano.', e_ai_off: 'La IA no está disponible ahora. Puede editar todos los campos a mano.', e_ai: 'La IA no respondió. Intente de nuevo en un momento.', e_act: 'Describa en pocas palabras qué hace su empresa.', e_ins: 'Escriba lo que quiere cambiar.',
      cta: 'Texto del botón principal', highlights: 'Motivos para elegirle', hl: 'Motivo', urlHint: 'Dirección corta de su sitio en Endeavor, para probar y compartir.', company: 'Empresa', save: 'Guardar borrador', publish: 'Publicar', saved: 'Borrador guardado.', published: 'Sitio publicado.', unpublish: 'Quitar de línea', unpublished: 'Sitio fuera de línea.', open: 'Abrir el sitio',
      t_model: 'Plantilla', t_colors: 'Colores', t_data: 'Datos', t_text: 'Textos', t_list: 'Propiedades', t_legal: 'Páginas y chat', t_pub: 'Publicar',
      biz: 'Tipo de negocio', style: 'Diseño', lang: 'Idioma del sitio', palette: 'Paleta de colores', paletteHint: 'Un clic cambia los colores de todo el sitio.', logo: 'Logo', hero: 'Foto principal', gallery: 'Fotos de sus trabajos', up: 'Subir', change: 'Cambiar', remove: 'Quitar', imgBad: 'Elija una imagen JPG, PNG o WebP de hasta 3 MB.', addPhoto: 'Agregar foto',
      name: 'Nombre del negocio', phone: 'Teléfono', email: 'Correo', address: 'Dirección', hours: 'Horario', wa: 'Número de WhatsApp', waHint: 'Con el código del país. Al completarlo aparece el botón flotante de WhatsApp en el sitio.', area: 'Zona de servicio', license: 'Número de licencia (opcional)',
      tagline: 'Título principal', about: 'Acerca de', services: 'Servicios', svT: 'Servicio', svD: 'Descripción corta', add: 'Agregar', prev: 'Anterior', next: 'Siguiente',
      l_title: 'Título', l_kind: 'Tipo', sale: 'En venta', rent: 'En alquiler', l_price: 'Precio (US$)', l_beds: 'Habitaciones', l_baths: 'Baños', l_sqft: 'Área (pies²)', l_addr: 'Dirección', l_find: 'Ubicar en el mapa', l_found: 'Ubicación encontrada.', l_nf: 'Dirección no encontrada. Revísela e intente de nuevo.', l_photo: 'Foto', l_new: 'Nueva propiedad', l_del: 'Quitar propiedad', l_none: 'Aún no hay propiedades. Agregue la primera.', l_of: 'Propiedad {i} de {n}', l_onmap: 'En el mapa', l_nomap: 'Aún fuera del mapa',
      legalLead: 'Los Términos de Uso y la Política de Privacidad ya están en su sitio, completados con los datos de su empresa.', legalWarn: 'Estos textos son un borrador. Pida a su abogado que los revise antes de publicar.', seeTerms: 'Ver los Términos de Uso', seePriv: 'Ver la Política de Privacidad', seeHome: 'Volver a la página inicial', chat: 'Chat con IA en el sitio', chatHint: 'El asistente responde a los visitantes con la información de su sitio y avisa que es una IA. Los interesados van a su CRM.', a11y: 'Todo sitio tiene el botón de accesibilidad (tamaño del texto, contraste) y se construye para ser accesible. Esto no garantiza el cumplimiento legal.',
      slug: 'Dirección del sitio', slugHint: 'Letras, números y guiones.', url: 'Su sitio', st_draft: 'No publicado', st_published: 'Publicado', st_suspended: 'Suspendido por Endeavor', changed: 'Hay cambios aún no publicados.', e_slug: 'Use de 3 a 50 letras, números o guiones.', e_taken: 'Esta dirección ya está en uso. Elija otra.', e_name: 'Complete el nombre del negocio.', noCo: 'Registre una empresa primero para crear su sitio.', domain: 'El dominio propio (suempresa.com) aún no está disponible.' }
  };
  function slugify(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\b(llc|inc|corp|ltd|co)\b\.?/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'site'; }

  async function render(view, X) {
    var L = D[X.L] ? X.L : 'en', T = D[L], esc = X.esc, S = X.S, sb = X.sb, ST = window.ESiteT, cid = S.client.id;
    var t = function (k, v) { var s = T[k]; Object.keys(v || {}).forEach(function (n) { s = s.split('{' + n + '}').join(v[n]); }); return s; };
    var cos = S.companies || [];
    if (!cos.length) { view.innerHTML = X.head(T.title, T.lead) + '<div class="portal-card empty-state"><strong>' + T.noCo + '</strong></div>'; return; }
    var co = cos.filter(function (c) { return c.id === X.param('co'); })[0] || cos[0];
    var row = (await sb.from('client_sites').select('*').eq('company_id', co.id).maybeSingle()).data;
    var cat0 = 'general';
    // chamadas à IA do site (função sites): só o dono logado, com o limite mensal da conta
    async function ia(body) {
      var sess = (await sb.auth.getSession()).data.session;
      var r = await fetch(X.CFG.functionsUrl + '/sites', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: X.CFG.supabaseKey, Authorization: 'Bearer ' + (sess ? sess.access_token : '') }, body: JSON.stringify(Object.assign({ company_id: co.id }, body)) });
      var j = await r.json().catch(function () { return {}; });
      if (!r.ok || j.error) { var e = new Error(j.error === 'limit' ? T.e_ai_limit : j.error === 'ai_off' ? T.e_ai_off : j.error === 'activity' ? T.e_act : j.error === 'instruction' ? T.e_ins : T.e_ai); e.code = j.error; throw e; }
      return j;
    }
    var seletor = cos.length > 1 ? '<select id="sb-co" aria-label="' + T.company + '">' + cos.map(function (c) { return '<option value="' + c.id + '"' + (c.id === co.id ? ' selected' : '') + '>' + esc(c.legal_name) + '</option>'; }).join('') + '</select>' : '';
    var nomeCurto = String(co.legal_name || '').replace(/,?\s*(LLC|Inc\.?|Corp\.?)$/i, '');
    var base = function (lg) { return ST.defaults(cat0, lg, { name: nomeCurto, phone: S.client.phone || '', email: S.client.primary_email || '', address: co.address || '' }); };
    var criado = X._siteNovo && X._siteNovo.co === co.id ? X._siteNovo : null; X._siteNovo = null;
    // 1. ainda não há site: a tela é só "Criar site" (sem modelos para escolher)
    if (!row && !criado) {
      view.innerHTML = X.head(T.title, T.lead2, seletor ? '<span class="portal-btn-row sb-acoes">' + seletor + '</span>' : '') +
        '<div class="sv-fit sb-fit"><section class="portal-card sb-inicio"><h2 class="portal-h2">' + T.start_t + '</h2><p>' + T.start_l + '</p>' +
        '<form id="sb-novo" novalidate><div class="field"><label for="sb-act">' + T.act + '</label><textarea id="sb-act" rows="4" maxlength="600" placeholder="' + esc(T.actPh) + '" required></textarea></div>' +
        '<div class="field"><label for="sb-lang0">' + T.lang + '</label><select id="sb-lang0">' + [['en', 'English'], ['pt', 'Português'], ['es', 'Español']].map(function (x) { return '<option value="' + x[0] + '"' + (L === x[0] ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select></div>' +
        '<div class="portal-alert" id="sb-m" role="status"></div><button class="btn btn--gold" type="submit" id="sb-criar">' + T.create + '</button><p class="sb-hint">' + T.aiHint + '</p></form></section></div>';
      var q0 = function (s0) { return view.querySelector(s0); };
      if (q0('#sb-co')) q0('#sb-co').onchange = function () { location.hash = '#/site?co=' + this.value; };
      q0('#sb-novo').onsubmit = async function (ev) {
        ev.preventDefault();
        var act = q0('#sb-act').value.trim(), lg = q0('#sb-lang0').value, bt = q0('#sb-criar');
        if (act.length < 3) { q0('#sb-act').focus(); return X.msg(q0('#sb-m'), T.e_act, 'error'); }
        bt.disabled = true; bt.textContent = T.creating; X.msg(q0('#sb-m'), '', 'info');
        try {
          var r = await ia({ action: 'ai_build', mode: 'create', lang: lg, activity: act, name: nomeCurto });
          var dd = Object.assign(base(lg), r.patch || {}); dd.activity = act;
          X._siteNovo = { co: co.id, site: { slug: slugify(co.legal_name), template: r.template, palette: r.palette, lang: lg, data: dd }, uso: { used: r.used, limit: r.limit }, nota: r.note || '' };
          // o rascunho já fica guardado: fechar a página não perde o que a IA criou
          await sb.rpc('site_save', { p_company: co.id, p: { slug: X._siteNovo.site.slug, template: r.template, palette: r.palette, lang: lg, data: dd, publish: false } });
          return render(view, X);
        } catch (e) { bt.disabled = false; bt.textContent = T.create; X.msg(q0('#sb-m'), e.message, 'error'); }
      };
      return;
    }
    var site = row ? { slug: row.slug, template: row.template, palette: row.palette, lang: row.lang, data: row.data || {} } : criado.site;
    var status = row ? row.status : 'draft', salvoPub = row && row.published ? JSON.stringify(row.published) : '', aba = 'ai', sp = 0, lp = 0, pagina = '';
    var d = site.data; d.services = d.services || []; d.listings = d.listings || []; d.gallery = d.gallery || []; d.highlights = d.highlights || [];
    var uso = criado ? criado.uso : null, antesIa = null, notaIa = criado ? criado.nota : '';
    var cat = function () { return site.template.split('-')[0]; }, re = function () { return cat() === 'agent' || cat() === 'broker'; };
    // no ar, o endereço é curto (endeavorbiz.com/nome-do-negocio); fora do domínio da Endeavor vale o endereço longo
    var urlPub = function () { return /(^|\.)endeavorbiz\.com$/.test(location.hostname) ? location.origin + '/' + site.slug : location.origin + location.pathname.replace(/[^/]*$/, '') + 'site.html?s=' + site.slug; };

    view.innerHTML = X.head(T.title, T.lead2, '<span class="portal-btn-row sb-acoes">' + seletor +
        '<span class="pill" id="sb-st"></span><button class="btn btn--ghost btn--sm" type="button" id="sb-save">' + T.save + '</button><button class="btn btn--gold btn--sm" type="button" id="sb-pub">' + T.publish + '</button></span>') +
      '<div class="sv-fit sb-fit"><div class="sb-grid"><div class="sb-prev"><iframe id="sb-frame" title="' + esc(T.title) + '" src="site.html?preview=1"></iframe></div>' +
      '<aside class="sb-painel portal-card"><div class="sb-abas" role="tablist" id="sb-abas"></div><div class="portal-alert" id="sb-m" role="status"></div><div class="sb-corpo" id="sb-corpo"></div></aside></div></div>';
    var $ = function (s) { return view.querySelector(s); }, frame = $('#sb-frame'), pronto = false;
    // no computador a prévia mostra o site em largura de desktop, reduzido para caber na página
    var caixa = $('.sb-prev'), LARG = 1240;
    function escala() {
      var w = caixa.clientWidth, h = caixa.clientHeight;
      if (window.innerWidth < 1000 || !w || w >= LARG) { frame.style.cssText = ''; return; }
      var k = w / LARG; frame.style.cssText = 'width:' + LARG + 'px;height:' + Math.ceil(h / k) + 'px;transform:scale(' + k + ');transform-origin:0 0';
    }
    if (window.ResizeObserver) new ResizeObserver(escala).observe(caixa); escala();
    if ($('#sb-co')) $('#sb-co').onchange = function () { location.hash = '#/site?co=' + this.value; };

    // a prévia recebe o rascunho a cada mudança
    var tm = null;
    function manda() { if (!pronto) return; try { frame.contentWindow.postMessage({ type: 'sx-preview', page: pagina, site: { slug: site.slug, template: site.template, palette: site.palette, lang: site.lang, data: d, legal_name: co.legal_name, state: co.state } }, location.origin); } catch (e) { /* ignore */ } }
    function muda() { clearTimeout(tm); tm = setTimeout(manda, 120); situacao(); }
    var ouve = function (e) { if (e.origin === location.origin && e.data && e.data.type === 'sx-ready' && e.source === frame.contentWindow) { pronto = true; manda(); } };
    window.addEventListener('message', ouve);
    var limpa = new MutationObserver(function () { if (!document.body.contains(frame)) { window.removeEventListener('message', ouve); limpa.disconnect(); } }); limpa.observe(document.body, { childList: true, subtree: true });
    function situacao() {
      var el = $('#sb-st'); if (!el) return;
      var mudou = status === 'published' && salvoPub !== JSON.stringify({ template: site.template, palette: site.palette, lang: site.lang, data: d });
      el.textContent = T['st_' + status] + (mudou ? ' *' : ''); el.title = mudou ? T.changed : ''; el.className = 'pill' + (status === 'published' ? ' pill--done' : '');
    }

    var ABAS = function () { return [['ai', T.t_ai], ['colors', T.t_look], ['data', T.t_data], ['text', T.t_text], ['high', T.t_high]].concat(re() ? [['list', T.t_list]] : []).concat([['legal', T.t_legal], ['pub', T.t_pub]]); };
    function abas() {
      $('#sb-abas').innerHTML = ABAS().map(function (a) { return '<button type="button" role="tab" data-aba="' + a[0] + '" aria-selected="' + (a[0] === aba) + '">' + a[1] + '</button>'; }).join('');
      view.querySelectorAll('[data-aba]').forEach(function (b) { b.onclick = function () { aba = b.dataset.aba; if (pagina && aba !== 'legal') { pagina = ''; manda(); } corpo(); }; });
    }
    var campo = function (k, label, extra, hint) { return '<div class="field"><label for="sb-' + k + '">' + label + '</label><input id="sb-' + k + '" type="text" data-k="' + k + '" value="' + esc(d[k] || '') + '"' + (extra || '') + '>' + (hint ? '<p class="sb-hint">' + hint + '</p>' : '') + '</div>'; };
    async function sobe(file, prefixo) {
      if (!file || !/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > 3 * 1024 * 1024) { X.msg($('#sb-m'), T.imgBad, 'error'); return ''; }
      var path = cid + '/' + prefixo + '-' + crypto.randomUUID().slice(0, 10) + '.' + ({ 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' })[file.type];
      var up = await sb.storage.from('sites').upload(path, file, { contentType: file.type, cacheControl: '3600' });
      if (up.error) { X.msg($('#sb-m'), X.errText(up.error), 'error'); return ''; }
      X.msg($('#sb-m'), '', 'info'); return path;
    }
    var imgCampo = function (k, label) { var u = ST.img(d[k]); return '<div class="sb-img"><span class="sb-thumb"' + (u ? ' style="background-image:url(\'' + esc(u) + '\')"' : '') + '></span><div><strong>' + label + '</strong><div class="portal-btn-row"><label class="btn btn--ghost btn--xs" for="sb-f-' + k + '">' + (u ? T.change : T.up) + '</label><input type="file" class="sr-only" id="sb-f-' + k + '" data-up="' + k + '" accept="image/jpeg,image/png,image/webp">' + (u ? '<button class="btn btn--ghost btn--xs" type="button" data-rmimg="' + k + '">' + T.remove + '</button>' : '') + '</div></div></div>'; };

    function corpo() {
      abas(); var c = $('#sb-corpo'), h = '';
      var LAYOUT = '<fieldset class="sb-set"><legend>' + T.style + '</legend><div class="sb-tpls">' + ['a', 'b'].map(function (v) { var on = site.template === cat() + '-' + v; return '<button type="button" class="sb-tpl sb-tpl--' + v + '" data-tpl="' + cat() + '-' + v + '" aria-pressed="' + on + '"><span class="sb-tpl__mini" aria-hidden="true"><i></i><i></i><i></i></span><span>' + esc(ST.STYLE_NAME[L][v]) + '</span></button>'; }).join('') + '</div></fieldset>';
      if (aba === 'ai') {
        h = '<div class="field"><label for="sb-ai">' + T.ai_l + '</label><textarea id="sb-ai" rows="5" maxlength="800" placeholder="' + esc(T.aiPh) + '"></textarea></div>' +
          '<div class="portal-btn-row"><button class="btn btn--navy btn--sm" type="button" id="sb-ai-go">' + T.aiGo + '</button>' + (antesIa ? '<button class="btn btn--ghost btn--sm" type="button" id="sb-ai-undo">' + T.aiUndo + '</button>' : '') + '</div>' +
          (notaIa ? '<p class="sb-nota" id="sb-ai-nota">' + esc(notaIa) + '</p>' : '') +
          '<p class="sb-hint" id="sb-ai-uso">' + (uso ? esc(t('aiLeft', { n: Math.max(0, uso.limit - uso.used), t: uso.limit })) : '') + '</p><p class="sb-hint">' + T.aiHint + '</p>' +
          '<div class="field"><label for="sb-act2">' + T.act + '</label><textarea id="sb-act2" data-k="activity" rows="3" maxlength="600">' + esc(d.activity || '') + '</textarea></div>' +
          '<button class="btn btn--ghost btn--xs" type="button" id="sb-ai-redo">' + T.aiRedo + '</button>';
      } else if (aba === 'colors') {
        h = LAYOUT + '<div class="field"><label for="sb-lang">' + T.lang + '</label><select id="sb-lang">' + [['en', 'English'], ['pt', 'Português'], ['es', 'Español']].map(function (x) { return '<option value="' + x[0] + '"' + (site.lang === x[0] ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select></div>' +
          '<fieldset class="sb-set"><legend>' + T.palette + '</legend><div class="sb-pals" id="sb-pals">' + Object.keys(ST.PALETTES).map(function (k) { var p = ST.PALETTES[k]; return '<button type="button" class="sb-pal" data-pal="' + k + '" aria-pressed="' + (site.palette === k) + '" title="' + p.n + '"><span style="background:' + p.p + '"></span><span style="background:' + p.d + '"></span><span style="background:' + p.a + '"></span><span class="sr-only">' + p.n + '</span></button>'; }).join('') + '</div><p class="sb-hint">' + T.paletteHint + '</p></fieldset>' +
          imgCampo('logo_path', T.logo) + imgCampo('hero_path', T.hero) +
          (re() ? '' : '<fieldset class="sb-set"><legend>' + T.gallery + '</legend><div class="sb-gal">' + d.gallery.map(function (p, i) { return '<button type="button" class="sb-galb" data-rmgal="' + i + '" style="background-image:url(\'' + esc(ST.img(p)) + '\')" aria-label="' + T.remove + ' ' + (i + 1) + '">×</button>'; }).join('') + (d.gallery.length < 8 ? '<label class="sb-galadd" for="sb-f-gal">+<span class="sr-only">' + T.addPhoto + '</span></label><input type="file" class="sr-only" id="sb-f-gal" data-up="gal" accept="image/jpeg,image/png,image/webp">' : '') + '</div></fieldset>');
      } else if (aba === 'data') {
        h = campo('name', T.name, ' maxlength="80"') + '<div class="sb-2">' + campo('phone', T.phone, ' maxlength="30" inputmode="tel"') + campo('whatsapp', T.wa, ' maxlength="30" inputmode="tel" placeholder="+1 407 555 0100"') + '</div><p class="sb-hint sb-hint--solta">' + T.waHint + '</p>' +
          campo('email', T.email, ' maxlength="200" inputmode="email"') + campo('address', T.address, ' maxlength="200"') + '<div class="sb-2">' + campo('hours', T.hours, ' maxlength="80"') + campo('area', T.area, ' maxlength="80"') + '</div>' + campo('license', T.license, ' maxlength="60"');
      } else if (aba === 'text') {
        var n = d.services.length, pags = Math.max(1, Math.ceil(n / 2)); sp = Math.max(0, Math.min(sp, pags - 1));
        h = campo('tagline', T.tagline, ' maxlength="120"') + '<div class="field"><label for="sb-about">' + T.about + '</label><textarea id="sb-about" data-k="about" rows="4" maxlength="900">' + esc(d.about || '') + '</textarea></div>' +
          '<fieldset class="sb-set"><legend>' + T.services + ' (' + n + ')</legend>' + d.services.slice(sp * 2, sp * 2 + 2).map(function (s, j) { var i = sp * 2 + j; return '<div class="sb-sv"><label class="sr-only" for="sb-sv-t' + i + '">' + T.svT + ' ' + (i + 1) + '</label><input id="sb-sv-t' + i + '" type="text" maxlength="60" data-sv="' + i + '" data-f="t" value="' + esc(s.t || '') + '" placeholder="' + T.svT + '"><label class="sr-only" for="sb-sv-d' + i + '">' + T.svD + ' ' + (i + 1) + '</label><input id="sb-sv-d' + i + '" type="text" maxlength="140" data-sv="' + i + '" data-f="d" value="' + esc(s.d || '') + '" placeholder="' + T.svD + '"><button class="btn btn--ghost btn--xs" type="button" data-rmsv="' + i + '" aria-label="' + T.remove + ' ' + (i + 1) + '">×</button></div>'; }).join('') +
          '<div class="portal-btn-row sb-pg"><button class="btn btn--ghost btn--xs" type="button" id="sb-sv-a"' + (sp === 0 ? ' disabled' : '') + ' aria-label="' + T.prev + '">‹</button><span>' + (sp + 1) + '/' + pags + '</span><button class="btn btn--ghost btn--xs" type="button" id="sb-sv-p"' + (sp >= pags - 1 ? ' disabled' : '') + ' aria-label="' + T.next + '">›</button>' + (n < 9 ? '<button class="btn btn--ghost btn--xs" type="button" id="sb-sv-add">+ ' + T.add + '</button>' : '') + '</div></fieldset>';
      } else if (aba === 'high') {
        h = campo('cta', T.cta, ' maxlength="28"') + '<fieldset class="sb-set"><legend>' + T.highlights + '</legend>' + [0, 1, 2, 3].map(function (i) { return '<div class="field"><label class="sr-only" for="sb-hl' + i + '">' + T.hl + ' ' + (i + 1) + '</label><input id="sb-hl' + i + '" type="text" maxlength="100" data-hl="' + i + '" value="' + esc(d.highlights[i] || '') + '" placeholder="' + T.hl + ' ' + (i + 1) + '"></div>'; }).join('') + '</fieldset>';
      } else if (aba === 'list') {
        var m = d.listings.length; lp = Math.max(0, Math.min(lp, m - 1)); var x = d.listings[lp];
        var lf = function (k, label, extra) { return '<div class="field"><label for="sb-l-' + k + '">' + label + '</label><input id="sb-l-' + k + '" type="text" data-l="' + k + '" value="' + esc(x[k] == null ? '' : x[k]) + '"' + (extra || '') + '></div>'; };
        h = '<div class="portal-btn-row sb-pg">' + (m ? '<button class="btn btn--ghost btn--xs" type="button" id="sb-l-a"' + (lp === 0 ? ' disabled' : '') + ' aria-label="' + T.prev + '">‹</button><span>' + t('l_of', { i: lp + 1, n: m }) + '</span><button class="btn btn--ghost btn--xs" type="button" id="sb-l-p"' + (lp >= m - 1 ? ' disabled' : '') + ' aria-label="' + T.next + '">›</button>' : '') + (m < 40 ? '<button class="btn btn--navy btn--xs" type="button" id="sb-l-add">+ ' + T.l_new + '</button>' : '') + '</div>' +
          (!x ? '<p class="portal-muted">' + T.l_none + '</p>' : lf('title', T.l_title, ' maxlength="90"') + '<div class="sb-2"><div class="field"><label for="sb-l-kind">' + T.l_kind + '</label><select id="sb-l-kind" data-l="kind"><option value="sale"' + (x.kind !== 'rent' ? ' selected' : '') + '>' + T.sale + '</option><option value="rent"' + (x.kind === 'rent' ? ' selected' : '') + '>' + T.rent + '</option></select></div>' + lf('price', T.l_price, ' maxlength="12" inputmode="numeric"') + '</div>' +
            '<div class="sb-3">' + lf('beds', T.l_beds, ' maxlength="3" inputmode="numeric"') + lf('baths', T.l_baths, ' maxlength="4" inputmode="decimal"') + lf('sqft', T.l_sqft, ' maxlength="7" inputmode="numeric"') + '</div>' +
            lf('address', T.l_addr, ' maxlength="160"') + '<div class="portal-btn-row"><button class="btn btn--ghost btn--xs" type="button" id="sb-l-geo">' + T.l_find + '</button><span class="portal-muted sb-hint" id="sb-l-geo-s">' + (x.lat != null && x.lat !== '' ? T.l_onmap : T.l_nomap) + '</span></div>' +
            '<div class="sb-img"><span class="sb-thumb"' + (ST.img(x.photo_path) ? ' style="background-image:url(\'' + esc(ST.img(x.photo_path)) + '\')"' : '') + '></span><div><strong>' + T.l_photo + '</strong><div class="portal-btn-row"><label class="btn btn--ghost btn--xs" for="sb-f-lst">' + (x.photo_path ? T.change : T.up) + '</label><input type="file" class="sr-only" id="sb-f-lst" data-up="lst" accept="image/jpeg,image/png,image/webp"><button class="btn btn--ghost btn--xs" type="button" id="sb-l-del">' + T.l_del + '</button></div></div></div>');
      } else if (aba === 'legal') {
        h = '<p>' + T.legalLead + '</p><div class="portal-alert portal-alert--info is-visible" style="display:block">' + T.legalWarn + '</div><div class="portal-btn-row sb-legal"><button class="btn btn--ghost btn--xs" type="button" data-pg="terms">' + T.seeTerms + '</button><button class="btn btn--ghost btn--xs" type="button" data-pg="privacy">' + T.seePriv + '</button><button class="btn btn--ghost btn--xs" type="button" data-pg="">' + T.seeHome + '</button></div>' +
          '<div class="check-row"><input type="checkbox" id="sb-chat"' + (d.chat_on !== false ? ' checked' : '') + '><label for="sb-chat"><strong>' + T.chat + '</strong></label></div><p class="sb-hint">' + T.chatHint + '</p><p class="sb-hint">' + T.a11y + '</p>';
      } else {
        h = '<div class="field"><label for="sb-slug">' + T.slug + '</label><input id="sb-slug" type="text" maxlength="50" value="' + esc(site.slug) + '" aria-describedby="sb-slug-h" autocapitalize="none" spellcheck="false"><p class="sb-hint" id="sb-slug-h">' + T.slugHint + '</p></div>' +
          '<p class="sb-url"><strong>' + T.url + ':</strong><br><span id="sb-url">' + esc(urlPub()) + '</span></p><p class="sb-hint">' + T.urlHint + ' ' + T.domain + '</p>' +
          '<div class="portal-btn-row">' + (status === 'published' ? '<a class="btn btn--navy btn--sm" id="sb-open" href="' + esc(urlPub()) + '" target="_blank" rel="noopener">' + T.open + '</a><button class="btn btn--ghost btn--sm" type="button" id="sb-off">' + T.unpublish + '</button>' : '') + '</div>';
      }
      c.innerHTML = h; liga();
    }
    function liga() {
      var c = $('#sb-corpo');
      c.querySelectorAll('[data-k]').forEach(function (i) { i.addEventListener('input', function () { d[i.dataset.k] = i.value; muda(); }); });
      c.querySelectorAll('[data-hl]').forEach(function (i) { i.addEventListener('input', function () { d.highlights[+i.dataset.hl] = i.value; muda(); }); });
      // pedido à IA: ela devolve textos e aparência; contatos, endereço, horário, fotos e imóveis não mudam
      async function pede(modo) {
        var bt = $('#sb-ai-go'), m = $('#sb-m'), cx = $('#sb-ai'), pedido = cx ? cx.value.trim() : '';
        if (modo === 'edit' && pedido.length < 3) { cx.focus(); return X.msg(m, T.e_ins, 'error'); }
        if (modo === 'create' && String(d.activity || '').trim().length < 3) { $('#sb-act2').focus(); return X.msg(m, T.e_act, 'error'); }
        if (modo === 'create' && !window.confirm(T.aiRedoQ)) return;
        bt.disabled = true; bt.textContent = T.aiBusy; X.msg(m, '', 'info');
        try {
          var r = await ia({ action: 'ai_build', mode: modo, lang: site.lang, name: d.name, area: d.area, activity: d.activity || '', instruction: pedido, current: { template: site.template, palette: site.palette, data: d } });
          antesIa = JSON.stringify({ template: site.template, palette: site.palette, data: d });
          site.template = r.template; site.palette = r.palette; Object.assign(d, r.patch || {}); d.highlights = d.highlights || [];
          uso = { used: r.used, limit: r.limit }; notaIa = r.note || ''; sp = 0;
          corpo(); muda(); X.msg($('#sb-m'), T.aiDone, 'ok');
        } catch (e) { bt.disabled = false; bt.textContent = T.aiGo; X.msg(m, e.message, 'error'); }
      }
      if ($('#sb-ai-go')) $('#sb-ai-go').onclick = function () { pede('edit'); };
      if ($('#sb-ai-redo')) $('#sb-ai-redo').onclick = function () { pede('create'); };
      if ($('#sb-ai-undo')) $('#sb-ai-undo').onclick = function () { var v = JSON.parse(antesIa); antesIa = null; notaIa = ''; site.template = v.template; site.palette = v.palette; site.data = d = v.data; corpo(); muda(); X.msg($('#sb-m'), T.aiUndone, 'ok'); };
      c.querySelectorAll('[data-tpl]').forEach(function (b) { b.onclick = function () { site.template = b.dataset.tpl; corpo(); muda(); }; });
      if ($('#sb-lang')) $('#sb-lang').onchange = function () { var de = site.lang; site.lang = this.value; var c0 = cat(); var antes = ST.defaults(c0, de, {}), dep = ST.defaults(c0, site.lang, {}); if (d.tagline === antes.tagline) d.tagline = dep.tagline; if (d.about === antes.about) d.about = dep.about; if (JSON.stringify(d.services) === JSON.stringify(antes.services)) d.services = dep.services; muda(); };
      c.querySelectorAll('[data-pal]').forEach(function (b) { b.onclick = function () { site.palette = b.dataset.pal; c.querySelectorAll('[data-pal]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); }); muda(); }; });
      c.querySelectorAll('[data-up]').forEach(function (i) { i.onchange = async function () {
        var k = i.dataset.up, p = await sobe(i.files[0], k === 'gal' ? 'gal' : k === 'lst' ? 'imovel' : k.replace('_path', '')); i.value = ''; if (!p) return;
        if (k === 'gal') d.gallery.push(p); else if (k === 'lst') d.listings[lp].photo_path = p; else d[k] = p; corpo(); muda();
      }; });
      c.querySelectorAll('[data-rmimg]').forEach(function (b) { b.onclick = function () { d[b.dataset.rmimg] = ''; corpo(); muda(); }; });
      c.querySelectorAll('[data-rmgal]').forEach(function (b) { b.onclick = function () { d.gallery.splice(+b.dataset.rmgal, 1); corpo(); muda(); }; });
      c.querySelectorAll('[data-sv]').forEach(function (i) { i.addEventListener('input', function () { d.services[+i.dataset.sv][i.dataset.f] = i.value; muda(); }); });
      c.querySelectorAll('[data-rmsv]').forEach(function (b) { b.onclick = function () { d.services.splice(+b.dataset.rmsv, 1); corpo(); muda(); }; });
      if ($('#sb-sv-a')) $('#sb-sv-a').onclick = function () { sp--; corpo(); }; if ($('#sb-sv-p')) $('#sb-sv-p').onclick = function () { sp++; corpo(); };
      if ($('#sb-sv-add')) $('#sb-sv-add').onclick = function () { d.services.push({ t: '', d: '' }); sp = 99; corpo(); var u = c.querySelectorAll('[data-f="t"]'); if (u.length) u[u.length - 1].focus(); };
      c.querySelectorAll('[data-l]').forEach(function (i) { i.addEventListener('input', function () { var k = i.dataset.l, x = d.listings[lp]; x[k] = /^(price|beds|sqft)$/.test(k) ? i.value.replace(/[^0-9]/g, '') : k === 'baths' ? i.value.replace(/[^0-9.]/g, '') : i.value; if (k === 'address') { x.lat = null; x.lng = null; var s0 = $('#sb-l-geo-s'); if (s0) s0.textContent = T.l_nomap; } muda(); }); });
      if ($('#sb-l-a')) $('#sb-l-a').onclick = function () { lp--; corpo(); }; if ($('#sb-l-p')) $('#sb-l-p').onclick = function () { lp++; corpo(); };
      if ($('#sb-l-add')) $('#sb-l-add').onclick = function () { d.listings.push({ title: '', kind: 'sale', price: '', beds: '', baths: '', sqft: '', address: '', lat: null, lng: null, photo_path: '' }); lp = d.listings.length - 1; corpo(); $('#sb-l-title').focus(); };
      if ($('#sb-l-del')) $('#sb-l-del').onclick = function () { d.listings.splice(lp, 1); corpo(); muda(); };
      // localiza o endereço do imóvel no mapa (OpenStreetMap); só o endereço é enviado
      if ($('#sb-l-geo')) $('#sb-l-geo').onclick = async function () {
        var x = d.listings[lp], s0 = $('#sb-l-geo-s'), b = this; if (!x.address || x.address.length < 5) { s0.textContent = T.l_nf; return; }
        b.disabled = true;
        try { var r = await fetch('https://nominatim.openstreetmap.org/search?format=json&limit=1&q=' + encodeURIComponent(x.address), { headers: { Accept: 'application/json' } }); var j = await r.json();
          if (j && j[0] && isFinite(+j[0].lat)) { x.lat = +(+j[0].lat).toFixed(5); x.lng = +(+j[0].lon).toFixed(5); s0.textContent = T.l_found; muda(); } else s0.textContent = T.l_nf;
        } catch (e) { s0.textContent = T.l_nf; }
        b.disabled = false;
      };
      c.querySelectorAll('[data-pg]').forEach(function (b) { b.onclick = function () { pagina = b.dataset.pg; manda(); }; });
      if ($('#sb-chat')) $('#sb-chat').onchange = function () { d.chat_on = this.checked; muda(); };
      if ($('#sb-slug')) $('#sb-slug').addEventListener('input', function () { site.slug = this.value.toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-{2,}/g, '-'); if (this.value !== site.slug) this.value = site.slug; $('#sb-url').textContent = urlPub(); });
      if ($('#sb-off')) $('#sb-off').onclick = async function () { var r = await sb.rpc('site_unpublish', { p_company: co.id }); if (r.error) return X.msg($('#sb-m'), X.errText(r.error), 'error'); status = 'draft'; salvoPub = ''; corpo(); situacao(); X.msg($('#sb-m'), T.unpublished, 'ok'); };
    }
    async function grava(publica) {
      var m = $('#sb-m');
      if (!String(d.name || '').trim()) { aba = 'data'; corpo(); return X.msg(m, T.e_name, 'error'); }
      if (!/^[a-z0-9](?:[a-z0-9-]{1,48}[a-z0-9])$/.test(site.slug)) { aba = 'pub'; corpo(); return X.msg(m, T.e_slug, 'error'); }
      d.highlights = (d.highlights || []).map(function (x) { return String(x || '').trim(); }).filter(Boolean);
      d.services = d.services.filter(function (s) { return s && String(s.t || '').trim(); }); d.listings = d.listings.filter(function (x) { return x && String(x.title || '').trim(); });
      var r = await sb.rpc('site_save', { p_company: co.id, p: { slug: site.slug, template: site.template, palette: site.palette, lang: site.lang, data: d, publish: !!publica } });
      if (r.error) { var e = r.error.message || ''; if (/slug_taken/.test(e)) { aba = 'pub'; corpo(); return X.msg(m, T.e_taken, 'error'); } return X.msg(m, /bad_slug/.test(e) ? T.e_slug : X.errText(r.error), 'error'); }
      if (r.data) { status = r.data.status || status; if (r.data.published) salvoPub = JSON.stringify(r.data.published); }
      if (publica && !r.data) { status = 'published'; salvoPub = JSON.stringify({ template: site.template, palette: site.palette, lang: site.lang, data: d }); }
      corpo(); situacao(); X.msg(m, publica ? T.published : T.saved, 'ok');
    }
    $('#sb-save').onclick = function () { grava(false); }; $('#sb-pub').onclick = function () { grava(true); };
    corpo(); situacao();
    // quantos pedidos à IA restam no mês (a tela não espera por isso)
    if (!uso) ia({ action: 'ai_status' }).then(function (r) { uso = { used: r.used, limit: r.limit }; var el = $('#sb-ai-uso'); if (el) el.textContent = t('aiLeft', { n: Math.max(0, uso.limit - uso.used), t: uso.limit }); }).catch(function () { /* sem contador */ });
  }
  window.ESiteBuilder = { render: render };
})();
