/* =========================================================
   PUBLIC FORMS (contact, enrolment, tutors, newsletter)
   -----------------------------------------------------------
   PaisleyForms.send(kind, fields, mail) -> Promise
     kind    'message' | 'enrolment' | 'tutor' | 'newsletter'
     fields  what functions/form-guard.js saves for that kind
     mail    FormData for the email to the office (and any files);
             posted only after the server has accepted the form
   It rejects with an Error whose message is ready to show the person.
   The server decides what is a robot; nothing here can write to the database.
========================================================= */
(function (g) {
  'use strict';
  var DOOR = 'https://us-central1-paisley-89c77.cloudfunctions.net/sendPublicForm', MAIL = 'https://formsubmit.co/ajax/90d6bea814211aa12823b48e46f127da';
  var began = 0, busy = {};
  ['input', 'keydown', 'pointerdown'].forEach(function (e) { document.addEventListener(e, function (x) { if (!began && x.target.closest && x.target.closest('input,textarea,select')) began = Date.now(); }, true); });

  /* A box people cannot see or reach. Robots fill in every box they find. */
  function trap() {
    document.querySelectorAll('form, .newsletter-box').forEach(function (f) {
      if (f.querySelector('.ps-trap')) return;
      var d = document.createElement('div'); d.className = 'ps-trap'; d.setAttribute('aria-hidden', 'true'); d.style.cssText = 'position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden';
      d.innerHTML = '<label>Leave this empty <input type="text" data-ps-trap tabindex="-1" autocomplete="off"></label>'; f.appendChild(d);
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', trap); else trap();

  function send(kind, fields, mail) {
    if (busy[kind]) return busy[kind];
    var hit = [].some.call(document.querySelectorAll('[data-ps-trap]'), function (i) { return i.value; });
    var p = fetch(DOOR, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ data: { kind: kind, fields: fields, ms: began ? Date.now() - began : 0, website: hit ? 'x' : '' } }) })
      .then(function (r) { return r.json(); }, function () { throw new Error('Network error. Please check your connection and try again.'); })
      .then(function (r) {
        if (r.error) throw new Error(r.error.message && r.error.status !== 'INTERNAL' ? r.error.message : 'Something went wrong. Please try again.');
        var out = r.result || {};
        if (out.held || out.again || !mail) return out;
        /* The form is already saved, so a slow email service never makes the person send it twice. */
        return fetch(MAIL, { method: 'POST', headers: { Accept: 'application/json' }, body: mail }).catch(function () {}).then(function () { return out; });
      });
    busy[kind] = p; var free = function () { delete busy[kind]; }; p.then(free, free);
    return p;
  }

  /* The Subscribe box in the footer of every page. */
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('.footer-newsletter .btn'); if (!b) return;
    e.preventDefault();
    var input = b.closest('.newsletter-box').querySelector('input'), email = input.value.trim(), was = b.innerHTML;
    if (!email || !input.checkValidity()) { input.style.borderColor = '#e74c3c'; input.focus(); setTimeout(function () { input.style.borderColor = ''; }, 2500); return; }
    var mail = new FormData(); mail.append('_subject', '[NEWSLETTER] New Subscription - Paisley Studio'); mail.append('_captcha', 'false'); mail.append('Email', email);
    b.disabled = true; b.textContent = 'Sending';
    send('newsletter', { email: email, source: location.pathname.replace('/', '') || 'Homepage' }, mail).then(function () {
      b.textContent = 'Subscribed'; input.value = ''; setTimeout(function () { b.innerHTML = was; b.disabled = false; }, 3000);
    }, function (x) { b.innerHTML = was; b.disabled = false; alert(x.message); });
  });
  g.PaisleyForms = { send: send };
})(window);
