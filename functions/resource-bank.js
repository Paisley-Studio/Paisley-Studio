/* =========================================================
   Learning Resources Bank: starter packs
   -----------------------------------------------------------
   bank-packs/*.js hold original Paisley Studio questions. They live here, not in the pages, because they
   carry the answers. bankPacks lists them, or adds one to the bank:

     resourceBank/{pack}__{topic}   { kind: 'topic', subjectId, board, year, topic, order, data: JSON questions,
                                      count, marks, checked: [question ids], links, tutors, packId }
     resourceBank/{pack}__{paper}   { kind: 'paper', type: 'practice', title, note, minutes, questions: [ids] }

   Adding a pack again only brings questions that are not there yet. What the Studio Desk edited is kept.
========================================================= */
const fs = require("fs");
const path = require("path");
const { onCall, HttpsError } = require("firebase-functions/v2/https");
const admin = require("firebase-admin");
const W = require("./work-shared");

if (!admin.apps.length) admin.initializeApp();
const db = () => admin.firestore();

const DIR = path.join(__dirname, "bank-packs");
/* The packs are kept out of git, because the repository is public. Deploy bankPacks only from a copy that has them. */
const packs = () => (fs.existsSync(DIR) ? fs.readdirSync(DIR) : []).filter((f) => f.endsWith(".js")).map((f) => require(path.join(DIR, f)));
const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const marksOf = (qs) => qs.reduce((a, q) => a + q.parts.reduce((b, p) => b + p.m, 0), 0);
/* As it is stored: a full id, and no sums used only for testing. */
const stored = (pack, q) => ({ ...q, id: pack.id + "." + q.id, parts: q.parts.map(({ t, m, a, s }) => ({ t, m, a, s })) });
function summary(p) {
  const qs = p.topics.flatMap((t) => t.questions);
  return { id: p.id, name: p.name, subjectId: p.subjectId, board: p.board, year: p.year, topics: p.topics.length, questions: qs.length, marks: marksOf(qs), papers: p.papers.length };
}
/* had: the questions stored now. -> the new list, or null when nothing is missing */
function merged(had, fresh, removed) {
  const ids = new Set(had.map((q) => q.id).concat(removed || [])), add = fresh.filter((q) => !ids.has(q.id));
  return add.length ? had.concat(add) : null;
}

async function addPack(uid, id) {
  const p = packs().filter((x) => x.id === id)[0];
  if (!p) throw new HttpsError("not-found", "That pack is not here.");
  const now = admin.firestore.FieldValue.serverTimestamp(), base = { packId: p.id, subjectId: p.subjectId, subjectName: p.subjectName, board: p.board, year: p.year, updatedAt: now };
  let added = 0;
  for (let i = 0; i < p.topics.length; i++) {
    const t = p.topics[i], ref = db().collection("resourceBank").doc(p.id + "__" + slug(t.topic)), fresh = t.questions.map((q) => stored(p, q));
    added += await db().runTransaction(async (tx) => {
      const s = await tx.get(ref), d = s.exists ? s.data() : null, had = d ? JSON.parse(d.data || "[]") : [], list = merged(had, fresh, d && d.removed);
      if (!list) return 0;
      tx.set(ref, { ...base, data: JSON.stringify(list), count: list.length, marks: marksOf(list), ...(d ? {} : { kind: "topic", topic: t.topic, order: i + 1, checked: [], removed: [], links: [], tutors: false, createdBy: uid, createdAt: now }) }, { merge: true });
      return list.length - had.length;
    });
  }
  for (let i = 0; i < p.papers.length; i++) {
    const x = p.papers[i], ref = db().collection("resourceBank").doc(p.id + "__" + x.id);
    if (!(await ref.get()).exists) await ref.set({ ...base, kind: "paper", type: "practice", title: x.title, note: x.note, minutes: x.minutes, order: i + 1, questions: x.questions.map((q) => p.id + "." + q), tutors: false, createdBy: uid, createdAt: now });
  }
  return { added };
}

exports.bankPacks = onCall({ cors: true, region: W.LOCATION }, async (req) => {
  const uid = req.auth && req.auth.uid;
  if (!uid || !(await db().collection("admins").doc(uid).get()).exists) throw new HttpsError("permission-denied", "Studio Desk only.");
  const d = req.data || {};
  if (d.action === "add") return addPack(uid, String(d.id || ""));
  return { packs: packs().map(summary) };
});
exports._internals = { packs, stored, merged, summary, slug };
