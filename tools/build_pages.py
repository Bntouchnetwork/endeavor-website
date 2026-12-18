#!/usr/bin/env python3
"""Gera as páginas de produto do site (formation.html, tax.html...) a partir do index.html.

Cada página reaproveita o cabeçalho, o rodapé e a seção correspondente da home (assim as traduções já existentes valem),
e acrescenta um topo próprio, os cartões "Em detalhe", os 4 passos e as perguntas frequentes.
Os textos novos ficam aqui, nos três idiomas (inglês, português, espanhol), e vão para pages-i18n.js.

Uso (na raiz do site):  python3 tools/build_pages.py
Rodar de novo sempre que o cabeçalho, o rodapé ou uma dessas seções mudar no index.html.
Regra dos textos: nada de preço, prazo ou promessa que a home não faça; avisos legais da home são mantidos.
"""
import json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
V = '20270265'
TAG = 'GTM-W3PZFXG2'
ARW = ' <svg class="icon" aria-hidden="true"><use href="#i-arrow"/></svg>'

# ---------- textos de uso geral: (en, pt, es) ----------
UI = [
    ('Learn more', 'Saiba mais', 'Más información'),
    ('In detail', 'Em detalhe', 'En detalle'),
    ('Frequently asked questions', 'Perguntas frequentes', 'Preguntas frecuentes'),
    ('Talk to us', 'Fale com a gente', 'Hable con nosotros'),
    ('See packages and prices', 'Ver pacotes e preços', 'Ver paquetes y precios'),
    ('You are here:', 'Você está em:', 'Usted está en:'),
]

# ---------- página de destino dos anúncios (us-expansion) ----------
# Os anúncios do Google levam a esta página. O Google Ads restringe anúncios de pedido de EIN e ITIN ("Government documents and services"),
# então aqui não oferecemos esses pedidos: eles continuam na home, em formation e em tax. (texto da home, en, pt, es)
ADS_SWAP = [
    ('<span class="journey__label">EIN</span>', 'Documentation', 'Documentação', 'Documentación'),
    ('An LLC or corporation can be set up remotely and owned by foreigners, with an EIN, a registered agent and an Operating Agreement.',
     'An LLC or corporation can be set up remotely and owned by foreigners, with a registered agent and an Operating Agreement.',
     'Uma LLC ou corporation pode ser aberta a distância e pertencer a estrangeiros, com Registered Agent e Operating Agreement.',
     'Una LLC o corporación puede constituirse a distancia y pertenecer a extranjeros, con agente registrado y Operating Agreement.'),
    ('U.S. company formation, EIN, registered agent and Operating Agreement',
     'U.S. company formation, registered agent and Operating Agreement',
     'Abertura da empresa nos EUA, Registered Agent e Operating Agreement',
     'Constitución de la empresa en EE. UU., agente registrado y Operating Agreement'),
    ('We coordinate filings, EIN, registered agent, banking, compliance and every other solution.',
     'We coordinate filings, registered agent, banking, compliance and every other solution.',
     'Coordenamos filings, registered agent, conta bancária, compliance e todas as demais soluções.',
     'Coordinamos trámites, agente registrado, banca, cumplimiento y todas las demás soluciones.'),
]

