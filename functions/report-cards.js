/* =========================================================
   Exam report cards (Exam Management > Report cards, in the admin and tutor portals)
   -----------------------------------------------------------
   One report period (a "cycle") per exam series: the Studio Desk generates it, tutors
   write their comments and sign, the Principal adds remarks, signs and stamps, then the
   desk releases every finished card at once. Students and parents get a bell and an
   email with the PDF, and the card stays in their Exams tab.

   reportCycles/{cycleId}                         admin + tutors read; functions write
     title, term, academicYear, examType ('Midterm' | 'End of Term' | 'all'),
     from / to 'YYYY-MM-DD' (exam dates counted, Nairobi), keyStages [ks] ([] = all),
     years [n] ([] = all), board ('' = all), scale 'letters' | 'numbers', tutorDeadline,
     nextTermBegins, principalName, principalTitle, status 'open' | 'released' | 'closed',
     counts { students, subjects, submitted, ready, released }, generatedAt/By, releasedAt

   reportCards/{cycleId}__{studentId}             rules: admin, the card's tutors (tutorIds),
     the student and linked parents once released == true; functions write
     cycleId, cycleTitle, term, academicYear, studentId, studentName, studentType,
     keyStage, year, tutorIds [uid], subjectKeys [key], released, status
       'tutors' (waiting for tutors) | 'principal' (all subjects in) | 'ready' (signed and
       stamped) | 'released',
     subjects { key: { subjectId, subjectName, board, cid, tutorId, tutorName,
       exams [{ eid, title, examType, score, max, pct }], score, max, pct, grade,
       markState 'marked' | 'ungraded' | 'none', absent, comment, hasCommentInk, hasSignature,
       state 'pending' | 'draft' | 'submitted', submittedAt, submittedBy, submittedByName, deskFilled } },
     principal { remarks, signed, stamped, stampDate, signedAt, name, title },
     overall { pct, grade, subjects }, counts { subjects, submitted }, releasedAt
   reportCards/{id}/ink/{subjectKey | 'principal'}  { commentInk, signature } PNG data URLs
     kept apart so lists stay light.
   reportSignatures/{uid}                         a person's saved signature (owner reads)
   reportCardDeliveries/{id}                      functions only: one row per student/parent
     per released card; a row is 'sent' only once its email went out; failures retry
     with backoff from examReportCardSweep. Bells go through bellOnce and emails through
     sendEmail, so developer mode's freeze holds them (area "exams").

   Marks are automatic: the desk exams (classrooms/{cid}/exams) of the subject's class
   (subject, Key Stage, Year, board) dated inside the period and of the period's exam
   type, graded for the student (submissions/{studentId}: status 'Graded', a grade).
   Several papers add up (score / max). onExamGradedForReportCard keeps open cards in
   step when a tutor grades later; a submitted subject keeps the marks it was signed with.

   Nothing here is deleted: when a period is over the desk closes it and generates the
   next one. Ids are deterministic, so generating or syncing again never doubles a card.
========================================================= */
const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { onSchedule } = require("firebase-functions/v2/scheduler");
const { onDocumentWritten } = require("firebase-functions/v2/firestore");
const admin = require("firebase-admin");
const fs = require("fs");
const path = require("path");
const W = require("./work-shared");
const { templates } = require("./email-templates");

if (!admin.apps.length) admin.initializeApp();

const CYCLES = "reportCycles";
const CARDS = "reportCards";
const DELIV = "reportCardDeliveries";
const SIGS = "reportSignatures";
/* A period belongs to one programme: "school" (online + remote) or "selfled" (made in Admin > Self-Led Students). */
const STUDENT_TYPES = { school: ["online", "remote"], selfled: ["selfled"] };
function programmeOfCycle(c) { return c && c.programme === "selfled" ? "selfled" : "school"; }
const EXAM_TYPES = ["Midterm", "End of Term", "all"];
const MIN_COMMENT = 15;
const MAX_COMMENT = 1200;
const MAX_INK = 220 * 1024;          /* one PNG data URL */
const MAX_ATTEMPTS = 8;
const BACKOFF_MIN = [2, 10, 30, 60, 120, 240, 480, 720];
const LEASE_MS = 6 * 60 * 1000;
const DEFAULT_PRINCIPAL = "Sir Anthony Ngari";

let env = null;
function E() {
  return env || {
    db: admin.firestore(),
    now: () => Date.now(),
    bell: W.bellOnce,
    send: W.sendEmail,
    parentsOf: W.parentsOfStudent
  };
}
function _setEnv(e) { env = e; }
function db() { return E().db; }
function FV() { return admin.firestore.FieldValue; }
function ts(ms) { return admin.firestore.Timestamp.fromMillis(ms); }
function str(v, n) { return String(v == null ? "" : v).trim().slice(0, n || 200); }
function okDate(v) { return /^\d{4}-\d{2}-\d{2}$/.test(String(v || "")); }
function msOf(v) { const d = W.toDate(v); return d ? d.getTime() : 0; }
function cardId(cycleId, studentId) { return cycleId + "__" + studentId; }
function ksShort(ks) { const m = /Key Stage\s*(\d)/i.exec(String(ks || "")); return m ? "KS" + m[1] : String(ks || ""); }
const BOARD_LABEL = { cambridge: "Cambridge", edexcel: "Pearson Edexcel", oxford_aqa: "Oxford AQA" };

/* 'YYYY-MM-DD' at the start / end of that day in Nairobi (UTC+3, no daylight saving). */
function dayStartMs(d) { return Date.parse(d + "T00:00:00+03:00"); }
function dayEndMs(d) { return Date.parse(d + "T23:59:59.999+03:00"); }
function todayNairobi(ms) {
  return new Date((ms == null ? Date.now() : ms) + 3 * 3600000).toISOString().slice(0, 10);
}

/* ---------------------------------------------------------
   Grades
--------------------------------------------------------- */
const SCALES = {
  letters: [["A*", 90], ["A", 80], ["B", 70], ["C", 60], ["D", 50], ["E", 40], ["U", 0]],
  numbers: [["9", 90], ["8", 80], ["7", 70], ["6", 60], ["5", 50], ["4", 40], ["3", 30], ["2", 20], ["1", 10], ["U", 0]]
};
function gradeOf(pct, scale) {
  if (pct == null || !isFinite(pct)) return "";
  const s = SCALES[scale] || SCALES.letters;
  for (const [g, min] of s) if (pct >= min) return g;
  return s[s.length - 1][0];
}
function descriptorOf(pct) {
  if (pct == null || !isFinite(pct)) return "";
  if (pct >= 80) return "Excellent";
  if (pct >= 70) return "Very good";
  if (pct >= 60) return "Good";
  if (pct >= 50) return "Fair";
  return "Needs support";
}

/* ---------------------------------------------------------
   Cycle settings, cleaned
--------------------------------------------------------- */
function cleanCycle(x) {
  x = x || {};
  const examType = EXAM_TYPES.indexOf(x.examType) !== -1 ? x.examType : "all";
  const out = {
    title: str(x.title, 120),
    programme: programmeOfCycle(x),
    term: str(x.term, 60),
    academicYear: str(x.academicYear, 20),
    examType,
    from: okDate(x.from) ? x.from : "",
    to: okDate(x.to) ? x.to : "",
    keyStages: (Array.isArray(x.keyStages) ? x.keyStages : []).map((k) => str(k, 80)).filter(Boolean).slice(0, 10),
    years: (Array.isArray(x.years) ? x.years : []).map(Number).filter((n) => isFinite(n) && n > 0 && n < 30).slice(0, 20),
    board: x.board && BOARD_LABEL[x.board] ? x.board : "",
    scale: SCALES[x.scale] ? x.scale : "letters",
    tutorDeadline: okDate(x.tutorDeadline) ? x.tutorDeadline : "",
    nextTermBegins: okDate(x.nextTermBegins) ? x.nextTermBegins : "",
    principalName: str(x.principalName, 80) || DEFAULT_PRINCIPAL,
    principalTitle: str(x.principalTitle, 60) || "Principal"
  };
  return out;
}
function checkCycle(c) {
  if (!c.title) throw new HttpsError("invalid-argument", "Give the report period a title, for example \"End of Term 1 Report 2026\".");
  if (!c.from || !c.to) throw new HttpsError("invalid-argument", "Choose the first and last exam dates the report covers.");
  if (c.to < c.from) throw new HttpsError("invalid-argument", "The last exam date must be on or after the first.");
}

/* ---------------------------------------------------------
   Marks for one subject of one student
   exams: the class's exams in the period, each { id, data, subs: Map studentId -> submission }
--------------------------------------------------------- */
function examCounts(exam, cycle) {
  const e = exam || {};
  if (String(e.status || "") !== "Published") return false;
  if (cycle.examType !== "all" && String(e.examType || "") !== cycle.examType) return false;
  const at = msOf(e.examDate);
  if (!at) return false;
  return at >= dayStartMs(cycle.from) && at <= dayEndMs(cycle.to);
}
function studentInExam(student, exam) {
  const e = exam || {};
  if (Array.isArray(e.releasedTo) && e.releasedTo.indexOf(student.id) !== -1) return true;
  if (Array.isArray(e.recipients) && e.recipients.length && e.recipients.indexOf(student.id) === -1) return false;
  return W.examReaches(student, e) && W.studentMaySee(student, e);
}
function marksFor(student, exams, cycle) {
  const rows = [];
  let anyUngraded = false;
  (exams || []).forEach((ex) => {
    if (!examCounts(ex.data, cycle)) return;
    const sub = ex.subs && ex.subs.get(student.id);
    const mine = !!sub || studentInExam(student, ex.data);
    if (!mine) return;
    const g = sub && sub.status === "Graded" && sub.grade != null && sub.grade !== "" ? Number(sub.grade) : null;
    let max = sub ? Number(sub.maxScore) : NaN;
    if (g != null && isFinite(g)) {
      if (!isFinite(max) || max <= 0) max = g <= 100 ? 100 : g;
      rows.push({ eid: ex.id, title: str(ex.data.title, 120) || "Exam", examType: str(ex.data.examType, 30), score: g, max, pct: Math.round(Math.max(0, Math.min(100, (g / max) * 100)) * 10) / 10, at: msOf(ex.data.examDate) });
    } else {
      anyUngraded = true;
      rows.push({ eid: ex.id, title: str(ex.data.title, 120) || "Exam", examType: str(ex.data.examType, 30), score: null, max: null, pct: null, at: msOf(ex.data.examDate) });
    }
  });
  rows.sort((a, b) => a.at - b.at || a.title.localeCompare(b.title));
  const graded = rows.filter((r) => r.score != null);
  const score = graded.reduce((s, r) => s + r.score, 0);
  const max = graded.reduce((s, r) => s + r.max, 0);
  const pct = graded.length && max > 0 ? Math.round((score / max) * 1000) / 10 : null;
  return {
    exams: rows.map(({ at, ...r }) => r),
    score: graded.length ? Math.round(score * 100) / 100 : null,
    max: graded.length ? Math.round(max * 100) / 100 : null,
    pct,
    grade: pct == null ? "" : gradeOf(pct, cycle.scale),
    markState: !rows.length ? "none" : (anyUngraded ? "ungraded" : "marked")
  };
}

/* A score the tutor typed in for a subject that had no exam in the period. Exam marks always win:
   this is used only while the exams give markState "none". */
function manualMarks(sub, scale) {
  const s = sub || {};
  if (s.manualScore == null || s.manualMax == null) return null;
  const score = Number(s.manualScore), max = Number(s.manualMax);
  if (!isFinite(score) || !isFinite(max) || max <= 0 || score < 0) return null;
  const pct = Math.round(Math.max(0, Math.min(100, (score / max) * 100)) * 10) / 10;
  return { exams: [], score, max, pct, grade: gradeOf(pct, scale), markState: "manual" };
}
function cleanManual(m) {
  if (m == null) return null;
  const score = Number(m.score), max = m.max == null || m.max === "" ? 100 : Number(m.max);
  if (m.score === "" || !isFinite(score) || score < 0) throw new HttpsError("invalid-argument", "Type the score as a number, for example 72.");
  if (!isFinite(max) || max <= 0 || max > 10000) throw new HttpsError("invalid-argument", "\"Out of\" must be a number above 0, for example 100.");
  if (score > max) throw new HttpsError("invalid-argument", `The score cannot be more than ${max}.`);
  return { score: Math.round(score * 100) / 100, max: Math.round(max * 100) / 100 };
}

/* Overall: the mean of the subjects that have a mark (absent subjects do not count). */
function overallOf(subjects, scale) {
  const list = Object.values(subjects || {}).filter((s) => !s.absent && s.pct != null && isFinite(s.pct));
  if (!list.length) return { pct: null, grade: "", subjects: 0 };
  const pct = Math.round((list.reduce((a, s) => a + s.pct, 0) / list.length) * 10) / 10;
  return { pct, grade: gradeOf(pct, scale), subjects: list.length };
}

