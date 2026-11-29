// Run: cd functions && npm test        (node:test; no Firebase needed)
// The exam delivery ledger: nobody is lost when a send fails, retries say they are resends,
// parents get every paper, and the catch-up queues open exams once.
process.env.GCLOUD_PROJECT = process.env.GCLOUD_PROJECT || "paisley-test";
const test = require("node:test");
const assert = require("node:assert/strict");
const D = require("../exam-delivery")._internals;

function fakeDb(seed) {
  const store = new Map(Object.entries(seed || {}));
  const exists = () => Object.assign(new Error("ALREADY_EXISTS"), { code: 6 });
  const ref = (path) => ({
    path, id: path.split("/").pop(),
    get: async () => ({ exists: store.has(path), id: path.split("/").pop(), ref: ref(path), data: () => store.get(path) }),
    create: async (d) => { if (store.has(path)) throw exists(); store.set(path, Object.assign({}, d)); },
    update: async (p) => store.set(path, Object.assign({}, store.get(path), p)),
    set: async (d, o) => store.set(path, o && o.merge ? Object.assign({}, store.get(path), d) : d)
  });
  const query = (col, filters, lim) => ({
    where: (f, op, v) => query(col, filters.concat([[f, v]]), lim),
    limit: (n) => query(col, filters, n),
    get: async () => {
      const docs = [];
      for (const [k, v] of store) {
        if (!k.startsWith(col + "/") || k.slice(col.length + 1).includes("/")) continue;
        if (filters.every(([f, val]) => v[f] === val)) docs.push({ id: k.split("/").pop(), ref: ref(k), data: () => store.get(k) });
      }
      return { docs: lim ? docs.slice(0, lim) : docs, size: docs.length };
    }
  });
  return {
    store, doc: ref,
    collection: (col) => Object.assign(query(col, [], 0), { doc: (id) => ref(col + "/" + id) }),
    runTransaction: async (fn) => fn({ get: (r) => r.get(), update: (r, p) => r.update(p), set: (r, d, o) => r.set(d, o) })
  };
}

const EX = "classrooms/c1/exams/x1";
const DAY = 86400000;
function world(opts) {
  const o = opts || {};
  let t = 1_800_000_000_000;
  const seed = {
    "classrooms/c1": { subjectId: "mathematics", keyStage: "KS3", year: 8 },
    [EX]: Object.assign({ title: "Midterm", subjectId: "mathematics", subjectName: "Mathematics", keyStage: "KS3", year: 8, status: "Published",
      audiences: { online: true, remote: false, tuition: false, tutors: true }, submissionDeadline: { toDate: () => new Date(t + 3 * DAY) },
      papers: [{ name: "Paper 1.pdf", path: "p/1.pdf" }, { name: "Paper 2.pdf", path: "p/2.pdf" }] }, o.exam || {}),
    /* "Mathematics" stored as a name: the old exact compare missed this student and their parent. */
    "students/s1": { name: "Amani", keyStage: "KS3", year: 8, subjects: ["Mathematics"], email: "s1@x", status: "Active" },
    "students/s2": { name: "Baraka", keyStage: "KS3", year: 8, subjects: ["mathematics"], email: "s2@x", status: "Active" },
    "students/s3": { name: "Other", keyStage: "KS3", year: 9, subjects: ["mathematics"], email: "s3@x", status: "Active" },
    "parentAccounts/p1": { name: "Mrs A", email: "p1@x" },
    "tutorAccounts/t1": { name: "Mr K", email: "t1@x" }
  };
  const db = fakeDb(seed);
  const sent = [], bells = new Set();
  const env = {
    db, now: () => t,
    bell: async (id) => { if (o.hold) return "held"; if (bells.has(id)) return "exists"; bells.add(id); return "created"; },
    send: async (to, subject, html, att) => {
      if (o.failFor && o.failFor.has(to)) { o.failFor.delete(to); return { sent: false, reason: "SMTP 421" }; }
      sent.push({ to, subject, html, att: att || [] }); return { sent: true };
    },
    parentsOf: async (sid) => (sid === "s1" ? [{ id: "p1" }] : []),
    classroomOf: async () => ({ id: "c1", subjectId: "mathematics", keyStage: "KS3", year: 8 }),
    examTutors: async () => [{ id: "t1" }],
    download: async (p) => Buffer.from("pdf:" + p.path)
  };
  D._setEnv(env);
  return { db, sent, bells, env, advance: (ms) => { t += ms; } };
}
const rows = (db) => [...db.store.entries()].filter(([k]) => k.startsWith(D.COL + "/")).map(([, v]) => v);

