/* =========================================================
   Paisley Studio: exam delivery ledger
   -----------------------------------------------------------
   Why this exists: onFlatExamPosted used to stamp the exam as
   "notified" first and then send every bell and email in one
   pass. When that pass failed part way (SMTP error, an attachment
   too big for the mail server, the 60-second function timeout on a
   big class, a deploy or outage), the people it had not reached yet
   were never tried again, and a failed email was never retried
   because its bell already existed. Parents were the last in line
   and the ones with the heaviest emails, so they lost out most.

   Now every person an exam goes to gets one row here:

     examDeliveries/{id}   (functions only; no client may read it)
       examPath, cid, eid, role: student | parent | tutor,
       recipientId, studentId, bellId, kind: posted | more,
       status: pending | sending | sent | failed | held | skipped | cancelled | gave_up,
       attempts, nextAt, leaseUntil, lastError, resent, sentAt

   The id is deterministic (same exam + person = same row), so a
   second enqueue never doubles anything. A row is only "sent" after
   the email really went out (or the person has no email address).
   Failed rows are retried with backoff by examDeliverySweep, which
   also picks up rows a crashed run left in "sending".

   Who gets what (unchanged): students a bell + "exam released, check
   with your parent" (no paper); each linked parent a bell + email
   WITH every paper attached; tutors a bell + "get ready to mark".
   A row tried more than once, or created by the catch-up, says in its
   email that it is a resend after a system downtime.

   Catch-up: the first sweep after this is deployed (once per
   CATCHUP_VERSION) queues every posted exam that is still open or
   upcoming for everyone in scope, marked as a resend. Admins can run
   it again (or as a dry run) with the examDeliveryCatchup callable.

   Every bell goes through the freeze check (bellOnce) and every email
   through sendEmail, so developer mode's freeze still holds them.
========================================================= */
const admin = require("firebase-admin");
const { onSchedule } = require("firebase-functions/v2/scheduler");
const { onCall, HttpsError } = require("firebase-functions/v2/https");
const W = require("./work-shared");
const { templates, examPapersOf } = require("./email-templates");

const COL = "examDeliveries";
const MAX_ATTEMPTS = 8;
const BACKOFF_MIN = [2, 10, 30, 60, 120, 240, 480, 720];
const LEASE_MS = 6 * 60 * 1000;
const ATTACH_LIMIT = 18 * 1024 * 1024;   /* mail servers refuse ~20-25 MB; above this the parent gets a portal link */
const CATCHUP_VERSION = "2026-11-29-downtime";
const STUDENT_AUDS = ["online", "remote", "tuition", "selfled"];

/* Swappable for tests. */
let env = null;
function E() {
  return env || {
    db: admin.firestore(),
    now: () => Date.now(),
    bell: W.bellOnce,
    send: W.sendEmail,
    parentsOf: W.parentsOfStudent,
    classroomOf: W.classroomOf,
    examTutors: W.examTutors,
    download: async (p) => {
      if (p.path) { const [buf] = await admin.storage().bucket().file(p.path).download(); return buf; }
      if (p.url) {
        const path = W.pathFromDownloadUrl(p.url);
        if (path) { const [buf] = await admin.storage().bucket().file(path).download(); return buf; }
        const resp = await fetch(p.url); if (!resp.ok) throw new Error("HTTP " + resp.status); return Buffer.from(await resp.arrayBuffer());
      }
      return null;
    }
  };
}
function _setEnv(e) { env = e; }
function ts(ms) { return admin.firestore.Timestamp.fromMillis(ms); }
function msOf(v) { const d = W.toDate(v); return d ? d.getTime() : 0; }
function isExists(e) { return e && (e.code === 6 || /ALREADY_EXISTS/i.test(String(e.message))); }

