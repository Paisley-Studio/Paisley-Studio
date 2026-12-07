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
      my: d.toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: TZ }),
      long: d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: TZ })
    };
  }
  function nice12(t) { var h = Number(t.slice(0, 2)), m = t.slice(3); return (h % 12 || 12) + (m === '00' ? '' : ':' + m) + (h < 12 ? ' am' : ' pm'); }
  function todayStr(off) { var d = new Date(Date.now() + (off || 0) * 864e5); return d.toLocaleDateString('en-CA', { timeZone: TZ }); }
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
      '.cf-btn.go{background:var(--cf-teal);border-color:var(--cf-teal);color:#0F2E2B}.cf-btn.go:hover{background:#4AAFA4;color:#0F2E2B}',
      '.cf-btn.sm{padding:.36rem .7rem;font-size:.75rem}.cf-btn.ghost{border-color:transparent;background:transparent}.cf-btn.ghost:hover{background:var(--cf-sage)}.cf-btn.danger{color:var(--cf-red)}.cf-btn.danger:hover{border-color:var(--cf-red)}',
      '.cf-head h2{margin:0;font-size:1.3rem;color:var(--cf-deep);display:flex;align-items:center;gap:.5rem}.cf-head p{margin:.3rem 0 0;color:var(--cf-muted);font-size:.86rem;max-width:64ch;line-height:1.5}',
      '.cf-sec{display:flex;align-items:center;justify-content:space-between;gap:.6rem;flex-wrap:wrap}.cf-sec h3{margin:0;font-size:1rem;color:var(--cf-deep);display:flex;align-items:center;gap:.45rem}.cf-sec small{color:var(--cf-muted);font-size:.78rem}',
      /* ticket */
      '.cf-ticket{display:grid;grid-template-columns:96px 1fr;background:#fff;border:1px solid var(--cf-line);border-radius:16px;overflow:hidden}',
      '.cf-date{background:var(--cf-deep);color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:1rem .5rem}',
      '.cf-date small{font-size:.7rem;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:#CFE6E2}.cf-date b{font-size:2rem;line-height:1}.cf-date span{font-size:.78rem;font-weight:700}',
      '.cf-tb{padding:1rem 1.15rem;display:grid;gap:.6rem;min-width:0}.cf-tb h4{margin:0;font-size:1.05rem;color:var(--cf-deep)}.cf-meta{display:flex;flex-wrap:wrap;gap:.35rem .9rem;font-size:.8rem;color:var(--cf-muted)}.cf-meta i{color:var(--cf-deep);margin-right:.25rem}',
      '.cf-cd{display:inline-flex;align-items:center;gap:.4rem;font-size:.75rem;font-weight:800;padding:.25rem .65rem;border-radius:99px;background:var(--cf-sage);color:var(--cf-deep)}.cf-cd.live{background:var(--cf-red);color:#fff}.cf-cd.soon{background:var(--cf-gold);color:var(--cf-ink)}',
      '.cf-link{display:flex;align-items:center;gap:.4rem;background:var(--cf-paper);border:1px solid var(--cf-line);border-radius:12px;padding:.35rem .35rem .35rem .75rem;min-width:0}.cf-link code{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-family:inherit;font-weight:700;font-size:.82rem;color:var(--cf-deep)}',
      '.cf-acts{display:flex;flex-wrap:wrap;gap:.45rem}',
      '.cf-wait{display:flex;align-items:center;gap:.8rem;background:#fff;border:1px solid var(--cf-line);border-left:4px solid var(--cf-gold);border-radius:12px;padding:.7rem .9rem}.cf-wait .num{width:42px;height:42px;border-radius:50%;background:var(--cf-gold);color:var(--cf-ink);display:flex;align-items:center;justify-content:center;font-weight:800;flex-shrink:0;flex-direction:column;line-height:1}.cf-wait .num small{font-size:.5rem;letter-spacing:.06em}',
      '.cf-wait .t{flex:1;min-width:0;font-size:.82rem}.cf-wait .t b{color:var(--cf-ink)}',
      /* the month board: a day panel (left) and the full month (right) */
      '.cf-board{display:grid;grid-template-columns:minmax(250px,310px) minmax(0,1fr);background:#fff;border:1px solid var(--cf-line);border-radius:18px;overflow:hidden;min-height:470px}',
      '@media(max-width:800px){.cf-board{grid-template-columns:1fr}.cf-side{order:2}}',
      '.cf-side{background:var(--cf-deep);color:#fff;padding:1.3rem 1.25rem 1.2rem;display:flex;flex-direction:column;min-width:0}',
      '.cf-sh{display:flex;align-items:center;gap:.45rem;font-size:.7rem;font-weight:800;letter-spacing:.09em;text-transform:uppercase;color:#CFE6E2}',
      '.cf-bign{font-size:5.6rem;font-weight:800;line-height:1;margin-top:.8rem;letter-spacing:-.03em;text-align:center}',
      '.cf-wd{font-size:1.1rem;font-weight:700;letter-spacing:.1em;text-transform:uppercase;text-align:center;margin-top:.2rem}.cf-mo{font-size:.8rem;color:#CFE6E2;text-align:center;margin:.15rem 0 1rem}',
      '.cf-sum{font-size:.76rem;color:#CFE6E2;text-align:center;margin:-.55rem 0 .8rem}',
      '.cf-side h6{margin:0 0 .5rem;font-size:.8rem;font-weight:800;color:#fff}',
      '.cf-tl{display:grid;gap:.4rem;max-height:290px;overflow:auto;padding-right:.15rem;scrollbar-width:thin;scrollbar-color:#55BFB3 transparent}',
      '.cf-tr{display:flex;align-items:center;justify-content:space-between;gap:.6rem;width:100%;font:inherit;color:#fff;background:#2C6B65;border:1px solid #3B7B75;border-radius:12px;padding:.55rem .7rem;cursor:pointer;text-align:left;transition:background .15s,border-color .15s}',
      '.cf-tr:hover{background:#317570;border-color:#55BFB3}.cf-tr:focus-visible{outline:2px solid #F5C842;outline-offset:1px}.cf-tr:disabled{opacity:.5;cursor:default}',
      '.cf-tr .t{min-width:0}.cf-tr .t b{display:block;font-size:.95rem}.cf-tr .t small{display:block;font-size:.7rem;color:#CFE6E2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.cf-tag{flex-shrink:0;display:inline-flex;align-items:center;gap:.3rem;font-size:.7rem;font-weight:800;padding:.25rem .6rem;border-radius:99px;border:1.5px solid transparent}',
      '.cf-tag.free,.cf-tag.open{background:#fff;color:#245F5A}.cf-tag.taken,.cf-tag.booked{background:#1B4A46;color:#fff}.cf-tag.mine{background:#F5C842;color:#263331}.cf-tag.queued{color:#F5C842;border-color:#F5C842}.cf-tag.closed{color:#CFE6E2;border-color:#6FA39D;border-style:dashed}.cf-tag.past{color:#CFE6E2}',
      '.cf-none{font-size:.84rem;color:#CFE6E2;text-align:center;margin:.3rem 0;line-height:1.55}',
      '.cf-sf{margin-top:auto;padding-top:1rem;font-size:.74rem;color:#CFE6E2;line-height:1.5}.cf-sf i{color:#F5C842;margin-right:.2rem}',
      '.cf-add{margin-top:auto;display:flex;align-items:center;justify-content:space-between;gap:.6rem;width:100%;font:inherit;font-size:.86rem;font-style:italic;font-weight:600;color:#fff;background:transparent;border:0;border-bottom:1.5px solid #CFE6E2;padding:1rem 0 .45rem;cursor:pointer;text-align:left}',
      '.cf-add i{width:26px;height:26px;border:1.5px solid #fff;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font-style:normal;font-size:.72rem;flex-shrink:0;transition:background .15s,color .15s}.cf-add:hover i{background:#fff;color:#245F5A}',
      '.cf-dl{display:flex;gap:1rem;flex-wrap:wrap;margin-top:.7rem}.cf-dl button{font:inherit;font-size:.74rem;font-weight:700;color:#CFE6E2;background:none;border:0;padding:0;cursor:pointer;text-decoration:underline;text-underline-offset:3px}.cf-dl button:hover{color:#fff}.cf-dl button.danger:hover{color:#F5C842}',
      '.cf-mon{padding:1.3rem 1.4rem 1.1rem;display:flex;flex-direction:column;gap:.65rem;min-width:0}',
      '.cf-yr{display:flex;align-items:center;justify-content:space-between;gap:.6rem}.cf-yr b{font-size:1.35rem;color:var(--cf-ink)}.cf-yr span{display:flex;align-items:center;gap:.3rem}.cf-yr em{font-style:normal;font-size:1.3rem;font-weight:700;color:#A9B6B3;min-width:3.2ch;text-align:center}',
      '.cf-nav{width:32px;height:32px;border-radius:50%;border:0;background:transparent;color:#8FA19D;cursor:pointer;font-size:.8rem}.cf-nav:hover{background:var(--cf-sage);color:var(--cf-deep)}',
      '.cf-ms{display:flex;justify-content:space-between;gap:.1rem;overflow-x:auto;border-bottom:1px solid var(--cf-line);padding-bottom:.5rem}',
      '.cf-ms button{font:inherit;font-size:.72rem;font-weight:600;color:#8FA19D;background:none;border:0;padding:.2rem .35rem;cursor:pointer;position:relative;border-radius:6px}.cf-ms button:hover{color:var(--cf-deep)}.cf-ms button.on{color:var(--cf-ink);font-weight:800}',
      '.cf-ms button.has::after{content:"";position:absolute;left:50%;bottom:-3px;width:4px;height:4px;margin-left:-2px;border-radius:50%;background:var(--cf-teal)}',
      '.cf-wk,.cf-g7{display:grid;grid-template-columns:repeat(7,minmax(0,1fr))}.cf-wk span{text-align:center;font-size:.76rem;font-weight:800;color:var(--cf-muted);letter-spacing:.05em;text-transform:uppercase;padding:.25rem 0}',
      '.cf-g7{row-gap:.15rem}',
      '.cf-dc{font:inherit;background:none;border:0;padding:.3rem 0 .25rem;display:flex;flex-direction:column;align-items:center;gap:.12rem;cursor:pointer;color:var(--cf-ink);min-height:60px;border-radius:12px}',
      '.cf-dc .n{position:relative;width:38px;height:38px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:.9rem;font-weight:600;transition:background .15s}',
      '.cf-dc:hover .n{background:var(--cf-sage)}.cf-dc:focus-visible{outline:none}.cf-dc:focus-visible .n{box-shadow:0 0 0 2px var(--cf-teal)}',
      '.cf-dc .dot{position:absolute;top:1px;right:1px;width:8px;height:8px;border-radius:50%;border:1.5px solid #fff}',
      '.cf-dc.free .dot,.cf-dc.open .dot{background:var(--cf-teal)}.cf-dc.mine .dot,.cf-dc.booked .dot{background:var(--cf-gold)}.cf-dc.full .dot,.cf-dc.closed .dot{background:#B8C4C1}',
      '.cf-dc small{font-size:.62rem;font-weight:700;color:var(--cf-deep);white-space:nowrap}.cf-dc.full small,.cf-dc.closed small{color:#8FA19D}',
      '.cf-dc.out{color:#C3CDCB}.cf-dc.past{color:#A9B6B3}.cf-dc.has .n{font-weight:800}',
      '.cf-dc.today .n{box-shadow:inset 0 0 0 2px var(--cf-teal)}',
      '.cf-dc.sel .n{background:var(--cf-deep);color:#fff;font-weight:800}.cf-dc.sel:hover .n{background:var(--cf-deep)}',
      '@media(max-width:560px){.cf-dc small{display:none}.cf-dc{min-height:46px}.cf-dc .n{width:34px;height:34px}.cf-mon{padding:1rem .6rem}}',
      '.cf-legend{display:flex;gap:.5rem 1rem;flex-wrap:wrap;font-size:.72rem;color:var(--cf-muted);margin-top:auto;padding-top:.7rem;border-top:1px solid var(--cf-line)}.cf-legend span{display:inline-flex;align-items:center;gap:.35rem}.cf-legend b{width:8px;height:8px;border-radius:50%;display:inline-block}',
      '.cf-empty{text-align:center;padding:2rem 1rem;color:var(--cf-muted);border:1.5px dashed var(--cf-line);border-radius:14px;background:#fff}.cf-empty i{display:block;font-size:1.6rem;color:var(--cf-teal);margin-bottom:.5rem}',
      '.cf-info{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:.6rem .9rem;background:#F1F9F7;border-radius:12px;padding:.75rem .9rem}.cf-info span{display:block;font-size:.64rem;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:#5A6E6A}.cf-info b{font-size:.86rem;color:#263331;word-break:break-word}',
      '@keyframes cf-pop{from{transform:translateY(8px);opacity:0}to{transform:none;opacity:1}}',
      /* modal */
      '.cf-ov{position:fixed;inset:0;background:rgba(15,32,30,.55);z-index:10050;display:flex;align-items:center;justify-content:center;padding:1rem;animation:cf-fade .2s}@keyframes cf-fade{from{opacity:0}}',
      '.cf-modal{background:#fff;border-radius:18px;width:min(560px,100%);max-height:92vh;display:flex;flex-direction:column;box-shadow:0 30px 70px -30px rgba(0,0,0,.6);animation:cf-pop .3s ease;font-family:Quicksand,Arial,sans-serif;color:#263331}.cf-modal.wide{width:min(860px,100%)}',
      '.cf-mh{display:flex;align-items:center;justify-content:space-between;padding:1rem 1.2rem;border-bottom:1px solid rgba(38,51,49,.1)}.cf-mh h3{margin:0;font-size:1.05rem;color:#245F5A;display:flex;gap:.5rem;align-items:center}.cf-mh button{border:0;background:transparent;font-size:1.1rem;cursor:pointer;color:#5A6E6A}',
      '.cf-mb{padding:1.1rem 1.2rem;overflow:auto;display:grid;gap:.85rem}.cf-mf{padding:.85rem 1.2rem;border-top:1px solid rgba(38,51,49,.1);display:flex;gap:.5rem;justify-content:flex-end;align-items:center;flex-wrap:wrap}',
      '.cf-f{display:grid;gap:.3rem}.cf-f>span{font-size:.72rem;font-weight:800;letter-spacing:.05em;text-transform:uppercase;color:#5A6E6A}.cf-f input,.cf-f select,.cf-f textarea{font:inherit;font-size:.88rem;padding:.6rem .7rem;border:1.5px solid rgba(38,51,49,.15);border-radius:10px;background:#fff;color:#263331;width:100%}.cf-f input:focus,.cf-f select:focus,.cf-f textarea:focus{outline:none;border-color:#55BFB3}',
      '.cf-row{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:.7rem}',
      '.cf-err{color:#C0392B;font-size:.8rem;font-weight:700;margin-right:auto}',
      '.cf-big{display:flex;align-items:center;gap:1rem;background:#F1F9F7;border-radius:14px;padding:.9rem 1rem}.cf-big .d{background:#245F5A;color:#fff;border-radius:12px;padding:.5rem .7rem;text-align:center;line-height:1.1}.cf-big .d small{display:block;font-size:.62rem;letter-spacing:.06em;text-transform:uppercase;color:#a9dcd4}.cf-big .d b{font-size:1.4rem}',
      '.cf-ok{text-align:center;display:grid;gap:.6rem;justify-items:center}.cf-ok .ring{width:74px;height:74px;border-radius:50%;background:#245F5A;color:#fff;display:flex;align-items:center;justify-content:center;font-size:2rem;animation:cf-bounce .6s cubic-bezier(.2,1.6,.4,1)}.cf-ok .ring.q{background:#F5C842;color:#263331}',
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
      '.cf-cal{display:grid;grid-template-columns:repeat(7,1fr);gap:2px}.cf-cal .h{font-size:.66rem;font-weight:800;text-align:center;color:#5A6E6A;text-transform:uppercase;padding:.2rem 0}.cf-cal button{font:inherit;font-size:.84rem;font-weight:600;border:0;background:transparent;border-radius:50%;width:38px;height:38px;justify-self:center;cursor:pointer;color:#263331;position:relative}.cf-cal button:hover{background:#E5F2EF}.cf-cal button.on{background:#245F5A;color:#fff;font-weight:800}.cf-cal button:disabled{color:#C3CDCB;cursor:default;background:transparent}.cf-cal button.has::after{content:"";position:absolute;top:2px;right:2px;width:7px;height:7px;border-radius:50%;background:#F5C842;border:1.5px solid #fff}',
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

  /* The month board both portals share: the chosen day on a deep-green panel (left) and the
     whole month (right). Dates with times carry a dot and a short label. */
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function pad(n) { return String(n).padStart(2, '0'); }
  function shiftMonth(m, k) { return new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5)) - 1 + k, 1)).toISOString().slice(0, 7); }
  function monthsOf(list) { var o = {}; list.forEach(function (s) { o[String(s.date).slice(0, 7)] = 1; }); return o; }
  function boardHtml(o) {
    var y = Number(o.month.slice(0, 4)), mo = Number(o.month.slice(5)) - 1, first = Date.UTC(y, mo, 1), lead = (new Date(first).getUTCDay() + 6) % 7;
    var dim = new Date(Date.UTC(y, mo + 1, 0)).getUTCDate(), cells = Math.ceil((lead + dim) / 7) * 7, today = todayStr();
    var h = '<div class="cf-board"><aside class="cf-side" aria-live="polite">' + o.side + '</aside><div class="cf-mon">' +
      '<div class="cf-yr"><b>' + new Date(first).toLocaleDateString('en-GB', { month: 'long', timeZone: 'UTC' }) + '</b><span><button type="button" class="cf-nav" data-nav="-1" aria-label="Previous month"><i class="fas fa-chevron-left"></i></button><em>' + y + '</em><button type="button" class="cf-nav" data-nav="1" aria-label="Next month"><i class="fas fa-chevron-right"></i></button></span></div>' +
      '<div class="cf-ms">' + MONTHS.map(function (n, i) { var k = y + '-' + pad(i + 1); return '<button type="button" data-month="' + k + '" class="' + (i === mo ? 'on' : '') + (o.months[k] ? ' has' : '') + '">' + n + '</button>'; }).join('') + '</div>' +
      '<div class="cf-wk">' + ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(function (d) { return '<span>' + d + '</span>'; }).join('') + '</div><div class="cf-g7">';
    for (var i = 0; i < cells; i++) {
      var dt = new Date(first + (i - lead) * 864e5), ds = dt.toISOString().slice(0, 10), inM = dt.getUTCMonth() === mo, inf = o.info(ds);
      h += '<button type="button" data-date="' + ds + '" aria-pressed="' + (ds === o.sel) + '" aria-label="' + esc(dayParts(ds).long + (inf ? ': ' + inf.label : '')) + '" class="cf-dc' + (inM ? '' : ' out') + (ds < today ? ' past' : '') + (ds === today ? ' today' : '') + (ds === o.sel ? ' sel' : '') + (inf ? ' has ' + inf.dot : '') + '">' +
        '<span class="n">' + pad(dt.getUTCDate()) + (inf ? '<i class="dot"></i>' : '') + '</span>' + (inf ? '<small>' + esc(inf.label) + '</small>' : '') + '</button>';
    }
    return h + '</div>' + (o.legend || '') + '</div></div>';
  }
  function bindBoard(root, S, redraw) {
    [].forEach.call(root.querySelectorAll('[data-nav]'), function (b) { b.onclick = function () { S.month = shiftMonth(S.month, Number(b.dataset.nav)); redraw(); }; });
    [].forEach.call(root.querySelectorAll('[data-month]'), function (b) { b.onclick = function () { S.month = b.dataset.month; redraw(); }; });
    [].forEach.call(root.querySelectorAll('[data-date]'), function (b) { b.onclick = function () { S.day = b.dataset.date; S.month = S.day.slice(0, 7); redraw(); }; });
  }

  /* =========================================================
     Parent
  ========================================================= */
  function mountParent(host, opts) {
    style();
    opts = opts || {};
    var S = { slots: [], bookings: [], queue: [], links: {}, linkUnsubs: {}, day: null, month: null, loaded: false, unsubs: [] };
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
      var h = '<div class="cf-head"><h2><i class="fas fa-handshake"></i> Conference</h2><p>Book a one-to-one meeting with Paisley Studio about your child. Pick a date with a dot, then a time. An open time is yours at once, with the meeting link.</p></div>';
      /* my bookings */
      if (S.bookings.length) {
        h += '<div class="cf-sec"><h3><i class="fas fa-ticket"></i> Your conference' + (S.bookings.length > 1 ? 's' : '') + '</h3></div>';
        S.bookings.forEach(function (b) {
          var id = b.slotId || b.id, dp = dayParts(b.date), url = S.links[id], s0 = atMs(b.date, b.start), e0 = atMs(b.date, b.end), c = countdown(s0, e0);
          h += '<article class="cf-ticket"><div class="cf-date"><small>' + esc(dp.wd) + '</small><b>' + esc(dp.n) + '</b><span>' + esc(dp.mo) + '</span></div><div class="cf-tb">' +
            '<div style="display:flex;justify-content:space-between;gap:.6rem;flex-wrap:wrap;align-items:center"><h4>' + esc(b.title || 'Parent conference') + '</h4><span class="cf-cd' + (c.live ? ' live' : c.soon ? ' soon' : '') + '" data-cd data-s="' + s0 + '" data-e="' + e0 + '"><i class="fas fa-clock"></i> ' + esc(c.text) + '</span></div>' +
            '<div class="cf-meta"><span><i class="fas fa-calendar-day"></i>' + esc(dp.long) + '</span><span><i class="fas fa-clock"></i>' + esc(nice12(b.start) + ' to ' + nice12(b.end)) + ' (Nairobi)</span>' + (b.studentName ? '<span><i class="fas fa-user-graduate"></i>About ' + esc(b.studentName) + '</span>' : '') + (b.host ? '<span><i class="fas fa-chalkboard-user"></i>With ' + esc(b.host) + '</span>' : '') + (b.via === 'queue' ? '<span><i class="fas fa-forward"></i>From the queue</span>' : '') + '</div>' +
            (url ? '<div class="cf-link"><i class="fas fa-link" style="color:#245F5A"></i><code title="' + esc(url) + '">' + esc(url) + '</code><button type="button" class="cf-btn sm" data-copy="' + esc(id) + '"><i class="fas fa-copy"></i> Copy</button></div>'
              : '<div class="cf-link"><i class="fas fa-hourglass-half" style="color:#5A6E6A"></i><code style="color:#5A6E6A">The Studio Desk is adding the meeting link. It appears here by itself.</code></div>') +
            '<div class="cf-acts">' + (url ? '<a class="cf-btn ' + (c.live || c.soon ? 'go' : 'pri') + '" href="' + esc(url) + '" target="_blank" rel="noopener"><i class="fas fa-video"></i> Join the meeting</a>' : '') +
            '<button type="button" class="cf-btn" data-ics="' + esc(id) + '"><i class="fas fa-calendar-plus"></i> Add to calendar</button>' +
            '<button type="button" class="cf-btn ghost danger" data-cancel="' + esc(id) + '"><i class="fas fa-calendar-xmark"></i> Cancel</button></div></div></article>';
        });
      }
      /* queues */
      if (S.queue.length) {
        h += '<div class="cf-sec"><h3><i class="fas fa-people-line"></i> Waiting in the queue</h3><small>When a time becomes yours we email you and the link appears above.</small></div>';
        S.queue.forEach(function (q) {
          var dp = dayParts(q.date);
          h += '<div class="cf-wait"><div class="num"><small>NO.</small>' + (q.position || '…') + '</div><div class="t"><b>' + esc(dp.wdl + ' ' + dp.n + ' ' + dp.mo + ', ' + nice12(q.start)) + '</b><br>You are <b>number ' + (q.position || '…') + '</b> in line' + (q.studentName ? ' (about ' + esc(q.studentName) + ')' : '') + '.</div><button type="button" class="cf-btn sm ghost" data-leave="' + esc(q.slotId) + '">Leave queue</button></div>';
        });
      }
      /* the calendar */
      var future = S.slots.filter(function (s) { return ms(s.endAt) > Date.now(); });
      var days = {};
      future.forEach(function (s) {
        var d = days[s.date] = days[s.date] || { free: 0, mine: 0, taken: 0 }, st = stateOf(s);
        if (st === 'free') d.free++; else if (st === 'mine') d.mine++; else if (st === 'taken' || st === 'queued') d.taken++;
      });
      if (!S.loaded) { h += '<div class="cf-empty"><i class="fas fa-spinner fa-spin"></i>Loading the calendar…</div>'; root.innerHTML = h; return; }
      if (!S.day) { var keys = Object.keys(days).sort(); S.day = keys.filter(function (k) { return days[k].free; })[0] || keys[0] || todayStr(); S.month = S.day.slice(0, 7); }
      h += boardHtml({
        month: S.month, sel: S.day, months: monthsOf(future), side: sideHtml(future.filter(function (s) { return s.date === S.day; })),
        info: function (ds) {
          var d = days[ds]; if (!d) return null;
          return d.mine ? { dot: 'mine', label: 'Your time' } : d.free ? { dot: 'free', label: d.free + ' open' } : d.taken ? { dot: 'full', label: 'Booked' } : { dot: 'full', label: 'Not open' };
        },
        legend: '<div class="cf-legend"><span><b style="background:#55BFB3"></b> Open times</span><span><b style="background:#F5C842"></b> Your booking</span><span><b style="background:#B8C4C1"></b> Booked or not open yet</span><span><i class="fas fa-clock"></i> Nairobi time</span></div>'
      });
      root.innerHTML = h;
      bind();
    }
    function sideHtml(list) {
      var dp = dayParts(S.day), past = S.day < todayStr();
      var h = '<div class="cf-sh"><i class="fas fa-handshake"></i> Parent conference</div><div class="cf-bign">' + esc(dp.n) + '</div><div class="cf-wd">' + esc(dp.wdl) + '</div><div class="cf-mo">' + esc(dp.my) + '</div>';
      if (list.length) h += '<h6>Times on this day</h6><div class="cf-tl">' + list.map(timeRow).join('') + '</div>';
      else h += '<p class="cf-none">' + (past ? 'This day has passed.' : 'No conference times on this day.') + '<br>Dates with a dot have times.</p>';
      return h + '<div class="cf-sf"><i class="fas fa-circle-info"></i> Tap an open time to book it. A booked time puts you in its queue: if it comes free it is yours, and we email you the link.</div>';
    }
    function timeRow(s) {
      var st = stateOf(s), q = queued(s.id);
      var tag = {
        free: '<i class="fas fa-check"></i> Open',
        mine: '<i class="fas fa-star"></i> Yours',
        queued: 'Queue no. ' + (q && q.position || '…'),
        taken: '<i class="fas fa-user-lock"></i> Booked',
        closed: '<i class="fas fa-lock"></i> Not open',
        past: 'Started'
      }[st];
      return '<button type="button" class="cf-tr" data-slot="' + esc(s.id) + '"' + (st === 'past' ? ' disabled' : '') + '><span class="t"><b>' + esc(nice12(s.start)) + '</b><small>to ' + esc(nice12(s.end)) + '</small></span><span class="cf-tag ' + st + '">' + tag + '</span></button>';
    }
    function bind() {
      bindBoard(root, S, render);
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
    var S = { slots: [], bookings: {}, queue: {}, links: {}, view: 'calendar', day: null, month: null, loaded: false, unsubs: [] };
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
      var h = '<div class="cf-sec cf-head"><div><h2><i class="fas fa-handshake"></i> Conference</h2><p>Open meeting times for parents. They book first come, first served; a booked or closed time queues them, and when it is free and open the first in line gets it, with an email and the link.</p></div>' +
        '<button type="button" class="cf-btn pri" data-new><i class="fas fa-calendar-plus"></i> Open new slots</button></div>';
      h += '<div class="cf-tiles">' + tile('fa-calendar-days', 'Upcoming slots', future.length, 'from today') + tile('fa-user-check', 'Booked', booked, 'parents coming') + tile('fa-door-open', 'Free and open', open, 'parents can book') + tile('fa-lock', 'Closed', closed, 'not taking bookings') + tile('fa-people-line', 'Waiting', waiting, 'parents in queues') + '</div>';
      h += '<div class="cf-seg"><button type="button" data-v="calendar" class="' + (S.view === 'calendar' ? 'on' : '') + '"><i class="fas fa-calendar-days"></i> Calendar</button><button type="button" data-v="bookings" class="' + (S.view === 'bookings' ? 'on' : '') + '"><i class="fas fa-list-check"></i> Bookings</button><button type="button" data-v="queue" class="' + (S.view === 'queue' ? 'on' : '') + '"><i class="fas fa-people-line"></i> Queue' + (waiting ? ' (' + waiting + ')' : '') + '</button></div>';
      if (!S.loaded) h += '<div class="cf-empty"><i class="fas fa-spinner fa-spin"></i>Loading…</div>';
      else if (S.view === 'bookings') h += bookingsHtml(future);
      else if (S.view === 'queue') h += queueHtml(future);
      else h += calendarHtml(future);
      root.innerHTML = h;
      bind();
    }
    function tile(ic, l, v, s) { return '<div class="cf-tile"><div class="l"><i class="fas ' + ic + '"></i> ' + esc(l) + '</div><div class="v">' + esc(v) + '</div><div class="s">' + esc(s) + '</div></div>'; }
    function calendarHtml(future) {
      var days = {};
      future.forEach(function (s) {
        var d = days[s.date] = days[s.date] || { all: 0, booked: 0, free: 0 };
        d.all++; if (s.bookedBy) d.booked++; else if (s.status === 'open') d.free++;
      });
      if (!S.day) { S.day = Object.keys(days).sort()[0] || todayStr(); S.month = S.day.slice(0, 7); }
      return boardHtml({
        month: S.month, sel: S.day, months: monthsOf(future), side: adminSide(future.filter(function (s) { return s.date === S.day; })),
        info: function (ds) {
          var d = days[ds]; if (!d) return null;
          return { dot: d.free ? 'open' : d.booked ? 'booked' : 'closed', label: d.booked === d.all ? 'Fully booked' : d.booked + '/' + d.all + ' booked' };
        },
        legend: '<div class="cf-legend"><span><b style="background:#55BFB3"></b> Free open times</span><span><b style="background:#F5C842"></b> Open times all booked</span><span><b style="background:#B8C4C1"></b> Closed</span><span><i class="fas fa-hand-pointer"></i> Pick a date, then a time to manage it</span></div>'
      });
    }
    function adminSide(list) {
      var dp = dayParts(S.day), past = S.day < todayStr();
      var b = list.filter(function (s) { return s.bookedBy; }).length, o = list.filter(function (s) { return !s.bookedBy && s.status === 'open'; }).length;
      var w = list.reduce(function (a, s) { return a + (S.queue[s.id] || []).length; }, 0);
      var h = '<div class="cf-sh"><i class="fas fa-handshake"></i> Studio Desk</div><div class="cf-bign">' + esc(dp.n) + '</div><div class="cf-wd">' + esc(dp.wdl) + '</div><div class="cf-mo">' + esc(dp.my) + '</div>';
      if (list.length) h += '<div class="cf-sum">' + list.length + ' time' + (list.length === 1 ? '' : 's') + ' · ' + b + ' booked · ' + o + ' free' + (w ? ' · ' + w + ' waiting' : '') + '</div><div class="cf-tl">' + list.map(adminRow).join('') + '</div>';
      else h += '<p class="cf-none">' + (past ? 'This day has passed.' : 'No conference times on this day yet.') + '</p>';
      if (!past) h += '<button type="button" class="cf-add" data-newday="' + esc(S.day) + '"><span>' + (list.length ? 'Add more times on this day' : 'Open times on this day') + '</span><i class="fas fa-plus"></i></button>';
      if (list.length) h += '<div class="cf-dl"' + (past ? ' style="margin-top:auto"' : '') + '><button type="button" data-dayopen="' + esc(S.day) + '">Open all</button><button type="button" data-dayclose="' + esc(S.day) + '">Close all</button><button type="button" class="danger" data-dayrm="' + esc(S.day) + '">Delete day</button></div>';
      return h;
    }
    function adminRow(s) {
      var bk = S.bookings[s.id], q = (S.queue[s.id] || []).length, st = bk ? 'booked' : s.status === 'open' ? 'open' : 'closed';
      var sub = 'to ' + nice12(s.end) + ' · ' + (bk ? (bk.parentName || 'Parent') + (bk.studentName ? ' (' + bk.studentName + ')' : '') : st === 'open' ? 'Free' : 'Closed');
      if (q) sub += ' · ' + q + ' waiting';
      if (!S.links[s.id]) sub += ' · no link';
      var tag = { booked: '<i class="fas fa-user-check"></i> Booked', open: '<i class="fas fa-door-open"></i> Open', closed: '<i class="fas fa-lock"></i> Closed' }[st];
      return '<button type="button" class="cf-tr" data-slotx="' + esc(s.id) + '" title="' + esc(sub) + '"><span class="t"><b>' + esc(nice12(s.start)) + '</b><small>' + esc(sub) + '</small></span><span class="cf-tag ' + st + '">' + tag + '</span></button>';
    }
    function slotDialog(s) {
      if (!s) return;
      var dp = dayParts(s.date), bk = S.bookings[s.id], q = S.queue[s.id] || [], url = S.links[s.id] || '', open = s.status === 'open';
      var pill = bk ? '<span class="cf-pill booked"><i class="fas fa-user-check"></i> Booked</span>' : open ? '<span class="cf-pill open"><i class="fas fa-door-open"></i> Open and free</span>' : '<span class="cf-pill closed"><i class="fas fa-lock"></i> Closed</span>';
      var body = '<div class="cf-big"><div class="d"><small>' + esc(dp.wd) + '</small><b>' + esc(dp.n) + '</b><small>' + esc(dp.mo) + '</small></div><div><b style="color:#245F5A;font-size:1.05rem">' + esc(nice12(s.start) + ' to ' + nice12(s.end)) + '</b><div style="font-size:.8rem;color:#5A6E6A">' + esc(dp.long) + ' · Nairobi time</div><div style="margin-top:.3rem">' + pill + '</div></div></div>';
      if (bk) body += '<div class="cf-info"><div><span>Parent</span><b>' + esc(bk.parentName || 'Parent') + '</b></div><div><span>Child</span><b>' + esc(bk.studentName || '–') + '</b></div><div><span>Email</span><b>' + esc(bk.parentEmail || '–') + '</b></div><div><span>Phone</span><b>' + esc(bk.parentPhone || '–') + '</b></div><div><span>Topic</span><b>' + esc(bk.topic || '–') + '</b></div><div><span>Booked</span><b>' + (bk.via === 'queue' ? 'From the queue' : 'Directly') + '</b></div></div>';
      if (q.length) body += '<div class="cf-f"><span>Waiting in the queue (' + q.length + ')</span><ol class="cf-ql">' + q.map(function (x) { return '<li style="font-size:.84rem"><b>' + (x.position || '·') + '.</b> ' + esc(x.parentName || 'Parent') + (x.studentName ? ' · ' + esc(x.studentName) : '') + '</li>'; }).join('') + '</ol></div>';
      body += url ? '<div class="cf-link"><i class="fas fa-link" style="color:#245F5A"></i><code title="' + esc(url) + '">' + esc(url) + '</code><a class="cf-btn sm" href="' + esc(url) + '" target="_blank" rel="noopener"><i class="fas fa-video"></i> Join</a></div>'
        : '<div class="cf-link"><i class="fas fa-triangle-exclamation" style="color:#C0392B"></i><code style="color:#C0392B">No meeting link yet: press Edit to add one.</code></div>';
      if (s.title || s.notes) body += '<div style="font-size:.8rem;color:#5A6E6A">' + esc(s.title || 'Parent conference') + (s.host ? ' with ' + esc(s.host) : '') + (s.notes ? '<br>' + esc(s.notes) : '') + '</div>';
      var m = modal('Conference time', 'fa-clock', body,
        '<button type="button" class="cf-btn ghost danger" data-rm="' + esc(s.id) + '" style="margin-right:auto"><i class="fas fa-trash"></i> Delete</button>' +
        (bk ? '<button type="button" class="cf-btn" data-free="' + esc(s.id) + '"><i class="fas fa-user-xmark"></i> Free it</button>' : '') +
        (open ? '<button type="button" class="cf-btn" data-close="' + esc(s.id) + '"><i class="fas fa-lock"></i> Close</button>' : '<button type="button" class="cf-btn go" data-open="' + esc(s.id) + '"><i class="fas fa-door-open"></i> Open</button>') +
        '<button type="button" class="cf-btn pri" data-edit="' + esc(s.id) + '"><i class="fas fa-pen"></i> Edit</button>');
      wire(m.el, m.close);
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
      if (S.view === 'calendar') bindBoard(root, S, draw);
      [].forEach.call(root.querySelectorAll('[data-slotx]'), function (b) { b.onclick = function () { slotDialog(S.slots.filter(function (s) { return s.id === b.dataset.slotx; })[0]); }; });
      [].forEach.call(root.querySelectorAll('[data-newday]'), function (b) { b.onclick = function () { createDialog(b.dataset.newday); }; });
      wire(root);
    }
    /* Slot actions, on the page or inside a dialog (done closes the dialog after success). */
    function wire(el, done) {
      function each(sel, fn) { [].forEach.call(el.querySelectorAll(sel), function (b) { b.onclick = function () { fn(b); }; }); }
      function fin(r) { if (done) done(); return r; }
      each('[data-open]', function (b) { busy(b, 'Opening…', call('setStatus', { slotIds: [b.dataset.open], status: 'open' }).then(function (r) { fin(); toast(r.promoted ? 'Opened: the first parent in the queue got it and was emailed.' : 'Slot opened for booking.'); })); });
      each('[data-close]', function (b) { busy(b, 'Closing…', call('setStatus', { slotIds: [b.dataset.close], status: 'closed' }).then(function () { fin(); toast('Slot closed. Parents can still join its queue.'); })); });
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
          busy(b, 'Freeing…', call('release', { slotId: b.dataset.free, reason: reason }).then(function (r) { fin(); toast(r.passedTo ? 'Freed and passed to ' + r.passedTo + ', who was emailed.' : 'Slot freed.'); }));
        });
      });
      each('[data-rm]', function (b) {
        var bk = S.bookings[b.dataset.rm];
        confirmBox('Delete this slot?' + (bk ? ' ' + (bk.parentName || 'The parent') + ' is emailed that the conference is cancelled.' : '') + ' Parents waiting in its queue are removed.', { title: 'Delete slot', confirmLabel: 'Delete', danger: true }).then(function (ok) {
          if (ok) busy(b, '', call('remove', { slotIds: [b.dataset.rm] }).then(function () { fin(); toast('Slot deleted.'); }));
        });
      });
      each('[data-edit]', function (b) { fin(); editDialog(S.slots.filter(function (s) { return s.id === b.dataset.edit; })[0]); });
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
    function createDialog(pre) {
      var C = { dates: {}, month: todayStr().slice(0, 7) };
      if (pre && pre >= todayStr()) { C.dates[pre] = 1; C.month = pre.slice(0, 7); }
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
