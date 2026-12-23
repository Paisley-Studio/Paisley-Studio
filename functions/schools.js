/* =========================================================
   Schools: partner schools that teach Paisley's content
   -----------------------------------------------------------
   Admin > Schools signs a school, sends it content and follows
   its progress. Each school runs its own system (its own Firebase
   project), so everything crosses as signed HTTPS messages.

     schools/{id}             admins read; written here only
     schoolSecrets/{id}       the shared secret; nobody reads it
     schoolTokens/{id}        every token ever made: school, length, end
                              date, changes, how it ended (never the secret)
     schoolPublications/{id}  one row per item per school: what was
                              sent, whether it arrived, how far the
                              school has got. Deterministic ids, so
                              sending twice never makes two.

   schoolsAdmin         callable, admins only: every action in the panel
   schoolGateway        HTTPS, for the schools' systems: hello, sync,
                        progress, file (each request is signed)
   schoolDeliverySweep  every 15 minutes: retries, and autopilot

   A token has an end date. When it passes, this side refuses every
   message and sends nothing more; renewing it needs no new token.

   Only counts and dates come back from a school, never a pupil's name.
   Deploy: functions first, then rules, then hosting.
========================================================= */
const { onCall, onRequest, HttpsError } = require("firebase-functions/v2/https");
const { onSchedule } = require("firebase-functions/v2/scheduler");
const admin = require("firebase-admin");
const crypto = require("crypto");
const C = require("./schools-core");
const { SCALES } = require("./report-cards")._internals;

if (!admin.apps.length) admin.initializeApp();
const LOCATION = "us-central1";
const BOARDS = ["cambridge", "edexcel", "oxford_aqa"];
const MAX_PER_CALL = 25;
const SYNC_BYTES = 6 * 1024 * 1024;

let env = null;
function E() {
  return env || {
    db: admin.firestore(), now: () => Date.now(), fetch: (u, o) => fetch(u, o),
    file: (path) => admin.storage().bucket().file(path),
    gateway: "https://" + LOCATION + "-" + (process.env.GCLOUD_PROJECT || admin.app().options.projectId) + ".cloudfunctions.net/schoolGateway"
  };
}
function _setEnv(e) { env = e; }
const FV = () => admin.firestore.FieldValue;
const TS = (ms) => admin.firestore.Timestamp.fromMillis(ms);
const str = (v, n) => String(v == null ? "" : v).trim().slice(0, n || 200);
const bad = (m) => new HttpsError("invalid-argument", m);
const schoolRef = (id) => E().db.collection("schools").doc(id);
const pubRef = (id) => E().db.collection("schoolPublications").doc(id);

async function requireAdmin(request) {
  if (!request.auth) throw new HttpsError("unauthenticated", "You must be signed in.");
  const snap = await E().db.collection("admins").doc(request.auth.uid).get();
  if (!snap.exists) throw new HttpsError("permission-denied", "Admins only.");
  return { uid: request.auth.uid, name: (snap.data() || {}).name || "Studio Desk" };
}
async function loadSchool(id) {
  const s = await schoolRef(C.idSafe(id) || "-").get();
  if (!s.exists) throw new HttpsError("not-found", "That school is not on the list.");
  return { id: s.id, ...s.data() };
}
async function pubsOf(schoolId) {
  const s = await E().db.collection("schoolPublications").where("schoolId", "==", schoolId).get();
  return s.docs.map((d) => ({ id: d.id, ...d.data() }));
}
async function inBatches(list, size, fn) {
  const out = [];
  for (let i = 0; i < list.length; i += size) out.push(...await Promise.all(list.slice(i, i + size).map(fn)));
  return out;
}

/* ---------------------------------------------------------
   What Paisley has for a school: its Years, subjects and board
--------------------------------------------------------- */
const FIELDS = ["title", "status", "order", "updatedAt", "createdAt", "attachments", "links", "papers", "examPdfUrl", "examPdfName", "examPdfPath", "attachedPdfUrl", "attachedPdfName",
  "attachedPdfPath", "files", "category", "examType", "topicId", "dueAt", "examDate", "withdrawn", "archived", "cid"];