/* ---------------------------------------------------------
   Who: students of the exam's subject + Year + board on the given
   portals, plus those released by name. Subject ids are compared
   normalised (subjectKey), like resolveStudents: an exact compare
   used to miss students whose subject was stored as a name.
--------------------------------------------------------- */
async function studentsFor(exam, classroom, auds, ids) {
  const db = E().db;
  const out = new Map();
  const subjectId = exam.subjectId || (classroom && classroom.subjectId) || "";
  const keyStage = exam.keyStage || (classroom && classroom.keyStage) || "";
  const studentAuds = (auds || []).filter((a) => STUDENT_AUDS.indexOf(a) !== -1);
  if (studentAuds.length && subjectId && keyStage) {
    const yr = exam.year != null ? exam.year : (classroom ? classroom.year : null);
    const wantYear = yr != null && yr !== "" ? Number(yr) : null;
    const want = W.subjectKey(subjectId);
    const snap = await db.collection("students").where("keyStage", "==", keyStage).get();
    for (const doc of snap.docs) {
      const s = doc.data() || {};
      const subs = Array.isArray(s.subjects) ? s.subjects.map(W.subjectKey) : [];
      if (subs.indexOf(want) === -1) continue;
      if (wantYear != null && s.year != null && s.year !== "" && Number(s.year) !== wantYear) continue;
      if (["suspended", "pending"].indexOf(String(s.status || "").toLowerCase()) !== -1) continue;
      if (studentAuds.indexOf(W.studentAudience(s)) === -1) continue;
      if (classroom && W.studentBoard(s, subjectId) !== W.boardOf(classroom)) continue;
      if (exam.audience === "students" && (exam.recipients || []).indexOf(doc.id) === -1) continue;
      const row = { id: doc.id, ...s };
      if (W.workPredatesStudent(row, exam)) continue;   /* new students start fresh */
      if (!W.examReaches(row, exam)) continue;          /* GCSE: only exams given by name */
      out.set(doc.id, row);
    }
  }
  for (const sid of ids || []) {
    if (out.has(sid)) continue;
    const sd = await db.collection("students").doc(sid).get();
    if (sd.exists && String((sd.data() || {}).status || "").toLowerCase() !== "suspended") out.set(sid, { id: sid, ...sd.data() });
  }
  return out;
}

function entityOf(cid, eid) { return `${cid}/flat/${eid}`; }
function deliveryId(cid, eid, bellId) { return "fx_" + W.stableId(cid, eid, bellId); }

/* ---------------------------------------------------------
   Queue one row per person. Returns the refs it created (rows that
   already existed are left as they are, whatever their status).
   opts: { auds, ids, tutors: "first" | "more" | null, resent }
--------------------------------------------------------- */
async function enqueue(cid, eid, exam, opts) {
  const { db, now, parentsOf, classroomOf, examTutors } = E();
  const o = opts || {};
  const classroom = await classroomOf(cid);
  const entityId = entityOf(cid, eid);
  const key = W.stableId(entityId, "flatExamPosted");   /* same bell ids as before, so nobody gets a second bell */
  const path = `classrooms/${cid}/exams/${eid}`;
  const rows = [];
  const base = { examPath: path, cid, eid, examTitle: String(exam.title || "").slice(0, 200), resent: !!o.resent };

  const students = await studentsFor(exam, classroom, o.auds || [], o.ids || []);
  for (const s of students.values()) {
    rows.push(Object.assign({}, base, { role: "student", recipientId: s.id, studentId: s.id, bellId: `flatexam_${key}_${s.id}`, kind: "posted" }));
    for (const p of await parentsOf(s.id)) {
      rows.push(Object.assign({}, base, { role: "parent", recipientId: p.id, studentId: s.id, bellId: `flatexam_${key}_${p.id}_${s.id}`, kind: "posted" }));
    }
  }

  if (o.tutors === "first" || (o.tutors === "more" && students.size)) {
    const more = o.tutors === "more";
    const openAuds = STUDENT_AUDS.filter((a) => W.isVisibleTo(exam, a, "Published"));
    const given = more ? students : await studentsFor(exam, classroom, openAuds, Array.isArray(exam.releasedTo) ? exam.releasedTo : []);
    const names = Array.from(given.values()).map((s) => s.name || "A student").sort((a, b) => a.localeCompare(b)).slice(0, 300);
    const moreKey = more ? W.stableId(entityId, "moreStudents", Array.from(students.keys()).sort().join(",")) : "";
    for (const t of await examTutors(exam, classroom)) {
      rows.push(Object.assign({}, base, {
        role: "tutor", recipientId: t.id, studentId: null, kind: more ? "more" : "posted",
        bellId: more ? `flatexammore_${moreKey}_${t.id}` : `flatexam_${key}_${t.id}`, studentNames: names, studentCount: given.size
      }));
    }
  }

  const created = [];
  const at = ts(now());
  for (let i = 0; i < rows.length; i += 40) {
    await Promise.all(rows.slice(i, i + 40).map(async (r) => {
      const ref = db.collection(COL).doc(deliveryId(cid, eid, r.bellId));
      try {
        await ref.create(Object.assign(r, { status: "pending", attempts: 0, nextAt: at, createdAt: at }));
        created.push(ref);
      } catch (e) { if (!isExists(e)) throw e; }
    }));
  }
  return { created, total: rows.length };
}

