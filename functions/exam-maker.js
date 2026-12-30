/* =========================================================
   Paisley Exam Maker: other schools, tutors and parents make exams from our questions, under their own name
   -----------------------------------------------------------
   They have no Firebase login, so they are never "signed in" to anything else on the site. Starting gives a
   workspace: an id and a secret key kept in their browser and in the link we email them. Everything goes
   through these two callables; the database rules let no one but the Studio Desk read what is stored.

     examMakerShelf()                          open to all: how many questions there are, by subject and year
     examMaker({ action, id, key, ... })       start, link, me, brand, questions, scheme, picture, save, remove

   What they can see: rows of resourceBank with open == true that WE wrote (own is not false). Questions by an
   exam board or a publisher never leave the Studio Desk, whatever `open` says.

     examMakers/{id}            { name, email, org, kind, brand, keys (hashes), papers, createdAt, lastAt, days }
     examMakers/{id}/papers/{p} { title, subjectId, year, board, ids, minutes, note, at }
     examMakerLimits/{day_hash} counts, so nobody can empty the bank or flood an inbox
========================================================= */
const crypto = require("crypto");
const { onCall, HttpsError } = require("firebase-functions/v2/https");
const admin = require("firebase-admin");
const W = require("./work-shared");

if (!admin.apps.length) admin.initializeApp();
const db = () => admin.firestore();
const FV = () => admin.firestore.FieldValue;
const SITE = "https://www.paisleystudio.online/exam-maker/studio";
const KINDS = { school: "School", centre: "Tuition centre", tutor: "Tutor", parent: "Parent" };
const LIMITS = { startIp: 40, link: 3, questions: 400, scheme: 80, picture: 1500, save: 80 };