const light = (q) => (typeof q.select === "function" ? q.select(...FIELDS) : q);

async function catalogFor(school) {
  const db = E().db;
  const years = school.years || [], subjects = school.subjects || [], board = school.board || "cambridge";
  const cls = (await db.collection("classrooms").get()).docs.map((d) => ({ cid: d.id, ...d.data() }))
    .filter((c) => years.indexOf(Number(c.year)) !== -1 && subjects.indexOf(c.subjectId) !== -1 && (BOARDS.indexOf(c.board) !== -1 ? c.board : "cambridge") === board);
  const resources = (await inBatches(subjects, 10, (s) => light(db.collection("classroomResources").where("subjectId", "==", s)).get()));

  const out = await inBatches(cls, 6, async (c) => {
    const root = db.collection("classrooms").doc(c.cid);
    const [topics, flat] = await Promise.all([root.collection("topics").get(), light(root.collection("exams")).get()]);
    const list = await inBatches(topics.docs, 10, async (t) => {
      const [ls, as, ex] = await Promise.all(["lessons", "assignments", "exams"].map((k) => light(t.ref.collection(k)).get()));
      const base = "classrooms/" + c.cid + "/topics/" + t.id + "/";
      const items = ls.docs.map((d) => C.describe("lesson", base + "lessons/" + d.id, d.data()))
        .concat(as.docs.map((d) => C.describe("homework", base + "assignments/" + d.id, d.data())), ex.docs.map((d) => C.describe("exam", base + "exams/" + d.id, d.data())));
      const x = t.data() || {};
      return { tid: t.id, title: str(x.title, 160) || "Untitled topic", order: Number(x.order) || 0, items };
    });
    list.sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));
    const loose = flat.docs.map((d) => C.describe("exam", "classrooms/" + c.cid + "/exams/" + d.id, d.data()));
    resources.forEach((q) => q.docs.forEach((d) => {
      if (d.data().cid !== c.cid) return;
      const item = C.describe("resource", "classroomResources/" + d.id, d.data());
      const t = list.filter((x) => x.tid === item.topicId)[0];
      (t ? t.items : loose).push(item);
    }));
    list.forEach((t) => t.items.sort((a, b) => C.CONTENT_KINDS.indexOf(a.kind) - C.CONTENT_KINDS.indexOf(b.kind) || a.order - b.order || a.title.localeCompare(b.title)));
    return { cid: c.cid, label: str(c.subjectName || c.subjectId, 80) + ", Year " + c.year, subjectId: c.subjectId, subjectName: str(c.subjectName || c.subjectId, 80), keyStage: c.keyStage || "", year: Number(c.year), board, topics: list, loose };
  });
  return out.sort((a, b) => a.year - b.year || a.subjectName.localeCompare(b.subjectName));
}

/* ---------------------------------------------------------
   Sending
--------------------------------------------------------- */
async function messageFor(pub, school) {
  if (pub.state === "withdrawing" || pub.state === "withdrawn") return { message: { v: 1, type: "withdraw", item: { id: pub.id, rev: pub.rev } }, files: [] };
  if (pub.kind === "structure" || pub.kind === "reportForm") {
    return { files: [], message: { v: 1, type: "publish", item: { id: pub.id, rev: pub.rev, kind: pub.kind, title: pub.title, data: pub.data || {}, sentMs: pub.sentMs || 0, files: [] } } };
  }
  const src = await E().db.doc(pub.path).get();
  if (!src.exists) throw Object.assign(new Error("it no longer exists at Paisley"), { final: true });
  const m = C.contentMessage(pub, src.data() || {});
  /* what the school needs is the real size: pictures inside a lesson carry none */
  await Promise.all(m.files.map(async (f, i) => {
    if (f.size) return;
    try { const [meta] = await E().file(f.path).getMetadata(); f.size = Number(meta.size) || 0; f.type = f.type || meta.contentType || ""; } catch (e) { /* listed without a size */ }
    Object.assign(m.message.item.files[i], { size: f.size, type: f.type, tooBig: f.size > C.MAX_FILE });
  }));
  return m;
}
async function post(school, secret, message) {
  const body = JSON.stringify(message);
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 20000);
  try {
    const r = await E().fetch(school.receiveUrl, { method: "POST", body, redirect: "error", signal: ctl.signal, headers: C.signedHeaders(secret, C.TO_SCHOOL, school.id, body, E().now()) });
    const text = (await r.text()).slice(0, 4000);
    let j = {}; try { j = JSON.parse(text); } catch (e) { j = {}; }
    if (!r.ok || j.ok !== true) throw new Error(str(j.error, 160) || "the school's system answered " + r.status);
    return j;
  } catch (e) {
    throw new Error(e.name === "AbortError" ? "the school's system took too long to answer" : e.message === "fetch failed" ? "the school's system could not be reached" : e.message);
  } finally { clearTimeout(timer); }
}
async function secretOf(id) { const s = await E().db.collection("schoolSecrets").doc(id).get(); return s.exists ? s.data().secret : ""; }

