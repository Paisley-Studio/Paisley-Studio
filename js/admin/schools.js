/* Admin > Schools: partner schools that teach Paisley's content in their own systems.
   Everything is written by the schoolsAdmin callable (functions/schools.js); this page reads
   schools and schoolPublications live and shows what each school has, what it has taught and
   what it needs next.   SchoolsAdmin.mount(el) */
var SchoolsAdmin = (function () {
  'use strict';
  var db = function () { return firebase.firestore(); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function call(data) { return firebase.functions().httpsCallable('schoolsAdmin', { timeout: 300000 })(data).then(function (r) { return r.data; }); }
  function msOf(t) { return t && t.toMillis ? t.toMillis() : 0; }
  function ago(ms) { if (!ms) return 'never'; var m = Math.round((Date.now() - ms) / 60000); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' day' + (Math.round(m / 1440) === 1 ? '' : 's') + ' ago'; }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many || one + 's'); }
  function toast(m, t) { if (window.PaisleyUI) PaisleyUI.toast(m, t || 'success'); }
  function fail(e) { if (window.PaisleyUI) PaisleyUI.alert((e && e.message) || 'That did not work. Please try again.', { type: 'error', title: 'Not done' }); }

  var KIND = { lesson: ['Lesson', 'fa-chalkboard'], homework: ['Homework', 'fa-book-open'], exam: ['Exam paper', 'fa-file-pen'], resource: ['Resource', 'fa-folder-open'], structure: ['Class structure', 'fa-layer-group'], reportForm: ['Report form', 'fa-file-lines'] };
  var BOARDS = { cambridge: 'Cambridge', edexcel: 'Pearson Edexcel', oxford_aqa: 'Oxford AQA' };
  var SECTIONS = [['performance', 'Performance in class'], ['gradingKey', 'Grading key'], ['attendance', 'Attendance'], ['classTeacher', "Class teacher's remarks"], ['principal', "Principal's remarks"], ['stamp', 'School stamp']];
  function subjects() { return LMZ_SUBJECTS.filter(function (s) { return !/^(cbc|tech)-/.test(s.id); }); }
  function subjectName(id) { var s = LMZ_SUBJECTS.filter(function (x) { return x.id === id; })[0]; return s ? s.name : id; }

  var CSS = '.sc-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(290px,1fr));gap:1rem}' +
    '.sc-card{background:var(--surface);border:1px solid var(--line-soft);border-radius:14px;padding:1.2rem 1.25rem;text-align:left;cursor:pointer;font:inherit;color:var(--ink);display:flex;flex-direction:column;gap:.7rem;transition:border-color .2s,box-shadow .2s,transform .2s}' +
    '.sc-card:hover{border-color:var(--brand);transform:translateY(-2px);box-shadow:0 14px 30px rgba(85,191,179,.12)}.sc-card:focus-visible{outline:2px solid var(--brand);outline-offset:2px}' +
    '.sc-h{display:flex;gap:.8rem;align-items:center}.sc-ic{width:42px;height:42px;border-radius:11px;background:var(--sage);color:var(--brand-deep);display:grid;place-items:center;flex:none;font-size:1.05rem}' +
    '.sc-h b{display:block;font-size:.98rem;line-height:1.25}.sc-h span.s{font-size:.75rem;color:var(--muted);font-weight:600}' +
    '.sc-bar{height:7px;border-radius:7px;background:var(--sage);overflow:hidden}.sc-bar i{display:block;height:100%;background:var(--brand);border-radius:7px}' +
    '.sc-row{display:flex;align-items:center;gap:.6rem;flex-wrap:wrap}.sc-row .sp{flex:1}.sc-sm{font-size:.76rem;color:var(--muted);font-weight:600}' +
    '.sc-top{display:flex;align-items:flex-start;gap:1rem;flex-wrap:wrap;margin-bottom:1.2rem}.sc-top h2{font-size:1.3rem;font-weight:800;margin:0}.sc-top .sp{flex:1}' +
    '.sc-ins{display:flex;gap:.8rem;align-items:center;padding:.75rem .9rem;border:1px solid var(--line-soft);border-radius:10px;background:var(--surface);font-size:.85rem;font-weight:600}' +
    '.sc-ins.high{background:rgba(231,76,60,.07)}.sc-ins.mid{background:rgba(227,160,8,.09)}.sc-ins>div{flex:1;min-width:0}.sc-stack{display:flex;flex-direction:column;gap:.6rem}' +
    '.sc-two{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);gap:1.2rem;align-items:start}@media(max-width:1050px){.sc-two{grid-template-columns:minmax(0,1fr)}}' +
    '.sc-topic{border:1px solid var(--line-soft);border-radius:12px;background:var(--surface);overflow:hidden}.sc-topic>label{display:flex;gap:.7rem;align-items:center;padding:.65rem .9rem;background:var(--sage);font-weight:800;font-size:.86rem;cursor:pointer}' +
    '.sc-item{display:flex;gap:.7rem;align-items:center;padding:.55rem .9rem;border-top:1px solid var(--line-soft);font-size:.83rem;font-weight:600;cursor:pointer}.sc-item:hover{background:rgba(85,191,179,.05)}.sc-item .t{flex:1;min-width:0;overflow-wrap:anywhere}.sc-item i.k{color:var(--brand);width:18px;text-align:center}' +
    '.sc-item input,.sc-topic>label input,.sc-opts input{width:16px;height:16px;accent-color:var(--brand-deep);flex:none}' +
    '.sc-tag{font-size:.68rem;font-weight:800;border-radius:6px;padding:.16rem .5rem;background:var(--sage);color:var(--brand-deep);white-space:nowrap}.sc-tag.ok{background:rgba(46,184,114,.14);color:#1b7a4c}.sc-tag.bad{background:rgba(231,76,60,.11);color:#b8362a}.sc-tag.warn{background:rgba(243,156,18,.14);color:#8a5b06}.sc-tag.off{background:rgba(38,51,49,.07);color:var(--muted)}' +
    '.sc-opts{display:flex;flex-wrap:wrap;gap:.45rem}.sc-opts label{display:inline-flex!important;align-items:center;gap:.45rem;border:1px solid var(--line);border-radius:8px;padding:.4rem .65rem;font-size:.8rem!important;font-weight:700!important;text-transform:none!important;letter-spacing:0!important;color:var(--ink)!important;margin:0!important;cursor:pointer}.sc-opts label:has(input:checked){background:var(--sage);border-color:var(--brand)}' +
    '.sc-code{width:100%;font-family:ui-monospace,Consolas,monospace;font-size:.78rem;padding:.8rem;border:1.5px dashed var(--brand);border-radius:10px;background:var(--paper);color:var(--ink);word-break:break-all;user-select:all}' +
    '.sc-bulk{position:sticky;bottom:0;z-index:5;display:flex;gap:.8rem;align-items:center;background:var(--dark);color:#fff;border-radius:12px;padding:.7rem 1rem;margin-top:1rem;font-weight:700;font-size:.85rem}.sc-bulk .sp{flex:1}' +
    '.sc-end{margin:.1rem 0 0;font-size:.84rem;font-weight:700}.sc-custom{display:flex;gap:.5rem;margin-top:.6rem;flex-wrap:wrap}.sc-custom input,.sc-custom select{width:auto!important}.sc-custom input[type=number]{max-width:110px}.sc-view .chip-btn{border-radius:7px;text-transform:none;letter-spacing:0;font-size:.8rem;padding:.35rem .75rem}.sc-view{margin-bottom:.9rem}' +
    '.sc-switch{display:inline-flex;align-items:center;gap:.55rem;font-weight:700;font-size:.82rem;cursor:pointer}.sc-switch input{accent-color:var(--brand-deep);width:17px;height:17px}';

  /* ---------- how long a token lasts ---------- */
  var DAY = 86400000, NBO = 3 * 3600000;
  var TERMS = [['3-month', '3 months'], ['6-month', '6 months'], ['1-year', '1 year'], ['2-year', '2 years'], ['5-year', '5 years'], ['10-year', '10 years'], ['custom', 'Custom length'], ['date', 'Until a date']];
  function day(ms) { return new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Africa/Nairobi' }); }
  function dayTime(ms) { return new Date(ms).toLocaleString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Nairobi' }); }
  function left(ms) {
    var d = Math.ceil((ms - Date.now()) / DAY);
    return d < 60 ? plural(d, 'day') + ' left' : d < 700 ? Math.round(d / 30.44) + ' months left' : (Math.round(d / 36.525) / 10) + ' years left';
  }
  /* The same sum as termEnd in functions/schools-core.js, to show the date before it is saved; the server decides. */
  function endOf(from, t) {
    if (t.untilMs) return t.untilMs;
    if (!(t.n >= 1)) return 0;
    if (t.unit === 'day' || t.unit === 'week') return from + t.n * (t.unit === 'week' ? 7 : 1) * DAY;
    var d = new Date(from + NBO), dd = d.getUTCDate(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + t.n * (t.unit === 'year' ? 12 : 1));
    d.setUTCDate(Math.min(dd, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate())); return d.getTime() - NBO;
  }
  function termFields(label) {
    return '<div class="form-field full" data-term><label>' + label + '</label><div class="sc-opts">' + TERMS.map(function (t) { return '<label><input type="radio" name="scTerm" value="' + t[0] + '"' + (t[0] === '1-year' ? ' checked' : '') + '>' + t[1] + '</label>'; }).join('') + '</div>' +
      '<div class="sc-custom" data-c="custom" style="display:none"><input type="number" min="1" max="1000" step="1" value="1" aria-label="How many" data-n><select aria-label="Unit" data-u><option value="day">days</option><option value="week">weeks</option><option value="month" selected>months</option><option value="year">years</option></select></div>' +
      '<div class="sc-custom" data-c="date" style="display:none"><input type="datetime-local" aria-label="End date and time, Nairobi" data-d></div><p class="sc-end" data-end></p></div>';
  }
  /* from: when the time is counted from. Returns a function that reads the choice. */
  function termWire(root, from) {
    var box = root.querySelector('[data-term]');
    function read() {
      var v = box.querySelector('input[name=scTerm]:checked').value;
      if (v === 'date') { var d = box.querySelector('[data-d]').value; return { untilMs: d ? new Date(d + ':00+03:00').getTime() : 0 }; }
      if (v === 'custom') return { n: Number(box.querySelector('[data-n]').value), unit: box.querySelector('[data-u]').value };
      return { n: Number(v.split('-')[0]), unit: v.split('-')[1] };
    }
    function show() {
      var v = box.querySelector('input[name=scTerm]:checked').value, e = endOf(from, read());
      box.querySelectorAll('[data-c]').forEach(function (x) { x.style.display = x.dataset.c === v ? '' : 'none'; });
      box.querySelector('[data-end]').textContent = !e ? 'Choose when it ends.' : e <= Date.now() ? 'That is in the past.' : 'Ends ' + dayTime(e) + ', Nairobi time.';
    }
    box.addEventListener('input', show); show(); return read;
  }

  function mount(el) {
    if (!document.getElementById('sc-css')) { var st = document.createElement('style'); st.id = 'sc-css'; st.textContent = CSS; document.head.appendChild(st); }
    var S = { schools: null, pubs: [], id: null, tab: 'overview', lib: null, libErr: '', picked: {}, cls: '', show: 'unsent', find: '', tokens: [], view: 'schools', only: 'current' }, unsubPubs = null, unsubTokens = null;

    function school() { return (S.schools || []).filter(function (s) { return s.id === S.id; })[0]; }
    function pubsFor(id) { return S.pubs.filter(function (p) { return p.schoolId === id; }); }
    function live(p) { return p.state !== 'withdrawn' && p.state !== 'withdrawing'; }
    function lessonStats(list) { var l = list.filter(function (p) { return p.kind === 'lesson' && live(p); }); return { sent: l.length, taught: l.filter(function (p) { return p.progress && p.progress.state === 'taught'; }).length }; }

    db().collection('schools').onSnapshot(function (q) {
      S.schools = q.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); }).sort(function (a, b) { return a.name.localeCompare(b.name); });
      if (S.id && !school()) S.id = null;
      paint();
    }, function (e) { el.innerHTML = '<div class="panel"><div class="table-empty"><i class="fas fa-lock"></i>Schools could not be loaded: ' + esc(e.code === 'permission-denied' ? 'the new database rules have not been deployed yet.' : e.message) + '</div></div>'; });
    unsubPubs = db().collection('schoolPublications').onSnapshot(function (q) { S.pubs = q.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); }); paint(true); }, function () { });

    unsubTokens = db().collection('schoolTokens').onSnapshot(function (q) { S.tokens = q.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); }).sort(function (a, b) { return msOf(b.issuedAt) - msOf(a.issuedAt); }); paint(true); }, function () { });

    function paint(soft) {
      if (!S.schools) { el.innerHTML = '<div class="panel"><div class="table-empty"><i class="fas fa-spinner fa-spin"></i>Loading schools…</div></div>'; return; }
      /* a background update never pulls a form or a half-typed search from under the desk */
      if (soft && el.contains(document.activeElement) && /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName)) { S.stale = true; return; }
      if (S.id) detail(); else list();
    }
    el.addEventListener('focusout', function () { if (S.stale) setTimeout(function () { if (!el.contains(document.activeElement)) { S.stale = false; paint(); } }, 150); });

    /* ---------- every school ---------- */
    function tokenOf(s) { var e = s.tokenExpiresMs || 0, now = Date.now(); return !e ? 'open' : e <= now ? 'expired' : e - now <= 30 * DAY ? 'soon' : 'active'; }
    function hasToken(s) { return !!(s.tokenId || s.connected); }
    function endTag(s) {
      if (!hasToken(s)) return '<span class="sc-tag off">No token</span>';
      var t = tokenOf(s);
      return t === 'open' ? '<span class="sc-tag warn">No end date</span>' : t === 'expired' ? '<span class="sc-tag bad">Ended ' + day(s.tokenExpiresMs) + '</span>' : '<span class="sc-tag ' + (t === 'soon' ? 'warn' : 'off') + '" title="Ends ' + esc(dayTime(s.tokenExpiresMs)) + '">Token: ' + left(s.tokenExpiresMs) + '</span>';
    }
    function tokenRow(k) {
      var s = (S.schools || []).filter(function (x) { return x.id === k.schoolId; })[0], current = s && s.tokenId === k.id, gone = k.expiresMs <= Date.now();
      var state = k.endedReason === 'replaced' ? ['Replaced', 'off'] : k.endedReason ? ['Ended early', 'off'] : gone ? ['Expired', 'bad'] : s && s.status === 'suspended' ? ['Suspended', 'warn'] : !k.connectedAt ? ['Not used yet', 'warn'] : k.expiresMs - Date.now() <= 30 * DAY ? ['Ending soon', 'warn'] : ['Active', 'ok'];
      return { k: k, s: s, current: !!current, gone: gone, state: state };
    }
    function tokenTable(rows, one) {
      return rows.length ? '<div class="table-wrap"><table><thead><tr>' + (one ? '' : '<th>School</th>') + '<th>Token</th><th>Made</th><th>Ends</th><th>Status</th><th></th></tr></thead><tbody>' + rows.map(function (r) {
        var k = r.k, last = (k.changes || []).slice(-1)[0], notes = [k.note].concat((k.changes || []).map(function (c) { return c.note; })).filter(Boolean).slice(-2);
        return '<tr data-sid="' + esc(k.schoolId) + '">' + (one ? '' : '<td><button type="button" data-open="' + esc(k.schoolId) + '" style="background:none;border:0;padding:0;font:inherit;font-weight:700;color:inherit;cursor:pointer;text-align:left">' + esc(r.s ? r.s.name : k.schoolName) + '</button></td>') +
          '<td><div class="cell-name">' + esc(k.ref) + '</div><div class="cell-sub">' + esc([k.term].concat(notes).filter(Boolean).join(', ')) + '</div></td><td class="cell-sub">' + (msOf(k.issuedAt) ? day(msOf(k.issuedAt)) : '') + '<br>' + esc(k.issuedBy || '') + '</td>' +
          '<td><div class="cell-name">' + esc(dayTime(k.expiresMs)) + '</div><div class="cell-sub">' + (k.endedReason ? 'stopped ' + day(msOf(k.endedAt)) : r.gone ? '' : left(k.expiresMs)) + (last ? (k.endedReason || r.gone ? '' : ', ') + 'changed ' + day(last.atMs) + ' by ' + esc(last.by) : '') + '</div></td>' +
          '<td><span class="sc-tag ' + r.state[1] + '">' + r.state[0] + '</span></td><td style="white-space:nowrap;text-align:right">' + (r.current ? '<button class="btn btn-ghost btn-sm" type="button" data-tok="renew">' + (r.gone ? 'Renew' : 'Change end date') + '</button> <button class="btn btn-ghost btn-sm" type="button" data-tok="revoke">End now</button>' : '') + '</td></tr>';
      }).join('') + '</tbody></table></div>' : '<div class="table-empty"><i class="fas fa-key"></i>No tokens here.</div>';
    }
    function older(s) { return s.connected && !s.tokenId; }
    function olderNote(s) { return '<div class="sc-ins mid" data-sid="' + esc(s.id) + '"><div>' + esc(s.name) + ' connects with an older token that has no end date.</div><button class="btn btn-ghost btn-sm" type="button" data-tok="renew">Set an end date</button></div>'; }
    function statusTag(s) { return s.status === 'suspended' ? '<span class="sc-tag bad">Suspended</span>' : hasToken(s) && tokenOf(s) === 'expired' ? '<span class="sc-tag bad">Disconnected</span>' : s.connected ? '<span class="sc-tag ok">Connected</span>' : '<span class="sc-tag warn">Waiting to connect</span>'; }
    function stat(icon, n, label) { return '<div class="stat-card"><div class="top-row"><div class="icon-wrap" style="background:var(--sage);color:var(--brand-deep)"><i class="fas ' + icon + '"></i></div></div><div class="num">' + n + '</div><div class="lbl">' + label + '</div></div>'; }
    function list() {
      var all = S.pubs.filter(live), failed = all.filter(function (p) { return p.state === 'failed'; }).length, st = lessonStats(S.pubs);
      el.innerHTML = '<div class="stats-row">' + stat('fa-school', S.schools.length, 'Partner schools') + stat('fa-link', S.schools.filter(function (s) { return s.connected && s.status === 'active' && tokenOf(s) !== 'expired'; }).length, 'Connected now') +
        stat('fa-chalkboard', st.taught + '<span style="font-size:1rem;color:var(--muted)"> of ' + st.sent + '</span>', 'Lessons taught') + stat('fa-triangle-exclamation', failed, 'Deliveries to retry') + '</div>' +
        '<div class="filter-chips sc-view">' + [['schools', 'Schools'], ['tokens', 'Tokens']].map(function (v) { return '<button type="button" class="chip-btn' + (S.view === v[0] ? ' active' : '') + '" data-view2="' + v[0] + '">' + v[1] + '</button>'; }).join('') + '</div>' + (S.view === 'tokens' ? tokens() :
        '<div class="panel"><div class="panel-head"><div><h3>Schools</h3><div class="sub">Each school runs its own system. Send content here; its administrator releases it to the teachers.</div></div><button class="btn btn-primary btn-sm" type="button" data-a="new"><i class="fas fa-plus"></i> Add a school</button></div>' +
        (S.schools.length ? '<div class="sc-grid">' + S.schools.map(function (s) {
          var mine = pubsFor(s.id), x = lessonStats(mine), pct = x.sent ? Math.round(x.taught / x.sent * 100) : 0, bad = mine.filter(function (p) { return live(p) && p.state === 'failed'; }).length;
          return '<button type="button" class="sc-card" data-open="' + esc(s.id) + '"><div class="sc-h"><span class="sc-ic"><i class="fas fa-school"></i></span><div><b>' + esc(s.name) + '</b><span class="s">' + esc(s.location || 'No location set') + '</span></div></div>' +
            '<div class="sc-row">' + statusTag(s) + endTag(s) + (s.autopilot && s.autopilot.on ? '<span class="sc-tag"><i class="fas fa-paper-plane"></i> Autopilot</span>' : '') + (bad ? '<span class="sc-tag bad">' + bad + ' not delivered</span>' : '') + '</div>' +
            '<div><div class="sc-row sc-sm" style="margin-bottom:.35rem"><span>' + x.taught + ' of ' + plural(x.sent, 'lesson') + ' taught</span><span class="sp"></span><span>' + pct + '%</span></div><div class="sc-bar"><i style="width:' + pct + '%"></i></div></div>' +
            '<div class="sc-sm">Years ' + esc((s.years || []).join(', ')) + ' · ' + plural((s.subjects || []).length, 'subject') + ' · ' + esc(msOf(s.lastSeenAt) ? 'heard from ' + ago(msOf(s.lastSeenAt)) : 'not heard from yet') + '</div></button>';
        }).join('') + '</div>' : '<div class="table-empty"><i class="fas fa-school"></i>No partner schools yet.<br>Add the first one to get its connection token.</div>') + '</div>');
    }
    function tokens() {
      var rows = S.tokens.map(tokenRow), old = S.schools.filter(older), is = {
        current: function (r) { return r.current && !r.gone; }, soon: function (r) { return r.current && !r.gone && r.k.expiresMs - Date.now() <= 30 * DAY; }, expired: function (r) { return r.current && r.gone; }, all: function () { return true; }
      };
      return '<div class="panel"><div class="panel-head"><div><h3>Tokens</h3><div class="sub">Every school connects with one token. When it ends, the school is cut off by itself and keeps what it already released.</div></div></div><div class="filter-chips sc-view">' +
        [['current', 'In use'], ['soon', 'Ending in 30 days'], ['expired', 'Expired'], ['all', 'All, with old ones']].map(function (f) { return '<button type="button" class="chip-btn' + (S.only === f[0] ? ' active' : '') + '" data-only="' + f[0] + '">' + f[1] + ' ' + rows.filter(is[f[0]]).length + '</button>'; }).join('') + '</div>' +
        (old.length ? '<div class="sc-stack" style="margin-bottom:.9rem">' + old.map(olderNote).join('') + '</div>' : '') + tokenTable(rows.filter(is[S.only])) + '</div>';
    }

    /* ---------- one school ---------- */
    function open(id) { S.id = id; S.tab = 'overview'; S.lib = null; S.picked = {}; S.cls = ''; paint(); loadLib(); }
    function loadLib() {
      var id = S.id; S.libErr = '';
      return call({ action: 'library', schoolId: id }).then(function (r) { if (S.id !== id) return; S.lib = r; paint(true); }, function (e) { if (S.id !== id) return; S.libErr = e.message; paint(true); });
    }
    function detail() {
      var s = school(), mine = pubsFor(s.id), keep = window.scrollY;
      var tabs = [['overview', 'Overview'], ['content', 'Send content'], ['sent', 'Sent (' + mine.filter(live).length + ')'], ['forms', 'Structure and report form'], ['token', 'Token']];
      el.innerHTML = '<div class="sc-top"><button class="mini-btn" type="button" data-a="back" title="All schools" aria-label="All schools"><i class="fas fa-arrow-left"></i></button><div><h2>' + esc(s.name) + '</h2><div class="sc-row" style="margin-top:.4rem">' + statusTag(s) + endTag(s) + '<span class="sc-sm">' + esc([s.location, BOARDS[s.board], 'Years ' + (s.years || []).join(', ')].filter(Boolean).join(' · ')) + '</span></div></div><span class="sp"></span>' +
        '<div class="sc-row">' + (hasToken(s) && tokenOf(s) === 'expired' ? '<button class="btn btn-primary btn-sm" type="button" data-a="renew"><i class="fas fa-rotate"></i> Renew the token</button>' : s.connected ? '<button class="btn btn-ghost btn-sm" type="button" data-a="test"><i class="fas fa-satellite-dish"></i> Test connection</button>' : '<button class="btn btn-primary btn-sm" type="button" data-a="code"><i class="fas fa-key"></i> New token</button>') +
        '<button class="btn btn-ghost btn-sm" type="button" data-a="edit"><i class="fas fa-pen"></i> Edit</button><button class="btn btn-ghost btn-sm" type="button" data-a="suspend"><i class="fas ' + (s.status === 'suspended' ? 'fa-play' : 'fa-pause') + '"></i> ' + (s.status === 'suspended' ? 'Resume' : 'Suspend') + '</button></div></div>' +
        '<div class="subtab-bar" role="tablist">' + tabs.map(function (t) { return '<button type="button" role="tab" class="subtab-btn' + (S.tab === t[0] ? ' active' : '') + '" aria-selected="' + (S.tab === t[0]) + '" data-tab="' + t[0] + '">' + esc(t[1]) + '</button>'; }).join('') + '</div><div id="scPane"></div>';
      var pane = el.querySelector('#scPane');
      ({ overview: overview, content: content, sent: sent, forms: forms, token: tokenPane })[S.tab](pane, s, mine);
      window.scrollTo(0, keep);
    }
    function waiting(p) { p.innerHTML = S.libErr ? '<div class="panel"><div class="table-empty"><i class="fas fa-circle-exclamation"></i>' + esc(S.libErr) + '<br><button class="btn btn-ghost btn-sm" type="button" data-a="reload" style="margin-top:.8rem">Try again</button></div></div>' : '<div class="panel"><div class="table-empty"><i class="fas fa-spinner fa-spin"></i>Reading Paisley’s content for this school…</div></div>'; }

    function tokenPane(p, s) {
      var rows = S.tokens.filter(function (k) { return k.schoolId === s.id; }).map(tokenRow);
      p.innerHTML = '<div class="panel"><div class="panel-head"><div><h3>Tokens for this school</h3><div class="sub">Changing the end date keeps the connection. A new token replaces the present one, and the school must paste it.</div></div><button class="btn btn-ghost btn-sm" type="button" data-a="code"><i class="fas fa-key"></i> New token</button></div>' + (older(s) ? olderNote(s) : '') + (rows.length || !older(s) ? tokenTable(rows, true) : '') + '</div>';
    }

    var ACT = { renew: ['Renew', 'fa-rotate'], code: ['Make a token', 'fa-key'], resume: ['Resume', 'fa-play'], retry: ['Send again', 'fa-rotate'], withdraw: ['Withdraw', 'fa-xmark'], structure: ['Send it', 'fa-paper-plane'], reportForm: ['Open', 'fa-file-lines'], publish: ['Send', 'fa-paper-plane'], suggest: ['See what is next', 'fa-arrow-down'], gaps: ['Show', 'fa-list'] };
    function overview(p, s) {
      if (!S.lib) return waiting(p);
      var L = S.lib, sug = L.suggestions, ap = s.autopilot || {};
      p.innerHTML = '<div class="sc-two"><div class="sc-stack"><div class="panel"><div class="panel-head"><div><h3>Needs attention</h3></div><button class="mini-btn" type="button" data-a="reload" title="Refresh" aria-label="Refresh"><i class="fas fa-rotate"></i></button></div><div class="sc-stack">' +
        (L.insights.length ? L.insights.map(function (x, i) { var a = ACT[x.action]; return '<div class="sc-ins ' + x.level + '"><div>' + esc(x.text) + '</div>' + (a ? '<button class="btn btn-ghost btn-sm" type="button" data-ins="' + i + '"><i class="fas ' + a[1] + '"></i> ' + a[0] + '</button>' : '') + '</div>'; }).join('') : '<div class="sc-ins"><div><i class="fas fa-check" style="color:var(--success)"></i> Everything is delivered and up to date.</div></div>') + '</div></div>' +
        '<div class="panel" id="scNext"><div class="panel-head"><div><h3>Suggested next</h3><div class="sub">Follows Paisley’s topic order and keeps ' + plural(ap.ahead || 2, 'topic') + ' in front of each class.</div></div>' + (sug.length ? '<button class="btn btn-primary btn-sm" type="button" data-a="sendall"><i class="fas fa-paper-plane"></i> Send all</button>' : '') + '</div>' +
        (sug.length ? '<div class="sc-stack">' + sug.map(function (x, i) { return '<div class="sc-ins"><div><b>' + esc(x.label) + '</b><div class="sc-sm">' + esc(x.topics.map(function (t) { return t.title + ' (' + plural(t.keys.length, 'item') + ')'; }).concat(x.added.length ? [plural(x.added.length, 'new item') + ' in topics already sent'] : []).join(', ')) + '</div></div><button class="btn btn-ghost btn-sm" type="button" data-sug="' + i + '"><i class="fas fa-paper-plane"></i> Send</button></div>'; }).join('') + '</div>' : '<div class="sc-sm">Nothing to suggest: each class has enough in front of it, or everything published has been sent.</div>') +
        '<div class="sc-row" style="margin-top:1rem;padding-top:1rem;border-top:1px solid var(--line-soft)"><label class="sc-switch"><input type="checkbox" data-a="autopilot"' + (ap.on ? ' checked' : '') + '> Autopilot: send these by themselves, keeping</label><select data-a="ahead" aria-label="Topics ahead" style="padding:.35rem .5rem;border:1.5px solid var(--line);border-radius:8px;font:inherit;font-weight:700">' + [1, 2, 3, 4, 5, 6].map(function (n) { return '<option value="' + n + '"' + ((ap.ahead || 2) === n ? ' selected' : '') + '>' + plural(n, 'topic') + ' ahead</option>'; }).join('') + '</select></div></div></div>' +
        '<div class="panel"><div class="panel-head"><div><h3>Progress by class</h3><div class="sub">From the school’s own lesson plans</div></div></div>' + (L.catalog.length ? '<div class="sc-stack">' + L.catalog.map(function (c) {
          var x = L.paces[c.cid] || {}, pct = x.sent ? Math.round(x.taught / x.sent * 100) : 0;
          return '<div><div class="sc-row" style="font-size:.84rem;font-weight:700;margin-bottom:.3rem"><span>' + esc(c.label) + '</span><span class="sp"></span><span class="sc-sm">' + (x.sent ? x.taught + ' of ' + x.sent + ' taught' : 'nothing sent') + '</span></div><div class="sc-bar"><i style="width:' + pct + '%"></i></div>' + (x.perWeek ? '<div class="sc-sm" style="margin-top:.3rem">' + x.perWeek + ' lessons a week' + (x.left ? ', about ' + x.weeksLeft + (x.weeksLeft === 1 ? ' week left' : ' weeks left') : '') + '</div>' : '') + '</div>';
        }).join('') + '</div>' : '<div class="sc-sm">Paisley has no classrooms yet for the Years and subjects this school takes.</div>') + '</div></div>';
    }

    function pubMap() { var m = {}; pubsFor(S.id).forEach(function (p) { m[p.key] = p; }); return m; }
    function stateTag(p) {
      if (!p) return '';
      if (p.state === 'withdrawn') return '<span class="sc-tag off">Withdrawn</span>';
      if (p.state === 'withdrawing') return '<span class="sc-tag warn">Withdrawing</span>';
      if (p.state === 'failed') return '<span class="sc-tag bad" title="' + esc(p.lastError) + '">Not delivered</span>';
      if (p.state === 'queued') return '<span class="sc-tag warn">Waiting</span>';
      var x = p.progress || {};
      return { taught: '<span class="sc-tag ok">Taught</span>', teaching: '<span class="sc-tag">Being taught</span>', released: '<span class="sc-tag">With teachers</span>' }[x.state] || '<span class="sc-tag off">Delivered</span>';
    }
    function content(p, s) {
      if (!S.lib) return waiting(p);
      var cat = S.lib.catalog, map = pubMap();
      if (!cat.length) { p.innerHTML = '<div class="panel"><div class="table-empty"><i class="fas fa-folder-open"></i>Paisley has no classrooms yet for the Years and subjects this school takes.</div></div>'; return; }
      if (!cat.some(function (c) { return c.cid === S.cls; })) S.cls = cat[0].cid;
      var c = cat.filter(function (x) { return x.cid === S.cls; })[0], q = S.find.toLowerCase();
      var groups = c.topics.concat(c.loose.length ? [{ tid: '', title: 'Whole subject', items: c.loose }] : []).map(function (t) {
        return { t: t, items: t.items.filter(function (i) { var x = map[i.key], on = x && live(x); return i.status !== 'withdrawn' && (S.show === 'all' || (S.show === 'unsent') === !on) && (!q || (i.title + ' ' + t.title).toLowerCase().indexOf(q) !== -1); }) };
      }).filter(function (g) { return g.items.length; });
      var n = Object.keys(S.picked).length;
      p.innerHTML = '<div class="table-toolbar"><div class="sc-row"><select data-f="cls" aria-label="Class" class="sc-sel">' + cat.map(function (x) { return '<option value="' + esc(x.cid) + '"' + (x.cid === S.cls ? ' selected' : '') + '>' + esc(x.label) + '</option>'; }).join('') + '</select><select data-f="show" aria-label="Show" class="sc-sel">' + [['unsent', 'Not sent yet'], ['sent', 'Sent'], ['all', 'Everything']].map(function (o) { return '<option value="' + o[0] + '"' + (S.show === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select><input class="sc-sel" data-f="find" placeholder="Search titles" value="' + esc(S.find) + '" aria-label="Search titles"></div></div>' +
        (groups.length ? '<div class="sc-stack">' + groups.map(function (g) {
          var all = g.items.every(function (i) { return S.picked[i.key]; });
          return '<div class="sc-topic"><label><input type="checkbox" data-topic' + (all ? ' checked' : '') + '><span style="flex:1">' + esc(g.t.title) + '</span><span class="sc-sm">' + plural(g.items.length, 'item') + '</span></label>' + g.items.map(function (i) {
            var x = map[i.key], changed = x && live(x) && i.updatedMs > (x.sourceUpdatedMs || 0) + 1000;
            return '<label class="sc-item"><input type="checkbox" data-key="' + esc(i.key) + '"' + (S.picked[i.key] ? ' checked' : '') + '><i class="fas k ' + KIND[i.kind][1] + '"></i><span class="t">' + esc(i.title) + '<span class="sc-sm" style="display:block">' + esc([i.category || KIND[i.kind][0], i.files ? plural(i.files, 'file') : '', i.teacherOnly ? 'teachers only' : ''].filter(Boolean).join(' · ')) + '</span></span>' +
              (i.status === 'draft' ? '<span class="sc-tag warn">Draft at Paisley</span>' : '') + (i.tooBig.length ? '<span class="sc-tag bad" title="' + esc(i.tooBig.join(', ')) + '">File over 20 MB</span>' : '') + (changed ? '<span class="sc-tag warn">Changed since sent</span>' : '') + stateTag(x) + '</label>';
          }).join('') + '</div>';
        }).join('') + '</div>' : '<div class="panel"><div class="table-empty"><i class="fas fa-check"></i>' + (S.show === 'unsent' && !q ? 'Everything in this class has been sent.' : 'Nothing matches.') + '</div></div>') +
        '<div class="sc-bulk"' + (n ? '' : ' style="display:none"') + '><span>' + plural(n, 'item') + ' chosen</span><span class="sp"></span><button class="btn btn-ghost btn-sm" type="button" data-a="clear">Clear</button><button class="btn btn-primary btn-sm" type="button" data-a="send"><i class="fas fa-paper-plane"></i> Send to ' + esc(s.name) + '</button></div>';
      p.querySelectorAll('.sc-sel').forEach(function (x) { x.style.cssText = 'padding:.55rem .8rem;border:1.5px solid var(--line);border-radius:9px;font:inherit;font-size:.84rem;font-weight:600;background:var(--surface);color:var(--ink);max-width:100%'; });
    }

    function sent(p, s, mine) {
      var l = mine.slice().sort(function (a, b) { return msOf(b.updatedAt) - msOf(a.updatedAt); });
      var stuck = l.filter(function (x) { return ['failed', 'queued', 'withdrawing'].indexOf(x.state) !== -1; }).length;
      p.innerHTML = '<div class="panel"><div class="panel-head"><div><h3>Sent to this school</h3><div class="sub">Failed deliveries are tried again every 15 minutes by themselves.</div></div>' + (stuck ? '<button class="btn btn-primary btn-sm" type="button" data-a="retry"><i class="fas fa-rotate"></i> Send ' + stuck + ' waiting now</button>' : '') + '</div>' +
        (l.length ? '<div class="table-wrap"><table><thead><tr><th>Item</th><th>Class</th><th>Status</th><th>At the school</th><th>Sent</th><th></th></tr></thead><tbody>' + l.slice(0, 400).map(function (x) {
          var g = x.progress || {};
          return '<tr><td><div class="cell-name">' + esc(x.title) + '</div><div class="cell-sub">' + esc([KIND[x.kind][0], x.topicTitle].filter(Boolean).join(' · ')) + '</div></td><td>' + (x.year ? esc(x.subjectName) + ', Year ' + esc(x.year) : '') + '</td><td>' + stateTag(x) + (x.lastError ? '<div class="cell-sub">' + esc(x.lastError) + '</div>' : '') + '</td>' +
            '<td class="cell-sub">' + esc(g.classes ? [plural(g.classes, 'class', 'classes'), g.lessons ? g.taught + ' of ' + g.lessons + ' taught' : '', g.work ? g.workPublished + ' of ' + g.work + ' given out' : '', g.nextOn ? 'next ' + g.nextOn : ''].filter(Boolean).join(', ') : live(x) && x.kind !== 'structure' && x.kind !== 'reportForm' ? 'Not released yet' : '') + '</td><td class="cell-sub">' + esc(ago(msOf(x.updatedAt))) + '<br>' + esc(x.sentByName || '') + '</td>' +
            '<td>' + (live(x) ? '<button class="mini-btn danger" type="button" data-withdraw="' + esc(x.id) + '" title="Withdraw" aria-label="Withdraw ' + esc(x.title) + '"><i class="fas fa-xmark"></i></button>' : '') + '</td></tr>';
        }).join('') + '</tbody></table></div>' : '<div class="table-empty"><i class="fas fa-paper-plane"></i>Nothing has been sent yet.</div>') + '</div>';
    }

    function forms(p, s) {
      var map = pubMap(), st = map['structure:package'], rf = map['reportForm:package'], d = (rf && rf.data) || { title: 'Student report card', subjectHeading: 'Subject results and teacher comments', note: '', sections: {} };
      p.innerHTML = '<div class="sc-two"><div class="panel"><div class="panel-head"><div><h3>Model report form</h3><div class="sub">Paisley’s layout in the school’s own colours, crest and stamp.</div></div>' + stateTag(rf) + '</div><div class="form-grid">' +
        '<div class="form-field full"><label for="rfTitle">Title</label><input id="rfTitle" maxlength="60" value="' + esc(d.title) + '"></div><div class="form-field full"><label for="rfHead">Heading over the subjects</label><input id="rfHead" maxlength="80" value="' + esc(d.subjectHeading) + '"></div>' +
        '<div class="form-field full"><label>Sections</label><div class="sc-opts">' + SECTIONS.map(function (x) { return '<label><input type="checkbox" data-sec="' + x[0] + '"' + (d.sections[x[0]] === false ? '' : ' checked') + '>' + esc(x[1]) + '</label>'; }).join('') + '</div></div>' +
        '<div class="form-field full"><label for="rfNote">Note at the end (optional)</label><textarea id="rfNote" maxlength="240">' + esc(d.note) + '</textarea></div></div><div class="sc-row" style="margin-top:1rem"><span class="sp"></span><button class="btn btn-primary btn-sm" type="button" data-a="sendform"><i class="fas fa-paper-plane"></i> ' + (rf ? 'Send again' : 'Send to the school') + '</button></div></div>' +
        '<div class="panel"><div class="panel-head"><div><h3>Class structure</h3><div class="sub">Years, subjects and grading. The school chooses which of its classes becomes each Year.</div></div>' + stateTag(st) + '</div>' +
        '<div class="detail-row"><span class="k">Years</span><span class="v">' + esc((s.years || []).join(', ')) + '</span></div><div class="detail-row"><span class="k">Subjects</span><span class="v">' + esc((s.subjects || []).map(subjectName).join(', ')) + '</span></div><div class="detail-row"><span class="k">Grading</span><span class="v">' + (s.scale === 'numbers' ? '9 to 1' : 'A* to U') + '</span></div><div class="detail-row"><span class="k">Board</span><span class="v">' + esc(BOARDS[s.board] || '') + '</span></div>' +
        '<div class="sc-row" style="margin-top:1rem"><button class="btn btn-ghost btn-sm" type="button" data-a="edit"><i class="fas fa-pen"></i> Change</button><span class="sp"></span><button class="btn btn-primary btn-sm" type="button" data-a="sendstructure"><i class="fas fa-paper-plane"></i> ' + (st ? 'Send again' : 'Send to the school') + '</button></div></div></div>';
    }

    /* ---------- actions ---------- */
    function busy(b, p) { if (!b) return p; var h = b.innerHTML; b.disabled = true; b.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Working…'; function off() { b.disabled = false; b.innerHTML = h; } return p.then(function (r) { off(); return r; }, function (e) { off(); fail(e); throw e; }); }
    function report(r) {
      var bits = [];
      if (r.sent) bits.push(plural(r.sent, 'item') + ' delivered.');
      if (r.waiting) bits.push(plural(r.waiting, 'item') + ' waiting: the school is not connected, is suspended, or its token has ended.');
      if (r.failed.length) bits.push(plural(r.failed.length, 'item') + ' not delivered (' + r.failed[0].error + '). Paisley will keep trying.');
      (r.skipped || []).forEach(function (x) { bits.push('Not sent: ' + (x.title || 'an item') + ', ' + x.reason + '.'); });
      if (r.sent && bits.length === 1) toast(bits[0]); else PaisleyUI.alert(bits.join('\n') || 'Nothing to send.', { title: 'Sending', type: r.failed.length || r.waiting ? 'warning' : 'info' });
    }
    /* long lists go in steps the server can finish */
    function send(keys, b) {
      var sum = { sent: 0, waiting: 0, failed: [], skipped: [] }, id = S.id, list = keys.slice();
      function step() { return call({ action: 'publish', schoolId: id, keys: list.splice(0, 25) }).then(function (r) { sum.sent += r.sent; sum.waiting += r.waiting; sum.failed = sum.failed.concat(r.failed); sum.skipped = sum.skipped.concat(r.skipped); if (list.length) return step(); }); }
      return busy(b, step()).then(function () { S.picked = {}; report(sum); return loadLib(); }, function () { });
    }
    function pack(kind, options, b) { return busy(b, call({ action: 'package', schoolId: S.id, kind: kind, options: options })).then(function (r) { report(r); return loadLib(); }, function () { }); }
    function withdraw(ids, b) {
      return PaisleyUI.confirm('It leaves the school’s system, along with lesson plans not yet taught and drafts not yet given out. Lessons already taught stay in their records.', { title: 'Withdraw ' + plural(ids.length, 'item') + '?', confirmLabel: 'Withdraw', danger: true }).then(function (ok) {
        if (ok) return busy(b, call({ action: 'withdraw', schoolId: S.id, ids: ids })).then(function (r) { toast(r.sent ? 'Withdrawn.' : 'Will be withdrawn as soon as the school can be reached.'); return loadLib(); }, function () { });
      });
    }
    function settings(s, patch) { return Object.assign({ name: s.name, location: s.location, contactName: s.contactName, contactEmail: s.contactEmail, contactPhone: s.contactPhone, notes: s.notes, board: s.board, scale: s.scale, years: s.years, subjects: s.subjects, subjectNames: (s.subjects || []).map(function (id) { return { id: id, name: subjectName(id) }; }), autopilot: s.autopilot }, patch); }

    function dialog(title, body, foot) {
      var o = document.createElement('div'); o.className = 'modal-overlay open';
      o.innerHTML = '<div class="modal" role="dialog" aria-modal="true" aria-label="' + esc(title) + '"><div class="modal-head"><h3>' + esc(title) + '</h3><button class="modal-close" type="button" data-x aria-label="Close"><i class="fas fa-times"></i></button></div><div class="modal-body">' + body + '</div><div class="modal-foot">' + foot + '</div></div>';
      document.body.appendChild(o);
      function key(e) { if (e.key === 'Escape') close(); }
      function close() { document.removeEventListener('keydown', key); o.remove(); }
      document.addEventListener('keydown', key);
      o.addEventListener('click', function (e) { if (e.target.closest('[data-x]')) close(); });
      var f = o.querySelector('input,textarea,button.btn'); if (f) f.focus();
      return { el: o, close: close };
    }
    /* a new token, or a new end date for the one in use */
    function askTerm(s, renew) {
      var cur = renew && s.tokenExpiresMs || 0, from = Math.max(Date.now(), cur);
      var d = dialog(renew ? 'Token for ' + s.name : 'New token for ' + s.name, '<p style="font-size:.86rem;line-height:1.6;margin-bottom:.9rem">' + (renew ? (cur > Date.now() ? 'It ends ' + esc(dayTime(cur)) + '. Time you add is counted from then; choose Until a date to set any other end.' : cur ? 'It ended ' + esc(dayTime(cur)) + '. Time is counted from now.' : 'It has no end date yet. Time is counted from now.') + ' The school does not need to do anything.' : s.connected || s.tokenId ? 'The token in use stops at once, and the school connects again with the new one. To give more time without that, use Change end date.' : 'The time starts now.') + '</p><div class="form-grid">' +
        termFields(renew ? 'Add' : 'How long it lasts') + '<div class="form-field full"><label for="scTn">Note (optional)</label><input id="scTn" maxlength="200" placeholder="e.g. invoice or payment reference"></div></div>',
        '<button class="btn btn-ghost btn-sm" type="button" data-x>Cancel</button><button class="btn btn-primary btn-sm" type="button" data-save>' + (renew ? 'Save' : 'Make the token') + '</button>');
      var read = termWire(d.el, from);
      d.el.querySelector('[data-save]').onclick = function () {
        busy(this, call({ action: renew ? 'renew' : 'code', schoolId: s.id, term: read(), note: d.el.querySelector('#scTn').value })).then(function (r) {
          d.close(); if (renew) toast('The token now ends ' + dayTime(r.expiresMs) + '.' + (r.told || !s.connected ? '' : ' The school will see it at its next check.')); else showCode(s.name, r.code, r.expiresMs);
          if (S.id === s.id) loadLib();
        }, function () { });
      };
    }
    function revoke(s, b) {
      return PaisleyUI.confirm('The school is disconnected for good and gets nothing new. It keeps what it already released to its teachers. To connect again it needs a new token.', { title: 'End the token of ' + s.name + ' now?', confirmLabel: 'End it now', danger: true }).then(function (ok) {
        if (ok) return busy(b, call({ action: 'revoke', schoolId: s.id })).then(function () { toast('The token has ended.'); if (S.id === s.id) return loadLib(); }, function () { });
      });
    }
    function showCode(name, code, ends) {
      var d = dialog('Connection token for ' + name, '<p style="font-size:.88rem;line-height:1.6;margin-bottom:.9rem">Give this to the school’s administrator privately. They paste it in their own system under <b>Paisley Studio</b>. It is shown <b>only now</b>; if it is lost, make a new one, which also cuts the old connection. It ends <b>' + esc(dayTime(ends)) + '</b>.</p><div class="sc-code" tabindex="0">' + esc(code) + '</div>',
        '<button class="btn btn-ghost btn-sm" type="button" data-x>Done</button><button class="btn btn-primary btn-sm" type="button" data-copy><i class="fas fa-copy"></i> Copy</button>');
      d.el.querySelector('[data-copy]').onclick = function () { navigator.clipboard.writeText(code).then(function () { toast('Copied.'); }, function () { toast('Select the code and copy it.', 'warning'); }); };
    }
    function editSchool(s) {
      s = s || { years: [10, 11], subjects: ['english', 'mathematics', 'physics', 'chemistry', 'biology'], board: 'cambridge', scale: 'letters' };
      var isNew = !s.id;
      function field(id, label, val, extra, full) { return '<div class="form-field' + (full ? ' full' : '') + '"><label for="' + id + '">' + label + '</label><input id="' + id + '" value="' + esc(val || '') + '" ' + (extra || '') + '></div>'; }
      var d = dialog(isNew ? 'Add a school' : 'Edit ' + s.name, '<div class="form-grid">' + field('scName', 'School name', s.name, 'maxlength="100"', true) + field('scLoc', 'Location', s.location, 'maxlength="120"') + field('scCn', 'Contact person', s.contactName, 'maxlength="100"') + field('scCe', 'Contact email', s.contactEmail, 'type="email" maxlength="160"') + field('scCp', 'Contact phone', s.contactPhone, 'type="tel" maxlength="40"') +
        '<div class="form-field full"><label>Years taught</label><div class="sc-opts">' + [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13].map(function (y) { return '<label><input type="checkbox" data-y="' + y + '"' + ((s.years || []).indexOf(y) !== -1 ? ' checked' : '') + '>Year ' + y + '</label>'; }).join('') + '</div></div>' +
        '<div class="form-field full"><label>Subjects</label><div class="sc-opts">' + subjects().map(function (x) { return '<label><input type="checkbox" data-s="' + x.id + '"' + ((s.subjects || []).indexOf(x.id) !== -1 ? ' checked' : '') + '>' + esc(x.name) + '</label>'; }).join('') + '</div></div>' +
        '<div class="form-field"><label for="scBoard">Exam board</label><select id="scBoard">' + Object.keys(BOARDS).map(function (b) { return '<option value="' + b + '"' + (s.board === b ? ' selected' : '') + '>' + BOARDS[b] + '</option>'; }).join('') + '</select></div><div class="form-field"><label for="scScale">Grades</label><select id="scScale"><option value="letters">A* to U</option><option value="numbers"' + (s.scale === 'numbers' ? ' selected' : '') + '>9 to 1</option></select></div>' +
        '<div class="form-field full"><label for="scNotes">Private notes</label><textarea id="scNotes" maxlength="1000">' + esc(s.notes || '') + '</textarea></div>' + (isNew ? termFields('How long its token lasts') : '') + '</div>',
        '<button class="btn btn-ghost btn-sm" type="button" data-x>Cancel</button><button class="btn btn-primary btn-sm" type="button" data-save>' + (isNew ? 'Add and get the token' : 'Save') + '</button>');
      var term = isNew && termWire(d.el, Date.now());
      function v(id) { return d.el.querySelector('#' + id).value; }
      function ticks(sel, k) { return Array.prototype.map.call(d.el.querySelectorAll(sel + ':checked'), function (i) { return i.dataset[k]; }); }
      d.el.querySelector('[data-save]').onclick = function () {
        var subs = ticks('[data-s]', 's');
        busy(this, call({ action: 'save', schoolId: s.id || '', term: term ? term() : undefined, school: { name: v('scName'), location: v('scLoc'), contactName: v('scCn'), contactEmail: v('scCe'), contactPhone: v('scCp'), notes: v('scNotes'), board: v('scBoard'), scale: v('scScale'), years: ticks('[data-y]', 'y').map(Number), subjects: subs, subjectNames: subs.map(function (id) { return { id: id, name: subjectName(id) }; }), autopilot: s.autopilot } }))
          .then(function (r) { d.close(); if (r.code) { open(r.id); showCode(v('scName'), r.code, r.expiresMs); } else { toast('Saved.'); S.lib = null; loadLib(); } }, function () { });
      };
    }

    el.addEventListener('click', function (e) {
      var c = e.target.closest('[data-view2],[data-only]'); if (c) { if (c.dataset.view2) S.view = c.dataset.view2; else S.only = c.dataset.only; paint(); return; }
      var k = e.target.closest('[data-tok]'); if (k) { var ks = S.schools.filter(function (x) { return x.id === k.closest('[data-sid]').dataset.sid; })[0]; if (k.dataset.tok === 'renew') askTerm(ks, true); else revoke(ks, k); return; }
      var o = e.target.closest('[data-open]'); if (o) { open(o.dataset.open); return; }
      var t = e.target.closest('[data-tab]'); if (t) { S.tab = t.dataset.tab; paint(); return; }
      var w = e.target.closest('[data-withdraw]'); if (w) { withdraw([w.dataset.withdraw], w); return; }
      var g = e.target.closest('[data-sug]'); if (g) { send(keysOf(S.lib.suggestions[g.dataset.sug]), g); return; }
      var ins = e.target.closest('[data-ins]');
      if (ins) {
        var x = S.lib.insights[ins.dataset.ins];
        if (x.action === 'publish') send(x.keys, ins); else if (x.action === 'withdraw') withdraw(x.ids, ins); else if (x.action === 'structure') pack('structure', null, ins);
        else if (x.action === 'reportForm') { S.tab = 'forms'; paint(); } else if (x.action === 'suggest') document.getElementById('scNext').scrollIntoView({ behavior: 'smooth' });
        else if (x.action === 'gaps') PaisleyUI.alert(x.gaps.map(function (q) { return subjectName(q.subjectId) + ', Year ' + q.year; }).join('\n'), { title: 'Nothing published yet', type: 'info' });
        else act({ renew: 'renew', code: 'code', resume: 'suspend', retry: 'retry' }[x.action], ins);
        return;
      }
      var b = e.target.closest('button[data-a]'); if (b) act(b.dataset.a, b);
    });
    function keysOf(x) { return x.topics.reduce(function (a, t) { return a.concat(t.keys); }, []).concat(x.added); }
    function act(a, b) {
      var s = school();
      if (a === 'new') return editSchool();
      if (a === 'back') { S.id = null; return paint(); }
      if (a === 'edit') return editSchool(s);
      if (a === 'reload') { S.lib = null; S.libErr = ''; paint(); return loadLib(); }
      if (a === 'clear') { S.picked = {}; return paint(); }
      if (a === 'send') return send(Object.keys(S.picked), b);
      if (a === 'sendall') return send(S.lib.suggestions.reduce(function (l, x) { return l.concat(keysOf(x)); }, []), b);
      if (a === 'retry') return busy(b, call({ action: 'retry', schoolId: s.id })).then(function (r) { report(r); return loadLib(); }, function () { });
      if (a === 'sendstructure') return pack('structure', null, b);
      if (a === 'sendform') { var sec = {}; el.querySelectorAll('[data-sec]').forEach(function (i) { sec[i.dataset.sec] = i.checked; }); return pack('reportForm', { title: el.querySelector('#rfTitle').value, subjectHeading: el.querySelector('#rfHead').value, note: el.querySelector('#rfNote').value, sections: sec }, b); }
      if (a === 'test') return busy(b, call({ action: 'test', schoolId: s.id })).then(function (r) { if (r.ok) toast('Connected. The school answered in ' + (r.ms / 1000).toFixed(1) + ' s and holds ' + plural(r.received, 'item') + '.'); else PaisleyUI.alert('No answer: ' + r.error + '.', { type: 'error', title: 'Not connected' }); }, function () { });
      if (a === 'code') return askTerm(s);
      if (a === 'renew') return askTerm(s, true);
      if (a === 'suspend') {
        var on = s.status === 'suspended';
        return (on ? Promise.resolve(true) : PaisleyUI.confirm('Deliveries stop, and the school’s teachers cannot open Paisley’s lessons or files until you resume. Nothing is deleted.', { title: 'Suspend ' + s.name + '?', confirmLabel: 'Suspend', danger: true })).then(function (ok) { if (ok) return busy(b, call({ action: 'status', schoolId: s.id, status: on ? 'active' : 'suspended' })).then(function (r) { toast(on ? 'Resumed.' : r.told ? 'Suspended.' : 'Suspended. The school will be told when it can be reached.'); return loadLib(); }, function () { }); });
      }
    }
    var typing = null;
    el.addEventListener('input', function (e) {
      if (e.target.dataset.f !== 'find') return;
      S.find = e.target.value; clearTimeout(typing);
      typing = setTimeout(function () { var at = e.target.selectionStart; paint(); var i = el.querySelector('[data-f="find"]'); if (i) { i.focus(); i.setSelectionRange(at, at); } }, 200);
    });
    el.addEventListener('change', function (e) {
      var t = e.target;
      if (t.dataset.f && t.dataset.f !== 'find') { S[t.dataset.f] = t.value; t.blur(); return paint(); }
      if (t.dataset.key) { if (t.checked) S.picked[t.dataset.key] = 1; else delete S.picked[t.dataset.key]; t.blur(); return paint(); }
      if ('topic' in t.dataset) { t.closest('.sc-topic').querySelectorAll('[data-key]').forEach(function (i) { if (t.checked) S.picked[i.dataset.key] = 1; else delete S.picked[i.dataset.key]; }); t.blur(); return paint(); }
      if (t.dataset.a === 'autopilot' || t.dataset.a === 'ahead') {
        var s = school(), ap = { on: el.querySelector('[data-a="autopilot"]').checked, ahead: Number(el.querySelector('[data-a="ahead"]').value) }; t.blur();
        call({ action: 'save', schoolId: s.id, school: settings(s, { autopilot: ap }) }).then(function () { toast(ap.on ? 'Autopilot is on: the next topics go within the hour.' : 'Saved.'); return loadLib(); }, function (er) { fail(er); paint(); });
      }
    });
    paint();
    return { destroy: function () { if (unsubPubs) unsubPubs(); if (unsubTokens) unsubTokens(); } };
  }
  return { mount: mount };
})();
