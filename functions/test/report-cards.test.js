// Run: cd functions && npm test        (node:test; no Firebase needed)
// Exam report cards: grades, marks from exams, submit checks, status, the PDF, emails and
// the delivery ledger (nobody is lost when an email fails).
process.env.GCLOUD_PROJECT = process.env.GCLOUD_PROJECT || "paisley-test";
const test = require("node:test");
const assert = require("node:assert/strict");
const X = require("../report-cards")._internals;
const { templates } = require("../email-templates");

const at = (d) => ({ toDate: () => new Date(d + "T09:00:00+03:00"), toMillis: () => Date.parse(d + "T09:00:00+03:00") });
const CYCLE = X.cleanCycle({ title: "End of Term 1 Report", term: "Term 1", academicYear: "2026/27", examType: "End of Term", from: "2026-11-23", to: "2026-12-04", principalName: "Sir Anthony Ngari" });
const STUDENT = { id: "s1", name: "Mesh Kamau", keyStage: "Key Stage 4 (Years 10-11) — IGCSE", year: 10, subjects: ["mathematics"] };
const exam = (id, data, subs) => ({ id, data: Object.assign({ status: "Published", examType: "End of Term", examDate: at("2026-11-25"), title: "Paper " + id, audiences: { online: true } }, data || {}), subs: new Map(Object.entries(subs || {})) });

test("grades on both scales, and the words for each band", () => {
  assert.equal(X.gradeOf(95, "letters"), "A*");
  assert.equal(X.gradeOf(80, "letters"), "A");
  assert.equal(X.gradeOf(39.9, "letters"), "U");
  assert.equal(X.gradeOf(72, "numbers"), "7");
  assert.equal(X.gradeOf(null, "letters"), "");
  assert.equal(X.descriptorOf(85), "Excellent");
  assert.equal(X.descriptorOf(40), "Needs support");
});

test("cycle settings: cleaned, and a period needs a title and dates in order", () => {
  const c = X.cleanCycle({ title: "  Mocks ", examType: "nonsense", scale: "x", years: ["10", "abc", 11] });
  assert.equal(c.title, "Mocks");
  assert.equal(c.examType, "all");
  assert.equal(c.scale, "letters");
  assert.deepEqual(c.years, [10, 11]);
  assert.equal(c.principalName, "Sir Anthony Ngari");
  assert.throws(() => X.checkCycle(X.cleanCycle({ title: "A" })), /first and last exam dates/);
  assert.throws(() => X.checkCycle(X.cleanCycle({ title: "A", from: "2026-12-05", to: "2026-12-01" })), /on or after/);
});

test("marks: only exams of the period's type and dates count; papers add up", () => {
  const exams = [
    exam("1", { maxScore: 50 }, { s1: { status: "Graded", grade: 40, maxScore: 50 } }),
    exam("2", {}, { s1: { status: "Graded", grade: 30, maxScore: 50 } }),
    exam("mid", { examType: "Midterm" }, { s1: { status: "Graded", grade: 1, maxScore: 50 } }),            // wrong type
    exam("old", { examDate: at("2026-10-01") }, { s1: { status: "Graded", grade: 1, maxScore: 50 } }),      // before the period
    exam("draft", { status: "Draft" }, { s1: { status: "Graded", grade: 1, maxScore: 50 } })               // never posted
  ];
  const m = X.marksFor(STUDENT, exams, CYCLE);
  assert.equal(m.markState, "marked");
  assert.equal(m.exams.length, 2);
  assert.equal(m.score, 70);
  assert.equal(m.max, 100);
  assert.equal(m.pct, 70);
  assert.equal(m.grade, "B");
});

test("marks: a paper not graded yet holds the subject; no exam at all is 'none'", () => {
  const ungraded = X.marksFor(STUDENT, [exam("1", {}, { s1: { status: "Submitted" } })], CYCLE);
  assert.equal(ungraded.markState, "ungraded");
  assert.equal(ungraded.pct, null);
  const none = X.marksFor(STUDENT, [], CYCLE);
  assert.equal(none.markState, "none");
  /* An exam released only to other students is not this student's. */
  const other = X.marksFor(STUDENT, [exam("1", { releasedTo: ["s9"], audiences: { online: false } }, {})], CYCLE);
  assert.equal(other.markState, "none");
});