/* Writes the outcome only if the row has not been changed (sent again, withdrawn) in the meantime. */
async function settle(pub, fields) {
  await E().db.runTransaction(async (t) => {
    const cur = await t.get(pubRef(pub.id));
    if (!cur.exists || cur.data().rev !== pub.rev) return;
    t.update(pubRef(pub.id), fields);
  });
}
async function deliver(pub, school, secret) {
  if (C.access(school, E().now()) !== "active" || !school.connected || !school.receiveUrl || !secret) return { id: pub.id, ok: false, waiting: true };
  const now = E().now(), leaving = pub.state === "withdrawing";
  try {
    const m = await messageFor(pub, school);
    await post(school, secret, m.message);
    await settle(pub, leaving
      ? { state: "withdrawn", withdrawnAt: TS(now), lastError: "", files: [] }
      : { state: "delivered", deliveredAt: TS(now), attempts: 0, lastError: "", files: m.files.map((f) => ({ path: f.path, name: f.name, size: f.size, type: f.type })) });
    return { id: pub.id, ok: true };
  } catch (e) {
    const attempts = (pub.attempts || 0) + 1;
    await settle(pub, { state: leaving ? "withdrawing" : "failed", attempts, lastError: str(e.message, 200), nextAttemptMs: e.final ? 0 : now + C.backoffMs(attempts) });
    return { id: pub.id, ok: false, error: str(e.message, 200) };
  }
}
async function deliverAll(school, list) {
  const secret = await secretOf(school.id);
  const res = await inBatches(list, 5, (p) => deliver(p, school, secret));
  return { sent: res.filter((r) => r.ok).length, waiting: res.filter((r) => r.waiting).length, failed: res.filter((r) => r.error).map((r) => ({ id: r.id, error: r.error })) };
}

/* Queue one row (new, or the next revision of an existing one). */
async function queueRow(id, fields) {
  const now = E().now();
  return E().db.runTransaction(async (t) => {
    const cur = await t.get(pubRef(id)), old = cur.exists ? cur.data() : null;
    const back = old && (old.state === "withdrawn" || old.state === "withdrawing");
    const row = {
      ...fields, state: "queued", rev: ((old && old.rev) || 0) + 1, attempts: 0, nextAttemptMs: now, lastError: "",
      sentMs: old && !back && old.sentMs ? old.sentMs : now, createdAt: (old && old.createdAt) || TS(now), updatedAt: TS(now),
      progress: old && !back && old.progress ? old.progress : null
    };
    t.set(pubRef(id), row, { merge: true });
    return { id, ...(old || {}), ...row };
  });
}

