/* Confirmation page: where the contact form and the booking page send the visitor after a successful submit.
   Google Ads counts a lead when this page loads. Nothing personal goes in the address: booking details come from sessionStorage. */
(function () {
  'use strict';
  var D = {
    en: { docTitle: 'Thank you | Endeavor Business Hub', skip: 'Skip to content',
      cTitle: 'Thank you', cText: 'Your request has been received, and our team will contact you shortly.',
      bTitle: 'You\'re booked', sched: 'Schedule a call', back: 'Back to site', addCal: 'Add to calendar (.ics)', gcal: 'Google Calendar',
      help: 'Questions? Write to support@endeavorbiz.com or call +1 (407) 436-9567.' },
    pt: { docTitle: 'Obrigado | Endeavor Business Hub', skip: 'Pular para o conteúdo',
      cTitle: 'Obrigado', cText: 'Recebemos sua solicitação e nossa equipe entrará em contato em breve.',
      bTitle: 'Agendamento confirmado', sched: 'Agendar uma conversa', back: 'Voltar ao site', addCal: 'Adicionar ao calendário (.ics)', gcal: 'Google Agenda',
      help: 'Dúvidas? Escreva para support@endeavorbiz.com ou ligue para +1 (407) 436-9567.' },
    es: { docTitle: 'Gracias | Endeavor Business Hub', skip: 'Saltar al contenido',
      cTitle: 'Gracias', cText: 'Hemos recibido su solicitud y nuestro equipo se comunicará con usted en breve.',
      bTitle: 'Cita confirmada', sched: 'Agendar una llamada', back: 'Volver al sitio', addCal: 'Agregar al calendario (.ics)', gcal: 'Google Calendar',
      help: '¿Dudas? Escriba a support@endeavorbiz.com o llame al +1 (407) 436-9567.' }
  };
  var t = EP.init(D);
  function $(id) { return document.getElementById(id); }
  var KEY = 'endeavor-booked', b = null;
  if (/[?&]t=agenda\b/.test(location.search)) {
    try { b = JSON.parse(sessionStorage.getItem(KEY)); sessionStorage.removeItem(KEY); } catch (e) { b = null; }
    $('th-title').textContent = t('bTitle');
    $('th-sched').hidden = true;
    if (b && b.text) $('th-text').textContent = b.text; else $('th-text').hidden = true;
  }
  if (b && b.start && b.end) {
    if (b.when) { $('th-when').textContent = b.when; $('th-when').hidden = false; }
    if (b.note) { $('th-note').textContent = b.note; $('th-note').hidden = false; }
    var title = String(b.title || ''), details = String(b.details || '');
    var d = function (iso) { return new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, ''); };
    var g = $('th-gcal'), i = $('th-ics');
    g.href = 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent(title) + '&dates=' + d(b.start) + '/' + d(b.end) + '&details=' + encodeURIComponent(details);
    g.hidden = false; i.hidden = false;
    i.onclick = function () {
      var ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Endeavor Business Hub//Scheduling//EN', 'METHOD:PUBLISH', 'BEGIN:VEVENT',
        'UID:' + new Date(b.start).getTime() + '-' + Math.random().toString(36).slice(2) + '@endeavorbiz.com', 'DTSTAMP:' + d(new Date().toISOString()), 'DTSTART:' + d(b.start), 'DTEND:' + d(b.end),
        'SUMMARY:' + title, 'DESCRIPTION:' + details.replace(/\n/g, '\\n'), 'ORGANIZER;CN=Endeavor Business Hub:mailto:support@endeavorbiz.com',
        'BEGIN:VALARM', 'TRIGGER:-PT30M', 'ACTION:DISPLAY', 'DESCRIPTION:' + title, 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
      var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' })); a.download = 'endeavor-call.ics';
      document.body.appendChild(a); a.click(); setTimeout(function () { a.remove(); }, 300);
    };
  }
})();