test("submit checks: ungraded needs grading (or absent), a comment and a signature", () => {
  const base = { subjectName: "Mathematics", markState: "marked", comment: "", hasSignature: false };
  assert.match(X.submitProblem({ ...base, markState: "ungraded" }, "Mesh Kamau"), /Grade Mesh's paper in the Exams panel/);
  assert.match(X.submitProblem(base, "Mesh Kamau"), /Write your comment for Mesh/);
  assert.match(X.submitProblem({ ...base, comment: "Works hard and steadily." }, "Mesh"), /Sign/);
  assert.equal(X.submitProblem({ ...base, comment: "Works hard and steadily.", hasSignature: true }, "Mesh"), "");
  assert.equal(X.submitProblem({ ...base, hasCommentInk: true, hasSignature: true }, "Mesh"), "", "a handwritten comment counts");
  assert.equal(X.submitProblem({ ...base, markState: "ungraded", absent: true, comment: "Was unwell during the exam week.", hasSignature: true }, "Mesh"), "");
});

test("status: tutors, then the Principal, then ready, then released", () => {
  const card = { subjects: { a: { state: "submitted" }, b: { state: "draft" } }, principal: {} };
  assert.equal(X.statusOf(card), "tutors");
  card.subjects.b.state = "submitted";
  assert.equal(X.statusOf(card), "principal");
  card.principal = { signed: true, stamped: false };
  assert.equal(X.statusOf(card), "principal");
  card.principal.stamped = true;
  assert.equal(X.statusOf(card), "ready");
  card.released = true;
  assert.equal(X.statusOf(card), "released");
  assert.deepEqual(X.countsOf({ subjects: { a: { state: "submitted" }, b: { state: "draft" } } }), { subjects: 2, submitted: 1 });
});

test("overall: the mean of the marked subjects; absences do not count", () => {
  const o = X.overallOf({ a: { pct: 80 }, b: { pct: 60 }, c: { pct: null }, d: { pct: 10, absent: true } }, "letters");
  assert.equal(o.pct, 70);
  assert.equal(o.grade, "B");
  assert.equal(o.subjects, 2);
});

test("handwriting: only small PNG data URLs are accepted", () => {
  assert.equal(X.inkOk("data:image/png;base64,iVBORw0KGgo="), true);
  assert.equal(X.inkOk(null), true);
  assert.equal(X.inkOk("data:image/svg+xml;base64,PHN2Zz4="), false);
  assert.equal(X.inkOk("data:image/png;base64," + "A".repeat(300 * 1024)), false);
});

/* A tiny real PNG for signatures (1x1, transparent). */
const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
function sampleCard(n) {
  const subjects = {};
  for (let i = 0; i < (n || 3); i++) {
    subjects["s" + i] = {
      subjectId: "s" + i, subjectName: ["Mathematics", "English Language", "Physics", "Chemistry", "Biology", "Geography", "History", "Business"][i % 8] + (i >= 8 ? " " + i : ""),
      board: "cambridge", tutorName: "Ms Wanjiru", exams: [{ title: "Paper 1", score: 60 + i, max: 100, pct: 60 + i }],
      score: 60 + i, max: 100, pct: 60 + i, grade: "C", markState: "marked", state: "submitted", hasSignature: true, submittedByName: "Ms Wanjiru",
      comment: "Mesh has worked steadily this term and his algebra is much stronger. Keep practising past papers under timed conditions to build speed."
    };
  }
  return {
    id: "rc_x__s1", studentId: "s1", studentName: "Mesh Kamau", keyStage: STUDENT.keyStage, year: 10, boards: ["cambridge"],
    subjects, overall: X.overallOf(subjects, "letters"),
    principal: { remarks: "A good term. Keep it up, Mesh.", signed: true, stamped: true, stampDate: "2026-12-03", name: "Sir Anthony Ngari", title: "Principal" },
    released: true
  };
}

test("the PDF builds with logo, signatures and stamp, and runs onto more pages for many subjects", async () => {
  const { PDFDocument } = require("pdf-lib");
  const ink = { s0: { signature: PNG }, s1: { signature: PNG, commentInk: PNG }, principal: { signature: PNG } };
  const one = await X.buildPdf({ card: sampleCard(3), cycle: CYCLE, ink, generatedAt: new Date() });
  assert.ok(one.length > 8000);
  assert.ok((await PDFDocument.load(one)).getPageCount() <= 2);
  const many = await X.buildPdf({ card: sampleCard(11), cycle: CYCLE, ink, generatedAt: new Date() });
  assert.ok((await PDFDocument.load(many)).getPageCount() >= 3, "11 subjects run onto more pages");
  assert.equal(X.fileName(CYCLE, { studentName: "Mesh Kamau" }), "Mesh Kamau - Report card - End of Term 1 Report.pdf");
});

test("emails: tutors are asked to comment; students and parents get their marks", () => {
  const t = templates.reportCardTutors({ tutorName: "Ms Wanjiru", cycle: { ...CYCLE, tutorDeadline: "2026-12-10" }, students: 12 });
  assert.match(t.subject, /Report cards to complete/);
  assert.match(t.html, /12 of your students are waiting/);
  assert.match(t.html, /Submit for review/);
  const card = sampleCard(2);
  const p = templates.reportCardReleased({ audience: "parent", name: "Mrs Kamau", student: { name: "Mesh Kamau" }, cycle: CYCLE, card });
  assert.match(p.subject, /Mesh's report card/);
  assert.match(p.html, /Mathematics/);
  const s = templates.reportCardReleased({ audience: "student", student: { name: "Mesh Kamau" }, cycle: CYCLE, card, resent: true });
  assert.match(s.subject, /^\[Resent\] Your report card/);
  assert.doesNotMatch(t.html + p.html + s.html, /localhost/);
});

/* ---------------------------------------------------------- delivery ledger */
function fakeDb(seed) {
  const store = new Map(Object.entries(seed || {}));
  const exists = () => Object.assign(new Error("ALREADY_EXISTS"), { code: 6 });
  const val = (v) => (v && typeof v.toMillis === "function" ? v.toMillis() : v);
  const ref = (p) => ({
    path: p, id: p.split("/").pop(),
    get: async () => ({ exists: store.has(p), id: p.split("/").pop(), ref: ref(p), data: () => store.get(p) }),
    delete: async () => store.delete(p),
    create: async (d) => { if (store.has(p)) throw exists(); store.set(p, Object.assign({}, d)); },
    update: async (d) => store.set(p, Object.assign({}, store.get(p), d)),
    set: async (d, o) => store.set(p, o && o.merge ? Object.assign({}, store.get(p), d) : d),
    collection: (c) => coll(p + "/" + c)
  });
  const query = (col, filters, lim) => ({
    where: (f, op, v) => query(col, filters.concat([[f, op, v]]), lim),
    limit: (n) => query(col, filters, n),
    get: async () => {
      const docs = [];
      for (const [k, v] of store) {
        if (!k.startsWith(col + "/") || k.slice(col.length + 1).includes("/")) continue;
        const ok = filters.every(([f, op, x]) => {
          const a = val(v[f]), b = val(x);
          if (op === "<=") return a != null && a <= b;
          if (op === "array-contains") return Array.isArray(v[f]) && v[f].indexOf(x) !== -1;
          return a === b;
        });
        if (ok) docs.push({ id: k.split("/").pop(), ref: ref(k), data: () => store.get(k) });
      }
      return { docs: lim ? docs.slice(0, lim) : docs, size: docs.length };
    }
  });
  const coll = (col) => Object.assign(query(col, [], 0), { doc: (id) => ref(col + "/" + id) });
  return {
    store, collection: coll,
    batch: () => { const ops = []; return { delete: (r) => ops.push(() => store.delete(r.path)), set: (r, d, o) => ops.push(() => r.set(d, o)), commit: async () => { for (const f of ops) await f(); } }; },
    runTransaction: async (fn) => fn({ get: (r) => r.get(), update: (r, p) => r.update(p), set: (r, d, o) => r.set(d, o) })
  };
}

function world(opts) {
  const o = opts || {};
  let t = Date.parse("2026-12-03T10:00:00Z");
  const card = sampleCard(2);
  const seed = {
    "reportCycles/rc_x": { ...CYCLE, status: "open" },
    "reportCards/rc_x__s1": { ...card, cycleId: "rc_x" },
    "reportCards/rc_x__s1/ink/principal": { signature: PNG },
    "students/s1": { name: "Mesh Kamau", email: "s1@x", studentType: undefined },
    "parentAccounts/p1": { name: "Mrs Kamau", email: "p1@x" },
    "reportCardDeliveries/a": { cardId: "rc_x__s1", cycleId: "rc_x", studentId: "s1", role: "student", recipientId: "s1", status: "pending", attempts: 0, nextAt: { toMillis: () => t } },
    "reportCardDeliveries/b": { cardId: "rc_x__s1", cycleId: "rc_x", studentId: "s1", role: "parent", recipientId: "p1", status: "pending", attempts: 0, nextAt: { toMillis: () => t } }
  };
  const db = fakeDb(seed);
  const sent = [], bells = new Set();
  X._setEnv({
    db, now: () => t,
    bell: async (id) => { if (o.hold) return "held"; if (bells.has(id)) return "exists"; bells.add(id); return "created"; },
    send: async (to, subject, html, att) => {
      if (o.failFor && o.failFor.has(to)) { o.failFor.delete(to); return { sent: false, reason: "SMTP 421" }; }
      sent.push({ to, subject, html, att: att || [] }); return { sent: true };
    },
    parentsOf: async () => [{ id: "p1" }]
  });
  return { db, sent, bells, advance: (ms) => { t += ms; } };
}

test("release delivery: student and parent each get the PDF once", async () => {
  const w = world();
  const r = await X.drain("rc_x", Date.now() + 60000);
  assert.equal(r.sent, 2);
  assert.deepEqual(w.sent.map((m) => m.to).sort(), ["p1@x", "s1@x"]);
  w.sent.forEach((m) => { assert.equal(m.att.length, 1); assert.match(m.att[0].filename, /Report card/); assert.ok(m.att[0].content.length > 5000); });
  assert.equal(w.db.store.get("reportCardDeliveries/a").status, "sent");
  const again = await X.drain("rc_x", Date.now() + 60000);
  assert.equal(again.tried, 0, "sent rows are never tried again");
});

test("release delivery: a failed email is retried later and marked as a resend", async () => {
  const w = world({ failFor: new Set(["p1@x"]) });
  await X.drain("rc_x", Date.now() + 60000);
  const row = w.db.store.get("reportCardDeliveries/b");
  assert.equal(row.status, "failed");
  assert.equal(row.attempts, 1);
  w.advance(3 * 60000);
  await X.drain("", Date.now() + 60000);
  const mail = w.sent.find((m) => m.to === "p1@x");
  assert.ok(mail, "the parent gets it on the retry even though the bell already exists");
  assert.match(mail.subject, /^\[Resent\]/);
  assert.equal(w.db.store.get("reportCardDeliveries/b").status, "sent");
});

test("release delivery: developer mode's freeze holds it (nothing sent, nothing retried)", async () => {
  const w = world({ hold: true });
  await X.drain("rc_x", Date.now() + 60000);
  assert.equal(w.sent.length, 0);
  assert.equal(w.db.store.get("reportCardDeliveries/a").status, "held");
});

test("a mark refresh keeps the tutor's draft and every submitted subject, and drops a subject no longer taken", async () => {
  const db = fakeDb({
    "reportCards/c1": {
      cycleId: "rc_x", studentId: "s1", studentName: "Mesh", released: false, principal: { signed: false },
      subjects: {
        mathematics: { subjectName: "Mathematics", tutorId: "t1", markState: "ungraded", pct: null, state: "draft", comment: "Draft words kept here", hasSignature: true },
        physics: { subjectName: "Physics", tutorId: "t2", markState: "marked", pct: 50, grade: "D", state: "submitted", comment: "Signed already" },
        french: { subjectName: "French", tutorId: "t3", markState: "none", state: "pending" }
      }
    }
  });
  X._setEnv({ db, now: () => Date.now() });
  const fresh = { studentName: "Mesh Kamau", keyStage: "KS4", year: 10, principal: {}, subjects: {
    mathematics: { subjectName: "Mathematics", tutorId: "t1", markState: "marked", pct: 80, grade: "A", score: 40, max: 50, exams: [], state: "pending", comment: "" },
    physics: { subjectName: "Physics", tutorId: "t2", markState: "marked", pct: 99, grade: "A*", state: "pending", comment: "" }
  } };
  const out = await X.applyMarks(db.collection("reportCards").doc("c1"), fresh, CYCLE);
  const m = out.subjects.mathematics;
  assert.equal(m.pct, 80, "the new grade lands");
  assert.equal(m.grade, "A");
  assert.equal(m.comment, "Draft words kept here", "the draft comment survives");
  assert.equal(m.state, "draft");
  assert.equal(out.subjects.physics.pct, 50, "a submitted subject keeps the marks it was signed with");
  assert.equal(out.subjects.french, undefined, "a subject the student no longer takes is dropped");
  assert.deepEqual(out.tutorIds.sort(), ["t1", "t2"]);
  assert.equal(out.status, "tutors");
  assert.equal(db.store.get("reportCards/c1").cycleInfo.title, CYCLE.title, "the card carries the period details students need");
});

/* ---- Tutor work on a card: sign once, save, submit all, a score typed in by hand ---- */
function tutorWorld() {
  const sub = (name, tutorId, extra) => Object.assign({ subjectName: name, tutorId, tutorName: tutorId === "t1" ? "Ms Wanjiru" : "Mr Otieno", markState: "marked", score: 40, max: 50, pct: 80, grade: "A", exams: [], state: "pending", comment: "", hasSignature: false }, extra || {});
  const db = fakeDb({
    "reportCycles/rc_x": { ...CYCLE, status: "open" },
    "reportCards/rc_x__s1": {
      cycleId: "rc_x", studentId: "s1", studentName: "Mesh Kamau", released: false, principal: { signed: false },
      subjects: {
        mathematics: sub("Mathematics", "t1"),
        physics: sub("Physics", "t1"),
        chemistry: sub("Chemistry", "t1", { markState: "none", score: null, max: null, pct: null, grade: "" }),
        biology: sub("Biology", "t1", { state: "submitted", comment: "Signed before", hasSignature: true }),
        english: sub("English", "t2")
      }
    },
    "reportCards/rc_x__s1/ink/biology": { signature: "data:image/png;base64,T0xE" }
  });
  X._setEnv({ db, now: () => Date.parse("2026-12-03T10:00:00Z") });
  return db;
}
const T1 = { uid: "t1", role: "tutor", name: "Ms Wanjiru" };
const SIG = "data:image/png;base64,U0lHTg==";

test("sign once: one signature goes on every open subject of that tutor, never on another tutor's or a submitted one", async () => {
  const db = tutorWorld();
  await X.saveSubject(T1, { action: "draft", cardId: "rc_x__s1", subjectKey: "mathematics", comment: "Strong algebra this term, keep it up.", signature: SIG });
  const card = db.store.get("reportCards/rc_x__s1");
  ["mathematics", "physics", "chemistry"].forEach((k) => {
    assert.equal(card.subjects[k].hasSignature, true, k + " is signed");
    assert.equal(db.store.get("reportCards/rc_x__s1/ink/" + k).signature, SIG);
  });
  assert.equal(card.subjects.physics.comment, "", "only the signature travels, not the comment");
  assert.equal(card.subjects.english.hasSignature, false, "another tutor's subject is left alone");
  assert.equal(db.store.get("reportCards/rc_x__s1/ink/english"), undefined);
  assert.equal(db.store.get("reportCards/rc_x__s1/ink/biology").signature, "data:image/png;base64,T0xE", "a submitted subject keeps the signature it was submitted with");
  assert.equal(card.subjects.mathematics.state, "draft");
});

test("submit all: every finished subject goes in at once; the unfinished ones are listed with the reason", async () => {
  const db = tutorWorld();
  await X.saveSubject(T1, { action: "draft", cardId: "rc_x__s1", subjectKey: "physics", comment: "Careful, accurate practical work.", signature: SIG });
  const r = await X.saveSubject(T1, { action: "submit", all: true, cardId: "rc_x__s1", subjectKey: "mathematics", comment: "Strong algebra this term, keep it up.", signature: SIG });
  assert.deepEqual(r.submitted.sort(), ["mathematics", "physics"]);
  assert.deepEqual(r.left.map((l) => l.key), ["chemistry"]);
  assert.match(r.left[0].why, /comment/);
  const card = db.store.get("reportCards/rc_x__s1");
  assert.equal(card.subjects.mathematics.state, "submitted");
  assert.equal(card.subjects.physics.state, "submitted");
  assert.equal(card.subjects.chemistry.state, "draft");
  assert.equal(card.subjects.english.state, "pending");
  /* Nothing complete at all: the tutor is told why, nothing changes state. */
  await assert.rejects(X.saveSubject(T1, { action: "submit", all: true, cardId: "rc_x__s1", subjectKey: "chemistry", comment: "short" }), /comment/);
});

test("a score typed in for a subject with no exam is graded, kept through mark refreshes, and gives way to a real exam", async () => {
  const db = tutorWorld();
  await X.saveSubject(T1, { action: "draft", cardId: "rc_x__s1", subjectKey: "chemistry", manual: { score: 34, max: 50 } });
  let c = db.store.get("reportCards/rc_x__s1").subjects.chemistry;
  assert.equal(c.markState, "manual");
  assert.equal(c.pct, 68);
  assert.equal(c.grade, "C");
  assert.equal(c.score, 34);
  /* typing a score where an exam exists is refused */
  await assert.rejects(X.saveSubject(T1, { action: "draft", cardId: "rc_x__s1", subjectKey: "mathematics", manual: { score: 10, max: 50 } }), /Exams panel/);
  const fresh = (state) => ({ studentName: "Mesh Kamau", principal: {}, subjects: {
    chemistry: { subjectName: "Chemistry", tutorId: "t1", exams: state === "marked" ? [{ title: "P1", score: 45, max: 50 }] : [], score: state === "marked" ? 45 : null, max: state === "marked" ? 50 : null, pct: state === "marked" ? 90 : null, grade: state === "marked" ? "A*" : "", markState: state, state: "pending" }
  } });
  const ref = db.collection("reportCards").doc("rc_x__s1");
  let out = await X.applyMarks(ref, fresh("none"), CYCLE);
  assert.equal(out.subjects.chemistry.pct, 68, "a refresh with still no exam keeps the typed score");
  assert.equal(out.subjects.chemistry.markState, "manual");
  out = await X.applyMarks(ref, fresh("marked"), CYCLE);
  assert.equal(out.subjects.chemistry.pct, 90, "a graded exam in the period wins");
  assert.equal(out.subjects.chemistry.markState, "marked");
  /* typing a score where an exam exists is refused; bad numbers are refused */
  assert.throws(() => X.cleanManual({ score: 60, max: 50 }), /more than 50/);
  assert.throws(() => X.cleanManual({ score: "", max: 50 }), /number/);
  assert.deepEqual(X.cleanManual({ score: "7", max: "" }), { score: 7, max: 100 });
  /* clearing the typed score */
  const db2 = tutorWorld();
  await X.saveSubject(T1, { action: "draft", cardId: "rc_x__s1", subjectKey: "chemistry", manual: { score: 34, max: 50 } });
  await X.saveSubject(T1, { action: "draft", cardId: "rc_x__s1", subjectKey: "chemistry", manual: null });
  c = db2.store.get("reportCards/rc_x__s1").subjects.chemistry;
  assert.equal(c.markState, "none");
  assert.equal(c.pct, null);
});

test("the desk edits a period: details reach every unreleased card, a new scale re-letters grades, comments stay", async () => {
  const db = tutorWorld();
  db.store.set("reportCards/rc_x__s2", { cycleId: "rc_x", studentId: "s2", released: true, cycleTitle: "Old", subjects: { mathematics: { pct: 80, grade: "A", state: "submitted" } }, principal: {} });
  await X.saveSubject(T1, { action: "draft", cardId: "rc_x__s1", subjectKey: "mathematics", comment: "Strong algebra this term, keep it up.", signature: SIG });
  const r = await X.saveSettings({ uid: "a1", role: "admin", name: "Desk" }, { cycleId: "rc_x", patch: { title: "End of Term 1 Report 2026", scale: "numbers", principalName: "Dr A. Ngari", nextTermBegins: "2027-01-06" } });
  assert.equal(r.marksRecalculated, false, "the same exams: nothing to recalculate");
  const card = db.store.get("reportCards/rc_x__s1");
  assert.equal(card.cycleTitle, "End of Term 1 Report 2026");
  assert.equal(card.cycleInfo.nextTermBegins, "2027-01-06");
  assert.equal(card.subjects.mathematics.grade, "8", "80% on the 9-1 scale");
  assert.equal(card.subjects.biology.grade, "8", "submitted subjects are re-lettered too; the percentage never changes");
  assert.equal(card.subjects.mathematics.comment, "Strong algebra this term, keep it up.");
  assert.equal(card.principal.name, "Dr A. Ngari");
  assert.equal(db.store.get("reportCycles/rc_x").scale, "numbers");
  assert.equal(db.store.get("reportCards/rc_x__s2").cycleTitle, "Old", "a released card keeps what families received");
  await assert.rejects(X.saveSettings({ uid: "t1", role: "tutor" }, { cycleId: "rc_x", patch: {} }), /Studio Desk/);
  await assert.rejects(X.saveSettings({ uid: "a1", role: "admin" }, { cycleId: "rc_x", patch: { from: "2026-12-09", to: "2026-12-01" } }), /on or after/);
});

test("the callable: Save, Submit and Edit reach saveSubject (new pages send step, older pages sent the step as the action)", async () => {
  const fn = require("../report-cards").examReportCards;
  const run = (data) => fn.run({ auth: { uid: "t1" }, data });
  const db = tutorWorld();
  db.store.set("tutorAccounts/t1", { name: "Ms Wanjiru", status: "Active" });
  const r1 = await run({ action: "saveSubject", step: "draft", cardId: "rc_x__s1", subjectKey: "mathematics", comment: "Strong algebra this term, keep it up.", signature: SIG });
  assert.equal(r1.state, "draft");
  const r2 = await run({ action: "saveSubject", step: "submit", all: true, cardId: "rc_x__s1", subjectKey: "mathematics", comment: "Strong algebra this term, keep it up.", signature: SIG });
  assert.deepEqual(r2.submitted, ["mathematics"]);
  const r3 = await run({ action: "saveSubject", step: "withdraw", cardId: "rc_x__s1", subjectKey: "mathematics" });
  assert.equal(r3.state, "draft");
  /* a page still running the old script */
  const r4 = await run({ action: "submit", cardId: "rc_x__s1", subjectKey: "mathematics", comment: "Strong algebra this term, keep it up.", signature: SIG });
  assert.deepEqual(r4.submitted, ["mathematics"]);
  await assert.rejects(run({ action: "nonsense" }), /Unknown report card action/);
});

test("My signature: saved once, it goes on every open subject the tutor teaches on every unreleased card, nothing else changes", async () => {
  const db = tutorWorld();
  const card = db.store.get("reportCards/rc_x__s1");
  card.tutorIds = ["t1", "t2"];
  card.subjects.mathematics.comment = "Kept exactly as written.";
  db.store.set("reportCards/rc_x__s2", { cycleId: "rc_x", studentId: "s2", released: false, tutorIds: ["t1"], principal: {}, subjects: { mathematics: { subjectName: "Mathematics", tutorId: "t1", state: "pending", markState: "marked", pct: 70 } } });
  db.store.set("reportCards/rc_x__s3", { cycleId: "rc_x", studentId: "s3", released: true, tutorIds: ["t1"], principal: {}, subjects: { mathematics: { subjectName: "Mathematics", tutorId: "t1", state: "submitted" } } });
  db.store.set("reportCycles/rc_old", { ...CYCLE, status: "closed" });
  db.store.set("reportCards/rc_old__s1", { cycleId: "rc_old", studentId: "s1", released: false, tutorIds: ["t1"], principal: {}, subjects: { mathematics: { tutorId: "t1", state: "pending" } } });
  const r = await X.applySignature(T1, { signature: SIG });
  assert.equal(r.cards, 2);
  assert.equal(r.subjects, 4, "mathematics, physics, chemistry on s1 and mathematics on s2");
  assert.equal(db.store.get("reportSignatures/t1").signature, SIG, "saved for next time");
  const c1 = db.store.get("reportCards/rc_x__s1");
  ["mathematics", "physics", "chemistry"].forEach((k) => { assert.equal(c1.subjects[k].hasSignature, true); assert.equal(db.store.get("reportCards/rc_x__s1/ink/" + k).signature, SIG); });
  assert.equal(c1.subjects.mathematics.comment, "Kept exactly as written.");
  assert.equal(c1.subjects.english.hasSignature, false, "another tutor's subject is untouched");
  assert.equal(c1.subjects.biology.state, "submitted");
  assert.equal(db.store.get("reportCards/rc_x__s1/ink/biology").signature, "data:image/png;base64,T0xE");
  assert.equal(db.store.get("reportCards/rc_x__s2").subjects.mathematics.hasSignature, true);
  assert.equal(db.store.get("reportCards/rc_x__s3/ink/mathematics"), undefined, "a released card is never changed");
  assert.equal(db.store.get("reportCards/rc_old__s1/ink/mathematics"), undefined, "a closed period is never changed");
  await assert.rejects(X.applySignature(T1, {}), /Sign in the box/);
});

test("the desk marks a student as not having done the exams: the card and its ink go, and refreshes never bring it back", async () => {
  const db = tutorWorld();
  const ADMIN = { uid: "a1", role: "admin", name: "Desk" };
  await assert.rejects(X.excludeStudent(T1, { cycleId: "rc_x", studentId: "s1" }), /Studio Desk/);
  const r = await X.excludeStudent(ADMIN, { cycleId: "rc_x", studentId: "s1" });
  assert.equal(r.removed, true);
  assert.equal(db.store.has("reportCards/rc_x__s1"), false, "the card is gone");
  assert.equal(db.store.has("reportCards/rc_x__s1/ink/biology"), false, "and its handwriting");
  const cyc = db.store.get("reportCycles/rc_x");
  assert.equal(cyc.excluded.s1.name, "Mesh Kamau");
  assert.equal(X.excludedOf(cyc, "s1"), true);
  assert.equal(X.excludedOf(cyc, "s2"), false);
  /* a card that somehow came back (an old sync in flight) is removed by the next refresh */
  db.store.set("reportCards/rc_x__s1", { cycleId: "rc_x", studentId: "s1", released: false, subjects: {} });
  db.store.set("students/s1", { name: "Mesh Kamau" });
  assert.equal(await X.refreshCard("rc_x__s1"), null);
  assert.equal(db.store.has("reportCards/rc_x__s1"), false);
  /* a released card stays with the family */
  db.store.set("reportCards/rc_x__s2", { cycleId: "rc_x", studentId: "s2", released: true, subjects: {} });
  await assert.rejects(X.excludeStudent(ADMIN, { cycleId: "rc_x", studentId: "s2" }), /already been released/);
  assert.equal(db.store.has("reportCards/rc_x__s2"), true);
});

/* ---------------------------------------------------------- class standing */
test("class standing: ranked in the Year group and the Key Stage, ties share a place, absent subjects are not ranked", () => {
  const KS = "Key Stage 3 (Years 7-9)";
  const mk = (id, year, maths, eng) => ({ id, keyStage: KS, year, subjects: {
    maths: maths === "ABS" ? { pct: 10, absent: true } : { pct: maths },
    ...(eng != null ? { english: { pct: eng } } : {})
  } });
  const cards = [mk("a", 9, 90, 70), mk("b", 9, 80, 70), mk("c", 9, 80, 50), mk("d", 9, "ABS", 60), mk("e", 8, 95, null)];
  const st = X.standingsOf(cards, false);
  /* maths in Year 9: a 90, b 80, c 80 (d absent) -> 1, 2, 2 of 3 */
  assert.deepEqual([st.get("a"), st.get("b"), st.get("c")].map((x) => x.subjects.maths.year.position), [1, 2, 2]);
  assert.equal(st.get("a").subjects.maths.year.of, 3);
  assert.equal(st.get("a").subjects.maths.year.mean, 83.3);
  assert.equal(st.get("d").subjects.maths, undefined, "an absent subject is not ranked");
  /* the Year 8 student joins the Key Stage ranking only */
  assert.equal(st.get("e").subjects.maths.year.of, 1);
  assert.equal(st.get("a").subjects.maths.keyStage.position, 2);
  assert.equal(st.get("a").subjects.maths.keyStage.of, 4);
  /* overall: a 80, b 75, c 65, d 60 in Year 9 */
  assert.deepEqual(["a", "b", "c", "d"].map((k) => st.get(k).year.position), [1, 2, 3, 4]);
  assert.equal(st.get("a").yearLabel, "Year 9");
  assert.equal(st.get("a").keyStageLabel, "KS3");
  assert.equal(X.ordinal(1) + X.ordinal(2) + X.ordinal(3) + X.ordinal(11) + X.ordinal(22), "1st2nd3rd11th22nd");
  assert.equal(X.shownStanding({ standing: { hidden: true } }), null);
  assert.ok(X.shownStanding({ standing: st.get("a") }));
});

test("standing shows on the PDF and in the family email, and not when the desk hides it", async () => {
  const card = sampleCard(3);
  const peers = [card, { ...sampleCard(3), id: "rc_x__s2", studentId: "s2" }];
  Object.values(peers[1].subjects).forEach((s) => { s.pct = 90; });
  card.standing = X.standingsOf(peers, false).get(card.id);
  assert.equal(card.standing.subjects.s0.year.position, 2);
  const pdf = await X.buildPdf({ card, cycle: CYCLE, ink: {}, generatedAt: new Date() });
  assert.ok(pdf.length > 8000);
  const p = templates.reportCardReleased({ audience: "parent", name: "Mrs Kamau", student: { name: "Mesh Kamau" }, cycle: CYCLE, card });
  assert.match(p.html, /2nd of 2 in Year 10/);
  assert.match(p.html, /POSITION \(YEAR 10\)/);
  const hidden = templates.reportCardReleased({ audience: "parent", name: "Mrs Kamau", student: { name: "Mesh Kamau" }, cycle: CYCLE, card: { ...card, standing: { ...card.standing, hidden: true } } });
  assert.doesNotMatch(hidden.html, /POSITION|2nd of 2/);
});

test("updated report cards: released cards go again to student and parents with the new PDF, once per press", async () => {
  const w = world();
  await X.drain("rc_x", Date.now() + 60000);
  assert.equal(w.sent.length, 2, "the first release");
  const card = w.db.store.get("reportCards/rc_x__s1");
  w.db.store.set("reportCards/rc_x__s1", { ...card, released: true });
  w.db.store.set("reportCards/rc_x__s2", { ...card, studentId: "s2", released: false });
  const admin = { uid: "desk", role: "admin" };
  const r = await X.sendUpdated(admin, { cycleId: "rc_x", round: "r1" });
  assert.equal(r.cards, 1, "only released cards are sent");
  assert.equal(r.sent, 2);
  const upd = w.sent.slice(2);
  assert.deepEqual(upd.map((m) => m.to).sort(), ["p1@x", "s1@x"]);
  upd.forEach((m) => { assert.match(m.subject, /^Updated: /); assert.match(m.html, /updated copy/); assert.equal(m.att.length, 1); });
  assert.ok(w.db.store.get("reportCards/rc_x__s1").familyUpdate, "the card records the update for the family screen");
  const again = await X.sendUpdated(admin, { cycleId: "rc_x", round: "r1" });
  assert.equal(again.sent, 0, "the same press never sends twice");
  assert.equal(w.sent.length, 4);
  await assert.rejects(X.sendUpdated(admin, { cycleId: "rc_x", cardIds: ["rc_x__s2"], round: "r2" }), /No released report cards/);
  await assert.rejects(X.sendUpdated({ uid: "t1", role: "tutor" }, { cycleId: "rc_x", round: "r3" }));
});