async function publishKeys(school, keys, who) {
  const list = Array.from(new Set(keys || [])).slice(0, MAX_PER_CALL);
  if (!list.length) throw bad("Choose something to send.");
  const db = E().db, classes = {}, topics = {}, rows = [], skipped = [];
  for (const key of list) {
    const k = C.parseKey(key);
    if (!k) { skipped.push({ key, reason: "not something that can be sent" }); continue; }
    const snap = await db.doc(k.path).get();
    if (!snap.exists) { skipped.push({ key, reason: "no longer exists" }); continue; }
    const d = snap.data() || {}, item = C.describe(k.kind, k.path, d);
    if (item.status === "withdrawn") { skipped.push({ key, title: item.title, reason: "withdrawn at Paisley" }); continue; }
    const cid = k.cid || d.cid || "", tid = k.tid || d.topicId || "";
    if (!(cid in classes)) { const c = cid ? await db.collection("classrooms").doc(cid).get() : null; classes[cid] = c && c.exists ? c.data() : null; }
    const c = classes[cid];
    if (!c) { skipped.push({ key, title: item.title, reason: "its class was not found" }); continue; }
    if ((school.years || []).indexOf(Number(c.year)) === -1 || (school.subjects || []).indexOf(c.subjectId) === -1) { skipped.push({ key, title: item.title, reason: "outside the Years and subjects this school takes" }); continue; }
    const tk = cid + "/" + tid;
    if (tid && !(tk in topics)) { const t = await db.collection("classrooms").doc(cid).collection("topics").doc(tid).get(); topics[tk] = t.exists ? t.data() : {}; }
    const t = topics[tk] || {};
    rows.push(await queueRow(C.pubId(school.id, key), {
      schoolId: school.id, key, kind: k.kind, path: k.path, cid, title: item.title, category: item.category, teacherOnly: item.teacherOnly,
      subjectId: c.subjectId, subjectName: str(c.subjectName || c.subjectId, 80), keyStage: c.keyStage || "", year: Number(c.year), board: school.board || "cambridge",
      topicId: tid, topicTitle: str(t.title || d.topicTitle, 160), topicOrder: Number(t.order) || 0, order: item.order, sourceUpdatedMs: item.updatedMs, sentBy: who.uid, sentByName: who.name
    }));
  }
  const r = rows.length ? await deliverAll(school, rows) : { sent: 0, waiting: 0, failed: [] };
  await schoolRef(school.id).update({ lastSentAt: TS(E().now()) });
  return { ...r, queued: rows.length, skipped };
}

async function publishPackage(school, kind, options, who) {
  let data, title;
  if (kind === "structure") {
    if (!(school.years || []).length || !(school.subjects || []).length) throw bad("Choose the school's Years and subjects first.");
    const names = {};
    (await E().db.collection("classrooms").get()).docs.forEach((d) => { const c = d.data(); if (c.subjectName) names[c.subjectId] = c.subjectName; });
    (school.subjectNames || []).forEach((s) => { names[s.id] = names[s.id] || s.name; });
    data = C.structurePackage(school, names, SCALES[school.scale === "numbers" ? "numbers" : "letters"]);
    title = "Class structure: Years " + data.years.map((y) => y.year).join(", ");
  } else if (kind === "reportForm") { data = C.reportFormPackage(options); title = "Model report form"; }
  else throw bad("Unknown package.");
  const key = kind + ":package";
  const row = await queueRow(C.pubId(school.id, key), { schoolId: school.id, key, kind, title, data, cid: "", sentBy: who.uid, sentByName: who.name });
  return { ...(await deliverAll(school, [row])), queued: 1, skipped: [] };
}

async function withdrawIds(school, ids) {
  const rows = [];
  for (const id of Array.from(new Set(ids || [])).slice(0, 100)) {
    const r = await E().db.runTransaction(async (t) => {
      const ref = pubRef(C.idSafe(id)), s = await t.get(ref);
      if (!s.exists || s.data().schoolId !== school.id || !C.active(s.data())) return null;
      const f = { state: "withdrawing", rev: (s.data().rev || 0) + 1, attempts: 0, nextAttemptMs: E().now(), updatedAt: TS(E().now()) };
      t.update(ref, f);
      return { id: s.id, ...s.data(), ...f };
    });
    if (r) rows.push(r);
  }
  return { ...(rows.length ? await deliverAll(school, rows) : { sent: 0, waiting: 0, failed: [] }), queued: rows.length };
}