/* ---------------------------------------------------------
   Class standing: where a student sits among the others
   -----------------------------------------------------------
   Every subject and the overall mark are ranked among the cards of the same period, twice:
   in the student's Year group (same Key Stage and Year) and in the whole Key Stage. Ties
   share a place (1, 2, 2, 4). Absent subjects and subjects without a mark are not ranked.
   Families see only their own child's place and the group's average, highest and lowest
   marks, never another student's name. The result is stored on each card as `standing`
   (the student and parents can read only their own card), written by computeStandings at
   generate, sync, settings, release and on the desk's "Refresh positions". Shown unless
   the desk switches it off for the period (reportCycles.standingsHidden).
   js/results/report-cards.js has the same arithmetic for the admin's Performance tab.
--------------------------------------------------------- */
function r1(n) { return Math.round(n * 10) / 10; }
function statOf(values, mine) {
  if (mine == null || !isFinite(mine) || !values.length) return null;
  const m = r1(mine), vs = values.map(r1);
  return {
    position: 1 + vs.filter((v) => v > m).length,
    of: vs.length,
    mean: r1(vs.reduce((a, v) => a + v, 0) / vs.length),
    top: Math.max(...vs), low: Math.min(...vs)
  };
}
function yearKeyOf(c) { return c.year != null && isFinite(c.year) ? String(c.keyStage || "") + "|" + Number(c.year) : ""; }
function rankedSubject(s) { return !!s && !s.absent && s.pct != null && isFinite(s.pct); }
function standingsOf(cards, hidden) {
  const groups = { year: new Map(), ks: new Map() };
  const add = (kind, key, sub, pct) => {
    if (!key || pct == null || !isFinite(pct)) return;
    const g = groups[kind]; const k = key + "#" + sub;
    if (!g.has(k)) g.set(k, []);
    g.get(k).push(pct);
  };
  cards.forEach((c) => {
    const yk = yearKeyOf(c), kk = String(c.keyStage || "");
    const ov = overallOf(c.subjects || {}, "letters").pct;
    add("year", yk, "", ov); add("ks", kk, "", ov);
    Object.keys(c.subjects || {}).forEach((k) => {
      const s = c.subjects[k];
      if (!rankedSubject(s)) return;
      add("year", yk, k, s.pct); add("ks", kk, k, s.pct);
    });
  });
  const pick = (kind, key, sub, pct) => (key ? statOf(groups[kind].get(key + "#" + sub) || [], pct) : null);
  const out = new Map();
  cards.forEach((c) => {
    const yk = yearKeyOf(c), kk = String(c.keyStage || "");
    const ov = overallOf(c.subjects || {}, "letters").pct;
    const subjects = {};
    Object.keys(c.subjects || {}).forEach((k) => {
      const s = c.subjects[k];
      if (!rankedSubject(s)) return;
      subjects[k] = { year: pick("year", yk, k, s.pct), keyStage: pick("ks", kk, k, s.pct) };
    });
    out.set(c.id, {
      hidden: !!hidden,
      yearLabel: c.year != null ? "Year " + c.year : "",
      keyStageLabel: ksShort(c.keyStage) || "Key Stage",
      year: pick("year", yk, "", ov),
      keyStage: pick("ks", kk, "", ov),
      subjects
    });
  });
  return out;
}
/* Work out and store every card's standing in one period. Only cards whose standing
   changed are written, and only the standing field, so nothing else on a card moves. */
async function computeStandings(cycleId) {
  const cs = await db().collection(CYCLES).doc(cycleId).get();
  if (!cs.exists) return { cards: 0, written: 0 };
  const hidden = cs.data().standingsHidden === true;
  const snap = await db().collection(CARDS).where("cycleId", "==", cycleId).get();
  const cards = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  const all = standingsOf(cards, hidden);
  const writes = [];
  snap.docs.forEach((d) => {
    const next = all.get(d.id);
    const prev = d.data().standing || null;
    if (prev && canon({ ...prev, at: null }) === canon({ ...next, at: null })) return;
    writes.push([d.ref, next]);
  });
  for (let i = 0; i < writes.length; i += 400) {
    const b = db().batch();
    writes.slice(i, i + 400).forEach(([ref, st]) => b.update(ref, { standing: { ...st, at: FV().serverTimestamp() } }));
    await b.commit();
  }
  await db().collection(CYCLES).doc(cycleId).set({ standingsAt: FV().serverTimestamp() }, { merge: true });
  return { cards: cards.length, written: writes.length, hidden };
}
function canon(v) {
  if (Array.isArray(v)) return "[" + v.map(canon).join(",") + "]";
  if (v && typeof v === "object") return "{" + Object.keys(v).sort().map((k) => JSON.stringify(k) + ":" + canon(v[k])).join(",") + "}";
  return JSON.stringify(v === undefined ? null : v);
}
async function standingsSafe(cycleId) {
  try { return await computeStandings(cycleId); } catch (e) { console.warn("reportCards: standings", cycleId, e.message || e); return null; }
}
function ordinal(n) {
  const v = Number(n); if (!isFinite(v)) return "";
  const t = v % 100;
  if (t >= 11 && t <= 13) return v + "th";
  return v + ({ 1: "st", 2: "nd", 3: "rd" }[v % 10] || "th");
}
/* What a family is shown: the standing unless the desk switched it off. */
function shownStanding(card) {
  const st = card && card.standing;
  return st && !st.hidden ? st : null;
}

/* Subjects that leave a card:
   - "Did not sit": the tutor or desk ticks it and the subject is taken off the card
     (kept in reportCycles/{id}.dropped[studentId], so a sync does not bring it back);
     a paper graded later wins and puts it back.
   - GCSE students sit no school exams: only subjects with an exam that reaches them
     (one given to them by name) stay. A card with no subjects left is deleted. */
function hasExam(s) { return !!s && (s.markState === "marked" || s.markState === "ungraded"); }
function droppedOf(cycleRaw, studentId) {
  const d = cycleRaw && cycleRaw.dropped && cycleRaw.dropped[studentId];
  return new Set(Array.isArray(d) ? d : []);
}
/* A whole student the desk took off the period ("did not do the exams"): no card, and syncs
   never bring one back (reportCycles/{id}.excluded[studentId]) until the desk restores them. */
function excludedOf(cycleRaw, studentId) {
  return !!(cycleRaw && cycleRaw.excluded && cycleRaw.excluded[studentId]);
}
async function deleteCard(ref) {
  const ink = await ref.collection("ink").get();
  const b = db().batch();
  ink.docs.forEach((d) => b.delete(d.ref));
  b.delete(ref);
  await b.commit();
}

/* Where a card stands. */
function statusOf(card) {
  if (card.released) return "released";
  const subs = Object.values(card.subjects || {});
  const allIn = subs.length > 0 && subs.every((s) => s.state === "submitted");
  if (!allIn) return "tutors";
  const p = card.principal || {};
  return p.signed && p.stamped ? "ready" : "principal";
}
function countsOf(card) {
  const subs = Object.values(card.subjects || {});
  return { subjects: subs.length, submitted: subs.filter((s) => s.state === "submitted").length };
}
function tutorIdsOf(subjects) {
  return Array.from(new Set(Object.values(subjects || {}).map((s) => s.tutorId).filter(Boolean)));
}

/* Can this subject be submitted? Returns '' or the reason in words. */
function submitProblem(subject, studentName, input) {
  const s = subject || {};
  const absent = input && input.absent != null ? !!input.absent : !!s.absent;
  const comment = input && input.comment != null ? str(input.comment, MAX_COMMENT) : (s.comment || "");
  const hasInk = input && input.hasCommentInk != null ? !!input.hasCommentInk : !!s.hasCommentInk;
  const hasSig = input && input.hasSignature != null ? !!input.hasSignature : !!s.hasSignature;
  const first = String(studentName || "this student").split(" ")[0];
  if (s.markState === "ungraded" && !absent) return `${s.subjectName || "This subject"} has an exam that is not graded yet. Grade ${first}'s paper in the Exams panel first (it appears here by itself), or tick "Did not sit the exam".`;
  if (comment.length < MIN_COMMENT && !hasInk) return `Write your comment for ${first} (at least ${MIN_COMMENT} characters), or handwrite it.`;
  if (!hasSig) return "Sign the report card in the signature box.";
  return "";
}

function inkOk(v) {
  if (v == null || v === "") return true;
  return typeof v === "string" && /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(v) && v.length <= MAX_INK;
}

/* ---------------------------------------------------------
   Who is who
--------------------------------------------------------- */
async function whoIs(request) {
  if (!request.auth) throw new HttpsError("unauthenticated", "You must be signed in.");
  const uid = request.auth.uid;
  const [a, t] = await Promise.all([db().collection("admins").doc(uid).get(), db().collection("tutorAccounts").doc(uid).get()]);
  if (a.exists) return { uid, role: "admin", name: (a.data() || {}).name || "Studio Desk" };
  if (t.exists) {
    const d = t.data() || {};
    if (["suspended", "pending"].indexOf(String(d.status || "").toLowerCase()) !== -1) throw new HttpsError("permission-denied", "Your tutor account is not active.");
    return { uid, role: "tutor", name: d.name || "Tutor" };
  }
  throw new HttpsError("permission-denied", "Only the Studio Desk and tutors can work on report cards.");
}
function needAdmin(who) { if (who.role !== "admin") throw new HttpsError("permission-denied", "Only the Studio Desk can do this."); }

/* ---------------------------------------------------------
   Gathering students, classes, exams and tutors for a cycle
--------------------------------------------------------- */
function activeStudent(s, cycle) {
  const st = String(s.status || "").toLowerCase();
  if (st === "pending" || st === "suspended" || st === "inactive" || st === "archived") return false;
  return STUDENT_TYPES[programmeOfCycle(cycle)].indexOf(W.studentAudience(s)) !== -1 && s.studentType !== "tech";
}
function inScope(s, cycle) {
  if (!activeStudent(s, cycle)) return false;
  if (cycle.keyStages.length && cycle.keyStages.indexOf(s.keyStage) === -1) return false;
  if (cycle.years.length && (s.year == null || cycle.years.indexOf(Number(s.year)) === -1)) return false;
  return true;
}
function subjectKeysOf(student) {
  return Array.from(new Set((Array.isArray(student.subjects) ? student.subjects : []).map(W.subjectKey).filter(Boolean)));
}

async function studentsFor(cycle, onlyIds) {
  const out = [];
  if (onlyIds && onlyIds.length) {
    for (const id of onlyIds) {
      const d = await db().collection("students").doc(id).get();
      if (d.exists) { const s = { id: d.id, ...d.data() }; if (inScope(s, cycle)) out.push(s); }
    }
    return out;
  }
  const kss = cycle.keyStages.length ? cycle.keyStages : null;
  const snaps = kss ? await Promise.all(kss.map((k) => db().collection("students").where("keyStage", "==", k).get())) : [await db().collection("students").get()];
  const seen = new Set();
  snaps.forEach((snap) => snap.docs.forEach((d) => {
    if (seen.has(d.id)) return; seen.add(d.id);
    const s = { id: d.id, ...d.data() };
    /* GCSE students are looked at too, but keep only subjects with an exam given to them by name (buildCard). */
    if (inScope(s, cycle) && !/^CBC/i.test(String(s.keyStage || ""))) out.push(s);
  }));
  out.sort((a, b) => String(a.name || "").localeCompare(String(b.name || "")));
  return out;
}

/* Classes (by subject key | keyStage | year | board) with their exams in the period. */
function classKey(subjectKey, keyStage, year, board) { return [subjectKey, keyStage, year == null ? "" : Number(year), board].join("|"); }
async function classesFor(students, cycle) {
  const kss = Array.from(new Set(students.map((s) => s.keyStage).filter(Boolean)));
  const map = new Map();
  for (const ks of kss) {
    const snap = await db().collection("classrooms").where("keyStage", "==", ks).get();
    snap.docs.forEach((d) => {
      const c = { id: d.id, ...d.data() };
      const k = classKey(W.subjectKey(c.subjectId), c.keyStage, c.year, W.boardOf(c));
      if (!map.has(k)) map.set(k, []);
      map.get(k).push(c);
    });
  }
  return map;
}
const examCache = new Map();
async function examsOfClass(cid, cycle) {
  const key = cid + "|" + cycle.from + "|" + cycle.to;
  if (examCache.has(key)) return examCache.get(key);
  const p = (async () => {
    const snap = await db().collection("classrooms").doc(cid).collection("exams")
      .where("examDate", ">=", ts(dayStartMs(cycle.from))).where("examDate", "<=", ts(dayEndMs(cycle.to))).get();
    const out = [];
    for (const d of snap.docs) {
      const data = d.data() || {};
      if (!examCounts(data, cycle)) continue;
      const subsSnap = await d.ref.collection("submissions").get();
      const subs = new Map();
      subsSnap.docs.forEach((x) => subs.set(x.id, x.data() || {}));
      out.push({ id: d.id, cid, data, subs });
    }
    return out;
  })();
  examCache.set(key, p);
  return p;
}
function classOf(classes, student, key) {
  const board = W.studentBoard(student, key);
  const list = classes.get(classKey(key, student.keyStage, student.year, board)) ||
    classes.get(classKey(key, student.keyStage, "", board)) || [];
  return list[0] || null;
}