/* ---------------------------------------------------------
   Deliver one row. Safe to call twice at once: a transaction leases
   the row, and only the holder of the lease sends.
--------------------------------------------------------- */
async function claim(ref) {
  const { db, now } = E();
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) return null;
    const d = snap.data() || {};
    const t = now();
    const due = (d.status === "pending" || d.status === "failed") && msOf(d.nextAt) <= t;
    const stale = d.status === "sending" && msOf(d.leaseUntil) <= t;
    if (!due && !stale) return null;
    const attempts = Number(d.attempts || 0) + 1;
    tx.update(ref, { status: "sending", attempts, leaseUntil: ts(t + LEASE_MS), lastTryAt: ts(t) });
    return Object.assign({}, d, { attempts });
  });
}

async function finish(ref, d, patch) {
  const { now } = E();
  const p = Object.assign({ leaseUntil: null }, patch);
  if (p.status === "failed") {
    if (d.attempts >= MAX_ATTEMPTS) p.status = "gave_up";
    else p.nextAt = ts(now() + BACKOFF_MIN[Math.min(d.attempts - 1, BACKOFF_MIN.length - 1)] * 60000);
  }
  if (p.status === "sent") p.sentAt = ts(now());
  await ref.update(p);
  return p.status;
}

/* Papers for one exam, downloaded once per run and shared by every parent. */
const paperCache = new Map();
async function papersFor(path, exam) {
  const list = examPapersOf(exam);
  const cacheKey = path + "|" + list.map((p) => p.path || p.url).join("|");
  if (paperCache.has(cacheKey)) return paperCache.get(cacheKey);
  const out = { files: [], failed: 0, count: list.length };
  let size = 0;
  for (let i = 0; i < list.length; i++) {
    const p = list[i];
    try {
      const buf = await E().download(p);
      if (!buf) { out.failed++; continue; }
      size += buf.length;
      let name = String(p.name || (list.length > 1 ? `Paper ${i + 1}.pdf` : "exam.pdf"));
      if (!/\.pdf$/i.test(name)) name += ".pdf";
      out.files.push({ filename: name, content: buf, contentType: "application/pdf" });
    } catch (e) { out.failed++; console.warn("exam delivery: could not download a paper for", path, e.message || e); }
  }
  out.tooBig = size > ATTACH_LIMIT;
  if (paperCache.size > 30) paperCache.clear();
  if (!out.failed) paperCache.set(cacheKey, out);   /* a failed download is tried again next time */
  return out;
}

async function loadPerson(role, uid) {
  const db = E().db;
  const col = role === "student" ? "students" : (role === "parent" ? "parentAccounts" : "tutorAccounts");
  const s = await db.collection(col).doc(uid).get();
  return s.exists ? { id: uid, ...s.data() } : null;
}