/* ---------------------------------------------------------
   The school's own settings
--------------------------------------------------------- */
function cleanSchool(x) {
  x = x || {};
  const out = {
    name: str(x.name, 100), location: str(x.location, 120), contactName: str(x.contactName, 100), contactEmail: str(x.contactEmail, 160).toLowerCase(), contactPhone: str(x.contactPhone, 40),
    notes: str(x.notes, 1000), board: BOARDS.indexOf(x.board) !== -1 ? x.board : "cambridge", scale: x.scale === "numbers" ? "numbers" : "letters",
    years: Array.from(new Set((Array.isArray(x.years) ? x.years : []).map(Number).filter((n) => Number.isInteger(n) && n >= 3 && n <= 13))).sort((a, b) => a - b),
    subjects: Array.from(new Set((Array.isArray(x.subjects) ? x.subjects : []).map((s) => str(s, 60)).filter((s) => /^[a-z0-9-]+$/.test(s) && !/^(cbc|tech)-/.test(s)))).slice(0, 40),
    subjectNames: (Array.isArray(x.subjectNames) ? x.subjectNames : []).slice(0, 40).map((s) => ({ id: str(s && s.id, 60), name: str(s && s.name, 80) })).filter((s) => s.id && s.name),
    autopilot: { on: !!(x.autopilot && x.autopilot.on === true), ahead: Math.max(1, Math.min(10, Math.floor(Number(x.autopilot && x.autopilot.ahead) || 2))) }
  };
  if (out.name.length < 3) throw bad("Give the school's name.");
  if (!out.years.length) throw bad("Choose at least one Year.");
  if (!out.subjects.length) throw bad("Choose at least one subject.");
  if (out.contactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(out.contactEmail)) throw bad("The contact email is not valid.");
  return out;
}
const tokenRef = (id) => E().db.collection("schoolTokens").doc(id);
const refOf = (secret) => C.sha(secret).slice(0, 6).toUpperCase();
function endOf(from, term, now) {
  const end = C.termEnd(from, term, now);
  if (!end) throw bad("Choose how long the token lasts. It must end in the future, within 25 years.");
  return end;
}
/* A new token: the old one stops at once and the school connects again with this one. */
async function newToken(id, d, who) {
  const now = E().now(), end = endOf(now, d.term, now), secret = crypto.randomBytes(32).toString("base64url"), tokenId = crypto.randomBytes(10).toString("hex");
  await E().db.runTransaction(async (t) => {
    const s = (await t.get(schoolRef(id))).data();
    if (s.tokenId) t.update(tokenRef(s.tokenId), { endedAt: TS(now), endedReason: "replaced", endedBy: who.name });
    t.set(tokenRef(tokenId), { schoolId: id, schoolName: s.name, ref: refOf(secret), term: C.termLabel(d.term), note: str(d.note, 200), issuedAt: TS(now), issuedBy: who.name, expiresMs: end, connectedAt: null, endedAt: null, endedReason: "", changes: [] });
    t.set(E().db.collection("schoolSecrets").doc(id), { secret, createdAt: TS(now) });
    t.update(schoolRef(id), { connected: false, receiveUrl: "", codeAt: TS(now), tokenId, tokenRef: refOf(secret), tokenExpiresMs: end, statusRev: (s.statusRev || 0) + 1 });
  });
  return { code: C.connectionCode({ schoolId: id, gateway: E().gateway, secret }), expiresMs: end };
}
/* More time, or another end date, on the token the school already has. Time is added after the present end. */
async function renewToken(id, d, who) {
  const now = E().now(), secret = await secretOf(id);
  if (!secret) throw new HttpsError("failed-precondition", "This school has no token to renew. Make a new one.");
  const end = await E().db.runTransaction(async (t) => {
    const s = (await t.get(schoolRef(id))).data(), old = s.tokenExpiresMs || 0, e = endOf(Math.max(now, old), d.term, now);
    const change = { atMs: now, by: who.name, fromMs: old, toMs: e, note: str(d.note, 200) };
    let tokenId = s.tokenId;
    if (tokenId) { const k = (await t.get(tokenRef(tokenId))).data(); t.update(tokenRef(tokenId), { expiresMs: e, changes: (k.changes || []).concat([change]).slice(-50) }); }
    else { /* made before tokens had an end date */
      tokenId = crypto.randomBytes(10).toString("hex");
      t.set(tokenRef(tokenId), { schoolId: id, schoolName: s.name, ref: refOf(secret), term: C.termLabel(d.term), note: "", issuedAt: s.codeAt || TS(now), issuedBy: "", expiresMs: e, connectedAt: s.connectedAt || null, endedAt: null, endedReason: "", changes: [change] });
    }
    t.update(schoolRef(id), { tokenId, tokenRef: refOf(secret), tokenExpiresMs: e, statusRev: (s.statusRev || 0) + 1 });
    return e;
  });
  return { expiresMs: end, told: await tell(id) };
}
/* Ends the token now, for good. The school is told first, while it can still check who is speaking. */
async function revokeToken(id, who) {
  const now = E().now();
  await E().db.runTransaction(async (t) => {
    const s = (await t.get(schoolRef(id))).data();
    if (s.tokenId) t.update(tokenRef(s.tokenId), { expiresMs: Math.min(now, (await t.get(tokenRef(s.tokenId))).data().expiresMs), endedAt: TS(now), endedReason: "ended", endedBy: who.name });
    t.update(schoolRef(id), { tokenExpiresMs: now, statusRev: (s.statusRev || 0) + 1 });
  });
  const told = await tell(id);
  await E().db.collection("schoolSecrets").doc(id).delete();
  await schoolRef(id).update({ connected: false, receiveUrl: "", tokenId: "", tokenRef: "", tokenExpiresMs: 0 });
  return { told };
}
/* The school's present standing, to its own system. It also learns this whenever it next asks for content. */
const standing = (s, now) => ({ status: C.access(s, now), statusRev: s.statusRev || 0, expiresMs: s.tokenExpiresMs || 0 });
async function tell(id) {
  const s = await loadSchool(id);
  if (!s.connected) return false;
  const x = standing(s, E().now());
  try { await post(s, await secretOf(id), { v: 1, type: "status", status: x.status, rev: x.statusRev, expiresMs: x.expiresMs }); return true; } catch (e) { return false; }
}

