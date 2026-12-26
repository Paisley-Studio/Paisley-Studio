/* =========================================================
   Paisley Studio: Guardian Diary (server side)
   -----------------------------------------------------------
   Parents mark their child's work as seen, and may comment, in
   guardianDiary/{parentUid}_{studentId}_{stage}_{itemPath with / as ~}
   (written by parents themselves; see firestore.rules). Staff never read
   the collection directly: this callable checks who they are.

   guardianDiary (callable), data.mode:
     "classes"   the classes the caller may look at (admin: all; tutor: the
                 subject, Key Stage and board they teach)
     "comments"  the latest parent comments in those classes
     "report"    { cid, days }: every piece of work set in that class in the
                 last `days` days, each student who may see it, their linked
                 parents, and when each parent saw the work and the marking

   onGuardianDiaryWritten: a new or changed comment rings the bell of the
   tutors who teach that class and of every admin (type diary_message, so
   developer mode's freeze treats it as a message).
========================================================= */
const admin = require("firebase-admin");
const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { onDocumentWritten } = require("firebase-functions/v2/firestore");
const W = require("./work-shared");

const COL = "guardianDiary";
const STUDENT_AUDS = ["online", "remote", "tuition", "selfled"];

function ms(v) { const d = W.toDate(v); return d ? d.getTime() : 0; }
function iso(v) { const d = W.toDate(v); return d ? d.toISOString() : null; }

/* Who is calling: { role: "admin" } or { role: "tutor", tutor }. */
async function whoIs(db, uid) {
  if ((await db.collection("admins").doc(uid).get()).exists) return { role: "admin" };
  const t = await db.collection("tutorAccounts").doc(uid).get();
  if (t.exists) {
    const d = t.data() || {};
    if (["suspended", "pending"].indexOf(String(d.status || "").toLowerCase()) === -1) return { role: "tutor", tutor: { id: uid, ...d } };
  }
  throw new HttpsError("permission-denied", "Only tutors and the Studio Desk can open the Guardian Diary.");
}

/* Does this tutor teach this class (subject, Key Stage, board)? */
function teaches(tutor, c) {
  const subs = (Array.isArray(tutor.subjects) ? tutor.subjects : []).map(W.subjectKey);
  if (subs.indexOf(W.subjectKey(c.subjectId)) === -1) return false;
  const ks = Array.isArray(tutor.keyStages) ? tutor.keyStages : [];
  if (ks.length && c.keyStage && ks.indexOf(c.keyStage) === -1) return false;
  return W.tutorTeachesBoard(tutor, c);
}

async function classesFor(db, who) {
  const snap = await db.collection("classrooms").get();
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }))
    .filter((c) => c.subjectId && (who.role === "admin" || teaches(who.tutor, c)))
    .map((c) => ({ id: c.id, subjectId: c.subjectId, subjectName: c.subjectName || c.subjectId, keyStage: c.keyStage || "", year: c.year != null ? c.year : null, board: c.board || null }))
    .sort((a, b) => String(a.subjectName).localeCompare(String(b.subjectName)) || String(a.keyStage).localeCompare(String(b.keyStage)) || Number(a.year || 0) - Number(b.year || 0));
}