async function deliver(ref) {
  const d = await claim(ref);
  if (!d) return "not-due";
  const { db, bell, send } = E();
  try {
    const es = await db.doc(d.examPath).get();
    const exam = es.exists ? (es.data() || {}) : null;
    if (!exam || String(exam.status || "") !== "Published") return finish(ref, d, { status: "cancelled", lastError: "exam no longer published" });
    const person = await loadPerson(d.role, d.recipientId);
    if (!person) return finish(ref, d, { status: "skipped", lastError: "account not found" });
    const student = d.studentId ? (d.role === "student" ? person : await loadPerson("student", d.studentId)) : null;
    if (d.studentId && !student) return finish(ref, d, { status: "skipped", lastError: "student not found" });

    const resent = d.resent === true || d.attempts > 1;
    const again = resent ? " (Resent after a system downtime.)" : "";
    const examDate = W.toDate(exam.examDate);
    const entityId = entityOf(d.cid, d.eid);
    const classroom = d.role === "tutor" ? await E().classroomOf(d.cid) : null;
    let fields, mail;

    if (d.role === "student") {
      fields = { type: "exam_posted", title: "Exam released",
        message: `${exam.title || "An exam"} (${exam.subjectName || ""}) has been released. Check with your parent; you will be told when to hand it in.${again}`,
        relatedEntity: "exam", relatedEntityId: entityId, emailSent: !!person.email };
      mail = async () => { const t = templates.examPostedStudent({ student: person, exam, examDate, resent }); return send(person.email, t.subject, t.html, undefined, undefined, { area: "exams" }); };
    } else if (d.role === "parent") {
      fields = { type: "exam_posted", title: `New exam for ${student.name || "your child"}`,
        message: `${exam.title || "An exam"} (${exam.subjectName || ""})${examDate ? " on " + examDate.toLocaleDateString("en-GB") : ""}. The paper${examPapersOf(exam).length > 1 ? "s are" : " is"} in your email and in the Exams section.${again}`,
        relatedEntity: "exam", relatedEntityId: entityId, emailSent: !!person.email, extra: { studentId: student.id } };
      mail = async () => {
        const pp = await papersFor(d.examPath, exam);
        /* A paper that would not download: try again later, and after a few tries send the portal link instead. */
        if (pp.failed && d.attempts < 3) return { sent: false, reason: "paper download failed" };
        const attach = !pp.tooBig && pp.files.length > 0 && !pp.failed;
        const t = templates.examPostedParent({ parentName: person.name, student, exam, examDate, resent, attached: attach });
        return send(person.email, t.subject, t.html, attach ? pp.files : undefined, undefined, { area: "exams" });
      };
    } else {
      const more = d.kind === "more";
      const classLabel = W.classTag(exam.subjectName || "", classroom);
      const win = W.examWindow(exam);
      const n = Number(d.studentCount || (d.studentNames || []).length || 0);
      fields = { type: "exam_posted",
        title: more ? `${n} more student${n === 1 ? "" : "s"} given ${exam.title || "an exam"}` : `Exam released in ${classLabel || "your subject"}`,
        message: `${exam.title || "An exam"} (${classLabel}) ${more ? "was also given to" : "was released to"} ${n} student${n === 1 ? "" : "s"}. Opens: ${win.opens}. Closes: ${win.closes}. Get ready to mark: each submission arrives in the Classroom.${again}`,
        relatedEntity: "exam", relatedEntityId: entityId, emailSent: !!person.email, extra: W.boardExtra(classroom) };
      mail = async () => { const t = templates.examPostedTutor({ tutorName: person.name, exam, examDate, classLabel, students: d.studentNames || [], more, window: win, resent }); return send(person.email, t.subject, t.html, undefined, undefined, { area: "exams" }); };
    }

    /* The bell: made once (an earlier try may already have made it); held by the freeze = nothing at all. */
    const b = await bell(d.bellId, d.recipientId, d.role, fields);
    if (b === "held") return finish(ref, d, { status: "held", lastError: "held by developer mode" });
    if (!person.email) return finish(ref, d, { status: "sent", noEmail: true, bell: b });
    const r = await mail();
    if (r && r.sent) return finish(ref, d, { status: "sent", bell: b, lastError: null });
    if (r && r.held) return finish(ref, d, { status: "held", bell: b, lastError: "email held by developer mode" });
    return finish(ref, d, { status: "failed", bell: b, lastError: String((r && r.reason) || "email not sent").slice(0, 300) });
  } catch (e) {
    console.warn("exam delivery failed", ref.path || ref.id, e.message || e);
    return finish(ref, d, { status: "failed", lastError: String(e.message || e).slice(0, 300) });
  }
}

/* Deliver a list of rows, a few at a time, until the time budget runs out (the sweep picks up the rest). */
async function drain(refs, budgetMs) {
  const stopAt = E().now() + (budgetMs || 400000);
  const counts = {};
  for (let i = 0; i < refs.length; i += 4) {
    if (E().now() > stopAt) { counts.deferred = (counts.deferred || 0) + (refs.length - i); break; }
    const res = await Promise.all(refs.slice(i, i + 4).map((r) => deliver(r).catch(() => "error")));
    res.forEach((s) => { counts[s] = (counts[s] || 0) + 1; });
  }
  return counts;
}

/* Rows waiting to be (re)tried, oldest first by nature of the queue. Single-field queries only. */
async function dueRows(limit) {
  const { db, now } = E();
  const t = now();
  const out = [];
  for (const status of ["pending", "failed", "sending"]) {
    const snap = await db.collection(COL).where("status", "==", status).limit(limit || 400).get();
    snap.docs.forEach((doc) => {
      const d = doc.data() || {};
      if (status === "sending" ? msOf(d.leaseUntil) <= t : msOf(d.nextAt) <= t) out.push(doc.ref);
    });
  }
  return out;
}

/* ---------------------------------------------------------
   Catch-up: every posted exam that is still open or upcoming, queued
   for everyone in scope as a resend. Rows that already exist (sent by
   the new system) are left alone, so nobody gets it twice from here.
--------------------------------------------------------- */
function posted(exam) {
  if (!exam || String(exam.status || "") !== "Published" || !exam.audiences || typeof exam.audiences !== "object") return false;
  return STUDENT_AUDS.some((a) => exam.audiences[a] === true) || (Array.isArray(exam.releasedTo) && exam.releasedTo.length > 0);
}
function stillRelevant(exam, t) {
  const dl = msOf(exam.submissionDeadline);
  if (dl) return dl > t;
  const ed = msOf(exam.examDate);
  return !ed || ed > t - 30 * 86400000;
}

