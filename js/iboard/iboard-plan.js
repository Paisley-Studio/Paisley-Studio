/* Lesson plans for tutors, on top of the iBoard.

     LessonPlans.mountTutor(el, { uid, name, tutor: () => tutorAccount, slots: () => timetableEntries })  -> { refresh() }
     LessonPlans.watchTutor({ tutor: () => tutorAccount }, onChange(ok))    -> { check(), stop() }
     LessonPlans.mountDesk(el)    -> { destroy() }     the Studio Desk looks, and changes nothing

   A tutor chooses a day, makes a lesson of steps, and picks each step's tools from the iBoard: diagrams, shapes,
   graphs, formulas, calculators, circuit parts and questions. Teaching opens a real iBoard with a page for every
   step, set out already, and a tray of that step's tools at the side. Pens, typing and the Add menu work as always.

   lessonPlans/{id}   title, topic, class (subjectId, keyStage, year, board), owner, date, time, mins, link, status,
                      steps (JSON, see iboard-plan-core.js), boardId (the board it is taught on)
   A step's page on the board has the step's id. Until the tutor changes that page by hand (rev above 1) it follows
   the plan; after that the plan never touches it again. Who may use it: IBoardPlanCore.access and lpOn (firestore.rules). */
var LessonPlans = (function () {
  'use strict';
  var C = IBoardCore, L = IBoardPlanCore, M = IBoardMaths, KINDS = L.KINDS;
  var DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  function db() { return firebase.firestore(); }
  function stamp() { return firebase.firestore.FieldValue.serverTimestamp(); }
  function plans() { return db().collection('lessonPlans'); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function ic(n) { return '<i class="fas ' + n + '" aria-hidden="true"></i>'; }
  function plural(n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); }
  function toast(m, t) { PaisleyUI.toast(m, t || 'success'); }
  function fail(e) {
    console.error('lesson plans:', e);
    PaisleyUI.alert(e && e.code === 'permission-denied' ? 'You cannot do that now. The Studio Desk may have switched lesson plans or iBoard off for this class.' : 'That did not work. Check your connection and try again.', { type: 'error', title: 'Not done' });
  }
  function calm() { return !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); }
  function nice(d, more) { return L.day(d).toLocaleDateString('en-GB', Object.assign({ weekday: 'long', day: 'numeric', month: 'long' }, more)); }
  function when(p) { return nice(p.date, { weekday: 'short', month: 'short' }) + (p.time ? ', ' + p.time : ''); }
  function cls(p) { return lmzSubjectLabel(p.subjectId) + ' ' + C.classLabel(p); }

  var CSS = '.lp{--lp-r:12px}.lp button,.lp input,.lp textarea,.lp select{font-family:inherit}.lp button:focus-visible,.lp input:focus-visible,.lp textarea:focus-visible,.lp select:focus-visible,.ibp-plan button:focus-visible{outline:2px solid var(--brand);outline-offset:2px}' +
    '@keyframes lpUp{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}.lp-in{animation:lpUp .34s cubic-bezier(.2,.7,.2,1) both}' +
    /* the week */
    '.lp-top{display:flex;align-items:center;gap:.6rem;flex-wrap:wrap;margin-bottom:.9rem}.lp-top h2{margin:0;font-size:1.1rem;font-weight:800;color:var(--ink)}.lp-top .s{font-size:.8rem;font-weight:600;color:var(--muted)}.lp-top .sp{flex:1}' +
    '.lp-week{display:flex;gap:.35rem;align-items:stretch;background:var(--surface);border:1px solid var(--line);border-radius:14px;padding:.4rem;margin-bottom:1.3rem}.lp-week>.a{flex:none;width:34px;border:0;background:none;color:var(--muted);cursor:pointer;border-radius:9px}.lp-week>.a:hover{background:var(--sage);color:var(--brand-deep)}' +
    '.lp-day{flex:1;min-width:0;border:0;background:none;border-radius:10px;padding:.45rem .2rem .4rem;cursor:pointer;color:var(--ink);display:flex;flex-direction:column;align-items:center;gap:.1rem;transition:background .2s,color .2s}.lp-day small{font-size:.72rem;font-weight:700;color:var(--muted)}.lp-day b{font-size:1.05rem;line-height:1.2}.lp-day:hover{background:var(--paper)}' +
    '.lp-day.now b{color:var(--brand-deep);text-decoration:underline;text-decoration-thickness:2px;text-underline-offset:3px}.lp-day[aria-pressed=true]{background:var(--brand-deep);color:#fff}.lp-day[aria-pressed=true] small,.lp-day[aria-pressed=true] b{color:#fff}.lp-dots{display:flex;gap:3px;height:6px}.lp-dots i{width:6px;height:6px;border-radius:50%;background:var(--brand)}.lp-dots i.o{background:none;box-shadow:inset 0 0 0 1.5px var(--muted)}.lp-day[aria-pressed=true] .lp-dots i{background:#F5C842}.lp-day[aria-pressed=true] .lp-dots i.o{background:none;box-shadow:inset 0 0 0 1.5px #fff}' +
    /* the day */
    '.lp-home{display:grid;grid-template-columns:minmax(0,1fr) 270px;gap:1.6rem;align-items:start}.lp-home.one{grid-template-columns:1fr}.lp-line{position:relative;display:grid;grid-template-columns:58px minmax(0,1fr);gap:0 1.1rem}.lp-row{display:contents}.lp-t{text-align:right;padding-top:.75rem;position:relative}.lp-t b{display:block;font-size:.95rem;color:var(--ink)}.lp-t span{font-size:.74rem;font-weight:600;color:var(--muted)}' +
    '.lp-t:after{content:"";position:absolute;right:calc(-.55rem - 5px);top:1.05rem;width:9px;height:9px;border-radius:50%;background:var(--brand-deep);box-shadow:0 0 0 3px var(--paper);z-index:1}.lp-t:before{content:"";position:absolute;right:calc(-.55rem - 1px);top:0;bottom:0;width:1.5px;background:var(--line)}.lp-t.o:after{background:var(--paper);border:2px solid var(--muted);width:6px;height:6px}' +
    '.lp-card{display:flex;gap:1rem;background:var(--surface);border:1px solid var(--line);border-radius:var(--lp-r);padding:.7rem;margin-bottom:.8rem;transition:border-color .2s,box-shadow .2s}.lp-card:hover{border-color:var(--brand);box-shadow:0 10px 24px rgba(36,95,90,.09)}.lp-shot{flex:none;width:176px;aspect-ratio:16/9;border:1px solid var(--line);border-radius:8px;overflow:hidden;background:#fff;padding:0;cursor:pointer;align-self:flex-start}.lp-shot canvas{width:100%;height:100%;display:block}' +
    '.lp-card .x{flex:1;min-width:0;display:flex;flex-direction:column;gap:.35rem}.lp-card h3{margin:0;font-size:.98rem;font-weight:800;color:var(--ink);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.lp-card .s{font-size:.78rem;font-weight:600;color:var(--muted)}.lp-acts{display:flex;gap:.4rem;flex-wrap:wrap;align-items:center;margin-top:auto;padding-top:.3rem}.lp-acts .sp{flex:1}' +
    '.lp-slot{display:flex;align-items:center;gap:.9rem;border:1.5px dashed var(--line);border-radius:var(--lp-r);padding:.7rem .9rem;margin-bottom:.8rem;flex-wrap:wrap}.lp-slot div{flex:1 1 150px;min-width:0}.lp-slot b{display:block;font-size:.9rem}.lp-slot span{font-size:.78rem;color:var(--muted);font-weight:600}' +
    '.lp-bar{display:flex;gap:2px;height:7px;border-radius:4px;overflow:hidden}.lp-bar i{display:block;min-width:3px;transition:flex-grow .35s}' +
    '.lp-side h4{margin:0 0 .5rem;font-size:.86rem;font-weight:800;color:var(--ink)}.lp-side section+section{margin-top:1.4rem}.lp-mini{display:flex;align-items:center;gap:.6rem;width:100%;text-align:left;border:0;border-top:1px solid var(--line);background:none;padding:.55rem .1rem;cursor:pointer;color:var(--ink)}.lp-mini:hover b{color:var(--brand-deep)}.lp-mini span{flex:1;min-width:0}.lp-mini b{display:block;font-size:.84rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.lp-mini small{font-size:.75rem;font-weight:600;color:var(--muted)}.lp-mini>i{color:var(--muted);font-size:.75rem}' +
    /* the editor */
    '.lp-hd{display:flex;align-items:center;gap:.6rem;flex-wrap:wrap;margin-bottom:.9rem}.lp-hd .n{flex:1 1 220px;min-width:0}.lp-hd .n input{width:100%;box-sizing:border-box;border:0;border-bottom:1.5px solid transparent;background:none;font-size:1.15rem;font-weight:800;color:var(--ink);padding:.1rem 0}.lp-hd .n input:hover{border-color:var(--line)}.lp-hd .n input:focus{outline:none;border-color:var(--brand)}.lp-hd .n button{border:0;background:none;padding:.15rem 0;font-size:.8rem;font-weight:600;color:var(--muted);cursor:pointer;text-align:left}.lp-hd .n button:hover{color:var(--brand-deep)}.lp-hd .n button i{margin-left:.3rem;font-size:.7rem}.lp-save{font-size:.76rem;font-weight:700;color:var(--muted)}.lp-save.bad{color:#b8362a}' +
    '.lp-time{display:flex;align-items:center;gap:.8rem;margin-bottom:1.1rem;flex-wrap:wrap}.lp-time .lp-bar{flex:1 1 200px;height:10px;border-radius:5px}.lp-time span{font-size:.8rem;font-weight:700;color:var(--muted)}.lp-time .over{color:#b8362a}' +
    '.lp-two{display:grid;grid-template-columns:minmax(0,1fr) 340px;gap:1.3rem;align-items:start}.lp-step{position:relative;background:var(--surface);border:1.5px solid var(--line);border-radius:var(--lp-r);padding:.75rem .85rem .8rem;margin-bottom:.75rem;transition:border-color .2s,box-shadow .2s}.lp-step.on{border-color:var(--brand);box-shadow:0 8px 22px rgba(36,95,90,.1)}.lp-step.drop{border-color:var(--brand-deep);background:var(--sage)}' +
    '.lp-sh{display:flex;align-items:center;gap:.45rem;flex-wrap:wrap}.lp-k{position:relative;display:inline-flex;align-items:center;gap:.4rem;font-size:.78rem;font-weight:800;border-radius:7px;background:var(--sage);color:var(--brand-deep);padding:0 .55rem;height:30px}.lp-k:after{content:"";width:8px;height:8px;border-radius:50%;background:var(--k);order:-1}.lp-k select{position:absolute;inset:0;opacity:0;width:100%;cursor:pointer}.lp-k:focus-within{outline:2px solid var(--brand);outline-offset:2px}.lp-sh .t{flex:1 1 150px;min-width:0;border:0;border-bottom:1.5px solid transparent;background:none;font-size:.92rem;font-weight:700;color:var(--ink);padding:.3rem 0}.lp-sh .t:focus{outline:none;border-color:var(--brand)}' +
    '.lp-m{display:inline-flex;align-items:center;border:1px solid var(--line);border-radius:8px;height:30px;overflow:hidden}.lp-m button{border:0;background:none;width:28px;height:100%;cursor:pointer;color:var(--brand-deep);font-size:.7rem}.lp-m button:hover{background:var(--sage)}.lp-m input{width:30px;border:0;background:none;text-align:center;font-weight:800;font-size:.84rem;color:var(--ink);padding:0}.lp-m span{font-size:.74rem;font-weight:700;color:var(--muted);padding-right:.15rem}' +
    '.lp-sb{display:grid;grid-template-columns:minmax(0,1fr) 210px;gap:.9rem;margin-top:.65rem;align-items:start}.lp-pg{display:block;width:100%;border:1px solid var(--line);border-radius:8px;background:#fff;padding:0;overflow:hidden;cursor:pointer;aspect-ratio:16/9;position:relative}.lp-pg canvas{width:100%;height:100%;display:block}.lp-pg span{position:absolute;left:0;right:0;bottom:0;background:var(--brand-deep);color:#fff;font-size:.74rem;font-weight:700;padding:.25rem;transform:translateY(100%);transition:transform .2s}.lp-pg:hover span,.lp-pg:focus-visible span{transform:none}.lp-pn{font-size:.74rem;font-weight:600;color:var(--muted);margin:.3rem 0 0}' +
    '.lp-tools{display:flex;flex-wrap:wrap;gap:.45rem}.lp-tool{position:relative;width:92px;border:1px solid var(--line);border-radius:9px;padding:.25rem .25rem .35rem;background:var(--surface);font-size:.72rem;font-weight:700;text-align:center;line-height:1.25;color:var(--ink)}.lp-tool canvas,.lp-tool .g{display:block;width:100%;height:50px}.lp-tool .g{display:grid;place-items:center;color:var(--brand-deep);font-size:1.1rem}.lp-tool span{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}' +
    '.lp-x{position:absolute;top:-7px;right:-7px;width:20px;height:20px;border-radius:50%;border:1px solid var(--line);background:var(--surface);color:var(--muted);font-size:.62rem;cursor:pointer;opacity:0;transition:opacity .15s;padding:0}.lp-tool:hover .lp-x,.lp-ask:hover .lp-x,.lp-x:focus-visible{opacity:1}.lp-x:hover{color:#b8362a;border-color:#b8362a}@media(hover:none){.lp-x{opacity:1}}' +
    '.lp-ask{position:relative;flex:1 1 100%;border:1px solid var(--line);border-radius:9px;padding:.45rem .65rem;font-size:.84rem;font-weight:600;color:var(--ink);white-space:pre-wrap;overflow-wrap:anywhere}.lp-ask em{display:block;font-style:normal;font-size:.74rem;font-weight:700;color:#1b7a4c;margin-top:.15rem}.lp-new{display:flex;gap:.4rem;margin-top:.5rem}.lp-new textarea{flex:1;min-width:0;height:36px;box-sizing:border-box;resize:vertical;border:1px solid var(--line);border-radius:9px;background:var(--paper);padding:.5rem .65rem;font-size:.84rem;font-weight:600;color:var(--ink);line-height:1.3}.lp-new textarea:focus{outline:none;border-color:var(--brand)}' +
    '.lp-ft{display:flex;align-items:center;gap:.4rem 1rem;flex-wrap:wrap;margin-top:.55rem;font-size:.78rem;font-weight:700;color:var(--muted)}.lp-ft label{display:inline-flex;align-items:center;gap:.4rem;cursor:pointer}.lp-ft label input{accent-color:var(--brand-deep);width:15px;height:15px;margin:0}.lp-ft button{border:0;background:none;padding:.2rem 0;color:var(--brand-deep);font-weight:700;font-size:.78rem;cursor:pointer}.lp-ft button:hover{text-decoration:underline}.lp-note{width:100%;box-sizing:border-box;margin-top:.45rem;min-height:62px;resize:vertical;border:1px solid var(--line);border-radius:9px;background:var(--paper);padding:.55rem .65rem;font-size:.84rem;font-weight:600;line-height:1.5;color:var(--ink)}.lp-note:focus{outline:none;border-color:var(--brand)}' +
    '.lp-plus{display:flex;flex-wrap:wrap;gap:.4rem;align-items:center;font-size:.8rem;font-weight:700;color:var(--muted)}.lp-plus .ib-chip{display:inline-flex;align-items:center;gap:.4rem}' +
    /* the shelf of tools */
    '.lp-shelf{position:sticky;top:86px;background:var(--surface);border:1px solid var(--line);border-radius:14px;display:flex;flex-direction:column;max-height:calc(100vh - 110px);overflow:hidden}.lp-shelf header{padding:.75rem .85rem .6rem;border-bottom:1px solid var(--line)}.lp-to{display:flex;align-items:center;gap:.5rem;font-size:.8rem;font-weight:600;color:var(--muted);margin-bottom:.55rem}.lp-to b{color:var(--ink);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.lp-to .mini-btn{display:none;margin-left:auto;flex:none}' +
    '.lp-seg{display:flex;border:1px solid var(--line);border-radius:9px;overflow:hidden;margin-top:.5rem}.lp-seg button{flex:1 1 auto;border:0;border-left:1px solid var(--line);background:none;height:32px;padding:0 .3rem;font-size:.77rem;font-weight:700;color:var(--ink);cursor:pointer;white-space:nowrap}.lp-seg button:first-child{border-left:0}.lp-seg button:hover{background:var(--paper)}.lp-seg button[aria-pressed=true]{background:var(--brand-deep);color:#fff}.lp-shelf .ib-find{min-width:0}' +
    '.lp-got{flex:1;overflow:auto;padding:.75rem .85rem 1rem;display:grid;grid-template-columns:1fr 1fr;gap:.5rem;align-content:start}.lp-got h5{grid-column:1/-1;margin:.5rem 0 0;font-size:.8rem;font-weight:800;color:var(--ink)}.lp-got h5:first-child{margin-top:0}.lp-got p{grid-column:1/-1;margin:0;font-size:.82rem;font-weight:600;color:var(--muted);line-height:1.5}' +
    '.lp-pick{border:1px solid var(--line);border-radius:10px;background:var(--surface);color:var(--ink);padding:.35rem .35rem .5rem;font-size:.76rem;font-weight:700;line-height:1.25;cursor:pointer;min-width:0;overflow-wrap:anywhere;transition:border-color .15s,transform .15s}.lp-pick:hover{border-color:var(--brand);transform:translateY(-1px)}.lp-pick:active{transform:scale(.97)}.lp-pick canvas{width:100%;aspect-ratio:3/2;display:block;pointer-events:none}.lp-pick.w{grid-column:1/-1;text-align:left;padding:.5rem .65rem;display:grid;grid-template-columns:minmax(0,1fr) auto;gap:0 .6rem;align-items:center}.lp-pick.w small{font-size:.8rem;font-weight:600;color:var(--muted)}.lp-pick.w i{grid-row:1/3;grid-column:2;color:var(--brand-deep)}' +
    '.lp-fly{position:fixed;z-index:9500;pointer-events:none;background:#fff;border:1px solid var(--brand);border-radius:10px}.lp-back{display:none}' +
    '.lp-tip{display:flex;gap:.7rem;align-items:flex-start;padding:.6rem 0;border-top:1px solid var(--line,rgba(38,51,49,.1));font-size:.86rem;line-height:1.5}.lp-tip:first-of-type{border-top:0}.lp-tip>i{color:var(--brand-deep,#245F5A);width:18px;text-align:center;margin-top:.25rem}.lp-tip b{display:block}' +
    '.lp-look{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:1rem}.lp-look canvas{width:100%;display:block;border:1px solid var(--line);border-radius:8px}.lp-look b{display:block;font-size:.86rem;margin-top:.4rem}.lp-look span{font-size:.78rem;color:var(--muted);font-weight:600;white-space:pre-wrap}' +
    '@media(max-width:1180px){.lp-two{grid-template-columns:minmax(0,1fr) 300px}.lp-home{grid-template-columns:1fr}.lp-side{display:grid;grid-template-columns:1fr 1fr;gap:1.4rem}.lp-side section+section{margin:0}}' +
    '@media(max-width:1020px){.lp-two{grid-template-columns:1fr}.lp-shelf{position:fixed;left:0;right:0;bottom:0;top:auto;z-index:41;height:76vh;max-height:none;border-radius:16px 16px 0 0;transform:translateY(102%);visibility:hidden;transition:transform .28s cubic-bezier(.2,.7,.2,1),visibility .28s}.lp-shelf.open{transform:none;visibility:visible}.lp-to .mini-btn{display:inline-flex}.lp-back.open{display:block;position:fixed;inset:0;background:rgba(15,26,20,.45);z-index:40;border:0}.lp-got{grid-template-columns:repeat(auto-fill,minmax(130px,1fr))}}' +
    '@media(min-width:1021px){.lp-more{display:none!important}}' +
    '@media(max-width:640px){.lp-week{gap:.1rem;padding:.3rem .15rem}.lp-week>.a{width:24px}.lp-day small{font-size:.68rem}.lp-side{grid-template-columns:1fr}.lp-line{grid-template-columns:44px minmax(0,1fr);gap:0 .9rem}.lp-card{flex-direction:column}.lp-shot{width:100%}.lp-sb{grid-template-columns:1fr}.lp-save{order:9;flex-basis:100%}.lp-hd .btn{flex:1;justify-content:center;white-space:nowrap}.lp-hd .n{flex-basis:calc(100% - 44px)}}' +
    /* the tray beside the board */
    '.ibp-plan{width:264px;flex:none;background:var(--surface,#fff);border-right:1px solid var(--line);display:flex;flex-direction:column;min-height:0;animation:lpUp .3s both}.ibp-plan[hidden]{display:none}.ibp-plan button{font-family:inherit}.lpt-h{padding:.7rem .85rem .6rem;border-bottom:1px solid var(--line)}.lpt-h div{display:flex;justify-content:space-between;gap:.6rem;font-size:.78rem;font-weight:700;color:var(--muted)}.lpt-h b{color:var(--ink)}.lpt-h .lp-bar{margin-top:.5rem}.lpt-h .lp-bar i{opacity:.28}.lpt-h .lp-bar i.d{opacity:1}' +
    '.lpt-l{flex:1;overflow:auto;padding:.4rem .5rem}.lpt-s{display:flex;align-items:center;gap:.55rem;width:100%;border:0;background:none;border-radius:9px;padding:.5rem .45rem;text-align:left;cursor:pointer;color:var(--ink);font-size:.84rem;font-weight:700}.lpt-s:hover{background:var(--paper)}.lpt-s span{flex:1;min-width:0;line-height:1.3}.lpt-s small{font-size:.75rem;font-weight:700;color:var(--muted);white-space:nowrap}.lpt-s>i{width:22px;height:22px;border-radius:50%;display:grid;place-items:center;font-size:.62rem;background:var(--sage);color:var(--brand-deep);flex:none}.lpt-s.on{background:var(--sage)}.lpt-s.on>i{background:var(--brand-deep);color:#fff}.lpt-s.d>i{background:rgba(46,184,114,.16);color:#1b7a4c}' +
    '.lpt-c{padding:.45rem .3rem .7rem;display:grid;grid-template-columns:1fr 1fr;gap:.4rem}.lpt-c p{grid-column:1/-1;margin:0;font-size:.78rem;font-weight:600;color:var(--muted);line-height:1.45}.lpt-i{border:1px solid var(--line);border-radius:9px;background:var(--surface,#fff);padding:.25rem .25rem .4rem;font-size:.74rem;font-weight:700;line-height:1.25;cursor:pointer;color:var(--ink);min-width:0;overflow-wrap:anywhere}.lpt-i:hover{border-color:var(--brand)}.lpt-i:active{transform:scale(.97)}.ibp .lpt-i canvas{width:100%;height:58px;box-shadow:none;border-radius:0;background:none;pointer-events:none}.lpt-i .g{display:grid;place-items:center;height:42px;font-size:1.1rem;color:var(--brand-deep)}' +
    '.lpt-q{grid-column:1/-1;border:1px solid var(--line);border-radius:9px;padding:.45rem .55rem;font-size:.8rem;font-weight:600;line-height:1.4}.lpt-q>span{display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere}.lpt-q div{display:flex;gap:.35rem;margin-top:.4rem}.lpt-q button,.lpt-f button{flex:1;border:1px solid var(--line);border-radius:8px;background:var(--surface,#fff);height:32px;font-size:.76rem;font-weight:700;color:var(--brand-deep);cursor:pointer;white-space:nowrap;padding:0 .5rem}.lpt-q button:hover,.lpt-f button:hover{border-color:var(--brand)}' +
    '.lpt-n{grid-column:1/-1;font-size:.8rem;font-weight:600;line-height:1.5;white-space:pre-wrap;background:var(--paper);border-radius:9px;padding:.5rem .6rem;overflow-wrap:anywhere}.lpt-e{grid-column:1/-1;border:0;background:none;text-align:left;padding:.15rem 0;font-size:.77rem;font-weight:700;color:var(--brand-deep);cursor:pointer}.lpt-f{display:flex;gap:.4rem;padding:.6rem .7rem;border-top:1px solid var(--line)}.lpt-f .go{background:var(--brand-deep);border-color:var(--brand-deep);color:#fff}.lpt-f button{height:36px}.lpt-f button:disabled{opacity:.45;cursor:default}' +
    '@media(max-width:760px){.ibp-plan{position:absolute;left:0;right:0;bottom:0;width:auto;max-height:52%;z-index:4;border:0;border-top:1px solid var(--line);border-radius:14px 14px 0 0;box-shadow:0 -10px 30px rgba(36,95,90,.2)}.ibp-main{position:relative}.ibp [data-p=plan] .w{display:none}.lpt-c{grid-template-columns:repeat(3,1fr)}}' +
    '@media(max-width:1000px){.ibp [data-p=plan] .w{display:none}}@media(prefers-reduced-motion:reduce){.lp-in,.ibp-plan{animation:none}.lp *{transition:none!important}}';
  function css() {
    IBoard.css(); if (document.getElementById('lp-css')) return;
    var s = document.createElement('style'); s.id = 'lp-css'; s.textContent = CSS; document.head.appendChild(s); IBoardDraw.font(getComputedStyle(document.body).fontFamily);
  }
  function bar(steps, len) { var left = Math.max(0, (len || 0) - L.total(steps)); return '<div class="lp-bar" aria-hidden="true">' + steps.map(function (s) { return '<i style="flex:' + s.mins + ' 0 0;background:' + KINDS[s.kind][2] + '" title="' + esc(s.name) + ', ' + s.mins + ' min"></i>'; }).join('') + (left ? '<i style="flex:' + left + ' 0 0;background:var(--line)"></i>' : '') + '</div>'; }
  /* The page of a step, drawn: as the tutor arranged it, or as the plan sets it out. */
  function shot(host, s, subjectId, page, w) { var c = page ? IBoardPage.picture(page.ink, page.paper, w) : IBoardPage.picture(L.ink(s), C.gridFor(subjectId), w), old = host.querySelector('canvas'); c.setAttribute('aria-hidden', 'true'); if (old) old.replaceWith(c); else host.insertBefore(c, host.firstChild); }
  function first(steps) { return steps.filter(function (s) { return !s.bare && s.items.some(function (i) { return i.t === 'fig'; }); })[0] || steps.filter(function (s) { return L.ink(s).length; })[0] || steps[0]; }
  function glyph(i) { return i.t === 'calc' ? 'fa-calculator' : 'fa-bolt'; }

  function mountTutor(el, me) {
    css(); el.classList.add('lp');
    var S = { settings: undefined, list: null, day: L.iso(new Date()), edit: null, err: '' }, page = null, stopList = null, wasOk = null, reads = 0;
    function access() { return L.access(S.settings, me.tutor()); }
    function classes() { return access().classes; }
    function classFor(p) { return classes().filter(function (c) { return c.subjectId === p.subjectId && c.keyStage === p.keyStage && c.year === p.year && c.boards.indexOf(p.board) >= 0; })[0]; }
    function today() { return L.iso(new Date()); }
    function byId(id) { return (S.list || []).filter(function (p) { return p.id === id; })[0]; }
    function onDay(d) { return (S.list || []).filter(function (p) { return p.date === d; }).sort(function (a, b) { return String(a.time || '99').localeCompare(String(b.time || '99')); }); }

    db().collection('iboardSettings').doc('access').onSnapshot(function (d) {
      S.settings = d.exists ? d.data() : {}; var ok = access().ok;
      if (ok !== wasOk) { wasOk = ok; if (stopList) stopList(); stopList = null; if (ok) listen(); else { if (page) { page.close(true); page = null; } leave(); S.edit = null; S.list = null; } }
      if (!S.edit) paint();
    }, function () { S.err = 'Lesson plans could not be loaded. Check your connection and reload.'; paint(); });
    function listen() {
      stopList = plans().where('ownerId', '==', me.uid).limit(500).onSnapshot(function (q) {
        S.err = ''; S.list = q.docs.map(function (d) { var v = d.data({ serverTimestamps: 'estimate' }); return Object.assign({}, v, { id: d.id, S: L.read(v.steps), date: L.isDay(v.date) ? v.date : today() }); });
        if (!S.edit) paint();
      }, function (e) { console.error('lesson plans:', e); S.err = 'Your lesson plans could not be loaded. Check your connection and reload.'; if (!S.edit) paint(); });
    }

    /* ---------- the week and the day ---------- */
    /* Lessons on the timetable for a day, that this tutor may plan and has not planned yet. */
    function slots(d) {
      var name = DAYS[L.day(d).getDay()], have = onDay(d);
      return ((me.slots && me.slots()) || []).filter(function (e) { return (!e.tutorId || e.tutorId === me.uid) && (e.date ? e.date === d : e.dayOfWeek === name); }).map(function (e) {
        var sub = lmzEntrySubjectKey(e), board = lmzBoardOf(e), c = classes().filter(function (k) { return k.subjectId === sub && k.keyStage === e.keyStage && k.boards.indexOf(board) >= 0; });
        return { subjectId: sub, keyStage: e.keyStage, board: board, years: c.map(function (k) { return k.year; }), time: /^\d{1,2}:\d{2}/.test(e.startTime || '') ? ('0' + e.startTime).slice(-5) : '', mins: L.span(e.startTime, e.endTime), link: L.link(e.room) };
      }).filter(function (s) { return s.years.length && !have.some(function (p) { return p.subjectId === s.subjectId && p.keyStage === s.keyStage && (p.time === s.time || !p.time); }); });
    }
    function soon(p) {
      if (p.date !== today() || !p.time || p.status === 'taught') return ''; var n = new Date(), left = L.mins(p.time) - n.getHours() * 60 - n.getMinutes();
      return left > 0 && left <= 120 ? 'Starts in ' + left + ' min' : left <= 0 && left > -p.mins ? 'On now' : '';
    }
    function sums(p) { var n = L.tools(p.S); return plural(p.S.length, 'step') + ', ' + plural(n, 'tool') + ' ready'; }
    function card(p, i) {
      var tag = soon(p), done = p.status === 'taught';
      return '<div class="lp-row"><div class="lp-t"><b>' + esc(p.time || 'Any time') + '</b><span>' + p.mins + ' min</span></div><article class="lp-card lp-in" style="animation-delay:' + i * 60 + 'ms"><button type="button" class="lp-shot" data-a="open" data-id="' + p.id + '" data-shot="' + p.id + '" aria-label="Open ' + esc(p.title) + '"></button><div class="x"><h3>' + esc(p.title) + '</h3><span class="s">' + esc(cls(p)) + '</span>' + bar(p.S, p.mins) +
        '<span class="s">' + sums(p) + (tag ? ' <span class="ib-tag on">' + tag + '</span>' : '') + (done ? ' <span class="ib-tag">' + ic('fa-check') + ' Taught</span>' : '') + '</span><div class="lp-acts"><button type="button" class="btn btn-primary btn-sm" data-a="teach" data-id="' + p.id + '">' + ic('fa-play') + ' ' + (done ? 'Teach again' : 'Teach') + '</button><button type="button" class="btn btn-sm" data-a="open" data-id="' + p.id + '">' + ic('fa-pen') + ' Edit</button><span class="sp"></span>' +
        '<button type="button" class="mini-btn" data-a="again" data-id="' + p.id + '" title="Use again on another day" aria-label="Use again on another day: ' + esc(p.title) + '">' + ic('fa-copy') + '</button><button type="button" class="mini-btn danger" data-a="del" data-id="' + p.id + '" title="Delete" aria-label="Delete ' + esc(p.title) + '">' + ic('fa-trash-can') + '</button></div></div></article></div>';
    }
    function mini(p, a, icon) { return '<button type="button" class="lp-mini" data-a="' + a + '" data-id="' + p.id + '"><span><b>' + esc(p.title) + '</b><small>' + esc(when(p)) + ' &middot; ' + esc(cls(p)) + '</small></span>' + ic(icon) + '</button>'; }
    function paint() {
      if (S.edit) return;
      if (S.err) { el.innerHTML = '<div class="ib-empty">' + ic('fa-triangle-exclamation') + esc(S.err) + '</div>'; return; }
      if (S.settings !== undefined && !access().ok) { el.innerHTML = '<div class="ib-empty">' + ic('fa-list-check') + 'Lesson plans are not switched on for you. Ask the Studio Desk if you need them.</div>'; return; }
      if (!S.list) { el.innerHTML = '<div class="ib-empty">' + ic('fa-spinner fa-spin') + 'Opening your lesson plans…</div>'; return; }
      var d = S.day, now = today(), mine = onDay(d), free = slots(d), rows = mine.map(function (p) { return { t: p.time || '99', p: p }; }).concat(free.map(function (s, i) { return { t: s.time || '99', s: s, i: i }; })).sort(function (a, b) { return a.t.localeCompare(b.t); });
      var next = S.list.filter(function (p) { return p.date > now && p.date !== d && p.status !== 'taught'; }).sort(function (a, b) { return (a.date + a.time).localeCompare(b.date + b.time); }).slice(0, 5);
      var old = S.list.filter(function (p) { return (p.date < now || p.status === 'taught') && p.date !== d; }).sort(function (a, b) { return (b.date + b.time).localeCompare(a.date + a.time); }).slice(0, 5);
      var say = [mine.length ? plural(mine.length, 'lesson') + ' planned' : '', free.length ? free.length + ' still to plan' : ''].filter(Boolean).join(', ');
      el.innerHTML = '<div class="lp-top"><h2>' + (d === now ? 'Today, ' : '') + nice(d) + '</h2><span class="s">' + say + '</span><span class="sp"></span>' + (d === now ? '' : '<button type="button" class="btn btn-sm" data-a="today">Today</button>') + '<label class="btn btn-sm" style="position:relative" title="Go to a date">' + ic('fa-calendar-days') + '<input type="date" data-goto value="' + d + '" aria-label="Go to a date" style="position:absolute;inset:0;opacity:0;width:100%;cursor:pointer"></label><button type="button" class="btn btn-primary btn-sm" data-a="new">' + ic('fa-plus') + ' New lesson</button></div>' +
        '<div class="lp-week" role="group" aria-label="Choose a day"><button type="button" class="a" data-a="back" title="Week before" aria-label="Week before">' + ic('fa-chevron-left') + '</button>' + L.week(d).map(function (k) {
          var a = onDay(k).length, b = slots(k).length, dots = ''; for (var i = 0; i < Math.min(4, a + b); i++) dots += '<i class="' + (i < a ? '' : 'o') + '"></i>';
          return '<button type="button" class="lp-day' + (k === now ? ' now' : '') + '" data-a="day" data-id="' + k + '" aria-pressed="' + (k === d) + '" aria-label="' + nice(k) + ', ' + a + ' planned, ' + b + ' to plan"><small>' + DAYS[L.day(k).getDay()].slice(0, 3) + '</small><b>' + L.day(k).getDate() + '</b><span class="lp-dots">' + dots + '</span></button>';
        }).join('') + '<button type="button" class="a" data-a="next" title="Week after" aria-label="Week after">' + ic('fa-chevron-right') + '</button></div>' +
        '<div class="lp-home' + (next.length || old.length ? '' : ' one') + '"><div>' + (rows.length ? '<div class="lp-line">' + rows.map(function (r, i) {
          if (r.p) return card(r.p, i); var s = r.s;
          return '<div class="lp-row"><div class="lp-t o"><b>' + esc(s.time || 'Any time') + '</b><span>' + (s.mins ? s.mins + ' min' : '') + '</span></div><div class="lp-slot lp-in" style="animation-delay:' + i * 60 + 'ms"><div><b>' + esc(lmzSubjectLabel(s.subjectId)) + '</b><span>' + esc(C.yearsText(s.years.map(function (y) { return { keyStage: s.keyStage, year: y }; }))) + ', from your timetable</span></div><button type="button" class="btn btn-sm" data-a="slot" data-id="' + r.i + '">' + ic('fa-plus') + ' Plan this lesson</button></div></div>';
        }).join('') + '</div>' : '<div class="ib-empty">' + ic('fa-list-check') + 'Nothing planned for ' + (d === now ? 'today' : nice(d)) + '.<br><button type="button" class="btn btn-primary btn-sm" data-a="new">' + ic('fa-plus') + ' Plan a lesson</button></div>') + '</div>' +
        (next.length || old.length ? '<aside class="lp-side">' + (next.length ? '<section><h4>Coming up</h4>' + next.map(function (p) { return mini(p, 'open', 'fa-chevron-right'); }).join('') + '</section>' : '') + (old.length ? '<section><h4>Use a lesson again</h4>' + old.map(function (p) { return mini(p, 'again', 'fa-copy'); }).join('') + '</section>' : '') + '</aside>' : '') + '</div>';
      el.querySelectorAll('[data-shot]').forEach(function (n) { var p = byId(n.dataset.shot), s = first(p.S); if (s) shot(n, s, p.subjectId, null, 440); });
    }

    /* ---------- the details of a lesson: class, topic, day and time ----------
       o = { plan } to change one, { from } to use one again, or { preset } for a new one */
    function form(o) {
      var U = ClassroomUI.util, cs = classes(), b = o.plan || o.from || o.preset || {}, order = [], m;
      U.injectStyle(); cs.forEach(function (c) { if (order.indexOf(c.subjectId) < 0) order.push(c.subjectId); });
      if (!order.length) return;
      m = U.openModal({ title: o.plan ? 'Lesson details' : o.from ? 'Use this lesson again' : 'New lesson' });
      function f(id, label, inside, more) { return '<div class="cr-field"' + (more || '') + '><label for="' + id + '">' + label + '</label>' + inside + '</div>'; }
      m.body.innerHTML = '<div class="cr-row2">' + f('lpSub', 'Subject', '<select id="lpSub">' + order.map(function (id) { return '<option value="' + esc(id) + '"' + (id === b.subjectId ? ' selected' : '') + '>' + esc(lmzSubjectLabel(id)) + '</option>'; }).join('') + '</select>') + f('lpCls', 'Class', '<select id="lpCls"></select>') + '</div>' +
        f('lpExam', 'Exam board', '<select id="lpExam"></select>', ' id="lpExamF"') +
        f('lpTopic', 'What are you teaching?', '<input type="text" id="lpTopic" list="lpTopics" maxlength="120" autocomplete="off" placeholder="e.g. Electrolysis" value="' + esc(b.topic || '') + '"><datalist id="lpTopics"></datalist>') +
        '<div class="cr-row2">' + f('lpDate', 'Day', '<input type="date" id="lpDate" value="' + esc(o.from ? L.add(b.date < today() ? today() : b.date, 7) : b.date || S.day) + '">') + f('lpTime', 'Starts at', '<input type="time" id="lpTime" value="' + esc(b.time || '') + '">') + '</div>' +
        '<div class="cr-row2">' + f('lpMins', 'Minutes', '<input type="number" id="lpMins" min="5" max="180" step="5" value="' + (b.mins || 40) + '">') + f('lpLink', 'Google Meet link, if you have it', '<input type="url" id="lpLink" maxlength="400" autocomplete="off" placeholder="meet.google.com/…" value="' + esc(b.link || '') + '">') + '</div>' +
        (o.plan || o.from ? '' : '<label style="display:flex;gap:.6rem;align-items:flex-start;font-size:.84rem;font-weight:600;line-height:1.45;cursor:pointer;margin-top:.3rem"><input type="checkbox" id="lpDraft" checked style="width:16px;height:16px;margin:.15rem 0 0;accent-color:var(--brand-deep,#245F5A)"><span>Start with a ready plan. It has five steps that fill the time, with tools for this topic. You can change all of it.</span></label>');
      m.foot.innerHTML = '<span class="cr-err" id="lpErr" role="alert"></span><button type="button" class="cr-btn" data-no>Cancel</button><button type="button" class="cr-btn primary" data-yes>' + (o.plan ? 'Save' : o.from ? 'Make a copy' : 'Plan it') + '</button>';
      function $(id) { return m.body.querySelector('#' + id); }
      function options() { return cs.filter(function (c) { return c.subjectId === $('lpSub').value; }); }
      function picked() { var c = options()[$('lpCls').selectedIndex]; return { subjectId: c.subjectId, keyStage: c.keyStage, year: Number(c.year), board: $('lpExam').value || LMZ_DEFAULT_BOARD }; }
      function topics() {
        var c = picked(), list = $('lpTopics'), no = ++reads; list.innerHTML = '';
        U.findClassroomCached(c.subjectId, c.year, c.keyStage, c.board).then(function (k) { return k ? U.loadTopicsCached(k.id) : []; }).then(function (ts) { if (no === reads) list.innerHTML = ts.map(function (t) { return '<option value="' + esc(t.title) + '"></option>'; }).join(''); }).catch(function () { /* typing a topic still works */ });
      }
      function exams() { var c = options()[$('lpCls').selectedIndex]; $('lpExam').innerHTML = c.boards.map(function (x) { return '<option value="' + x + '"' + (x === b.board ? ' selected' : '') + '>' + esc(lmzBoardLabel(x)) + '</option>'; }).join(''); $('lpExamF').style.display = c.boards.length > 1 ? '' : 'none'; topics(); }
      function years() { $('lpCls').innerHTML = options().map(function (c) { return '<option' + (c.year === b.year && c.keyStage === b.keyStage ? ' selected' : '') + '>' + C.word(c.keyStage) + ' ' + c.year + '</option>'; }).join(''); exams(); }
      $('lpSub').onchange = years; $('lpCls').onchange = exams; $('lpExam').onchange = topics; years();
      function no(id, t) { m.foot.querySelector('#lpErr').textContent = t; $(id).focus(); }
      function go() {
        var btn = m.foot.querySelector('[data-yes]'), topic = $('lpTopic').value.trim(), date = $('lpDate').value, len = Number($('lpMins').value), link = $('lpLink').value.trim(); if (btn.disabled) return;
        if (!topic) return no('lpTopic', 'Say what you are teaching.'); if (!L.isDay(date)) return no('lpDate', 'Choose a day.'); if (!(len >= 5 && len <= 180)) return no('lpMins', 'Between 5 and 180 minutes.'); if (link && !L.link(link)) return no('lpLink', 'That link does not look right.');
        var d = Object.assign(picked(), { topic: topic, date: date, time: $('lpTime').value || '', mins: Math.round(len), link: L.link(link), updatedAt: stamp() }), job;
        btn.disabled = true;
        if (o.plan) { if (o.plan.title === o.plan.topic) d.title = topic; job = plans().doc(o.plan.id).update(d).then(function () { delete d.updatedAt; Object.assign(o.plan, d); if (S.edit) editor(); }); }
        else {
          var steps = o.from ? L.again(o.from.S) : $('lpDraft').checked ? L.draft(topic, d.mins, picks(topic, d.subjectId)) : [L.step('teach', topic, Math.min(d.mins, 180))], ref = plans().doc();
          Object.assign(d, { title: o.from && o.from.title !== o.from.topic ? o.from.title : topic, ownerId: me.uid, ownerName: me.name || '', status: 'planned', steps: JSON.stringify(steps), boardId: '', createdAt: stamp() });
          job = ref.set(d).then(function () { S.day = d.date; open(Object.assign({}, d, { id: ref.id, S: steps })); });
        }
        job.then(function () { m.close(true); }).catch(function (e) { btn.disabled = false; fail(e); });
      }
      m.foot.querySelector('[data-no]').onclick = function () { m.close(true); }; m.foot.querySelector('[data-yes]').onclick = go;
      m.body.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); go(); } });
      $(o.from ? 'lpDate' : 'lpTopic').focus();
    }

    /* ---------- tools ---------- */
    var shelves = {};
    function things(tab) { return shelves[tab] || (shelves[tab] = IBoardPage.things(tab)); }
    function every() { return ['Maths', 'Physics', 'Chemistry', 'Biology'].reduce(function (a, t) { return a.concat(things(t)); }, []); }
    function picks(topic, subjectId) { return L.suggest(topic, subjectId, every(), IBoardSheet.LIST, IBoardFormulas.LIST); }

    /* ---------- the editor ---------- */
    var E = null, body, shelfEl, seen = null;
    function key(id) { return 'lessonplan:' + me.uid + ':' + id; }
    function open(p) {
      E = { p: p, on: p.S[0] && p.S[0].id, tab: 'best', shelf: L.shelf(p.subjectId) || (L.science(p.subjectId) ? 'Physics' : 'Maths'), find: '', pages: {}, notes: {}, change: 0, saved: 0, timer: null, saving: null };
      S.edit = E;
      try { var h = JSON.parse(localStorage.getItem(key(p.id)) || 'null'); if (h) { p.S = L.read(h.steps); p.title = h.title || p.title; E.on = p.S[0] && p.S[0].id; E.change++; toast('Changes that had not been saved were brought back'); } } catch (e) { /* storage blocked */ }
      editor(true); window.scrollTo(0, 0); if (E.change) later(); arranged();
    }
    function leave() { if (!E) return; if (E.change !== E.saved) quiet(); if (seen) seen.disconnect(); seen = null; E = null; }
    function done() { leave(); S.edit = null; paint(); window.scrollTo(0, 0); }
    function step(id) { return E.p.S.filter(function (s) { return s.id === id; })[0]; }
    function say(t, bad) { var n = el.querySelector('.lp-save'); if (n) { n.textContent = t; n.classList.toggle('bad', !!bad); } }
    function touch() {
      E.change++; var p = E.p; try { localStorage.setItem(key(p.id), JSON.stringify({ title: p.title, steps: JSON.stringify(p.S) })); } catch (e) { /* storage full: the server copy still saves */ }
      say('Saving…'); later();
    }
    function later() { clearTimeout(E.timer); E.timer = setTimeout(quiet, 900); }
    function quiet() { if (E) save().catch(function () { /* said beside the title, and kept on this device */ }); }
    function save() {
      var ed = E, p = ed.p, at = ed.change, json = JSON.stringify(p.S); clearTimeout(ed.timer); ed.timer = null;
      if (at === ed.saved) return ed.saving || Promise.resolve();
      if (json.length > L.MAX_JSON) { say('This plan is too large to save. Take some tools out.', true); return Promise.reject(new Error('too large')); }
      return (ed.saving = plans().doc(p.id).update({ title: (p.title || '').trim().slice(0, 120) || p.topic || 'Lesson', steps: json, updatedAt: stamp() }).then(function () {
        ed.saved = Math.max(ed.saved, at); if (ed.change === at) { try { localStorage.removeItem(key(p.id)); } catch (e) { /* storage blocked */ } if (E === ed) say('Saved'); }
      }, function (e) { console.warn('lesson plan save:', e.code || e); if (E === ed) { say(e.code === 'permission-denied' ? 'Switched off for this class. Kept on this device.' : 'Not saved yet. Kept on this device.', true); if (e.code !== 'permission-denied') { clearTimeout(ed.timer); ed.timer = setTimeout(quiet, 6000); } } throw e; }));
    }
    window.addEventListener('beforeunload', function (e) { if (E && E.change !== E.saved) { e.preventDefault(); e.returnValue = ''; } });
    /* Pages the tutor has already changed on the board are shown as they are there. */
    function arranged() {
      var ed = E; if (!ed.p.boardId) return;
      db().collection('iboards').doc(ed.p.boardId).collection('pages').get().then(function (q) {
        if (E !== ed) return; ed.pages = {}; q.docs.forEach(function (d) { var v = d.data(); if ((v.rev || 0) > 1) ed.pages[d.id] = { ink: C.readInk(v.ink), paper: v.paper }; }); ed.p.S.forEach(function (s) { if (ed.pages[s.id]) repage(s); });
      }).catch(function () { /* the board was deleted: a new one is made when it is needed */ });
    }

    function editor(fresh) {
      var p = E.p;
      el.innerHTML = '<div class="lp-hd"><button type="button" class="mini-btn" data-a="home" title="All lessons" aria-label="All lessons">' + ic('fa-arrow-left') + '</button><div class="n"><input type="text" data-title maxlength="120" aria-label="Lesson name" value="' + esc(p.title) + '"><button type="button" data-a="details">' + esc(cls(p) + ', ' + when(p) + ', ' + p.mins + ' min') + ic('fa-pen') + '</button></div><span class="lp-save" role="status">' + (E.change !== E.saved ? 'Saving…' : 'Saved') + '</span>' +
        '<button type="button" class="btn btn-sm" data-a="board">' + ic('fa-chalkboard') + ' Open the board</button><button type="button" class="btn btn-primary btn-sm" data-a="teach" data-id="' + p.id + '">' + ic('fa-play') + ' Teach</button></div><div class="lp-time"></div><div class="lp-two"><div><div data-steps></div><div class="lp-plus">Add a step' +
        Object.keys(KINDS).map(function (k) { return '<button type="button" class="ib-chip" data-a="add" data-id="' + k + '">' + ic(KINDS[k][1]) + KINDS[k][0] + '</button>'; }).join('') + '</div></div><button type="button" class="lp-back" data-a="shut" aria-label="Close the tools"></button><aside class="lp-shelf" aria-label="iBoard tools"><header><div class="lp-to"></div><label class="ib-find">' + ic('fa-magnifying-glass') + '<input type="search" data-find placeholder="Search every iBoard tool" aria-label="Search every iBoard tool" value="' + esc(E.find) + '"></label><div data-tabs></div></header><div class="lp-got"></div></aside></div>';
      body = el.querySelector('[data-steps]'); shelfEl = el.querySelector('.lp-shelf'); steps(fresh); tabs(); shelf();
    }
    function clock() {
      var n = L.total(E.p.S), len = E.p.mins, off = n !== len && E.p.S.length > 0 && len >= E.p.S.length;
      el.querySelector('.lp-time').innerHTML = bar(E.p.S, len) + '<span class="' + (n > len ? 'over' : '') + '">' + n + ' of ' + len + ' min</span>' + (off ? '<button type="button" class="btn btn-sm" data-a="fit">Fit to ' + len + ' min</button>' : '');
    }
    function tool(i) {
      if (i.t === 'ask') return '<div class="lp-ask">' + esc(i.q) + (L.solvable(i.q) ? '<em>' + ic('fa-circle-check') + ' The iBoard can work this out</em>' : '') + '<button type="button" class="lp-x" data-a="out" data-id="' + i.id + '" title="Take it out" aria-label="Take this question out">' + ic('fa-xmark') + '</button></div>';
      return '<div class="lp-tool" title="' + esc(i.n) + '">' + (i.t === 'fig' ? '<canvas width="184" height="100" data-fig="' + i.id + '" aria-hidden="true"></canvas>' : '<div class="g">' + ic(glyph(i)) + '</div>') + '<span>' + esc(i.n) + '</span><button type="button" class="lp-x" data-a="out" data-id="' + i.id + '" title="Take it out" aria-label="Take out ' + esc(i.n) + '">' + ic('fa-xmark') + '</button></div>';
    }
    function mb(a, icon, label, off, more) { return '<button type="button" class="mini-btn' + (more || '') + '" data-a="' + a + '" title="' + label + '" aria-label="' + label + '"' + (off ? ' disabled style="opacity:.4"' : '') + '>' + ic(icon) + '</button>'; }
    function inside(s, at) {
      var n = s.items.length, open1 = E.notes[s.id] || s.notes, k = KINDS[s.kind];
      return '<div class="lp-sh"><label class="lp-k" style="--k:' + k[2] + '">' + k[0] + '<select data-kind aria-label="Kind of step">' + Object.keys(KINDS).map(function (q) { return '<option value="' + q + '"' + (q === s.kind ? ' selected' : '') + '>' + KINDS[q][0] + '</option>'; }).join('') + '</select></label><input type="text" class="t" data-name maxlength="120" placeholder="What happens in this step?" aria-label="Name of step ' + (at + 1) + '" value="' + esc(s.name) + '">' +
        '<span class="lp-m"><button type="button" data-a="less" aria-label="One minute less">' + ic('fa-minus') + '</button><input type="text" inputmode="numeric" data-mins maxlength="3" aria-label="Minutes" value="' + s.mins + '"><span>min</span><button type="button" data-a="more" aria-label="One minute more">' + ic('fa-plus') + '</button></span>' + mb('up', 'fa-arrow-up', 'Move up', !at) + mb('down', 'fa-arrow-down', 'Move down', at === E.p.S.length - 1) + mb('drop', 'fa-trash-can', 'Delete this step', false, ' danger') + '</div>' +
        '<div class="lp-sb"><div><div class="lp-tools">' + (n ? s.items.map(tool).join('') : '<p class="lp-pn" style="margin:0">No tools yet. Choose this step, then press a tool to add it.</p>') + '</div><form class="lp-new"><textarea rows="1" maxlength="2000" placeholder="Type a question or words" aria-label="A question or words for the board"></textarea><button class="btn btn-sm">Add</button></form>' +
        '<div class="lp-ft"><button type="button" class="lp-more" data-a="tools">' + ic('fa-plus') + ' Add iBoard tools</button><label title="Off: the page starts empty and the tools wait at the side"><input type="checkbox" data-bare' + (s.bare ? '' : ' checked') + '> Set out on the board before class</label>' + (open1 ? '' : '<button type="button" data-a="note">' + ic('fa-lock') + ' Add private notes</button>') + '</div>' +
        (open1 ? '<textarea class="lp-note" data-note maxlength="4000" placeholder="Notes for you. Your class does not see them. The Studio Desk can." aria-label="Private notes">' + esc(s.notes) + '</textarea>' : '') + '</div><div><button type="button" class="lp-pg" data-a="page" aria-label="Open this page on the board"><span>Open on the board</span></button><p class="lp-pn"></p></div></div>';
    }
    function pageNote(s) { return E.pages[s.id] ? 'Arranged by you. New tools wait in the tray.' : s.bare ? 'Starts empty. Tools wait in the tray.' : ''; }
    function repage(s) {
      var n = body.querySelector('[data-step="' + s.id + '"]'); if (!n) return; var pg = n.querySelector('.lp-pg'); shot(pg, s, E.p.subjectId, E.pages[s.id], 420); n.querySelector('.lp-pg + .lp-pn').textContent = pageNote(s);
      n.querySelectorAll('[data-fig]').forEach(function (c) { var i = s.items.filter(function (k) { return k.id === c.dataset.fig; })[0]; if (i) IBoardPage.thumb(c, i.f); });
    }
    function steps(fresh) {
      body.innerHTML = E.p.S.map(function (s, i) { return '<section class="lp-step' + (s.id === E.on ? ' on' : '') + (fresh ? ' lp-in' : '') + '"' + (fresh ? ' style="animation-delay:' + i * 55 + 'ms"' : '') + ' data-step="' + s.id + '" aria-label="Step ' + (i + 1) + '">' + inside(s, i) + '</section>'; }).join('') || '<div class="ib-empty" style="margin-bottom:.8rem">' + ic('fa-list-check') + 'No steps yet. Add the first one below.</div>';
      E.p.S.forEach(repage); clock(); target();
    }
    function restep(s) { var n = body.querySelector('[data-step="' + s.id + '"]'), i = E.p.S.indexOf(s); if (n) { n.innerHTML = inside(s, i); repage(s); } }
    function target() {
      var s = step(E.on); body.querySelectorAll('.lp-step').forEach(function (n) { n.classList.toggle('on', n.dataset.step === E.on); });
      el.querySelector('.lp-to').innerHTML = (s ? 'Adding to <b>' + esc(s.name || KINDS[s.kind][0]) + '</b>' : 'Add a step first') + '<button type="button" class="mini-btn" data-a="shut" title="Close the tools" aria-label="Close the tools">' + ic('fa-xmark') + '</button>';
    }
    function aim(id) { if (E.on === id || !step(id)) return; E.on = id; target(); }

    function tabs() {
      function seg(name, list, on) { return '<div class="lp-seg" role="group">' + list.map(function (t) { return '<button type="button" data-' + name + '="' + t[0] + '" aria-pressed="' + (t[0] === on) + '">' + t[1] + '</button>'; }).join('') + '</div>'; }
      el.querySelector('[data-tabs]').innerHTML = E.find ? '' : seg('tab', [['best', 'For this'], ['draw', 'Diagrams'], ['laws', 'Formulas'], ['calc', 'Calculators']], E.tab) + (E.tab === 'best' ? '' : seg('shelf', [['Maths', 'Maths'], ['Physics', 'Physics'], ['Chemistry', 'Chem'], ['Biology', 'Biology']], E.shelf));
    }
    /* What the shelf shows. Pictures are painted only as they come into view, so a long shelf opens at once. */
    function shelf() {
      var got = shelfEl.querySelector('.lp-got'), q = L.plain(E.find), list = []; E.shown = list; got.scrollTop = 0; if (seen) seen.disconnect();
      function fits(t) { return q.split(' ').every(function (w) { return t.indexOf(w) >= 0; }); }
      function draw(t) { return { n: t.name, w: 0, of: function () { return { t: 'fig', n: t.name, f: t.make() }; } }; }
      function law(l) { return { n: l.name, w: 1, more: l.law, icon: 'fa-plus', of: function () { return { t: 'fig', n: l.name, f: L.lawFig(l) }; } }; }
      function sum(c) { return { n: c.name, w: 1, more: c.law || 'Every step shown', icon: 'fa-calculator', of: function () { return { t: 'calc', n: c.name, c: c.id }; } }; }
      var parts = { n: 'Circuit parts', w: 1, more: 'Cells, lamps, switches and wires', icon: 'fa-bolt', of: function () { return { t: 'kit', n: 'Circuit parts' }; } };
      function group(title, L1) { if (!L1.length) return ''; return (title ? '<h5>' + esc(title) + '</h5>' : '') + L1.map(function (x) { list.push(x); var at = list.length - 1; return '<button type="button" class="lp-pick' + (x.w ? ' w' : '') + '" data-pick="' + at + '" draggable="true" title="Add ' + esc(x.n) + '">' + (x.w ? '<span>' + esc(x.n) + '</span><small>' + esc(x.more) + '</small>' + ic(x.icon) : '<canvas width="280" height="186" aria-hidden="true"></canvas>' + esc(x.n)) + '</button>'; }).join(''); }
      var h = '';
      if (q) {
        h = group('Diagrams', every().filter(function (t) { return fits(t.words); }).map(draw)) + (fits('circuit parts wires cells lamps') ? group('Circuits', [parts]) : '') + group('Formulas', IBoardSheet.LIST.filter(function (l) { return fits(L.plain([l.name, l.topic, l.tab, l.where].join(' '))); }).map(law)) + group('Calculators', IBoardFormulas.LIST.filter(function (c) { return fits(L.plain([c.name, c.law || '', c.tab].concat(c.say).join(' '))); }).map(sum));
        if (!h) h = '<p>Nothing matches that. Try a shorter word, or type it into the step as a question.</p>';
      } else if (E.tab === 'best') {
        var b = picks(E.p.topic + ' ' + (E.p.title === E.p.topic ? '' : E.p.title), E.p.subjectId);
        h = group('Diagrams and shapes', b.draw.map(draw)) + (b.kit ? group('Circuits', [parts]) : '') + group('Formulas', b.laws.map(law)) + group('Calculators', b.calcs.map(sum));
        if (!h) h = '<p>' + (L.shelf(E.p.subjectId) || L.science(E.p.subjectId) ? 'Nothing on the iBoard matches this topic by name. Search, or look through Diagrams and Formulas.' : 'The iBoard has no ready diagrams for ' + esc(lmzSubjectLabel(E.p.subjectId)) + '. Type your questions and words into each step, and use the pens in class.') + '</p>';
      } else if (E.tab === 'draw') {
        if (E.shelf === 'Physics') h = group('', [parts]);
        ['', 'Chemicals and their real colours', 'Molecules'].forEach(function (g) { h += group(g, things(E.shelf).filter(function (t) { return t.group === g; }).map(draw)); });
      } else if (E.tab === 'laws') {
        var topics = []; IBoardSheet.LIST.forEach(function (l) { if (l.tab === E.shelf && topics.indexOf(l.topic) < 0) topics.push(l.topic); });
        h = topics.map(function (t) { return group(t, IBoardSheet.LIST.filter(function (l) { return l.tab === E.shelf && l.topic === t; }).map(law)); }).join('');
      } else h = group('', IBoardFormulas.LIST.filter(function (c) { return c.tab === E.shelf; }).map(sum));
      got.innerHTML = h;
      seen = new IntersectionObserver(function (es) { es.forEach(function (e) { if (!e.isIntersecting) return; seen.unobserve(e.target); IBoardPage.thumb(e.target, list[e.target.parentNode.dataset.pick].of().f); }); }, { root: got, rootMargin: '200px' });
      got.querySelectorAll('canvas').forEach(function (c) { seen.observe(c); });
    }
    function give(at, id, from) {
      var x = E.shown[at], s = step(id); if (!x) return; if (!s) return toast('Add a step first.', 'warning');
      if (s.items.length >= L.MAX_ITEMS) return toast('This step has ' + L.MAX_ITEMS + ' tools, the most it can hold. Add another step.', 'warning');
      s.items.push(L.item(x.of())); aim(id); restep(s); touch(); fly(from, body.querySelector('[data-step="' + id + '"] .lp-tools').lastElementChild);
      if (shelfEl.classList.contains('open')) toast(x.n + ' added');
    }
    /* The tool travels from the shelf to its step. */
    function fly(from, to) {
      if (!from || !to || calm() || !from.animate || shelfEl.classList.contains('open')) return; var a = from.getBoundingClientRect(), b = to.getBoundingClientRect(), g = document.createElement('div'), c = from.querySelector('canvas');
      g.className = 'lp-fly'; g.style.cssText = 'left:' + a.left + 'px;top:' + a.top + 'px;width:' + a.width + 'px;height:' + a.height + 'px'; if (c) { var k = document.createElement('canvas'); k.width = c.width; k.height = c.height; k.getContext('2d').drawImage(c, 0, 0); k.style.width = '100%'; g.appendChild(k); }
      document.body.appendChild(g); to.style.opacity = 0;
      g.animate([{ transform: 'none', opacity: 1 }, { transform: 'translate(' + (b.left - a.left) + 'px,' + (b.top - a.top) + 'px) scale(' + b.width / a.width + ',' + b.height / a.height + ')', opacity: .85 }], { duration: 380, easing: 'cubic-bezier(.3,.7,.2,1)' }).onfinish = function () { g.remove(); to.style.opacity = ''; };
      g.style.transformOrigin = '0 0';
    }

    /* ---------- the board of a plan ----------
       -> the board, with a page for every step. Pages the tutor has changed are left alone. */
    function prepare(p) {
      var old = p.boardId ? db().collection('iboards').doc(p.boardId) : null, paper = C.gridFor(p.subjectId);
      if (!p.S.length) p.S = [L.step('teach', p.title, p.mins)];
      function load() {
        if (!old) return Promise.resolve([null, []]);
        return old.get().then(function (d) { return d.exists ? old.collection('pages').get().then(function (q) { return [d.data(), q.docs]; }) : [null, []]; }).catch(function (e) { if (e.code === 'permission-denied' || e.code === 'not-found') return [null, []]; throw e; });
      }
      return load().then(function (r) {
        var b = r[0], docs = r[1], same = b && b.subjectId === p.subjectId && b.keyStage === p.keyStage && b.year === p.year && b.board === p.board, ref = same ? old : db().collection('iboards').doc(), have = {}, wanted = {}, jobs = [], kept = 0, mine = [];
        docs.forEach(function (d) { have[d.id] = d.data(); });
        p.S.forEach(function (s, i) {
          var h = have[s.id], ink = JSON.stringify(L.ink(s)); wanted[s.id] = 1;
          var data = h && (h.rev || 0) > 1 ? Object.assign({}, h, { order: i + 1 }) : { order: i + 1, ink: ink, notes: h ? h.notes || '' : '', paper: h ? h.paper : paper, rev: 1 }; mine.push(data);
          if (!same || !h || h.order !== data.order || h.ink !== data.ink) jobs.push([s.id, Object.assign({ updatedAt: stamp() }, data)]);
        });
        docs.forEach(function (d) { if (wanted[d.id]) return; var v = d.data(); if (/^s[a-z0-9]{3,20}$/.test(d.id) && (v.rev || 0) <= 1) { if (same) jobs.push([d.id, null]); } else { kept++; if (!same) jobs.push([d.id, v]); } });
        var pic = IBoardPage.picture(C.readInk(mine[0].ink), mine[0].paper, 400).toDataURL('image/webp', 0.6), count = p.S.length + kept;
        var meta = { title: (p.title || p.topic || 'Lesson').slice(0, 120), topic: p.topic || '', status: 'active', pageCount: count, thumb: pic.length < 60000 && /^data:image\/webp/.test(pic) ? pic : '', updatedAt: stamp() };
        var full = Object.assign({ subjectId: p.subjectId, keyStage: p.keyStage, year: p.year, board: p.board, ownerId: me.uid, ownerName: me.name || '', ownerRole: 'tutor', shared: false, words: '', createdAt: stamp() }, meta);
        return (same ? ref.update(meta) : ref.set(full)).then(function () { return Promise.all(jobs.map(function (j) { var d = ref.collection('pages').doc(j[0]); return j[1] ? d.set(j[1]) : d.delete(); })); })
          .then(function () { if (p.boardId === ref.id) return; return plans().doc(p.id).update({ boardId: ref.id }).then(function () { p.boardId = ref.id; }); })
          .then(function () { return Object.assign({}, full, { id: ref.id }); });
      });
    }
    var busy = false;
    function show(p, stepId, live) {
      if (page || busy) return Promise.resolve(); busy = true;
      if (!classFor(p)) { busy = false; PaisleyUI.alert('iBoard is off for ' + cls(p) + ', or you no longer teach it. Choose another class in the lesson details.', { title: 'This class is closed' }); return Promise.resolve(); }
      var late, slow = new Promise(function (r, no) { late = setTimeout(function () { no(new Error('offline')); }, 15000); });
      return Promise.race([slow, (E && E.p === p ? Promise.resolve(E.saving).catch(function () {}).then(save) : Promise.resolve()).then(function () { return prepare(p); })]).then(function (b) {
        clearTimeout(late); busy = false; if (stepId && !step2(p, stepId)) stepId = '';
        page = IBoardPage.open({ board: b, uid: me.uid, plan: tray(p, stepId, live), onClose: function () { page = null; document.body.style.overflow = ''; if (E && E.p === p) arranged(); else paint(); } });
      }).catch(function (e) { clearTimeout(late); busy = false; fail(e); });
    }
    function step2(p, id) { return p.S.some(function (s) { return s.id === id; }); }

    /* ---------- beside the board: the steps, the tools of this step, and the clock ---------- */
    function tray(p, startAt, live) {
      var A, host, now = 0, secret = false, t0 = Date.now(), entered = Date.now(), tick;
      function stepAt(at) { for (var i = Math.min(at, A.pages.length - 1); i >= 0; i--) { var n = p.S.findIndex(function (s) { return s.id === A.pages[i].id; }); if (n >= 0) return n; } return 0; }
      function pageOf(n) { return A.pages.findIndex(function (g) { return g.id === (p.S[n] || {}).id; }); }
      function mmss(ms) { var s = Math.max(0, Math.floor(ms / 1000)); return Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2); }
      function draw() {
        var s = p.S[now], at = host.querySelector('.lpt-l'), y = at ? at.scrollTop : 0;
        host.innerHTML = '<div class="lpt-h"><div><b>Step ' + (now + 1) + ' of ' + p.S.length + '</b><span data-clock></span></div>' + bar(p.S) + '</div><div class="lpt-l">' + p.S.map(function (q, i) {
          return '<button type="button" class="lpt-s' + (i === now ? ' on' : i < now ? ' d' : '') + '" data-go="' + i + '"' + (i === now ? ' aria-current="step"' : '') + '><i>' + (i < now ? ic('fa-check') : i + 1) + '</i><span>' + esc(q.name || KINDS[q.kind][0]) + '</span><small>' + q.mins + ' min</small></button>' + (i === now ? open1(q) : '');
        }).join('') + '</div><div class="lpt-f"><button type="button" data-go="' + (now - 1) + '"' + (now ? '' : ' disabled') + '>Back</button>' + (now < p.S.length - 1 ? '<button type="button" class="go" data-go="' + (now + 1) + '">Next step</button>' : live ? '<button type="button" class="go" data-end>End lesson</button>' : '<button type="button" class="go" data-shut>Done</button>') + '</div>';
        host.querySelectorAll('.lp-bar i').forEach(function (n, i) { n.classList.toggle('d', i <= now); });
        host.querySelectorAll('[data-pic]').forEach(function (c) { IBoardPage.thumb(c, s.items[c.dataset.pic].f); }); host.querySelector('.lpt-l').scrollTop = y; time();
      }
      function open1(s) {
        var set = !s.bare && s.items.some(function (i) { return i.t === 'fig' || i.t === 'ask'; });
        return '<div class="lpt-c">' + (s.items.length ? '<p>' + (set ? 'Already on this page. Press one to add it again.' : 'Press a tool to put it on the board.') + '</p>' : '<p>No tools in this step. Use the pens, or press Add.</p>') + s.items.map(function (i, n) {
          if (i.t === 'ask') return '<div class="lpt-q"><span>' + esc(i.q) + '</span><div><button type="button" data-write="' + n + '">Write it</button>' + (L.solvable(i.q) ? '<button type="button" data-solve="' + n + '">Show working</button>' : '') + '</div></div>';
          return '<button type="button" class="lpt-i" data-use="' + n + '" title="' + esc(i.n) + '">' + (i.t === 'fig' ? '<canvas width="220" height="116" data-pic="' + n + '" aria-hidden="true"></canvas>' : '<span class="g">' + ic(glyph(i)) + '</span>') + esc(i.n) + '</button>';
        }).join('') + (s.notes ? '<button type="button" class="lpt-e" data-secret>' + ic(secret ? 'fa-eye-slash' : 'fa-eye') + ' ' + (secret ? 'Hide my notes' : 'Show my notes') + '</button>' + (secret ? '<div class="lpt-n">' + esc(s.notes) + '</div>' : '<p>If you are sharing this screen, your class will see them too.</p>') : '') + '</div>';
      }
      function time() {
        if (!document.body.contains(host)) return clearInterval(tick); var c = host.querySelector('[data-clock]'); if (!c || !live) return; var used = Date.now() - entered, over = used > p.S[now].mins * 60000;
        c.textContent = mmss(used) + ' / ' + p.S[now].mins + ' min'; c.style.color = over ? '#b8362a' : ''; c.title = 'The whole lesson: ' + mmss(Date.now() - t0) + ' of ' + p.mins + ' min';
      }
      function add(f) { f = A.put(f); if (f) { A.tool('pick'); A.pick(f); } }
      return {
        ready: function (api) {
          A = api; host = A.root.querySelector('.ibp-plan'); var n = startAt ? A.pages.findIndex(function (g) { return g.id === startAt; }) : 0;
          if (window.innerWidth <= 760) { host.hidden = true; A.root.querySelector('[data-p=plan]').setAttribute('aria-pressed', 'false'); }
          host.addEventListener('click', function (e) {
            var t = e.target.closest('button'), s = p.S[now], i; if (!t || t.disabled) return;
            if (t.dataset.go) { var to = pageOf(Number(t.dataset.go)); if (to < 0) return toast('The page of this step was deleted from the board.', 'warning'); return A.go(to); }
            if (t.hasAttribute('data-secret')) { secret = !secret; return draw(); }
            if (t.hasAttribute('data-shut')) return A.close();
            if (t.hasAttribute('data-end')) { plans().doc(p.id).update({ status: 'taught', updatedAt: stamp() }).then(function () { p.status = 'taught'; toast('Lesson finished'); }).catch(fail); return A.close(); }
            if (window.innerWidth <= 760) { host.hidden = true; A.root.querySelector('[data-p=plan]').setAttribute('aria-pressed', 'false'); }
            if (t.dataset.write) return add(L.askFig(s.items[t.dataset.write].q, 30));
            if (t.dataset.solve) { A.clean(); return A.enter(s.items[t.dataset.solve].q.split(/[\r\n]+/).map(function (l) { return l.trim(); }).filter(Boolean).join('; ')); }
            i = s.items[t.dataset.use]; if (!i) return; if (i.t === 'fig') A.use(i.f); if (i.t === 'calc') A.calc(i.c); if (i.t === 'kit') A.kit(true);
          });
          if (live) tick = setInterval(time, 1000);
          if (n > 0) setTimeout(function () { A.go(n); }, 0);
        },
        show: function (at) { if (!A) return; var n = stepAt(at); if (n !== now) { entered = Date.now(); secret = false; } now = n; draw(); }
      };
    }
    /* Just before the lesson: the meeting, what to share, and the way in. */
    function teach(p) {
      if (!classFor(p)) return show(p);
      var U = ClassroomUI.util; U.injectStyle(); var m = U.openModal({ title: p.title });
      function tip(icon, b, t) { return '<div class="lp-tip">' + ic(icon) + '<div><b>' + b + '</b>' + t + '</div></div>'; }
      m.body.innerHTML = tip('fa-list-check', esc(cls(p)), sums(p) + ', ' + L.total(p.S) + ' min') + tip('fa-display', 'Share the board', 'In Google Meet press Present now, choose A tab, then this tab. Your class sees the board and the list of steps. Press Lesson plan at the top to hide the list.') + tip('fa-lock', 'Your notes stay hidden', 'They show on the board screen only if you press Show my notes.');
      m.foot.innerHTML = (p.link ? '<a class="cr-btn" href="' + esc(p.link) + '" target="_blank" rel="noopener noreferrer">' + ic('fa-video') + ' Open the meeting</a>' : '') + '<button type="button" class="cr-btn primary" data-yes>' + ic('fa-play') + ' Start the lesson</button>';
      m.foot.querySelector('[data-yes]').onclick = function () { this.disabled = true; show(p, '', true).then(function () { m.close(true); if (page) document.body.style.overflow = 'hidden'; }); }; m.foot.querySelector('[data-yes]').focus();
    }

    /* ---------- clicks ---------- */
    el.addEventListener('click', function (e) {
      var t = e.target.closest('[data-a],[data-tab],[data-shelf],[data-pick]'), box = e.target.closest('.lp-step'); if (E && box) aim(box.dataset.step); if (!t || t.disabled) return;
      if (t.dataset.pick) return give(Number(t.dataset.pick), E.on, t);
      if (t.dataset.tab) { E.tab = t.dataset.tab; tabs(); return shelf(); } if (t.dataset.shelf) { E.shelf = t.dataset.shelf; tabs(); return shelf(); }
      var a = t.dataset.a, id = t.dataset.id;
      if (a === 'home') return done(); if (a === 'teach') { var tp = E ? E.p : byId(id); return tp && teach(tp); }
      if (E) return edit(a, id, box && step(box.dataset.step), t);
      if (a === 'day') S.day = id; if (a === 'today') S.day = today(); if (a === 'back') S.day = L.add(S.day, -7); if (a === 'next') S.day = L.add(S.day, 7);
      if (/^(day|today|back|next)$/.test(a)) { paint(); var f = el.querySelector(a === 'day' ? '.lp-day[aria-pressed=true]' : '[data-a=' + (a === 'today' ? 'new' : a) + ']'); return f && f.focus({ preventScroll: true }); }
      if (a === 'new') return form({ preset: { date: S.day } });
      if (a === 'slot') { var s = slots(S.day)[id]; return s && form({ preset: Object.assign({ date: S.day, year: s.years[0] }, s, { mins: s.mins || 40 }) }); }
      var p = byId(id); if (!p) return;
      if (a === 'open') open(p); if (a === 'again') form({ from: p });
      if (a === 'del') PaisleyUI.confirm('Delete the plan “' + p.title + '”? This cannot be undone. The board it was taught on stays in Paisley iBoard.', { title: 'Delete lesson plan', confirmLabel: 'Delete', danger: true }).then(function (yes) { if (yes) return plans().doc(p.id).delete().then(function () { toast('Lesson plan deleted'); }); }).catch(fail);
    });
    function edit(a, id, s, t) {
      var L2 = E.p.S, i = s ? L2.indexOf(s) : -1;
      if (a === 'details') return form({ plan: E.p }); if (a === 'board') return show(E.p, E.on);
      if (a === 'shut' || a === 'tools') { var on = a === 'tools'; shelfEl.classList.toggle('open', on); el.querySelector('.lp-back').classList.toggle('open', on); return; }
      if (a === 'fit') { E.p.S = L.fit(L2, E.p.mins); steps(); return touch(); }
      if (a === 'add') { if (L2.length >= L.MAX_STEPS) return toast('A lesson can have ' + L.MAX_STEPS + ' steps.', 'warning'); var left = E.p.mins - L.total(L2), n = L.step(id, id === 'teach' || id === 'talk' ? '' : KINDS[id][0], left > 0 ? Math.min(left, 10) : 5); L2.push(n); E.on = n.id; steps(); touch(); var box = body.lastElementChild; box.scrollIntoView({ block: 'center', behavior: calm() ? 'auto' : 'smooth' }); return box.querySelector('[data-name]').focus({ preventScroll: true }); }
      if (!s) return;
      if (a === 'page') return show(E.p, s.id); if (a === 'note') { E.notes[s.id] = 1; restep(s); return body.querySelector('[data-step="' + s.id + '"] [data-note]').focus(); }
      if (a === 'less' || a === 'more') { s.mins = L.clamp(s.mins + (a === 'more' ? 1 : -1)); t.parentNode.querySelector('input').value = s.mins; clock(); return touch(); }
      if (a === 'out') { s.items = s.items.filter(function (k) { return k.id !== id; }); restep(s); return touch(); }
      if (a === 'up' || a === 'down') { var j = i + (a === 'up' ? -1 : 1); if (j < 0 || j >= L2.length) return; L2.splice(i, 1); L2.splice(j, 0, s); steps(); var b = body.querySelector('[data-step="' + s.id + '"] [data-a=' + a + ']'); if (b) b.focus(); return touch(); }
      if (a === 'drop') {
        var go = function () { if (!E) return; E.p.S = E.p.S.filter(function (k) { return k !== s; }); if (E.on === s.id) E.on = E.p.S.length ? E.p.S[Math.min(i, E.p.S.length - 1)].id : ''; steps(); touch(); };
        if (!s.items.length && !s.notes) return go(); PaisleyUI.confirm('Delete the step “' + (s.name || KINDS[s.kind][0]) + '” and its tools?', { title: 'Delete step', confirmLabel: 'Delete step', danger: true }).then(function (y) { if (y) go(); });
      }
    }
    el.addEventListener('input', function (e) {
      var t = e.target, box = t.closest('.lp-step'), s = E && box && step(box.dataset.step);
      if (!E) return;
      if (t.hasAttribute('data-title')) { E.p.title = t.value; return touch(); }
      if (t.hasAttribute('data-find')) { E.find = t.value.trim(); tabs(); return shelf(); }
      if (!s) return;
      if (t.hasAttribute('data-name')) { s.name = t.value; target(); touch(); } if (t.hasAttribute('data-note')) { s.notes = t.value; touch(); }
      if (t.hasAttribute('data-mins') && /^\d+$/.test(t.value) && Number(t.value) > 0) { s.mins = L.clamp(t.value); clock(); touch(); }
    });
    el.addEventListener('change', function (e) {
      var t = e.target; if (t.hasAttribute('data-goto')) { if (L.isDay(t.value)) { S.day = t.value; paint(); } return; }
      var box = t.closest('.lp-step'), s = E && box && step(box.dataset.step); if (!s) return;
      if (t.hasAttribute('data-kind')) { s.kind = t.value; restep(s); clock(); touch(); } if (t.hasAttribute('data-mins')) t.value = s.mins;
      if (t.hasAttribute('data-bare')) { if (t.checked) delete s.bare; else s.bare = 1; repage(s); touch(); }
    });
    el.addEventListener('submit', function (e) {
      e.preventDefault(); var box = e.target.closest('.lp-step'), s = E && box && step(box.dataset.step), q = e.target.querySelector('textarea').value.trim(); if (!s || !q) return;
      if (s.items.length >= L.MAX_ITEMS) return toast('This step has ' + L.MAX_ITEMS + ' tools, the most it can hold. Add another step.', 'warning');
      s.items.push(L.item({ t: 'ask', n: '', q: q })); restep(s); touch(); body.querySelector('[data-step="' + s.id + '"] .lp-new textarea').focus();
    });
    el.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey && e.target.closest('.lp-new') && e.target.tagName === 'TEXTAREA') { e.preventDefault(); e.target.form.requestSubmit(); } if (e.key === 'Escape' && E && shelfEl.classList.contains('open')) edit('shut'); });
    el.addEventListener('focusin', function (e) { var box = E && e.target.closest('.lp-step'); if (box) aim(box.dataset.step); });
    /* A tool can be dragged onto any step. */
    el.addEventListener('dragstart', function (e) { var t = e.target.closest && e.target.closest('[data-pick]'); if (t) { e.dataTransfer.setData('text/plain', t.dataset.pick); e.dataTransfer.effectAllowed = 'copy'; E.drag = t; } });
    el.addEventListener('dragover', function (e) { if (!E || !E.drag) return; var b = e.target.closest('.lp-step'); body.querySelectorAll('.drop').forEach(function (n) { if (n !== b) n.classList.remove('drop'); }); if (b) { e.preventDefault(); b.classList.add('drop'); } });
    el.addEventListener('drop', function (e) { if (!E || !E.drag) return; var b = e.target.closest('.lp-step'); if (b) { e.preventDefault(); give(Number(E.drag.dataset.pick), b.dataset.step); } });
    el.addEventListener('dragend', function () { if (!E) return; E.drag = null; body.querySelectorAll('.drop').forEach(function (n) { n.classList.remove('drop'); }); });
    setInterval(function () { if (!E && S.list && el.offsetParent && !el.contains(document.activeElement) && onDay(today()).some(soon)) paint(); }, 60000);
    paint();
    return { refresh: function () { if (!E) paint(); } };
  }

  function watchTutor(opts, onChange) {
    var set = null; function check() { onChange(L.access(set, opts.tutor()).ok); }
    var stop = db().collection('iboardSettings').doc('access').onSnapshot(function (d) { set = d.exists ? d.data() : null; check(); }, function () { onChange(false); });
    return { check: check, stop: stop };
  }

  /* ---------- the Studio Desk: every tutor's plans, to look at ---------- */
  function mountDesk(el) {
    css(); el.classList.add('lp'); var list = null, find = '', err = '';
    var stop = plans().orderBy('date', 'desc').limit(300).onSnapshot(function (q) { list = q.docs.map(function (d) { var v = d.data(); return Object.assign({}, v, { id: d.id, S: L.read(v.steps), date: L.isDay(v.date) ? v.date : L.iso(new Date()) }); }); err = ''; paint(); }, function (e) { console.error('lesson plans:', e); err = e.code === 'permission-denied' ? 'Lesson plans need the new database rules. Deploy firestore.rules, then reload this page.' : 'Lesson plans could not be loaded.'; paint(); });
    el.innerHTML = '<label class="ib-find" style="margin-bottom:1rem;max-width:340px">' + ic('fa-magnifying-glass') + '<input type="search" placeholder="Find a tutor, topic or class" aria-label="Find a lesson plan"></label><div data-l></div>'; var out = el.querySelector('[data-l]');
    function paint() {
      if (err || !list) { out.innerHTML = '<div class="ib-empty">' + ic(err ? 'fa-lock' : 'fa-spinner fa-spin') + (err || 'Opening lesson plans…') + '</div>'; return; }
      var w = find.toLowerCase().split(/\s+/).filter(Boolean), L1 = list.filter(function (p) { var t = [p.title, p.topic, p.ownerName, cls(p)].join(' ').toLowerCase(); return w.every(function (k) { return t.indexOf(k) >= 0; }); }), days = [], now = L.iso(new Date());
      L1.forEach(function (p) { if (days.indexOf(p.date) < 0) days.push(p.date); });
      out.innerHTML = days.map(function (d) { return '<div class="ib-h">' + (d === now ? 'Today, ' : '') + nice(d) + '</div><div class="ib-set">' + L1.filter(function (p) { return p.date === d; }).sort(function (a, b) { return String(a.time).localeCompare(String(b.time)); }).map(function (p) {
        return '<div class="ib-row"><div class="n"><b>' + esc(p.title) + '</b><span>' + esc((p.time ? p.time + ', ' : '') + (p.ownerName || 'Tutor') + ', ' + cls(p)) + '</span></div><div style="flex:0 1 160px">' + bar(p.S, p.mins) + '</div>' + (p.status === 'taught' ? '<span class="ib-tag on">Taught</span>' : '') + '<button type="button" class="btn btn-sm" data-id="' + p.id + '">Look inside</button></div>'; }).join('') + '</div>'; }).join('') || '<div class="ib-empty">' + ic('fa-list-check') + (list.length ? 'No plan matches that.' : 'No tutor has made a lesson plan yet.') + '</div>';
    }
    el.addEventListener('input', function (e) { find = e.target.value.trim(); paint(); });
    el.addEventListener('click', function (e) {
      var t = e.target.closest('[data-id]'), p = t && list.filter(function (k) { return k.id === t.dataset.id; })[0]; if (!p) return; var U = ClassroomUI.util; U.injectStyle(); var m = U.openModal({ title: p.title, wide: true });
      m.body.innerHTML = '<p style="margin:0 0 1rem;font-size:.86rem;font-weight:600;color:var(--muted)">' + esc([p.ownerName, cls(p), when(p), p.mins + ' min'].filter(Boolean).join(', ')) + '</p><div class="lp-look">' + p.S.map(function (s, i) { return '<div data-n="' + i + '"><b>' + (i + 1) + '. ' + esc(s.name || KINDS[s.kind][0]) + '</b><span>' + KINDS[s.kind][0] + ', ' + s.mins + ' min' + (s.notes ? '\n' + esc(s.notes) : '') + '</span></div>'; }).join('') + '</div>';
      m.body.querySelectorAll('[data-n]').forEach(function (n) { var s = p.S[n.dataset.n]; shot(n, Object.assign({}, s, { bare: 0 }), p.subjectId, null, 520); }); m.foot.innerHTML = '<button type="button" class="cr-btn primary">Close</button>'; m.foot.querySelector('button').onclick = function () { m.close(true); };
    });
    paint(); return { destroy: function () { stop(); } };
  }

  return { mountTutor: mountTutor, watchTutor: watchTutor, mountDesk: mountDesk };
})();