async function adminAction(who, d) {
  d = d || {};
  const now = E().now();
  if (d.action === "save") {
    const data = cleanSchool(d.school);
    if (d.schoolId) { const s = await loadSchool(d.schoolId); await schoolRef(s.id).update({ ...data, updatedAt: TS(now) }); return { id: s.id }; }
    endOf(now, d.term, now); /* before anything is saved */
    const id = data.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) + "-" + crypto.randomBytes(3).toString("hex");
    await schoolRef(id).set({ ...data, status: "active", connected: false, receiveUrl: "", createdAt: TS(now), updatedAt: TS(now), createdBy: who.uid });
    return { id, ...(await newToken(id, d, who)) };
  }
  const school = await loadSchool(d.schoolId);
  switch (d.action) {
    case "code": return newToken(school.id, d, who);
    case "renew": return renewToken(school.id, d, who);
    case "revoke": return revokeToken(school.id, who);
    case "library": {
      const [catalog, pubs] = await Promise.all([catalogFor(school), pubsOf(school.id)]);
      const map = {}; pubs.forEach((p) => { map[p.key] = p; });
      const paces = {}; catalog.forEach((c) => { paces[c.cid] = C.pace(pubs.filter((p) => p.cid === c.cid), now); });
      return { catalog, paces, insights: C.insights(school, catalog, pubs, now), suggestions: C.suggestNext(catalog, map, (school.autopilot || {}).ahead) };
    }
    case "publish": return publishKeys(school, d.keys, who);
    case "package": return publishPackage(school, d.kind, d.options, who);
    case "withdraw": return withdrawIds(school, d.ids);
    case "retry": {
      const list = (await pubsOf(school.id)).filter((p) => ["queued", "failed", "withdrawing"].indexOf(p.state) !== -1).slice(0, MAX_PER_CALL);
      return deliverAll(school, list);
    }
    case "test": {
      if (!school.connected) throw new HttpsError("failed-precondition", "The school has not connected yet.");
      if (C.tokenState(school, now) === "expired") throw new HttpsError("failed-precondition", "This school's token has ended. Renew it first.");
      const t0 = now;
      try { const r = await post(school, await secretOf(school.id), { v: 1, type: "ping" }); return { ok: true, ms: E().now() - t0, received: Number(r.items) || 0 }; }
      catch (e) { return { ok: false, error: e.message }; }
    }
    case "status": {
      const status = d.status === "suspended" ? "suspended" : "active", rev = (school.statusRev || 0) + 1;
      await schoolRef(school.id).update({ status, statusRev: rev, updatedAt: TS(now) });
      return { status, told: await tell(school.id) };
    }
    default: throw bad("Unknown action.");
  }
}
exports.schoolsAdmin = onCall({ cors: true, region: LOCATION, timeoutSeconds: 300, memory: "512MiB" }, async (request) => {
  const who = await requireAdmin(request);
  try { return await adminAction(who, request.data); }
  catch (e) { if (e instanceof HttpsError) throw e; console.error("schoolsAdmin", e); throw new HttpsError("internal", "That did not work. Please try again."); }
});