test("posting queues every student, parent and tutor, and sends each once", async () => {
  const w = world();
  const exam = w.db.store.get(EX);
  const q = await D.enqueue("c1", "x1", exam, { auds: ["online"], ids: [], tutors: "first" });
  assert.equal(q.total, 4, "s1, s1's parent, s2, tutor (s3 is in another Year)");
  await D.drain(q.created);
  assert.deepEqual(w.sent.map((m) => m.to).sort(), ["p1@x", "s1@x", "s2@x", "t1@x"]);
  assert.ok(rows(w.db).every((r) => r.status === "sent"));
  /* Same post again: nothing new. */
  const again = await D.enqueue("c1", "x1", exam, { auds: ["online"], ids: [], tutors: "first" });
  assert.equal(again.created.length, 0);
});

test("parents get every paper; students and tutors never get one", async () => {
  const w = world();
  const q = await D.enqueue("c1", "x1", w.db.store.get(EX), { auds: ["online"], tutors: "first" });
  await D.drain(q.created);
  const parent = w.sent.find((m) => m.to === "p1@x");
  assert.deepEqual(parent.att.map((a) => a.filename), ["Paper 1.pdf", "Paper 2.pdf"]);
  assert.match(parent.html, /2 exam papers are/);
  for (const to of ["s1@x", "s2@x", "t1@x"]) assert.equal(w.sent.find((m) => m.to === to).att.length, 0);
});

test("a failed email is retried by the sweep and says it is a resend", async () => {
  const w = world({ failFor: new Set(["p1@x"]) });
  const q = await D.enqueue("c1", "x1", w.db.store.get(EX), { auds: ["online"], tutors: "first" });
  await D.drain(q.created);
  const failed = rows(w.db).find((r) => r.role === "parent");
  assert.equal(failed.status, "failed");
  assert.ok(!w.sent.some((m) => m.to === "p1@x"));
  w.advance(3 * 60000);
  await D.drain(await D.dueRows());
  const mail = w.sent.find((m) => m.to === "p1@x");
  assert.ok(mail, "the parent gets the exam on the retry even though their bell already exists");
  assert.match(mail.subject, /^\[Resent\]/);
  assert.match(mail.html, /This is a resend/);
  assert.equal(rows(w.db).find((r) => r.role === "parent").status, "sent");
});

test("a run that died mid-send is picked up once its lease runs out", async () => {
  const w = world();
  const q = await D.enqueue("c1", "x1", w.db.store.get(EX), { auds: ["online"] });
  await D.claim(q.created[0]);                 /* claimed, then the instance died */
  assert.equal((await D.dueRows()).length, q.created.length - 1);
  w.advance(7 * 60000);
  await D.drain(await D.dueRows());
  assert.ok(rows(w.db).every((r) => r.status === "sent"));
});

test("developer mode's freeze holds the row and nothing is sent", async () => {
  const w = world({ hold: true });
  const q = await D.enqueue("c1", "x1", w.db.store.get(EX), { auds: ["online"] });
  await D.drain(q.created);
  assert.equal(w.sent.length, 0);
  assert.ok(rows(w.db).every((r) => r.status === "held"));
});

test("catch-up queues open exams once, marked as resends; closed exams are left alone", async () => {
  const w = world();
  w.db.store.set("classrooms/c1/exams/old", Object.assign({}, w.db.store.get(EX), { submissionDeadline: { toDate: () => new Date(1_700_000_000_000) } }));
  w.db.store.set("classrooms/c1/exams/draft", { status: "Draft", audiences: { online: false } });
  const first = await D.catchupOnce();
  assert.equal(first.exams, 1);
  assert.equal(first.skippedClosed, 1);
  assert.equal(await D.catchupOnce(), null, "runs once per version");
  await D.drain(await D.dueRows());
  assert.equal(w.sent.length, 4);
  assert.ok(w.sent.every((m) => /^\[Resent\]/.test(m.subject)));
});

test("an exam unpublished before delivery is cancelled, not sent", async () => {
  const w = world();
  const q = await D.enqueue("c1", "x1", w.db.store.get(EX), { auds: ["online"] });
  w.db.store.set(EX, Object.assign({}, w.db.store.get(EX), { status: "Closed" }));
  await D.drain(q.created);
  assert.equal(w.sent.length, 0);
  assert.ok(rows(w.db).every((r) => r.status === "cancelled"));
});

test("older exams with one examPdf* paper still attach it", async () => {
  const w = world({ exam: { papers: undefined, examPdfPath: "p/old.pdf", examPdfName: "Old paper.pdf" } });
  const q = await D.enqueue("c1", "x1", w.db.store.get(EX), { auds: ["online"] });
  await D.drain(q.created);
  assert.deepEqual(w.sent.find((m) => m.to === "p1@x").att.map((a) => a.filename), ["Old paper.pdf"]);
});