const sha = (s) => crypto.createHash("sha256").update(String(s)).digest("hex");
const text = (v, n) => String(v == null ? "" : v).replace(/[\u0000-\u001f<>]+/g, " ").replace(/\s+/g, " ").trim().slice(0, n);
const lines = (v, n) => String(v == null ? "" : v).replace(/[<>]/g, " ").replace(/\r/g, "").trim().slice(0, n);
const emailOf = (v) => { const e = String(v || "").trim().toLowerCase(); return /^[^\s@<>"']+@[^\s@<>"']+\.[a-z]{2,}$/.test(e) && e.length <= 160 ? e : ""; };
const colour = (v, d) => (/^#[0-9a-f]{6}$/i.test(String(v || "")) ? String(v).toUpperCase() : d);
const today = () => new Date().toISOString().slice(0, 10);
const oops = (code, msg) => { throw new HttpsError(code, msg); };

/* A logo is a small PNG or JPEG the page has already drawn again, never a file as it was sent. */
function cleanBrand(b, was) {
  b = b || {}; const logo = String(b.logo || "");
  if (logo && (!/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(logo) || logo.length > 280000)) oops("invalid-argument", "That logo is too big. Try a smaller picture.");
  return { name: text(b.name, 70) || (was && was.name) || "", line: text(b.line, 90), contact: text(b.contact, 90), main: colour(b.main, "#245F5A"), accent: colour(b.accent, "#F5C842"), logo };
}

/* ---------- what is open ---------- */
let shelfCache = null;
const strip = (q) => ({ id: q.id, sub: q.sub || "", level: q.level || 1, calc: !!q.calc, stem: q.stem || "", fig: q.fig || null, parts: (q.parts || []).map((p) => ({ t: p.t, m: p.m })) });
const answersOf = (q) => ({ parts: (q.parts || []).map((p) => ({ a: p.a, s: p.s })) });
const pics = (l) => (l || []).map((p) => ({ url: p.url, w: p.w, h: p.h, ...(p.l ? { l: p.l, m: p.m || 0 } : {}) }));
/* rows: resourceBank rows. cuts: bankQuestions rows. -> [{ id, subjectId, subjectName, year, board, topic, marks, q, ans }] */
/* Every year and board a question stands in: its own, and the ones it was also given. */
function placesOf(year, board, x) { const out = []; [year].concat(x.also || []).forEach((y) => [board].concat(x.alsoBoards || []).forEach((b) => { if (!out.some((p) => p.year === y && p.board === b)) out.push({ year: y, board: b }); })); return out; }
function shelfOf(rows, cuts) {
  const out = [], open = {};
  rows.forEach((r) => {
    if (r.open !== true || r.own === false) return;
    if (r.kind === "import") { open[r.id] = r; return; }
    if (r.kind !== "topic") return;
    let qs = []; try { qs = JSON.parse(r.data || "[]"); } catch (e) { qs = []; }
    qs.forEach((q) => out.push({ id: q.id, subjectId: r.subjectId, subjectName: r.subjectName || r.subjectId, year: r.year, board: r.board, at: placesOf(r.year, r.board, q), topic: r.topic, marks: (q.parts || []).reduce((a, p) => a + (p.m || 0), 0), q: strip(q), ans: answersOf(q) }));
  });
  cuts.forEach((c) => {
    const r = open[c.importId]; if (!r || c.own === false || c.source || !(c.pics || []).length) return;
    out.push({ id: c.id, subjectId: c.subjectId, subjectName: c.subjectName || r.subjectName || c.subjectId, year: c.year, board: c.board, at: placesOf(c.year, c.board, c), topic: c.topic || "Other questions", marks: c.marks || 0,
      q: { id: c.id, sub: c.topic || "", words: String(c.text || "").slice(0, 3000), pics: pics(c.pics), room: c.room || 0, has: !!((c.arows || []).length || (c.apics || []).length), parts: [{ t: "", m: c.marks || 0 }] },
      ans: { apics: pics(c.apics), arows: (c.arows || []).map((a) => ({ l: a.l || "", m: a.m || 0, ...(a.k ? { k: a.k } : {}), ...(a.more ? { more: true } : {}), a: pics(a.a), p: pics(a.p) })) } });
  });
  return out;
}
/* A practice paper is ready to use once every question on it is open. */
const papersOf = (rows, has) => rows.filter((r) => (r.questions || []).length && r.questions.every((id) => has.has(id))).map((r) => ({ id: r.id, title: r.title, subjectId: r.subjectId, year: r.year, board: r.board, minutes: r.minutes || 0, ids: r.questions }));
async function shelf() {
  if (shelfCache && Date.now() - shelfCache.at < 120000) return shelfCache.list;
  const s = await db().collection("resourceBank").where("open", "==", true).get(), rows = s.docs.map((d) => ({ id: d.id, ...d.data() })), ids = rows.filter((r) => r.kind === "import" && r.own !== false).map((r) => r.id), cuts = [];
  for (let i = 0; i < ids.length; i += 10) { const c = await db().collection("bankQuestions").where("importId", "in", ids.slice(i, i + 10)).get(); c.docs.forEach((d) => cuts.push({ id: d.id, ...d.data() })); }
  const list = shelfOf(rows, cuts), has = new Set(list.map((k) => k.id)), pp = list.length ? await db().collection("resourceBank").where("kind", "==", "paper").get() : { docs: [] };
  shelfCache = { at: Date.now(), list, papers: papersOf(pp.docs.map((d) => ({ id: d.id, ...d.data() })), has) }; return list;
}
function counts(list) {
  const by = {}; list.forEach((k) => { const s = by[k.subjectId] = by[k.subjectId] || { id: k.subjectId, name: k.subjectName, questions: 0, marks: 0, sets: {} }; s.questions++; s.marks += k.marks; k.at.forEach((p) => { const key = p.year + "|" + p.board, g = s.sets[key] = s.sets[key] || { year: p.year, board: p.board, questions: 0, topics: {} }; g.questions++; g.topics[k.topic] = 1; }); });
  const subjects = Object.values(by).map((s) => ({ ...s, sets: Object.values(s.sets).map((g) => ({ ...g, topics: Object.keys(g.topics).sort() })).sort((a, b) => a.year - b.year || String(a.board).localeCompare(String(b.board))) })).sort((a, b) => a.name.localeCompare(b.name));
  return { subjects, questions: list.length };
}

/* ---------- limits ---------- */
async function spend(key, what, max, n) {
  const ref = db().collection("examMakerLimits").doc(today() + "_" + sha(key).slice(0, 24) + "_" + what);
  const used = await db().runTransaction(async (tx) => { const s = await tx.get(ref), u = (s.exists ? s.data().n || 0 : 0) + (n || 1); if (u <= max) tx.set(ref, { n: u, day: today(), until: admin.firestore.Timestamp.fromMillis(Date.now() + 3 * 86400000) }); return u; });
  if (used > max) oops("resource-exhausted", "That is all for today. Come back tomorrow, or write to us if you need more.");
}

/* ---------- workspaces ---------- */
async function workspace(d) {
  const id = String(d.id || ""), key = String(d.key || ""); if (!/^[A-Za-z0-9]{16,30}$/.test(id) || key.length < 20) oops("unauthenticated", "Please start again, or open the link in your email.");
  const s = await db().collection("examMakers").doc(id).get(), v = s.exists && s.data(), h = Buffer.from(sha(key));
  if (!v || !(v.keys || []).some((k) => k.length === h.length && crypto.timingSafeEqual(h, Buffer.from(k))) || v.blocked === true) oops("unauthenticated", "Please start again, or open the link in your email.");
  return { ref: s.ref, id, v };
}
const mine = (id, v) => ({ id, name: v.name, email: v.email, org: v.org, kind: v.kind, brand: v.brand || cleanBrand({ name: v.org }) });
async function mailLink(v, id, key, again) {
  const T = require("./email-templates"), m = T.examMakerLink({ name: v.name, org: v.org, link: SITE + "#" + id + "." + key, again });
  try { const r = await W.sendEmail(v.email, m.subject, m.html); return !!(r && r.sent !== false); } catch (e) { console.warn("exam maker email:", e.message); return false; }
}

async function start(d, ip) {
  const email = emailOf(d.email), name = text(d.name, 60), org = text(d.org, 70), kind = KINDS[d.kind] ? d.kind : "school";
  if (!name) oops("invalid-argument", "Type your name."); if (!org) oops("invalid-argument", "Type the name to print on your exams."); if (!email) oops("invalid-argument", "Type a full email address.");
  await spend("ip " + ip, "start", LIMITS.startIp);
  const had = await db().collection("examMakers").where("email", "==", email).limit(1).get();
  /* Someone who already has a workspace gets the way back in their own inbox, never on this screen. */
  if (!had.empty) { await again(had.docs[0]); return { known: true }; }
  const id = crypto.randomBytes(10).toString("hex"), key = crypto.randomBytes(24).toString("hex"), v = { name, email, org, kind, brand: cleanBrand({ ...(d.brand || {}), name: org }), keys: [sha(key)], papers: 0, createdAt: FV().serverTimestamp(), lastAt: FV().serverTimestamp() };
  await db().collection("examMakers").doc(id).set(v); const mailed = await mailLink(v, id, key, false); return { id, key, mailed, me: mine(id, v) };
}
/* The last five links keep working, so asking for a new one signs nobody out. */
async function again(doc) {
  const v = doc.data(); if (v.blocked === true) return; try { await spend("mail " + v.email, "link", LIMITS.link); } catch (e) { return; }
  const key = crypto.randomBytes(24).toString("hex"); if (await mailLink(v, doc.id, key, true)) await doc.ref.update({ keys: (v.keys || []).concat(sha(key)).slice(-5) });
}
async function link(d, ip) {
  const email = emailOf(d.email); if (!email) oops("invalid-argument", "Type a full email address."); await spend("ip " + ip, "start", LIMITS.startIp);
  const had = await db().collection("examMakers").where("email", "==", email).limit(1).get(); if (!had.empty) await again(had.docs[0]); return { sent: true };
}

async function picture(d) {
  const m = /^https:\/\/firebasestorage\.googleapis\.com\/v0\/b\/([^/]+)\/o\/([^?]+)/.exec(String(d.url || "")), list = await shelf(); if (!m) oops("invalid-argument", "Not a picture of a question.");
  const has = (p) => p.url === d.url, ok = list.some((k) => (k.q.pics || []).some(has) || (k.ans.apics || []).some(has) || (k.ans.arows || []).some((r) => r.a.some(has) || r.p.some(has))); if (!ok) oops("permission-denied", "That picture is not open.");
  const [b] = await admin.storage().bucket(decodeURIComponent(m[1])).file(decodeURIComponent(m[2])).download(); return { data: b.toString("base64") };
}

async function run(d, ip) {
  if (d.action === "start") return start(d, ip); if (d.action === "link") return link(d, ip);
  const w = await workspace(d), papers = w.ref.collection("papers");
  if (d.action === "me") { await w.ref.update({ lastAt: FV().serverTimestamp() }); const s = await papers.orderBy("at", "desc").limit(60).get(); return { me: mine(w.id, w.v), papers: s.docs.map((p) => { const v = p.data(); return { id: p.id, ...v, at: v.at ? v.at.toMillis() : 0 }; }) }; }
  if (d.action === "brand") { const brand = cleanBrand(d.brand, w.v.brand); if (!brand.name) oops("invalid-argument", "Type the name to print on your exams."); await w.ref.update({ brand, org: brand.name, lastAt: FV().serverTimestamp() }); return { brand }; }
  if (d.action === "questions") {
    await spend(w.id, "questions", LIMITS.questions); const list = (await shelf()).filter((k) => k.subjectId === d.subjectId && k.at.some((p) => Number(p.year) === Number(d.year) && p.board === d.board));
    return { questions: list.slice(0, 1500).map((k) => ({ ...k.q, topic: k.topic, marks: k.marks })), papers: shelfCache.papers.filter((p) => p.subjectId === d.subjectId && Number(p.year) === Number(d.year) && p.board === d.board) };
  }
  /* Answers only for what is on the paper, so the whole bank's answers are never handed over. */
  if (d.action === "scheme") { const ids = Array.from(new Set((d.ids || []).map(String))).slice(0, 80); await spend(w.id, "scheme", LIMITS.scheme * 20, Math.max(1, ids.length)); const out = {}; (await shelf()).forEach((k) => { if (ids.indexOf(k.id) !== -1) out[k.id] = k.ans; }); return { answers: out }; }
  if (d.action === "picture") { await spend(w.id, "picture", LIMITS.picture); return picture(d); }
  if (d.action === "save") {
    await spend(w.id, "save", LIMITS.save); const p = d.paper || {}, ids = Array.from(new Set((p.ids || []).map((x) => String(x).slice(0, 80)))).slice(0, 80); if (!ids.length) oops("invalid-argument", "Add a question first.");
    const v = { title: text(p.title, 90) || "Exam", subjectId: text(p.subjectId, 60), subjectName: text(p.subjectName, 60), year: Number(p.year) || null, board: text(p.board, 30), ids, marks: Math.max(0, Math.min(1000, Number(p.marks) || 0)), minutes: Math.max(0, Math.min(400, Number(p.minutes) || 0)), note: lines(p.note, 400), at: FV().serverTimestamp() };
    const old = /^[A-Za-z0-9]{10,40}$/.test(String(p.id || "")) ? await papers.doc(p.id).get() : null; if (old && old.exists) { await old.ref.set(v); return { id: old.id }; }
    const n = await papers.count().get(); if (n.data().count >= 300) oops("resource-exhausted", "You have 300 saved exams. Delete some to save more."); const ref = await papers.add(v); await w.ref.update({ papers: FV().increment(1), lastAt: FV().serverTimestamp() }); return { id: ref.id };
  }
  if (d.action === "remove") { if (/^[A-Za-z0-9]{10,40}$/.test(String(d.paper || ""))) await papers.doc(d.paper).delete(); return { ok: true }; }
  return oops("invalid-argument", "Unknown request.");
}
const ipOf = (r) => { const q = r.rawRequest || {}; return String(q.ip || (q.headers || {})["x-forwarded-for"] || "none").split(",")[0]; };
const safe = (fn) => async (r) => { try { return await fn(r); } catch (e) { if (e instanceof HttpsError) throw e; console.error("exam maker:", e); throw new HttpsError("internal", "Something went wrong. Please try again."); } };

exports.examMakerShelf = onCall({ cors: true, region: W.LOCATION, maxInstances: 5 }, safe(async () => counts(await shelf())));
exports.examMaker = onCall({ cors: true, region: W.LOCATION, maxInstances: 10, memory: "512MiB", secrets: W.SMTP_SECRETS }, safe((r) => run(r.data || {}, ipOf(r))));
exports._internals = { shelfOf, papersOf, counts, cleanBrand, emailOf, forget: () => { shelfCache = null; } };