/* ---------------------------------------------------------
   The gateway: signed requests from the schools' systems
--------------------------------------------------------- */
async function gateway(req, res) {
  res.set("Cache-Control", "no-store");
  const reply = (code, body) => res.status(code).json(body);
  if (req.method !== "POST") return reply(405, { error: "POST only" });
  const raw = Buffer.isBuffer(req.rawBody) ? req.rawBody.toString("utf8") : "";
  const id = C.idSafe(req.headers["x-paisley-school"]);
  const secret = id && raw.length < 2000000 ? await secretOf(id) : "";
  if (!C.verifySigned(secret, C.TO_PAISLEY, req.headers, raw, E().now())) return reply(401, { error: "Paisley did not recognise this connection. Ask the Studio Desk for a new token." });
  let d; try { d = JSON.parse(raw); } catch (e) { return reply(400, { error: "bad request" }); }
  const school = await loadSchool(id), now = E().now();

  if (C.tokenState(school, now) === "expired") return reply(403, { error: "This school's Paisley token ended on " + C.dayText(school.tokenExpiresMs) + ". Ask the Studio Desk to renew it.", ...standing(school, now), status: "expired" });

  if (d.type === "hello") {
    if (!C.receiveUrlOk(d.receiveUrl)) return reply(400, { error: "That is not an address Paisley can deliver to." });
    await schoolRef(id).update({ connected: true, receiveUrl: d.receiveUrl, systemName: str(d.name, 100), connectedAt: TS(now), lastSeenAt: TS(now) });
    if (school.tokenId) await tokenRef(school.tokenId).update({ connectedAt: TS(now) });
    return reply(200, { ok: true, schoolName: school.name, ...standing(school, now) });
  }
  if (school.status === "suspended") return reply(403, { error: "Paisley has paused this school's access.", ...standing(school, now) });

  if (d.type === "file") {
    const s = await pubRef(C.idSafe(d.id) || "-").get(), p = s.exists ? s.data() : null;
    const f = p && p.schoolId === id && C.active(p) ? (p.files || [])[Number(d.i)] : null;
    if (!f) return reply(404, { error: "Paisley no longer shares this file." });
    const file = E().file(f.path);
    let meta; try { [meta] = await file.getMetadata(); } catch (e) { return reply(404, { error: "The file is missing at Paisley." }); }
    if (Number(meta.size) > C.MAX_FILE) return reply(413, { error: "This file is over 20 MB. Ask Paisley for a smaller copy." });
    res.set("Content-Type", meta.contentType || "application/octet-stream");
    return new Promise((done) => {
      const st = file.createReadStream();
      st.on("error", () => { if (!res.headersSent) reply(502, { error: "The file could not be read." }); else res.destroy(); done(); });
      res.on("close", done); res.on("finish", done);
      st.pipe(res);
    });
  }

  if (d.type === "sync") {
    /* The school says what it holds; it gets what it is missing. Delivery works even if Paisley cannot reach the school. */
    const have = d.have && typeof d.have === "object" ? d.have : {}, messages = [];
    let bytes = 0, more = false;
    for (const p of await pubsOf(id)) {
      const got = Number(have[p.id]) || 0;
      if (got >= p.rev) {
        if (p.state !== "delivered" && p.state !== "withdrawn") await settle(p, p.state === "withdrawing" ? { state: "withdrawn", withdrawnAt: TS(now), lastError: "" } : { state: "delivered", deliveredAt: TS(now), lastError: "" });
        continue;
      }
      if (!C.active(p) && !got) { if (p.state === "withdrawing") await settle(p, { state: "withdrawn", withdrawnAt: TS(now), lastError: "" }); continue; }
      if (messages.length >= 15 || bytes > SYNC_BYTES) { more = true; break; }
      try {
        const m = await messageFor(p, school);
        if (C.active(p)) await settle(p, { files: m.files.map((f) => ({ path: f.path, name: f.name, size: f.size, type: f.type })) });
        messages.push(m.message); bytes += JSON.stringify(m.message).length;
      } catch (e) { await settle(p, { state: "failed", lastError: str(e.message, 200), nextAttemptMs: 0 }); }
    }
    await schoolRef(id).update({ lastSeenAt: TS(now) });
    return reply(200, { ok: true, messages, more, ...standing(school, now) });
  }

  if (d.type === "progress") {
    const at = Number(d.at) || 0;
    if (at <= (school.progressAt || 0)) return reply(200, { ok: true, saved: 0 });
    const items = Array.isArray(d.items) ? d.items.slice(0, 1500) : [];
    const mine = {}; (await pubsOf(id)).forEach((p) => { mine[p.id] = p; });
    let saved = 0;
    for (let i = 0; i < items.length; i += 400) {
      const b = E().db.batch();
      items.slice(i, i + 400).forEach((x) => { const p = mine[C.idSafe(x && x.id)]; if (p) { b.update(pubRef(p.id), { progress: C.cleanProgress(x, now) }); saved++; } });
      await b.commit();
    }
    await schoolRef(id).update({ progressAt: at, lastSeenAt: TS(now), lastProgressAt: TS(now) });
    return reply(200, { ok: true, saved });
  }
  return reply(400, { error: "unknown request" });
}
exports.schoolGateway = onRequest({ region: LOCATION, invoker: "public", timeoutSeconds: 120, memory: "512MiB", maxInstances: 10 }, async (req, res) => {
  try { await gateway(req, res); } catch (e) { console.error("schoolGateway", e); if (!res.headersSent) res.status(500).json({ error: "Paisley could not answer. Please try again." }); }
});