async function catchup(dryRun) {
  const { db, now } = E();
  const t = now();
  const report = { exams: 0, queued: 0, alreadyQueued: 0, skippedClosed: 0, list: [] };
  const classrooms = await db.collection("classrooms").get();
  for (const c of classrooms.docs) {
    const snap = await db.collection(`classrooms/${c.id}/exams`).where("status", "==", "Published").get();
    for (const doc of snap.docs) {
      const exam = doc.data() || {};
      if (!posted(exam)) continue;
      if (!stillRelevant(exam, t)) { report.skippedClosed++; continue; }
      report.exams++;
      const opts = {
        auds: STUDENT_AUDS.filter((a) => W.isVisibleTo(exam, a, "Published")),
        ids: Array.isArray(exam.releasedTo) ? exam.releasedTo : [],
        tutors: W.isVisibleTo(exam, "tutors", "Published") ? "first" : null,
        resent: true
      };
      if (dryRun) {
        const classroom = await E().classroomOf(c.id);
        const students = await studentsFor(exam, classroom, opts.auds, opts.ids);
        report.list.push({ path: doc.ref.path, title: exam.title || "", students: students.size });
        continue;
      }
      const r = await enqueue(c.id, doc.id, exam, opts);
      report.queued += r.created.length;
      report.alreadyQueued += r.total - r.created.length;
      report.list.push({ path: doc.ref.path, title: exam.title || "", queued: r.created.length });
    }
  }
  return report;
}

/* Runs the catch-up once per CATCHUP_VERSION; a lease stops two sweeps doing it together. */
async function catchupOnce() {
  const { db, now } = E();
  const ref = db.doc("serverConfig/examDelivery");
  const go = await db.runTransaction(async (tx) => {
    const s = await tx.get(ref);
    const d = s.exists ? (s.data() || {}) : {};
    if (d.catchupDone === CATCHUP_VERSION) return false;
    if (msOf(d.catchupLeaseUntil) > now()) return false;
    tx.set(ref, { catchupLeaseUntil: ts(now() + 8 * 60000) }, { merge: true });
    return true;
  });
  if (!go) return null;
  const report = await catchup(false);
  await ref.set({ catchupDone: CATCHUP_VERSION, catchupAt: ts(now()), catchupReport: { exams: report.exams, queued: report.queued, alreadyQueued: report.alreadyQueued }, catchupLeaseUntil: null }, { merge: true });
  console.log("exam delivery catch-up:", JSON.stringify({ exams: report.exams, queued: report.queued, alreadyQueued: report.alreadyQueued }));
  return report;
}

async function sweep() {
  let caught = null;
  try { caught = await catchupOnce(); } catch (e) { console.error("exam delivery catch-up failed:", e.message || e); }
  const refs = await dueRows(400);
  const counts = await drain(refs, 470000);
  if (refs.length) console.log("examDeliverySweep:", refs.length, "row(s)", JSON.stringify(counts));
  return { caught, counts };
}

/* ---------------------------------------------------------
   Exports
--------------------------------------------------------- */
exports.examDeliverySweep = onSchedule(
  { schedule: "every 5 minutes", region: W.LOCATION, timeZone: W.TIME_ZONE, secrets: W.SMTP_SECRETS, timeoutSeconds: 540, memory: "512MiB" },
  async () => { await sweep(); }
);

/* Admin: queue every open exam again as a resend (dryRun: only report who would get it), and see the ledger. */
exports.examDeliveryCatchup = onCall(
  { cors: true, region: W.LOCATION, timeoutSeconds: 300, memory: "512MiB" },
  async (request) => {
    if (!request.auth) throw new HttpsError("unauthenticated", "You must be signed in.");
    const a = await admin.firestore().collection("admins").doc(request.auth.uid).get();
    if (!a.exists) throw new HttpsError("permission-denied", "Admins only.");
    const dryRun = !(request.data && request.data.dryRun === false);
    const report = await catchup(dryRun);
    const db = admin.firestore();
    const stats = {};
    for (const s of ["pending", "sending", "failed", "gave_up", "held"]) stats[s] = (await db.collection(COL).where("status", "==", s).count().get()).data().count;
    return Object.assign({ dryRun }, report, { ledger: stats });
  }
);

exports.enqueue = enqueue;
exports.drain = drain;
exports._internals = { studentsFor, enqueue, deliver, drain, dueRows, catchup, catchupOnce, sweep, claim, posted, stillRelevant, deliveryId, _setEnv, CATCHUP_VERSION, COL };