/* The tutor of one subject: students.subjectTutors[key], else a tutor of the student who teaches it. */
function tutorFor(student, key, tutors) {
  const st = student.subjectTutors || {};
  const direct = st[key] || Object.keys(st).filter((k) => W.subjectKey(k) === key).map((k) => st[k])[0];
  if (direct && direct.tutorId) {
    const t = tutors.get(direct.tutorId);
    return { tutorId: direct.tutorId, tutorName: (t && t.name) || direct.tutorName || "Tutor" };
  }
  /* Self-led: a tutor only where one was assigned at the family's request; the Studio Desk completes the rest. */
  if (W.studentAudience(student) === "selfled") return { tutorId: "", tutorName: "" };
  const ids = Array.isArray(student.tutorIds) ? student.tutorIds : (student.tutorId ? [student.tutorId] : []);
  for (const id of ids) {
    const t = tutors.get(id);
    if (t && (t.subjects || []).map(W.subjectKey).indexOf(key) !== -1) return { tutorId: id, tutorName: t.name || "Tutor" };
  }
  return { tutorId: "", tutorName: "" };
}
async function allTutors() {
  const snap = await db().collection("tutorAccounts").get();
  const m = new Map();
  snap.docs.forEach((d) => m.set(d.id, { id: d.id, ...d.data() }));
  return m;
}
function subjectNameOf(key, student, cls, exams) {
  if (cls && cls.subjectName) return cls.subjectName;
  const keys = Array.isArray(student.subjects) ? student.subjects : [];
  const i = keys.map(W.subjectKey).indexOf(key);
  if (i !== -1 && Array.isArray(student.subjectNames) && student.subjectNames[i]) return student.subjectNames[i];
  const e = (exams || [])[0];
  if (e && e.data.subjectName) return e.data.subjectName;
  return key.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

/* What a student's screen needs of the period (students cannot read reportCycles). */
function infoOf(c) {
  return { title: c.title, term: c.term, academicYear: c.academicYear, examType: c.examType, from: c.from, to: c.to, scale: c.scale,
    nextTermBegins: c.nextTermBegins || "", principalName: c.principalName, principalTitle: c.principalTitle };
}

/* Bring a card's marks up to date inside a transaction, so a comment or signature saved at the
   same moment is never overwritten: only the mark fields of unsubmitted subjects change. */
const MARK_FIELDS = ["subjectId", "subjectName", "board", "cid", "tutorId", "tutorName", "exams", "score", "max", "pct", "grade", "markState"];
async function applyMarks(ref, fresh, cycle, keepOld) {
  const res = await db().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) {
      if (!Object.keys(fresh.subjects || {}).length) return { removed: true };
      tx.set(ref, { ...fresh, createdAt: FV().serverTimestamp(), updatedAt: FV().serverTimestamp() }); return fresh;
    }
    const cur = snap.data();
    if (cur.released) return cur;
    const subjects = {};
    let added = false;
    Object.keys(fresh.subjects).forEach((k) => {
      const now = (cur.subjects || {})[k];
      if (now && now.state === "submitted") { subjects[k] = now; return; }
      if (!now) { added = true; subjects[k] = fresh.subjects[k]; return; }
      const x = { ...now };
      const f0 = fresh.subjects[k];
      /* A score typed in by the tutor (read here, inside the transaction) stands while no exam counts. */
      const man = f0.markState === "none" || f0.markState === "manual" ? manualMarks(now, cycle.scale) : null;
      const src = man ? { ...f0, ...man } : (f0.markState === "manual" ? { ...f0, exams: [], score: null, max: null, pct: null, grade: "", markState: "none" } : f0);
      MARK_FIELDS.forEach((f) => { x[f] = src[f]; });
      if (x.markState === "marked" || x.markState === "manual") x.absent = false;
      subjects[k] = x;
    });
    Object.keys(cur.subjects || {}).forEach((k) => { if (!subjects[k] && cur.subjects[k].state === "submitted" && (!keepOld || keepOld(k, cur.subjects[k]))) subjects[k] = cur.subjects[k]; });
    if (!Object.keys(subjects).length) return { removed: true };
    const card = { ...cur, subjects };
    if (added && card.principal && card.principal.signed) card.principal = { ...card.principal, signed: false, stamped: false, stampDate: "" };
    const patch = {
      subjects, subjectKeys: Object.keys(subjects), tutorIds: tutorIdsOf(subjects),
      boards: Array.from(new Set(Object.values(subjects).map((x) => x.board))).filter(Boolean),
      principal: card.principal || fresh.principal, overall: overallOf(subjects, cycle.scale),
      studentName: fresh.studentName, keyStage: fresh.keyStage, year: fresh.year,
      cycleTitle: cycle.title, term: cycle.term, academicYear: cycle.academicYear, cycleInfo: infoOf(cycle),
      updatedAt: FV().serverTimestamp()
    };
    patch.counts = countsOf({ subjects });
    patch.status = statusOf({ ...card, ...patch });
    tx.update(ref, patch);
    return { ...cur, ...patch };
  });
  if (res && res.removed) await deleteCard(ref);
  return res;
}

/* A submitted subject the student no longer takes stays, unless it was dropped or the student is GCSE with no exam in it. */
function keepOldSubject(student, gone, key, s) {
  if (!s || s.state !== "submitted" || gone.has(key)) return false;
  return !W.isGcseStudent(student) || hasExam(s);
}

/* Build (or bring up to date) one student's card. Submitted subjects keep what was signed. */
async function buildCard(cycleId, cycle, student, classes, tutors, existing, dropped) {
  const old = existing || {};
  const oldSubs = old.subjects || {};
  const subjects = {};
  const gone = dropped || new Set();
  const gcse = W.isGcseStudent(student);
  for (const key of subjectKeysOf(student)) {
    const cls = classOf(classes, student, key);
    const exams = cls ? await examsOfClass(cls.id, cycle) : [];
    const prev = oldSubs[key] || null;
    const m0 = marksFor(student, exams, cycle);
    if (gone.has(key) && m0.markState !== "marked") continue;      /* did not sit (a graded paper puts it back) */
    if (prev && prev.state === "submitted") { if (!gcse || hasExam(prev)) subjects[key] = prev; continue; }
    if (gcse && !hasExam(m0)) continue;                             /* GCSE: no exam reaches them in this subject */
    const man = m0.markState === "none" ? manualMarks(prev, cycle.scale) : null;
    const m = man || m0;
    const t = tutorFor(student, key, tutors);
    subjects[key] = {
      subjectId: (cls && cls.subjectId) || key,
      subjectName: subjectNameOf(key, student, cls, exams),
      board: W.studentBoard(student, key),
      cid: cls ? cls.id : "",
      tutorId: t.tutorId, tutorName: t.tutorName,
      ...m,
      manualScore: prev && prev.manualScore != null ? prev.manualScore : null,
      manualMax: prev && prev.manualMax != null ? prev.manualMax : null,
      absent: !!(prev && prev.absent) && m.markState !== "marked" && m.markState !== "manual",
      comment: (prev && prev.comment) || "",
      hasCommentInk: !!(prev && prev.hasCommentInk),
      hasSignature: !!(prev && prev.hasSignature),
      state: (prev && prev.state) || "pending",
      deskFilled: !!(prev && prev.deskFilled)
    };
  }
  /* A subject the student no longer takes is dropped unless it was already submitted. */
  Object.keys(oldSubs).forEach((k) => { if (!subjects[k] && keepOldSubject(student, gone, k, oldSubs[k])) subjects[k] = oldSubs[k]; });
  const card = {
    cycleId, cycleTitle: cycle.title, term: cycle.term, academicYear: cycle.academicYear, cycleInfo: infoOf(cycle),
    studentId: student.id, studentName: student.name || "Student", studentType: W.studentAudience(student),
    keyStage: student.keyStage || "", year: student.year != null ? Number(student.year) : null,
    boards: Array.from(new Set(Object.values(subjects).map((s) => s.board))).filter(Boolean),
    subjects, subjectKeys: Object.keys(subjects), tutorIds: tutorIdsOf(subjects),
    principal: old.principal || { remarks: "", signed: false, stamped: false, stampDate: "", name: cycle.principalName, title: cycle.principalTitle },
    released: !!old.released
  };
  card.overall = overallOf(subjects, cycle.scale);
  card.counts = countsOf(card);
  card.status = statusOf(card);
  return card;
}

async function writeCards(list) {
  for (let i = 0; i < list.length; i += 400) {
    const b = db().batch();
    list.slice(i, i + 400).forEach(([ref, data]) => b.set(ref, data));
    await b.commit();
  }
}

async function cycleCounts(cycleId) {
  const col = db().collection(CARDS).where("cycleId", "==", cycleId);
  try {
    const { AggregateField } = require("firebase-admin/firestore");
    const n = async (st) => (await col.where("status", "==", st).count().get()).data().count;
    const [agg, tutors, principal, ready, released] = await Promise.all([
      col.aggregate({ students: AggregateField.count(), subjects: AggregateField.sum("counts.subjects"), submitted: AggregateField.sum("counts.submitted") }).get(),
      n("tutors"), n("principal"), n("ready"), n("released")
    ]);
    const a = agg.data();
    return { students: a.students || 0, subjects: a.subjects || 0, submitted: a.submitted || 0, waitingTutors: tutors, waitingPrincipal: principal, ready, released };
  } catch (e) {
    const snap = await col.get();
    const c = { students: 0, subjects: 0, submitted: 0, waitingTutors: 0, waitingPrincipal: 0, ready: 0, released: 0 };
    snap.docs.forEach((d) => {
      const x = d.data() || {};
      c.students++;
      c.subjects += (x.counts && x.counts.subjects) || 0;
      c.submitted += (x.counts && x.counts.submitted) || 0;
      if (x.status === "tutors") c.waitingTutors++;
      else if (x.status === "principal") c.waitingPrincipal++;
      else if (x.status === "ready") c.ready++;
      else if (x.status === "released") c.released++;
    });
    return c;
  }
}