function postedAt(item) {
  let best = 0;
  const pub = item.publication || {};
  Object.keys(pub).forEach((a) => { best = Math.max(best, ms(pub[a] && pub[a].publishedAt)); });
  (Array.isArray(item.releaseLog) ? item.releaseLog : []).forEach((r) => { best = Math.max(best, ms(r && r.at)); });
  return best || ms(item.publishedAt) || ms(item.createdAt);
}
function postedAnywhere(item) {
  return STUDENT_AUDS.some((a) => W.itemPostedTo(item, a)) || (Array.isArray(item.releasedTo) && item.releasedTo.length > 0);
}
function pathKey(p) { return String(p).replace(/\//g, "~"); }
function marked(sub, isExam) { return !!sub && sub.status === "Graded" && !(isExam && sub.released === false); }

async function report(db, cid, days) {
  const classroom = await W.classroomOf(cid);
  if (!classroom) throw new HttpsError("not-found", "That class no longer exists.");
  const since = Date.now() - days * 86400000;

  /* Work in the class: homework and classwork in every topic, and the class's exams. */
  const work = [];
  const topics = await db.collection(`classrooms/${cid}/topics`).get();
  await Promise.all(topics.docs.map(async (t) => {
    const [as, ls] = await Promise.all([
      db.collection(`classrooms/${cid}/topics/${t.id}/assignments`).get(),
      db.collection(`classrooms/${cid}/topics/${t.id}/lessons`).where("status", "==", "published").get()
    ]);
    as.docs.forEach((d) => work.push({ ref: d.ref, kind: d.data().isClasswork ? "classwork" : "homework", topicTitle: t.data().title || "", data: d.data() }));
    ls.docs.forEach((d) => work.push({ ref: d.ref, kind: "classwork", topicTitle: t.data().title || "", data: d.data() }));
  }));
  (await db.collection(`classrooms/${cid}/exams`).where("status", "==", "Published").get()).docs
    .forEach((d) => work.push({ ref: d.ref, kind: "exam", topicTitle: "", data: d.data() }));
  const recent = work.map((w) => Object.assign(w, { at: postedAt(w.data) }))
    .filter((w) => postedAnywhere(w.data) && w.at >= since)
    .sort((a, b) => b.at - a.at).slice(0, 60);

  const students = await W.resolveStudents(classroom, null, null);
  const parents = new Map();
  await Promise.all(students.map(async (s) => { parents.set(s.id, await W.parentsOfStudent(s.id)); }));

  const seen = new Map();
  (await db.collection(COL).where("cid", "==", cid).get()).docs.forEach((d) => seen.set(d.id, d.data() || {}));

  let noParents = 0;
  students.forEach((s) => { if (!(parents.get(s.id) || []).length) noParents++; });

  const items = await Promise.all(recent.map(async (w) => {
    const isExam = w.kind === "exam";
    const subs = new Map();
    (await w.ref.collection("submissions").get()).docs.forEach((d) => subs.set(d.id, d.data() || {}));
    const rows = students.filter((s) => W.studentMaySee(s, w.data)).map((s) => {
      const isMarked = marked(subs.get(s.id), isExam);
      return {
        id: s.id, name: s.name || "Student", marked: isMarked,
        parents: (parents.get(s.id) || []).map((p) => {
          const posted = seen.get(`${p.id}_${s.id}_posted_${pathKey(w.ref.path)}`);
          const mk = seen.get(`${p.id}_${s.id}_marked_${pathKey(w.ref.path)}`);
          return {
            id: p.id, name: p.name || p.email || "Parent",
            posted: posted ? iso(posted.seenAt) : null, postedVia: posted ? String(posted.via || "button") : null, postedComment: posted && posted.comment ? String(posted.comment) : "",
            marked: mk ? iso(mk.seenAt) : null, markedComment: mk && mk.comment ? String(mk.comment) : ""
          };
        })
      };
    }).sort((a, b) => a.name.localeCompare(b.name));
    return { path: w.ref.path, kind: w.kind, title: w.data.title || "", topicTitle: w.topicTitle, postedAt: new Date(w.at).toISOString(), rows };
  }));
  return { cid, days, items, noParents, students: students.length };
}

async function comments(db, who) {
  const allowed = who.role === "admin" ? null : new Set((await classesFor(db, who)).map((c) => c.id));
  const snap = await db.collection(COL).orderBy("commentAt", "desc").limit(300).get();
  const out = [];
  const names = new Map();
  async function nameOf(col, id) {
    const k = col + "/" + id;
    if (!names.has(k)) { const d = await db.collection(col).doc(id).get(); names.set(k, d.exists ? ((d.data() || {}).name || (d.data() || {}).email || "") : ""); }
    return names.get(k);
  }
  for (const d of snap.docs) {
    const e = d.data() || {};
    if (!e.comment || !e.cid) continue;
    if (allowed && !allowed.has(e.cid)) continue;
    if (!String(e.itemPath || "").startsWith(`classrooms/${e.cid}/`)) continue;
    out.push({
      id: d.id, comment: String(e.comment).slice(0, 1000), commentAt: iso(e.commentAt), stage: e.stage,
      itemTitle: e.itemTitle || "", subjectName: e.subjectName || "", cid: e.cid,
      parentName: await nameOf("parentAccounts", e.parentUid), studentName: await nameOf("students", e.studentId)
    });
    if (out.length >= 50) break;
  }
  return out;
}

exports.guardianDiary = onCall(
  { cors: true, region: W.LOCATION, timeoutSeconds: 120, memory: "512MiB" },
  async (request) => {
    if (!request.auth) throw new HttpsError("unauthenticated", "You must be signed in.");
    const db = admin.firestore();
    const who = await whoIs(db, request.auth.uid);
    const d = request.data || {};
    const mode = String(d.mode || "classes");
    if (mode === "classes") return { classes: await classesFor(db, who) };
    if (mode === "comments") return { comments: await comments(db, who) };
    if (mode === "report") {
      const cid = String(d.cid || "");
      if (!cid || cid.indexOf("/") !== -1) throw new HttpsError("invalid-argument", "Choose a class.");
      const classroom = await W.classroomOf(cid);
      if (!classroom) throw new HttpsError("not-found", "That class no longer exists.");
      if (who.role === "tutor" && !teaches(who.tutor, classroom)) throw new HttpsError("permission-denied", "You do not teach this class.");
      const days = Math.min(Math.max(Number(d.days) || 30, 1), 120);
      return report(db, cid, days);
    }
    throw new HttpsError("invalid-argument", "Unknown mode.");
  }
);

/* A parent's comment reaches the tutors of that class and the Studio Desk. */
exports.onGuardianDiaryWritten = onDocumentWritten(
  { document: `${COL}/{id}`, region: W.LOCATION },
  async (event) => {
    const after = event.data.after.exists ? event.data.after.data() : null;
    if (!after) return;
    const before = event.data.before.exists ? event.data.before.data() : null;
    const comment = String(after.comment || "").trim();
    if (!comment || (before && String(before.comment || "").trim() === comment)) return;
    const db = admin.firestore();
    const classroom = after.cid ? await W.classroomOf(after.cid) : null;
    if (!classroom) return;
    const [ps, ss] = await Promise.all([db.collection("parentAccounts").doc(after.parentUid).get(), db.collection("students").doc(after.studentId).get()]);
    const parentName = ps.exists ? ((ps.data() || {}).name || "A parent") : "A parent";
    const studentName = ss.exists ? ((ss.data() || {}).name || "a student") : "a student";
    const subject = W.classTag(classroom.subjectName || after.subjectName || "", classroom) || after.subjectName || "";
    const fields = {
      type: "diary_message",
      title: `Parent comment: ${after.itemTitle || "work"}`,
      message: `${parentName} (parent of ${studentName}) on ${after.itemTitle || "a piece of work"}${subject ? " (" + subject + ")" : ""}: "${comment.slice(0, 180)}${comment.length > 180 ? "..." : ""}"`,
      relatedEntity: "guardianDiary", relatedEntityId: event.params.id,
      extra: Object.assign({ studentId: after.studentId, cid: after.cid }, W.boardExtra(classroom))
    };
    const key = W.stableId(event.params.id, comment);
    const tutors = await W.examTutors({ subjectId: classroom.subjectId, keyStage: classroom.keyStage }, classroom);
    for (const t of tutors) await W.notifyOnce(`diary_${key}_${t.id}`, t.id, "tutor", fields);
    for (const a of (await db.collection("admins").get()).docs) await W.notifyOnce(`diary_${key}_${a.id}`, a.id, "admin", fields);
  }
);

exports._internals = { teaches, postedAt, postedAnywhere, marked, pathKey, report, classesFor };
