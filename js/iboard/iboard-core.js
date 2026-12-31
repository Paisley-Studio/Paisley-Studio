/* Paisley iBoard: the parts with no page in them, so they can be tested with node.
   Who may use iBoard, for which subjects and Years, and the ink on a page.

   iboardSettings/access = {
     tutorsOn: bool,                      master switch for every tutor
     subjects: { [subjectId]: { on, tutors, years: [] } },   years empty = every Year
     blocked:  { [tutorUid]: true }       tutors switched off one by one
     lessonPlans: { on, off: { [tutorUid]: true } }          see iboard-plan-core.js
   }
   firestore.rules (ibTutorOk) decides the same things: keep them in step. */
var IBoardCore = (function () {
  'use strict';
  /* In iBoard until the desk says otherwise. Tutors get nothing until it is switched on. */
  var START_ON = ['mathematics', 'further-mathematics', 'science', 'physics', 'chemistry', 'biology'];
  var ICONS = {
    mathematics: 'fa-square-root-variable', 'further-mathematics': 'fa-infinity', science: 'fa-microscope', physics: 'fa-atom',
    chemistry: 'fa-flask', biology: 'fa-dna', computing: 'fa-computer', 'computer-science': 'fa-microchip', geography: 'fa-earth-africa',
    history: 'fa-landmark', english: 'fa-feather', economics: 'fa-chart-line', accounting: 'fa-calculator', 'business-studies': 'fa-briefcase',
    'integrated-science': 'fa-microscope', 'science-tech': 'fa-microscope', agriculture: 'fa-seedling', 'agri-nutrition': 'fa-seedling'
  };
  var W = 1600, H = 900, MAX_NUMBERS = 140000;

  function bare(id) { return String(id || '').replace(/^cbc-/, ''); }
  function icon(id) { return ICONS[bare(id)] || 'fa-book'; }
  function gridFor(id) { return /math|physics|science|chemistry/.test(id) ? 'grid' : 'plain'; }

  function allSubjects() { return LMZ_SUBJECTS.filter(function (s) { return !/^tech-/.test(s.id); }); }
  function conf(settings, id) { return ((settings && settings.subjects) || {})[id] || {}; }
  function subjectOn(settings, id) { var c = conf(settings, id); return typeof c.on === 'boolean' ? c.on : START_ON.indexOf(id) !== -1; }
  function tutorsOn(settings, id) { return !!(settings && settings.tutorsOn) && subjectOn(settings, id) && conf(settings, id).tutors === true; }
  function yearOn(settings, id, year) { var y = conf(settings, id).years || []; return !y.length || y.indexOf(Number(year)) !== -1; }

  /* Every Key Stage + Year a subject is taught in: [{ subjectId, keyStage, year }] */
  function yearsOf(id) {
    var out = [];
    lmzTeachingKeyStages().forEach(function (ks) {
      if (!lmzSubjectsForKeyStage(ks).some(function (s) { return s.id === id; })) return;
      lmzYearsForKeyStage(ks).forEach(function (y) { out.push({ subjectId: id, keyStage: ks, year: y }); });
    });
    return out;
  }
  function word(ks) { return lmzIsCbcBand(ks) ? 'Grade' : 'Year'; }
  function classLabel(c) { return word(c.keyStage) + ' ' + c.year + (lmzIsCbcBand(c.keyStage) || !c.board || c.board === LMZ_DEFAULT_BOARD ? '' : ', ' + lmzBoardLabel(c.board)); }

  /* Classes the desk can make boards for: [{ subjectId, keyStage, year, boards: [] }] */
  function deskClasses(settings) {
    var out = [];
    allSubjects().forEach(function (s) {
      if (!subjectOn(settings, s.id)) return;
      yearsOf(s.id).forEach(function (c) {
        if (yearOn(settings, s.id, c.year)) out.push(Object.assign(c, { boards: lmzIsCbcBand(c.keyStage) ? [LMZ_DEFAULT_BOARD] : LMZ_BOARDS.map(function (b) { return b.id; }) }));
      });
    });
    return out;
  }
  /* What one tutor gets: { ok, why, classes }. `why` is written for the desk. */
  function tutorAccess(settings, tutor) {
    var teach = lmzTutorTeaching(tutor), classes = [];
    if (tutor && tutor.status === 'Suspended') return { ok: false, why: 'Account suspended', classes: [] };
    if (!settings || !settings.tutorsOn) return { ok: false, why: 'iBoard is off for all tutors', classes: [] };
    if ((settings.blocked || {})[tutor.id]) return { ok: false, why: 'Switched off for this tutor', classes: [] };
    teach.forEach(function (e) {
      if (!tutorsOn(settings, e.subjectId)) return;
      (e.years.length ? e.years : lmzYearsForKeyStage(e.keyStage)).forEach(function (y) {
        if (yearOn(settings, e.subjectId, y)) classes.push({ subjectId: e.subjectId, keyStage: e.keyStage, year: y, boards: lmzIsCbcBand(e.keyStage) ? [LMZ_DEFAULT_BOARD] : e.boards.slice() });
      });
    });
    return classes.length ? { ok: true, why: '', classes: classes } : { ok: false, why: teach.length ? 'None of their subjects are open to tutors' : 'No subjects assigned', classes: [] };
  }
  /* The Years of one subject across its Key Stages: "Years 3-9, 12" */
  function yearsText(classes) {
    var ys = classes.map(function (c) { return c.year; }).sort(function (a, b) { return a - b; }), runs = [];
    ys.forEach(function (y) { var last = runs[runs.length - 1]; if (last && y === last[1] + 1) last[1] = y; else runs.push([y, y]); });
    return word(classes[0].keyStage) + (ys.length > 1 ? 's ' : ' ') + runs.map(function (r) { return r[0] === r[1] ? r[0] : r[0] + '\u2013' + r[1]; }).join(', ');
  }
  /* "Mathematics Years 9-11; Physics Year 10" */
  function classesText(classes) {
    var by = {}, order = [];
    classes.forEach(function (c) { var k = c.subjectId + '|' + c.keyStage; if (!by[k]) { by[k] = { c: c, y: [] }; order.push(k); } by[k].y.push(c.year); });
    return order.map(function (k) { return lmzSubjectLabel(by[k].c.subjectId) + ' ' + lmzYearsLabel(by[k].c.keyStage, by[k].y); }).join('; ');
  }

  /* ---------- ink: [{ c: colour, w: width, h: 1 if highlighter, p: [x, y, x, y…] }] on a 1600 x 900 page ----------
     An entry with a kind `k` is a maths figure instead: see iboard-maths.js. */
  var M = IBoardMaths;
  function numbers(strokes) { return strokes.reduce(function (n, s) { return n + (s.p ? s.p.length : 40); }, 0); }
  function full(strokes) { return numbers(strokes) > MAX_NUMBERS; }
  /* Drops points that add nothing: closer than 2 units to the last one kept. The end point always stays. */
  function tidy(p) {
    var out = [Math.round(p[0]), Math.round(p[1])];
    for (var i = 2; i < p.length; i += 2) {
      var dx = p[i] - out[out.length - 2], dy = p[i + 1] - out[out.length - 1];
      if (dx * dx + dy * dy >= 4 || (i === p.length - 2 && (dx || dy))) out.push(Math.round(p[i]), Math.round(p[i + 1]));
    }
    return out;
  }
  function hits(stroke, x, y, r) {
    if (stroke.k) return /^(text|table|grid|sci)$/.test(stroke.k) ? M.hits(stroke, x, y, 0) : M.outline(stroke).some(function (p) { return hits({ p: p, w: stroke.w }, x, y, r); });
    var p = stroke.p, reach = r + stroke.w / 2; reach *= reach;
    for (var i = 0; i < p.length; i += 2) {
      var ax = p[i], ay = p[i + 1], last = i + 2 >= p.length, bx = last ? ax : p[i + 2], by = last ? ay : p[i + 3];
      var vx = bx - ax, vy = by - ay, len = vx * vx + vy * vy, t = len ? Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / len)) : 0;
      var dx = ax + t * vx - x, dy = ay + t * vy - y;
      if (dx * dx + dy * dy <= reach) return true;
    }
    return false;
  }
  /* Saved ink comes from the database, so only well-formed strokes get through. */
  function readInk(json) {
    try {
      return JSON.parse(json || '[]').filter(function (s) {
        return s && /^#[0-9a-f]{6}$/i.test(s.c) && s.w > 0 && s.w <= 60 && (s.k ? M.valid(s) : Array.isArray(s.p) && s.p.length >= 2 && s.p.length % 2 === 0 && s.p.every(function (n) { return typeof n === 'number' && isFinite(n); }));
      });
    } catch (e) { return []; }
  }

  return { W: W, H: H, START_ON: START_ON, icon: icon, gridFor: gridFor, allSubjects: allSubjects, conf: conf, subjectOn: subjectOn, tutorsOn: tutorsOn, yearOn: yearOn, yearsOf: yearsOf,
    word: word, classLabel: classLabel, deskClasses: deskClasses, tutorAccess: tutorAccess, classesText: classesText, yearsText: yearsText, full: full, tidy: tidy, hits: hits, readInk: readInk };
})();
if (typeof module !== 'undefined') module.exports = IBoardCore;