# ---------- as nove páginas ----------
# sections: ids das seções da home que entram inteiras; details: cartões (título, texto); faq: (pergunta, resposta); how: mostra os 4 passos da home
PAGES = [
    dict(key='formation', file='formation.html', assist='Start a U.S. Company', sections=['formation'], how=True, packages=True,
         name=('Start a Business', 'Abrir Empresa', 'Abrir Empresa'),
         title=('Open a U.S. Company (LLC or Corporation) | Endeavor Business Hub', 'Abrir empresa nos Estados Unidos (LLC ou Corporation) | Endeavor Business Hub', 'Abrir una empresa en Estados Unidos (LLC o Corporation) | Endeavor Business Hub'),
         desc=('Open an LLC or corporation in the United States with EIN and registered agent, coordinated by one team in Orlando, in English, Portuguese and Spanish.',
               'Abra uma LLC ou corporation nos Estados Unidos, com EIN e registered agent, com uma equipe em Orlando que atende em português, inglês e espanhol.',
               'Abra una LLC o corporation en Estados Unidos, con EIN y agente registrado, con un equipo en Orlando que atiende en español, portugués e inglés.'),
         h1=('Open your company in the United States', 'Abra a sua empresa nos Estados Unidos', 'Abra su empresa en Estados Unidos'),
         lead=('LLC or corporation, EIN and registered agent, coordinated by one team in Orlando, in English, Portuguese and Spanish.',
               'LLC ou corporation, EIN e registered agent, coordenados por uma só equipe em Orlando, em português, inglês e espanhol.',
               'LLC o corporation, EIN y agente registrado, coordinados por un solo equipo en Orlando, en español, portugués e inglés.'),
         details=[
             (('LLC or corporation', 'LLC ou corporation', 'LLC o corporation'),
              ('We explain how each type of entity works, so you can choose with your attorney and tax advisor the one that fits your plan. Then we prepare and file the formation documents with the state.',
               'Explicamos como cada tipo de empresa funciona, para você escolher com o seu advogado e o seu contador o que combina com o seu plano. Depois preparamos e registramos os documentos de abertura no estado.',
               'Explicamos cómo funciona cada tipo de empresa, para que elija con su abogado y su asesor fiscal el que se ajusta a su plan. Después preparamos y presentamos los documentos de constitución ante el estado.')),
             (('EIN', 'EIN', 'EIN'),
              ("We assist with the application for the company's federal tax ID with the IRS, including for owners who do not have a U.S. Social Security number.",
               'Ajudamos no pedido do número fiscal federal da empresa junto ao IRS, inclusive para donos que não têm Social Security dos Estados Unidos.',
               'Ayudamos con la solicitud del número fiscal federal de la empresa ante el IRS, incluso para dueños que no tienen Social Security de Estados Unidos.')),
             (('Registered agent and address', 'Registered agent e endereço', 'Agente registrado y dirección'),
              ('Every company needs a registered agent in its state. Endeavor serves as registered agent in Florida and coordinates a business address when you need one.',
               'Toda empresa precisa de um registered agent no estado onde foi aberta. A Endeavor atua como registered agent na Flórida e coordena um endereço comercial quando você precisa.',
               'Toda empresa necesita un agente registrado en su estado. Endeavor actúa como agente registrado en Florida y coordina una dirección comercial cuando usted la necesita.')),
             (('Operating Agreement', 'Operating Agreement', 'Operating Agreement'),
              ('The document that sets the rules between the members is prepared by independent partner attorneys, under their own engagement with you.',
               'O documento que define as regras entre os sócios é preparado por advogados parceiros independentes, contratados diretamente por você.',
               'El documento que define las reglas entre los socios lo preparan abogados aliados independientes, contratados directamente por usted.')),
         ],
         faq=[
             (('Can someone who does not live in the United States open a company?', 'Quem não mora nos Estados Unidos pode abrir empresa?', '¿Puede abrir una empresa alguien que no vive en Estados Unidos?'),
              ('Yes. A U.S. LLC or corporation can be owned by foreign nationals, and the process can be done remotely. Owning a company does not, by itself, give the right to live or work in the United States; immigration matters are referred to licensed immigration attorneys.',
               'Pode. Uma LLC ou corporation americana pode ter donos estrangeiros, e o processo pode ser feito à distância. Ter uma empresa não dá, por si só, o direito de morar ou trabalhar nos Estados Unidos; assuntos de imigração são encaminhados a advogados de imigração licenciados.',
               'Sí. Una LLC o corporation de Estados Unidos puede tener dueños extranjeros, y el proceso puede hacerse a distancia. Tener una empresa no da, por sí solo, el derecho de vivir o trabajar en Estados Unidos; los temas migratorios se remiten a abogados de inmigración con licencia.')),
             (('Do I need to travel to the United States?', 'Preciso viajar para os Estados Unidos?', '¿Necesito viajar a Estados Unidos?'),
              ("Not to form the company. The formation documents and the EIN application are handled remotely. Opening a bank account depends on each bank's own rules.",
               'Para abrir a empresa, não. Os documentos de abertura e o pedido do EIN são feitos à distância. A abertura de conta bancária depende das regras de cada banco.',
               'Para constituir la empresa, no. Los documentos de constitución y la solicitud del EIN se hacen a distancia. La apertura de una cuenta bancaria depende de las reglas de cada banco.')),
             (('What happens after the company is open?', 'O que acontece depois que a empresa é aberta?', '¿Qué pasa después de abrir la empresa?'),
              ('The company has ongoing obligations, such as the state annual report and tax filings. Endeavor keeps the calendar and coordinates each step with the right licensed professional.',
               'A empresa tem obrigações contínuas, como o relatório anual do estado e as declarações de impostos. A Endeavor acompanha o calendário e coordena cada etapa com o profissional licenciado certo.',
               'La empresa tiene obligaciones continuas, como el informe anual del estado y las declaraciones de impuestos. Endeavor lleva el calendario y coordina cada paso con el profesional con licencia adecuado.')),
             (('Is Endeavor a law firm or an accounting firm?', 'A Endeavor é um escritório de advocacia ou de contabilidade?', '¿Endeavor es un despacho de abogados o de contadores?'),
              ('No. Endeavor coordinates the process. Legal documents and tax returns are prepared by independent licensed professionals.',
               'Não. A Endeavor coordena o processo. Documentos jurídicos e declarações de impostos são preparados por profissionais licenciados independentes.',
               'No. Endeavor coordina el proceso. Los documentos legales y las declaraciones de impuestos los preparan profesionales independientes con licencia.')),
         ]),
    dict(key='registered-agent', file='registered-agent.html', assist='Registered Agent', sections=['registered-agent'], how=False,
         name=('Registered Agent', 'Registered Agent', 'Agente Registrado'),
         title=('Florida Registered Agent in Orlando | Endeavor Business Hub', 'Registered Agent na Flórida, em Orlando | Endeavor Business Hub', 'Agente Registrado en Florida, en Orlando | Endeavor Business Hub'),
         desc=('Registered agent service at our Orlando office, and in other states through partner agents. Official correspondence and compliance notices never go unseen.',
               'Serviço de registered agent no nosso escritório em Orlando, e em outros estados por agentes parceiros. Correspondência oficial e avisos de compliance nunca passam despercebidos.',
               'Servicio de agente registrado en nuestra oficina de Orlando, y en otros estados mediante agentes aliados. La correspondencia oficial y los avisos de cumplimiento nunca pasan desapercibidos.'),
         h1=('Registered agent in Florida, with an office in Orlando', 'Registered agent na Flórida, com escritório em Orlando', 'Agente registrado en Florida, con oficina en Orlando'),
         lead=('Official correspondence and compliance notices are received at our office and passed on to you, so nothing goes unseen.',
               'A correspondência oficial e os avisos de compliance chegam ao nosso escritório e são repassados a você, para nada passar despercebido.',
               'La correspondencia oficial y los avisos de cumplimiento llegan a nuestra oficina y se le transmiten, para que nada pase desapercibido.'),
         details=[
             (('What a registered agent does', 'O que faz um registered agent', 'Qué hace un agente registrado'),
              ("It is the company's official contact with the state: the person or business that receives legal and government notices at a physical address during business hours.",
               'É o contato oficial da empresa com o estado: a pessoa ou empresa que recebe avisos legais e do governo em um endereço físico, em horário comercial.',
               'Es el contacto oficial de la empresa con el estado: la persona o empresa que recibe avisos legales y del gobierno en una dirección física, en horario comercial.')),
             (('Florida office', 'Escritório na Flórida', 'Oficina en Florida'),
              ('Endeavor serves as registered agent at 111 North Orange Avenue, Suite 800, Orlando, FL 32801.',
               'A Endeavor atua como registered agent em 111 North Orange Avenue, Suite 800, Orlando, FL 32801.',
               'Endeavor actúa como agente registrado en 111 North Orange Avenue, Suite 800, Orlando, FL 32801.')),
             (('Other states', 'Outros estados', 'Otros estados'),
              ('For companies registered outside Florida, the service is provided through partner agents, coordinated by Endeavor.',
               'Para empresas registradas fora da Flórida, o serviço é prestado por agentes parceiros, com a coordenação da Endeavor.',
               'Para empresas registradas fuera de Florida, el servicio lo prestan agentes aliados, con la coordinación de Endeavor.')),
             (('Business address with mail service', 'Endereço comercial com correspondência', 'Dirección comercial con correspondencia'),
              ("A business address for the company's correspondence can be hired separately.",
               'Um endereço comercial para a correspondência da empresa pode ser contratado à parte.',
               'Una dirección comercial para la correspondencia de la empresa puede contratarse por separado.')),
         ],
         faq=[
             (('Is a registered agent required?', 'O registered agent é obrigatório?', '¿El agente registrado es obligatorio?'),
              ('Yes. States require LLCs and corporations to keep a registered agent with a physical address in the state where the company is registered.',
               'É. Os estados exigem que LLCs e corporations mantenham um registered agent com endereço físico no estado onde a empresa está registrada.',
               'Sí. Los estados exigen que las LLC y las corporations mantengan un agente registrado con dirección física en el estado donde la empresa está registrada.')),
             (("Can I move my company's registered agent to Endeavor?", 'Posso trocar o registered agent da minha empresa para a Endeavor?', '¿Puedo cambiar el agente registrado de mi empresa a Endeavor?'),
              ('Yes. The change is filed with the state, and we coordinate the filing with you.',
               'Pode. A troca é registrada no estado, e nós coordenamos o registro com você.',
               'Sí. El cambio se presenta ante el estado, y nosotros coordinamos el trámite con usted.')),
             (('What happens when a notice arrives?', 'O que acontece quando chega um aviso?', '¿Qué pasa cuando llega un aviso?'),
              ('We receive it at our office and let you know, so you can act within the deadline.',
               'Recebemos no nosso escritório e avisamos você, para dar tempo de agir dentro do prazo.',
               'Lo recibimos en nuestra oficina y le avisamos, para que pueda actuar dentro del plazo.')),
         ]),
    dict(key='us-expansion', file='us-expansion.html', assist='Expand My Business to the U.S.', sections=['brazil-usa', 'expansion'], how=True, swap=ADS_SWAP,
         name=('U.S. Expansion', 'Expansão para os EUA', 'Expansión a EE. UU.'),
         title=('From Brazil to the United States: U.S. Expansion | Endeavor Business Hub', 'Do Brasil para os Estados Unidos: expansão internacional | Endeavor Business Hub', 'De Brasil a Estados Unidos: expansión internacional | Endeavor Business Hub'),
         desc=('Strategy, company formation, registered agent, banking, tax and compliance for companies entering the U.S. market, coordinated by one team.',
               'Estratégia, abertura de empresa, registered agent, banco, impostos e compliance para empresas que entram no mercado americano, com uma só equipe.',
               'Estrategia, constitución de empresa, agente registrado, banca, impuestos y cumplimiento para empresas que entran al mercado estadounidense, con un solo equipo.'),
         h1=('Take your business from Brazil to the United States', 'Leve a sua empresa do Brasil para os Estados Unidos', 'Lleve su empresa de Brasil a Estados Unidos'),
         lead=('Strategy, company formation, registered agent, banking, tax and compliance, coordinated by one team from the first step.',
               'Estratégia, abertura de empresa, registered agent, banco, impostos e compliance, coordenados por uma só equipe desde o primeiro passo.',
               'Estrategia, constitución de empresa, agente registrado, banca, impuestos y cumplimiento, coordinados por un solo equipo desde el primer paso.'),
         details=[
             (('A plan before the paperwork', 'Um plano antes da papelada', 'Un plan antes del papeleo'),
              ('We start from your goals: selling to U.S. customers, opening a branch, investing or organizing assets. The structure follows the plan.',
               'Começamos pelos seus objetivos: vender para clientes americanos, abrir uma filial, investir ou organizar patrimônio. A estrutura vem depois do plano.',
               'Empezamos por sus objetivos: vender a clientes de Estados Unidos, abrir una filial, invertir u organizar su patrimonio. La estructura sigue al plan.')),
             (('One team, every step', 'Uma equipe, todas as etapas', 'Un equipo, todos los pasos'),
              ('Formation, registered agent, banking introductions, tax and compliance are coordinated in one relationship, with licensed professionals where the law requires them.',
               'Abertura, registered agent, apresentação a bancos, impostos e compliance são coordenados em um só relacionamento, com profissionais licenciados onde a lei exige.',
               'Constitución, agente registrado, presentación a bancos, impuestos y cumplimiento se coordinan en una sola relación, con profesionales con licencia donde la ley lo exige.')),
             (('In your language', 'No seu idioma', 'En su idioma'),
              ("Service in Portuguese, English and Spanish, from an office in Orlando, close to Brazil's time zone.",
               'Atendimento em português, inglês e espanhol, de um escritório em Orlando, perto do fuso horário do Brasil.',
               'Atención en español, portugués e inglés, desde una oficina en Orlando, cerca del huso horario de Brasil.')),
         ],
         faq=[
             (('Do I need a visa to own a U.S. company?', 'Preciso de visto para ter uma empresa nos Estados Unidos?', '¿Necesito una visa para tener una empresa en Estados Unidos?'),
              ('No visa is needed to own a company. Living or working in the United States is a separate matter; we do not provide immigration or visa advice, and refer those questions to licensed immigration attorneys.',
               'Para ser dono de uma empresa, não é preciso visto. Morar ou trabalhar nos Estados Unidos é outro assunto; não damos orientação de imigração nem de visto, e encaminhamos essas questões a advogados de imigração licenciados.',
               'Para ser dueño de una empresa no se necesita visa. Vivir o trabajar en Estados Unidos es otro asunto; no damos asesoría migratoria ni de visas, y remitimos esas consultas a abogados de inmigración con licencia.')),
             (('Can my Brazilian company own the U.S. company?', 'A minha empresa brasileira pode ser dona da empresa americana?', '¿Mi empresa brasileña puede ser dueña de la empresa estadounidense?'),
              ('It can be structured that way, or with the owners as individuals. Each option has different tax consequences in both countries, so the choice is made with your attorney and tax advisors.',
               'Dá para estruturar assim, ou com os sócios como pessoas físicas. Cada opção tem consequências tributárias diferentes nos dois países, por isso a escolha é feita com o seu advogado e os seus contadores.',
               'Puede estructurarse así, o con los socios como personas físicas. Cada opción tiene consecuencias fiscales distintas en los dos países, por eso la decisión se toma con su abogado y sus asesores fiscales.')),
             (('Where do I start?', 'Por onde eu começo?', '¿Por dónde empiezo?'),
              ('With a conversation. We learn about your business and your goals, and map the sequence of steps.',
               'Por uma conversa. Conhecemos o seu negócio e os seus objetivos, e traçamos a sequência de etapas.',
               'Por una conversación. Conocemos su negocio y sus objetivos, y trazamos la secuencia de pasos.')),
         ]),
    dict(key='about', file='about.html', assist='', sections=['about', 'why', 'how-it-works'], how=False,
         name=('About', 'Sobre', 'Acerca de'),
         title=('About Endeavor Business Hub | Orlando, FL', 'Sobre a Endeavor Business Hub | Orlando, FL', 'Sobre Endeavor Business Hub | Orlando, FL'),
         desc=('Endeavor Business Hub is a central point of coordination for building and running a business in the United States: one relationship, multiple business solutions.',
               'A Endeavor Business Hub é um ponto central de coordenação para abrir e operar uma empresa nos Estados Unidos: um relacionamento, várias soluções.',
               'Endeavor Business Hub es un punto central de coordinación para abrir y operar una empresa en Estados Unidos: una relación, múltiples soluciones.'),
         h1=('About Endeavor Business Hub', 'Sobre a Endeavor Business Hub', 'Sobre Endeavor Business Hub'),
         lead=('A central point of coordination for building and running a business in the United States.',
               'Um ponto central de coordenação para abrir e operar uma empresa nos Estados Unidos.',
               'Un punto central de coordinación para abrir y operar una empresa en Estados Unidos.'),
         details=[], faq=[]),
    dict(key='business-loan', file='business-loan.html', assist='Business Financing', sections=['financing'], how=False, loan=True,
         name=('Business Loan', 'Business Loan', 'Business Loan'),
         title=('Business Loans Through Partner Lenders | Endeavor Business Hub', 'Empréstimo empresarial com lenders parceiros | Endeavor Business Hub', 'Préstamos empresariales con lenders aliados | Endeavor Business Hub'),
         desc=('One request, sent to partner lenders. Compare the offers side by side. Endeavor is a broker, not a lender, and charges no upfront fee.',
               'Um pedido só, enviado aos lenders parceiros. Compare as ofertas lado a lado. A Endeavor é um broker, não um lender, e não cobra taxa antecipada.',
               'Una sola solicitud, enviada a los lenders aliados. Compare las ofertas lado a lado. Endeavor es un broker, no un lender, y no cobra cargo anticipado.'),
         h1=('Business loans through partner lenders', 'Empréstimo empresarial com lenders parceiros', 'Préstamos empresariales con lenders aliados'),
         lead=('One request, sent to partner lenders. You compare the offers side by side and choose.', '', ''),   # já existe no i18n.js
         details=[],
         faq=[
             (('Does Endeavor lend the money?', 'A Endeavor empresta o dinheiro?', '¿Endeavor presta el dinero?'),
              ('No. Endeavor is a broker: we prepare your request and send it to partner lenders. The lender makes the offer and releases the funds.',
               'Não. A Endeavor é um broker: montamos o seu pedido e enviamos aos lenders parceiros. Quem faz a oferta e libera o dinheiro é o lender.',
               'No. Endeavor es un broker: preparamos su solicitud y la enviamos a los lenders aliados. Quien hace la oferta y entrega el dinero es el lender.')),
             (('How much does it cost to request?', 'Quanto custa pedir?', '¿Cuánto cuesta solicitar?'),
              ('Nothing upfront. Endeavor is paid only when the loan closes. The cost of the financing itself is in each offer.',
               'Nada antecipado. A Endeavor só é paga quando o empréstimo fecha. O custo do financiamento em si vem em cada oferta.',
               'Nada por adelantado. Endeavor solo cobra cuando el préstamo se cierra. El costo del financiamiento viene en cada oferta.')),
             (('Is approval guaranteed?', 'A aprovação é garantida?', '¿La aprobación está garantizada?'),
              ('No. Each lender decides based on its own review. Sending a request does not guarantee an offer.',
               'Não. Cada lender decide pela própria análise. Enviar o pedido não garante uma oferta.',
               'No. Cada lender decide según su propio análisis. Enviar la solicitud no garantiza una oferta.')),
             (('Which states are served?', 'Quais estados são atendidos?', '¿Qué estados se atienden?'),
              ('In this first phase, only companies registered in Florida.', 'Nesta primeira fase, só empresas registradas na Flórida.', 'En esta primera fase, solo empresas registradas en Florida.')),
         ]),
    dict(key='compliance', file='compliance.html', assist='Annual Report / Compliance', sections=['compliance'], how=False,
         name=('Compliance', 'Compliance', 'Cumplimiento'),
         title=('Annual Reports and Business Compliance | Endeavor Business Hub', 'Annual Report e compliance da empresa | Endeavor Business Hub', 'Informe anual y cumplimiento de la empresa | Endeavor Business Hub'),
         desc=('Annual reports, amendments, reinstatements and corporate records handled on time, so your U.S. company stays active and in good standing.',
               'Relatórios anuais, alterações, reativações e registros da empresa em dia, para a sua empresa americana continuar ativa e regular.',
               'Informes anuales, modificaciones, reactivaciones y registros corporativos al día, para que su empresa en Estados Unidos siga activa y en regla.'),
         h1=('Keep your company active and in good standing', 'Mantenha a sua empresa ativa e em situação regular', 'Mantenga su empresa activa y en regla'),
         lead=('Annual reports, changes and corporate records handled on time, so your company is ready for banks, partners and investors.',
               'Relatórios anuais, alterações e registros da empresa em dia, para ela estar pronta para bancos, parceiros e investidores.',
               'Informes anuales, cambios y registros corporativos al día, para que su empresa esté lista para bancos, socios e inversionistas.'),
         details=[
             (('Annual report', 'Relatório anual (annual report)', 'Informe anual (annual report)'),
              ('Most states require a report every year to keep the company active. Missing it can bring late fees and even the administrative dissolution of the company. We track the deadline and file it with you.',
               'A maioria dos estados exige um relatório todo ano para manter a empresa ativa. Perder o prazo pode trazer multa e até a dissolução administrativa da empresa. Acompanhamos o prazo e fazemos o registro com você.',
               'La mayoría de los estados exige un informe cada año para mantener la empresa activa. No presentarlo puede traer recargos e incluso la disolución administrativa de la empresa. Seguimos el plazo y lo presentamos con usted.')),
             (('Changes to the company', 'Alterações na empresa', 'Cambios en la empresa'),
              ('New address, new members or managers, a new name: changes are filed with the state so the public record matches the real company.',
               'Novo endereço, novos sócios ou administradores, novo nome: as alterações são registradas no estado, para o registro público bater com a empresa real.',
               'Nueva dirección, nuevos socios o administradores, nuevo nombre: los cambios se presentan ante el estado para que el registro público coincida con la empresa real.')),
             (('Reinstatement', 'Reativação', 'Reactivación'),
              ('If a company was dissolved for missing a filing, we coordinate the reinstatement with the state.',
               'Se a empresa foi dissolvida por falta de um registro, coordenamos a reativação junto ao estado.',
               'Si la empresa fue disuelta por no presentar un trámite, coordinamos la reactivación ante el estado.')),
             (('Certificates and documents', 'Certidões e documentos', 'Certificados y documentos'),
              ('Certificates of status and copies of filed documents, often requested by banks, partners and investors.',
               'Certidões de situação e cópias dos documentos registrados, muito pedidas por bancos, parceiros e investidores.',
               'Certificados de estatus y copias de los documentos presentados, solicitados a menudo por bancos, socios e inversionistas.')),
         ],
         faq=[
             (('What happens if the annual report is not filed?', 'O que acontece se o relatório anual não for entregue?', '¿Qué pasa si no se presenta el informe anual?'),
              ('States charge late fees and can administratively dissolve the company. A dissolved company may lose its good standing with banks and partners until it is reinstated.',
               'Os estados cobram multa por atraso e podem dissolver a empresa administrativamente. Uma empresa dissolvida pode ficar irregular perante bancos e parceiros até ser reativada.',
               'Los estados cobran recargos por atraso y pueden disolver la empresa administrativamente. Una empresa disuelta puede quedar irregular ante bancos y socios hasta que se reactive.')),
             (("Is the state fee included in Endeavor's price?", 'A taxa do estado está incluída no preço da Endeavor?', '¿La tarifa del estado está incluida en el precio de Endeavor?'),
              ("No. State fees are charged by the state and are not included in Endeavor's service fee.",
               'Não. As taxas do estado são cobradas pelo estado e não estão incluídas no valor do serviço da Endeavor.',
               'No. Las tarifas del estado las cobra el estado y no están incluidas en el precio del servicio de Endeavor.')),
             (('Can Endeavor take over a company that was opened elsewhere?', 'A Endeavor pode cuidar de uma empresa aberta por outro escritório?', '¿Endeavor puede hacerse cargo de una empresa abierta en otro lugar?'),
              ("Yes. We review the company's current situation with the state and organize what is pending.",
               'Pode. Conferimos a situação atual da empresa no estado e organizamos o que está pendente.',
               'Sí. Revisamos la situación actual de la empresa ante el estado y organizamos lo pendiente.')),
         ]),
    dict(key='tax', file='tax.html', assist='EIN / ITIN', sections=['tax'], how=False,
         name=('Tax & Documentation', 'Impostos e Documentação', 'Impuestos y Documentación'),
         title=('EIN, ITIN and Tax Coordination | Endeavor Business Hub', 'EIN, ITIN e coordenação tributária | Endeavor Business Hub', 'EIN, ITIN y coordinación tributaria | Endeavor Business Hub'),
         desc=('EIN and ITIN application assistance and tax coordination with licensed professionals, organized in one place.',
               'Ajuda no pedido de EIN e ITIN e coordenação tributária com profissionais licenciados, tudo organizado em um só lugar.',
               'Ayuda con la solicitud de EIN e ITIN y coordinación tributaria con profesionales con licencia, todo organizado en un solo lugar.'),
         h1=('EIN, ITIN and tax coordination', 'EIN, ITIN e coordenação tributária', 'EIN, ITIN y coordinación tributaria'),
         lead=('Application assistance and tax coordination in one place, with the right licensed professional at each step.',
               'Ajuda nos pedidos e coordenação tributária em um só lugar, com o profissional licenciado certo em cada etapa.',
               'Ayuda con las solicitudes y coordinación tributaria en un solo lugar, con el profesional con licencia adecuado en cada paso.'),
         details=[
             (('EIN for the company', 'EIN da empresa', 'EIN de la empresa'),
              ("The company's federal tax ID, issued by the IRS. We assist with the application, including for owners without a Social Security number.",
               'O número fiscal federal da empresa, emitido pelo IRS. Ajudamos no pedido, inclusive para donos sem Social Security.',
               'El número fiscal federal de la empresa, emitido por el IRS. Ayudamos con la solicitud, incluso para dueños sin Social Security.')),
             (('ITIN for individuals', 'ITIN da pessoa física', 'ITIN de la persona física'),
              ('An individual tax ID for people who need to file with the IRS and are not eligible for a Social Security number. We assist with Form W-7.',
               'Um número fiscal individual para quem precisa declarar ao IRS e não pode ter Social Security. Ajudamos com o Formulário W-7.',
               'Un número fiscal individual para quien debe declarar ante el IRS y no puede obtener un Social Security. Ayudamos con el Formulario W-7.')),
             (('Tax returns', 'Declarações de impostos', 'Declaraciones de impuestos'),
              ('Business and individual returns are prepared by licensed professionals. Endeavor organizes the documents and coordinates the work.',
               'As declarações da empresa e da pessoa física são preparadas por profissionais licenciados. A Endeavor organiza os documentos e coordena o trabalho.',
               'Las declaraciones de la empresa y de la persona física las preparan profesionales con licencia. Endeavor organiza los documentos y coordina el trabajo.')),
             (('IRS forms and deadlines', 'Formulários e prazos do IRS', 'Formularios y plazos del IRS'),
              ('We keep the documents and the calendar organized, so each filing reaches the right professional on time.',
               'Mantemos os documentos e o calendário organizados, para cada declaração chegar ao profissional certo no prazo.',
               'Mantenemos los documentos y el calendario organizados, para que cada trámite llegue a tiempo al profesional adecuado.')),
         ],
         faq=[
             (('Does a foreign-owned company have to file with the IRS even with no income?', 'Empresa de dono estrangeiro precisa declarar ao IRS mesmo sem faturar?', '¿Una empresa de dueño extranjero debe declarar ante el IRS aunque no tenga ingresos?'),
              ('Usually yes. Foreign-owned U.S. companies generally have annual reporting obligations with the IRS, with penalties for missing them. A licensed tax professional confirms what applies to your company.',
               'Normalmente sim. Empresas americanas de donos estrangeiros em geral têm obrigações anuais de informação ao IRS, com multa para quem não cumpre. Um profissional tributário licenciado confirma o que vale para a sua empresa.',
               'Normalmente sí. Las empresas estadounidenses de dueños extranjeros por lo general tienen obligaciones anuales de información ante el IRS, con multas por incumplimiento. Un profesional fiscal con licencia confirma qué aplica a su empresa.')),
             (('How much does the IRS charge for an EIN?', 'Quanto o IRS cobra pelo EIN?', '¿Cuánto cobra el IRS por el EIN?'),
              ('Nothing. EINs are issued free of charge by the IRS; our fee covers preparation and filing assistance.',
               'Nada. O EIN é emitido de graça pelo IRS; o nosso valor cobre a preparação e a ajuda no pedido.',
               'Nada. El IRS emite el EIN sin costo; nuestro honorario cubre la preparación y la ayuda con la solicitud.')),
             (('Does Endeavor represent me before the IRS?', 'A Endeavor me representa perante o IRS?', '¿Endeavor me representa ante el IRS?'),
              ('No. Representation before the IRS is provided only by attorneys, CPAs or enrolled agents. Endeavor is not affiliated with the IRS or any government agency.',
               'Não. A representação perante o IRS é feita só por advogados, CPAs ou enrolled agents. A Endeavor não tem vínculo com o IRS nem com qualquer órgão do governo.',
               'No. La representación ante el IRS la ejercen solo abogados, CPA o enrolled agents. Endeavor no está afiliada al IRS ni a ninguna agencia del gobierno.')),
         ]),
    dict(key='paraguay', file='paraguay.html', assist='Start Operations in Paraguay', sections=['paraguay'], how=True,
         name=('Operations in Paraguay', 'Operações no Paraguai', 'Operaciones en Paraguay'),
         title=('Manufacturing in Paraguay for U.S. Companies | Endeavor Business Hub', 'Operação industrial no Paraguai para empresas dos EUA | Endeavor Business Hub', 'Operación industrial en Paraguay para empresas de EE. UU. | Endeavor Business Hub'),
         desc=('Evaluate, structure and coordinate a manufacturing operation in Paraguay to export to the United States, with Endeavor as your point of coordination.',
               'Avalie, estruture e coordene uma operação industrial no Paraguai para exportar aos Estados Unidos, com a Endeavor como ponto de coordenação.',
               'Evalúe, estructure y coordine una operación industrial en Paraguay para exportar a Estados Unidos, con Endeavor como punto de coordinación.'),
         h1=('Manufacturing operations in Paraguay for U.S. companies', 'Operação industrial no Paraguai para empresas dos EUA', 'Operación industrial en Paraguay para empresas de EE. UU.'),
         lead=('Endeavor helps you evaluate, structure and coordinate the operation.', 'A Endeavor ajuda você a avaliar, estruturar e coordenar a operação.', 'Endeavor le ayuda a evaluar, estructurar y coordinar la operación.'),
         details=[], faq=[]),
    dict(key='real-estate', file='real-estate.html', assist='Real Estate Structure', sections=['real-estate'], how=True,
         name=('Real Estate', 'Imóveis', 'Inmuebles'),
         title=('Companies to Hold U.S. Real Estate | Endeavor Business Hub', 'Estruturas para imóveis nos Estados Unidos | Endeavor Business Hub', 'Estructuras para inmuebles en Estados Unidos | Endeavor Business Hub'),
         desc=('Set up the entities that hold your U.S. property, including for international investors, with the structure chosen together with your attorney and tax advisor.',
               'Abra as empresas que vão ser donas dos seus imóveis nos Estados Unidos, inclusive para investidores estrangeiros, com a estrutura definida junto com o seu advogado e o seu contador.',
               'Constituya las entidades que serán dueñas de sus inmuebles en Estados Unidos, también para inversionistas internacionales, con la estructura definida junto con su abogado y su asesor fiscal.'),
         h1=('Companies to hold your U.S. real estate', 'Estruturas para os seus imóveis nos Estados Unidos', 'Estructuras para sus inmuebles en Estados Unidos'),
         lead=('Company setup for property holdings, with the structure chosen together with your attorney and tax advisor.',
               'Abertura de empresas para ter imóveis, com a estrutura definida junto com o seu advogado e o seu contador.',
               'Constitución de empresas para tener inmuebles, con la estructura definida junto con su abogado y su asesor fiscal.'),
         details=[
             (('Why use a company', 'Por que usar uma empresa', 'Por qué usar una empresa'),
              ('Many investors hold property through an LLC to keep each investment organized and separate from personal assets. Whether it fits your case is a decision for your attorney and tax advisor.',
               'Muitos investidores colocam o imóvel em uma LLC para manter cada investimento organizado e separado do patrimônio pessoal. Se isso serve para o seu caso é uma decisão para o seu advogado e o seu contador.',
               'Muchos inversionistas tienen el inmueble a través de una LLC para mantener cada inversión organizada y separada del patrimonio personal. Si conviene en su caso es una decisión de su abogado y su asesor fiscal.')),
             (('International investors', 'Investidores estrangeiros', 'Inversionistas internacionales'),
              ('Foreign owners can hold U.S. property through a U.S. company. The tax rules are specific, so the structure is defined with licensed professionals before the purchase.',
               'Donos estrangeiros podem ter imóveis nos Estados Unidos por meio de uma empresa americana. As regras de impostos são próprias, por isso a estrutura é definida com profissionais licenciados antes da compra.',
               'Los dueños extranjeros pueden tener inmuebles en Estados Unidos a través de una empresa estadounidense. Las reglas fiscales son específicas, por eso la estructura se define con profesionales con licencia antes de la compra.')),
             (('Coordination', 'Coordenação', 'Coordinación'),
              ('We set up the entity and coordinate with the real estate, legal, tax and financing professionals involved.',
               'Abrimos a empresa e coordenamos com os profissionais de imóveis, jurídico, impostos e financiamento envolvidos.',
               'Constituimos la entidad y coordinamos con los profesionales inmobiliarios, legales, fiscales y de financiamiento involucrados.')),
         ],
         faq=[
             (('Does Endeavor sell or broker real estate?', 'A Endeavor vende ou intermedia imóveis?', '¿Endeavor vende o intermedia inmuebles?'),
              ('No. Endeavor is not a real estate broker. We set up and maintain the companies that hold the property.',
               'Não. A Endeavor não é corretora de imóveis. Abrimos e mantemos as empresas que são donas do imóvel.',
               'No. Endeavor no es una corredora de bienes raíces. Constituimos y mantenemos las empresas dueñas del inmueble.')),
             (('Should the company be opened before the purchase?', 'A empresa deve ser aberta antes da compra?', '¿La empresa debe constituirse antes de la compra?'),
              ('It is usually simpler when the company exists before the contract is signed, but it depends on the case. Your attorney confirms the best sequence.',
               'Costuma ser mais simples quando a empresa já existe antes de assinar o contrato, mas depende do caso. O seu advogado confirma a melhor ordem.',
               'Suele ser más sencillo cuando la empresa ya existe antes de firmar el contrato, pero depende del caso. Su abogado confirma la mejor secuencia.')),
             (('Can Endeavor help with financing?', 'A Endeavor ajuda com o financiamento?', '¿Endeavor ayuda con el financiamiento?'),
              ('We refer clients to licensed lenders, who make all credit decisions.',
               'Indicamos os clientes a lenders licenciados, que tomam todas as decisões de crédito.',
               'Remitimos a los clientes a lenders con licencia, que toman todas las decisiones de crédito.')),
         ]),
    dict(key='contato', file='contato.html', assist='', sections=['contact'], how=False, contact=True,
         name=('Contact', 'Contato', 'Contacto'),
         title=('Contact | Endeavor Business Hub', 'Contato | Endeavor Business Hub', 'Contacto | Endeavor Business Hub'),
         desc=('Talk to Endeavor Business Hub in Orlando, FL. We answer in English, Portuguese and Spanish.',
               'Fale com a Endeavor Business Hub em Orlando, FL. Atendemos em português, inglês e espanhol.',
               'Hable con Endeavor Business Hub en Orlando, FL. Atendemos en español, portugués e inglés.'),
         h1=('Talk to Endeavor', 'Fale com a Endeavor', 'Hable con Endeavor'),
         lead=('Tell us what you need. We answer in English, Portuguese and Spanish.', 'Conte o que você precisa. Atendemos em português, inglês e espanhol.', 'Cuéntenos qué necesita. Atendemos en español, portugués e inglés.'),
         details=[], faq=[]),
]

