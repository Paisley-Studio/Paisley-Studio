/* =========================================================
   Paisley Studio demo school: the data engine.
   -----------------------------------------------------------
   A demo school lives only in this browser (localStorage, keys
   starting "pzdemo:"). It never touches Firebase or any server.
   Three hours after it is seeded every key is deleted, in every
   open tab, and the pages go back to /demo.

   PZDemo.seed({ school, owner, title, curriculum, password, logo })
   builds a whole school: tutors, students, parents, classes,
   homework, classwork and exams with papers, hand-ins and marks,
   registers, a timetable, Guardian Diary records, messages, notices.
   Every portal reads and writes the same store, so work posted in
   the admin tab shows up in the student and parent tabs at once.
========================================================= */
var PZDemo = (function () {
  'use strict';

  var KEY = 'pzdemo:db', SESS = 'pzdemo:sess', PREFIX = 'pzdemo:';
  var LIFE = 3 * 3600 * 1000, DAY = 86400000, PENDING_DAYS = 30;
  var cache = null, listeners = [], watching = false;

  /* ---------------------------------------------------------
     Storage, expiry, change events
  --------------------------------------------------------- */
  function raw() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } }
  function wipe() {
    try { Object.keys(localStorage).forEach(function (k) { if (k.indexOf(PREFIX) === 0) localStorage.removeItem(k); }); } catch (e) {}
    cache = null;
  }
  function load() {
    var d = raw();
    if (d && !(d.expiresAt > Date.now())) { wipe(); return null; }
    cache = d;
    return d;
  }
  function get() { return cache || load(); }
  function save(d) {
    d.rev = (d.rev || 0) + 1;
    try { localStorage.setItem(KEY, JSON.stringify(d)); }
    catch (e) { throw new Error('This browser has no room left for the demo. Close other demos and try again.'); }
    cache = d;
    emit();
  }
  /* Every write goes through change(): read the latest copy, apply, save, tell the page. */
  function change(fn) {
    var d = load();
    if (!d) { ended(); return null; }
    var r = fn(d);
    save(d);
    return r;
  }
  function onChange(fn) { listeners.push(fn); return function () { listeners = listeners.filter(function (f) { return f !== fn; }); }; }
  function emit() { listeners.forEach(function (f) { try { f(); } catch (e) { console.error(e); } }); }

  function ended() {
    wipe();
    if (window.PZ_DEMO_SETUP) { emit(); return; }
    location.replace('/demo?ended=1');
  }
  /* Portal pages call guard(): no school (or an expired one) sends them back to the setup page. */
  function guard() {
    if (!get()) { ended(); return false; }
    watch();
    return true;
  }
  function watch() {
    if (watching) return;
    watching = true;
    window.addEventListener('storage', function (e) {
      if (e.key !== KEY && e.key !== null) return;
      cache = null;
      if (!load()) { ended(); return; }
      emit();
    });
    var had = !!raw();
    setInterval(function () {
      var d = raw();
      if (d) { had = true; if (d.expiresAt <= Date.now()) { had = false; ended(); } }
      else if (had) { had = false; ended(); }
    }, 5000);
  }
  function timeLeft() { var d = get(); return d ? Math.max(0, d.expiresAt - Date.now()) : 0; }

  /* ---------------------------------------------------------
     Small helpers
  --------------------------------------------------------- */
  function hashStr(s) { var h = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function sha(s) {
    if (window.crypto && crypto.subtle && window.TextEncoder) {
      return crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)).then(function (b) {
        return Array.prototype.map.call(new Uint8Array(b), function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
      });
    }
    return Promise.resolve('f' + hashStr(s).toString(16) + hashStr(s + '#').toString(16));
  }
  function slugOf(name) {
    var w = String(name || 'school').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').trim().split(/\s+/).filter(function (x) { return x && ['the', 'of', 'and', 'school', 'academy', 'college', 'international'].indexOf(x) === -1; });
    return (w.join('') || 'school').slice(0, 16);
  }
  function nid(d, p) { d.seq = (d.seq || 1) + 1; return p + d.seq.toString(36); }
  function dateKey(t) { var x = new Date(t); return x.getFullYear() + '-' + ('0' + (x.getMonth() + 1)).slice(-2) + '-' + ('0' + x.getDate()).slice(-2); }
  function atTime(dayT, hhmm) { var x = new Date(dayT); var p = hhmm.split(':'); x.setHours(+p[0], +p[1], 0, 0); return x.getTime(); }
  /* The school day the registers use: today, or the last weekday at a weekend. */
  function schoolDay(t) { var x = new Date(t || Date.now()); x.setHours(12, 0, 0, 0); while (x.getDay() === 0 || x.getDay() === 6) x.setDate(x.getDate() - 1); return x.getTime(); }
  function weekdaysBack(n) {
    var out = [], x = new Date(schoolDay()); x.setDate(x.getDate() - 1);
    while (out.length < n) { if (x.getDay() !== 0 && x.getDay() !== 6) out.push(x.getTime()); x.setDate(x.getDate() - 1); }
    return out.reverse();
  }

  /* ---------------------------------------------------------
     Curricula
  --------------------------------------------------------- */
  var CURRICULA = {
    british: {
      label: 'Cambridge IGCSE & A-Level', years: [10, 11],
      yearLabel: function (y) { return 'Year ' + y; },
      grade: function (p) { return p >= 90 ? 'A*' : p >= 80 ? 'A' : p >= 70 ? 'B' : p >= 60 ? 'C' : p >= 50 ? 'D' : p >= 40 ? 'E' : 'U'; },
      grades: ['A*', 'A', 'B', 'C', 'D', 'E', 'U'],
      subjects: [['maths', 'Mathematics'], ['english', 'English Language'], ['biology', 'Biology'], ['chemistry', 'Chemistry'], ['physics', 'Physics'], ['computing', 'Computer Science'], ['geography', 'Geography'], ['business', 'Business Studies']],
      tutors: [['maths', 'physics'], ['english'], ['biology', 'chemistry'], ['computing', 'business'], ['geography']]
    },
    cbc: {
      label: 'CBC Junior School', years: [8, 9],
      yearLabel: function (y) { return 'Grade ' + y; },
      grade: function (p) { return p >= 75 ? 'EE' : p >= 50 ? 'ME' : p >= 25 ? 'AE' : 'BE'; },
      grades: ['EE', 'ME', 'AE', 'BE'],
      gradeNames: { EE: 'Exceeding expectations', ME: 'Meeting expectations', AE: 'Approaching expectations', BE: 'Below expectations' },
      subjects: [['maths', 'Mathematics'], ['english', 'English'], ['kiswahili', 'Kiswahili'], ['science', 'Integrated Science'], ['pretech', 'Pre-Technical Studies'], ['social', 'Social Studies'], ['agriculture', 'Agriculture'], ['arts', 'Creative Arts & Sports']],
      tutors: [['maths', 'science'], ['english', 'kiswahili'], ['pretech', 'agriculture'], ['social'], ['arts']]
    }
  };
  function curriculum(d) { d = d || get(); return CURRICULA[(d && d.school.curriculum) || 'british'] || CURRICULA.british; }

  var TOPICS = {
    maths: ['Quadratic equations', 'Simultaneous equations', 'Trigonometry', 'Probability', 'Vectors', 'Statistics', 'Algebraic fractions'],
    english: ['Persuasive writing', 'Poetry analysis', 'Summary writing', 'Narrative writing', 'Comprehension', 'Speech writing'],
    biology: ['Cell structure', 'Enzymes', 'Photosynthesis', 'Human circulation', 'Genetics', 'Ecology'],
    chemistry: ['Atomic structure', 'Bonding', 'Rates of reaction', 'Acids and bases', 'Organic chemistry', 'Electrolysis'],
    physics: ['Forces and motion', 'Energy', 'Waves', 'Electricity', 'Magnetism', 'Pressure'],
    computing: ['Algorithms', 'Python programming', 'Data representation', 'Networks', 'Databases', 'Logic gates'],
    geography: ['Rivers', 'Population', 'Weather and climate', 'Urbanisation', 'Map skills', 'Tourism'],
    business: ['Marketing', 'Finance', 'Human resources', 'Production', 'Business ownership', 'Cash flow'],
    kiswahili: ['Insha', 'Ufahamu', 'Sarufi', 'Fasihi simulizi', 'Ushairi', 'Methali'],
    science: ['Mixtures', 'Living things', 'Energy', 'The human body', 'Force', 'Acids and bases'],
    pretech: ['Workshop safety', 'Drawing instruments', 'Materials', 'Hand tools', 'Electricity at home', 'Simple machines'],
    social: ['Our county', 'Map reading', 'Trade', 'Citizenship', 'Early civilisations', 'Resources'],
    agriculture: ['Soil', 'Crop production', 'Livestock', 'The kitchen garden', 'Water conservation', 'Farm tools'],
    arts: ['Drawing', 'Rhythm and beat', 'Athletics', 'Ball games', 'Crafts', 'Performance']
  };
  var FIRST = ['Amani', 'Zawadi', 'Liam', 'Aisha', 'Brian', 'Neema', 'Daniel', 'Imani', 'Kevin', 'Wanjiru', 'Ethan', 'Faith', 'Joy', 'Ryan', 'Achieng', 'Tariq', 'Grace', 'Noah', 'Mercy', 'Ian', 'Sara', 'Baraka', 'Leah', 'Victor', 'Chloe', 'Omar', 'Hawa', 'Elijah', 'Nia', 'Felix', 'Maya', 'Jabari', 'Zuri', 'Kai', 'Tamara', 'Arjun'];
  var LAST = ['Otieno', 'Kamau', 'Wanjiku', 'Mwangi', 'Odhiambo', 'Patel', 'Njoroge', 'Smith', 'Kariuki', 'Mutua', 'Omondi', 'Shah', 'Kiprono', 'Wafula', 'Abdi', 'Muriuki', 'Hassan', 'Chege', 'Owino', 'Ndegwa', 'Ali', 'Barasa', 'Mensah', 'Okafor'];
  var ADULT_F = ['Grace', 'Ruth', 'Esther', 'Mary', 'Lucy', 'Ann', 'Jane', 'Rose', 'Susan', 'Alice', 'Hellen', 'Nancy', 'Joyce', 'Beatrice'];
  var ADULT_M = ['Peter', 'James', 'Samuel', 'Joseph', 'David', 'Paul', 'Moses', 'John', 'Mark', 'George', 'Simon', 'Francis', 'Daniel', 'Robert'];
  /* A title that matches the first name. */
  function adult(R, female) { var f = female == null ? R() < 0.5 : female; var l = f ? ADULT_F : ADULT_M; return { first: l[Math.floor(R() * l.length)], title: f ? (R() < 0.3 ? 'Ms' : 'Mrs') : 'Mr' }; }
  var FEEDBACK = [
    'Well structured. Show every step of your working next time.', 'Good effort. Revise the key terms from this topic.',
    'Excellent work, clear and accurate.', 'You understood the main idea; check your units and labels.',
    'Some careless slips. Read each question twice before answering.', 'Strong answer. Try the extension questions too.',
    'Please come to the review session on Thursday.', 'Neat and complete. Keep it up.', 'Good improvement since the last piece of work.'
  ];
  var ANSWERS = ['My answers are in the attached file.', 'I have answered every question. Question 4 was the hardest.', 'Done. I used the notes from Tuesday\'s lesson.', 'All parts complete, workings shown.', 'Here is my work. I was not sure about the last part.'];
  var COMMENTS = [
    'We went through this together at home.', 'Thank you for the detailed feedback.', 'Our child found the last question hard. Could it be covered again in class?',
    'Seen. We will practise more over the weekend.', 'Could you share extra practice for this topic?', 'Noted. We have discussed the corrections.'
  ];
  var PERIODS = [['08:00', '08:45'], ['08:50', '09:35'], ['09:55', '10:40'], ['10:45', '11:30'], ['12:15', '13:00'], ['13:05', '13:50']];
  var ROOMS = { biology: 'Lab 1', chemistry: 'Lab 2', physics: 'Lab 3', science: 'Lab 1', computing: 'ICT Suite', pretech: 'Workshop', agriculture: 'School farm', arts: 'Arts studio' };

  /* ---------------------------------------------------------
     Seeding a school
  --------------------------------------------------------- */
  function seed(o) {
    var C = CURRICULA[o.curriculum] || CURRICULA.british;
    var t0 = Date.now();
    var R = rng(hashStr(o.school + '|' + o.owner) ^ (t0 & 0xffff));
    var pick = function (a) { return a[Math.floor(R() * a.length)]; };
    var shuffle = function (a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(R() * (i + 1)); var x = a[i]; a[i] = a[j]; a[j] = x; } return a; };
    var slug = slugOf(o.school);
    var d = {
      v: 1, rev: 0, seq: 1, createdAt: t0, expiresAt: t0 + LIFE, slug: slug,
      school: { name: String(o.school).trim(), owner: String(o.owner).trim(), title: o.title || 'Principal', motto: o.motto || 'Learning that goes home every day', curriculum: C === CURRICULA.cbc ? 'cbc' : 'british', logo: o.logo || '' },
      auth: null, featured: {}, people: {}, years: {}, subjects: C.subjects.map(function (s) { return { id: s[0], name: s[1] }; }),
      classes: {}, work: {}, subs: {}, diary: {}, regs: {}, tt: {}, threads: {}, notices: [], notes: [], log: []
    };
    var emails = {};
    function email(first, last) {
      var base = (first + '.' + last).toLowerCase().replace(/[^a-z.]/g, ''), e = base + '@' + slug + '.demo', n = 2;
      while (emails[e]) e = base + (n++) + '@' + slug + '.demo';
      emails[e] = 1;
      return e;
    }
    function person(p) { p.id = p.id || nid(d, p.role[0]); p.status = p.status || 'Active'; p.joinedAt = p.joinedAt || t0 - (60 + Math.floor(R() * 300)) * DAY; d.people[p.id] = p; return p; }

    /* People */
    var ownerFirst = /^The /.test(d.school.owner) ? d.school.title : d.school.owner.split(/\s+/)[0] || 'Admin';
    var admin = person({ role: 'admin', name: d.school.owner, first: ownerFirst, title: d.school.title, email: 'admin@' + slug + '.demo' });
    emails[admin.email] = 1;
    person({ role: 'admin', name: 'Studio Desk', first: 'Desk', title: 'Admissions & records', email: email('desk', 'office') });

    var usedLast = shuffle(LAST), li = 0;
    var tutors = C.tutors.map(function (subs, i) {
      var a = adult(R, i % 2 === 1), first = a.first, last = usedLast[li++ % usedLast.length];
      var t = person({ role: 'tutor', name: (a.title === 'Mrs' ? 'Ms' : a.title) + ' ' + first + ' ' + last, first: first, subjects: subs, email: i === 0 ? 'tutor@' + slug + '.demo' : email(first, last) });
      if (i === 0) emails[t.email] = 1;
      return t;
    });
    var tutorOf = {};
    tutors.forEach(function (t) { t.subjects.forEach(function (s) { tutorOf[s] = t.id; }); });

    var firsts = shuffle(FIRST), fi = 0, students = [];
    C.years.forEach(function (y) { d.years[y] = { label: C.yearLabel(y), roster: [] }; });
    /* The featured family: one parent with two children, one in each year (the parent portal's child switcher). */
    var famLast = usedLast[li++ % usedLast.length];
    var parentFirst = adult(R, true).first;
    var featuredParent = person({ role: 'parent', name: 'Mrs ' + parentFirst + ' ' + famLast, first: parentFirst, children: [], email: 'parent@' + slug + '.demo', engage: 0.85 });
    emails[featuredParent.email] = 1;
    C.years.slice().reverse().forEach(function (y, k) {
      var first = firsts[fi++];
      var s = person({ role: 'student', name: first + ' ' + famLast, first: first, year: y, parents: [featuredParent.id], ability: 0.62 + R() * 0.25, rel: 0.95, email: k === 0 ? 'student@' + slug + '.demo' : email(first, famLast) });
      if (k === 0) { emails[s.email] = 1; d.featured.student = s.id; }
      featuredParent.children.push(s.id);
      d.years[y].roster.push(s.id);
      students.push(s);
    });
    C.years.forEach(function (y) {
      for (var i = 0; i < 11; i++) {
        var first = firsts[fi++ % firsts.length], last = usedLast[li++ % usedLast.length];
        var pa1 = adult(R), pf = pa1.first;
        var par = person({ role: 'parent', name: pa1.title + ' ' + pf + ' ' + last, first: pf, children: [], email: email(pf, last), engage: 0.45 + R() * 0.5 });
        var s = person({ role: 'student', name: first + ' ' + last, first: first, year: y, parents: [par.id], ability: 0.38 + R() * 0.58, rel: 0.82 + R() * 0.17, email: email(first, last) });
        par.children.push(s.id);
        d.years[y].roster.push(s.id);
        students.push(s);
      }
    });
    /* Three stories for the principal's brief to find: two students slipping, one climbing. */
    [[2, 0.82, -0.27, 0.76], [15, 0.74, -0.2, 0.84], [7, 0.55, 0.22, 0.98]].forEach(function (x) { var s = students[x[0]]; if (s) { s.ability = x[1]; s.trend = x[2]; s.rel = x[3]; } });
    /* Two applications waiting for the desk to activate. */
    for (var pa = 0; pa < 2; pa++) {
      var af = firsts[fi++ % firsts.length], al = usedLast[li++ % usedLast.length], apf = adult(R, true).first;
      var ap = person({ role: 'parent', name: 'Mrs ' + apf + ' ' + al, first: apf, children: [], email: email(apf, al), engage: 0.6, status: 'Pending', joinedAt: t0 - (pa + 1) * DAY });
      var as = person({ role: 'student', name: af + ' ' + al, first: af, year: C.years[pa % 2], parents: [ap.id], ability: 0.6, rel: 0.95, email: email(af, al), status: 'Pending', joinedAt: t0 - (pa + 1) * DAY });
      ap.children.push(as.id);
    }
    d.featured.admin = admin.id;
    d.featured.tutor = tutors[0].id;
    d.featured.parent = featuredParent.id;

    /* Classes: one per subject per year. */
    C.years.forEach(function (y) {
      d.subjects.forEach(function (s) {
        var id = 'c_' + s.id + '_' + y;
        d.classes[id] = { id: id, subjectId: s.id, subjectName: s.name, year: y, tutorId: tutorOf[s.id], room: ROOMS[s.id] || ('Room ' + (1 + d.subjects.indexOf(s) + (y % 2) * 8)) };
      });
    });

    /* Timetable: 6 periods x 5 days per year, no tutor in two rooms at once. */
    var busy = {};
    C.years.forEach(function (y) {
      var counts = {};
      d.subjects.forEach(function (s, i) { counts[s.id] = i === 0 || i === 1 ? 5 : i < 5 ? 4 : 3; });
      var total = 0; Object.keys(counts).forEach(function (k) { total += counts[k]; });
      while (total > 30) { counts[d.subjects[d.subjects.length - 1].id]--; total--; }
      for (var day = 1; day <= 5; day++) {
        var today = {};
        for (var p = 0; p < PERIODS.length; p++) {
          var opts = shuffle(Object.keys(counts).filter(function (k) { return counts[k] > 0; }));
          var ok = opts.filter(function (k) { return !busy[tutorOf[k] + day + '_' + p] && !today[k]; });
          if (!ok.length) ok = opts.filter(function (k) { return !busy[tutorOf[k] + day + '_' + p]; });
          var k = ok[0] || opts[0];
          if (!k) continue;
          counts[k]--; today[k] = 1; busy[tutorOf[k] + day + '_' + p] = 1;
          d.tt[y + '_' + day + '_' + p] = { year: y, day: day, p: p, classId: 'c_' + k + '_' + y };
        }
      }
    });

    /* Work: homework, classwork and exams over the last four weeks, with hand-ins and marks. */
    var PLAN = [
      { k: 'homework', ago: 24, due: 6 }, { k: 'classwork', ago: 18.6, due: 0.3 }, { k: 'exam', ago: 16, due: 3, name: 'Mid-term exam', papers: 2, upto: 6 },
      { k: 'homework', ago: 13, due: 6 }, { k: 'exam', ago: 9, due: 4, name: 'Topic test', papers: 1, upto: 2, hold: true },
      { k: 'classwork', ago: 6.4, due: 0.3 }, { k: 'homework', ago: 3, due: 4 }, { k: 'classwork', ago: 1.3, due: 0.3 },
      { k: 'homework', ago: 0.4, due: 6 }, { k: 'exam', ago: 1, due: 6, name: 'End of term exam', papers: 3, upto: 3 }
    ];
    Object.keys(d.classes).forEach(function (cid) {
      var c = d.classes[cid], si = d.subjects.findIndex(function (s) { return s.id === c.subjectId; });
      var topics = shuffle(TOPICS[c.subjectId] || ['Revision']), ti = 0, hw = 0, cw = 0;
      PLAN.forEach(function (pl) {
        if (pl.upto && si >= pl.upto) return;
        var topic = topics[ti++ % topics.length];
        var setAt = t0 - pl.ago * DAY - Math.floor(R() * 3) * 3600000;
        var title = pl.k === 'homework' ? 'Homework ' + (++hw) + ': ' + topic : pl.k === 'classwork' ? 'Classwork ' + (++cw) + ': ' + topic : pl.name + (pl.name === 'Topic test' ? ': ' + topic : '');
        var papers = pl.k === 'exam' ? Array.from({ length: pl.papers }, function (_, i) { return { name: 'Paper ' + (i + 1) + '.pdf' }; }) : [{ name: (pl.k === 'homework' ? 'Worksheet' : 'Lesson notes') + ' - ' + topic + '.pdf' }];
        var w = {
          id: nid(d, 'w'), classId: cid, kind: pl.k, title: title, topic: topic, setAt: setAt, dueAt: setAt + pl.due * DAY, by: pl.k === 'exam' ? admin.id : c.tutorId,
          brief: pl.k === 'exam' ? 'Answer all questions. Write your name and class on every page. Calculators allowed where stated.' : pl.k === 'homework' ? 'Complete the worksheet on ' + topic.toLowerCase() + '. Show your working and hand in before the deadline.' : 'In-class practice on ' + topic.toLowerCase() + '. Finish any remaining questions at home.',
          papers: papers, outOf: pl.k === 'exam' ? 100 : pl.k === 'homework' ? 20 : 10, hold: !!pl.hold
        };
        d.work[w.id] = w;
        var due = w.dueAt;
        d.years[c.year].roster.forEach(function (sid) {
          var s = d.people[sid];
          var p = due > t0 ? (pl.k === 'exam' ? 0 : pl.ago < 1 ? 0.08 : 0.3) : (pl.k === 'exam' ? 0.97 : 0.86);
          if (R() >= p) return;
          var at = Math.min(t0 - 3600000, due - R() * Math.min(2, pl.due) * DAY + (R() < 0.08 ? 0.5 * DAY : 0));
          if (at < setAt) at = setAt + 3600000;
          var sub = { status: 'submitted', at: at, text: pick(ANSWERS), file: pl.k === 'classwork' ? '' : s.first + ' - ' + (pl.k === 'exam' ? 'answers' : 'homework') + '.pdf', late: at > due };
          var ageAfterDue = (t0 - due) / DAY;
          var gp = due > t0 ? 0.5 : pl.hold ? (si === 0 ? 1 : 0.55) : ageAfterDue > 2 ? 0.98 : 0.8;
          if (R() < gp) {
            var pct = Math.max(0.12, Math.min(1, s.ability + (R() - 0.5) * (s.trend ? 0.08 : 0.3) + (s.trend || 0) * (pl.ago < 10 ? 1 : 0)));
            sub.status = 'graded';
            sub.mark = Math.round(pct * w.outOf);
            sub.feedback = pick(FEEDBACK);
            sub.gradedAt = Math.min(t0 - 1800000, Math.max(at, due) + (0.5 + R() * 2) * DAY);
            sub.gradedBy = c.tutorId;
            if (pl.k === 'exam') { sub.released = !pl.hold; if (sub.released) sub.releasedAt = sub.gradedAt + DAY * 0.5; }
          }
          d.subs[w.id + '|' + sid] = sub;
        });
      });
    });

    /* Guardian Diary: parents have seen most older work, little of the newest. */
    Object.keys(d.people).forEach(function (pid) {
      var par = d.people[pid];
      if (par.role !== 'parent' || par.status !== 'Active') return;
      par.children.forEach(function (sid) {
        var s = d.people[sid];
        Object.keys(d.work).forEach(function (wid) {
          var w = d.work[wid];
          if (d.classes[w.classId].year !== s.year) return;
          var age = (t0 - w.setAt) / DAY;
          var e = par.engage * (age > 7 ? 1 : age > 2.5 ? 0.35 : 0);
          if (R() < e) {
            var at = Math.min(t0 - 600000, w.setAt + (0.2 + R() * 2) * DAY);
            var rec = { pid: pid, sid: sid, wid: wid, stage: 'posted', at: at, via: w.kind === 'exam' ? 'download' : R() < 0.75 ? 'button' : 'download', comment: '' };
            if (R() < 0.05) { rec.comment = pick(COMMENTS); rec.commentAt = Math.min(t0 - 300000, at + 3600000); }
            d.diary[dkey(pid, sid, wid, 'posted')] = rec;
          }
          var sub = d.subs[wid + '|' + sid];
          if (sub && isMarked(w, sub)) {
            var mAt = sub.releasedAt || sub.gradedAt, mAge = (t0 - mAt) / DAY;
            if (R() < par.engage * (mAge > 6 ? 0.85 : 0.1)) {
              var mr = { pid: pid, sid: sid, wid: wid, stage: 'marked', at: Math.min(t0 - 600000, mAt + R() * 2 * DAY), via: 'button', comment: '' };
              if (R() < 0.06) { mr.comment = pick(COMMENTS); mr.commentAt = Math.min(t0 - 300000, mr.at + 1800000); }
              d.diary[dkey(pid, sid, wid, 'marked')] = mr;
            }
          }
        });
      });
    });

    /* Registers: the last ten school days, and today's (the featured tutor's are still open). */
    var days = weekdaysBack(10).concat([schoolDay()]);
    days.forEach(function (dayT) {
      var wd = new Date(dayT).getDay(), isToday = dateKey(dayT) === dateKey(schoolDay());
      C.years.forEach(function (y) {
        PERIODS.forEach(function (per, p) {
          var slot = d.tt[y + '_' + wd + '_' + p];
          if (!slot) return;
          var c = d.classes[slot.classId];
          var end = atTime(dayT, per[1]);
          if (isToday && (c.tutorId === tutors[0].id || end > t0)) return;
          var marks = d.years[y].roster.map(function (sid) {
            var s = d.people[sid], r = R();
            return r < s.rel ? (r < s.rel * 0.06 ? 'L' : 'P') : 'A';
          }).join('');
          var rid = 'r_' + dateKey(dayT) + '_' + y + '_' + p;
          d.regs[rid] = { id: rid, date: dateKey(dayT), day: wd, p: p, year: y, classId: slot.classId, marks: marks, status: 'submitted', by: c.tutorId, at: end + 5 * 60000 };
        });
      });
    });

    /* Messages with the school office. */
    var otherParents = Object.keys(d.people).map(function (k) { return d.people[k]; }).filter(function (p) { return p.role === 'parent' && p.status === 'Active' && p.id !== featuredParent.id; });
    function thread(par, subject, msgs, unreadForAdmin) {
      var id = nid(d, 't');
      d.threads[id] = { id: id, parentId: par.id, studentId: par.children[0], subject: subject, msgs: msgs, readBy: {} };
      var last = msgs[msgs.length - 1].at;
      d.threads[id].readBy[par.id] = last;
      if (!unreadForAdmin) d.threads[id].readBy.admin = last;
    }
    thread(featuredParent, 'Term calendar', [
      { from: featuredParent.id, text: 'Good morning. Could we have a copy of the term calendar, please?', at: t0 - 5 * DAY },
      { from: admin.id, text: 'Good morning. It is on the Notices page now, and the exam timetable will follow next week.', at: t0 - 5 * DAY + 2 * 3600000 }
    ], false);
    thread(otherParents[0], 'Absence on Monday', [
      { from: otherParents[0].id, text: 'Our child has a hospital appointment on Monday morning and will join after break.', at: t0 - 0.3 * DAY }
    ], true);
    thread(otherParents[1], 'Homework load', [
      { from: otherParents[1].id, text: 'Is there a homework timetable so we can plan evenings?', at: t0 - 2 * DAY },
      { from: admin.id, text: 'Yes. Each subject sets homework on fixed days; we will share the plan this week.', at: t0 - 2 * DAY + 5 * 3600000 },
      { from: otherParents[1].id, text: 'Thank you, that helps.', at: t0 - 1.5 * DAY }
    ], true);

    /* Notices. */
    d.notices = [
      { id: nid(d, 'n'), title: 'Parents\' evening', body: 'Meet every subject tutor on ' + new Date(t0 + 9 * DAY).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }) + ', 4pm to 7pm in the main hall. Book a slot through the office.', at: t0 - 2 * DAY, to: ['students', 'parents', 'tutors'], by: admin.id, icon: 'fa-people-roof' },
      { id: nid(d, 'n'), title: 'End of term exams', body: 'End of term exams start next week. Papers have been sent to parents; students should revise from their marked work.', at: t0 - 1 * DAY, to: ['students', 'parents'], by: admin.id, icon: 'fa-file-signature' },
      { id: nid(d, 'n'), title: 'Sports day', body: 'Sports day is on the last Friday of term. Students come in their house colours.', at: t0 - 6 * DAY, to: ['students', 'parents', 'tutors'], by: admin.id, icon: 'fa-person-running' }
    ];

    /* A few unread bells so each portal opens with something waiting. */
    var fs = d.people[d.featured.student];
    notify(d, fs.id, { title: 'New homework', body: 'A new homework has been posted in Mathematics.', icon: 'fa-book', view: 'work' }, t0 - 0.4 * DAY);
    notify(d, fs.id, { title: 'End of term exam released', body: 'Your exam papers have gone to your parent. Check with them before the exam day.', icon: 'fa-file-signature', view: 'exams' }, t0 - DAY);
    notify(d, featuredParent.id, { title: 'Exam papers for ' + fs.first, body: 'The End of term exam papers are in Exams. Download them and give them to ' + fs.first + ' on the exam day.', icon: 'fa-file-arrow-down', view: 'exams' }, t0 - DAY);
    notify(d, tutors[0].id, { title: 'Registers to take', body: 'Today\'s registers for your classes are open.', icon: 'fa-clipboard-user', view: 'attendance' }, t0 - 3600000);
    notify(d, admin.id, { title: 'Two new applications', body: 'Two students are waiting to be activated.', icon: 'fa-user-plus', view: 'students' }, t0 - DAY);

    log(d, admin.id, 'Demo school created: ' + d.school.name, 'fa-school', t0);
    return d;
  }

  /* Seeding finishes by storing the school and the password everyone signs in with. */
  function create(o) {
    var word = o.password || 'paisley';
    return sha('pzdemo|' + word).then(function (hash) {
      wipe();
      var d = seed(o);
      d.auth = { hash: hash, word: word };
      save(d);
      ['admin', 'tutor', 'student', 'parent'].forEach(function (p) { setSession(p, d.featured[p]); });
      return d;
    });
  }

  /* ---------------------------------------------------------
     Sign-in (per portal, so several portals can be open side by side)
  --------------------------------------------------------- */
  function sessions() { try { return JSON.parse(localStorage.getItem(SESS) || '{}'); } catch (e) { return {}; } }
  function setSession(portal, id) { var s = sessions(); if (id) s[portal] = id; else delete s[portal]; localStorage.setItem(SESS, JSON.stringify(s)); }
  function me(portal) { var d = get(), id = sessions()[portal]; var p = d && id && d.people[id]; return p && p.role === portal && p.status === 'Active' ? p : null; }
  function login(portal, email, password) {
    var d = get();
    if (!d) return Promise.reject(new Error('This demo has ended.'));
    var e = String(email || '').trim().toLowerCase();
    var p = Object.keys(d.people).map(function (k) { return d.people[k]; }).filter(function (x) { return x.email === e; })[0];
    return sha('pzdemo|' + password).then(function (h) {
      if (!p || h !== d.auth.hash) throw new Error('That email or password is not right.');
      if (p.role !== portal) throw new Error('That account belongs to the ' + p.role + ' portal.');
      if (p.status !== 'Active') throw new Error('This account is waiting for the school to activate it.');
      setSession(portal, p.id);
      return p;
    });
  }
  /* The admin's Portals switcher: open any portal as anyone, without the password. */
  function openAs(portal, id) {
    if (!me('admin')) return false;
    var d = get(), p = d.people[id || d.featured[portal]];
    if (!p || p.role !== portal || p.status !== 'Active') return false;
    setSession(portal, p.id);
    return true;
  }
  /* One tap from the sign-in page: it is a demo, and the password is printed on the page anyway. */
  function quick(portal, id) { var p = person(id); if (!p || p.role !== portal || p.status !== 'Active') return false; setSession(portal, id); return true; }
  function logout(portal) { setSession(portal, null); }

  /* ---------------------------------------------------------
     Reading
  --------------------------------------------------------- */
  function list(role, all) { var d = get(); return Object.keys(d.people).map(function (k) { return d.people[k]; }).filter(function (p) { return p.role === role && (all || p.status === 'Active'); }).sort(function (a, b) { return a.name.localeCompare(b.name); }); }
  function person(id) { return get().people[id] || null; }
  function cls(id) { return get().classes[id] || null; }
  function classes() { var d = get(); return Object.keys(d.classes).map(function (k) { return d.classes[k]; }).sort(function (a, b) { return a.year - b.year || a.subjectName.localeCompare(b.subjectName); }); }
  function yearLabel(y) { return curriculum().yearLabel(y); }
  function classLabel(c) { return c.subjectName + ' · ' + yearLabel(c.year); }
  function tutorClasses(tid) { return classes().filter(function (c) { return c.tutorId === tid; }); }
  function studentClasses(sid) { var s = person(sid); return classes().filter(function (c) { return c.year === s.year; }); }
  function roster(cid) { var d = get(), c = d.classes[cid]; return d.years[c.year].roster.map(function (id) { return d.people[id]; }).filter(Boolean); }
  function canSee(w, sid) { return !w.to || w.to.indexOf(sid) !== -1; }
  function workIn(cid, kind) { var d = get(); return Object.keys(d.work).map(function (k) { return d.work[k]; }).filter(function (w) { return w.classId === cid && (!kind || w.kind === kind); }).sort(function (a, b) { return b.setAt - a.setAt; }); }
  function studentWork(sid, kind) {
    var d = get(), s = d.people[sid];
    return Object.keys(d.work).map(function (k) { return d.work[k]; })
      .filter(function (w) { return d.classes[w.classId].year === s.year && canSee(w, sid) && (!kind || w.kind === kind); })
      .sort(function (a, b) { return b.setAt - a.setAt; });
  }
  function sub(wid, sid) { return get().subs[wid + '|' + sid] || null; }
  function isMarked(w, s) { return !!s && s.status === 'graded' && (w.kind !== 'exam' || !!s.released); }
  function pct(w, s) { return s && s.mark != null ? Math.round(100 * s.mark / w.outOf) : null; }
  function grade(p) { return p == null ? '' : curriculum().grade(p); }
  /* What a student sees on a piece of work. */
  function statusOf(w, s) {
    var t = Date.now();
    if (isMarked(w, s)) return { k: 'marked', label: 'Marked', tone: 'good' };
    if (s && s.status === 'graded') return { k: 'held', label: 'Marked, results soon', tone: 'neutral' };
    if (s) return { k: 'submitted', label: s.late ? 'Handed in late' : 'Handed in', tone: 'neutral' };
    if (w.kind === 'exam' && w.dueAt > t) return { k: 'upcoming', label: 'Exam day ' + new Date(w.dueAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }), tone: 'activity' };
    if (w.dueAt < t) return { k: 'missing', label: 'Not handed in', tone: 'bad' };
    return { k: 'todo', label: 'To do', tone: 'warn' };
  }
  function toMark(w) { var d = get(); return roster(w.classId).filter(function (s) { var x = d.subs[w.id + '|' + s.id]; return x && x.status === 'submitted'; }).length; }

  /* Guardian Diary state of one piece of work for one parent and child. */
  function dkey(pid, sid, wid, stage) { return pid + '|' + sid + '|' + wid + '|' + stage; }
  function diaryOf(pid, sid, w) {
    var d = get(), s = d.subs[w.id + '|' + sid];
    var posted = d.diary[dkey(pid, sid, w.id, 'posted')] || null, marked = d.diary[dkey(pid, sid, w.id, 'marked')] || null;
    var m = isMarked(w, s), mAt = m ? (s.releasedAt || s.gradedAt) : 0, t = Date.now();
    var needPosted = !posted && t - w.setAt <= PENDING_DAYS * DAY;
    var needMarked = m && !marked && t - mAt <= PENDING_DAYS * DAY;
    var latest = m ? marked : posted;
    return { posted: posted, marked: marked, isMarked: m, markedAt: mAt, sub: s, needPosted: needPosted, needMarked: needMarked, pending: needPosted || needMarked, seen: !!latest, comment: (marked && marked.comment) || (posted && posted.comment) || '' };
  }
  function pendingFor(pid, sid) { return studentWork(sid).filter(function (w) { return diaryOf(pid, sid, w).pending; }); }

  function attendanceOf(sid, days) {
    var d = get(), s = d.people[sid], idx = d.years[s.year].roster.indexOf(sid), since = days ? dateKey(Date.now() - days * DAY) : '';
    var out = { P: 0, L: 0, A: 0, rows: [] };
    Object.keys(d.regs).forEach(function (k) {
      var r = d.regs[k];
      if (r.year !== s.year || r.status !== 'submitted' || r.date < since) return;
      var m = r.marks.charAt(idx);
      if (!m || m === '-') return;
      out[m]++;
      out.rows.push({ date: r.date, p: r.p, classId: r.classId, st: m });
    });
    var total = out.P + out.L + out.A;
    out.total = total;
    out.rate = total ? Math.round(100 * (out.P + out.L) / total) : null;
    out.rows.sort(function (a, b) { return b.date.localeCompare(a.date) || b.p - a.p; });
    return out;
  }
  function registersOn(dateK) { var d = get(); return Object.keys(d.regs).map(function (k) { return d.regs[k]; }).filter(function (r) { return r.date === dateK; }); }
  function lessonsOn(dayT, filter) {
    var d = get(), wd = new Date(dayT).getDay(), out = [];
    Object.keys(d.tt).forEach(function (k) {
      var s = d.tt[k];
      if (s.day !== wd) return;
      var c = d.classes[s.classId];
      if (filter && !filter(c, s)) return;
      var rid = 'r_' + dateKey(dayT) + '_' + s.year + '_' + s.p;
      out.push({ slot: s, cls: c, start: atTime(dayT, PERIODS[s.p][0]), end: atTime(dayT, PERIODS[s.p][1]), rid: rid, reg: d.regs[rid] || null });
    });
    return out.sort(function (a, b) { return a.start - b.start || a.slot.year - b.slot.year; });
  }
  function notes(uid) { return get().notes.filter(function (n) { return n.to === uid; }).sort(function (a, b) { return b.at - a.at; }); }
  function threadsFor(pid) { var d = get(); return Object.keys(d.threads).map(function (k) { return d.threads[k]; }).filter(function (t) { return !pid || t.parentId === pid; }).sort(function (a, b) { return b.msgs[b.msgs.length - 1].at - a.msgs[a.msgs.length - 1].at; }); }
  function unreadThread(t, reader) { var last = t.msgs[t.msgs.length - 1]; var mine = reader === 'admin' ? get().people[last.from].role === 'admin' : last.from === reader; return !mine && !((t.readBy[reader] || 0) >= last.at); }
  function noticesFor(aud) { return get().notices.filter(function (n) { return n.to.indexOf(aud) !== -1; }).sort(function (a, b) { return b.at - a.at; }); }

  /* ---------------------------------------------------------
     Writing (each one notifies the people the real system tells)
  --------------------------------------------------------- */
  function notify(d, to, n, at) { d.notes.push({ id: nid(d, 'b'), to: to, title: n.title, body: n.body, icon: n.icon || 'fa-bell', view: n.view || '', at: at || Date.now(), read: false }); if (d.notes.length > 600) d.notes.splice(0, d.notes.length - 600); }
  function log(d, who, text, icon, at) { d.log.unshift({ at: at || Date.now(), who: who, text: text, icon: icon || 'fa-circle-info' }); if (d.log.length > 150) d.log.length = 150; }
  function admins(d) { return Object.keys(d.people).filter(function (k) { return d.people[k].role === 'admin'; }); }

  function postWork(by, o) {
    return change(function (d) {
      var c = d.classes[o.classId], kind = o.kind;
      var papers = (o.papers || []).filter(Boolean).map(function (n) { n = String(n).trim(); return { name: /\.pdf$/i.test(n) ? n : n + '.pdf' }; });
      var w = { id: nid(d, 'w'), classId: o.classId, kind: kind, title: String(o.title).trim(), topic: o.topic || String(o.title).replace(/^.*?:\s*/, ''), brief: o.brief || '', setAt: Date.now(), dueAt: o.dueAt, by: by, papers: papers, outOf: +o.outOf || (kind === 'exam' ? 100 : kind === 'homework' ? 20 : 10), to: o.to && o.to.length ? o.to : null };
      d.work[w.id] = w;
      var subj = c.subjectName, who = d.years[c.year].roster.filter(function (sid) { return canSee(w, sid); });
      who.forEach(function (sid) {
        var s = d.people[sid];
        if (kind === 'exam') notify(d, sid, { title: 'Exam released: ' + subj, body: w.title + '. Your papers have gone to your parent; check with them before ' + new Date(w.dueAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) + '.', icon: 'fa-file-signature', view: 'exams' });
        else notify(d, sid, { title: 'New ' + kind + ': ' + subj, body: w.title + (kind === 'homework' ? ', due ' + new Date(w.dueAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : ''), icon: kind === 'homework' ? 'fa-book' : 'fa-chalkboard', view: 'work' });
        (s.parents || []).forEach(function (pid) {
          notify(d, pid, kind === 'exam'
            ? { title: 'Exam papers for ' + s.first, body: subj + ': ' + w.title + '. ' + papers.length + ' paper' + (papers.length === 1 ? '' : 's') + ' to download and give to ' + s.first + ' on the exam day.', icon: 'fa-file-arrow-down', view: 'exams' }
            : { title: 'New in the Guardian Diary', body: subj + ': ' + w.title + ' for ' + s.first + '. Open it and mark it as seen.', icon: 'fa-book-open-reader', view: 'diary' });
        });
      });
      if (kind === 'exam' && c.tutorId !== by) notify(d, c.tutorId, { title: 'Get ready to mark: ' + subj, body: w.title + ' goes to ' + who.length + ' students in ' + yearLabel(c.year) + '. Hand-ins will reach your marking queue.', icon: 'fa-pen-to-square', view: 'marking' });
      if (by !== c.tutorId && kind !== 'exam') notify(d, c.tutorId, { title: 'Work posted to your class', body: w.title + ' (' + subj + ', ' + yearLabel(c.year) + ').', icon: 'fa-chalkboard', view: 'classes' });
      log(d, by, 'Posted ' + kind + ' "' + w.title + '" to ' + subj + ' ' + yearLabel(c.year) + (w.to ? ' (' + w.to.length + ' students)' : ''), kind === 'exam' ? 'fa-file-signature' : 'fa-paper-plane');
      return w;
    });
  }
  function handIn(sid, wid, o) {
    return change(function (d) {
      var w = d.work[wid], c = d.classes[w.classId], s = d.people[sid], prev = d.subs[wid + '|' + sid];
      if (prev && prev.status === 'graded') return;
      d.subs[wid + '|' + sid] = { status: 'submitted', at: Date.now(), text: String(o.text || '').slice(0, 2000), file: o.file || '', late: Date.now() > w.dueAt };
      notify(d, c.tutorId, { title: 'Hand-in to mark', body: s.name + ' handed in ' + w.title + ' (' + c.subjectName + ').', icon: 'fa-inbox', view: 'marking' });
      log(d, sid, s.name + ' handed in "' + w.title + '"', 'fa-inbox');
    });
  }
  function gradeWork(tid, wid, sid, mark, feedback) {
    return change(function (d) {
      var w = d.work[wid], s = d.people[sid], c = d.classes[w.classId], x = d.subs[wid + '|' + sid] || { status: 'submitted', at: Date.now(), text: '', file: '' };
      x.status = 'graded'; x.mark = Math.max(0, Math.min(w.outOf, Math.round(+mark))); x.feedback = String(feedback || '').slice(0, 1000); x.gradedAt = Date.now(); x.gradedBy = tid;
      if (w.kind === 'exam') { x.released = false; delete x.releasedAt; }
      d.subs[wid + '|' + sid] = x;
      if (w.kind !== 'exam') {
        notify(d, sid, { title: 'Marked: ' + c.subjectName, body: w.title + ': ' + x.mark + '/' + w.outOf + '.', icon: 'fa-circle-check', view: 'work' });
        (s.parents || []).forEach(function (pid) { notify(d, pid, { title: s.first + '\'s work was marked', body: c.subjectName + ': ' + w.title + ', ' + x.mark + '/' + w.outOf + '. See it in the Guardian Diary.', icon: 'fa-circle-check', view: 'diary' }); });
      }
      log(d, tid, 'Marked ' + s.name + '\'s "' + w.title + '": ' + x.mark + '/' + w.outOf, 'fa-pen-to-square');
    });
  }
  function releaseExam(by, wid) {
    return change(function (d) {
      var w = d.work[wid], c = d.classes[w.classId], n = 0;
      d.years[c.year].roster.forEach(function (sid) {
        var x = d.subs[wid + '|' + sid];
        if (!x || x.status !== 'graded' || x.released) return;
        x.released = true; x.releasedAt = Date.now(); n++;
        var s = d.people[sid];
        notify(d, sid, { title: 'Exam results: ' + c.subjectName, body: w.title + ': ' + x.mark + '/' + w.outOf + ' (' + grade(Math.round(100 * x.mark / w.outOf)) + ').', icon: 'fa-chart-column', view: 'results' });
        (s.parents || []).forEach(function (pid) { notify(d, pid, { title: s.first + '\'s exam results', body: c.subjectName + ': ' + w.title + ', ' + x.mark + '/' + w.outOf + '.', icon: 'fa-chart-column', view: 'results' }); });
      });
      w.hold = false;
      log(d, by, 'Released ' + n + ' results for "' + w.title + '" (' + c.subjectName + ' ' + yearLabel(c.year) + ')', 'fa-bullhorn');
      return n;
    });
  }
  function markSeen(pid, sid, wid, via) {
    return change(function (d) {
      var w = d.work[wid], st = diaryOf(pid, sid, w), t = Date.now();
      if (!st.posted) d.diary[dkey(pid, sid, wid, 'posted')] = { pid: pid, sid: sid, wid: wid, stage: 'posted', at: t, via: via || 'button', comment: '' };
      if (st.isMarked && !st.marked) d.diary[dkey(pid, sid, wid, 'marked')] = { pid: pid, sid: sid, wid: wid, stage: 'marked', at: t, via: via || 'button', comment: '' };
    });
  }
  function markAllSeen(pid, sid, wids) { return change(function (d) {
    var t = Date.now();
    wids.forEach(function (wid) {
      var w = d.work[wid], st = diaryOf(pid, sid, w);
      if (!st.posted) d.diary[dkey(pid, sid, wid, 'posted')] = { pid: pid, sid: sid, wid: wid, stage: 'posted', at: t, via: 'all', comment: '' };
      if (st.isMarked && !st.marked) d.diary[dkey(pid, sid, wid, 'marked')] = { pid: pid, sid: sid, wid: wid, stage: 'marked', at: t, via: 'all', comment: '' };
    });
    return wids.length;
  }); }
  function comment(pid, sid, wid, text) {
    text = String(text || '').trim().slice(0, 1000);
    if (!text) return;
    return change(function (d) {
      var w = d.work[wid], st = diaryOf(pid, sid, w), t = Date.now(), stage = st.isMarked ? 'marked' : 'posted', k = dkey(pid, sid, wid, stage);
      if (!st.posted) d.diary[dkey(pid, sid, wid, 'posted')] = { pid: pid, sid: sid, wid: wid, stage: 'posted', at: t, via: 'button', comment: '' };
      if (!d.diary[k]) d.diary[k] = { pid: pid, sid: sid, wid: wid, stage: stage, at: t, via: 'button', comment: '' };
      d.diary[k].comment = text; d.diary[k].commentAt = t;
      var c = d.classes[w.classId], par = d.people[pid], s = d.people[sid];
      var n = { title: 'Parent comment: ' + w.title, body: par.name + ' (parent of ' + s.first + '): "' + text.slice(0, 140) + '"', icon: 'fa-comment-dots', view: 'diary' };
      notify(d, c.tutorId, n);
      admins(d).forEach(function (a) { notify(d, a, n); });
      log(d, pid, par.name + ' commented on "' + w.title + '"', 'fa-comment-dots');
    });
  }
  function saveRegister(by, lesson, marks, submit) {
    return change(function (d) {
      var r = d.regs[lesson.rid] || { id: lesson.rid, date: dateKey(lesson.start), day: lesson.slot.day, p: lesson.slot.p, year: lesson.slot.year, classId: lesson.cls.id, marks: '', status: 'open' };
      r.marks = marks; r.by = by; r.at = Date.now();
      if (submit) {
        r.status = 'submitted';
        var c = d.classes[r.classId];
        d.years[r.year].roster.forEach(function (sid, i) {
          if (marks.charAt(i) !== 'A') return;
          var s = d.people[sid];
          (s.parents || []).forEach(function (pid) { notify(d, pid, { title: s.first + ' was absent', body: s.first + ' was marked absent from ' + c.subjectName + ' (' + PERIODS[r.p][0] + ') today.', icon: 'fa-user-xmark', view: 'attendance' }); });
        });
        var a = (marks.match(/A/g) || []).length;
        log(d, by, 'Register submitted: ' + c.subjectName + ' ' + yearLabel(c.year) + ' (' + a + ' absent)', 'fa-clipboard-check');
      }
      d.regs[r.id] = r;
    });
  }
  function sendMessage(from, threadId, text, subject, studentId) {
    text = String(text || '').trim().slice(0, 2000);
    if (!text) return null;
    return change(function (d) {
      var t = threadId && d.threads[threadId], p = d.people[from], at = Date.now();
      if (!t) { t = { id: nid(d, 't'), parentId: from, studentId: studentId || (p.children || [])[0], subject: subject || 'Message', msgs: [], readBy: {} }; d.threads[t.id] = t; }
      t.msgs.push({ from: from, text: text, at: at });
      if (p.role === 'admin') { t.readBy.admin = at; notify(d, t.parentId, { title: 'Reply from ' + d.school.name, body: text.slice(0, 140), icon: 'fa-envelope', view: 'messages' }); }
      else { t.readBy[from] = at; admins(d).forEach(function (a) { notify(d, a, { title: 'Message from ' + p.name, body: t.subject + ': ' + text.slice(0, 120), icon: 'fa-envelope', view: 'messages' }); }); }
      return t.id;
    });
  }
  function readThread(reader, threadId) { return change(function (d) { var t = d.threads[threadId]; if (t) t.readBy[reader] = Date.now(); }); }
  function postNotice(by, o) {
    return change(function (d) {
      var n = { id: nid(d, 'n'), title: String(o.title).trim(), body: String(o.body || '').trim(), at: Date.now(), to: o.to, by: by, icon: 'fa-bullhorn' };
      d.notices.push(n);
      var roles = { students: 'student', parents: 'parent', tutors: 'tutor' };
      o.to.forEach(function (a) { Object.keys(d.people).forEach(function (k) { var p = d.people[k]; if (p.role === roles[a] && p.status === 'Active') notify(d, p.id, { title: n.title, body: n.body.slice(0, 140), icon: 'fa-bullhorn', view: 'notices' }); }); });
      log(d, by, 'Notice sent: "' + n.title + '" to ' + o.to.join(', '), 'fa-bullhorn');
    });
  }
  function activate(by, sid) {
    return change(function (d) {
      var s = d.people[sid];
      if (!s || s.status === 'Active') return;
      s.status = 'Active'; s.activatedAt = Date.now();
      (s.parents || []).forEach(function (pid) { d.people[pid].status = 'Active'; notify(d, pid, { title: 'Welcome to ' + d.school.name, body: s.first + '\'s account is active. Follow their work in the Guardian Diary.', icon: 'fa-door-open', view: 'overview' }); });
      if (d.years[s.year].roster.indexOf(sid) === -1) d.years[s.year].roster.push(sid);
      notify(d, sid, { title: 'Welcome to ' + d.school.name, body: 'Your account is active. Your classes and timetable are ready.', icon: 'fa-door-open', view: 'overview' });
      log(d, by, 'Activated ' + s.name + ' (' + yearLabel(s.year) + ')', 'fa-user-check');
    });
  }
  function addStudent(by, o) {
    return change(function (d) {
      var parts = String(o.name).trim().split(/\s+/), first = parts[0], last = parts.slice(1).join(' ') || 'Student';
      var mk = function (f, l) { var base = (f + '.' + l).toLowerCase().replace(/[^a-z.]/g, ''), e = base + '@' + d.slug + '.demo', n = 2, taken = function (x) { return Object.keys(d.people).some(function (k) { return d.people[k].email === x; }); }; while (taken(e)) e = base + (n++) + '@' + d.slug + '.demo'; return e; };
      var pName = String(o.parent || '').trim() || ('Parent ' + last);
      var pw = pName.split(/\s+/).filter(function (x) { return !/^(mr|mrs|ms|dr)\.?$/i.test(x); });
      var par = { id: nid(d, 'p'), role: 'parent', name: pName, first: pw[0] || 'Parent', children: [], email: mk(pw[0] || 'parent', pw.length > 1 ? pw[pw.length - 1] : last), engage: 0.6, status: 'Active', joinedAt: Date.now() };
      var s = { id: nid(d, 's'), role: 'student', name: first + ' ' + last, first: first, year: +o.year, parents: [par.id], ability: 0.6, rel: 0.95, email: mk(first, last), status: 'Active', joinedAt: Date.now(), activatedAt: Date.now() };
      par.children.push(s.id);
      d.people[par.id] = par; d.people[s.id] = s;
      d.years[s.year].roster.push(s.id);
      log(d, by, 'Added ' + s.name + ' to ' + yearLabel(s.year) + ' with parent ' + par.name, 'fa-user-plus');
      return s;
    });
  }
  function readNotes(uid) { return change(function (d) { d.notes.forEach(function (n) { if (n.to === uid) n.read = true; }); }); }

  return {
    DAY: DAY, PENDING_DAYS: PENDING_DAYS, PERIODS: PERIODS, CURRICULA: CURRICULA, LIFE: LIFE,
    get: get, load: load, change: change, onChange: onChange, guard: guard, watch: watch, wipe: wipe, ended: ended, timeLeft: timeLeft,
    create: create, login: login, quick: quick, logout: logout, me: me, openAs: openAs, sessions: sessions,
    curriculum: curriculum, yearLabel: yearLabel, classLabel: classLabel, list: list, person: person, cls: cls, classes: classes,
    tutorClasses: tutorClasses, studentClasses: studentClasses, roster: roster, workIn: workIn, studentWork: studentWork, sub: sub,
    isMarked: isMarked, pct: pct, grade: grade, statusOf: statusOf, toMark: toMark, diaryOf: diaryOf, pendingFor: pendingFor,
    attendanceOf: attendanceOf, registersOn: registersOn, lessonsOn: lessonsOn, schoolDay: schoolDay, dateKey: dateKey, weekdaysBack: weekdaysBack,
    notes: notes, threadsFor: threadsFor, unreadThread: unreadThread, noticesFor: noticesFor, canSee: canSee,
    postWork: postWork, handIn: handIn, gradeWork: gradeWork, releaseExam: releaseExam, markSeen: markSeen, markAllSeen: markAllSeen,
    comment: comment, saveRegister: saveRegister, sendMessage: sendMessage, readThread: readThread, postNotice: postNotice,
    activate: activate, addStudent: addStudent, readNotes: readNotes,
    _internals: { seed: seed, rng: rng, slugOf: slugOf, hashStr: hashStr, weekdaysBack: weekdaysBack, notify: notify, log: log }
  };
})();
