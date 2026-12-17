/* Portal do Cliente > Financiamento (Business Loan). A Endeavor é broker: monta o pedido, envia aos lenders parceiros e mostra as ofertas.
   Fase 1: só empresas da Flórida. O portal não pede nem guarda SSN. Tela fixa no computador (páginas com setas); no celular rola normalmente. */
(function () {
  'use strict';
  var T = {
    en: {
      nav: 'Financing', title: 'Business Financing', lead: 'Request financing for your company and compare offers from our partner lenders.',
      d_broker: 'Endeavor is a broker, not a lender. Offers are made by our partner lenders.', d_fee: 'No upfront fee. Endeavor is paid only when the loan closes.',
      h_title: 'Capital for your company to grow', h_sub: 'One request, sent to partner lenders. You compare the offers side by side and choose, with no upfront fee.',
      apply: 'Request financing', mine: 'My requests', back: 'Back', next: 'Continue', prev: 'Previous', pages: 'Pages', save: 'Save', close: 'Close',
      pr_title: 'Products', pr_loc: 'Line of credit', pr_loc_d: 'An approved limit you draw from when you need it. You pay only on what you use.',
      pr_term: 'Term loan', pr_term_d: 'One amount received at once, repaid in fixed payments over a set term.',
      pr_mca: 'Working capital / merchant cash advance (MCA)', pr_mca_d: 'An advance on future sales, repaid with a share of what the company receives. It is not a loan and usually costs more.',
      hw_title: 'How it works', hw1: 'Request', hw1d: 'Tell us how much you need and what it is for.', hw2: 'Connect your bank or send statements', hw2d: 'Upload the last 4 months of business bank statements.',
      hw3: 'Compare offers', hw3d: 'We send your request to partner lenders and show the offers side by side.', hw4: 'Sign and receive', hw4d: 'You sign with the lender you chose, and the lender releases the funds.',
      rq_title: 'Basic requirements', rq_time: 'Time in business', rq_rev: 'Monthly revenue', rq_credit: 'Credit', rq_other: 'Other', rq_state: 'Company state', rq_state_v: 'Florida (first phase)',
      rq_empty: 'Requirements vary by lender. We confirm yours when we review your request.',
      fq_title: 'Questions', fq1: 'Does Endeavor lend the money?', fa1: 'No. Endeavor is a broker: we prepare your request and send it to partner lenders. The lender makes the offer and releases the funds.',
      fq2: 'How much does it cost to request?', fa2: 'Nothing upfront. Endeavor is paid only when the loan closes. The cost of the financing itself is in each offer.',
      fq3: 'Do I need to give my SSN here?', fa3: 'No. This portal does not ask for or store your SSN. If a lender needs it, the lender asks in its own secure process.',
      fq4: 'Is approval guaranteed?', fa4: 'No. Each lender decides based on its own review. Sending a request does not guarantee an offer.',
      fq5: 'Which states are served?', fa5: 'In this first phase, only companies registered in Florida. Companies in other states can join the waiting list.',
      s1: 'Request', s2: 'Company', s3: 'Owner', s4: 'Documents', s5: 'Review', step: 'Step {a} of {b}',
      f_amount: 'Amount you want (US$)', f_product: 'Product', f_purpose: 'Purpose', f_term: 'Term', unsure: 'Not sure yet', pick: 'Choose…',
      p_loc: 'Line of credit', p_term: 'Term loan', p_mca: 'Working capital / MCA',
      u_working_capital: 'Working capital', u_equipment: 'Equipment', u_inventory: 'Inventory', u_expansion: 'Expansion', u_payroll: 'Payroll', u_refinance: 'Refinance debt', u_marketing: 'Marketing', u_other: 'Other',
      months: '{n} months', c_pick: 'Company', c_name: 'Legal name', c_type: 'Type', c_state: 'State', c_date: 'Formation date', c_addr: 'Address',
      c_confirm: 'I confirm this information is correct.', c_fix: 'Something wrong? Write to support@endeavorbiz.com before sending.', c_none: 'There is no company in your account yet. Financing is requested for a company.',
      g_title: 'Coming soon to your region', g_text: 'In this first phase we serve only companies registered in Florida. Leave your contact and we will let you know when {s} opens.',
      g_phone: 'Phone (optional)', g_join: 'Join the waiting list', g_done: 'You are on the waiting list. We will contact you when your state opens.',
      o_name: 'Full name', o_title: 'Title', o_pct: 'Ownership (%)', o_email: 'Email', o_phone: 'Phone', o_note: 'We do not ask for your SSN here. If a lender needs it, the lender asks in its own secure process.',
      dc_lead: 'Send the last 4 months of the company bank statements (PDF, PNG or JPG, up to 15 MB each).', dc_send: 'Send file', dc_swap: 'Replace', dc_del: 'Remove', dc_missing: 'Missing',
      dc_priv: 'Statements are stored privately and shared only with the lenders that receive your request.', dc_plaid: 'Connect your bank', dc_plaid_d: 'Coming soon: connect the account instead of sending files.',
      rv_request: 'Request', rv_company: 'Company', rv_owner: 'Owner', rv_docs: 'Statements', rv_n: '{n} of 4 months',
      consent: 'I authorize Endeavor to share this request and the documents with its partner lenders so they can evaluate it and make offers. I understand that Endeavor is a broker, not a lender, that lenders may run their own review, and that there is no upfront fee.',
      send: 'Send request', sent_t: 'Request sent', sent_d: 'We will review your documents and send your request to our partner lenders. You will see the offers here.',
      st_draft: 'Draft', st_submitted: 'Sent', st_in_review: 'In review', st_sent: 'With lenders', st_offers: 'Offers available', st_accepted: 'Offer chosen', st_funded: 'Funded', st_declined: 'Not approved', st_withdrawn: 'Withdrawn',
      m_none: 'You have no requests yet.', m_continue: 'Continue', m_offers: 'See offers', m_withdraw: 'Withdraw', m_delete: 'Delete draft', m_ask: 'Withdraw this request?', m_yes: 'Yes, withdraw', m_no: 'No', m_any: 'Any amount',
      of_title: 'Offers', of_lead: 'Compare the total cost, not only the payment.', of_none: 'No offers yet. They appear here as soon as a lender answers.', of_amount: 'Amount', of_cost: 'Total cost', of_factor: 'Factor', of_rate: 'Rate',
      of_term: 'Term', of_freq: 'Payments', of_pay: 'Payment', of_exp: 'Valid until', of_choose: 'Choose this offer', of_chosen: 'Chosen', of_ask: 'Choose the offer from {l}? Our team will contact you to continue with the lender.',
      of_note: 'Choosing an offer is not a contract. You sign directly with the lender.', fr_daily: 'Daily', fr_weekly: 'Weekly', fr_biweekly: 'Every 2 weeks', fr_monthly: 'Monthly',
      e_amount: 'Enter the amount, from US$ 1,000.', e_purpose: 'Choose the purpose.', e_confirm: 'Confirm the company information to continue.', e_owner: 'Fill in name, email and phone.', e_email: 'Enter a valid email.',
      e_docs: 'Send the 4 months of statements to continue.', e_consent: 'Mark the authorization to send.', e_file: 'Use a PDF, PNG or JPG of up to 15 MB.', e_state: 'This company is not in a state we serve yet.', e_generic: 'It did not work. Try again or write to support@endeavorbiz.com.',
      ownerOnly: 'Only the account owner can request financing.'
    },
    pt: {
      nav: 'Financiamento', title: 'Financiamento Empresarial', lead: 'Peça financiamento para a sua empresa e compare as ofertas dos nossos lenders parceiros.',
      d_broker: 'A Endeavor é um broker, não um lender. As ofertas são feitas pelos lenders parceiros.', d_fee: 'Sem taxa antecipada. A Endeavor só é paga quando o empréstimo fecha.',
      h_title: 'Capital para a sua empresa crescer', h_sub: 'Um pedido só, enviado aos lenders parceiros. Você compara as ofertas lado a lado e escolhe, sem taxa antecipada.',
      apply: 'Solicitar financiamento', mine: 'Meus pedidos', back: 'Voltar', next: 'Continuar', prev: 'Anterior', pages: 'Páginas', save: 'Salvar', close: 'Fechar',
      pr_title: 'Produtos', pr_loc: 'Linha de crédito', pr_loc_d: 'Um limite aprovado que você usa quando precisa. Paga só sobre o que usar.',
      pr_term: 'Term loan', pr_term_d: 'Um valor recebido de uma vez, pago em parcelas fixas por um prazo definido.',
      pr_mca: 'Capital de giro / adiantamento de recebíveis (MCA)', pr_mca_d: 'Um adiantamento sobre as vendas futuras, pago com uma parte do que a empresa recebe. Não é empréstimo e costuma custar mais.',
      hw_title: 'Como funciona', hw1: 'Solicitar', hw1d: 'Diga quanto precisa e para quê.', hw2: 'Conectar o banco ou enviar extratos', hw2d: 'Envie os últimos 4 meses de extrato bancário da empresa.',
      hw3: 'Comparar ofertas', hw3d: 'Enviamos o seu pedido aos lenders parceiros e mostramos as ofertas lado a lado.', hw4: 'Assinar e receber', hw4d: 'Você assina com o lender que escolheu, e o lender libera o dinheiro.',
      rq_title: 'Requisitos básicos', rq_time: 'Tempo de empresa', rq_rev: 'Faturamento mensal', rq_credit: 'Crédito', rq_other: 'Outros', rq_state: 'Estado da empresa', rq_state_v: 'Flórida (primeira fase)',
      rq_empty: 'Os requisitos variam por lender. Confirmamos os seus quando analisarmos o pedido.',
      fq_title: 'Dúvidas', fq1: 'A Endeavor empresta o dinheiro?', fa1: 'Não. A Endeavor é um broker: montamos o seu pedido e enviamos aos lenders parceiros. Quem faz a oferta e libera o dinheiro é o lender.',
      fq2: 'Quanto custa pedir?', fa2: 'Nada antecipado. A Endeavor só é paga quando o empréstimo fecha. O custo do financiamento em si vem em cada oferta.',
      fq3: 'Preciso informar meu SSN aqui?', fa3: 'Não. Este portal não pede nem guarda o seu SSN. Se um lender precisar, ele pede no processo seguro dele.',
      fq4: 'A aprovação é garantida?', fa4: 'Não. Cada lender decide pela própria análise. Enviar o pedido não garante uma oferta.',
      fq5: 'Quais estados são atendidos?', fa5: 'Nesta primeira fase, só empresas registradas na Flórida. Empresas de outros estados podem entrar na lista de espera.',
      s1: 'Pedido', s2: 'Empresa', s3: 'Proprietário', s4: 'Documentos', s5: 'Revisão', step: 'Etapa {a} de {b}',
      f_amount: 'Valor desejado (US$)', f_product: 'Produto', f_purpose: 'Finalidade', f_term: 'Prazo', unsure: 'Ainda não sei', pick: 'Escolha…',
      p_loc: 'Linha de crédito', p_term: 'Term loan', p_mca: 'Capital de giro / MCA',
      u_working_capital: 'Capital de giro', u_equipment: 'Equipamentos', u_inventory: 'Estoque', u_expansion: 'Expansão', u_payroll: 'Folha de pagamento', u_refinance: 'Refinanciar dívida', u_marketing: 'Marketing', u_other: 'Outra',
      months: '{n} meses', c_pick: 'Empresa', c_name: 'Razão social', c_type: 'Tipo', c_state: 'Estado', c_date: 'Data de abertura', c_addr: 'Endereço',
      c_confirm: 'Confirmo que estes dados estão corretos.', c_fix: 'Algo errado? Escreva para support@endeavorbiz.com antes de enviar.', c_none: 'Ainda não há empresa na sua conta. O financiamento é pedido para uma empresa.',
      g_title: 'Em breve na sua região', g_text: 'Nesta primeira fase atendemos só empresas registradas na Flórida. Deixe o seu contato e avisamos quando abrir em {s}.',
      g_phone: 'Telefone (opcional)', g_join: 'Entrar na lista de espera', g_done: 'Você está na lista de espera. Avisaremos quando abrir no seu estado.',
      o_name: 'Nome completo', o_title: 'Cargo', o_pct: 'Participação (%)', o_email: 'E-mail', o_phone: 'Telefone', o_note: 'Não pedimos o seu SSN aqui. Se um lender precisar, ele pede no processo seguro dele.',
      dc_lead: 'Envie os últimos 4 meses de extrato bancário da empresa (PDF, PNG ou JPG, até 15 MB cada).', dc_send: 'Enviar arquivo', dc_swap: 'Trocar', dc_del: 'Remover', dc_missing: 'Falta',
      dc_priv: 'Os extratos ficam guardados de forma privada e só são compartilhados com os lenders que recebem o seu pedido.', dc_plaid: 'Conectar o banco', dc_plaid_d: 'Em breve: conectar a conta em vez de enviar arquivos.',
      rv_request: 'Pedido', rv_company: 'Empresa', rv_owner: 'Proprietário', rv_docs: 'Extratos', rv_n: '{n} de 4 meses',
      consent: 'Autorizo a Endeavor a compartilhar este pedido e os documentos com os lenders parceiros, para que avaliem e façam ofertas. Entendo que a Endeavor é um broker, não um lender, que os lenders podem fazer a própria análise e que não há taxa antecipada.',
      send: 'Enviar pedido', sent_t: 'Pedido enviado', sent_d: 'Vamos conferir os documentos e enviar o seu pedido aos lenders parceiros. As ofertas aparecem aqui.',
      st_draft: 'Rascunho', st_submitted: 'Enviado', st_in_review: 'Em análise', st_sent: 'Com os lenders', st_offers: 'Ofertas disponíveis', st_accepted: 'Oferta escolhida', st_funded: 'Liberado', st_declined: 'Não aprovado', st_withdrawn: 'Retirado',
      m_none: 'Você ainda não tem pedidos.', m_continue: 'Continuar', m_offers: 'Ver ofertas', m_withdraw: 'Retirar', m_delete: 'Apagar rascunho', m_ask: 'Retirar este pedido?', m_yes: 'Sim, retirar', m_no: 'Não', m_any: 'Valor a definir',
      of_title: 'Ofertas', of_lead: 'Compare o custo total, não só a parcela.', of_none: 'Ainda não há ofertas. Elas aparecem aqui assim que um lender responder.', of_amount: 'Valor', of_cost: 'Custo total', of_factor: 'Fator', of_rate: 'Taxa',
      of_term: 'Prazo', of_freq: 'Pagamentos', of_pay: 'Parcela', of_exp: 'Válida até', of_choose: 'Escolher esta oferta', of_chosen: 'Escolhida', of_ask: 'Escolher a oferta da {l}? Nossa equipe entra em contato para seguir com o lender.',
      of_note: 'Escolher uma oferta não é contrato. Você assina direto com o lender.', fr_daily: 'Diários', fr_weekly: 'Semanais', fr_biweekly: 'A cada 2 semanas', fr_monthly: 'Mensais',
      e_amount: 'Informe o valor, a partir de US$ 1.000.', e_purpose: 'Escolha a finalidade.', e_confirm: 'Confirme os dados da empresa para continuar.', e_owner: 'Preencha nome, e-mail e telefone.', e_email: 'Informe um e-mail válido.',
      e_docs: 'Envie os 4 meses de extrato para continuar.', e_consent: 'Marque a autorização para enviar.', e_file: 'Use um PDF, PNG ou JPG de até 15 MB.', e_state: 'Esta empresa não está em um estado que atendemos ainda.', e_generic: 'Não funcionou. Tente de novo ou escreva para support@endeavorbiz.com.',
      ownerOnly: 'Só o dono da conta pode pedir financiamento.'
    },
    es: {
      nav: 'Financiamiento', title: 'Financiamiento Empresarial', lead: 'Solicite financiamiento para su empresa y compare las ofertas de nuestros lenders aliados.',
      d_broker: 'Endeavor es un broker, no un lender. Las ofertas las hacen los lenders aliados.', d_fee: 'Sin cargo anticipado. Endeavor solo cobra cuando el préstamo se cierra.',
      h_title: 'Capital para que su empresa crezca', h_sub: 'Una sola solicitud, enviada a los lenders aliados. Usted compara las ofertas lado a lado y elige, sin cargo anticipado.',
      apply: 'Solicitar financiamiento', mine: 'Mis solicitudes', back: 'Volver', next: 'Continuar', prev: 'Anterior', pages: 'Páginas', save: 'Guardar', close: 'Cerrar',
      pr_title: 'Productos', pr_loc: 'Línea de crédito', pr_loc_d: 'Un límite aprobado que usa cuando lo necesita. Paga solo sobre lo que use.',
      pr_term: 'Term loan', pr_term_d: 'Un monto recibido de una vez, pagado en cuotas fijas durante un plazo definido.',
      pr_mca: 'Capital de trabajo / adelanto de ventas (MCA)', pr_mca_d: 'Un adelanto sobre las ventas futuras, pagado con una parte de lo que la empresa recibe. No es un préstamo y suele costar más.',
      hw_title: 'Cómo funciona', hw1: 'Solicitar', hw1d: 'Diga cuánto necesita y para qué.', hw2: 'Conectar el banco o enviar estados de cuenta', hw2d: 'Envíe los últimos 4 meses de estados de cuenta de la empresa.',
      hw3: 'Comparar ofertas', hw3d: 'Enviamos su solicitud a los lenders aliados y mostramos las ofertas lado a lado.', hw4: 'Firmar y recibir', hw4d: 'Usted firma con el lender que eligió, y el lender entrega el dinero.',
      rq_title: 'Requisitos básicos', rq_time: 'Tiempo de la empresa', rq_rev: 'Ingresos mensuales', rq_credit: 'Crédito', rq_other: 'Otros', rq_state: 'Estado de la empresa', rq_state_v: 'Florida (primera fase)',
      rq_empty: 'Los requisitos varían según el lender. Confirmamos los suyos al revisar la solicitud.',
      fq_title: 'Preguntas', fq1: '¿Endeavor presta el dinero?', fa1: 'No. Endeavor es un broker: preparamos su solicitud y la enviamos a los lenders aliados. Quien hace la oferta y entrega el dinero es el lender.',
      fq2: '¿Cuánto cuesta solicitar?', fa2: 'Nada por adelantado. Endeavor solo cobra cuando el préstamo se cierra. El costo del financiamiento viene en cada oferta.',
      fq3: '¿Debo dar mi SSN aquí?', fa3: 'No. Este portal no pide ni guarda su SSN. Si un lender lo necesita, lo pide en su propio proceso seguro.',
      fq4: '¿La aprobación está garantizada?', fa4: 'No. Cada lender decide según su propio análisis. Enviar la solicitud no garantiza una oferta.',
      fq5: '¿Qué estados se atienden?', fa5: 'En esta primera fase, solo empresas registradas en Florida. Las empresas de otros estados pueden entrar en la lista de espera.',
      s1: 'Solicitud', s2: 'Empresa', s3: 'Propietario', s4: 'Documentos', s5: 'Revisión', step: 'Paso {a} de {b}',
      f_amount: 'Monto deseado (US$)', f_product: 'Producto', f_purpose: 'Finalidad', f_term: 'Plazo', unsure: 'Aún no lo sé', pick: 'Elija…',
      p_loc: 'Línea de crédito', p_term: 'Term loan', p_mca: 'Capital de trabajo / MCA',
      u_working_capital: 'Capital de trabajo', u_equipment: 'Equipos', u_inventory: 'Inventario', u_expansion: 'Expansión', u_payroll: 'Nómina', u_refinance: 'Refinanciar deuda', u_marketing: 'Marketing', u_other: 'Otra',
      months: '{n} meses', c_pick: 'Empresa', c_name: 'Razón social', c_type: 'Tipo', c_state: 'Estado', c_date: 'Fecha de constitución', c_addr: 'Dirección',
      c_confirm: 'Confirmo que estos datos son correctos.', c_fix: '¿Algo está mal? Escriba a support@endeavorbiz.com antes de enviar.', c_none: 'Aún no hay empresa en su cuenta. El financiamiento se solicita para una empresa.',
      g_title: 'Próximamente en su región', g_text: 'En esta primera fase atendemos solo empresas registradas en Florida. Deje su contacto y le avisamos cuando abra en {s}.',
      g_phone: 'Teléfono (opcional)', g_join: 'Entrar en la lista de espera', g_done: 'Está en la lista de espera. Le avisaremos cuando abra en su estado.',
      o_name: 'Nombre completo', o_title: 'Cargo', o_pct: 'Participación (%)', o_email: 'Correo', o_phone: 'Teléfono', o_note: 'No pedimos su SSN aquí. Si un lender lo necesita, lo pide en su propio proceso seguro.',
      dc_lead: 'Envíe los últimos 4 meses de estados de cuenta de la empresa (PDF, PNG o JPG, hasta 15 MB cada uno).', dc_send: 'Enviar archivo', dc_swap: 'Cambiar', dc_del: 'Quitar', dc_missing: 'Falta',
      dc_priv: 'Los estados de cuenta se guardan de forma privada y solo se comparten con los lenders que reciben su solicitud.', dc_plaid: 'Conectar el banco', dc_plaid_d: 'Próximamente: conectar la cuenta en vez de enviar archivos.',
      rv_request: 'Solicitud', rv_company: 'Empresa', rv_owner: 'Propietario', rv_docs: 'Estados de cuenta', rv_n: '{n} de 4 meses',
      consent: 'Autorizo a Endeavor a compartir esta solicitud y los documentos con sus lenders aliados, para que la evalúen y hagan ofertas. Entiendo que Endeavor es un broker, no un lender, que los lenders pueden hacer su propio análisis y que no hay cargo anticipado.',
      send: 'Enviar solicitud', sent_t: 'Solicitud enviada', sent_d: 'Revisaremos los documentos y enviaremos su solicitud a los lenders aliados. Las ofertas aparecerán aquí.',
      st_draft: 'Borrador', st_submitted: 'Enviada', st_in_review: 'En revisión', st_sent: 'Con los lenders', st_offers: 'Ofertas disponibles', st_accepted: 'Oferta elegida', st_funded: 'Entregado', st_declined: 'No aprobada', st_withdrawn: 'Retirada',
      m_none: 'Aún no tiene solicitudes.', m_continue: 'Continuar', m_offers: 'Ver ofertas', m_withdraw: 'Retirar', m_delete: 'Borrar borrador', m_ask: '¿Retirar esta solicitud?', m_yes: 'Sí, retirar', m_no: 'No', m_any: 'Monto por definir',
      of_title: 'Ofertas', of_lead: 'Compare el costo total, no solo la cuota.', of_none: 'Aún no hay ofertas. Aparecerán aquí cuando un lender responda.', of_amount: 'Monto', of_cost: 'Costo total', of_factor: 'Factor', of_rate: 'Tasa',
      of_term: 'Plazo', of_freq: 'Pagos', of_pay: 'Cuota', of_exp: 'Válida hasta', of_choose: 'Elegir esta oferta', of_chosen: 'Elegida', of_ask: '¿Elegir la oferta de {l}? Nuestro equipo se comunicará para seguir con el lender.',
      of_note: 'Elegir una oferta no es un contrato. Usted firma directamente con el lender.', fr_daily: 'Diarios', fr_weekly: 'Semanales', fr_biweekly: 'Cada 2 semanas', fr_monthly: 'Mensuales',
      e_amount: 'Indique el monto, desde US$ 1,000.', e_purpose: 'Elija la finalidad.', e_confirm: 'Confirme los datos de la empresa para continuar.', e_owner: 'Complete nombre, correo y teléfono.', e_email: 'Indique un correo válido.',
      e_docs: 'Envíe los 4 meses de estados de cuenta para continuar.', e_consent: 'Marque la autorización para enviar.', e_file: 'Use un PDF, PNG o JPG de hasta 15 MB.', e_state: 'Esta empresa no está en un estado que atendemos todavía.', e_generic: 'No funcionó. Intente de nuevo o escriba a support@endeavorbiz.com.',
      ownerOnly: 'Solo el dueño de la cuenta puede solicitar financiamiento.'
    }
  };
  var PURPOSES = ['working_capital', 'equipment', 'inventory', 'expansion', 'payroll', 'refinance', 'marketing', 'other'], TERMS = [6, 12, 18, 24, 36, 60], PRODUCTS = ['loc', 'term', 'mca'];
  var W = null;   // pedido em edição (fica na memória entre as etapas)

  function tr(L) { var d = T[L] || T.en; return function (k, v) { var s = d[k] != null ? d[k] : (T.en[k] != null ? T.en[k] : k); if (v) Object.keys(v).forEach(function (x) { s = s.split('{' + x + '}').join(v[x]); }); return s; }; }
  function money(c, loc) { return c == null ? '' : new Intl.NumberFormat(loc || 'en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: c % 100 ? 2 : 0 }).format(c / 100); }
  function stateOpen(st, open) { var s = String(st || '').trim().toUpperCase(); if (s === 'FLORIDA') s = 'FL'; return (open || ['FL']).map(function (x) { return String(x).toUpperCase(); }).indexOf(s) > -1; }
  // os 4 últimos meses fechados, do mais recente para o mais antigo
  function periods(now) { var d = now || new Date(), out = []; for (var i = 1; i <= 4; i++) { var x = new Date(Date.UTC(d.getFullYear(), d.getMonth() - i, 1)); out.push(x.getUTCFullYear() + '-' + String(x.getUTCMonth() + 1).padStart(2, '0')); } return out; }
  function periodLabel(p, loc) { var a = p.split('-'); var s = new Intl.DateTimeFormat(loc, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(+a[0], +a[1] - 1, 1))); return s.charAt(0).toUpperCase() + s.slice(1); }
  function errKey(e) { var m = String((e && (e.message || e.code)) || ''); return /state_not_served/.test(m) ? 'e_state' : /missing_statements/.test(m) ? 'e_docs' : /missing_consent/.test(m) ? 'e_consent' : /missing_owner/.test(m) ? 'e_owner' : /missing_company/.test(m) ? 'e_confirm' : /missing_request/.test(m) ? 'e_amount' : /not_allowed/.test(m) ? 'ownerOnly' : 'e_generic'; }
  function go(q) { location.hash = '#/financiamento' + (q ? '?' + q : ''); }
  function avisos(t, esc) { return '<footer class="ln-avisos"><p><strong>' + esc(t('d_broker')) + '</strong></p><p>' + esc(t('d_fee')) + '</p></footer>'; }
  function setas(t, id) { return '<nav class="sv-pager ln-pager" id="' + id + '" aria-label="' + t('pages') + '"><button type="button" class="sv-seta" data-d="-1" aria-label="' + t('prev') + '">‹</button><span aria-live="polite"></span><button type="button" class="sv-seta" data-d="1" aria-label="' + t('next') + '">›</button></nav>'; }
  // troca de páginas por setas: no computador mostra uma página por vez; no celular mostra todas, uma abaixo da outra
  function paginas(root, navEl, ini) {
    var pg = Array.prototype.slice.call(root.children), i = Math.max(0, Math.min(ini || 0, pg.length - 1));
    function mostra() { var fixo = window.innerWidth >= 1000; pg.forEach(function (p, k) { p.hidden = fixo && k !== i; }); navEl.hidden = !fixo || pg.length < 2; navEl.querySelector('span').textContent = (i + 1) + '/' + pg.length; navEl.querySelector('[data-d="-1"]').disabled = i === 0; navEl.querySelector('[data-d="1"]').disabled = i >= pg.length - 1; }
    navEl.querySelectorAll('[data-d]').forEach(function (b) { b.onclick = function () { i += +b.dataset.d; mostra(); }; });
    window.addEventListener('resize', function () { if (document.body.contains(root)) mostra(); });
    mostra(); return { ir: function (k) { i = k; mostra(); } };
  }

  async function clientView(view, ctx) {
    var t = tr(ctx.L), esc = ctx.esc, sb = ctx.sb, S = ctx.S, p = ctx.param('p');
    if (!S.perms.owner) { view.innerHTML = ctx.head(t('title'), '') + '<div class="portal-alert portal-alert--info">' + esc(t('ownerOnly')) + '</div>'; return; }
    var res = await Promise.all([sb.from('loan_settings').select('*').eq('id', 1).maybeSingle(), sb.from('loan_applications').select('*').eq('client_id', S.client.id).order('created_at', { ascending: false })]);
    var cfg = res[0].data || { states_open: ['FL'] }, apps = res[1].data || [];
    var X = { t: t, esc: esc, sb: sb, S: S, ctx: ctx, cfg: cfg, apps: apps, view: view, loc: ctx.locale || 'en-US' };
    if (p === 'apply') return wizard(X);
    if (p === 'pedidos') return pedidos(X);
    if (p === 'ofertas') return ofertas(X);
    return landing(X);
  }

  /* ---------- página de apresentação ---------- */
  function landing(X) {
    var t = X.t, esc = X.esc, c = X.cfg;
    var req = [['rq_state', t('rq_state_v')], ['rq_time', c.req_time_in_business], ['rq_rev', c.req_monthly_revenue], ['rq_credit', c.req_credit], ['rq_other', c.req_other]].filter(function (r) { return r[1] && String(r[1]).trim(); });
    var soEstado = req.length === 1;
    X.view.innerHTML = '<div class="ln-root"><div class="ln-pages" id="ln-pages">' +
      '<section class="ln-page ln-hero"><p class="ln-kicker">' + esc(t('title')) + '</p><h1>' + esc(t('h_title')) + '</h1><p class="ln-sub">' + esc(t('h_sub')) + '</p>' +
        '<div class="portal-btn-row ln-cta"><button class="btn btn--navy" type="button" data-apply>' + esc(t('apply')) + '</button>' + (X.apps.length ? '<a class="btn btn--ghost" href="#/financiamento?p=pedidos">' + esc(t('mine')) + ' (' + X.apps.length + ')</a>' : '') + '</div></section>' +
      '<section class="ln-page"><h2>' + esc(t('pr_title')) + '</h2><div class="ln-grid3">' + PRODUCTS.map(function (k) { return '<article class="portal-card ln-card"><h3>' + esc(t('pr_' + k)) + '</h3><p>' + esc(t('pr_' + k + '_d')) + '</p></article>'; }).join('') + '</div></section>' +
      '<section class="ln-page"><h2>' + esc(t('hw_title')) + '</h2><ol class="ln-steps">' + [1, 2, 3, 4].map(function (n) { return '<li><span class="ln-n" aria-hidden="true">' + n + '</span><div><strong>' + esc(t('hw' + n)) + '</strong><p>' + esc(t('hw' + n + 'd')) + '</p></div></li>'; }).join('') + '</ol></section>' +
      '<section class="ln-page"><h2>' + esc(t('rq_title')) + '</h2><dl class="ln-req">' + req.map(function (r) { return '<div><dt>' + esc(t(r[0])) + '</dt><dd>' + esc(r[1]) + '</dd></div>'; }).join('') + '</dl>' + (soEstado ? '<p class="portal-muted">' + esc(t('rq_empty')) + '</p>' : '') + '</section>' +
      '<section class="ln-page"><h2>' + esc(t('fq_title')) + '</h2><div class="ln-faq">' + [1, 2, 3, 4, 5].map(function (n) { return '<details name="ln-faq"' + (n === 1 ? ' open' : '') + '><summary>' + esc(t('fq' + n)) + '</summary><p>' + esc(t('fa' + n)) + '</p></details>'; }).join('') + '</div></section>' +
      '</div>' + setas(t, 'ln-nav') + '<div class="ln-foot-cta"><button class="btn btn--navy btn--sm" type="button" data-apply>' + esc(t('apply')) + '</button></div>' + avisos(t, esc) + '</div>';
    paginas(X.view.querySelector('#ln-pages'), X.view.querySelector('#ln-nav'), 0);
    // uma pergunta aberta por vez (para navegadores sem <details name>)
    X.view.querySelectorAll('.ln-faq details').forEach(function (d) { d.addEventListener('toggle', function () { if (d.open) X.view.querySelectorAll('.ln-faq details').forEach(function (o) { if (o !== d) o.open = false; }); }); });
    X.view.querySelectorAll('[data-apply]').forEach(function (b) { b.onclick = function () { var d = X.apps.find(function (a) { return a.status === 'draft'; }); W = null; go('p=apply' + (d ? '&id=' + d.id : '')); }; });
  }

  /* ---------- formulário em etapas ---------- */
  async function wizard(X) {
    var t = X.t, esc = X.esc, sb = X.sb, S = X.S, id = X.ctx.param('id'), step = Math.max(1, Math.min(5, +(X.ctx.param('s') || 1)));
    var cos = S.companies || [];
    if (!W || (id && W.id !== id)) {
      var a = id ? X.apps.find(function (x) { return x.id === id && x.status === 'draft'; }) : null;
      var me = S.me || {}, o = (a && a.owner) || {};
      W = { id: a ? a.id : null, company: a ? a.company_id : (cos.length === 1 ? cos[0].id : ''), amount: a && a.amount_cents ? a.amount_cents / 100 : '', product: (a && a.product) || '', purpose: (a && a.purpose) || '', term: (a && a.term_months) || '',
        confirmed: !!(a && a.company_snapshot && a.company_snapshot.confirmed),
        owner: { name: o.name || me.name || (S.client && S.client.name) || '', title: o.title || '', ownership_pct: o.ownership_pct || '', email: o.email || (S.user && S.user.email) || (S.client && S.client.primary_email) || '', phone: o.phone || (S.client && S.client.phone) || '' }, docs: [] };
    }
    if (W.id) { var dr = await sb.from('loan_documents').select('*').eq('application_id', W.id).order('created_at'); W.docs = dr.data || []; }
    if (step > 2 && !W.id) step = 2;
    var co = cos.find(function (c) { return c.id === W.company; }), per = periods();
    var docDe = function (p) { return W.docs.filter(function (d) { return d.period === p; }).pop(); };
    var nDocs = per.filter(docDe).length;
    var passos = '<ol class="ln-wz" aria-label="' + esc(t('step', { a: step, b: 5 })) + '">' + [1, 2, 3, 4, 5].map(function (n) { return '<li' + (n === step ? ' aria-current="step"' : '') + (n < step ? ' class="is-done"' : '') + '><span>' + n + '</span>' + esc(t('s' + n)) + '</li>'; }).join('') + '</ol>';
    var sel = function (idc, k, opts, val, vazio) { return '<div class="field"><label for="' + idc + '">' + esc(t(k)) + '</label><select id="' + idc + '">' + (vazio ? '<option value="">' + esc(vazio) + '</option>' : '') + opts.map(function (o) { return '<option value="' + o[0] + '"' + (String(val) === String(o[0]) ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select></div>'; };
    var inp = function (idc, k, val, extra) { return '<div class="field"><label for="' + idc + '">' + esc(t(k)) + '</label><input id="' + idc + '" value="' + esc(val == null ? '' : val) + '" ' + (extra || '') + '></div>'; };
    var corpo = '';
    if (step === 1) {
      corpo = '<div class="ln-form2">' + inp('ln-amount', 'f_amount', W.amount, 'type="number" inputmode="numeric" min="1000" max="10000000" step="500" required') +
        sel('ln-product', 'f_product', PRODUCTS.map(function (k) { return [k, t('p_' + k)]; }).concat([['unsure', t('unsure')]]), W.product || 'unsure') +
        sel('ln-purpose', 'f_purpose', PURPOSES.map(function (k) { return [k, t('u_' + k)]; }), W.purpose, t('pick')) +
        sel('ln-term', 'f_term', TERMS.map(function (n) { return [n, t('months', { n: n })]; }), W.term, t('unsure')) + '</div>';
    } else if (step === 2) {
      if (!cos.length) corpo = '<div class="empty-state"><p>' + esc(t('c_none')) + '</p></div>';
      else {
        var aberto = co && stateOpen(co.state, X.cfg.states_open);
        corpo = (cos.length > 1 ? sel('ln-co', 'c_pick', cos.map(function (c) { return [c.id, c.legal_name]; }), W.company, t('pick')) : '') +
          (co ? '<dl class="ln-req ln-req--co">' + [['c_name', co.legal_name], ['c_type', co.entity_type], ['c_state', co.state], ['c_date', co.formation_date ? X.ctx.fmtDate(co.formation_date) : ''], ['c_addr', co.address]].filter(function (r) { return r[1]; }).map(function (r) { return '<div><dt>' + esc(t(r[0])) + '</dt><dd>' + esc(r[1]) + '</dd></div>'; }).join('') + '</dl>' : '') +
          (co && aberto ? '<label class="ln-check"><input type="checkbox" id="ln-conf"' + (W.confirmed ? ' checked' : '') + '> <span>' + esc(t('c_confirm')) + '</span></label><p class="portal-muted ln-small">' + esc(t('c_fix')) + '</p>' : '') +
          (co && !aberto ? '<div class="ln-gate" id="ln-gate"><h3>' + esc(t('g_title')) + '</h3><p>' + esc(t('g_text', { s: co.state || '—' })) + '</p><div class="portal-btn-row"><div class="field" style="margin:0"><label for="ln-wphone">' + esc(t('g_phone')) + '</label><input id="ln-wphone" type="tel" maxlength="30" autocomplete="tel"></div><button class="btn btn--navy" type="button" id="ln-wjoin">' + esc(t('g_join')) + '</button></div></div>' : '');
      }
    } else if (step === 3) {
      corpo = '<div class="ln-form2">' + inp('ln-oname', 'o_name', W.owner.name, 'maxlength="120" autocomplete="name" required') + inp('ln-otitle', 'o_title', W.owner.title, 'maxlength="80" autocomplete="organization-title"') +
        inp('ln-opct', 'o_pct', W.owner.ownership_pct, 'type="number" min="1" max="100" step="1" inputmode="numeric"') + inp('ln-oemail', 'o_email', W.owner.email, 'type="email" maxlength="160" autocomplete="email" required') +
        inp('ln-ophone', 'o_phone', W.owner.phone, 'type="tel" maxlength="30" autocomplete="tel" required') + '</div><p class="portal-alert portal-alert--info ln-small" style="display:block">' + esc(t('o_note')) + '</p>';
    } else if (step === 4) {
      corpo = '<p class="ln-small">' + esc(t('dc_lead')) + '</p><div class="ln-docs">' + per.map(function (p) { var d = docDe(p);
        return '<div class="ln-doc' + (d ? ' is-ok' : '') + '"><strong>' + esc(periodLabel(p, X.loc)) + '</strong><span class="ln-doc__f">' + esc(d ? d.file_name : t('dc_missing')) + '</span><div class="portal-btn-row"><label class="btn btn--' + (d ? 'ghost' : 'navy') + ' btn--xs">' + esc(t(d ? 'dc_swap' : 'dc_send')) + '<input type="file" class="sr-only" accept="application/pdf,image/png,image/jpeg" data-up="' + p + '"></label>' + (d ? '<button class="btn btn--ghost btn--xs" type="button" data-rm="' + d.id + '">' + esc(t('dc_del')) + '</button>' : '') + '</div></div>'; }).join('') +
        '</div><div class="ln-plaid" aria-disabled="true"><strong>' + esc(t('dc_plaid')) + '</strong><span>' + esc(t('dc_plaid_d')) + '</span></div><p class="portal-muted ln-small">' + esc(t('dc_priv')) + '</p>';
    } else {
      corpo = '<dl class="ln-req ln-req--rv"><div><dt>' + esc(t('rv_request')) + '</dt><dd>' + esc(money(Math.round(W.amount * 100), X.loc)) + ' · ' + esc(W.product && W.product !== 'unsure' ? t('p_' + W.product) : t('unsure')) + ' · ' + esc(W.purpose ? t('u_' + W.purpose) : '') + ' · ' + esc(W.term ? t('months', { n: W.term }) : t('unsure')) + '</dd></div>' +
        '<div><dt>' + esc(t('rv_company')) + '</dt><dd>' + esc(co ? co.legal_name + ' · ' + (co.state || '') : '') + '</dd></div><div><dt>' + esc(t('rv_owner')) + '</dt><dd>' + esc([W.owner.name, W.owner.email, W.owner.phone].filter(Boolean).join(' · ')) + '</dd></div>' +
        '<div><dt>' + esc(t('rv_docs')) + '</dt><dd>' + esc(t('rv_n', { n: nDocs })) + '</dd></div></dl><label class="ln-check ln-consent"><input type="checkbox" id="ln-consent"> <span>' + esc(t('consent')) + '</span></label>';
    }
    var semAvancar = step === 2 && (!cos.length || (co && !stateOpen(co.state, X.cfg.states_open)));
    X.view.innerHTML = '<div class="ln-root ln-root--wz"><div class="ln-top"><h1>' + esc(t('apply')) + '</h1>' + passos + '</div><form class="portal-card ln-step portal-form" id="ln-f" novalidate><h2 class="portal-h2">' + esc(t('s' + step)) + '</h2>' + corpo +
      '<div class="portal-alert" id="ln-m" role="alert"></div><div class="portal-btn-row ln-acts"><button class="btn btn--ghost" type="button" id="ln-back">' + esc(t(step === 1 ? 'back' : 'prev')) + '</button>' + (semAvancar ? '' : '<button class="btn btn--navy" type="submit">' + esc(t(step === 5 ? 'send' : 'next')) + '</button>') + '</div></form>' + avisos(t, esc) + '</div>';
    var $ = function (s) { return X.view.querySelector(s); }, m = $('#ln-m'), erro = function (k) { X.ctx.msg(m, t(k), 'error'); };
    var ir = function (s) { var h = '#/financiamento?p=apply' + (W.id ? '&id=' + W.id : '') + '&s=' + s; if (location.hash === h) X.ctx.route(); else location.hash = h; };
    var salva = async function () {
      var r = await sb.rpc('loan_save', { p_id: W.id, p_company: W.company, p: { amount_cents: W.amount ? String(Math.round(W.amount * 100)) : '', product: W.product, purpose: W.purpose, term_months: W.term ? String(W.term) : '', company_confirmed: W.confirmed, language: X.ctx.L, owner: W.owner } });
      if (r.error) throw r.error; W.id = r.data;
    };
    $('#ln-back').onclick = function () { if (step === 1) { W = null; go(''); } else ir(step - 1); };
    if ($('#ln-co')) $('#ln-co').onchange = function () { W.company = this.value; W.confirmed = false; X.ctx.route(); };
    if ($('#ln-wjoin')) $('#ln-wjoin').onclick = async function () { this.disabled = true; var r = await sb.rpc('loan_waitlist_join', { p_company: W.company, p_phone: $('#ln-wphone').value, p_language: X.ctx.L }); if (r.error) { this.disabled = false; return erro(errKey(r.error)); } $('#ln-gate').innerHTML = '<h3>' + esc(t('g_title')) + '</h3><p>' + esc(t('g_done')) + '</p>'; };
    X.view.querySelectorAll('[data-up]').forEach(function (inpF) { inpF.onchange = async function () {
      var f = inpF.files[0]; if (!f) return; if (['application/pdf', 'image/png', 'image/jpeg'].indexOf(f.type) < 0 || f.size > 15728640) return erro('e_file');
      X.ctx.msg(m, '…', '');
      try {
        var ant = docDe(inpF.dataset.up), ext = f.type === 'application/pdf' ? 'pdf' : f.type === 'image/png' ? 'png' : 'jpg';
        var path = S.client.id + '/' + W.id + '/' + inpF.dataset.up + '-' + Math.random().toString(36).slice(2, 10) + '.' + ext;
        var up = await sb.storage.from('loan-docs').upload(path, f, { contentType: f.type, upsert: false }); if (up.error) throw up.error;
        var ad = await sb.rpc('loan_doc_add', { p_app: W.id, p_period: inpF.dataset.up, p_path: path, p_name: f.name, p_size: f.size }); if (ad.error) throw ad.error;
        if (ant) { var rm = await sb.rpc('loan_doc_remove', { p_doc: ant.id }); if (!rm.error && rm.data) await sb.storage.from('loan-docs').remove([rm.data]); }
        X.ctx.route();
      } catch (e) { erro(errKey(e)); }
    }; });
    X.view.querySelectorAll('[data-rm]').forEach(function (b) { b.onclick = async function () { b.disabled = true; var r = await sb.rpc('loan_doc_remove', { p_doc: b.dataset.rm }); if (r.error) return erro(errKey(r.error)); if (r.data) await sb.storage.from('loan-docs').remove([r.data]); X.ctx.route(); }; });
    $('#ln-f').onsubmit = async function (ev) {
      ev.preventDefault(); var btn = this.querySelector('button[type=submit]'); if (!btn) return;
      try {
        if (step === 1) {
          W.amount = +$('#ln-amount').value; W.product = $('#ln-product').value; W.purpose = $('#ln-purpose').value; W.term = $('#ln-term').value;
          if (!(W.amount >= 1000 && W.amount <= 10000000)) { $('#ln-amount').focus(); return erro('e_amount'); }
          if (!W.purpose) { $('#ln-purpose').focus(); return erro('e_purpose'); }
          if (W.id) { btn.disabled = true; await salva(); }
          return ir(2);
        }
        if (step === 2) { if (!W.company) return erro('e_confirm'); W.confirmed = !!($('#ln-conf') && $('#ln-conf').checked); if (!W.confirmed) return erro('e_confirm'); btn.disabled = true; await salva(); return ir(3); }
        if (step === 3) {
          W.owner = { name: $('#ln-oname').value.trim(), title: $('#ln-otitle').value.trim(), ownership_pct: $('#ln-opct').value.trim(), email: $('#ln-oemail').value.trim(), phone: $('#ln-ophone').value.trim() };
          if (!W.owner.name || !W.owner.phone) return erro('e_owner'); if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(W.owner.email)) { $('#ln-oemail').focus(); return erro('e_email'); }
          btn.disabled = true; await salva(); return ir(4);
        }
        if (step === 4) { if (nDocs < 4) return erro('e_docs'); return ir(5); }
        if (!$('#ln-consent').checked) return erro('e_consent');
        btn.disabled = true; var r = await sb.rpc('loan_submit', { p_app: W.id, p_consent: true }); if (r.error) throw r.error;
        W = null; X.view.innerHTML = '<div class="ln-root"><div class="portal-card ln-done"><h1>' + esc(t('sent_t')) + '</h1><p>' + esc(t('sent_d')) + '</p><a class="btn btn--navy" href="#/financiamento?p=pedidos">' + esc(t('mine')) + '</a></div>' + avisos(t, esc) + '</div>';
      } catch (e) { btn.disabled = false; erro(errKey(e)); }
    };
  }

  /* ---------- meus pedidos ---------- */
  function pedidos(X) {
    var t = X.t, esc = X.esc, cos = X.S.companies || [], nome = function (id) { var c = cos.find(function (x) { return x.id === id; }); return c ? c.legal_name : ''; };
    var porPag = window.innerHeight < 760 ? 3 : 4, grupos = []; for (var i = 0; i < X.apps.length; i += porPag) grupos.push(X.apps.slice(i, i + porPag));
    X.view.innerHTML = '<div class="ln-root"><div class="ln-top ln-top--row"><h1>' + esc(t('mine')) + '</h1><div class="portal-btn-row"><a class="btn btn--ghost btn--sm" href="#/financiamento">' + esc(t('back')) + '</a><button class="btn btn--navy btn--sm" type="button" id="ln-new">' + esc(t('apply')) + '</button></div></div>' +
      '<div class="portal-alert" id="ln-m" role="alert"></div>' + (X.apps.length ? '<div class="ln-pages" id="ln-pages">' + grupos.map(function (g) { return '<ul class="ln-list">' + g.map(function (a) {
        var pode = ['draft', 'submitted', 'in_review', 'sent', 'offers', 'accepted'].indexOf(a.status) > -1;
        return '<li class="portal-card"><div><strong>' + esc(nome(a.company_id)) + '</strong><span>' + esc(a.amount_cents ? money(a.amount_cents, X.loc) : t('m_any')) + (a.purpose ? ' · ' + esc(t('u_' + a.purpose)) : '') + ' · ' + esc(X.ctx.fmtDate(a.submitted_at || a.created_at)) + '</span></div>' +
          '<span class="pill' + (a.status === 'funded' || a.status === 'offers' ? ' pill--done' : '') + '">' + esc(t('st_' + a.status)) + '</span><div class="portal-btn-row">' +
          (a.status === 'draft' ? '<a class="btn btn--navy btn--xs" href="#/financiamento?p=apply&id=' + a.id + '">' + esc(t('m_continue')) + '</a>' : '') +
          (['offers', 'accepted', 'sent', 'funded'].indexOf(a.status) > -1 ? '<a class="btn btn--navy btn--xs" href="#/financiamento?p=ofertas&id=' + a.id + '">' + esc(t('m_offers')) + '</a>' : '') +
          (pode ? '<button class="btn btn--ghost btn--xs" type="button" data-wd="' + a.id + '">' + esc(t(a.status === 'draft' ? 'm_delete' : 'm_withdraw')) + '</button>' : '') + '</div></li>'; }).join('') + '</ul>'; }).join('') + '</div>' + setas(t, 'ln-nav')
      : '<div class="empty-state"><p>' + esc(t('m_none')) + '</p></div>') + avisos(t, esc) + '</div>';
    if (X.apps.length) paginas(X.view.querySelector('#ln-pages'), X.view.querySelector('#ln-nav'), 0);
    X.view.querySelector('#ln-new').onclick = function () { var d = X.apps.find(function (a) { return a.status === 'draft'; }); W = null; go('p=apply' + (d ? '&id=' + d.id : '')); };
    X.view.querySelectorAll('[data-wd]').forEach(function (b) { b.onclick = function () {
      var o = X.ctx.openOverlay('<div class="ln-ask"><p>' + esc(t('m_ask')) + '</p><div class="portal-btn-row"><button class="btn btn--navy" type="button" data-y>' + esc(t('m_yes')) + '</button><button class="btn btn--ghost" type="button" data-n>' + esc(t('m_no')) + '</button></div></div>', true);
      o.querySelector('[data-n]').onclick = function () { X.ctx.closeOverlay(); };
      o.querySelector('[data-y]').onclick = async function () {
        this.disabled = true; var docs = await X.sb.from('loan_documents').select('path').eq('application_id', b.dataset.wd), r = await X.sb.rpc('loan_withdraw', { p_app: b.dataset.wd });
        X.ctx.closeOverlay(); if (r.error) return X.ctx.msg(X.view.querySelector('#ln-m'), t(errKey(r.error)), 'error');
        if (r.data === 'deleted' && docs.data && docs.data.length) await X.sb.storage.from('loan-docs').remove(docs.data.map(function (d) { return d.path; })).catch(function () {});
        W = null; X.ctx.route();
      };
    }; });
  }

  /* ---------- comparar ofertas ---------- */
  async function ofertas(X) {
    var t = X.t, esc = X.esc, id = X.ctx.param('id'), r = await X.sb.rpc('loan_my_offers', { p_app: id }), of = r.data || [];
    var porPag = window.innerWidth < 1280 ? 2 : 3, grupos = []; for (var i = 0; i < of.length; i += porPag) grupos.push(of.slice(i, i + porPag));
    var lin = function (k, v) { return v ? '<div><dt>' + esc(t(k)) + '</dt><dd>' + esc(v) + '</dd></div>' : ''; };
    X.view.innerHTML = '<div class="ln-root"><div class="ln-top ln-top--row"><div><h1>' + esc(t('of_title')) + '</h1><p class="portal-muted">' + esc(t('of_lead')) + '</p></div><a class="btn btn--ghost btn--sm" href="#/financiamento?p=pedidos">' + esc(t('back')) + '</a></div><div class="portal-alert" id="ln-m" role="alert"></div>' +
      (of.length ? '<div class="ln-pages" id="ln-pages">' + grupos.map(function (g) { return '<div class="ln-offers" style="--n:' + porPag + '">' + g.map(function (o) {
        return '<article class="portal-card ln-offer' + (o.status === 'chosen' ? ' is-chosen' : '') + '"><h2 class="portal-h2">' + esc(o.lender) + '</h2><p class="ln-offer__p">' + esc(o.product ? t('p_' + o.product) : '') + '</p><p class="ln-offer__v">' + esc(money(o.amount_cents, X.loc)) + '</p><dl class="ln-req ln-req--of">' +
          lin('of_cost', o.total_cost_cents != null ? money(o.total_cost_cents, X.loc) : '') + lin('of_factor', o.factor_rate != null ? String(+o.factor_rate) : '') + lin('of_rate', o.rate_pct != null ? (+o.rate_pct) + '%' : '') + lin('of_term', o.term_months ? t('months', { n: o.term_months }) : '') +
          lin('of_freq', o.payment_frequency ? t('fr_' + o.payment_frequency) : '') + lin('of_pay', o.payment_cents != null ? money(o.payment_cents, X.loc) : '') + lin('of_exp', o.expires_on ? X.ctx.fmtDate(o.expires_on) : '') + '</dl>' + (o.notes ? '<p class="ln-small">' + esc(o.notes) + '</p>' : '') +
          (o.status === 'chosen' ? '<span class="pill pill--done">' + esc(t('of_chosen')) + '</span>' : o.status === 'offered' && !of.some(function (x) { return x.status === 'chosen'; }) ? '<button class="btn btn--navy btn--sm" type="button" data-ch="' + o.id + '" data-l="' + esc(o.lender) + '">' + esc(t('of_choose')) + '</button>' : '') + '</article>'; }).join('') + '</div>'; }).join('') + '</div>' + setas(t, 'ln-nav') + '<p class="portal-muted ln-small ln-center">' + esc(t('of_note')) + '</p>'
      : '<div class="empty-state"><p>' + esc(t('of_none')) + '</p></div>') + avisos(t, esc) + '</div>';
    if (of.length) paginas(X.view.querySelector('#ln-pages'), X.view.querySelector('#ln-nav'), 0);
    X.view.querySelectorAll('[data-ch]').forEach(function (b) { b.onclick = function () {
      var o = X.ctx.openOverlay('<div class="ln-ask"><p>' + esc(t('of_ask', { l: b.dataset.l })) + '</p><div class="portal-btn-row"><button class="btn btn--navy" type="button" data-y>' + esc(t('of_choose')) + '</button><button class="btn btn--ghost" type="button" data-n>' + esc(t('m_no')) + '</button></div></div>', true);
      o.querySelector('[data-n]').onclick = function () { X.ctx.closeOverlay(); };
      o.querySelector('[data-y]').onclick = async function () { this.disabled = true; var rr = await X.sb.rpc('loan_offer_choose', { p_offer: b.dataset.ch }); X.ctx.closeOverlay(); if (rr.error) return X.ctx.msg(X.view.querySelector('#ln-m'), t(errKey(rr.error)), 'error'); X.ctx.route(); };
    }; });
  }

  window.ELoans = { clientView: clientView, label: function (L) { return (T[L] || T.en).nav; }, text: function (L) { return tr(L); }, _periods: periods, _stateOpen: stateOpen };
})();