/* Generate a new period, or (cycleId given) add new students and bring marks up to date. */
async function runGenerate(who, input, dryRun) {
  examCache.clear();
  let cycleId = str(input.cycleId, 80), cycle, cycleRaw = {};
  if (cycleId) {
    const snap = await db().collection(CYCLES).doc(cycleId).get();
    if (!snap.exists) throw new HttpsError("not-found", "That report period no longer exists.");
    cycle = cleanCycle(snap.data());
    cycleRaw = snap.data();
    if (snap.data().status === "closed") throw new HttpsError("failed-precondition", "This report period is closed. Generate a new one for the next exams.");
  } else {
    cycle = cleanCycle(input);
    checkCycle(cycle);
    cycleId = "rc_" + W.stableId(...[cycle.title.toLowerCase(), cycle.from, cycle.to].concat(cycle.programme === "selfled" ? ["selfled"] : [])).slice(0, 16);
    const had = await db().collection(CYCLES).doc(cycleId).get();
    if (had.exists && !dryRun) throw new HttpsError("already-exists", "A report period with this title and these dates already exists. Open it and use \"Update students and marks\".");
  }
  const students = await studentsFor(cycle);
  const byId = new Map(students.map((s) => [s.id, s]));
  const [classes, tutors] = await Promise.all([classesFor(students, cycle), allTutors()]);
  const writes = [];
  const removals = [];   /* cards left with no subjects (did not sit everything, or GCSE with no exams) */
  const tutorsTouched = new Map();
  const out = { students: 0, subjects: 0, marked: 0, ungraded: 0, noExam: 0, noTutor: 0, tutors: 0 };
  for (const s of students) {
    const ref = db().collection(CARDS).doc(cardId(cycleId, s.id));
    const old = cycleId && !dryRun ? await ref.get() : null;
    if (old && old.exists && old.data().released) continue;
    if (excludedOf(cycleRaw, s.id)) { if (old && old.exists) removals.push(ref); continue; }
    const card = await buildCard(cycleId, cycle, s, classes, tutors, old && old.exists ? old.data() : null, droppedOf(cycleRaw, s.id));
    if (!card.subjectKeys.length) { if (old && old.exists) removals.push(ref); continue; }
    out.students++;
    Object.values(card.subjects).forEach((x) => {
      out.subjects++;
      if (x.markState === "marked" || x.markState === "manual") out.marked++; else if (x.markState === "ungraded") out.ungraded++; else out.noExam++;
      if (!x.tutorId) out.noTutor++;
      else {
        if (!tutorsTouched.has(x.tutorId)) tutorsTouched.set(x.tutorId, new Set());
        tutorsTouched.get(x.tutorId).add(s.id);
      }
    });
    if (!old || !old.exists) { card.createdAt = FV().serverTimestamp(); card.updatedAt = FV().serverTimestamp(); writes.push([ref, card, "new"]); }
    else writes.push([ref, card, "old"]);
  }
  out.tutors = tutorsTouched.size;
  if (dryRun) return { dryRun: true, ...out, sample: students.slice(0, 12).map((s) => s.name || "Student") };
  if (!out.students) throw new HttpsError("failed-precondition", "No active students match this report period. Check the Key Stages and Years.");

  const cycleRef = db().collection(CYCLES).doc(cycleId);
  const isNew = !(await cycleRef.get()).exists;
  if (isNew) {
    await cycleRef.set({
      ...cycle, status: "open",
      generatedAt: FV().serverTimestamp(), generatedBy: who.uid, generatedByName: who.name,
      updatedAt: FV().serverTimestamp()
    });
  }
  await writeCards(writes.filter((w) => w[2] === "new").map((w) => [w[0], w[1]]));
  for (const ref of removals) {
    try { await deleteCard(ref); } catch (e) { console.warn("reportCards: removing an empty card failed", ref.id, e.message || e); }
  }
  for (const w of writes.filter((x) => x[2] === "old")) {
    try { await applyMarks(w[0], w[1], cycle, (k, sub) => keepOldSubject(byId.get(w[1].studentId) || {}, droppedOf(cycleRaw, w[1].studentId), k, sub)); } catch (e) { console.warn("reportCards: sync failed for", w[0].id, e.message || e); }
  }
  await standingsSafe(cycleId);
  const counts = await cycleCounts(cycleId);
  await cycleRef.set({ counts, lastSync: { at: FV().serverTimestamp(), by: who.uid, ...out }, updatedAt: FV().serverTimestamp() }, { merge: true });

  /* Tell each tutor once per period (a tutor added by a later sync is told then). */
  let told = 0;
  for (const [tid, set] of tutorsTouched) {
    const t = tutors.get(tid);
    if (!t || ["suspended", "pending"].indexOf(String(t.status || "").toLowerCase()) !== -1) continue;
    try {
      const n = set.size;
      const ok = await W.notifyOnce("rc_" + W.stableId(cycleId, tid), tid, "tutor", {
        type: "exam_report_cards", title: "Report cards are ready for your comments",
        message: `${cycle.title}: ${n} student${n === 1 ? "" : "s"} need${n === 1 ? "s" : ""} your grade check, comment and signature. Open Exam Management > Report cards and submit each one for review${cycle.tutorDeadline ? " by " + niceDate(cycle.tutorDeadline) : ""}.`,
        relatedEntity: "reportCycle", relatedEntityId: cycleId, emailSent: !!t.email
      });
      if (!ok) continue;
      told++;
      if (t.email) {
        const m = templates.reportCardTutors({ tutorName: t.name, cycle, students: n });
        await E().send(t.email, m.subject, m.html, undefined, undefined, { area: "exams" });
      }
    } catch (e) { console.warn("reportCards: tutor notice failed", tid, e.message || e); }
  }
  return { cycleId, created: isNew, ...out, tutorsTold: told, counts };
}
function niceDate(d) {
  if (!okDate(d)) return d || "";
  return new Date(d + "T12:00:00Z").toLocaleDateString("en-GB", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long", year: "numeric" });
}

/* Bring one card's unsubmitted marks up to date (a tutor opening it, or a grade landing). */
async function refreshCard(id) {
  examCache.clear();
  const ref = db().collection(CARDS).doc(id);
  const snap = await ref.get();
  if (!snap.exists) return null;
  const card = snap.data();
  if (card.released) return card;
  const cs = await db().collection(CYCLES).doc(card.cycleId).get();
  if (!cs.exists || cs.data().status === "closed") return card;
  if (excludedOf(cs.data(), card.studentId)) { await deleteCard(ref); return null; }
  const cycle = cleanCycle(cs.data());
  const st = await db().collection("students").doc(card.studentId).get();
  if (!st.exists) return card;
  const student = { id: st.id, ...st.data() };
  const [classes, tutors] = await Promise.all([classesFor([student], cycle), allTutors()]);
  const gone = droppedOf(cs.data(), student.id);
  const fresh = await buildCard(card.cycleId, cycle, student, classes, tutors, card, gone);
  return applyMarks(ref, fresh, cycle, (k, sub) => keepOldSubject(student, gone, k, sub));
}

/* ---------------------------------------------------------
   Saving a subject (tutor or desk) and the principal block
--------------------------------------------------------- */
async function saveSubject(who, input) {
  const id = str(input.cardId, 200), key = str(input.subjectKey, 80);
  if (!id || !key) throw new HttpsError("invalid-argument", "Which report card and subject?");
  if (!inkOk(input.commentInk) || !inkOk(input.signature)) throw new HttpsError("invalid-argument", "That handwriting is too large. Clear it and write it again a little smaller.");
  const ref = db().collection(CARDS).doc(id);
  const inkRef = ref.collection("ink").doc(key);
  const want = input.step || input.action;
  const action = ["draft", "submit", "withdraw", "return"].indexOf(want) !== -1 ? want : "draft";
  const manualIn = input.manual === undefined ? undefined : cleanManual(input.manual);

  const result = await db().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new HttpsError("not-found", "That report card no longer exists.");
    const card = snap.data();
    const cs = await tx.get(db().collection(CYCLES).doc(card.cycleId));
    if (!cs.exists || cs.data().status === "closed") throw new HttpsError("failed-precondition", "This report period is closed.");
    if (card.released) throw new HttpsError("failed-precondition", "This report card has been released and can no longer change.");
    const cycle = cleanCycle(cs.data());
    const s = (card.subjects || {})[key];
    if (!s) throw new HttpsError("not-found", "That subject is not on this report card.");
    if (who.role !== "admin" && s.tutorId !== who.uid) throw new HttpsError("permission-denied", "You can only complete the subjects you teach this student.");
    /* The tutor's other open subjects on this card: one signature serves them all, and
       "Submit" (all: true) sends every one of them that is complete. */
    const ownTutor = s.tutorId && s.tutorId === who.uid;
    const others = ownTutor ? Object.keys(card.subjects).filter((k) => k !== key && card.subjects[k].tutorId === who.uid && card.subjects[k].state !== "submitted") : [];
    const inkSnap = await tx.get(inkRef);
    const ink = inkSnap.exists ? inkSnap.data() : {};
    const spread = (action === "draft" || action === "submit") && !!input.signature && others.length;
    const otherInk = {};
    if (spread) {
      for (const k of others) { const d = await tx.get(ref.collection("ink").doc(k)); otherInk[k] = d.exists ? d.data() : {}; }
    }
    const p = card.principal || {};
    const out = { submitted: [], left: [] };

    /* "Did not sit": the subject comes off the card (and stays off on every sync). */
    if ((action === "draft" || action === "submit") && input.absent === true) {
      if (s.state === "submitted") throw new HttpsError("failed-precondition", "This subject is already submitted. Press Edit first.");
      if (s.markState === "marked" || s.markState === "manual") throw new HttpsError("failed-precondition", `${s.subjectName || "This subject"} already has a mark in this period, so it stays on the card.`);
      delete card.subjects[key];
      tx.delete(inkRef);
      tx.set(db().collection(CYCLES).doc(card.cycleId), { dropped: { [card.studentId]: FV().arrayUnion(key) }, updatedAt: FV().serverTimestamp() }, { merge: true });
      if (!Object.keys(card.subjects).length) {
        tx.delete(ref);
        return { card: { ...card, status: "removed", counts: { subjects: 0, submitted: 0 } }, subject: { ...s, state: "removed" }, dropped: true, removedCard: true, ...out };
      }
      card.overall = overallOf(card.subjects, cycle.scale);
      card.counts = countsOf(card);
      card.status = statusOf(card);
      tx.update(ref, { subjects: card.subjects, subjectKeys: Object.keys(card.subjects), tutorIds: tutorIdsOf(card.subjects), overall: card.overall, counts: card.counts, status: card.status, updatedAt: FV().serverTimestamp() });
      return { card, subject: { ...s, state: "removed" }, dropped: true, ...out };
    }

    if (action === "return") {
      if (who.role !== "admin") throw new HttpsError("permission-denied", "Only the Studio Desk can send a subject back.");
      s.state = "draft";
      card.principal = { ...p, signed: false, stamped: false };
    } else if (action === "withdraw") {
      if (s.state !== "submitted") return { card, subject: s, ...out };
      if (who.role !== "admin" && p.signed) throw new HttpsError("failed-precondition", "The Principal has already signed this report card. Ask the Studio Desk to send it back to you.");
      s.state = "draft";
      if (p.signed) card.principal = { ...p, signed: false, stamped: false };
    } else {
      if (s.state === "submitted") throw new HttpsError("failed-precondition", "This subject is already submitted. Press Edit first.");
      const nextInk = { ...ink };
      if (manualIn !== undefined) {
        if (manualIn && ["marked", "ungraded"].indexOf(s.markState) !== -1) throw new HttpsError("failed-precondition", `${s.subjectName || "This subject"} already has an exam in this period, so its marks come from the Exams panel.`);
        s.manualScore = manualIn ? manualIn.score : null;
        s.manualMax = manualIn ? manualIn.max : null;
        const man = manualMarks(s, cycle.scale);
        if (man) Object.assign(s, man);
        else if (s.markState === "manual") Object.assign(s, { exams: [], score: null, max: null, pct: null, grade: "", markState: "none" });
      }
      if (input.comment != null) s.comment = str(input.comment, MAX_COMMENT);
      if (input.absent != null) s.absent = !!input.absent && s.markState !== "marked" && s.markState !== "manual";
      if (s.markState === "marked" || s.markState === "manual") s.absent = false;
      if (input.commentInk !== undefined) { nextInk.commentInk = input.commentInk || null; s.hasCommentInk = !!input.commentInk; }
      if (input.signature !== undefined) { nextInk.signature = input.signature || null; s.hasSignature = !!input.signature; }
      s.state = "draft";
      tx.set(inkRef, { ...nextInk, by: who.uid, at: FV().serverTimestamp() });
      /* Sign once: the same signature goes on every open subject of this tutor on this card. */
      if (spread) {
        others.forEach((k) => {
          const o = card.subjects[k];
          o.hasSignature = true;
          if (o.state !== "draft") o.state = "draft";
          tx.set(ref.collection("ink").doc(k), { ...otherInk[k], signature: input.signature, by: who.uid, at: FV().serverTimestamp() });
        });
      }
      if (action === "submit") {
        const keys = input.all && ownTutor ? [key].concat(others) : [key];
        const now = admin.firestore.Timestamp.now();
        keys.forEach((k) => {
          const x = k === key ? s : card.subjects[k];
          const why = submitProblem(x, card.studentName);
          if (why) { out.left.push({ key: k, subjectName: x.subjectName || k, why }); return; }
          x.state = "submitted";
          x.submittedAt = now;
          x.submittedBy = who.uid; x.submittedByName = who.name;
          x.deskFilled = who.role === "admin" && x.tutorId !== who.uid;
          out.submitted.push(k);
        });
        if (!out.submitted.length) throw new HttpsError("failed-precondition", out.left[0].why);
      }
    }
    card.subjects[key] = s;
    card.overall = overallOf(card.subjects, cycle.scale);
    card.counts = countsOf(card);
    card.status = statusOf(card);
    tx.update(ref, { subjects: card.subjects, principal: card.principal || p, overall: card.overall, counts: card.counts, status: card.status, updatedAt: FV().serverTimestamp() });
    return { card, subject: s, ...out };
  });
  if (result.removedCard) await deleteCard(ref);
  if (input.remember && input.signature) await rememberSignature(who.uid, input.signature);
  await bumpCounts(result.card.cycleId);
  if (result.dropped) return { ok: true, dropped: true, removedCard: !!result.removedCard, state: "removed", status: result.card.status, counts: result.card.counts, submitted: [], left: [] };
  return { ok: true, state: result.subject.state, status: result.card.status, counts: result.card.counts, submitted: result.submitted, left: result.left };
}

async function savePrincipal(who, input) {
  needAdmin(who);
  const id = str(input.cardId, 200);
  if (!inkOk(input.signature)) throw new HttpsError("invalid-argument", "That signature is too large. Clear it and sign again.");
  const ref = db().collection(CARDS).doc(id);
  const inkRef = ref.collection("ink").doc("principal");
  const res = await db().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new HttpsError("not-found", "That report card no longer exists.");
    const card = snap.data();
    if (card.released) throw new HttpsError("failed-precondition", "This report card has been released and can no longer change.");
    const cs = await tx.get(db().collection(CYCLES).doc(card.cycleId));
    if (!cs.exists || cs.data().status === "closed") throw new HttpsError("failed-precondition", "This report period is closed.");
    const cycle = cleanCycle(cs.data());
    const inkSnap = await tx.get(inkRef);
    const ink = inkSnap.exists ? inkSnap.data() : {};
    const p = { remarks: "", signed: false, stamped: false, stampDate: "", ...(card.principal || {}) };
    p.name = cycle.principalName; p.title = cycle.principalTitle;
    if (input.remarks != null) p.remarks = str(input.remarks, MAX_COMMENT);
    if (input.signature !== undefined) ink.signature = input.signature || null;
    const hasSig = !!ink.signature;
    if (input.sign === true) {
      if (statusOf({ ...card, principal: { signed: false } }) === "tutors") throw new HttpsError("failed-precondition", "Every subject must be submitted by its tutor before the Principal signs.");
      if (!hasSig) throw new HttpsError("failed-precondition", "Sign in the Principal's signature box first.");
      p.signed = true; p.signedAt = admin.firestore.Timestamp.now(); p.signedBy = who.uid;
    } else if (input.sign === false) { p.signed = false; }
    if (input.stamp === true) {
      if (!p.signed) throw new HttpsError("failed-precondition", "Sign the report card before stamping it.");
      p.stamped = true; p.stampDate = todayNairobi(E().now());
    } else if (input.stamp === false) { p.stamped = false; p.stampDate = ""; }
    if (!p.signed) { p.stamped = false; p.stampDate = ""; }
    card.principal = p;
    card.status = statusOf(card);
    tx.set(inkRef, { signature: ink.signature || null, by: who.uid, at: FV().serverTimestamp() });
    tx.update(ref, { principal: p, status: card.status, updatedAt: FV().serverTimestamp() });
    return card;
  });
  if (input.remember && input.signature) await rememberSignature(who.uid, input.signature);
  await bumpCounts(res.cycleId);
  return { ok: true, status: res.status, principal: res.principal };
}

/* Sign and stamp every card whose subjects are all in, with the saved signature. */
async function signAll(who, input) {
  needAdmin(who);
  const cycleId = str(input.cycleId, 80);
  const sig = await db().collection(SIGS).doc(who.uid).get();
  const signature = sig.exists ? sig.data().signature : null;
  if (!signature) throw new HttpsError("failed-precondition", "Save your signature first: sign one report card with \"Remember my signature\" ticked.");
  const snap = await db().collection(CARDS).where("cycleId", "==", cycleId).where("status", "==", "principal").get();
  let n = 0;
  for (const d of snap.docs) {
    try { await savePrincipal(who, { cardId: d.id, signature, sign: true, stamp: input.stamp !== false }); n++; }
    catch (e) { console.warn("reportCards signAll", d.id, e.message); }
  }
  await bumpCounts(cycleId);
  return { signed: n };
}

/* "My signature" (tutors): save the signature once and put it on every subject this tutor
   teaches that is not yet submitted, on every unreleased card of every open report period.
   Comments, marks and submitted subjects are never touched; each card is its own transaction. */
