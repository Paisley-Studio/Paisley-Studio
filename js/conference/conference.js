/* =========================================================
   Conference (Admin > Conference, Parent Portal > Conference)
   -----------------------------------------------------------
   Conference.mountAdmin(host, { uid })
     The Studio Desk opens slots (days x a time span cut into meetings, each with a meeting
     link), opens or closes them, edits links, frees bookings and sees the queue.
   Conference.mountParent(host, { uid, children: [{ id, name }], childId: fn | string })
     Parents pick a day and a time: a free slot is theirs at once and the link shows (copy,
     open, add to calendar); a taken or closed slot puts them in its queue, and when it is
     theirs they get an email and the link appears here.
   Reads are live Firestore listeners; every write is the `conference` callable
   (functions/conference.js). Times are Nairobi time.
========================================================= */
(function (global) {
  'use strict';
  var FS = function () { return global.db || firebase.firestore(); };
  var TZ = 'Africa/Nairobi';
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function ms(v) { if (!v) return 0; if (v.toMillis) return v.toMillis(); if (v.seconds != null) return v.seconds * 1000; var t = new Date(v).getTime(); return isNaN(t) ? 0 : t; }
  function atMs(date, time) { return Date.parse(date + 'T' + time + ':00+03:00'); }
  function dayParts(date) {
    var d = new Date(date + 'T12:00:00+03:00');
    return {
      wd: d.toLocaleDateString('en-GB', { weekday: 'short', timeZone: TZ }),
      wdl: d.toLocaleDateString('en-GB', { weekday: 'long', timeZone: TZ }),
      n: d.toLocaleDateString('en-GB', { day: 'numeric', timeZone: TZ }),
      mo: d.toLocaleDateString('en-GB', { month: 'short', timeZone: TZ }),
      long: d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: TZ })
    };
  }
  function nice12(t) { var h = Number(t.slice(0, 2)), m = t.slice(3); return (h % 12 || 12) + (m === '00' ? '' : ':' + m) + (h < 12 ? ' am' : ' pm'); }
  function todayStr(off) { var d = new Date(Date.now() + (off || 0) * 864e5); return d.toLocaleDateString('en-CA', { timeZone: TZ }); }
  function partOf(t) { var h = Number(t.slice(0, 2)); return h < 12 ? ['morning', 'Morning', 'fa-sun'] : h < 14 ? ['lunch', 'Lunchtime', 'fa-mug-saucer'] : h < 17 ? ['afternoon', 'Afternoon', 'fa-cloud-sun'] : ['evening', 'Evening', 'fa-moon']; }
  function call(action, data) { return firebase.functions().httpsCallable('conference')(Object.assign({}, data || {}, { action: action })).then(function (r) { return r.data; }); }
  function errText(e) { return String((e && (e.message || e.code)) || 'Something went wrong. Please try again.').replace(/^.*?:\s*(?=[A-Z])/, ''); }
  function ui() { return global.PaisleyUI || null; }
  function toast(m, t) { if (ui()) ui().toast(m, t || 'success'); }
  function alertBox(m, o) { if (ui()) return ui().alert(m, o || {}); global.alert(m); return Promise.resolve(); }
  function confirmBox(m, o) { if (ui()) return ui().confirm(m, o || {}); return Promise.resolve(global.confirm(m)); }
  function promptBox(m, o) { if (ui()) return ui().prompt(m, o || {}); return Promise.resolve(global.prompt(m, (o && o.value) || '')); }
  function countdown(startMs, endMs) {
    var now = Date.now();
    if (now >= endMs) return { live: false, over: true, text: 'Finished' };
    if (now >= startMs) return { live: true, text: 'Live now' };
    var s = Math.floor((startMs - now) / 1000), d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60);
    return { live: false, soon: s <= 600, text: 'Starts in ' + (d ? d + ' day' + (d === 1 ? '' : 's') + ' ' + h + ' h' : h ? h + ' h ' + m + ' min' : Math.max(1, m) + ' min') };
  }
  function icsFor(b, url) {
    var z = function (t) { return new Date(t).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, ''); };
    var e = function (s) { return String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n'); };
    return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Paisley Studio//Conference//EN', 'BEGIN:VEVENT', 'UID:' + b.slotId + '@paisleystudio.online', 'DTSTAMP:' + z(Date.now()),
      'DTSTART:' + z(atMs(b.date, b.start)), 'DTEND:' + z(atMs(b.date, b.end)), 'SUMMARY:' + e((b.title || 'Parent conference') + ' - Paisley Studio'),
      'DESCRIPTION:' + e([b.studentName ? 'About ' + b.studentName : '', url ? 'Join: ' + url : ''].filter(Boolean).join('\n'))].concat(url ? ['URL:' + url, 'LOCATION:' + e(url)] : [])
      .concat(['BEGIN:VALARM', 'TRIGGER:-PT15M', 'ACTION:DISPLAY', 'DESCRIPTION:Paisley conference', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR']).join('\r\n');
  }
  function download(name, text, type) {
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: type })); a.download = name;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
  }
  function copy(text) {
    if (navigator.clipboard && global.isSecureContext) return navigator.clipboard.writeText(text);
    var t = document.createElement('textarea'); t.value = text; t.style.position = 'fixed'; t.style.opacity = '0'; document.body.appendChild(t); t.select();
    try { document.execCommand('copy'); } catch (e) {} t.remove(); return Promise.resolve();
  }

  /* ---------------------------------------------------------- styles */
  function style() {
    if (document.getElementById('cf-style')) return;
    var st = document.createElement('style'); st.id = 'cf-style';
    st.textContent = [
      '.cf-ov{--cf-deep:#245F5A;--cf-teal:#55BFB3;--cf-sage:#E5F2EF;--cf-paper:#F1F9F7;--cf-line:rgba(38,51,49,.12);--cf-muted:#5A6E6A;--cf-ink:#263331;--cf-gold:#F5C842;--cf-red:#C0392B}',
      '.cf{--cf-deep:#245F5A;--cf-teal:#55BFB3;--cf-sage:#E5F2EF;--cf-paper:#F1F9F7;--cf-line:rgba(38,51,49,.12);--cf-muted:#5A6E6A;--cf-ink:#263331;--cf-gold:#F5C842;--cf-red:#C0392B;font-family:Quicksand,var(--font,Arial),sans-serif;color:var(--cf-ink);display:grid;gap:1rem;min-width:0}',
      '.cf *,.cf-ov,.cf-ov *{box-sizing:border-box}',
      '.cf-btn{display:inline-flex;align-items:center;justify-content:center;gap:.45rem;font:inherit;font-size:.8rem;font-weight:700;padding:.55rem 1rem;border-radius:10px;border:1.5px solid var(--cf-line);background:#fff;color:var(--cf-ink);cursor:pointer;white-space:nowrap;text-decoration:none;transition:border-color .2s,background .2s,transform .1s}',
      '.cf-btn:hover{border-color:var(--cf-teal);color:var(--cf-deep)}.cf-btn:active{transform:translateY(1px)}.cf-btn:disabled{opacity:.55;cursor:not-allowed}',
      '.cf-btn.pri{background:var(--cf-deep);border-color:var(--cf-deep);color:#fff}.cf-btn.pri:hover{background:#1b4a46;color:#fff}',
      '.cf-btn.go{background:#2EB872;border-color:#2EB872;color:#fff}.cf-btn.go:hover{background:#259a5f;color:#fff}',
      '.cf-btn.sm{padding:.36rem .7rem;font-size:.75rem}.cf-btn.ghost{border-color:transparent;background:transparent}.cf-btn.ghost:hover{background:var(--cf-sage)}.cf-btn.danger{color:var(--cf-red)}.cf-btn.danger:hover{border-color:#E74C3C}',
      '.cf-hero{position:relative;overflow:hidden;border-radius:18px;background:var(--cf-deep);color:#fff;padding:1.4rem 1.5rem}',
      '.cf-hero::before{content:"";position:absolute;right:-60px;top:-80px;width:240px;height:240px;border-radius:50%;background:rgba(85,191,179,.22)}.cf-hero::after{content:"";position:absolute;right:120px;bottom:-50px;width:110px;height:110px;border-radius:50%;background:rgba(245,200,66,.16)}',
      '.cf-hero h2{margin:0;font-size:1.35rem;position:relative}.cf-hero p{margin:.35rem 0 0;color:#cfe9e4;font-size:.88rem;max-width:58ch;position:relative}',
      '.cf-steps{display:flex;gap:.6rem;flex-wrap:wrap;margin-top:1rem;position:relative}.cf-steps span{display:inline-flex;align-items:center;gap:.45rem;background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.18);padding:.38rem .75rem;border-radius:99px;font-size:.76rem;font-weight:700}.cf-steps b{display:inline-flex;width:20px;height:20px;border-radius:50%;background:var(--cf-gold);color:#3b2f05;align-items:center;justify-content:center;font-size:.7rem}',
      '.cf-sec{display:flex;align-items:center;justify-content:space-between;gap:.6rem;flex-wrap:wrap}.cf-sec h3{margin:0;font-size:1rem;color:var(--cf-deep);display:flex;align-items:center;gap:.45rem}.cf-sec small{color:var(--cf-muted);font-size:.78rem}',
      /* ticket */
      '.cf-ticket{display:grid;grid-template-columns:96px 1fr;background:#fff;border:1px solid var(--cf-line);border-radius:18px;overflow:hidden;box-shadow:0 10px 28px -18px rgba(36,95,90,.55);animation:cf-pop .45s ease}',
      '@keyframes cf-pop{from{transform:translateY(8px);opacity:0}to{transform:none;opacity:1}}',
      '.cf-date{background:var(--cf-deep);color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:1rem .5rem;position:relative}.cf-date::after{content:"";position:absolute;right:-1px;top:10px;bottom:10px;border-right:2px dashed rgba(255,255,255,.28)}',
      '.cf-date small{font-size:.7rem;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:#a9dcd4}.cf-date b{font-size:2rem;line-height:1}.cf-date span{font-size:.78rem;font-weight:700}',
      '.cf-tb{padding:1rem 1.15rem;display:grid;gap:.6rem;min-width:0}.cf-tb h4{margin:0;font-size:1.05rem;color:var(--cf-deep)}.cf-meta{display:flex;flex-wrap:wrap;gap:.35rem .9rem;font-size:.8rem;color:var(--cf-muted)}.cf-meta i{color:var(--cf-teal);margin-right:.25rem}',
      '.cf-cd{display:inline-flex;align-items:center;gap:.4rem;font-size:.75rem;font-weight:800;padding:.25rem .65rem;border-radius:99px;background:var(--cf-sage);color:var(--cf-deep)}.cf-cd.live{background:#E74C3C;color:#fff}.cf-cd.live::before{content:"";width:8px;height:8px;border-radius:50%;background:#fff;animation:cf-pulse 1.2s infinite}.cf-cd.soon{background:#FDF3D6;color:#7a5b06}',
      '@keyframes cf-pulse{0%{box-shadow:0 0 0 0 rgba(255,255,255,.8)}100%{box-shadow:0 0 0 8px rgba(255,255,255,0)}}',
      '.cf-link{display:flex;align-items:center;gap:.4rem;background:var(--cf-paper);border:1px solid var(--cf-line);border-radius:12px;padding:.35rem .35rem .35rem .75rem;min-width:0}.cf-link code{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-family:inherit;font-weight:700;font-size:.82rem;color:var(--cf-deep)}',
      '.cf-acts{display:flex;flex-wrap:wrap;gap:.45rem}',
      '.cf-wait{display:flex;align-items:center;gap:.8rem;background:#FFFBEF;border:1px solid #F0DFAE;border-radius:14px;padding:.7rem .9rem}.cf-wait .num{width:42px;height:42px;border-radius:50%;background:var(--cf-gold);color:#3b2f05;display:flex;align-items:center;justify-content:center;font-weight:800;flex-shrink:0;flex-direction:column;line-height:1}.cf-wait .num small{font-size:.5rem;letter-spacing:.06em}',
      '.cf-wait .t{flex:1;min-width:0;font-size:.82rem}.cf-wait .t b{color:#6d5207}',
      /* days */
      '.cf-days{display:flex;gap:.55rem;overflow-x:auto;padding:.2rem .1rem .5rem;scroll-snap-type:x mandatory}',
      '.cf-day{flex:0 0 auto;scroll-snap-align:start;width:78px;border:1.5px solid var(--cf-line);background:#fff;border-radius:14px;padding:.55rem .3rem;text-align:center;cursor:pointer;font:inherit;color:var(--cf-ink);transition:all .2s}',
      '.cf-day:hover{border-color:var(--cf-teal)}.cf-day small{display:block;font-size:.68rem;font-weight:800;text-transform:uppercase;letter-spacing:.06em;color:var(--cf-muted)}.cf-day b{display:block;font-size:1.35rem;color:var(--cf-deep);line-height:1.2}.cf-day em{display:block;font-style:normal;font-size:.66rem;font-weight:700;margin-top:.2rem;color:#2E9E66}',
      '.cf-day.none em{color:var(--cf-muted)}.cf-day.on{background:var(--cf-deep);border-color:var(--cf-deep);color:#fff;transform:translateY(-2px);box-shadow:0 8px 18px -10px rgba(36,95,90,.8)}.cf-day.on small,.cf-day.on b,.cf-day.on em{color:#fff}',
      /* slots */
      '.cf-part{display:grid;gap:.5rem}.cf-part h5{margin:.3rem 0 0;font-size:.78rem;letter-spacing:.05em;text-transform:uppercase;color:var(--cf-muted);display:flex;align-items:center;gap:.4rem}',
      '.cf-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:.55rem}',
      '.cf-slot{position:relative;border:1.5px solid var(--cf-line);border-radius:14px;background:#fff;padding:.7rem .75rem;text-align:left;font:inherit;color:var(--cf-ink);cursor:pointer;display:grid;gap:.2rem;transition:all .18s}',
      '.cf-slot b{font-size:1rem;color:var(--cf-deep)}.cf-slot small{font-size:.72rem;color:var(--cf-muted)}.cf-slot .st{display:inline-flex;align-items:center;gap:.3rem;font-size:.72rem;font-weight:800;margin-top:.15rem}',
      '.cf-slot.free{border-color:#9ED9CF}.cf-slot.free .st{color:#2E9E66}.cf-slot.free:hover{background:var(--cf-paper);border-color:var(--cf-teal);transform:translateY(-2px);box-shadow:0 8px 18px -12px rgba(36,95,90,.7)}',
      '.cf-slot.taken{background:#FBFBFB}.cf-slot.taken .st{color:#B0532D}.cf-slot.closed{background:#F7F8F8;border-style:dashed}.cf-slot.closed .st{color:var(--cf-muted)}',
      '.cf-slot.mine{background:#FFF8E1;border-color:var(--cf-gold)}.cf-slot.mine .st{color:#7a5b06}.cf-slot.queued{border-color:#F0DFAE;background:#FFFCF3}.cf-slot.queued .st{color:#7a5b06}',
      '.cf-slot.past{opacity:.45;cursor:default}',
      '.cf-empty{text-align:center;padding:2rem 1rem;color:var(--cf-muted);border:1.5px dashed var(--cf-line);border-radius:14px;background:#fff}.cf-empty i{display:block;font-size:1.6rem;color:var(--cf-teal);margin-bottom:.5rem}',
      '.cf-legend{display:flex;gap:.8rem;flex-wrap:wrap;font-size:.72rem;color:var(--cf-muted)}.cf-legend span{display:inline-flex;align-items:center;gap:.3rem}.cf-legend i{font-size:.62rem}',
      /* modal */
      '.cf-ov{position:fixed;inset:0;background:rgba(15,32,30,.55);z-index:10050;display:flex;align-items:center;justify-content:center;padding:1rem;animation:cf-fade .2s}@keyframes cf-fade{from{opacity:0}}',
      '.cf-modal{background:#fff;border-radius:18px;width:min(560px,100%);max-height:92vh;display:flex;flex-direction:column;box-shadow:0 30px 70px -30px rgba(0,0,0,.6);animation:cf-pop .3s ease;font-family:Quicksand,Arial,sans-serif;color:#263331}.cf-modal.wide{width:min(860px,100%)}',
      '.cf-mh{display:flex;align-items:center;justify-content:space-between;padding:1rem 1.2rem;border-bottom:1px solid rgba(38,51,49,.1)}.cf-mh h3{margin:0;font-size:1.05rem;color:#245F5A;display:flex;gap:.5rem;align-items:center}.cf-mh button{border:0;background:transparent;font-size:1.1rem;cursor:pointer;color:#5A6E6A}',
      '.cf-mb{padding:1.1rem 1.2rem;overflow:auto;display:grid;gap:.85rem}.cf-mf{padding:.85rem 1.2rem;border-top:1px solid rgba(38,51,49,.1);display:flex;gap:.5rem;justify-content:flex-end;align-items:center;flex-wrap:wrap}',
      '.cf-f{display:grid;gap:.3rem}.cf-f>span{font-size:.72rem;font-weight:800;letter-spacing:.05em;text-transform:uppercase;color:#5A6E6A}.cf-f input,.cf-f select,.cf-f textarea{font:inherit;font-size:.88rem;padding:.6rem .7rem;border:1.5px solid rgba(38,51,49,.15);border-radius:10px;background:#fff;color:#263331;width:100%}.cf-f input:focus,.cf-f select:focus,.cf-f textarea:focus{outline:none;border-color:#55BFB3}',
      '.cf-row{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:.7rem}',
      '.cf-err{color:#C0392B;font-size:.8rem;font-weight:700;margin-right:auto}',
      '.cf-big{display:flex;align-items:center;gap:1rem;background:#F1F9F7;border-radius:14px;padding:.9rem 1rem}.cf-big .d{background:#245F5A;color:#fff;border-radius:12px;padding:.5rem .7rem;text-align:center;line-height:1.1}.cf-big .d small{display:block;font-size:.62rem;letter-spacing:.06em;text-transform:uppercase;color:#a9dcd4}.cf-big .d b{font-size:1.4rem}',
      '.cf-ok{text-align:center;display:grid;gap:.6rem;justify-items:center}.cf-ok .ring{width:74px;height:74px;border-radius:50%;background:#2EB872;color:#fff;display:flex;align-items:center;justify-content:center;font-size:2rem;animation:cf-bounce .6s cubic-bezier(.2,1.6,.4,1)}.cf-ok .ring.q{background:#F5C842;color:#3b2f05}',
      '@keyframes cf-bounce{0%{transform:scale(.2);opacity:0}100%{transform:scale(1);opacity:1}}.cf-ok h4{margin:0;font-size:1.15rem;color:#245F5A}.cf-ok p{margin:0;color:#5A6E6A;font-size:.88rem;max-width:44ch}',
      /* admin */
      '.cf-tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:.7rem}.cf-tile{background:#fff;border:1px solid var(--cf-line);border-radius:14px;padding:.75rem .9rem}.cf-tile .l{font-size:.66rem;font-weight:800;letter-spacing:.07em;text-transform:uppercase;color:var(--cf-muted);display:flex;gap:.35rem;align-items:center}.cf-tile .v{font-size:1.5rem;font-weight:800;color:var(--cf-deep)}.cf-tile .s{font-size:.72rem;color:var(--cf-muted)}',
      '.cf-seg{display:inline-flex;flex-wrap:wrap;gap:2px;padding:3px;background:#fff;border:1px solid var(--cf-line);border-radius:11px}.cf-seg button{font:inherit;font-size:.78rem;font-weight:700;border:0;background:transparent;color:var(--cf-muted);padding:.38rem .8rem;border-radius:8px;cursor:pointer;display:inline-flex;gap:.35rem;align-items:center}.cf-seg button.on{background:var(--cf-deep);color:#fff}',
      '.cf-dayblock{background:#fff;border:1px solid var(--cf-line);border-radius:16px;overflow:hidden}.cf-dh{display:flex;align-items:center;gap:.8rem;padding:.75rem 1rem;background:var(--cf-paper);border-bottom:1px solid var(--cf-line);flex-wrap:wrap}.cf-dh .d{width:46px;text-align:center;line-height:1.05;background:var(--cf-deep);color:#fff;border-radius:10px;padding:.3rem 0}.cf-dh .d small{display:block;font-size:.58rem;font-weight:800;color:#a9dcd4;text-transform:uppercase}.cf-dh .d b{font-size:1.15rem}',
      '.cf-dh .t{flex:1;min-width:160px}.cf-dh .t b{color:var(--cf-deep)}.cf-dh .t small{display:block;color:var(--cf-muted);font-size:.74rem}',
      '.cf-ar{display:grid;grid-template-columns:110px 92px minmax(0,1fr) auto;gap:.8rem;align-items:center;padding:.65rem 1rem;border-bottom:1px solid rgba(38,51,49,.06)}.cf-ar:last-child{border-bottom:0}@media(max-width:820px){.cf-ar{grid-template-columns:1fr;gap:.4rem}}',
      '.cf-ar .tm b{color:var(--cf-deep)}.cf-ar .tm small{display:block;color:var(--cf-muted);font-size:.7rem}',
      '.cf-pill{display:inline-flex;align-items:center;gap:.3rem;font-size:.7rem;font-weight:800;padding:.2rem .6rem;border-radius:99px}.cf-pill.open{background:#E3F6EC;color:#1f7a4c}.cf-pill.closed{background:#EEF1F0;color:#5A6E6A}.cf-pill.booked{background:#FFF3CF;color:#7a5b06}.cf-pill.q{background:#FDE8DF;color:#9a3f1c}',
      '.cf-who{font-size:.82rem;min-width:0}.cf-who b{color:var(--cf-ink)}.cf-who small{display:block;color:var(--cf-muted);font-size:.72rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.cf-ql{margin:.35rem 0 0;padding:0;list-style:none;display:grid;gap:.2rem}.cf-ql li{font-size:.74rem;color:var(--cf-muted)}.cf-ql li b{color:#9a3f1c}',
      '.cf-cal{display:grid;grid-template-columns:repeat(7,1fr);gap:4px}.cf-cal .h{font-size:.62rem;font-weight:800;text-align:center;color:#5A6E6A;text-transform:uppercase}.cf-cal button{font:inherit;font-size:.8rem;font-weight:700;border:1.5px solid rgba(38,51,49,.12);background:#fff;border-radius:9px;padding:.42rem 0;cursor:pointer;color:#263331}.cf-cal button.on{background:#245F5A;border-color:#245F5A;color:#fff}.cf-cal button:disabled{opacity:.3;cursor:default}.cf-cal button.has{box-shadow:inset 0 -3px 0 #F5C842}',
      '.cf-calh{display:flex;align-items:center;justify-content:space-between}.cf-calh b{color:#245F5A}',
      '.cf-prev{font-size:.78rem;color:#5A6E6A;background:#F1F9F7;border-radius:12px;padding:.65rem .8rem}.cf-prev b{color:#245F5A;font-size:1rem}.cf-chips{display:flex;flex-wrap:wrap;gap:.3rem;margin-top:.4rem}.cf-chips span{background:#fff;border:1px solid rgba(38,51,49,.12);border-radius:99px;padding:.12rem .5rem;font-size:.7rem;font-weight:700;color:#245F5A}',
      '.cf-tbl{width:100%;border-collapse:collapse;font-size:.82rem}.cf-tbl th{text-align:left;font-size:.64rem;letter-spacing:.06em;text-transform:uppercase;color:var(--cf-muted);padding:.5rem .6rem;border-bottom:1px solid var(--cf-line)}.cf-tbl td{padding:.6rem;border-bottom:1px solid rgba(38,51,49,.06);vertical-align:top}.cf-scroll{overflow-x:auto;background:#fff;border:1px solid var(--cf-line);border-radius:14px}'
    ].join('\n');
    document.head.appendChild(st);
  }

  function modal(title, icon, body, foot, wide) {
    var ov = document.createElement('div'); ov.className = 'cf-ov';
    ov.innerHTML = '<div class="cf-modal' + (wide ? ' wide' : '') + '" role="dialog" aria-modal="true"><div class="cf-mh"><h3><i class="fas ' + icon + '"></i> ' + esc(title) + '</h3><button type="button" data-x aria-label="Close"><i class="fas fa-xmark"></i></button></div><div class="cf-mb">' + body + '</div><div class="cf-mf">' + (foot || '') + '</div></div>';
    document.body.appendChild(ov);
    var api = { el: ov, body: ov.querySelector('.cf-mb'), foot: ov.querySelector('.cf-mf'), close: function () { ov.remove(); document.removeEventListener('keydown', onKey); } };
    function onKey(e) { if (e.key === 'Escape') api.close(); }
    document.addEventListener('keydown', onKey);
    ov.querySelector('[data-x]').onclick = api.close;
    ov.addEventListener('click', function (e) { if (e.target === ov) api.close(); });
    return api;
  }
  function busy(btn, text, p) {
    var old = btn.innerHTML; btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> ' + text;
    return p.catch(function (e) { alertBox(errText(e), { title: 'Conference', type: 'error' }); }).then(function (r) { if (document.body.contains(btn)) { btn.disabled = false; btn.innerHTML = old; } return r; });
  }
  function liveSlots(cb, err) {
    var from = firebase.firestore.Timestamp.fromMillis(Date.now() - 3 * 3600e3);
    return FS().collection('conferenceSlots').where('endAt', '>', from).onSnapshot(function (snap) {
      cb(snap.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); }).sort(function (a, b) { return ms(a.startAt) - ms(b.startAt); }));
    }, err);
  }

  /* =========================================================
     Parent
  ========================================================= */
  function mountParent(host, opts) {
    style();
    opts = opts || {};
    var S = { slots: [], bookings: [], queue: [], links: {}, linkUnsubs: {}, day: null, loaded: false, unsubs: [] };
    host.innerHTML = '<div class="cf"></div>';
    var root = host.firstChild;
    function kids() { return (typeof opts.children === 'function' ? opts.children() : opts.children) || []; }
    function child() { return typeof opts.childId === 'function' ? opts.childId() : opts.childId; }
    function err(e) { root.innerHTML = '<div class="cf-empty"><i class="fas fa-triangle-exclamation"></i>Conference could not load: ' + esc(errText(e)) + '</div>'; }

    S.unsubs.push(liveSlots(function (rows) { S.slots = rows; S.loaded = true; render(); }, err));
    S.unsubs.push(FS().collection('conferenceBookings').where('parentUid', '==', opts.uid).onSnapshot(function (snap) {
      S.bookings = snap.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); }).filter(function (b) { return ms(b.endAt) > Date.now(); }).sort(function (a, b) { return ms(a.startAt) - ms(b.startAt); });
      watchLinks(); render();
    }, err));
    S.unsubs.push(FS().collection('conferenceQueue').where('parentUid', '==', opts.uid).onSnapshot(function (snap) {
      S.queue = snap.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); }).sort(function (a, b) { return ms(a.startAt) - ms(b.startAt); });
      render();
    }, function () {}));
    /* The link of each booked slot, live: a link the desk changes shows at once. */
    function watchLinks() {
      var want = {}; S.bookings.forEach(function (b) { want[b.slotId || b.id] = 1; });
      Object.keys(S.linkUnsubs).forEach(function (id) { if (!want[id]) { S.linkUnsubs[id](); delete S.linkUnsubs[id]; delete S.links[id]; } });
      Object.keys(want).forEach(function (id) {
        if (S.linkUnsubs[id]) return;
        S.linkUnsubs[id] = FS().collection('conferenceLinks').doc(id).onSnapshot(function (d) { S.links[id] = d.exists ? (d.data() || {}).url || '' : ''; render(); }, function () { S.links[id] = ''; });
      });
    }
    var tick = setInterval(function () { [].forEach.call(root.querySelectorAll('[data-cd]'), function (el) { var c = countdown(Number(el.dataset.s), Number(el.dataset.e)); el.className = 'cf-cd' + (c.live ? ' live' : c.soon ? ' soon' : ''); el.lastChild.textContent = ' ' + c.text; }); }, 20000);

    function mineSlot(id) { return S.bookings.some(function (b) { return (b.slotId || b.id) === id; }); }
    function queued(id) { return S.queue.filter(function (q) { return q.slotId === id; })[0]; }
    function stateOf(s) {
      if (mineSlot(s.id)) return 'mine';
      if (ms(s.startAt) <= Date.now()) return 'past';
      if (queued(s.id)) return 'queued';
      if (s.status !== 'open') return 'closed';
      return s.bookedBy ? 'taken' : 'free';
    }

    function render() {
      if (!document.body.contains(root)) return destroy();
      var h = '<div class="cf-hero"><h2><i class="fas fa-handshake"></i> Conference</h2><p>Book a one-to-one meeting with Paisley Studio about your child. Pick a day, choose a time, and the meeting link is yours straight away.</p>' +
        '<div class="cf-steps"><span><b>1</b> Pick a day</span><span><b>2</b> Choose a free time</span><span><b>3</b> Join with one tap</span></div></div>';
      /* my bookings */
      if (S.bookings.length) {
        h += '<div class="cf-sec"><h3><i class="fas fa-ticket"></i> Your conference' + (S.bookings.length > 1 ? 's' : '') + '</h3></div>';
        S.bookings.forEach(function (b) {
          var id = b.slotId || b.id, dp = dayParts(b.date), url = S.links[id], s0 = atMs(b.date, b.start), e0 = atMs(b.date, b.end), c = countdown(s0, e0);
          h += '<article class="cf-ticket"><div class="cf-date"><small>' + esc(dp.wd) + '</small><b>' + esc(dp.n) + '</b><span>' + esc(dp.mo) + '</span></div><div class="cf-tb">' +
            '<div style="display:flex;justify-content:space-between;gap:.6rem;flex-wrap:wrap;align-items:center"><h4>' + esc(b.title || 'Parent conference') + '</h4><span class="cf-cd' + (c.live ? ' live' : c.soon ? ' soon' : '') + '" data-cd data-s="' + s0 + '" data-e="' + e0 + '"><i class="fas fa-clock"></i> ' + esc(c.text) + '</span></div>' +
            '<div class="cf-meta"><span><i class="fas fa-calendar-day"></i>' + esc(dp.long) + '</span><span><i class="fas fa-clock"></i>' + esc(nice12(b.start) + ' to ' + nice12(b.end)) + ' (Nairobi)</span>' + (b.studentName ? '<span><i class="fas fa-user-graduate"></i>About ' + esc(b.studentName) + '</span>' : '') + (b.host ? '<span><i class="fas fa-chalkboard-user"></i>With ' + esc(b.host) + '</span>' : '') + (b.via === 'queue' ? '<span><i class="fas fa-forward"></i>From the queue</span>' : '') + '</div>' +
            (url ? '<div class="cf-link"><i class="fas fa-link" style="color:#55BFB3"></i><code title="' + esc(url) + '">' + esc(url) + '</code><button type="button" class="cf-btn sm" data-copy="' + esc(id) + '"><i class="fas fa-copy"></i> Copy</button></div>'
              : '<div class="cf-link"><i class="fas fa-hourglass-half" style="color:#B7791F"></i><code style="color:#5A6E6A">The Studio Desk is adding the meeting link. It appears here by itself.</code></div>') +
            '<div class="cf-acts">' + (url ? '<a class="cf-btn ' + (c.live || c.soon ? 'go' : 'pri') + '" href="' + esc(url) + '" target="_blank" rel="noopener"><i class="fas fa-video"></i> Join the meeting</a>' : '') +
            '<button type="button" class="cf-btn" data-ics="' + esc(id) + '"><i class="fas fa-calendar-plus"></i> Add to calendar</button>' +
            '<button type="button" class="cf-btn ghost danger" data-cancel="' + esc(id) + '"><i class="fas fa-calendar-xmark"></i> Cancel</button></div></div></article>';
        });
      }
      /* queues */
      if (S.queue.length) {
        h += '<div class="cf-sec"><h3><i class="fas fa-people-line"></i> Waiting in the queue</h3><small>The moment a slot is yours we email you and the link appears above.</small></div>';
        S.queue.forEach(function (q) {
          var dp = dayParts(q.date);
          h += '<div class="cf-wait"><div class="num"><small>NO.</small>' + (q.position || '…') + '</div><div class="t"><b>' + esc(dp.wdl + ' ' + dp.n + ' ' + dp.mo + ', ' + nice12(q.start)) + '</b><br>You are <b>number ' + (q.position || '…') + '</b> in line' + (q.studentName ? ' (about ' + esc(q.studentName) + ')' : '') + '.</div><button type="button" class="cf-btn sm ghost" data-leave="' + esc(q.slotId) + '">Leave queue</button></div>';
        });
      }
      /* the calendar */
      var future = S.slots.filter(function (s) { return ms(s.endAt) > Date.now(); });
      var days = {};
      future.forEach(function (s) { var d = days[s.date] = days[s.date] || { date: s.date, free: 0, all: 0 }; d.all++; if (stateOf(s) === 'free') d.free++; });
      var dayList = Object.keys(days).sort().map(function (k) { return days[k]; });
      if (!S.day || !days[S.day]) S.day = (dayList.filter(function (d) { return d.free; })[0] || dayList[0] || {}).date || null;
      h += '<div class="cf-sec"><h3><i class="fas fa-calendar-check"></i> Book a time</h3><div class="cf-legend"><span><i class="fas fa-circle" style="color:#2EB872"></i> Free</span><span><i class="fas fa-circle" style="color:#F5C842"></i> Yours / in queue</span><span><i class="fas fa-circle" style="color:#B0532D"></i> Occupied</span><span><i class="fas fa-circle" style="color:#B8C4C1"></i> Not open yet</span></div></div>';
      if (!S.loaded) h += '<div class="cf-empty"><i class="fas fa-spinner fa-spin"></i>Loading times…</div>';
      else if (!dayList.length) h += '<div class="cf-empty"><i class="fas fa-calendar"></i>No conference times are open right now. The Studio Desk will open new days soon: check back here.</div>';
      else {
        h += '<div class="cf-days" role="tablist">' + dayList.map(function (d) {
          var dp = dayParts(d.date);
          return '<button type="button" role="tab" class="cf-day' + (d.date === S.day ? ' on' : '') + (d.free ? '' : ' none') + '" data-day="' + esc(d.date) + '" aria-selected="' + (d.date === S.day) + '"><small>' + esc(dp.wd) + '</small><b>' + esc(dp.n) + '</b><small>' + esc(dp.mo) + '</small><em>' + (d.free ? d.free + ' free' : 'Full') + '</em></button>';
        }).join('') + '</div>';
        var parts = {};
        future.filter(function (s) { return s.date === S.day; }).forEach(function (s) { var p = partOf(s.start); (parts[p[0]] = parts[p[0]] || { p: p, list: [] }).list.push(s); });
        ['morning', 'lunch', 'afternoon', 'evening'].forEach(function (k) {
          if (!parts[k]) return;
          h += '<div class="cf-part"><h5><i class="fas ' + parts[k].p[2] + '"></i> ' + parts[k].p[1] + '</h5><div class="cf-grid">' + parts[k].list.map(slotTile).join('') + '</div></div>';
        });
      }
      root.innerHTML = h;
      bind();
    }
    function slotTile(s) {
      var st = stateOf(s), q = queued(s.id), qn = s.queueCount || 0;
      var label = {
        free: '<i class="fas fa-circle-check"></i> Free: tap to book',
        mine: '<i class="fas fa-star"></i> Yours',
        queued: '<i class="fas fa-people-line"></i> In queue: number ' + (q && q.position || '…'),
        taken: '<i class="fas fa-user-lock"></i> Occupied · join queue' + (qn ? ' (' + qn + ' waiting)' : ''),
        closed: '<i class="fas fa-lock"></i> Not open yet · join queue',
        past: '<i class="fas fa-clock-rotate-left"></i> Started'
      }[st];
      return '<button type="button" class="cf-slot ' + st + '" data-slot="' + esc(s.id) + '"' + (st === 'past' ? ' disabled' : '') + ' title="' + esc((s.title || 'Parent conference') + (s.host ? ' with ' + s.host : '')) + '"><b>' + esc(nice12(s.start)) + '</b><small>to ' + esc(nice12(s.end)) + '</small><span class="st">' + label + '</span></button>';
    }
    function bind() {
      [].forEach.call(root.querySelectorAll('[data-day]'), function (b) { b.onclick = function () { S.day = b.dataset.day; render(); }; });
      [].forEach.call(root.querySelectorAll('[data-slot]'), function (b) {
        b.onclick = function () {
          var s = S.slots.filter(function (x) { return x.id === b.dataset.slot; })[0]; if (!s) return;
          var st = stateOf(s);
          if (st === 'mine') { var t = root.querySelector('.cf-ticket'); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
          if (st === 'queued') { toast('You are already in the queue for this time.', 'info'); return; }
          bookDialog(s, st);
        };
      });
      [].forEach.call(root.querySelectorAll('[data-copy]'), function (b) { b.onclick = function () { copy(S.links[b.dataset.copy] || '').then(function () { b.innerHTML = '<i class="fas fa-check"></i> Copied'; setTimeout(function () { if (document.body.contains(b)) b.innerHTML = '<i class="fas fa-copy"></i> Copy'; }, 1800); }); }; });
      [].forEach.call(root.querySelectorAll('[data-ics]'), function (b) { b.onclick = function () { var bk = S.bookings.filter(function (x) { return (x.slotId || x.id) === b.dataset.ics; })[0]; if (bk) download('Paisley conference.ics', icsFor(Object.assign({ slotId: b.dataset.ics }, bk), S.links[b.dataset.ics]), 'text/calendar'); }; });
      [].forEach.call(root.querySelectorAll('[data-cancel]'), function (b) {
        b.onclick = function () {
          confirmBox('Cancel this conference? The time goes to the next parent in the queue, so you may not get it back.', { title: 'Cancel conference', confirmLabel: 'Yes, cancel it', danger: true }).then(function (ok) {
            if (ok) busy(b, 'Cancelling…', call('cancel', { slotId: b.dataset.cancel }).then(function () { toast('Conference cancelled.'); }));
          });
        };
      });
      [].forEach.call(root.querySelectorAll('[data-leave]'), function (b) { b.onclick = function () { busy(b, 'Leaving…', call('leaveQueue', { slotId: b.dataset.leave }).then(function () { toast('You left the queue.'); })); }; });
    }
    function bookDialog(s, st) {
      var list = kids(), cur = child(), dp = dayParts(s.date);
      var free = st === 'free';
      var m = modal(free ? 'Book this time' : 'Join the queue', free ? 'fa-calendar-check' : 'fa-people-line',
        '<div class="cf-big"><div class="d"><small>' + esc(dp.wd) + '</small><b>' + esc(dp.n) + '</b><small>' + esc(dp.mo) + '</small></div><div><b style="color:#245F5A;font-size:1.05rem">' + esc(nice12(s.start) + ' to ' + nice12(s.end)) + '</b><div style="font-size:.8rem;color:#5A6E6A">' + esc(dp.long) + ' · Nairobi time</div><div style="font-size:.8rem;color:#5A6E6A">' + esc((s.title || 'Parent conference') + (s.host ? ' with ' + s.host : '')) + '</div></div></div>' +
        (free ? '' : '<div class="cf-wait" style="background:#FFFBEF"><i class="fas fa-' + (st === 'taken' ? 'user-lock' : 'lock') + '" style="color:#B7791F;font-size:1.2rem"></i><div class="t">' + (st === 'taken' ? '<b>This time is occupied.</b> Join its queue: if it comes free, it goes to the first parent in line.' : '<b>This time is not open yet.</b> Join its queue: when the Studio Desk opens it, the first parent in line gets it.') + ' We email you and the meeting link appears here.</div></div>') +
        (s.notes ? '<div style="font-size:.82rem;color:#5A6E6A;background:#F1F9F7;padding:.6rem .75rem;border-radius:10px"><i class="fas fa-circle-info" style="color:#55BFB3"></i> ' + esc(s.notes) + '</div>' : '') +
        '<label class="cf-f"><span>About which child?</span><select data-child>' + list.map(function (k) { return '<option value="' + esc(k.id) + '"' + (k.id === cur ? ' selected' : '') + '>' + esc(k.name || 'Child') + '</option>'; }).join('') + '</select></label>' +
        '<label class="cf-f"><span>What would you like to talk about? (optional)</span><textarea data-topic rows="2" maxlength="300" placeholder="For example: progress in Maths and the coming exams"></textarea></label>',
        '<span class="cf-err"></span><button type="button" class="cf-btn ghost" data-no>Not now</button><button type="button" class="cf-btn pri" data-go><i class="fas fa-' + (free ? 'check' : 'people-line') + '"></i> ' + (free ? 'Book ' + esc(nice12(s.start)) : 'Join the queue') + '</button>');
      m.foot.querySelector('[data-no]').onclick = m.close;
      m.foot.querySelector('[data-go]').onclick = function () {
        var btn = this, er = m.foot.querySelector('.cf-err');
        btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> ' + (free ? 'Booking…' : 'Joining…'); er.textContent = '';
        call('book', { slotId: s.id, studentId: m.body.querySelector('[data-child]').value, topic: m.body.querySelector('[data-topic]').value }).then(function (r) {
          if (r.booked) {
            m.body.innerHTML = '<div class="cf-ok"><div class="ring"><i class="fas fa-check"></i></div><h4>' + (r.viaQueue ? 'It just came free: it is yours!' : 'You are booked!') + '</h4><p>' + esc(dp.long + ', ' + nice12(s.start) + ' to ' + nice12(s.end)) + '. We have emailed you the details with a calendar invitation.</p>' +
              (r.link ? '<div class="cf-link" style="width:100%"><i class="fas fa-link" style="color:#55BFB3"></i><code>' + esc(r.link) + '</code><button type="button" class="cf-btn sm" data-cp><i class="fas fa-copy"></i> Copy</button></div>' : '') + '</div>';
            m.foot.innerHTML = (r.link ? '<a class="cf-btn" href="' + esc(r.link) + '" target="_blank" rel="noopener"><i class="fas fa-up-right-from-square"></i> Open the link</a>' : '') + '<button type="button" class="cf-btn pri" data-done>Done</button>';
            var cp = m.body.querySelector('[data-cp]'); if (cp) cp.onclick = function () { copy(r.link).then(function () { cp.innerHTML = '<i class="fas fa-check"></i> Copied'; }); };
          } else {
            m.body.innerHTML = '<div class="cf-ok"><div class="ring q"><i class="fas fa-people-line"></i></div><h4>' + (r.reason === 'occupied' ? 'Occupied: you are in the queue' : 'Not open yet: you are in the queue') + '</h4><p>You are <b>number ' + esc(r.position) + '</b> in line for ' + esc(dp.wdl + ' ' + nice12(s.start)) + '. ' + (r.reason === 'occupied' ? 'If it comes free' : 'When the Studio Desk opens it') + ', the first parent in line gets it: we will email you and the meeting link will appear on this page.</p></div>';
            m.foot.innerHTML = '<button type="button" class="cf-btn pri" data-done>Got it</button>';
          }
          m.foot.querySelector('[data-done]').onclick = m.close;
        }).catch(function (e) { er.textContent = errText(e); btn.disabled = false; btn.innerHTML = free ? 'Try again' : 'Try again'; });
      };
    }
    function destroy() { clearInterval(tick); S.unsubs.forEach(function (u) { try { u(); } catch (e) {} }); Object.keys(S.linkUnsubs).forEach(function (k) { S.linkUnsubs[k](); }); S.unsubs = []; S.linkUnsubs = {}; }
    render();
    return { destroy: destroy, refresh: render };
  }

  /* =========================================================
     Admin (Studio Desk)
  ========================================================= */
  function planLocal(dates, from, to, length, gap) {
    var out = [], tm = function (t) { return Number(t.slice(0, 2)) * 60 + Number(t.slice(3)); }, hm = function (x) { return String(Math.floor(x / 60)).padStart(2, '0') + ':' + String(x % 60).padStart(2, '0'); };
    if (!/^\d\d:\d\d$/.test(from) || !/^\d\d:\d\d$/.test(to) || !(length >= 5)) return out;
    dates.slice().sort().forEach(function (d) { for (var t = tm(from); t + length <= tm(to); t += length + (gap || 0)) { if (atMs(d, hm(t)) > Date.now()) out.push({ date: d, start: hm(t), end: hm(t + length) }); } });
    return out;
  }
  function mountAdmin(host, opts) {
    style();
    opts = opts || {};
    var S = { slots: [], bookings: {}, queue: {}, links: {}, view: 'calendar', loaded: false, unsubs: [], open: {} };
    host.innerHTML = '<div class="cf"></div>';
    var root = host.firstChild;
    function err(e) { root.innerHTML = '<div class="cf-empty"><i class="fas fa-lock"></i>' + esc(errText(e)) + '</div>'; }
    S.unsubs.push(liveSlots(function (rows) { S.slots = rows; S.loaded = true; render(); }, err));
    S.unsubs.push(FS().collection('conferenceBookings').onSnapshot(function (snap) { S.bookings = {}; snap.docs.forEach(function (d) { S.bookings[d.id] = d.data(); }); render(); }, function () {}));
    S.unsubs.push(FS().collection('conferenceQueue').onSnapshot(function (snap) {
      S.queue = {}; snap.docs.forEach(function (d) { var x = d.data(); (S.queue[x.slotId] = S.queue[x.slotId] || []).push(x); });
      Object.keys(S.queue).forEach(function (k) { S.queue[k].sort(function (a, b) { return (a.position || 99) - (b.position || 99); }); });
      render();
    }, function () {}));
    S.unsubs.push(FS().collection('conferenceLinks').onSnapshot(function (snap) { S.links = {}; snap.docs.forEach(function (d) { S.links[d.id] = (d.data() || {}).url || ''; }); render(); }, function () {}));

    var renderT = null;
    function render() { clearTimeout(renderT); renderT = setTimeout(draw, 30); }
    function draw() {
      if (!document.body.contains(root)) return destroy();
      var future = S.slots.filter(function (s) { return ms(s.endAt) > Date.now(); });
      var booked = future.filter(function (s) { return s.bookedBy; }).length;
      var open = future.filter(function (s) { return s.status === 'open' && !s.bookedBy; }).length;
      var closed = future.filter(function (s) { return s.status !== 'open'; }).length;
      var waiting = Object.keys(S.queue).reduce(function (a, k) { return a + S.queue[k].length; }, 0);
      var h = '<div class="cf-sec"><div><h3 style="font-size:1.15rem"><i class="fas fa-handshake" style="color:#C9A23F"></i> Conference</h3><small>Open meeting slots for parents. They book first come, first served; a taken or closed slot queues them, and when it opens the first in line gets it with an email and the link.</small></div>' +
        '<button type="button" class="cf-btn pri" data-new><i class="fas fa-calendar-plus"></i> Open new slots</button></div>';
      h += '<div class="cf-tiles">' + tile('fa-calendar-days', 'Upcoming slots', future.length, 'from today') + tile('fa-user-check', 'Booked', booked, 'parents coming') + tile('fa-door-open', 'Free and open', open, 'parents can book') + tile('fa-lock', 'Closed', closed, 'not taking bookings') + tile('fa-people-line', 'Waiting', waiting, 'parents in queues') + '</div>';
      h += '<div class="cf-seg"><button type="button" data-v="calendar" class="' + (S.view === 'calendar' ? 'on' : '') + '"><i class="fas fa-calendar-week"></i> Slots by day</button><button type="button" data-v="bookings" class="' + (S.view === 'bookings' ? 'on' : '') + '"><i class="fas fa-list-check"></i> Bookings</button><button type="button" data-v="queue" class="' + (S.view === 'queue' ? 'on' : '') + '"><i class="fas fa-people-line"></i> Queue' + (waiting ? ' (' + waiting + ')' : '') + '</button></div>';
      if (!S.loaded) h += '<div class="cf-empty"><i class="fas fa-spinner fa-spin"></i>Loading…</div>';
      else if (S.view === 'bookings') h += bookingsHtml(future);
      else if (S.view === 'queue') h += queueHtml(future);
      else h += calendarHtml(future);
      root.innerHTML = h;
      bind();
    }
    function tile(ic, l, v, s) { return '<div class="cf-tile"><div class="l"><i class="fas ' + ic + '"></i> ' + esc(l) + '</div><div class="v">' + esc(v) + '</div><div class="s">' + esc(s) + '</div></div>'; }
    function calendarHtml(future) {
      if (!future.length) return '<div class="cf-empty"><i class="fas fa-calendar-plus"></i>No slots yet. Press <b>Open new slots</b>, pick the days and a time span, paste the meeting link, and parents can book straight away.</div>';
      var days = {};
      future.forEach(function (s) { (days[s.date] = days[s.date] || []).push(s); });
      return Object.keys(days).sort().map(function (d) {
        var list = days[d], dp = dayParts(d), b = list.filter(function (s) { return s.bookedBy; }).length, o = list.filter(function (s) { return s.status === 'open'; }).length;
        return '<section class="cf-dayblock"><div class="cf-dh"><div class="d"><small>' + esc(dp.wd) + '</small><b>' + esc(dp.n) + '</b><small>' + esc(dp.mo) + '</small></div><div class="t"><b>' + esc(dp.long) + '</b><small>' + list.length + ' slots · ' + b + ' booked · ' + o + ' open</small></div>' +
          '<button type="button" class="cf-btn sm" data-dayopen="' + esc(d) + '"><i class="fas fa-door-open"></i> Open all</button><button type="button" class="cf-btn sm" data-dayclose="' + esc(d) + '"><i class="fas fa-lock"></i> Close all</button><button type="button" class="cf-btn sm ghost danger" data-dayrm="' + esc(d) + '"><i class="fas fa-trash"></i></button></div>' +
          list.map(slotRow).join('') + '</section>';
      }).join('');
    }
    function slotRow(s) {
      var bk = S.bookings[s.id], q = S.queue[s.id] || [], url = S.links[s.id] || '';
      var pill = s.status === 'open' ? '<span class="cf-pill open"><i class="fas fa-door-open"></i> Open</span>' : '<span class="cf-pill closed"><i class="fas fa-lock"></i> Closed</span>';
      var who = bk ? '<div class="cf-who"><span class="cf-pill booked"><i class="fas fa-user-check"></i> Booked</span> <b>' + esc(bk.parentName || 'Parent') + '</b>' + (bk.studentName ? ' · ' + esc(bk.studentName) : '') + (bk.via === 'queue' ? ' <small style="display:inline;color:#7a5b06">(from the queue)</small>' : '') +
          '<small>' + esc([bk.parentEmail, bk.parentPhone].filter(Boolean).join(' · ')) + '</small>' + (bk.topic ? '<small title="' + esc(bk.topic) + '"><i class="fas fa-comment"></i> ' + esc(bk.topic) + '</small>' : '') + '</div>'
        : '<div class="cf-who" style="color:#5A6E6A">' + (s.status === 'open' ? 'Free: parents can book' : 'Closed: parents can only queue') + '</div>';
      if (q.length) who += '<ol class="cf-ql">' + q.map(function (x) { return '<li><b>' + (x.position || '·') + '.</b> ' + esc(x.parentName || 'Parent') + (x.studentName ? ' (' + esc(x.studentName) + ')' : '') + '</li>'; }).join('') + '</ol>';
      return '<div class="cf-ar"><div class="tm"><b>' + esc(nice12(s.start) + '–' + nice12(s.end)) + '</b><small>' + esc((s.title || 'Parent conference') + (s.host ? ' · ' + s.host : '')) + '</small></div><div>' + pill + (q.length ? '<div style="margin-top:.3rem"><span class="cf-pill q"><i class="fas fa-people-line"></i> ' + q.length + ' waiting</span></div>' : '') + '</div>' +
        '<div style="min-width:0">' + who + (url ? '<small style="display:block;margin-top:.25rem;color:#5A6E6A;overflow:hidden;text-overflow:ellipsis;white-space:nowrap"><i class="fas fa-link" style="color:#55BFB3"></i> ' + esc(url) + '</small>' : '<small style="color:#C0392B"><i class="fas fa-triangle-exclamation"></i> No meeting link</small>') + '</div>' +
        '<div class="cf-acts">' + (s.status === 'open' ? '<button type="button" class="cf-btn sm" data-close="' + esc(s.id) + '"><i class="fas fa-lock"></i> Close</button>' : '<button type="button" class="cf-btn sm go" data-open="' + esc(s.id) + '" title="Open for booking; the first parent in its queue gets it"><i class="fas fa-door-open"></i> Open</button>') +
        '<button type="button" class="cf-btn sm" data-edit="' + esc(s.id) + '"><i class="fas fa-pen"></i> Edit</button>' + (bk ? '<button type="button" class="cf-btn sm" data-free="' + esc(s.id) + '" title="Cancel this booking; the parent is told and the slot goes to the queue"><i class="fas fa-user-xmark"></i> Free</button>' : '') +
        '<button type="button" class="cf-btn sm ghost danger" data-rm="' + esc(s.id) + '" aria-label="Delete slot"><i class="fas fa-trash"></i></button></div></div>';
    }
    function bookingsHtml(future) {
      var rows = future.filter(function (s) { return S.bookings[s.id]; });
      if (!rows.length) return '<div class="cf-empty"><i class="fas fa-list-check"></i>No bookings yet.</div>';
      return '<div class="cf-scroll"><table class="cf-tbl"><thead><tr><th>When</th><th>Parent</th><th>Child</th><th>Contact</th><th>Topic</th><th>Booked</th><th></th></tr></thead><tbody>' + rows.map(function (s) {
        var b = S.bookings[s.id], dp = dayParts(s.date);
        return '<tr><td><b style="color:#245F5A">' + esc(dp.wd + ' ' + dp.n + ' ' + dp.mo) + '</b><br><small>' + esc(nice12(s.start) + '–' + nice12(s.end)) + '</small></td><td><b>' + esc(b.parentName || 'Parent') + '</b></td><td>' + esc(b.studentName || '') + '</td><td><small>' + esc(b.parentEmail || '') + '<br>' + esc(b.parentPhone || '') + '</small></td><td><small>' + esc(b.topic || '–') + '</small></td><td><small>' + (b.via === 'queue' ? 'From the queue' : 'Booked directly') + '</small></td>' +
          '<td>' + (S.links[s.id] ? '<a class="cf-btn sm" href="' + esc(S.links[s.id]) + '" target="_blank" rel="noopener"><i class="fas fa-video"></i> Join</a>' : '') + '</td></tr>';
      }).join('') + '</tbody></table></div>';
    }
    function queueHtml(future) {
      var rows = future.filter(function (s) { return (S.queue[s.id] || []).length; });
      if (!rows.length) return '<div class="cf-empty"><i class="fas fa-people-line"></i>Nobody is waiting. When a parent picks a taken or closed slot, they queue here.</div>';
      return rows.map(function (s) {
        var dp = dayParts(s.date), q = S.queue[s.id];
        return '<section class="cf-dayblock"><div class="cf-dh"><div class="d"><small>' + esc(dp.wd) + '</small><b>' + esc(dp.n) + '</b><small>' + esc(dp.mo) + '</small></div><div class="t"><b>' + esc(nice12(s.start) + '–' + nice12(s.end)) + '</b><small>' + (s.bookedBy ? 'Booked by ' + esc((S.bookings[s.id] || {}).parentName || 'a parent') : s.status === 'open' ? 'Open and free' : 'Closed') + ' · ' + q.length + ' waiting</small></div>' +
          (s.status !== 'open' ? '<button type="button" class="cf-btn sm go" data-open="' + esc(s.id) + '"><i class="fas fa-door-open"></i> Open: give it to number 1</button>' : (s.bookedBy ? '<button type="button" class="cf-btn sm" data-free="' + esc(s.id) + '"><i class="fas fa-user-xmark"></i> Free it for number 1</button>' : '')) + '</div>' +
          '<div style="padding:.6rem 1rem"><ol class="cf-ql">' + q.map(function (x) { return '<li style="font-size:.84rem"><b>' + (x.position || '·') + '.</b> ' + esc(x.parentName || 'Parent') + (x.studentName ? ' · ' + esc(x.studentName) : '') + (x.topic ? ' <small style="display:inline">· ' + esc(x.topic) + '</small>' : '') + '</li>'; }).join('') + '</ol></div></section>';
      }).join('');
    }
    function idsOfDay(d) { return S.slots.filter(function (s) { return s.date === d && ms(s.endAt) > Date.now(); }).map(function (s) { return s.id; }); }
    function bind() {
      root.querySelector('[data-new]').onclick = function () { createDialog(); };
      [].forEach.call(root.querySelectorAll('[data-v]'), function (b) { b.onclick = function () { S.view = b.dataset.v; draw(); }; });
      function each(sel, fn) { [].forEach.call(root.querySelectorAll(sel), function (b) { b.onclick = function () { fn(b); }; }); }
      each('[data-open]', function (b) { busy(b, 'Opening…', call('setStatus', { slotIds: [b.dataset.open], status: 'open' }).then(function (r) { toast(r.promoted ? 'Opened: the first parent in the queue got it and was emailed.' : 'Slot opened for booking.'); })); });
      each('[data-close]', function (b) { busy(b, 'Closing…', call('setStatus', { slotIds: [b.dataset.close], status: 'closed' }).then(function () { toast('Slot closed. Parents can still join its queue.'); })); });
      each('[data-dayopen]', function (b) { busy(b, 'Opening…', call('setStatus', { slotIds: idsOfDay(b.dataset.dayopen), status: 'open' }).then(function (r) { toast('Day opened' + (r.promoted ? ': ' + r.promoted + ' queued parent' + (r.promoted === 1 ? '' : 's') + ' got a slot.' : '.')); })); });
      each('[data-dayclose]', function (b) { busy(b, 'Closing…', call('setStatus', { slotIds: idsOfDay(b.dataset.dayclose), status: 'closed' }).then(function () { toast('Day closed. Existing bookings stay.'); })); });
      each('[data-dayrm]', function (b) {
        var ids = idsOfDay(b.dataset.dayrm), nb = ids.filter(function (i) { return S.bookings[i]; }).length;
        promptBox('Delete all ' + ids.length + ' slots on ' + dayParts(b.dataset.dayrm).long + '?' + (nb ? ' ' + nb + ' booked parent' + (nb === 1 ? ' is' : 's are') + ' emailed that it is cancelled. Reason (optional):' : ''), { title: 'Delete the day', confirmLabel: 'Delete slots', placeholder: 'For example: the school is closed that day' }).then(function (reason) {
          if (reason === null) return;
          busy(b, 'Deleting…', call('remove', { slotIds: ids, reason: reason }).then(function (r) { toast(r.removed + ' slots deleted.'); }));
        });
      });
      each('[data-free]', function (b) {
        var bk = S.bookings[b.dataset.free] || {};
        promptBox('Cancel ' + (bk.parentName || 'this parent') + '’s booking? They are emailed, and the slot goes to the first parent in the queue. Reason (optional):', { title: 'Free this slot', confirmLabel: 'Free the slot', placeholder: 'For example: the tutor is unwell' }).then(function (reason) {
          if (reason === null) return;
          busy(b, 'Freeing…', call('release', { slotId: b.dataset.free, reason: reason }).then(function (r) { toast(r.passedTo ? 'Freed and passed to ' + r.passedTo + ', who was emailed.' : 'Slot freed.'); }));
        });
      });
      each('[data-rm]', function (b) {
        var bk = S.bookings[b.dataset.rm];
        confirmBox('Delete this slot?' + (bk ? ' ' + (bk.parentName || 'The parent') + ' is emailed that the conference is cancelled.' : '') + ' Parents waiting in its queue are removed.', { title: 'Delete slot', confirmLabel: 'Delete', danger: true }).then(function (ok) {
          if (ok) busy(b, '', call('remove', { slotIds: [b.dataset.rm] }).then(function () { toast('Slot deleted.'); }));
        });
      });
      each('[data-edit]', function (b) { editDialog(S.slots.filter(function (s) { return s.id === b.dataset.edit; })[0]); });
    }
    function editDialog(s) {
      if (!s) return;
      var dp = dayParts(s.date), bk = S.bookings[s.id];
      var m = modal('Edit slot', 'fa-pen', '<div class="cf-big"><div class="d"><small>' + esc(dp.wd) + '</small><b>' + esc(dp.n) + '</b><small>' + esc(dp.mo) + '</small></div><div><b style="color:#245F5A">' + esc(nice12(s.start) + ' to ' + nice12(s.end)) + '</b><div style="font-size:.8rem;color:#5A6E6A">' + (bk ? 'Booked by ' + esc(bk.parentName || 'a parent') : 'Not booked') + '</div></div></div>' +
        '<label class="cf-f"><span>Meeting link</span><input data-link type="url" value="' + esc(S.links[s.id] || '') + '" placeholder="https://meet.google.com/..."></label>' +
        (bk ? '<div style="font-size:.78rem;color:#5A6E6A"><i class="fas fa-envelope" style="color:#55BFB3"></i> If you change the link, ' + esc(bk.parentName || 'the parent') + ' gets an email with the new one.</div>' : '') +
        '<div class="cf-row"><label class="cf-f"><span>Title</span><input data-title value="' + esc(s.title || '') + '"></label><label class="cf-f"><span>With (host)</span><input data-host value="' + esc(s.host || '') + '" placeholder="For example: the Principal"></label></div>' +
        '<label class="cf-f"><span>Note for parents</span><textarea data-notes rows="2">' + esc(s.notes || '') + '</textarea></label>',
        '<span class="cf-err"></span><button type="button" class="cf-btn ghost" data-no>Cancel</button><button type="button" class="cf-btn pri" data-go><i class="fas fa-floppy-disk"></i> Save</button>');
      m.foot.querySelector('[data-no]').onclick = m.close;
      m.foot.querySelector('[data-go]').onclick = function () {
        var btn = this, q = function (k) { return m.body.querySelector('[data-' + k + ']').value; };
        btn.disabled = true;
        call('update', { slotId: s.id, link: q('link'), title: q('title'), host: q('host'), notes: q('notes') }).then(function (r) { m.close(); toast(r.linkChanged && bk ? 'Saved. The parent was emailed the new link.' : 'Saved.'); })
          .catch(function (e) { m.foot.querySelector('.cf-err').textContent = errText(e); btn.disabled = false; });
      };
    }
    function createDialog() {
      var C = { dates: {}, month: todayStr().slice(0, 7) };
      var has = {}; S.slots.forEach(function (s) { has[s.date] = 1; });
      var m = modal('Open new slots', 'fa-calendar-plus',
        '<div class="cf-f"><span>1. Pick the days</span><div data-cal></div><div class="cf-acts" style="margin-top:.3rem"><button type="button" class="cf-btn sm" data-quick="week"><i class="fas fa-calendar-week"></i> Mon–Fri next week</button><button type="button" class="cf-btn sm" data-quick="clear">Clear</button></div></div>' +
        '<div class="cf-f"><span>2. Time span and meeting length</span><div class="cf-row"><label class="cf-f"><span>From</span><input type="time" data-from value="14:00"></label><label class="cf-f"><span>To</span><input type="time" data-to value="16:00"></label>' +
        '<label class="cf-f"><span>Each meeting</span><select data-len>' + [10, 15, 20, 30, 45, 60].map(function (n) { return '<option value="' + n + '"' + (n === 20 ? ' selected' : '') + '>' + n + ' minutes</option>'; }).join('') + '</select></label>' +
        '<label class="cf-f"><span>Break between</span><select data-gap>' + [0, 5, 10, 15].map(function (n) { return '<option value="' + n + '"' + (n === 5 ? ' selected' : '') + '>' + (n ? n + ' minutes' : 'No break') + '</option>'; }).join('') + '</select></label></div></div>' +
        '<label class="cf-f"><span>3. Meeting link</span><input data-link type="url" placeholder="https://meet.google.com/abc-defg-hij  or a Zoom / Teams link"></label>' +
        '<div class="cf-row"><label class="cf-f"><span>Title</span><input data-title value="Parent conference"></label><label class="cf-f"><span>With (host)</span><input data-host placeholder="For example: the Principal"></label></div>' +
        '<label class="cf-f"><span>Note for parents (optional)</span><textarea data-notes rows="2" placeholder="For example: have your child’s latest report card ready"></textarea></label>' +
        '<label class="cf-f"><span>When they appear</span><select data-status><option value="open">Open now: parents can book straight away</option><option value="closed">Closed for now: parents can queue; I will open them later</option></select></label>' +
        '<div class="cf-prev" data-prev></div>',
        '<span class="cf-err"></span><button type="button" class="cf-btn ghost" data-no>Cancel</button><button type="button" class="cf-btn pri" data-go><i class="fas fa-calendar-plus"></i> Open slots</button>', true);
      var q = function (k) { return m.body.querySelector('[data-' + k + ']'); };
      function cal() {
        var y = Number(C.month.slice(0, 4)), mo = Number(C.month.slice(5)) - 1, first = new Date(Date.UTC(y, mo, 1)), days = new Date(Date.UTC(y, mo + 1, 0)).getUTCDate(), lead = (first.getUTCDay() + 6) % 7, today = todayStr();
        var h = '<div class="cf-calh"><button type="button" class="cf-btn sm ghost" data-mo="-1" aria-label="Previous month"><i class="fas fa-chevron-left"></i></button><b>' + first.toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }) + '</b><button type="button" class="cf-btn sm ghost" data-mo="1" aria-label="Next month"><i class="fas fa-chevron-right"></i></button></div><div class="cf-cal">' +
          ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(function (d) { return '<div class="h">' + d + '</div>'; }).join('');
        for (var i = 0; i < lead; i++) h += '<div></div>';
        for (var d = 1; d <= days; d++) {
          var ds = C.month + '-' + String(d).padStart(2, '0');
          h += '<button type="button" data-d="' + ds + '" class="' + (C.dates[ds] ? 'on' : '') + (has[ds] ? ' has' : '') + '"' + (ds < today ? ' disabled' : '') + (has[ds] ? ' title="Already has slots"' : '') + '>' + d + '</button>';
        }
        q('cal').innerHTML = h + '</div>';
        [].forEach.call(q('cal').querySelectorAll('[data-d]'), function (b) { b.onclick = function () { if (C.dates[b.dataset.d]) delete C.dates[b.dataset.d]; else C.dates[b.dataset.d] = 1; cal(); prev(); }; });
        [].forEach.call(q('cal').querySelectorAll('[data-mo]'), function (b) { b.onclick = function () { var dt = new Date(Date.UTC(y, mo + Number(b.dataset.mo), 1)); C.month = dt.toISOString().slice(0, 7); cal(); }; });
      }
      function prev() {
        var plan = planLocal(Object.keys(C.dates), q('from').value, q('to').value, Number(q('len').value), Number(q('gap').value));
        var byDay = {}; plan.forEach(function (p) { (byDay[p.date] = byDay[p.date] || []).push(p); });
        q('prev').innerHTML = !Object.keys(C.dates).length ? '<i class="fas fa-circle-info"></i> Pick one or more days on the calendar.' :
          '<b>' + plan.length + '</b> slot' + (plan.length === 1 ? '' : 's') + ' on ' + Object.keys(byDay).length + ' day' + (Object.keys(byDay).length === 1 ? '' : 's') + (plan.length ? ', the same link for all (you can change one later).' : ': widen the time span or shorten the meetings.') +
          Object.keys(byDay).sort().slice(0, 3).map(function (d) { return '<div class="cf-chips"><span style="background:#245F5A;color:#fff">' + esc(dayParts(d).wd + ' ' + dayParts(d).n + ' ' + dayParts(d).mo) + '</span>' + byDay[d].slice(0, 14).map(function (p) { return '<span>' + esc(nice12(p.start)) + '</span>'; }).join('') + (byDay[d].length > 14 ? '<span>+' + (byDay[d].length - 14) + '</span>' : '') + '</div>'; }).join('') +
          (Object.keys(byDay).length > 3 ? '<div style="margin-top:.3rem">and ' + (Object.keys(byDay).length - 3) + ' more days</div>' : '');
      }
      ['from', 'to', 'len', 'gap'].forEach(function (k) { q(k).oninput = q(k).onchange = prev; });
      [].forEach.call(m.body.querySelectorAll('[data-quick]'), function (b) {
        b.onclick = function () {
          if (b.dataset.quick === 'clear') C.dates = {};
          else { var now = new Date(todayStr() + 'T12:00:00Z'), add = ((8 - now.getUTCDay()) % 7) || 7; for (var i = 0; i < 5; i++) { var d = new Date(now.getTime() + (add + i) * 864e5); C.dates[d.toISOString().slice(0, 10)] = 1; C.month = Object.keys(C.dates).sort()[0].slice(0, 7); } }
          cal(); prev();
        };
      });
      cal(); prev();
      m.foot.querySelector('[data-no]').onclick = m.close;
      m.foot.querySelector('[data-go]').onclick = function () {
        var btn = this, er = m.foot.querySelector('.cf-err');
        er.textContent = '';
        if (!Object.keys(C.dates).length) { er.textContent = 'Pick at least one day.'; return; }
        if (!q('link').value.trim()) { er.textContent = 'Paste the meeting link.'; q('link').focus(); return; }
        btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Opening…';
        call('create', { dates: Object.keys(C.dates), from: q('from').value, to: q('to').value, length: Number(q('len').value), gap: Number(q('gap').value), link: q('link').value, title: q('title').value, host: q('host').value, notes: q('notes').value, status: q('status').value }).then(function (r) {
          m.close();
          alertBox(r.made + ' slot' + (r.made === 1 ? '' : 's') + ' created' + (r.skipped ? ' (' + r.skipped + ' already existed and were left as they were)' : '') + '. ' + (q('status').value === 'open' ? 'Parents can book them now in the Parent Portal.' : 'They are closed: open them when you are ready, and the first parent in each queue gets their slot.'), { title: 'Slots opened', type: 'success' });
        }).catch(function (e) { er.textContent = errText(e); btn.disabled = false; btn.innerHTML = '<i class="fas fa-calendar-plus"></i> Try again'; });
      };
    }
    function destroy() { S.unsubs.forEach(function (u) { try { u(); } catch (e) {} }); S.unsubs = []; }
    return { destroy: destroy };
  }

  global.Conference = { mountAdmin: mountAdmin, mountParent: mountParent, _planLocal: planLocal };
})(window);