# título e descrição da Comunidade (a página é escrita à mão; o gerador só encaixa o topo e o rodapé do site nela)
COMMUNITY_META = {
    'en': {'title': 'Community | Endeavor Business Hub', 'description': 'Companies and professionals that are part of the Endeavor Business Hub community.'},
    'pt': {'title': 'Comunidade | Endeavor Business Hub', 'description': 'Empresas e profissionais que fazem parte da comunidade Endeavor Business Hub.'},
    'es': {'title': 'Comunidad | Endeavor Business Hub', 'description': 'Empresas y profesionales que forman parte de la comunidad Endeavor Business Hub.'},
}


def esc(s):
    return s.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')


def main():
    idx = (ROOT / 'index.html').read_text()
    sprite = idx[idx.index('<svg width="0" height="0" class="sr-only"'):idx.index('<a class="skip-link"')]
    header = idx[idx.index('<a class="skip-link"'):idx.index('<main id="main"')]
    tail = idx[idx.index('</main>'):]
    cta = re.search(r'<section class="cta-band".*?</section>', idx, re.S).group(0)
    how = re.search(r'<section class="section" id="how-it-works".*?</section>', idx, re.S).group(0)
    sec = {m.group(1): m.group(0) for m in re.finditer(r'<section class="[^"]*" id="([a-z-]+)"[^>]*>.*?</section>', idx, re.S)}

    def to_home(html, assist):
        """Fora da home, os links para seções passam a apontar para a home (./#services) ou para a página de contato, com endereço limpo."""
        def link(m):
            pre, anchor, post = m.group(1), m.group(2), m.group(3)
            if anchor == 'main':
                return m.group(0)
            a = re.search(r'data-assist="([^"]*)"', pre + post)
            q = a.group(1) if a else (assist if anchor == 'contact' else '')
            rest = re.sub(r'\s*data-assist="[^"]*"', '', pre + post)
            dest = './' if anchor == 'top' else 'contato' if anchor == 'contact' else './#' + anchor
            return '<a%s%s href="%s"' % (rest, ' data-assist-q="%s"' % q if q else '', dest)
        return re.sub(r'<a((?:\s+(?!href=)[\w-]+(?:="[^"]*")?)*)\s+href="#([\w-]+)"((?:\s+[\w-]+(?:="[^"]*")?)*)', link, html)

    def shell_header(key):
        hd = to_home(header, '')
        return hd.replace('data-pg="%s" href="%s"' % (key, key), 'data-pg="%s" href="%s" aria-current="page"' % (key, key))

    strings = list(UI)
    meta = {}
    for p in PAGES:
        en = lambda t: t[0]
        strings += [p['h1'], p['name']] + ([p['lead']] if p['lead'][1] else [])
        for a, b in p['details'] + p['faq']:
            strings += [a, b]
        meta[p['key']] = {l: {'title': p['title'][i], 'description': p['desc'][i]} for i, l in enumerate(('en', 'pt', 'es'))}

        body = []
        # topo da página
        btns = '<a class="btn btn--gold btn--lg js-sched" href="schedule">Schedule a Consultation</a>'
        if p.get('loan'):
            btns = '<a class="btn btn--gold btn--lg" href="client.html#/financiamento">Request financing in the Client Portal%s</a>' % ARW + '\n          <a class="btn btn--outline-light btn--lg js-sched" href="schedule">Schedule a Consultation</a>'
        else:
            if not p.get('contact'):
                btns += '\n          <a class="btn btn--outline-light btn--lg"%s href="contato">Talk to us</a>' % (' data-assist-q="%s"' % p['assist'] if p['assist'] else '')
        if p.get('packages'):
            btns += '\n          <a class="link-arrow link-arrow--light" href="./#services">See packages and prices%s</a>' % ARW
        body.append('''  <section class="hero page-hero" aria-labelledby="page-title">
    <div class="container">
      <nav class="crumbs" aria-label="You are here:"><a href="./">Home</a><span aria-hidden="true">/</span><span aria-current="page">%s</span></nav>
      <h1 id="page-title" class="hero__title">%s</h1>
      <p class="hero__lead">%s</p>
      <div class="btn-row">
          %s
      </div>
    </div>
  </section>
''' % (esc(en(p['name'])), esc(en(p['h1'])), esc(en(p['lead'])), btns))
        # seções da home, inteiras
        for sid in p['sections']:
            s = sec[sid]
            s = re.sub(r'<span class="eyebrow__num">\d+</span>\s*', '', s)                      # sem o número da seção
            s = re.sub(r'\s*<a class="link-arrow link-more[^>]*>Learn more.*?</a>', '', s, flags=re.S)   # sem o "Saiba mais" (já estamos na página)
            s = re.sub(r'<p>\s*</p>\s*', '', s)
            if p.get('loan'):
                s = s.replace('<div class="loan-site" id="loan-site" hidden>', '<div class="loan-site" id="loan-site">')
            body.append('  ' + to_home(s, p['assist']) + '\n')
        if p['details']:
            body.append('''  <section class="section section--tint" aria-labelledby="detail-title">
    <div class="container">
      <header class="section-head reveal"><h2 id="detail-title">In detail</h2></header>
      <ul class="cards page-cards" role="list">
%s
      </ul>
    </div>
  </section>
''' % '\n'.join('        <li class="card reveal"><h3>%s</h3><p>%s</p></li>' % (esc(en(a)), esc(en(b))) for a, b in p['details']))
        if p['how']:
            body.append('  ' + how.replace(' id="how-it-works"', '').replace('id="how-title"', 'id="how-title"') + '\n')
        if p['faq']:
            body.append('''  <section class="section" aria-labelledby="faq-title">
    <div class="container page-faq">
      <header class="section-head reveal"><h2 id="faq-title">Frequently asked questions</h2></header>
%s
    </div>
  </section>
''' % '\n'.join('      <details class="page-faq__q reveal"><summary>%s</summary><p>%s</p></details>' % (esc(en(a)), esc(en(b))) for a, b in p['faq']))
        if not p.get('contact'):
            body.append('  ' + to_home(cta.replace('Start Your Business', 'Talk to us'), p['assist']) + '\n')

        corpo = '\n'.join(body)
        for velho, en_, pt_, es_ in p.get('swap', []):
            if velho not in corpo:
                sys.exit('Texto da home mudou, ajuste ADS_SWAP: ' + velho)
            corpo = corpo.replace(velho, velho.replace('>EIN<', '>%s<' % en_) if velho.startswith('<') else en_)
            strings.append((en_, pt_, es_))
        if p.get('swap') and re.search(r'\b(EIN|ITIN)\b', corpo + ' '.join(p['desc'] + p['title'])):
            sys.exit('A página dos anúncios (%s) voltou a citar EIN ou ITIN' % p['file'])

        hd = shell_header(p['key'])
        tl = to_home(tail, '')
        url = 'https://endeavorbiz.com/' + p['key']
        page = '''<!doctype html>
<html lang="en">
<head>
  <!-- Página gerada por tools/build_pages.py a partir do index.html. Não editar à mão: mude o gerador ou a home e rode de novo. -->
  <!-- Google tag (Google Ads) -->
  <script async src="https://www.googletagmanager.com/gtm.js?id=%(tag)s"></script>
  <script>
    window.dataLayer = window.dataLayer || [];
    function gtag(){dataLayer.push(arguments);}
    gtag('js', new Date());
    dataLayer.push({ 'gtm.start': new Date().getTime(), event: 'gtm.js' });
  </script>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>%(title)s</title>
  <meta name="description" content="%(desc)s">
  <meta name="theme-color" content="#0B1F3A">%(robots)s
  <link rel="canonical" href="%(url)s">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="Endeavor Business Hub">
  <meta property="og:title" content="%(title)s">
  <meta property="og:description" content="%(desc)s">
  <meta property="og:url" content="%(url)s">
  <meta property="og:locale" content="en_US">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Source+Serif+4:opsz,wght@8..60,500;8..60,600&family=Inter:wght@400;500;600&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="styles.css?v=%(v)s">
</head>
<body id="top" data-page="%(key)s">

%(sprite)s%(header)s<main id="main" tabindex="-1">

%(body)s
%(tail)s''' % dict(tag=TAG, title=esc(en(p['title'])), desc=esc(en(p['desc'])).replace('"', '&quot;'), url=url, v=V, key=p['key'], sprite=sprite, header=hd, body=corpo, tail=tl,
                   robots='\n  <meta name="robots" content="noindex">' if p.get('loan') else '')
        (ROOT / p['file']).write_text(page)

    # Comunidade: mesmo topo e mesmo rodapé do site, encaixados entre as marcas da página
    meta['community'] = COMMUNITY_META
    cm = (ROOT / 'community.html').read_text()
    cm_tail = to_home(tail, '').replace('</main>', '', 1)
    cm_tail = re.sub(r'<script src="(app-config|session-keep)\.js[^>]*></script>\n', '', cm_tail)    # a Comunidade carrega esses dois antes, sem "defer"
    hd = shell_header('community').replace('class="js-community" href="community"', 'class="js-community" href="community" aria-current="page"')
    for nome, novo in (('topo', sprite + hd), ('rodape', cm_tail[:cm_tail.index('</body>')])):
        a, b = '<!-- site:%s:inicio -->' % nome, '<!-- site:%s:fim -->' % nome
        cm = cm[:cm.index(a) + len(a)] + '\n' + novo.strip() + '\n' + cm[cm.index(b):]
    (ROOT / 'community.html').write_text(cm)

    # traduções novas + título e descrição de cada página
    seen, pt, es = set(), {}, {}
    for t in strings:
        if t[0] in seen:
            continue
        seen.add(t[0]); pt[t[0]] = t[1]; es[t[0]] = t[2]
    js = '''/* Endeavor Business Hub — pages-i18n.js (gerado por tools/build_pages.py; não editar à mão)
   Traduções dos textos das páginas de produto e o título/descrição de cada uma. Entra depois do i18n.js. */
(function () {
  var I = window.ENDEAVOR_I18N; if (!I || !I.text) return;
  var T = %s;
  ['pt', 'es'].forEach(function (l) { I.text[l] = I.text[l] || {}; Object.keys(T[l]).forEach(function (k) { if (!(k in I.text[l])) I.text[l][k] = T[l][k]; }); });
  I.pages = %s;
})();
''' % (json.dumps({'pt': pt, 'es': es}, ensure_ascii=False, indent=1), json.dumps(meta, ensure_ascii=False, indent=1))
    (ROOT / 'pages-i18n.js').write_text(js)
    print('páginas:', ', '.join(p['file'] for p in PAGES), '| textos novos:', len(seen))


if __name__ == '__main__':
    sys.exit(main())