async function applySignature(who, input) {
  const signature = input.signature || null;
  if (!signature) throw new HttpsError("invalid-argument", "Sign in the box first.");
  if (!inkOk(signature)) throw new HttpsError("invalid-argument", "That signature is too large. Clear it and sign a little smaller.");
  await db().collection(SIGS).doc(who.uid).set({ signature, at: FV().serverTimestamp() });
  const cycles = await db().collection(CYCLES).get();
  const open = cycles.docs.filter((c) => c.data().status !== "closed" && (!input.cycleId || c.id === input.cycleId)).map((c) => c.id);
  const out = { cards: 0, subjects: 0, failed: 0 };
  for (const cid of open) {
    const snap = await db().collection(CARDS).where("tutorIds", "array-contains", who.uid).where("cycleId", "==", cid).get();
    for (const d of snap.docs) {
      if (d.data().released) continue;
      try {
        const n = await db().runTransaction(async (tx) => {
          const s = await tx.get(d.ref);
          if (!s.exists) return 0;
          const card = s.data();
          if (card.released) return 0;
          const keys = Object.keys(card.subjects || {}).filter((k) => card.subjects[k].tutorId === who.uid && card.subjects[k].state !== "submitted");
          if (!keys.length) return 0;
          const inks = {};
          for (const k of keys) { const x = await tx.get(d.ref.collection("ink").doc(k)); inks[k] = x.exists ? x.data() : {}; }
          const subjects = { ...card.subjects };
          keys.forEach((k) => {
            subjects[k] = { ...subjects[k], hasSignature: true, state: subjects[k].state === "pending" ? "draft" : subjects[k].state };
            tx.set(d.ref.collection("ink").doc(k), { ...inks[k], signature, by: who.uid, at: FV().serverTimestamp() });
          });
          tx.update(d.ref, { subjects, counts: countsOf({ subjects }), status: statusOf({ ...card, subjects }), updatedAt: FV().serverTimestamp() });
          return keys.length;
        });
        if (n) { out.cards++; out.subjects += n; }
      } catch (e) { out.failed++; console.warn("reportCards applySignature", d.id, e.message || e); }
    }
    await bumpCounts(cid);
  }
  return { ok: true, ...out };
}

async function rememberSignature(uid, signature) {
  try { await db().collection(SIGS).doc(uid).set({ signature, at: FV().serverTimestamp() }); }
  catch (e) { console.warn("reportCards: could not save signature", e.message); }
}
async function bumpCounts(cycleId) {
  try { await db().collection(CYCLES).doc(cycleId).set({ counts: await cycleCounts(cycleId), updatedAt: FV().serverTimestamp() }, { merge: true }); }
  catch (e) { console.warn("reportCards: counts", e.message); }
}

/* ---------------------------------------------------------
   Release: every finished card at once, then the delivery ledger
--------------------------------------------------------- */
async function runRelease(who, input) {
  needAdmin(who);
  const cycleId = str(input.cycleId, 80);
  const cRef = db().collection(CYCLES).doc(cycleId);
  const cs = await cRef.get();
  if (!cs.exists) throw new HttpsError("not-found", "That report period no longer exists.");
  if (cs.data().status === "closed") throw new HttpsError("failed-precondition", "This report period is closed.");
  const cycle = cleanCycle(cs.data());
  /* Positions first, so the released card, its email and its PDF carry them. */
  await standingsSafe(cycleId);
  const snap = await db().collection(CARDS).where("cycleId", "==", cycleId).get();
  const out = { released: 0, notReady: [], queued: 0, sent: 0 };
  for (const d of snap.docs) {
    const card = d.data();
    if (card.released) continue;
    const st = statusOf(card);
    if (st !== "ready") {
      out.notReady.push({ cardId: d.id, studentName: card.studentName, reason: st === "tutors" ? `${card.counts ? card.counts.subjects - card.counts.submitted : "Some"} subject(s) still with tutors` : "Waiting for the Principal's signature and stamp" });
      continue;
    }
    const parents = await E().parentsOf(card.studentId);
    const parentIds = parents.map((p) => p.id);
    const overall = overallOf(card.subjects, cycle.scale);
    await d.ref.set({ released: true, status: "released", parentIds, overall, cycleInfo: infoOf(cycle), cycleTitle: cycle.title, term: cycle.term, academicYear: cycle.academicYear, releasedAt: FV().serverTimestamp(), releasedBy: who.uid }, { merge: true });
    out.released++;
    const rows = [{ role: "student", recipientId: card.studentId }].concat(parentIds.map((pid) => ({ role: "parent", recipientId: pid })));
    for (const r of rows) {
      const rid = "rcd_" + W.stableId(d.id, r.role, r.recipientId);
      try {
        await db().collection(DELIV).doc(rid).create({
          cardId: d.id, cycleId, studentId: card.studentId, role: r.role, recipientId: r.recipientId,
          status: "pending", attempts: 0, nextAt: ts(E().now()), createdAt: FV().serverTimestamp()
        });
        out.queued++;
      } catch (e) { if (!(e && (e.code === 6 || /ALREADY_EXISTS/i.test(String(e.message))))) throw e; }
    }
  }
  const counts = await cycleCounts(cycleId);
  const allOut = counts.students > 0 && counts.released === counts.students;
  await cRef.set({ counts, status: allOut ? "released" : "open", ...(out.released ? { releasedAt: FV().serverTimestamp(), releasedBy: who.uid } : {}), updatedAt: FV().serverTimestamp() }, { merge: true });
  const drained = await drain(cycleId, Date.now() + 380 * 1000);
  out.sent = drained.sent;
  out.counts = counts;
  return out;
}

/* Send the updated report cards (with the latest positions and marks) again to the student and
   linked parents of released cards: a bell and an email with the fresh PDF, through the same
   ledger. One `round` per press: the browser sends one id per press, so a retried call never
   sends twice. cardIds narrows it to some cards (a Year group); none means every released card. */
async function sendUpdated(who, input) {
  needAdmin(who);
  const cycleId = str(input.cycleId, 80);
  const cRef = db().collection(CYCLES).doc(cycleId);
  const cs = await cRef.get();
  if (!cs.exists) throw new HttpsError("not-found", "That report period no longer exists.");
  const round = str(input.round, 40).replace(/[^\w-]/g, "") || String(E().now());
  const only = Array.isArray(input.cardIds) ? new Set(input.cardIds.map((x) => str(x, 200)).filter(Boolean)) : null;
  /* Latest positions first, so the PDF and the email carry them. */
  await standingsSafe(cycleId);
  const snap = await db().collection(CARDS).where("cycleId", "==", cycleId).where("released", "==", true).get();
  const out = { cards: 0, queued: 0, sent: 0, skipped: 0 };
  for (const d of snap.docs) {
    if (only && !only.has(d.id)) continue;
    const card = d.data();
    const parentIds = (await E().parentsOf(card.studentId)).map((p) => p.id);
    await d.ref.set({ parentIds, familyUpdate: { round, at: FV().serverTimestamp(), by: who.uid } }, { merge: true });
    out.cards++;
    const rows = [{ role: "student", recipientId: card.studentId }].concat(parentIds.map((pid) => ({ role: "parent", recipientId: pid })));
    for (const r of rows) {
      const rid = "rcu_" + W.stableId(d.id, r.role, r.recipientId, round);
      try {
        await db().collection(DELIV).doc(rid).create({
          cardId: d.id, cycleId, studentId: card.studentId, role: r.role, recipientId: r.recipientId, update: round,
          status: "pending", attempts: 0, nextAt: ts(E().now()), createdAt: FV().serverTimestamp()
        });
        out.queued++;
      } catch (e) { if (e && (e.code === 6 || /ALREADY_EXISTS/i.test(String(e.message)))) out.skipped++; else throw e; }
    }
  }
  if (!out.cards) throw new HttpsError("failed-precondition", "No released report cards to send. Release them first: released cards already carry the positions.");
  await cRef.set({ familyUpdate: { round, at: FV().serverTimestamp(), by: who.uid, cards: out.cards }, updatedAt: FV().serverTimestamp() }, { merge: true });
  const drained = await drain(cycleId, Date.now() + 380 * 1000);
  out.sent = drained.sent;
  out.held = drained.held;
  out.failed = drained.failed;
  return out;
}

/* Send due rows (one cycle, or every cycle for the sweep) until the deadline. */
async function drain(cycleId, deadline) {
  const now = E().now();
  let q = db().collection(DELIV).where("nextAt", "<=", ts(now)).limit(300);
  const snap = await q.get();
  const res = { tried: 0, sent: 0, failed: 0, held: 0 };
  const pdfCache = new Map();
  for (const d of snap.docs) {
    if (Date.now() > deadline) break;
    const row = d.data();
    if (cycleId && row.cycleId !== cycleId) continue;
    if (["pending", "failed", "sending"].indexOf(row.status) === -1) continue;
    if (row.status === "sending" && msOf(row.leaseUntil) > now) continue;
    /* Claim it so two runs never send the same email. */
    const claimed = await db().runTransaction(async (tx) => {
      const cur = await tx.get(d.ref);
      const x = cur.data() || {};
      if (["pending", "failed", "sending"].indexOf(x.status) === -1) return false;
      if (x.status === "sending" && msOf(x.leaseUntil) > E().now()) return false;
      tx.update(d.ref, { status: "sending", leaseUntil: ts(E().now() + LEASE_MS) });
      return true;
    });
    if (!claimed) continue;
    res.tried++;
    try {
      const r = await deliverOne(row, pdfCache);
      if (r === "held") { res.held++; await d.ref.update({ status: "held", nextAt: null, leaseUntil: null }); }
      else { res.sent++; await d.ref.update({ status: "sent", sentAt: FV().serverTimestamp(), nextAt: null, leaseUntil: null, lastError: null }); }
    } catch (e) {
      res.failed++;
      const attempts = Number(row.attempts || 0) + 1;
      const gaveUp = attempts >= MAX_ATTEMPTS;
      const wait = BACKOFF_MIN[Math.min(attempts - 1, BACKOFF_MIN.length - 1)] * 60000;
      console.warn("reportCards: delivery failed", d.id, e.message || e);
      await d.ref.update({ status: gaveUp ? "gave_up" : "failed", attempts, lastError: String((e && e.message) || e).slice(0, 300), nextAt: gaveUp ? null : ts(E().now() + wait), leaseUntil: null });
    }
  }
  return res;
}

async function deliverOne(row, pdfCache) {
  const cs = await db().collection(CARDS).doc(row.cardId).get();
  if (!cs.exists || !cs.data().released) return "sent";
  const card = { id: cs.id, ...cs.data() };
  const cyc = await db().collection(CYCLES).doc(card.cycleId).get();
  const cycle = cleanCycle(cyc.exists ? cyc.data() : {});
  const student = await db().collection("students").doc(card.studentId).get();
  const sd = student.exists ? { id: student.id, ...student.data() } : { id: card.studentId, name: card.studentName };
  let person = null;
  if (row.role === "student") person = sd;
  else {
    const p = await db().collection("parentAccounts").doc(row.recipientId).get();
    person = p.exists ? { id: p.id, ...p.data() } : null;
  }
  if (!person) return "sent";
  const first = String(card.studentName || "").split(" ")[0] || "your child";
  const upd = !!row.update;
  const bell = await E().bell(upd ? "rcu_" + W.stableId(row.cardId, row.recipientId, row.update) : "rcr_" + W.stableId(row.cardId, row.recipientId), row.recipientId, row.role, {
    type: "exam_report_card",
    title: upd ? (row.role === "parent" ? `${first}'s updated report card` : "Your updated report card") : (row.role === "parent" ? `${first}'s report card is ready` : "Your report card is ready"),
    message: `${cycle.title || "Report card"}${card.overall && card.overall.pct != null ? ": overall " + Math.round(card.overall.pct) + "% (" + card.overall.grade + ")" : ""}${upd ? ", now with class positions" : ""}. Open Exams > Report cards to view and download it.`,
    relatedEntity: "reportCard", relatedEntityId: row.cardId, emailSent: !!person.email, extra: { studentId: card.studentId }
  });
  if (bell === "held") return "held";
  if (!person.email) return "sent";
  if (!pdfCache.has(row.cardId)) pdfCache.set(row.cardId, await pdfOfCard(card, cycle));
  const pdf = pdfCache.get(row.cardId);
  const m = templates.reportCardReleased({ audience: row.role, name: person.name, student: sd, cycle, card, resent: Number(row.attempts || 0) > 0, updated: upd });
  const r = await E().send(person.email, m.subject, m.html, [{ filename: fileName(cycle, card), content: pdf, contentType: "application/pdf" }], undefined, { area: "exams" });
  if (r && r.held) return "held";
  if (!r || !r.sent) {
    if (r && /not configured/i.test(String(r.reason))) return "sent";
    throw new Error((r && r.reason) || "email not sent");
  }
  return "sent";
}

/* ---------------------------------------------------------
   The PDF
--------------------------------------------------------- */
let fontCache = null;
function fonts() {
  if (!fontCache) fontCache = {
    regular: fs.readFileSync(path.join(__dirname, "fonts", "Quicksand-Regular.ttf")),
    bold: fs.readFileSync(path.join(__dirname, "fonts", "Quicksand-Bold.ttf")),
    logo: (() => { try { return fs.readFileSync(path.join(__dirname, "assets", "paisley-logo-clear.png")); } catch (e) { return null; } })()
  };
  return fontCache;
}
const C = {
  teal: [0x55, 0xBF, 0xB3], deep: [0x24, 0x5F, 0x5A], sage: [0xE5, 0xF2, 0xEF], paper: [0xF1, 0xF9, 0xF7],
  ink: [0x26, 0x33, 0x31], muted: [0x5A, 0x6E, 0x6A], line: [0xD5, 0xE4, 0xE0], amber: [0xF3, 0x9C, 0x12],
  gold: [0xC9, 0xA2, 0x3F], stamp: [0x1F, 0x4E, 0x8C], hi: [0xFB, 0xFD, 0xFC]
};

