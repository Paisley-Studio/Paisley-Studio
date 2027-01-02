/* Studio Desk > Messages > Spam: forms held back by functions/form-guard.js.
   The server does every move; this file only shows the list and asks.
   Uses the page's own openModal, closeModal, escapeHtml, nl2br, fmtDate, toDate. */
(function (g) {
  'use strict';
  var rows = [], refused = 0, on = false, KIND = { message: 'Message', enrolment: 'Enrolment', tutor: 'Tutor application', newsletter: 'Newsletter' };
  var $ = function (id) { return document.getElementById(id); }, esc = function (s) { return g.escapeHtml(s == null ? '' : String(s)); };
  function ic(n) { return '<i class="fas ' + n + '" aria-hidden="true"></i>'; }
  function call(d) { return firebase.functions().httpsCallable('formSpamAdmin')(d).then(function (r) { return r.data || {}; }); }
  function fail(e) { alert(e.message || 'That did not work. Please try again.'); }
  function who(r) { var d = r.data || {}; return d.name || d.Name || d.parentName || d.fullName || d.email || 'No name'; }
  function about(r) { var d = r.data || {}; return d.subject || d.Subject || d.studentName || d.primarySubject || ''; }
  function plural(n, a) { return n + ' ' + a + (n === 1 ? '' : 's'); }

  function bar() {
    $('spamBar').innerHTML = '<p>' + (refused ? '<b>' + refused.toLocaleString() + '</b> ' + (refused === 1 ? 'form was' : 'forms were') + ' refused before reaching you. ' : '') + 'Doubtful ones wait here for 30 days, then they are deleted.</p>' +
      '<span><button type="button" class="btn btn-ghost btn-sm" data-sp="find">' + ic('fa-broom') + ' Find junk in my lists</button>' + (rows.length ? '<button type="button" class="btn btn-ghost btn-sm" data-sp="empty">Empty spam</button>' : '') + '</span>';
  }
  function paint() {
    var n = $('spamCount'); n.textContent = rows.length; n.hidden = !rows.length;
    if (!on) return;
    bar();
    $('msgCountText').textContent = plural(rows.length, 'record');
    $('msgTableBody').innerHTML = rows.length ? rows.map(function (r) {
      return '<tr><td><div class="cell-name">' + esc(who(r)) + '</div><div class="cell-sub">' + esc((r.data || {}).email || '') + '</div></td><td>' + esc(about(r) || KIND[r.kind]) + '</td>' +
        '<td>' + esc((r.why || [])[0] || '') + '</td><td><span class="badge">' + esc(KIND[r.kind] || '') + '</span></td><td>' + g.fmtDate(g.toDate(r.createdAt)) + '</td>' +
        '<td><div class="row-actions"><button class="mini-btn" data-sp="view" data-id="' + esc(r.id) + '" title="View" type="button" aria-label="View">' + ic('fa-eye') + '</button><button class="mini-btn" data-sp="good" data-id="' + esc(r.id) + '" title="Not spam" type="button" aria-label="Not spam">' + ic('fa-rotate-left') + '</button></div></td></tr>';
    }).join('') : '<tr><td colspan="6"><div class="table-empty">' + ic('fa-shield-halved') + 'No spam waiting.</div></td></tr>';
  }
  function view(id) {
    var r = rows.filter(function (x) { return x.id === id; })[0]; if (!r) return;
    var d = r.data || {}, long = ['message', 'additionalInfo', 'bio', 'qualifications'];
    var line = function (k, v) { return '<div class="detail-row"><span class="k">' + esc(k) + '</span><span class="v">' + esc(v) + '</span></div>'; };
    g.openModal('Spam: ' + (about(r) || who(r)), line('Why it is here', (r.why || []).join(', ')) + line('Form', KIND[r.kind] || '') + Object.keys(d).filter(function (k) { return ['status', 'createdAt'].concat(long).indexOf(k) < 0 && d[k] && String(d[k]) !== 'N/A'; }).map(function (k) {
      return line(k.replace(/([A-Z])/g, ' $1').replace(/^./, function (c) { return c.toUpperCase(); }), Array.isArray(d[k]) ? d[k].join(', ') : d[k]);
    }).join('') + long.filter(function (k) { return d[k]; }).map(function (k) { return '<div class="spam-text">' + g.nl2br(d[k]) + '</div>'; }).join(''),
    '<button class="btn btn-ghost btn-sm" onclick="closeModal()" type="button">Close</button><button class="btn btn-primary btn-sm" type="button" data-sp="good" data-id="' + esc(id) + '">' + ic('fa-rotate-left') + ' Not spam, put it back</button>');
  }

  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-sp]'); if (!b) return;
    var a = b.dataset.sp, id = b.dataset.id, done = function () { b.disabled = false; };
    if (a === 'view') return view(id);
    if (a === 'good') { b.disabled = true; return call({ action: 'good', id: id }).then(g.closeModal, fail).then(done); }
    if (a === 'mark') { b.disabled = true; return call({ action: 'spam', place: b.dataset.place, id: id, block: true }).then(g.closeModal, fail).then(done); }
    if (a === 'empty') return PaisleyUI.confirm('Delete everything in spam for good?').then(function (yes) { if (!yes) return; b.disabled = true; return call({ action: 'empty' }).catch(fail).then(done); });
    if (a === 'find') {
      b.disabled = true;
      call({ action: 'find' }).then(function (r) {
        if (!r.n) { alert('No junk found in your messages, enrolments or tutor applications.'); return; }
        return PaisleyUI.confirm('Found ' + plural(r.n, 'junk form') + '. Move ' + (r.n === 1 ? 'it' : 'them') + ' to spam? You can put any of them back for 30 days.').then(function (yes) { if (yes) return call({ action: 'sweep' }); });
      }).catch(fail).then(done);
    }
  });

  g.FormSpam = {
    listen: function (db) { return db.collection('formSpam').orderBy('createdAt', 'desc').limit(200).onSnapshot(function (s) { rows = s.docs.map(function (x) { return Object.assign({ id: x.id }, x.data()); }); paint(); }, function (e) { console.warn('spam list', e.message); }); },
    /* true when the Spam list is the one showing, so the page leaves the table alone */
    show: function (want) {
      if (want !== on) { on = want; $('spamBar').hidden = !on; $('msgKS').hidden = on; $('msgHead').innerHTML = on ? '<th>From</th><th>About</th><th>Why it is here</th><th>Form</th><th>Received</th><th></th>' : '<th>From</th><th>Subject</th><th>Message</th><th>Status</th><th>Received</th><th></th>'; if (on) call({ action: 'count' }).then(function (r) { refused = r.refused || 0; if (on) bar(); }, function () {}); }
      if (on) paint();
      return on;
    }
  };
})(window);
