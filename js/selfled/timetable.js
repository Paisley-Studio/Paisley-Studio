/* =========================================================
   Self-led students: My Timetable.
     SelfLedTimetable.mount(host, { uid, profile, open, onWork })
   The student's own study week, built from the work the Studio Desk has sent.
   mode 'paisley': sessions are placed by priority and kept up to date as work arrives or is handed in.
   mode 'self':    the student places them; new work is offered, never placed without asking.
   Sessions the student adds or moves (by: 'm') are never moved by the planner.
   Saved in studyPlans/{uid} (firestore.rules) and in this browser, so it also works if saving fails.
   Needs selfled.js.
   ========================================================= */
(function (g) {
  'use strict';
  var H = g.SelfLed._h, esc = H.esc, date = H.date, look = H.look;
  var DAY = 864e5, NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  var FIELDS = ['mode', 'days', 'from', 'to', 'wfrom', 'wto', 'len', 'gap', 'hard', 'blocks', 'sig', 'at'];

  var CSS = `
.st-top{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(0,1fr);gap:1.1rem;margin-bottom:1.1rem}
.st-now{position:relative;overflow:hidden;background:#245F5A;color:#fff;border-radius:16px;padding:1.3rem 1.4rem;display:flex;align-items:center;gap:1.1rem;min-height:112px}
.st-now:before{content:"";position:absolute;width:260px;height:260px;border-radius:50%;background:#2f7a73;right:-60px;top:-110px}.st-now>*{position:relative}
.st-now .clk{width:74px;flex:none;text-align:center;font-weight:800;font-size:1.35rem;line-height:1.15;background:rgba(255,255,255,.12);border-radius:12px;padding:.65rem .2rem}.st-now .clk small{display:block;font-size:.72rem;font-weight:700;color:#bfe3dd}
.st-now .m{flex:1;min-width:0}.st-now .m small{font-size:.78rem;font-weight:700;color:#a9dcd5}.st-now .m b{display:block;font-size:1.12rem;line-height:1.3}.st-now .m span{font-size:.84rem;color:#d9efeb}
.st-prog{display:flex;align-items:center;gap:1.1rem}.st-prog svg{width:78px;height:78px;flex:none}.st-prog text{font:800 19px Quicksand,sans-serif;fill:#1b4b47}.st-prog b{display:block;font-size:1rem;color:#1b4b47}.st-prog span{font-size:.82rem;color:#5A6E6A;line-height:1.5}
.st-bar{display:flex;align-items:center;gap:.6rem;flex-wrap:wrap;margin-bottom:.9rem}.st-bar h3{font-size:1.08rem!important;margin-right:auto!important}
.st-ib{width:36px;height:36px;border-radius:7px;border:1px solid rgba(38,51,49,.16);background:#fff;color:#245F5A;cursor:pointer}.st-ib:hover{border-color:#55BFB3}
.st-seg{display:flex;background:#E5F2EF;border-radius:9px;padding:3px}.st-seg button{height:32px;padding:0 .8rem;border:0;border-radius:7px;background:none;color:#3c524e;font:700 .8rem Quicksand,sans-serif;cursor:pointer}.st-seg button[aria-pressed=true]{background:#fff;color:#1b4b47;box-shadow:0 1px 4px rgba(38,51,49,.16)}
.st-menu{position:relative}.st-menu>div{position:absolute;right:0;top:42px;z-index:30;width:236px;background:#fff;border:1px solid rgba(38,51,49,.12);border-radius:12px;box-shadow:0 16px 40px rgba(38,51,49,.18);padding:.4rem}.st-menu>div[hidden]{display:none}
.st-menu>div button{display:flex;align-items:center;gap:.7rem;width:100%;min-height:40px;padding:0 .7rem;border:0;border-radius:8px;background:none;font:700 .86rem Quicksand,sans-serif;color:#263331;cursor:pointer;text-align:left}.st-menu>div button:hover{background:#E5F2EF}.st-menu>div i{width:16px;color:#245F5A}
.st-main{display:grid;grid-template-columns:minmax(0,1fr) 300px;gap:1.1rem;align-items:start}
.st-cal{background:#fff;border:1px solid rgba(38,51,49,.1);border-radius:14px;overflow:hidden}
.st-grid{display:grid;grid-template-columns:52px repeat(7,minmax(0,1fr))}
.st-hd{padding:.6rem .3rem .55rem;text-align:center;font-size:.76rem;font-weight:700;color:#5A6E6A;border-left:1px solid rgba(38,51,49,.07);border-bottom:1px solid rgba(38,51,49,.1)}.st-hd:first-child{border-left:0}.st-hd b{display:grid;place-items:center;width:32px;height:32px;margin:.1rem auto 0;border-radius:50%;font-size:1rem;color:#1b4b47}.st-hd.now b{background:#245F5A;color:#fff}
.st-due{display:block;margin-top:.3rem;font-size:.66rem;font-weight:800;color:#8a4b00;background:#FFF1CC;border-radius:5px;padding:.12rem .3rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.st-hours{position:relative}.st-hours span{position:absolute;right:8px;font-size:.7rem;font-weight:700;color:#7b8f8b;transform:translateY(-50%)}.st-hours span.f{transform:none;margin-top:2px}
.st-col{position:relative;border-left:1px solid rgba(38,51,49,.07);cursor:copy}.st-col .ln{position:absolute;left:0;right:0;border-top:1px solid rgba(38,51,49,.06);pointer-events:none}.st-col .win{position:absolute;left:0;right:0;background:#F1F9F7;pointer-events:none}.st-fold{position:absolute;left:0;right:0;background:#e9f1ef;pointer-events:none}.st-hours .st-fold{display:grid;place-items:center;color:#7b8f8b;font-size:.7rem}.st-col.over{box-shadow:inset 0 0 0 2px #55BFB3}
.st-col .tm{position:absolute;left:0;right:0;border-top:2px solid #D93A2B;z-index:3;pointer-events:none}.st-col .tm:before{content:"";position:absolute;left:-1px;top:-5px;width:8px;height:8px;border-radius:50%;background:#D93A2B}
.st-b{position:absolute;left:4px;right:4px;z-index:2;overflow:hidden;border:0;border-radius:9px;padding:.32rem .45rem;text-align:left;font-family:Quicksand,sans-serif;cursor:grab;touch-action:pan-y;line-height:1.25;transition:box-shadow .15s}.st-b:hover{box-shadow:0 6px 16px rgba(38,51,49,.2)}
.st-b b{display:block;font-size:.74rem;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.st-b span{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;font-size:.7rem;font-weight:600}.st-b.sm span{-webkit-line-clamp:1}
.st-b.done,.st-ag.done{opacity:.62}.st-b.done b,.st-ag.done b{text-decoration:line-through}.st-b.miss{box-shadow:inset 0 0 0 1.5px rgba(184,54,42,.55)}.st-b.drag{opacity:.35}
.st-ghost{position:fixed!important;z-index:500;pointer-events:none;box-shadow:0 14px 30px rgba(38,51,49,.3);left:auto;right:auto}
.st-pr{display:flex;align-items:flex-start;gap:.65rem;padding:.7rem 0;border-top:1px solid rgba(38,51,49,.08);cursor:grab}.st-pr:first-child{border-top:0}.st-pr .sl-ic{width:34px;height:34px;font-size:.85rem}.st-pr .m{flex:1;min-width:0}.st-pr b{display:block;font-size:.85rem;line-height:1.35}.st-pr small{display:block;font-size:.75rem;color:#5A6E6A;line-height:1.45}
.st-lv{display:inline-block;font-size:.69rem;font-weight:800;border-radius:5px;padding:.1rem .42rem;background:#E5F2EF;color:#245F5A;margin-bottom:.2rem}.st-lv.h{background:#FBE3E0;color:#a02c20}.st-lv.m{background:#FFF1CC;color:#7a5600}
.st-pr .ad{flex:none;width:30px;height:30px;border-radius:7px;border:0;background:#E5F2EF;color:#245F5A;cursor:pointer}.st-pr .ad:hover{background:#245F5A;color:#fff}
.st-note{display:flex;align-items:center;gap:.8rem;flex-wrap:wrap;background:#FFF7E0;border-radius:12px;padding:.75rem 1rem;margin-bottom:.9rem;font-size:.87rem;font-weight:600}.st-note span{flex:1;min-width:190px}.st-note.ok{background:#DDF5E8;color:#17523a}
.st-strip{display:grid;grid-template-columns:repeat(7,1fr);gap:.3rem;margin-bottom:.8rem}.st-strip button{border:0;border-radius:10px;padding:.45rem 0;background:#fff;color:#5A6E6A;font:700 .68rem Quicksand,sans-serif;cursor:pointer}.st-strip b{display:block;font-size:1rem;color:#1b4b47}.st-strip i{display:block;width:6px;height:6px;border-radius:50%;margin:.15rem auto 0}.st-strip .has i{background:#55BFB3}.st-strip [aria-pressed=true]{background:#245F5A;color:#c9e8e3}.st-strip [aria-pressed=true] b{color:#fff}
.st-ag{display:flex;align-items:center;gap:.8rem;width:100%;border:0;border-radius:12px;padding:.8rem .9rem;margin-bottom:.6rem;text-align:left;font-family:Quicksand,sans-serif;cursor:pointer}.st-ag .t{width:46px;flex:none;font-weight:800;font-size:.86rem;line-height:1.35}.st-ag .t small{display:block;font-weight:600;font-size:.72rem}.st-ag .m{flex:1;min-width:0}.st-ag b{display:block;font-size:.94rem}.st-ag .m span{font-size:.8rem}
.st-pick{display:grid;grid-template-columns:1fr 1fr;gap:1.1rem;max-width:920px;margin:0 auto}.st-pick button{display:flex;flex-direction:column;align-items:flex-start;position:relative;overflow:hidden;border:1px solid rgba(38,51,49,.12);background:#fff;border-radius:16px;padding:1.6rem;text-align:left;font-family:Quicksand,sans-serif;color:#263331;cursor:pointer;transition:transform .18s,box-shadow .18s}.st-pick button:hover{transform:translateY(-3px);box-shadow:0 14px 30px rgba(36,95,90,.14)}
.st-pick .sl-ic{width:54px;height:54px;border-radius:14px;font-size:1.3rem;margin-bottom:1rem}.st-pick b{display:block;font-size:1.15rem;color:#1b4b47;margin-bottom:.35rem}.st-pick span.d{font-size:.89rem;line-height:1.55;color:#5A6E6A;display:block;margin-bottom:1.1rem}.st-pick em{margin-top:auto;font-style:normal;font-weight:800;font-size:.86rem;color:#245F5A}
.st-intro{text-align:center;max-width:560px;margin:1.2rem auto 1.6rem}.st-intro h2{font-size:1.5rem;font-weight:800;color:#1b4b47;margin-bottom:.4rem!important}.st-intro p{color:#5A6E6A;line-height:1.55;font-size:.94rem}
.st-dlg{border:0;border-radius:16px;padding:0;width:min(520px,calc(100vw - 28px));max-height:92vh;color:#263331;font-family:Quicksand,sans-serif;box-shadow:0 30px 80px rgba(15,26,20,.35)}.st-dlg::backdrop{background:rgba(15,26,20,.5)}.st-dlg form{padding:1.4rem}.st-dlg h3{margin:0 0 .3rem;font-size:1.15rem;font-weight:800;color:#1b4b47;padding-right:2rem}
.st-dlg .x{position:absolute;right:14px;top:14px;border:0;background:none;width:34px;height:34px;border-radius:8px;color:#5A6E6A;cursor:pointer;font-size:1rem}.st-dlg .x:hover{background:#E5F2EF}
.st-dlg fieldset{border:0;padding:0;margin:1.1rem 0 0;min-width:0}.st-dlg legend,.st-dlg .lb{font-size:.84rem;font-weight:800;color:#245F5A;padding:0;margin-bottom:.45rem;display:block}
.st-dlg select,.st-dlg input[type=text],.st-dlg input[type=time]{width:100%;height:40px;padding:0 .7rem;border:1px solid rgba(38,51,49,.18);border-radius:8px;font:600 .9rem Quicksand,sans-serif;background:#fff;color:#263331}.st-dlg select:focus,.st-dlg input:focus{outline:none;border-color:#55BFB3}
.st-row{display:grid;grid-template-columns:1fr 1fr;gap:.7rem}.st-row.three{grid-template-columns:1.4fr 1fr 1fr}
.st-tog{display:flex;flex-wrap:wrap;gap:.4rem}.st-tog label{cursor:pointer}.st-tog input{position:absolute;opacity:0;pointer-events:none}.st-tog span{display:grid;place-items:center;min-width:46px;height:38px;padding:0 .75rem;border-radius:8px;border:1px solid rgba(38,51,49,.16);font-size:.84rem;font-weight:700}.st-tog input:checked+span{background:#245F5A;border-color:#245F5A;color:#fff}.st-tog input:focus-visible+span{outline:3px solid #F5C842}
.st-act{display:flex;flex-wrap:wrap;gap:.55rem;margin-top:1.3rem;align-items:center}.st-act .sp{flex:1}.st-del{border:0;background:none;color:#a02c20;font:800 .84rem Quicksand,sans-serif;cursor:pointer;height:36px;padding:0 .4rem}.st-err{color:#a02c20;font-size:.84rem;font-weight:600;margin-top:.7rem;min-height:1em}
@media(max-width:1180px){.st-main{grid-template-columns:minmax(0,1fr)}.st-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));column-gap:1.4rem}.st-pr:first-child{border-top:1px solid rgba(38,51,49,.08)}}
@media(max-width:760px){.st-top,.st-pick{grid-template-columns:minmax(0,1fr)}.st-now{flex-wrap:wrap}.st-now .sl-btn{width:100%}.st-bar h3{width:100%}.st-seg{order:5;flex:1 1 100%}.st-seg button{flex:1}.st-bar .sl-btn{padding:0 .75rem}.st-menu{margin-left:auto}.st-row.three{grid-template-columns:1fr 1fr}.st-row.three>:first-child{grid-column:1/-1}}
`;
  var styled = false;
  function style() { H.style(); if (styled) return; styled = true; var s = document.createElement('style'); s.textContent = CSS; document.head.appendChild(s); }

  /* ---------- dates and times (days are 'YYYY-MM-DD', times are minutes after midnight) ---------- */
  function two(n) { return (n < 10 ? '0' : '') + n; }
  function dk(d) { return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate()); }
  function dd(k) { var p = k.split('-'); return new Date(+p[0], p[1] - 1, +p[2]); }
  function plus(d, n) { return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); }
  function gapDays(a, b) { return Math.round((new Date(b.getFullYear(), b.getMonth(), b.getDate()) - new Date(a.getFullYear(), a.getMonth(), a.getDate())) / DAY); }
  function monday(d) { return plus(d, -((d.getDay() + 6) % 7)); }
  function hm(m) { return two(Math.floor(m / 60)) + ':' + two(m % 60); }
  function mins(s) { var p = String(s).split(':'); return p[0] * 60 + +p[1]; }
  function nowMin() { var n = new Date(); return n.getHours() * 60 + n.getMinutes(); }
  function shortDay(d) { return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }); }
  function dayWord(d) { var n = gapDays(new Date(), d); return n === 0 ? 'today' : n === 1 ? 'tomorrow' : n > 1 && n < 7 ? NAMES[d.getDay()] : shortDay(d); }
  function long(m) { var h = Math.floor(m / 60), r = m % 60; return (h ? h + ' h' : '') + (h && r ? ' ' : '') + (r || !h ? r + ' min' : ''); }
  function id() { return Math.random().toString(36).slice(2, 10); }

  /* ---------- what matters most ---------- */
  function rank(rows, hard) {
    var today = new Date(), out = [];
    rows.forEach(function (r) {
      var avg = g.SelfLed.average(r.items);
      r.items.forEach(function (i) {
        if (!i.todo && !i.soon) return;
        var s, why, n = i.due ? gapDays(today, i.due) : null, need = 1, ex = i.kind === 'exam';
        if (i.state.k === 'corrections') { s = 90; why = i.state.renewed ? 'Open again for the next part' : 'Sent back to fix'; }
        else if (i.soon) {
          if (n == null || n < 0) return;
          s = n <= 3 ? 78 : n <= 7 ? 64 : n <= 14 ? 46 : 25; why = 'Exam ' + (n < 2 ? dayWord(i.due) : 'on ' + shortDay(i.due)); need = n >= 3 ? 2 : 1;
        }
        else if (i.late) { s = 85 + Math.min(4, -n); why = 'Late, was due ' + shortDay(i.due); }
        else if (n != null) { s = (n <= 0 ? 88 : n === 1 ? 80 : n <= 3 ? 70 : n <= 7 ? 55 : 40) + (ex ? 7 : 0); why = (ex ? 'Exam open, closes ' : 'Due ') + (n < 2 ? dayWord(i.due) : shortDay(i.due)); }
        else { var p = date(i.x.publishedAt || i.x.createdAt), old = p ? Math.max(0, gapDays(p, today)) : 0; s = 30 + Math.min(12, old); why = old > 1 ? 'Sent ' + old + ' days ago' : 'New'; }
        if (avg != null && avg < 60) { s += 10; why += ' · Your average is ' + avg + '%'; }
        if (hard.indexOf(i.key) !== -1) { s += 12; why += ' · You find this hard'; }
        out.push({ i: i, id: i.x.id, key: i.key, s: s, why: why, need: need, type: i.soon ? 'revise' : i.kind === 'assignment' ? 'homework' : i.kind, title: (i.soon ? 'Revise for ' : '') + (i.x.title || i.what) });
      });
    });
    return out.sort(function (a, b) { return b.s - a.s; });
  }
  function level(s) { return s >= 70 ? ['h', 'Do first'] : s >= 45 ? ['m', 'Do soon'] : ['', 'Can wait']; }

  /* ---------- the planner ---------- */
  function hits(blocks, d, s, n, not) { return blocks.filter(function (b) { return b !== not && b.d === d && b.s < s + n && s < b.s + b.n; }); }
  function slots(p, d) {
    if (p.days.indexOf(d.getDay()) === -1) return [];
    var we = d.getDay() === 0 || d.getDay() === 6, t = we ? p.wfrom : p.from, end = we ? p.wto : p.to, out = [];
    for (; t + p.len <= end; t += p.len + p.gap) out.push(t);
    return out;
  }
  function past(b) { var t = dk(new Date()); return b.d < t || (b.d === t && b.s + b.n <= nowMin()); }
  /* A session ticked as done covers its work until the end of that day. If the work is still not handed in, it comes back. */
  function covers(b) { return b.x ? b.d >= dk(new Date()) : !past(b); }
  /* Fill the free study times of the next 14 days, best work first. keepAll: leave every session where it is. */
  function fill(p, rows, keepAll) {
    var today = new Date(), tasks = rank(rows, p.hard), k, items = {};
    rows.forEach(function (r) { r.items.forEach(function (i) { items[i.x.id] = i; }); });
    var keep = p.blocks.filter(function (b) { return keepAll || past(b) || b.x || b.by === 'm'; });
    tasks.forEach(function (t) { t.left = t.need - keep.filter(function (b) { return b.w === t.id && (t.type === 'revise' && b.x || covers(b)); }).length; });
    var added = [];
    for (k = 0; k < 14; k++) {
      var d = plus(today, k), key = dk(d);
      slots(p, d).forEach(function (s) {
        if ((!k && s < nowMin()) || hits(keep, key, s, p.len).length) return;
        var day = keep.filter(function (b) { return b.d === key; }), before = day.filter(function (b) { return b.s < s; }).sort(function (a, b) { return b.s - a.s; })[0], best = null, top = -1e9;
        tasks.forEach(function (t) {
          if (t.left <= 0) return;
          if (t.type === 'revise' && (gapDays(d, t.i.due) < 1 || gapDays(d, t.i.due) > 10 || day.some(function (b) { return b.w === t.id; }))) return;
          var v = t.s - (before && before.k === t.key ? 25 : 0) - (day.filter(function (b) { return b.k === t.key; }).length > 1 ? 25 : 0);
          if (t.i.due && !t.i.late && t.type !== 'revise' && gapDays(d, t.i.due) <= 1) v += 30;   /* last chance before the deadline */
          if (v > top) { top = v; best = t; }
        });
        if (!best) return;
        best.left--;
        var b = { id: id(), d: key, s: s, n: p.len, k: best.key, w: best.id, t: best.title, y: best.type, by: 'p', x: false };
        keep.push(b); added.push(b);
      });
    }
    /* Then one look back a week for each subject that has no session in that week, weakest first. */
    if (!keepAll) [0, 1].forEach(function (w) {
      var from = w ? plus(monday(today), 7) : today, to = plus(monday(today), 7 * (w + 1));
      rows.filter(function (r) { return r.items.some(function (i) { return i.done; }) && !keep.some(function (b) { return b.k === r.key && b.d >= dk(monday(from)) && b.d < dk(to); }); })
        .sort(function (a, b) { return (g.SelfLed.average(a.items) == null ? 101 : g.SelfLed.average(a.items)) - (g.SelfLed.average(b.items) == null ? 101 : g.SelfLed.average(b.items)); })
        .forEach(function (r) {
          for (var d = from; d < to; d = plus(d, 1)) {
            var s = slots(p, d).filter(function (t) { return !(dk(d) === dk(today) && t < nowMin()) && !hits(keep, dk(d), t, p.len).length; })[0];
            if (s != null) { keep.push({ id: id(), d: dk(d), s: s, n: p.len, k: r.key, w: '', t: 'Look back over ' + r.name, y: 'review', by: 'p', x: false }); return; }
          }
        });
    });
    p.blocks = keep;
    return { added: added.length, left: tasks.filter(function (t) { return t.left > 0 && t.type !== 'revise'; }).length };
  }
  /* Changes when work arrives, is handed in, gets a new deadline, or the day changes. */
  function sign(rows, p) { return dk(new Date()) + '|' + rank(rows, p.hard).map(function (t) { return t.id + t.type + (t.i.due ? t.i.due.getTime() : '') + t.i.state.k; }).sort().join(','); }

  /* ---------- saving ---------- */
  function ref(uid) { return db.collection('studyPlans').doc(uid); }
  function local(uid) { try { return JSON.parse(localStorage.getItem('sl-plan-' + uid)); } catch (e) { return null; } }
  async function read(uid) {
    var a = local(uid), b = null;
    try { var s = await ref(uid).get(); if (s.exists) b = s.data(); } catch (e) { console.warn('study plan: using the copy on this device', e && e.code); }
    var p = !a ? b : !b ? a : (b.at || 0) >= (a.at || 0) ? b : a;
    return Object.assign({ mode: '', days: [1, 2, 3, 4, 5, 6], from: 960, to: 1125, wfrom: 600, wto: 765, len: 45, gap: 10, hard: [], blocks: [], sig: '', at: 0 }, p || {});
  }

  /* ---------- the page ---------- */
  function mount(host, o) {
    style();
    if (host._st) { host._st(); return; }
    var P = null, rows = [], week = monday(new Date()), sel = dk(new Date()), msg = null, all = false, small = matchMedia('(max-width:760px)'), saveT = null, saved = '', busy = false;
    host.innerHTML = '<div class="sl"><div class="sl-sk" style="height:112px;margin-bottom:1.1rem"></div><div class="sl-sk" style="height:520px"></div></div>';

    function save() {
      var old = dk(plus(new Date(), -35));
      P.blocks = P.blocks.filter(function (b) { return b.d >= old; }).slice(-400); P.at = Date.now();
      try { localStorage.setItem('sl-plan-' + o.uid, JSON.stringify(P)); } catch (e) { /* storage is off */ }
      clearTimeout(saveT);
      saveT = setTimeout(async function () {
        var data = {}; FIELDS.forEach(function (f) { data[f] = P[f]; });
        try { await ref(o.uid).set(data); saved = 'Saved'; } catch (e) { console.warn('study plan not saved online', e && e.code); saved = 'Saved on this device'; }
        var s = host.querySelector('[data-saved]'); if (s) s.textContent = saved;
      }, 600);
    }
    function item(b) { var f = null; if (b.w) rows.forEach(function (r) { r.items.forEach(function (i) { if (i.x.id === b.w) f = i; }); }); return f; }
    function done(b) { var i = b.y === 'revise' ? null : item(b); return !!b.x || !!(i && i.done); }
    function subj(k) { return k ? lmzSubjectLabel(k) : 'My own'; }
    function tone(b) { return b.k ? look(b.k).tone : 'tn0'; }
    var KIND = { lesson: 'Lesson', homework: 'Homework', exam: 'Exam', revise: 'Revision', review: 'Look back', own: 'My own' };

    async function load(again) {
      if (busy) return; busy = true;
      try {
        var l = H.live();
        rows = !again && l.uid === o.uid && l.rows.length && Date.now() - l.at < 120000 ? l.rows : await H.loadAll(o.uid, o.profile);
        H.setWork(o.uid, rows); if (o.onWork) o.onWork(rows);
        var fresh = !P; if (fresh) P = await read(o.uid);
        keepUp(); if (fresh) toNext();
        draw();
      } catch (e) { console.error(e); if (!P) host.innerHTML = '<div class="sl"><section class="sl-box">' + H.none('fa-triangle-exclamation', 'Could not load your timetable', 'Check your connection and refresh the page.') + '</section></div>'; }
      busy = false;
    }
    /* In Paisley mode the plan follows the work. If a subject failed to load, leave the plan alone. */
    function keepUp() {
      if (P.mode !== 'paisley' || rows.some(function (r) { return r.failed; })) return;
      var s = sign(rows, P); if (s === P.sig) return;
      var had = {}, first = !P.sig; P.blocks.forEach(function (b) { had[b.w] = 1; });
      var n = fill(P, rows, false); P.sig = s; save();
      var fresh = {}; P.blocks.forEach(function (b) { if (b.w && !had[b.w]) fresh[b.w] = 1; });
      var c = Object.keys(fresh).length;
      if (!first) msg = c ? { ok: 1, t: 'Your timetable was updated with ' + H.plural(c, 'new piece') + ' of work.' } : null;
      if (n.left) msg = { set: 1, t: H.plural(n.left, 'piece') + ' of work did not fit in the next two weeks. Give yourself more study time to fit everything in.' };
    }
    function toNext() {
      var n = P.blocks.filter(function (b) { return !past(b) && !done(b); }).map(function (b) { return b.d; }).sort()[0];
      week = monday(new Date()); if (n && n > dk(plus(week, 6))) week = monday(dd(n));
    }
    host._st = function () { if (P) draw(); load(); };

    /* ---- first visit ---- */
    function drawPick() {
      host.innerHTML = '<div class="sl"><div class="st-intro"><h2>Plan your study week</h2><p>Your timetable uses the lessons, homework and exams sent to you, and puts the most important ones first. You can change your mind at any time.</p></div><div class="st-pick">' +
        '<button type="button" data-mode="paisley"><span class="sl-ic tn1"><i class="fas fa-wand-magic-sparkles"></i></span><b>Paisley plans it for me</b><span class="d">Tell us when you can study. We place your work by deadline and by the subjects you need most, and update it as new work arrives.</span><em>Make my timetable <i class="fas fa-arrow-right"></i></em></button>' +
        '<button type="button" data-mode="self"><span class="sl-ic tn2"><i class="fas fa-pen-ruler"></i></span><b>I will plan it myself</b><span class="d">Start with an empty week. We show you what matters most, and you drag each piece to the time you want.</span><em>Start with an empty week <i class="fas fa-arrow-right"></i></em></button></div></div>';
    }

    /* ---- main screen ---- */
    function draw() {
      if (!P.mode) return drawPick();
      var today = dk(new Date()), days = [], k; for (k = 0; k < 7; k++) days.push(plus(week, k));
      var inWeek = P.blocks.filter(function (b) { return b.d >= dk(week) && b.d <= dk(days[6]); }), dn = inWeek.filter(done).length, total = inWeek.reduce(function (t, b) { return t + b.n; }, 0), pct = inWeek.length ? Math.round(dn / inWeek.length * 100) : 0;
      var next = P.blocks.filter(function (b) { return !past(b) && !done(b); }).sort(function (a, b) { return a.d < b.d ? -1 : a.d > b.d ? 1 : a.s - b.s; })[0], on = next && next.d === today && next.s <= nowMin();
      var tasks = rank(rows, P.hard), C = 2 * Math.PI * 32;
      function planned(t) { return P.blocks.filter(function (b) { return b.w === t.id && covers(b); }).sort(function (a, b) { return a.d < b.d ? -1 : a.d > b.d ? 1 : a.s - b.s; })[0]; }
      var loose = tasks.filter(function (t) { return !planned(t); }), isNow = dk(week) === dk(monday(new Date()));

      var h = '<div class="sl"><div class="st-top"><section class="st-now">' + (next ?
        '<div class="clk">' + hm(next.s) + '<small>' + esc(gapDays(new Date(), dd(next.d)) < 2 ? (next.d === today ? 'Today' : 'Tomorrow') : shortDay(dd(next.d)).slice(0, -4)) + '</small></div><div class="m"><small>' + (on ? 'On now, until ' + hm(next.s + next.n) : 'Next session, ' + long(next.n)) + '</small><b>' + esc(next.t) + '</b><span>' + esc(subj(next.k)) + ' · ' + KIND[next.y] + '</span></div><button type="button" class="sl-btn gold" data-go="' + next.id + '">' + (item(next) || next.k ? '<i class="fas fa-play" aria-hidden="true"></i> Start' : 'Open') + '</button>'
        : '<div class="m"><small>Next session</small><b>Nothing planned yet</b><span>' + (tasks.length ? 'Drag a piece of work into your week, or press the plus beside it.' : 'You are up to date. New work will show here.') + '</span></div>') + '</section>' +
        '<section class="sl-box st-prog" style="margin:0"><svg viewBox="0 0 78 78" role="img" aria-label="' + pct + '% of this week done"><circle cx="39" cy="39" r="32" fill="none" stroke="#E5F2EF" stroke-width="8"/><circle cx="39" cy="39" r="32" fill="none" stroke="#55BFB3" stroke-width="8" stroke-linecap="round" stroke-dasharray="' + C + '" stroke-dashoffset="' + C * (1 - pct / 100) + '" transform="rotate(-90 39 39)"' + (pct ? '' : ' opacity="0"') + '/><text x="39" y="46" text-anchor="middle">' + pct + '%</text></svg><div><b>' + dn + ' of ' + H.plural(inWeek.length, 'session') + ' done</b><span>' + (total ? long(total) + ' planned ' + (isNow ? 'this week' : 'in this week') : 'No study time planned in this week') + '<br><span data-saved>' + (saved || (P.at ? 'Saved' : '')) + '</span></span></div></section></div>';

      if (msg) h += '<div class="st-note' + (msg.ok ? ' ok' : '') + '" role="status"><span>' + esc(msg.t) + '</span>' + (msg.set ? '<button type="button" class="sl-btn sm" data-a="set">Add study time</button>' : '') + '<button type="button" class="sl-btn sm soft" data-a="ok">OK</button></div>';
      else if (P.mode === 'self' && loose.length) h += '<div class="st-note"><span>' + H.plural(loose.length, 'piece') + ' of work ' + (loose.length === 1 ? 'is' : 'are') + ' not in your timetable yet.</span><button type="button" class="sl-btn sm" data-a="fit">Fit them in for me</button></div>';

      h += '<div class="st-bar"><h3>' + days[0].toLocaleDateString('en-GB', { day: 'numeric', month: 'long' }) + ' to ' + days[6].toLocaleDateString('en-GB', { day: 'numeric', month: 'long' }) + '</h3>' +
        '<button type="button" class="st-ib" data-a="prev" aria-label="Week before"><i class="fas fa-chevron-left"></i></button>' + (isNow ? '' : '<button type="button" class="sl-btn soft" data-a="this">This week</button>') + '<button type="button" class="st-ib" data-a="next" aria-label="Week after"><i class="fas fa-chevron-right"></i></button>' +
        '<div class="st-seg" role="group" aria-label="Who plans the week"><button type="button" data-mode="paisley" aria-pressed="' + (P.mode === 'paisley') + '">Paisley plans</button><button type="button" data-mode="self" aria-pressed="' + (P.mode === 'self') + '">I plan</button></div>' +
        '<button type="button" class="st-ib" data-a="set" aria-label="Study times and settings" title="Study times and settings"><i class="fas fa-sliders"></i></button>' +
        '<div class="st-menu"><button type="button" class="sl-btn" data-a="dl" aria-haspopup="true"><i class="fas fa-download" aria-hidden="true"></i> Download</button><div hidden><button type="button" data-a="pdf"><i class="fas fa-file-pdf"></i> PDF to print</button><button type="button" data-a="png"><i class="fas fa-image"></i> Picture</button><button type="button" data-a="ics"><i class="fas fa-calendar-plus"></i> Phone calendar file</button></div></div></div>';

      h += '<div class="st-main"><div>' + (small.matches ? agenda(days, inWeek) : grid(days, inWeek)) + '</div><section class="sl-box" style="margin:0"><h3>What matters most</h3><p class="sl-sub">' + (small.matches ? 'Press the plus to add a piece to your week.' : 'Drag a piece into your week, or press the plus.') + '</p><div class="st-list">' +
        (tasks.length ? tasks.slice(0, all ? 99 : 7).map(function (t) {
          var l = level(t.s), b = planned(t);
          return '<div class="st-pr" data-t="' + esc(t.id) + '">' + g.SelfLed.tile(t.key) + '<div class="m"><span class="st-lv ' + l[0] + '">' + l[1] + '</span><b>' + esc(t.title) + '</b><small>' + esc(subj(t.key)) + ' · ' + esc(t.why) + '</small>' + (b ? '<small><i class="fas fa-circle-check" style="color:#2f7a73"></i> Planned ' + esc(dayWord(dd(b.d))) + ', ' + hm(b.s) + '</small>' : '') + '</div>' +
            (b ? '' : '<button type="button" class="ad" data-add="' + esc(t.id) + '" aria-label="Add ' + esc(t.title) + ' to the next free time" title="Add to the next free time"><i class="fas fa-plus"></i></button>') + '</div>';
        }).join('') : H.none('fa-circle-check', 'Nothing waiting', 'New work shows here in order of importance.')) + '</div>' + (tasks.length > 7 ? '<button type="button" class="sl-btn sm soft" data-a="all" style="margin-top:.7rem">' + (all ? 'Show fewer' : 'Show all ' + tasks.length) + '</button>' : '') + '</section></div></div>';
      host.innerHTML = h;
    }
    function dueOn(k) { var out = []; rows.forEach(function (r) { r.items.forEach(function (i) { if ((i.todo || i.soon) && i.due && dk(i.due) === k) out.push(i); }); }); return out; }
    function dueChip(k) { var l = dueOn(k); return l.length ? '<span class="st-due" title="' + esc(l.map(function (i) { return i.subject + ': ' + (i.x.title || i.what); }).join('\n')) + '">' + (l.length === 1 ? (l[0].kind === 'exam' ? 'Exam: ' : 'Due: ') + esc(l[0].subject) : l.length + ' due') + '</span>' : ''; }
    /* The hours to show. Hours nobody uses, two or more in a row, fold into a thin band.
       y(minute) gives the position and back(position) the minute, for a given height of one minute. */
    var PX = 1.4, FOLD = 22, ax = null;
    function axis(list, days, px, fold) {
      var used = {}, a = 24, z = 0, h, k;
      function use(s, e) { for (var q = Math.floor(s / 60); q < Math.ceil(e / 60); q++) { used[q] = 1; a = Math.min(a, q); z = Math.max(z, q + 1); } }
      days.forEach(function (d) { if (P.days.indexOf(d.getDay()) !== -1) { var we = d.getDay() % 6 === 0; use(we ? P.wfrom : P.from, we ? P.wto : P.to); } });
      list.forEach(function (b) { use(b.s, b.s + b.n); });
      if (z <= a) use(960, 1140);
      while (z - a < 4) { if (z < 24) used[z++] = 1; else used[--a] = 1; }
      var bits = [], top = 0;
      for (h = a; h < z; h = k) {
        k = h + 1; if (!used[h]) while (k < z && !used[k]) k++;
        var f = !used[h] && k - h > 1; if (!f) k = h + 1;
        bits.push({ a: h * 60, z: k * 60, top: top, tall: f ? fold : 60 * px, f: f }); top += f ? fold : 60 * px;
      }
      return { bits: bits, tall: top,
        y: function (m) { var q = bits.filter(function (x) { return m <= x.z; })[0] || bits[bits.length - 1]; return q.top + Math.max(0, m - q.a) / (q.z - q.a) * q.tall; },
        back: function (v) { var q = bits.filter(function (x) { return v <= x.top + x.tall; })[0] || bits[bits.length - 1]; return q.a + Math.max(0, v - q.top) / q.tall * (q.z - q.a); } };
    }
    function grid(days, list) {
      var lines = '', hours = '', today = dk(new Date()), tall, Y; ax = axis(list, days, PX, FOLD); tall = ax.tall; Y = ax.y;
      ax.bits.forEach(function (q, n) {
        if (q.f) { lines += '<div class="st-fold" style="top:' + q.top + 'px;height:' + q.tall + 'px"></div>'; hours += '<div class="st-fold" style="top:' + q.top + 'px;height:' + q.tall + 'px"><i class="fas fa-ellipsis"></i></div>'; return; }
        var after = !n || ax.bits[n - 1].f; hours += '<span' + (after ? ' class="f"' : '') + ' style="top:' + q.top + 'px">' + hm(q.a) + '</span>'; if (n) lines += '<div class="ln" style="top:' + q.top + 'px"></div>';
      });
      return '<div class="st-cal"><div class="st-grid"><div class="st-hd"></div>' + days.map(function (d) { var k = dk(d); return '<div class="st-hd' + (k === today ? ' now' : '') + '">' + NAMES[d.getDay()].slice(0, 3) + '<b>' + d.getDate() + '</b>' + dueChip(k) + '</div>'; }).join('') +
        '<div class="st-hours" style="height:' + tall + 'px">' + hours + '</div>' + days.map(function (d) {
          var k = dk(d), we = d.getDay() % 6 === 0, a = we ? P.wfrom : P.from, z = we ? P.wto : P.to, n = nowMin();
          return '<div class="st-col" data-d="' + k + '" style="height:' + tall + 'px">' + (P.days.indexOf(d.getDay()) !== -1 ? '<div class="win" style="top:' + Y(a) + 'px;height:' + (Y(z) - Y(a)) + 'px"></div>' : '') + lines + (k === today && n > ax.bits[0].a && n < ax.bits[ax.bits.length - 1].z ? '<div class="tm" style="top:' + Y(n) + 'px"></div>' : '') +
            list.filter(function (b) { return b.d === k; }).map(function (b) { return '<button type="button" class="st-b ' + tone(b) + (done(b) ? ' done' : past(b) ? ' miss' : '') + (b.n < 45 ? ' sm' : '') + '" data-b="' + b.id + '" style="top:' + Y(b.s) + 'px;height:' + (b.n * PX - 2) + 'px" title="' + esc(hm(b.s) + ' to ' + hm(b.s + b.n) + ', ' + subj(b.k) + ': ' + b.t) + '"><b>' + (done(b) ? '<i class="fas fa-check"></i> ' : '') + esc(subj(b.k)) + '</b><span>' + esc(b.t) + '</span></button>'; }).join('') + '</div>';
        }).join('') + '</div></div>';
    }
    function agenda(days, list) {
      if (sel < dk(days[0]) || sel > dk(days[6])) sel = dk(week) === dk(monday(new Date())) ? dk(new Date()) : dk(days[0]);
      var day = list.filter(function (b) { return b.d === sel; }).sort(function (a, b) { return a.s - b.s; }), due = dueOn(sel);
      return '<div class="st-strip">' + days.map(function (d) { var k = dk(d); return '<button type="button" data-day="' + k + '" class="' + (list.some(function (b) { return b.d === k; }) ? 'has' : '') + '" aria-pressed="' + (k === sel) + '">' + NAMES[d.getDay()].slice(0, 3) + '<b>' + d.getDate() + '</b><i></i></button>'; }).join('') + '</div>' +
        (due.length ? '<div class="st-note"><span>' + due.map(function (i) { return esc(i.subject) + ': ' + esc(i.x.title || i.what) + (i.soon ? ' opens' : ' is due'); }).join('<br>') + '</span></div>' : '') +
        (day.length ? day.map(function (b) { return '<button type="button" class="st-ag ' + tone(b) + (done(b) ? ' done' : '') + '" data-b="' + b.id + '"><span class="t">' + hm(b.s) + '<small>' + long(b.n) + '</small></span><span class="m"><b>' + esc(b.t) + '</b><span>' + esc(subj(b.k)) + ' · ' + (done(b) ? 'Done' : past(b) ? 'Missed' : KIND[b.y]) + '</span></span><i class="fas fa-chevron-right" aria-hidden="true"></i></button>'; }).join('') : '<section class="sl-box" style="margin-bottom:.6rem">' + H.none('fa-mug-hot', 'Free day', 'Nothing planned for ' + esc(dayWord(dd(sel))) + '.') + '</section>') +
        '<button type="button" class="sl-btn soft" data-a="new" style="width:100%"><i class="fas fa-plus" aria-hidden="true"></i> Add a session</button>';
    }

    /* ---- changing sessions ---- */
    function byId(x) { return P.blocks.filter(function (b) { return b.id === x; })[0]; }
    function task(x) { return rank(rows, P.hard).filter(function (t) { return t.id === x; })[0]; }
    function fromTask(t, d, s, n) { return { id: id(), d: d, s: s, n: n || P.len, k: t.key, w: t.id, t: t.title, y: t.type, by: 'm', x: false }; }
    function change() { save(); draw(); }
    function start(b) {
      var i = item(b);
      if (!i) return b.k ? o.open('classroom', b.k) : edit(b);
      H.openItem(i, o, function () { load(true); });
    }
    function nextFree(t) {
      for (var k = 0; k < 21; k++) { var d = plus(new Date(), k), s = slots(P, d).filter(function (x) { return !(k === 0 && x < nowMin()) && !hits(P.blocks, dk(d), x, P.len).length; })[0]; if (s != null) return fromTask(t, dk(d), s); }
      return null;
    }
    /* Drop onto a free time, or swap with the one session already there. */
    function place(b, d, s) {
      var h = hits(P.blocks, d, s, b.n, b), old = P.blocks.indexOf(b) !== -1;
      if (h.length === 1 && old) {
        var a = h[0], to = { d: a.d, s: a.s }, back = { d: b.d, s: b.s }, rest = P.blocks.filter(function (x) { return x !== a && x !== b; });
        if (!hits(rest, to.d, to.s, b.n).length && !hits(rest, back.d, back.s, a.n).length && !(to.d === back.d && Math.abs(to.s - back.s) < Math.max(a.n, b.n))) { Object.assign(b, to, { by: 'm' }); Object.assign(a, back, { by: 'm' }); return change(); }
      }
      if (h.length) { msg = { t: 'That time is taken by ' + h[0].t + '. Choose a free time.' }; return draw(); }
      b.d = d; b.s = s; b.by = 'm'; if (!old) P.blocks.push(b);
      msg = null; change();
    }

    /* ---- dialogs ---- */
    function dialog(html, ready) {
      var d = document.createElement('dialog'); d.className = 'st-dlg sl';
      d.innerHTML = '<form method="dialog"><button type="button" class="x" data-x aria-label="Close"><i class="fas fa-xmark"></i></button>' + html + '</form>';
      document.body.appendChild(d);
      d.addEventListener('close', function () { d.remove(); });
      d.addEventListener('click', function (e) { if (e.target === d || e.target.closest('[data-x]')) d.close(); });
      ready(d, d.querySelector('form')); d.showModal();
    }
    function dayOptions(at) { var h = '', f = plus(new Date(), 0), k; if (at < dk(f)) h += '<option value="' + at + '" selected>' + esc(shortDay(dd(at))) + '</option>'; for (k = 0; k < 28; k++) { var d = plus(f, k), v = dk(d); h += '<option value="' + v + '"' + (v === at ? ' selected' : '') + '>' + (k === 0 ? 'Today' : k === 1 ? 'Tomorrow' : shortDay(d)) + '</option>'; } return h; }
    function lenOptions(n) { var l = [15, 20, 30, 45, 60, 75, 90, 120]; if (l.indexOf(n) === -1) l.push(n); return l.sort(function (a, b) { return a - b; }).map(function (x) { return '<option value="' + x + '"' + (x === n ? ' selected' : '') + '>' + long(x) + '</option>'; }).join(''); }
    function whenFields(d, s, n) { return '<fieldset class="st-row three"><label><span class="lb">Day</span><select name="d">' + dayOptions(d) + '</select></label><label><span class="lb">Starts</span><input type="time" name="s" step="300" required value="' + hm(s) + '"></label><label><span class="lb">Length</span><select name="n">' + lenOptions(n) + '</select></label></fieldset>'; }
    function readWhen(f, not) {
      var s = mins(f.s.value), n = +f.n.value; if (!f.s.value || isNaN(s)) return 'Choose a start time.';
      if (s + n > 1440) return 'That session runs past midnight. Choose an earlier time.';
      var h = hits(P.blocks, f.d.value, s, n, not); if (h.length) return 'That time is taken by ' + h[0].t + '.';
      return { d: f.d.value, s: s, n: n };
    }
    function edit(b) {
      var i = item(b), dn = done(b), auto = i && i.done && b.y !== 'revise';
      dialog('<h3>' + esc(b.t) + '</h3><p class="sl-sub">' + esc(subj(b.k)) + ' · ' + KIND[b.y] + (i && i.due && !i.done ? ' · ' + (i.soon ? 'Exam ' : 'Due ') + esc(dayWord(i.due)) : '') + (auto ? ' · Handed in' : '') + '</p>' + whenFields(b.d, b.s, b.n) + '<div class="st-err" role="alert"></div><div class="st-act"><button type="button" class="st-del" data-del>Remove</button><span class="sp"></span>' +
        (auto ? '' : '<button type="button" class="sl-btn soft" data-done>' + (dn ? 'Not done yet' : 'Mark done') + '</button>') + (b.k ? '<button type="button" class="sl-btn soft" data-open>Open work</button>' : '') + '<button type="submit" class="sl-btn">Save</button></div>', function (d, f) {
        d.querySelector('[data-del]').onclick = function () { d.close(); P.blocks = P.blocks.filter(function (x) { return x !== b; }); change(); };
        var a = d.querySelector('[data-done]'); if (a) a.onclick = function () { b.x = !b.x; d.close(); change(); };
        var w = d.querySelector('[data-open]'); if (w) w.onclick = function () { d.close(); start(b); };
        f.onsubmit = function (e) { var v = readWhen(f, b); if (typeof v === 'string') { e.preventDefault(); d.querySelector('.st-err').textContent = v; return; } if (v.d !== b.d || v.s !== b.s || v.n !== b.n) { Object.assign(b, v, { by: 'm' }); change(); } };
      });
    }
    function add(d, s) {
      var tasks = rank(rows, P.hard);
      dialog('<h3>Add a session</h3><fieldset><label><span class="lb">What will you do?</span><select name="w">' + (tasks.length ? '<optgroup label="Work sent to you, most important first">' + tasks.map(function (t) { return '<option value="t:' + esc(t.id) + '">' + esc(subj(t.key) + ': ' + t.title) + '</option>'; }).join('') + '</optgroup>' : '') +
        '<optgroup label="Look back over a subject">' + rows.map(function (r) { return '<option value="r:' + esc(r.key) + '">' + esc(r.name) + '</option>'; }).join('') + '</optgroup><option value="own">Something else</option></select></label></fieldset><fieldset data-own hidden><label><span class="lb">Name it</span><input type="text" name="t" maxlength="80" placeholder="For example, reading or football practice"></label></fieldset>' +
        whenFields(d, s, P.len) + '<div class="st-err" role="alert"></div><div class="st-act"><span class="sp"></span><button type="submit" class="sl-btn">Add</button></div>', function (g0, f) {
        function own() { g0.querySelector('[data-own]').hidden = f.w.value !== 'own'; } f.w.onchange = own; own();
        f.onsubmit = function (e) {
          var v = readWhen(f), w = f.w.value, er = typeof v === 'string' ? v : w === 'own' && !f.t.value.trim() ? 'Give your session a name.' : '';
          if (er) { e.preventDefault(); g0.querySelector('.st-err').textContent = er; return; }
          var b = w === 'own' ? { id: id(), k: '', w: '', t: f.t.value.trim(), y: 'own', by: 'm', x: false } : w[0] === 'r' ? { id: id(), k: w.slice(2), w: '', t: 'Look back over ' + subj(w.slice(2)), y: 'review', by: 'm', x: false } : fromTask(task(w.slice(2)), v.d, v.s, v.n);
          P.blocks.push(Object.assign(b, v)); msg = null; change();
        };
      });
    }
    function settings(mode) {
      var first = !P.mode;
      function tog(name, list, on, type) { return '<div class="st-tog">' + list.map(function (x) { return '<label><input type="' + (type || 'checkbox') + '" name="' + name + '" value="' + esc(x[0]) + '"' + (on(x[0]) ? ' checked' : '') + '><span>' + esc(x[1]) + '</span></label>'; }).join('') + '</div>'; }
      dialog('<h3>' + (first ? 'When can you study?' : 'Study times and settings') + '</h3><p class="sl-sub">' + (mode === 'paisley' ? 'We place your work inside these times.' : 'These times are shaded in your week.') + '</p>' +
        '<fieldset><legend>Study days</legend>' + tog('days', [1, 2, 3, 4, 5, 6, 0].map(function (n) { return [n, NAMES[n].slice(0, 3)]; }), function (n) { return P.days.indexOf(n) !== -1; }) + '</fieldset>' +
        '<fieldset class="st-row"><label><span class="lb">Weekdays from</span><input type="time" name="from" step="300" required value="' + hm(P.from) + '"></label><label><span class="lb">to</span><input type="time" name="to" step="300" required value="' + hm(P.to) + '"></label><label><span class="lb">Weekend from</span><input type="time" name="wfrom" step="300" required value="' + hm(P.wfrom) + '"></label><label><span class="lb">to</span><input type="time" name="wto" step="300" required value="' + hm(P.wto) + '"></label></fieldset>' +
        '<fieldset><legend>One session lasts</legend>' + tog('len', [[30, '30 min'], [45, '45 min'], [60, '1 hour']], function (n) { return n === P.len; }, 'radio') + '</fieldset><fieldset><legend>Break between sessions</legend>' + tog('gap', [[5, '5 min'], [10, '10 min'], [15, '15 min']], function (n) { return n === P.gap; }, 'radio') + '</fieldset>' +
        (rows.length ? '<fieldset><legend>Subjects you find hard (they get more priority)</legend>' + tog('hard', rows.map(function (r) { return [r.key, r.name]; }), function (k) { return P.hard.indexOf(k) !== -1; }) + '</fieldset>' : '') +
        '<div class="st-err" role="alert"></div><div class="st-act">' + (P.blocks.length ? '<button type="button" class="st-del" data-clear>Clear all coming sessions</button>' : '') + '<span class="sp"></span><button type="submit" class="sl-btn">' + (first ? 'Make my timetable' : 'Save') + '</button></div>', function (d, f) {
        function vals(n) { return Array.prototype.map.call(f.querySelectorAll('[name=' + n + ']:checked'), function (x) { return x.value; }); }
        var c = d.querySelector('[data-clear]'); if (c) c.onclick = function () {
          if (!c.dataset.sure) { c.dataset.sure = 1; c.textContent = 'Press again to clear them'; return; }
          d.close(); P.blocks = P.blocks.filter(past); if (P.mode === 'paisley') { P.sig = ''; keepUp(); } change();
        };
        f.onsubmit = function (e) {
          var v = { days: vals('days').map(Number), from: mins(f.from.value), to: mins(f.to.value), wfrom: mins(f.wfrom.value), wto: mins(f.wto.value), len: +vals('len')[0] || P.len, gap: +vals('gap')[0] || P.gap, hard: vals('hard') };
          var wd = v.days.some(function (n) { return n % 6; }), we = v.days.some(function (n) { return n % 6 === 0; });
          var er = !v.days.length ? 'Choose at least one day.' : (wd && !(v.to - v.from >= v.len)) ? 'Weekday study time must fit at least one session.' : (we && !(v.wto - v.wfrom >= v.len)) ? 'Weekend study time must fit at least one session.' : '';
          if (er) { e.preventDefault(); d.querySelector('.st-err').textContent = er; return; }
          Object.assign(P, v, { mode: mode, sig: '' }); msg = null; keepUp(); if (first) toNext(); change();
        };
      });
    }

    /* ---- downloads ---- */
    function file(blob, name) { var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000); }
    async function picture() {
      try { await Promise.all([document.fonts.load('700 24px Quicksand'), document.fonts.load('800 24px Quicksand')]); } catch (e) { /* falls back to sans-serif */ }
      var W = 2340, T = 1654, c = document.createElement('canvas'), x = c.getContext('2d'), k, days = []; c.width = W; c.height = T;
      for (k = 0; k < 7; k++) days.push(plus(week, k));
      var list = P.blocks.filter(function (b) { return b.d >= dk(week) && b.d <= dk(days[6]); }), X = 130, Y = 330, cw = (W - X - 60) / 7, r1 = axis(list, days, 1, 0).bits.filter(function (q) { return !q.f; }).length, folds = axis(list, days, 1, 0).bits.length - r1, ph = (T - Y - 90 - folds * 44) / (r1 * 60), A = axis(list, days, ph, 44);
      function box(a, b, w, h, q, col) { x.fillStyle = col; x.beginPath(); x.roundRect(a, b, w, h, q); x.fill(); }
      function text(s, a, b, size, col, wt, w, lines) {
        x.font = (wt || 700) + ' ' + size + 'px Quicksand, sans-serif'; x.fillStyle = col; var out = [], cur = '';
        if (w) { String(s).split(' ').forEach(function (z) { var tr = cur ? cur + ' ' + z : z; if (x.measureText(tr).width > w && cur) { out.push(cur); cur = z; } else cur = tr; }); out.push(cur); } else out = [s];
        var cut = out.length > (lines || 1); out = out.slice(0, lines || 1);
        out.forEach(function (l, n) { if (w) { if (cut && n === out.length - 1) l += '…'; while (x.measureText(l).width > w && l.length > 2) l = l.slice(0, l.slice(-1) === '…' ? -2 : -1).trim() + '…'; } x.fillText(l, a, b + n * size * 1.22); });
      }
      x.fillStyle = '#F1F9F7'; x.fillRect(0, 0, W, T); x.fillStyle = '#245F5A'; x.fillRect(0, 0, W, 170);
      text((o.profile.name || 'My') + (o.profile.name ? ': study timetable' : ' study timetable'), 60, 82, 50, '#fff', 800, 1500);
      text(days[0].toLocaleDateString('en-GB', { day: 'numeric', month: 'long' }) + ' to ' + days[6].toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }), 60, 132, 30, '#bfe3dd');
      x.textAlign = 'right'; text('Paisley Studio', W - 60, 82, 38, '#fff', 800); text(H.plural(list.length, 'session') + ', ' + long(list.reduce(function (n, b) { return n + b.n; }, 0)), W - 60, 132, 28, '#bfe3dd'); x.textAlign = 'left';
      box(X, Y, W - X - 60, T - Y - 90, 0, '#fff');
      A.bits.forEach(function (q) { if (q.f) box(X, Y + q.top, W - X - 60, q.tall, 0, '#e9f1ef'); else { x.fillStyle = '#dfeae7'; x.fillRect(X, Y + q.top, W - X - 60, 2); text(hm(q.a), 46, Y + q.top + 24, 25, '#5A6E6A'); } });
      var tone = { tn0: ['#E0F3F0', '#1f6f67'], tn1: ['#FFF1CC', '#8a6200'], tn2: ['#E4EEFB', '#2b5f9e'], tn3: ['#FBE7E3', '#a8412f'], tn4: ['#ECE8FA', '#5a48a3'], tn5: ['#E3F4E4', '#2f7a3b'] };
      days.forEach(function (d, n) {
        var a = X + n * cw, q = dueOn(dk(d)); if (n) { x.fillStyle = '#dfeae7'; x.fillRect(a, Y, 2, T - Y - 90); }
        text(NAMES[d.getDay()], a + 12, 226, 32, '#1b4b47', 800); text(d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }), a + 12, 262, 25, '#5A6E6A');
        if (q.length) text(q.length === 1 ? (q[0].kind === 'exam' ? 'Exam: ' : 'Due: ') + q[0].subject : q.length + ' pieces due', a + 12, 302, 23, '#a8412f', 800, cw - 24);
        list.filter(function (b) { return b.d === dk(d); }).forEach(function (b) {
          var co = tone[b.k ? look(b.k).tone : 'tn0'], y = Y + A.y(b.s) + 3, h = b.n * ph - 6, z = Math.min(26, h / 3.4), rm = Math.floor((h - z * 2.5) / (z * 1.15));
          box(a + 8, y, cw - 16, h, 12, co[0]); text(hm(b.s) + '  ' + subj(b.k), a + 22, y + z * 1.35, z, co[1], 800, cw - 44); if (rm > 0) text((done(b) ? 'Done: ' : '') + b.t, a + 22, y + z * 2.6, z * .92, '#263331', 700, cw - 44, Math.min(4, rm));
        });
      });
      text('Made in Paisley Studio on ' + new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) + '. Your timetable online is always the latest.', X, T - 34, 24, '#5A6E6A');
      return c;
    }
    /* One JPEG on one A4 landscape page: no PDF library needed. */
    function pdf(c) {
      var bin = atob(c.toDataURL('image/jpeg', .93).split(',')[1]), img = new Uint8Array(bin.length), k, parts = [], off = [], at = 0; for (k = 0; k < bin.length; k++) img[k] = bin.charCodeAt(k);
      function put(p) { parts.push(p); at += p.length; } function obj(n, s) { off[n] = at; put(n + ' 0 obj\n' + s + '\nendobj\n'); }
      var draw = 'q 842 0 0 595 0 0 cm /I Do Q';
      put('%PDF-1.4\n'); obj(1, '<</Type/Catalog/Pages 2 0 R>>'); obj(2, '<</Type/Pages/Kids[3 0 R]/Count 1>>'); obj(3, '<</Type/Page/Parent 2 0 R/MediaBox[0 0 842 595]/Resources<</XObject<</I 5 0 R>>>>/Contents 4 0 R>>'); obj(4, '<</Length ' + draw.length + '>>\nstream\n' + draw + '\nendstream');
      off[5] = at; put('5 0 obj\n<</Type/XObject/Subtype/Image/Width ' + c.width + '/Height ' + c.height + '/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ' + img.length + '>>\nstream\n'); put(img); put('\nendstream\nendobj\n');
      var x = at; put('xref\n0 6\n0000000000 65535 f \n' + [1, 2, 3, 4, 5].map(function (n) { return ('0000000000' + off[n]).slice(-10) + ' 00000 n \n'; }).join('') + 'trailer\n<</Size 6/Root 1 0 R>>\nstartxref\n' + x + '\n%%EOF');
      return new Blob(parts, { type: 'application/pdf' });
    }
    function ics() {
      function s(v) { return String(v).replace(/([\\;,])/g, '\\$1').replace(/\r?\n/g, '\\n'); }
      function at(b, m) { return b.d.replace(/-/g, '') + 'T' + two(Math.floor(m / 60)) + two(m % 60) + '00'; }
      /* Calendar lines may hold 75 bytes; longer ones continue on the next line after a space. */
      function fold(l) { var out = '', n = 0; Array.from(l).forEach(function (ch) { var z = new Blob([ch]).size; if (n + z > 73) { out += '\r\n '; n = 1; } out += ch; n += z; }); return out; }
      var stamp = new Date().toISOString().replace(/[-:]|\.\d+/g, ''), l = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Paisley Studio//Study timetable//EN', 'X-WR-CALNAME:Paisley study timetable'];
      P.blocks.filter(function (b) { return !past(b) && !done(b); }).forEach(function (b) { l.push('BEGIN:VEVENT', 'UID:' + b.id + '@paisleystudio.online', 'DTSTAMP:' + stamp, 'DTSTART:' + at(b, b.s), b.s + b.n === 1440 ? 'DURATION:PT' + b.n + 'M' : 'DTEND:' + at(b, b.s + b.n), 'SUMMARY:' + s((b.k ? subj(b.k) + ': ' : '') + b.t), 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + s(b.t), 'TRIGGER:-PT10M', 'END:VALARM', 'END:VEVENT'); });
      return new Blob([l.concat('END:VCALENDAR').map(fold).join('\r\n') + '\r\n'], { type: 'text/calendar' });
    }

    /* ---- presses ---- */
    var dragged = false;
    host.addEventListener('click', async function (e) {
      if (dragged) { dragged = false; return; }
      var m = host.querySelector('.st-menu>div'), b = e.target.closest('button'), a = b && b.dataset;
      if (m && !(a && a.a === 'dl')) m.hidden = true;
      if (!b) {
        var c = e.target.closest('.st-col'); if (!c) return;
        var s = Math.round(ax.back(e.clientY - c.getBoundingClientRect().top) / 15) * 15; return add(c.dataset.d, Math.min(1425, Math.max(0, s)));
      }
      if (a.mode) { if (!P.mode && a.mode === 'self') { P.mode = 'self'; return change(); } if (!P.mode) return settings('paisley'); if (a.mode === P.mode) return; P.mode = a.mode; P.sig = ''; msg = null; keepUp(); return change(); }
      if (a.b) return edit(byId(a.b));
      if (a.go) return start(byId(a.go));
      if (a.day) { sel = a.day; return draw(); }
      if (a.add) { var n = nextFree(task(a.add)); if (n) { P.blocks.push(n); msg = { ok: 1, t: n.t + ' is planned for ' + dayWord(dd(n.d)) + ' at ' + hm(n.s) + '.' }; change(); } else { msg = { t: 'There is no free study time in the next three weeks. Add study time in Settings.' }; draw(); } return; }
      switch (a.a) {
        case 'prev': week = plus(week, -7); return draw();
        case 'next': week = plus(week, 7); return draw();
        case 'this': week = monday(new Date()); return draw();
        case 'ok': msg = null; return draw();
        case 'all': all = !all; return draw();
        case 'new': var free = slots(P, dd(sel)).filter(function (t) { return !hits(P.blocks, sel, t, P.len).length; })[0]; return add(sel, free == null ? P.from : free);
        case 'set': return settings(P.mode);
        case 'fit': var r = fill(P, rows, true); msg = { ok: !r.left, t: H.plural(r.added, 'session') + ' added.' + (r.left ? ' ' + H.plural(r.left, 'piece') + ' did not fit. Add study time in Settings.' : '') }; return change();
        case 'dl': m.hidden = !m.hidden; return;
        case 'ics': return file(ics(), 'paisley-timetable.ics');
        case 'pdf': case 'png': var c2 = await picture(), nm = 'timetable-' + dk(week); if (a.a === 'pdf') file(pdf(c2), nm + '.pdf'); else c2.toBlob(function (z) { file(z, nm + '.png'); }, 'image/png');
      }
    });
    /* Drag with a mouse or pen. On touch screens the page must scroll, so a press opens the session instead. */
    host.addEventListener('pointerdown', function (e) {
      dragged = false;
      if (e.pointerType === 'touch' || e.button || small.matches || e.target.closest('.ad')) return;
      var el = e.target.closest('.st-b,.st-pr'); if (!el) return;
      var b = el.dataset.b ? byId(el.dataset.b) : null, t = b ? null : task(el.dataset.t); if (!b && !t) return;
      var x0 = e.clientX, y0 = e.clientY, r = el.getBoundingClientRect(), grab = b ? y0 - r.top : 14, ghost = null, col = null; e.preventDefault();
      function mv(v) {
        if (!ghost) {
          if (Math.abs(v.clientX - x0) + Math.abs(v.clientY - y0) < 6) return;
          ghost = document.createElement('div'); ghost.className = 'sl st-b st-ghost ' + (b ? tone(b) : look(t.key).tone); ghost.innerHTML = '<b></b><span>' + esc(b ? b.t : t.title) + '</span>';
          ghost.style.cssText = 'width:' + (b ? r.width : 150) + 'px;height:' + ((b ? b.n : P.len) * PX - 2) + 'px'; document.body.appendChild(ghost); el.classList.add('drag');
        }
        ghost.style.left = v.clientX - (b ? x0 - r.left : 40) + 'px'; ghost.style.top = v.clientY - grab + 'px';
        var c = document.elementFromPoint(v.clientX, v.clientY); c = c && c.closest('.st-col');
        if (col && col !== c) col.classList.remove('over'); col = c;
        ghost.firstChild.textContent = c ? hm(at(v)) : 'Drop in your week'; if (c) c.classList.add('over');
      }
      function at(v) { var n = b ? b.n : P.len; return Math.max(0, Math.min(1440 - n, Math.round(ax.back(v.clientY - grab - col.getBoundingClientRect().top) / 5) * 5)); }
      function up(v) {
        document.removeEventListener('pointermove', mv); document.removeEventListener('pointerup', up); document.removeEventListener('pointercancel', up);
        if (!ghost) return;
        ghost.remove(); el.classList.remove('drag'); dragged = true; setTimeout(function () { dragged = false; }, 50);
        if (col && v.type === 'pointerup') { var s = at(v), d = col.dataset.d; place(b || fromTask(t, d, s), d, s); }
      }
      document.addEventListener('pointermove', mv); document.addEventListener('pointerup', up); document.addEventListener('pointercancel', up);
    });
    document.addEventListener('click', function (e) { if (!host.contains(e.target)) { var m = host.querySelector('.st-menu>div'); if (m) m.hidden = true; } });
    small.addEventListener('change', function () { if (P) draw(); });
    /* Keep the red time line and the next session right while the page is open. */
    setInterval(function () { if (P && P.mode && host.offsetParent && !document.hidden && !document.querySelector('.st-dlg,.st-ghost,.cr-overlay') && !host.querySelector('.st-menu>div:not([hidden])')) { keepUp(); draw(); } }, 60000);
    load();
  }

  g.SelfLedTimetable = { mount: mount, rank: rank, fill: fill };
})(window);