async function loadInk(cardIdV) {
  const snap = await db().collection(CARDS).doc(cardIdV).collection("ink").get();
  const m = {};
  snap.docs.forEach((d) => { m[d.id] = d.data() || {}; });
  return m;
}
async function pdfOfCard(card, cycle) {
  const ink = await loadInk(card.id);
  return buildPdf({ card, cycle, ink, generatedAt: new Date(E().now()) });
}
function fileName(cycle, card) {
  const base = [card.studentName || "Student", "Report card", cycle.title].filter(Boolean).join(" - ").replace(/[^\w\- ]+/g, "").replace(/\s+/g, " ").trim().slice(0, 100);
  return (base || "Report card") + ".pdf";
}
function sortedSubjects(card) {
  return Object.keys(card.subjects || {}).map((k) => ({ key: k, ...card.subjects[k] }))
    .sort((a, b) => String(a.subjectName).localeCompare(String(b.subjectName)));
}

async function buildPdf({ card, cycle, ink, generatedAt }) {
  const { PDFDocument, rgb, degrees } = require("pdf-lib");
  const fontkit = require("@pdf-lib/fontkit");
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const f = fonts();
  const R = await doc.embedFont(f.regular, { subset: true });
  const B = await doc.embedFont(f.bold, { subset: true });
  const col = (c) => rgb(c[0] / 255, c[1] / 255, c[2] / 255);
  doc.setTitle(`${card.studentName || "Student"} - ${cycle.title || "Report card"} - Paisley Studio`);
  doc.setAuthor("Paisley Studio");
  ink = ink || {};
  let logo = null;
  if (f.logo) { try { logo = await doc.embedPng(f.logo); } catch (e) { logo = null; } }
  const imgCache = {};
  async function png(dataUrl) {
    if (!dataUrl) return null;
    if (imgCache[dataUrl]) return imgCache[dataUrl];
    try { imgCache[dataUrl] = await doc.embedPng(dataUrl); } catch (e) { imgCache[dataUrl] = null; }
    return imgCache[dataUrl];
  }

  const PW = 595.28, PH = 841.89, M = 38, CW = PW - 2 * M, FOOT = 58;
  const fits = (font, t) => { try { font.widthOfTextAtSize(t, 10); return true; } catch (e) { return false; } };
  const clean = (font, t) => {
    t = String(t == null ? "" : t).replace(/[–—]/g, "-").replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, " ").trim();
    return fits(font, t) ? t : t.split("").map((ch) => (fits(font, ch) ? ch : "")).join("");
  };
  const wrap = (font, txt, size, maxW) => {
    const out = [];
    String(txt == null ? "" : txt).split(/\n+/).forEach((para) => {
      const words = clean(font, para).split(" "); let cur = "";
      words.forEach((w) => {
        const t = cur ? cur + " " + w : w;
        if (font.widthOfTextAtSize(t, size) <= maxW) cur = t;
        else { if (cur) out.push(cur); cur = w; }
      });
      if (cur) out.push(cur);
    });
    return out.length ? out : [""];
  };
  const text = (p, t, x, y, size, font, c, o) => p.drawText(clean(font, t), { x, y, size, font, color: col(c || C.ink), ...(o || {}) });
  const right = (p, t, xr, y, size, font, c) => { const s = clean(font, t); p.drawText(s, { x: xr - font.widthOfTextAtSize(s, size), y, size, font, color: col(c || C.ink) }); };
  const center = (p, t, xc, y, size, font, c) => { const s = clean(font, t); p.drawText(s, { x: xc - font.widthOfTextAtSize(s, size) / 2, y, size, font, color: col(c || C.ink) }); };

  const pages = [];
  const WHITE = [255, 255, 255];
  /* fit: the largest size (down to min) at which t fits in maxW */
  const fit = (font, t, size, maxW, min) => { const s = clean(font, t); let z = size; while (z > (min || 6) && font.widthOfTextAtSize(s, z) > maxW) z -= 0.25; return z; };
  const clip = (font, t, size, maxW) => { let s = clean(font, t); if (font.widthOfTextAtSize(s, size) <= maxW) return s; while (s.length > 1 && font.widthOfTextAtSize(s + "...", size) > maxW) s = s.slice(0, -1); return s + "..."; };
  /* A rounded rectangle; (x, top) is its top-left corner. */
  const rrect = (p, x, top, w, h, r, o) => p.drawSvgPath(`M ${r} 0 H ${w - r} Q ${w} 0 ${w} ${r} V ${h - r} Q ${w} ${h} ${w - r} ${h} H ${r} Q 0 ${h} 0 ${h - r} V ${r} Q 0 0 ${r} 0 Z`, { x, y: top, ...o });
  const initialsOf = (n) => String(n || "?").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  let page, y;

  function firstPage() {
    page = doc.addPage([PW, PH]); pages.push(page);
    /* The letterhead: a deep band with the crest on a white plaque, like the exam timetable. */
    const BH = 136;
    page.drawRectangle({ x: 0, y: PH - BH, width: PW, height: BH, color: col(C.deep) });
    page.drawCircle({ x: PW - 54, y: PH - 22, size: 96, color: col(C.teal), opacity: 0.16 });
    page.drawCircle({ x: PW - 54, y: PH - 22, size: 66, borderColor: col(C.sage), borderWidth: 0.7, borderOpacity: 0.22 });
    page.drawCircle({ x: PW - 182, y: PH - 116, size: 24, color: col(C.teal), opacity: 0.13 });
    page.drawCircle({ x: PW - 130, y: PH - 128, size: 7, color: col(C.gold), opacity: 0.55 });
    page.drawRectangle({ x: 0, y: PH - BH - 6, width: PW, height: 6, color: col(C.teal) });
    page.drawRectangle({ x: 0, y: PH - BH - 8, width: PW, height: 2, color: col(C.gold) });
    const lw = 140, lh = 100, lx = M - 10, lt = PH - 18;
    /* the logo straight on the band: transparent, no panel behind it */
    if (logo) { const h = 84, w = Math.min(lw, (logo.width / logo.height) * h); const hh = (logo.height / logo.width) * w; page.drawImage(logo, { x: lx + (lw - w) / 2, y: lt - lh + (lh - hh) / 2, width: w, height: hh }); }
    else center(page, "PAISLEY STUDIO", lx + lw / 2, lt - lh / 2 - 4, 11, B, WHITE);
    const tx = lx + lw + 22, tw = PW - M - tx;
    text(page, "PAISLEY STUDIO  |  OFFICE OF THE PRINCIPAL", tx, PH - 38, 8, B, C.teal);
    text(page, "STUDENT REPORT CARD", tx, PH - 66, fit(B, "STUDENT REPORT CARD", 24, tw, 16), B, WHITE);
    const ct = cycle.title || "Exam report";
    text(page, ct, tx, PH - 87, fit(B, ct, 12, tw, 8), B, C.sage);
    const tl = [cycle.term, cycle.academicYear, cycle.examType && cycle.examType !== "all" ? cycle.examType + " exams" : ""].filter(Boolean).join("   |   ");
    if (tl) text(page, tl, tx, PH - 103, 9, R, C.sage);
    text(page, "Academic report  |  paisleystudio.online", tx, PH - 121, 7.5, R, [0x9F, 0xC9, 0xC2]);

    /* The student panel */
    y = PH - BH - 26;
    const ph = 92;
    page.drawRectangle({ x: M, y: y - ph, width: CW, height: ph, color: col(WHITE), borderColor: col(C.line), borderWidth: 0.9 });
    page.drawRectangle({ x: M, y: y - ph, width: 5, height: ph, color: col(C.deep) });
    const av = 50;
    rrect(page, M + 18, y - 18, av, av, 12, { color: col(C.deep) });
    center(page, initialsOf(card.studentName), M + 18 + av / 2, y - 18 - av / 2 - 6, 17, B, WHITE);
    const ix = M + 84;
    text(page, "STUDENT", ix, y - 24, 7, B, C.muted);
    const bx = PW - M - 124, bw = 110;
    const nm = card.studentName || "Student";
    text(page, nm, ix, y - 44, fit(B, nm, 18, bx - ix - 12, 11), B, C.deep);
    /* label / value cells */
    const span = cycle.from && cycle.to ? (cycle.from.slice(0, 4) === cycle.to.slice(0, 4) ? niceShort(cycle.from).replace(/ \d{4}$/, "") : niceShort(cycle.from)) + " - " + niceShort(cycle.to) : "-";
    const cells = [
      ["KEY STAGE", card.keyStage ? ksShort(card.keyStage) : "-", 52],
      ["YEAR", card.year != null ? String(card.year) : "-", 34],
      ["BOARD", (card.boards || []).map((b) => BOARD_LABEL[b] || b).join(" / ") || "-", 118],
      ["EXAMS", span, bx - ix - 12 - 52 - 34 - 118]
    ];
    let cx0 = ix;
    page.drawLine({ start: { x: ix, y: y - 56 }, end: { x: bx - 12, y: y - 56 }, thickness: 0.5, color: col(C.line) });
    cells.forEach(([l, v, w]) => {
      text(page, l, cx0, y - 68, 6.5, B, C.muted);
      const z = fit(B, v, 9, w - 6, 7);
      text(page, clip(B, v, z, w - 6), cx0, y - 81, z, B, C.ink);
      cx0 += w;
    });
    /* Overall badge */
    const ov = card.overall || {};
    page.drawRectangle({ x: bx, y: y - ph + 10, width: bw, height: ph - 20, color: col(C.deep) });
    page.drawRectangle({ x: bx, y: y - 13, width: bw, height: 3, color: col(C.gold) });
    center(page, "OVERALL", bx + bw / 2, y - 28, 7.5, B, C.sage);
    center(page, ov.pct != null ? Math.round(ov.pct) + "%" : "-", bx + bw / 2, y - 53, 23, B, WHITE);
    center(page, ov.grade ? "Grade " + ov.grade + (descriptorOf(ov.pct) ? "  " + descriptorOf(ov.pct) : "") : "No marks yet", bx + bw / 2, y - 68, 7.5, R, C.sage);
    y -= ph + 18;
  }
  function nextPage() {
    page = doc.addPage([PW, PH]); pages.push(page);
    page.drawRectangle({ x: 0, y: PH - 50, width: PW, height: 50, color: col(C.deep) });
    page.drawRectangle({ x: 0, y: PH - 54, width: PW, height: 4, color: col(C.teal) });
    page.drawCircle({ x: PW - 40, y: PH - 6, size: 44, color: col(C.teal), opacity: 0.16 });
    if (logo) { const h = 40, w = Math.min(68, (logo.width / logo.height) * h); const hh = (logo.height / logo.width) * w; page.drawImage(logo, { x: M - 6, y: PH - 47 + (44 - hh) / 2, width: w, height: hh }); }
    text(page, "STUDENT REPORT CARD", M + 72, PH - 25, 11, B, WHITE);
    text(page, cycle.title || "", M + 72, PH - 38, 8, R, C.sage);
    right(page, clip(B, card.studentName || "", 9.5, 200), PW - M, PH - 30, 9.5, B, C.sage);
    y = PH - 76;
  }
  function need(h) { if (y - h < FOOT + 10) { nextPage(); return true; } return false; }
  function section(title, minAfter) {
    need(30 + (minAfter || 0));
    page.drawRectangle({ x: M, y: y - 20, width: CW, height: 20, color: col(C.deep) });
    page.drawRectangle({ x: M, y: y - 20, width: 4, height: 20, color: col(C.gold) });
    text(page, title, M + 14, y - 13.5, 8.5, B, WHITE);
    y -= 30;
  }

  firstPage();
  section("SUBJECT RESULTS AND TUTOR COMMENTS", 100);

  for (const s of sortedSubjects(card)) {
    const sInk = ink[s.key] || {};
    const commentImg = s.hasCommentInk ? await png(sInk.commentInk) : null;
    const sigImg = s.hasSignature ? await png(sInk.signature) : null;
    const commentW = CW - 150 - 24;
    const lines = s.comment ? wrap(R, s.comment, 9, commentW) : [];
    let inkH = 0;
    if (commentImg) inkH = Math.min(90, (commentImg.height / commentImg.width) * Math.min(commentW, commentImg.width));
    const exLines = s.markState === "manual"
      ? [`Score: ${fmtNum(s.score)} / ${fmtNum(s.max)}`, "Entered by the tutor (no exam set)"]
      : (s.exams || []).map((e) => `${e.title}: ${e.score != null ? fmtNum(e.score) + " / " + fmtNum(e.max) : "not graded"}`);
    const headH = 42;
    const bodyH = Math.max(14 + lines.length * 12 + (inkH ? inkH + 6 : 0) + (s.absent ? 12 : 0), 62) + 10;
    const blockH = headH + bodyH;
    need(blockH + 10);
    const top = y;
    page.drawRectangle({ x: M, y: top - blockH, width: CW, height: blockH, color: col(WHITE), borderColor: col(C.line), borderWidth: 0.8 });
    page.drawRectangle({ x: M, y: top - headH, width: CW, height: headH, color: col(C.sage) });
    page.drawRectangle({ x: M, y: top - headH, width: 5, height: headH, color: col(C.deep) });
    text(page, clip(B, s.subjectName || s.key, 11.5, 200), M + 15, top - 18, 11.5, B, C.deep);
    const sub = [BOARD_LABEL[s.board] || "", s.tutorName ? "Tutor: " + s.tutorName : ""].filter(Boolean).join("   |   ");
    text(page, clip(R, sub, 7.8, 200), M + 15, top - 32, 7.8, R, C.muted);
    /* papers in the middle */
    const midX = M + 230;
    exLines.slice(0, 3).forEach((l, i) => text(page, clip(R, l, 7.5, 150), midX, top - 14 - i * 10, 7.5, i === 0 && s.markState === "manual" ? B : R, C.ink));
    if (!exLines.length) text(page, "No exam in this period", midX, top - 18, 7.8, R, C.muted);
    if (exLines.length > 3) text(page, `and ${exLines.length - 3} more`, midX, top - 44, 7, R, C.muted);
    /* score, %, grade on the right */
    const gx = PW - M - 56;
    page.drawRectangle({ x: gx, y: top - headH, width: 56, height: headH, color: col(s.absent ? C.muted : C.deep) });
    page.drawRectangle({ x: gx, y: top - 3, width: 56, height: 3, color: col(C.gold) });
    center(page, s.absent ? "ABS" : (s.grade || "-"), gx + 28, top - 27, s.absent ? 10 : 16, B, WHITE);
    right(page, s.absent ? "Did not sit" : (s.pct != null ? fmtNum(s.pct) + "%" : "-"), gx - 12, top - 19, 12.5, B, C.deep);
    right(page, s.absent ? "" : (s.score != null ? fmtNum(s.score) + " / " + fmtNum(s.max) : (s.markState === "none" ? "No exam" : "")), gx - 12, top - 32, 7.8, R, C.muted);

    /* comment + signature */
    let cy = top - headH - 15;
    text(page, "TUTOR'S COMMENT", M + 15, cy, 6.8, B, C.teal); cy -= 12;
    if (s.absent) { text(page, "Did not sit this exam.", M + 15, cy, 8.5, B, C.amber); cy -= 12; }
    lines.forEach((l) => { text(page, l, M + 15, cy, 9, R, C.ink); cy -= 12; });
    if (commentImg) {
      const h = inkH;
      page.drawImage(commentImg, { x: M + 13, y: cy - h + 8, width: (commentImg.width / commentImg.height) * h, height: h });
    }
    const sx = PW - M - 150;
    page.drawLine({ start: { x: sx, y: top - blockH + 22 }, end: { x: PW - M - 12, y: top - blockH + 22 }, thickness: 0.6, color: col(C.muted) });
    if (sigImg) {
      const w = Math.min(130, (sigImg.width / sigImg.height) * 34);
      page.drawImage(sigImg, { x: sx + 4, y: top - blockH + 23, width: w, height: (sigImg.height / sigImg.width) * w });
    }
    text(page, clip(R, (s.submittedByName || s.tutorName || "Tutor") + (s.submittedAt ? "  " + niceShort(isoOf(s.submittedAt)) : ""), 7, 138), sx, top - blockH + 12, 7, R, C.muted);
    y = top - blockH - 10;
  }

  /* Performance in class: the child's place in the Year group and the Key Stage, overall and per
     subject, with the group's spread (lowest to highest, the average as a tick, the child as a dot). */
  const st = shownStanding(card);
  if (st) {
    const rows = sortedSubjects(card).filter((s) => st.subjects && st.subjects[s.key] && (st.subjects[s.key].year || st.subjects[s.key].keyStage));
    const tiles = [[st.yearLabel, st.year], [st.keyStageLabel, st.keyStage]].filter((t) => t[0] && t[1]);
    if (tiles.length || rows.length) {
      section("PERFORMANCE IN CLASS", 120);
      if (tiles.length) {
        const gap = 10, tw = (CW - gap * (tiles.length - 1)) / tiles.length, th = 54;
        tiles.forEach(([label, x], i) => {
          const tx = M + i * (tw + gap);
          page.drawRectangle({ x: tx, y: y - th, width: tw, height: th, color: col(i ? C.paper : C.sage), borderColor: col(C.line), borderWidth: 0.7 });
          page.drawRectangle({ x: tx, y: y - th, width: 4, height: th, color: col(i ? C.teal : C.gold) });
          text(page, "OVERALL POSITION IN " + String(label).toUpperCase(), tx + 14, y - 14, 6.8, B, C.muted);
          const big = ordinal(x.position), sm = " of " + x.of;
          text(page, big, tx + 14, y - 35, 17, B, C.deep);
          text(page, sm, tx + 14 + B.widthOfTextAtSize(big, 17) + 2, y - 35, 10, B, C.muted);
          text(page, clip(R, `Group average ${fmtNum(x.mean)}%  |  highest ${fmtNum(x.top)}%  |  lowest ${fmtNum(x.low)}%`, 7.5, tw - 24), tx + 14, y - 47, 7.5, R, C.muted);
        });
        y -= th + 12;
      }
      if (rows.length) {
        const cS = M + 10, cM = M + 168, cP = M + 214, bx0 = M + 292, bx1 = PW - M - 96, cK = PW - M - 10;
        const head = () => {
          page.drawRectangle({ x: M, y: y - 16, width: CW, height: 16, color: col(C.sage) });
          text(page, "SUBJECT", cS, y - 11, 6.5, B, C.deep);
          text(page, "MARK", cM, y - 11, 6.5, B, C.deep);
          text(page, "POSITION" + (st.yearLabel ? " (" + st.yearLabel.toUpperCase() + ")" : ""), cP, y - 11, 6.5, B, C.deep);
          text(page, "SPREAD IN THE GROUP", bx0, y - 11, 6.5, B, C.deep);
          right(page, "IN " + String(st.keyStageLabel).toUpperCase(), cK, y - 11, 6.5, B, C.deep);
          y -= 16;
        };
        head();
        rows.forEach((s, i) => {
          if (need(22)) head();
          const z = st.subjects[s.key], g = z.year || z.keyStage, k = z.keyStage;
          if (i % 2) page.drawRectangle({ x: M, y: y - 22, width: CW, height: 22, color: col(C.hi) });
          text(page, clip(B, s.subjectName || s.key, 8.5, cM - cS - 8), cS, y - 14.5, 8.5, B, C.ink);
          text(page, fmtNum(s.pct) + "%", cM, y - 14.5, 8.5, B, C.deep);
          text(page, g ? ordinal(g.position) + " of " + g.of : "-", cP, y - 14.5, 8.5, B, C.ink);
          if (g) {
            const X = (v) => bx0 + (bx1 - bx0) * Math.max(0, Math.min(100, v)) / 100, cy = y - 11;
            page.drawRectangle({ x: bx0, y: cy - 2, width: bx1 - bx0, height: 4, color: col(C.line) });
            page.drawRectangle({ x: X(g.low), y: cy - 2, width: Math.max(2, X(g.top) - X(g.low)), height: 4, color: col(C.teal), opacity: 0.55 });
            page.drawRectangle({ x: X(g.mean) - 0.75, y: cy - 6, width: 1.5, height: 12, color: col(C.muted) });
            page.drawCircle({ x: X(s.pct), y: cy, size: 4.2, color: col(C.deep), borderColor: col(WHITE), borderWidth: 1.2 });
          }
          right(page, k ? ordinal(k.position) + " of " + k.of : "-", cK, y - 14.5, 8, R, C.muted);
          y -= 22;
        });
        page.drawLine({ start: { x: M, y }, end: { x: PW - M, y }, thickness: 0.6, color: col(C.line) });
        y -= 12;
      }
      need(14);
      text(page, "Positions are among the students in this report period; equal marks share a place. No other student is named.", M, y, 7, R, C.muted);
      y -= 16;
    }
  }

  /* Grade key */
  const scale = SCALES[cycle.scale] || SCALES.letters;
  section("GRADING KEY", 40);
  const kw = CW / scale.length;
  scale.forEach(([g, min], i) => {
    const x = M + i * kw;
    page.drawRectangle({ x: x + 1, y: y - 18, width: kw - 2, height: 18, color: col(i % 2 ? [0x2E, 0x6E, 0x68] : C.deep) });
    center(page, g, x + kw / 2, y - 13, 9.5, B, WHITE);
    page.drawRectangle({ x: x + 1, y: y - 34, width: kw - 2, height: 16, color: col(i % 2 ? C.paper : C.sage) });
    const hi = i === 0 ? 100 : scale[i - 1][1] - 1;
    center(page, min === 0 ? `below ${scale[i - 1] ? scale[i - 1][1] : 0}%` : `${min}-${hi}%`, x + kw / 2, y - 29, 6.8, B, C.deep);
  });
  y -= 46;

  /* Principal */
  const p = card.principal || {};
  const pInk = ink.principal || {};
  const pSig = p.signed ? await png(pInk.signature) : null;
  const rLines = p.remarks ? wrap(R, p.remarks, 9.5, CW - 190) : [];
  const pH = Math.max(124, 44 + rLines.length * 13 + 40);
  section("PRINCIPAL'S REMARKS", pH + 4);
  const pt = y;
  page.drawRectangle({ x: M, y: pt - pH, width: CW, height: pH, color: col(C.hi), borderColor: col(C.line), borderWidth: 0.8 });
  page.drawRectangle({ x: M, y: pt - pH, width: 5, height: pH, color: col(C.gold) });
  let ry = pt - 20;
  if (rLines.length) rLines.forEach((l) => { text(page, l, M + 17, ry, 9.5, R, C.ink); ry -= 13; });
  else text(page, " ", M + 17, ry, 9.5, R, C.muted);
  /* signature line */
  const lx = M + 17, ly = pt - pH + 28;
  page.drawLine({ start: { x: lx, y: ly }, end: { x: lx + 190, y: ly }, thickness: 0.7, color: col(C.ink) });
  if (pSig) { const w = Math.min(180, (pSig.width / pSig.height) * 40); page.drawImage(pSig, { x: lx + 4, y: ly + 1, width: w, height: (pSig.height / pSig.width) * w }); }
  text(page, `${p.name || cycle.principalName || DEFAULT_PRINCIPAL}, ${p.title || cycle.principalTitle || "Principal"}`, lx, ly - 12, 8.5, B, C.deep);
  if (p.signedAt) text(page, "Signed " + niceShort(isoOf(p.signedAt)), lx, ly - 22, 7.5, R, C.muted);
  /* stamp */
  if (p.stamped) drawStamp(page, { cx: PW - M - 84, cy: pt - pH / 2 - 2, r: 54, date: p.stampDate || todayNairobi(), B, R, col, degrees, clean });
  y = pt - pH - 14;

  if (cycle.nextTermBegins) {
    need(30);
    const t = "Next term begins: " + niceDate(cycle.nextTermBegins);
    const w = B.widthOfTextAtSize(clean(B, t), 9) + 28;
    rrect(page, M, y, w, 22, 11, { color: col(C.sage) });
    page.drawCircle({ x: M + 11, y: y - 11, size: 3, color: col(C.teal) });
    text(page, t, M + 19, y - 14.5, 9, B, C.deep);
    y -= 30;
  }

  const made = "Issued " + generatedAt.toLocaleString("en-GB", { dateStyle: "long", timeZone: W.TIME_ZONE });
  pages.forEach((pg, i) => {
    pg.drawRectangle({ x: 0, y: 0, width: PW, height: 32, color: col(C.deep) });
    pg.drawRectangle({ x: 0, y: 32, width: PW, height: 2.5, color: col(C.teal) });
    pg.drawText(clean(R, "Paisley Studio  |  paisleystudio.online  |  " + made), { x: M, y: 13, size: 7.5, font: R, color: col(C.sage) });
    const t = `Page ${i + 1} of ${pages.length}`;
    pg.drawText(t, { x: PW - M - B.widthOfTextAtSize(t, 7.5), y: 13, size: 7.5, font: B, color: col(WHITE) });
  });
  return Buffer.from(await doc.save());
}