/* ---------------------------------------------------------
   Every 15 minutes: retry what did not arrive; keep autopilot schools ahead
--------------------------------------------------------- */
async function sweep() {
  const now = E().now(), out = { retried: 0, autopilot: 0 };
  const schools = (await E().db.collection("schools").where("status", "==", "active").get()).docs.map((d) => ({ id: d.id, ...d.data() })).filter((s) => s.connected && C.access(s, now) === "active");
  for (const s of schools) {
    try {
      const pubs = await pubsOf(s.id);
      const due = pubs.filter((p) => ["queued", "failed", "withdrawing"].indexOf(p.state) !== -1 && p.nextAttemptMs && p.nextAttemptMs <= now).slice(0, 40);
      if (due.length) { await deliverAll(s, due); out.retried += due.length; }
      if (!(s.autopilot && s.autopilot.on) || now - (s.autopilotMs || 0) < 3600000) continue;
      const map = {}; pubs.forEach((p) => { map[p.key] = p; });
      /* anything the desk withdrew stays withdrawn */
      const keys = [];
      C.suggestNext(await catalogFor(s), map, s.autopilot.ahead).forEach((x) => { x.topics.forEach((t) => keys.push(...t.keys)); keys.push(...x.added); });
      const send = keys.filter((k) => !map[k]).slice(0, 100);
      for (let i = 0; i < send.length; i += MAX_PER_CALL) await publishKeys(s, send.slice(i, i + MAX_PER_CALL), { uid: "autopilot", name: "Autopilot" });
      await schoolRef(s.id).update({ autopilotMs: now, autopilotSent: send.length });
      out.autopilot += send.length;
    } catch (e) { console.error("school sweep", s.id, e); }
  }
  return out;
}
exports.schoolDeliverySweep = onSchedule({ schedule: "every 15 minutes", region: LOCATION, timeoutSeconds: 540, memory: "512MiB" }, async () => { console.log("schoolDeliverySweep", await sweep()); });

exports._internals = { _setEnv, adminAction, gateway, sweep, catalogFor, publishKeys, cleanSchool, deliver };