/* A round rubber stamp: two rings, the school's name around the top, the office around the
   bottom, APPROVED and the date in the middle, tilted a little like a real one. */
function drawStamp(page, { cx, cy, r, date, B, R, col, degrees, clean }) {
  const ink = col(C.stamp);
  const tilt = -10;
  const rad = (d) => (d * Math.PI) / 180;
  const rot = (x, y) => { const a = rad(tilt); return { x: cx + x * Math.cos(a) - y * Math.sin(a), y: cy + x * Math.sin(a) + y * Math.cos(a) }; };
  page.drawCircle({ x: cx, y: cy, size: r, borderColor: ink, borderWidth: 2.6, borderOpacity: 0.88 });
  page.drawCircle({ x: cx, y: cy, size: r - 4.5, borderColor: ink, borderWidth: 0.8, borderOpacity: 0.88 });
  page.drawCircle({ x: cx, y: cy, size: r - 22, borderColor: ink, borderWidth: 0.9, borderOpacity: 0.88 });
  /* Text on a circle, spaced by each letter's width. top: reads clockwise over the top, letters outward;
     else: reads anticlockwise under the bottom, letters upright. */
  const arc = (txt, radius, size, font, top, track) => {
    const s = clean(font, txt);
    const ws = s.split("").map((ch) => font.widthOfTextAtSize(ch, size) + (track || 0));
    const span = ws.reduce((a, w) => a + w, 0) / radius;          /* radians */
    let ang = top ? Math.PI / 2 + span / 2 : (3 * Math.PI) / 2 - span / 2;
    s.split("").forEach((ch, i) => {
      const half = ws[i] / 2 / radius;
      ang += top ? -half : half;
      const a = ang + rad(tilt);
      const rotDeg = (a * 180) / Math.PI + (top ? -90 : 90);
      const ra = rad(rotDeg), w = font.widthOfTextAtSize(ch, size);
      const px = cx + radius * Math.cos(a), py = cy + radius * Math.sin(a);
      page.drawText(ch, { x: px - (w / 2) * Math.cos(ra), y: py - (w / 2) * Math.sin(ra), size, font, color: ink, rotate: degrees(rotDeg), opacity: 0.9 });
      ang += top ? -half : half;
    });
  };
  arc("PAISLEY STUDIO", r - 15.5, 9.5, B, true, 1.2);
  arc("OFFICE OF THE PRINCIPAL", r - 10.5, 6, B, false, 0.6);
  [-1, 1].forEach((sgn) => { const p = rot(sgn * (r - 13), 0); page.drawCircle({ x: p.x, y: p.y, size: 1.7, color: ink, opacity: 0.88 }); });
  const d = String(date || "");
  const pretty = okDate(d) ? new Date(d + "T12:00:00Z").toLocaleDateString("en-GB", { timeZone: "UTC", day: "2-digit", month: "short", year: "numeric" }).toUpperCase() : d;
  const line = (t, size, font, dy) => {
    const s = clean(font, t), w = font.widthOfTextAtSize(s, size);
    const p = rot(-w / 2, dy);
    page.drawText(s, { x: p.x, y: p.y, size, font, color: ink, rotate: degrees(tilt), opacity: 0.92 });
  };
  line("APPROVED", 9, B, 4);
  const a1 = rot(-24, 0), a2 = rot(24, 0);
  page.drawLine({ start: a1, end: a2, thickness: 0.7, color: ink, opacity: 0.88 });
  line(pretty, 7.6, B, -10);
}
function fmtNum(n) { if (n == null || !isFinite(n)) return "-"; return Number.isInteger(n) ? String(n) : String(Math.round(n * 10) / 10); }
function isoOf(t) { const d = W.toDate(t); return d ? todayNairobi(d.getTime()) : ""; }
function niceShort(d) {
  if (!okDate(d)) return d || "";
  return new Date(d + "T12:00:00Z").toLocaleDateString("en-GB", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" });
}

/* The desk edits a report period: names, dates, exam type, scale, deadline, next term, Principal.
   Changing the exams it covers (type or dates) recalculates the marks of every subject not yet
   submitted; a new scale re-letters every grade. Comments and signatures are never touched, and
   released cards keep what families received. */
async function saveSettings(who, d) {
  needAdmin(who);
  const id = str(d.cycleId, 80);
  const ref = db().collection(CYCLES).doc(id);
  const cur = await ref.get();
  if (!cur.exists) throw new HttpsError("not-found", "That report period no longer exists.");
  const before = cleanCycle(cur.data());
  const next = cleanCycle({ ...cur.data(), ...(d.patch || {}) });
  const allow = ["title", "term", "academicYear", "examType", "from", "to", "tutorDeadline", "nextTermBegins", "principalName", "principalTitle", "scale"];
  const patch = {}; allow.forEach((k) => { patch[k] = next[k]; });
  if (!patch.title) throw new HttpsError("invalid-argument", "The title cannot be empty.");
  checkCycle(next);
  await ref.set({ ...patch, updatedAt: FV().serverTimestamp(), editedAt: FV().serverTimestamp(), editedBy: who.uid }, { merge: true });
  const cycle = cleanCycle({ ...cur.data(), ...patch });
  const info = infoOf(cycle);
  const marksMoved = before.examType !== cycle.examType || before.from !== cycle.from || before.to !== cycle.to;
  const scaleMoved = before.scale !== cycle.scale;
  const cards = await db().collection(CARDS).where("cycleId", "==", id).get();
  let n = 0;
  for (const c of cards.docs) {
    if (c.data().released) continue;
    try {
      await db().runTransaction(async (tx) => {
        const s = await tx.get(c.ref);
        if (!s.exists || s.data().released) return;
        const card = s.data();
        const up = { cycleInfo: info, cycleTitle: info.title, term: info.term, academicYear: info.academicYear, updatedAt: FV().serverTimestamp() };
        up.principal = { ...(card.principal || {}), name: cycle.principalName, title: cycle.principalTitle };
        if (scaleMoved) {
          const subjects = {};
          Object.keys(card.subjects || {}).forEach((k) => {
            const x = { ...card.subjects[k] };
            if (x.pct != null && isFinite(x.pct)) x.grade = gradeOf(x.pct, cycle.scale);
            subjects[k] = x;
          });
          up.subjects = subjects;
          up.overall = overallOf(subjects, cycle.scale);
        }
        tx.update(c.ref, up);
      });
      n++;
    } catch (e) { console.warn("reportCards settings: card", c.id, e.message || e); }
  }
  let sync = null;
  if (marksMoved && cur.data().status !== "closed") sync = await runGenerate(who, { cycleId: id }, false);
  else { await bumpCounts(id); await standingsSafe(id); }
  return { ok: true, cards: n, marksRecalculated: !!sync, sync };
}

/* The desk marks a student as not having done the exams: their card (and its ink) goes and the
   period remembers it, so syncs and newly graded papers never bring it back. undo restores them. */
async function excludeStudent(who, input) {
  needAdmin(who);
  const cycleId = str(input.cycleId, 80), studentId = str(input.studentId, 128);
  if (!cycleId || !studentId) throw new HttpsError("invalid-argument", "Which report period and student?");
  const cycleRef = db().collection(CYCLES).doc(cycleId);
  const cs = await cycleRef.get();
  if (!cs.exists) throw new HttpsError("not-found", "That report period no longer exists.");
  if (cs.data().status === "closed") throw new HttpsError("failed-precondition", "This report period is closed. Reopen it first.");
  const ref = db().collection(CARDS).doc(cardId(cycleId, studentId));
  if (input.undo === true) {
    await cycleRef.set({ excluded: { [studentId]: FV().delete() }, updatedAt: FV().serverTimestamp() }, { merge: true });
    const sync = await runGenerate(who, { cycleId }, false);
    return { ok: true, restored: true, back: (await ref.get()).exists, counts: sync.counts };
  }
  const card = await ref.get();
  if (card.exists && card.data().released) throw new HttpsError("failed-precondition", "This report card has already been released to the family and cannot be removed.");
  const name = str(input.studentName, 120) || (card.exists ? card.data().studentName : "") || "Student";
  await cycleRef.set({
    excluded: { [studentId]: { name, at: FV().serverTimestamp(), by: who.uid, byName: who.name } },
    updatedAt: FV().serverTimestamp()
  }, { merge: true });
  if (card.exists) await deleteCard(ref);
  await bumpCounts(cycleId);
  await standingsSafe(cycleId);
  return { ok: true, removed: true };
}

/* ---------------------------------------------------------
   Who may download which PDF
--------------------------------------------------------- */
async function mayRead(uid, card) {
  if ((await db().collection("admins").doc(uid).get()).exists) return true;
  if ((card.tutorIds || []).indexOf(uid) !== -1) return true;
  if (!card.released) return false;
  if (card.studentId === uid) return true;
  return (await db().collection("parentStudentLinks").doc(uid + "_" + card.studentId).get()).exists;
}

/* ---------------------------------------------------------
   Exported functions
--------------------------------------------------------- */
exports.examReportCards = onCall(
  { cors: true, region: W.LOCATION, secrets: W.SMTP_SECRETS, timeoutSeconds: 540, memory: "1GiB" },
  async (request) => {
    const who = await whoIs(request);
    const d = request.data || {};
    /* Pages loaded before the fix sent the subject step (draft, submit, withdraw, return) as the action. */
    if (["draft", "submit", "withdraw", "return"].indexOf(d.action) !== -1 && d.cardId && d.subjectKey) return saveSubject(who, { ...d, step: d.action });
    switch (d.action) {
      case "generate": needAdmin(who); return runGenerate(who, d, !!d.dryRun);
      case "sync": needAdmin(who); return runGenerate(who, { cycleId: d.cycleId }, false);
      case "refresh": {
        const ids = (Array.isArray(d.cardIds) ? d.cardIds : [d.cardId]).map((x) => str(x, 200)).filter(Boolean).slice(0, 60);
        let n = 0;
        for (const id of ids) {
          const s = await db().collection(CARDS).doc(id).get();
          if (!s.exists) continue;
          if (who.role !== "admin" && (s.data().tutorIds || []).indexOf(who.uid) === -1) continue;
          await refreshCard(id); n++;
        }
        if (ids.length) { const s = await db().collection(CARDS).doc(ids[0]).get(); if (s.exists) await bumpCounts(s.data().cycleId); }
        return { refreshed: n };
      }
      case "saveSubject": return saveSubject(who, d);
      case "savePrincipal": return savePrincipal(who, d);
      case "setSignature": return applySignature(who, d);
      case "signAll": return signAll(who, d);
      case "release": return runRelease(who, d);
      case "close": {
        needAdmin(who);
        const id = str(d.cycleId, 80);
        await db().collection(CYCLES).doc(id).set({ status: d.reopen ? "open" : "closed", closedAt: d.reopen ? null : FV().serverTimestamp(), closedBy: who.uid, updatedAt: FV().serverTimestamp() }, { merge: true });
        return { ok: true };
      }
      case "settings": return saveSettings(who, d);
      /* Class positions: work them out again now (any period, released ones too), and/or
         show or hide them for families (hidden: true | false). */
      case "standings": {
        needAdmin(who);
        const id = str(d.cycleId, 80);
        const ref = db().collection(CYCLES).doc(id);
        if (!(await ref.get()).exists) throw new HttpsError("not-found", "That report period no longer exists.");
        if (typeof d.hidden === "boolean") await ref.set({ standingsHidden: d.hidden, updatedAt: FV().serverTimestamp() }, { merge: true });
        return computeStandings(id);
      }
      case "excludeStudent": return excludeStudent(who, d);
      case "sendUpdated": return sendUpdated(who, d);
      case "deliveries": {
        needAdmin(who);
        const snap = await db().collection(DELIV).where("cycleId", "==", str(d.cycleId, 80)).get();
        const c = { sent: 0, pending: 0, failed: 0, held: 0, gave_up: 0 };
        snap.docs.forEach((x) => { const s = x.data().status; if (s === "sending") c.pending++; else if (c[s] != null) c[s]++; });
        return c;
      }
      case "retry": {
        needAdmin(who);
        const snap = await db().collection(DELIV).where("cycleId", "==", str(d.cycleId, 80)).get();
        let n = 0;
        for (const x of snap.docs) {
          if (["failed", "gave_up"].indexOf(x.data().status) === -1) continue;
          await x.ref.update({ status: "pending", attempts: 0, nextAt: ts(E().now()) }); n++;
        }
        const r = await drain(str(d.cycleId, 80), Date.now() + 300 * 1000);
        return { requeued: n, ...r };
      }
      default: throw new HttpsError("invalid-argument", "Unknown report card action.");
    }
  }
);

exports.examReportCardPdf = onCall(
  { cors: true, region: W.LOCATION, timeoutSeconds: 60, memory: "512MiB" },
  async (request) => {
    if (!request.auth) throw new HttpsError("unauthenticated", "You must be signed in.");
    const id = str(request.data && request.data.cardId, 200);
    const snap = await db().collection(CARDS).doc(id).get();
    if (!snap.exists) throw new HttpsError("not-found", "That report card no longer exists.");
    const card = { id: snap.id, ...snap.data() };
    if (!(await mayRead(request.auth.uid, card))) throw new HttpsError("permission-denied", "This report card is not yours to open.");
    const cs = await db().collection(CYCLES).doc(card.cycleId).get();
    const cycle = cleanCycle(cs.exists ? cs.data() : {});
    const pdf = await pdfOfCard(card, cycle);
    return { fileName: fileName(cycle, card), base64: pdf.toString("base64") };
  }
);

exports.examReportCardSweep = onSchedule(
  { schedule: "every 5 minutes", timeZone: W.TIME_ZONE, region: W.LOCATION, secrets: W.SMTP_SECRETS, timeoutSeconds: 540, memory: "1GiB" },
  async () => {
    const r = await drain("", Date.now() + 480 * 1000);
    if (r.tried) console.log("reportCards sweep", JSON.stringify(r));
  }
);

/* A tutor grades (or changes) an exam paper: the open report cards of that student follow. */
exports.onExamGradedForReportCard = onDocumentWritten(
  { document: "classrooms/{cid}/exams/{eid}/submissions/{sid}", region: W.LOCATION },
  async (event) => {
    const before = event.data && event.data.before && event.data.before.exists ? event.data.before.data() : {};
    const after = event.data && event.data.after && event.data.after.exists ? event.data.after.data() : {};
    const sig = (x) => [x.status, x.grade, x.maxScore].join("|");
    if (sig(before) === sig(after)) return;
    const sid = event.params.sid;
    const snap = await db().collection(CARDS).where("studentId", "==", sid).where("released", "==", false).get();
    for (const d of snap.docs) {
      try { await refreshCard(d.id); await bumpCounts(d.data().cycleId); }
      catch (e) { console.warn("reportCards: refresh after grading failed", d.id, e.message || e); }
    }
  }
);

/* The desk switches a student between IGCSE and GCSE: their open cards follow at once
   (a GCSE student keeps only subjects with an exam given to them by name; an empty card goes). */
exports.onStudentQualificationForReportCard = onDocumentWritten(
  { document: "students/{sid}", region: W.LOCATION },
  async (event) => {
    const before = event.data && event.data.before && event.data.before.exists ? event.data.before.data() : null;
    const after = event.data && event.data.after && event.data.after.exists ? event.data.after.data() : null;
    if (!before || !after || W.isGcseStudent(before) === W.isGcseStudent(after)) return;
    const snap = await db().collection(CARDS).where("studentId", "==", event.params.sid).where("released", "==", false).get();
    const cycles = new Set();
    for (const d of snap.docs) {
      try { await refreshCard(d.id); cycles.add(d.data().cycleId); }
      catch (e) { console.warn("reportCards: refresh after IGCSE/GCSE change failed", d.id, e.message || e); }
    }
    for (const c of cycles) { try { await bumpCounts(c); } catch (e) { /* counts catch up on the next sync */ } }
  }
);

exports._internals = {
  infoOf, applyMarks, applySignature, manualMarks, cleanManual, saveSubject, saveSettings, gradeOf, descriptorOf, cleanCycle, checkCycle, marksFor, overallOf, statusOf, countsOf, submitProblem,
  inkOk, buildPdf, fileName, standingsOf, statOf, ordinal, shownStanding, computeStandings, buildCard, tutorFor, keepOldSubject, droppedOf, excludedOf, excludeStudent, refreshCard, examCounts, dayStartMs, dayEndMs, todayNairobi, drain, deliverOne, sendUpdated, cardId, SCALES, _setEnv
};
