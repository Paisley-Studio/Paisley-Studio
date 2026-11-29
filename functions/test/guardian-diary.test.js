// Run: cd functions && npm test        (node:test; no Firebase needed)
// Guardian Diary: who may open a class, which work counts, and the browser's "to check" logic.
process.env.GCLOUD_PROJECT = process.env.GCLOUD_PROJECT || "paisley-test";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const G = require("../guardian-diary")._internals;

const ts = (ms) => ({ toDate: () => new Date(ms) });
const DAY = 86400000;

test("a tutor opens only the classes they teach (subject, Key Stage, board)", () => {
  const cls = { subjectId: "mathematics", keyStage: "KS3", board: "cambridge" };
  assert.equal(G.teaches({ subjects: ["Mathematics"], keyStages: ["KS3"] }, cls), true, "subject names compare normalised");
  assert.equal(G.teaches({ subjects: ["english"], keyStages: ["KS3"] }, cls), false);
  assert.equal(G.teaches({ subjects: ["mathematics"], keyStages: ["KS4"] }, cls), false);
  assert.equal(G.teaches({ subjects: ["mathematics"] }, Object.assign({}, cls, { board: "edexcel" })), false, "no boardScope = Cambridge only");
});

test("work counts once it reached students; its date is the latest post or release", () => {
  assert.equal(G.postedAnywhere({ audiences: { online: false, remote: false, tutors: true } }), false);
  assert.equal(G.postedAnywhere({ audiences: { online: false }, releasedTo: ["s1"] }), true);
  const at = G.postedAt({ createdAt: ts(1000), publication: { online: { publishedAt: ts(5000) } }, releaseLog: [{ at: ts(9000) }] });
  assert.equal(at, 9000);
  assert.equal(G.marked({ status: "Graded", released: false }, true), false, "an unreleased exam mark is not shown to parents");
  assert.equal(G.marked({ status: "Graded" }, false), true);
});

/* The browser module, run in a sandbox. */
function browserDiary() {
  const src = fs.readFileSync(path.join(__dirname, "..", "..", "js", "diary", "guardian-diary.js"), "utf8");
  const ctx = { window: {}, lmzSubjectKeys: (a) => a.map((x) => String(x).toLowerCase()), lmzSubjectLabel: (k) => k[0].toUpperCase() + k.slice(1) };
  ctx.window.lmzSubjectKeys = ctx.lmzSubjectKeys; ctx.window.lmzSubjectLabel = ctx.lmzSubjectLabel;
  vm.createContext(ctx);
  vm.runInContext(src, ctx);
  return ctx.window.GuardianDiary._internals;
}

test("parents: new and marked work is 'to check' until seen; old work is not counted", () => {
  const D = browserDiary();
  const now = Date.now();
  const cls = { subjectId: "maths", subjectName: "Mathematics" };
  const work = {
    homework: [
      { id: "h1", cid: "c1", tid: "t1", kind: "assignment", title: "HW 1", createdAt: ts(now - 2 * DAY), _cls: cls, sub: { status: "Graded", gradedAt: ts(now - DAY) } },
      { id: "h2", cid: "c1", tid: "t1", kind: "assignment", title: "HW 2", createdAt: ts(now - 90 * DAY), _cls: cls, sub: null },
      { id: "l1", cid: "c1", tid: "t1", kind: "lesson", isClasswork: true, title: "Lesson", createdAt: ts(now - DAY), _cls: cls }
    ],
    exams: [{ id: "x1", cid: "c1", kind: "exam", title: "Mid", createdAt: ts(now - DAY), _cls: cls, sub: { status: "Graded", released: false } }]
  };
  const child = { id: "s1", subjects: ["maths", "english"] };
  const seenPosted = { id: D.entryId("p1", "s1", "posted", "classrooms/c1/topics/t1/assignments/h1"), seenAt: new Date() };
  const d = D.build(child, "p1", work, [seenPosted]);
  const byTitle = (t) => d.items.find((x) => x.it.title === t);
  assert.equal(byTitle("HW 1").pending, true, "seen when set, but the marking is new");
  assert.equal(JSON.stringify(byTitle("HW 1").stages.map((s) => s.stage)), JSON.stringify(["posted", "marked"]));
  assert.equal(byTitle("HW 2").pending, false, "older than 30 days: not counted");
  assert.equal(byTitle("HW 2").unseen, true, "but can still be marked as seen");
  assert.equal(byTitle("Lesson").kind, "classwork");
  assert.equal(byTitle("Mid").marked, false, "unreleased exam marks stay hidden");
  assert.equal(d.pending, 3);
  const maths = d.subjects.find((s) => s.id === "maths");
  assert.equal(maths.pending, 3);
  assert.ok(d.subjects.find((s) => s.id === "english"), "every subject the child takes gets a card");
  assert.equal(D.itemPath(work.exams[0]), "classrooms/c1/exams/x1");
});

test("staff report: each parent's 'saw the work' and 'saw the marking' land on the right row", async () => {
  const W = require("../work-shared");
  const now = Date.now();
  const store = new Map(Object.entries({
    "classrooms/c1/topics/t1": { title: "Algebra" },
    "classrooms/c1/topics/t1/assignments/h1": { title: "HW 1", audiences: { online: true }, createdAt: ts(now - DAY) },
    "classrooms/c1/topics/t1/assignments/old": { title: "Old", audiences: { online: true }, createdAt: ts(now - 200 * DAY) },
    "classrooms/c1/topics/t1/assignments/h1/submissions/s1": { status: "Graded" },
    "classrooms/c1/exams/x1": { title: "Mid", status: "Published", audiences: { online: true }, createdAt: ts(now - DAY) },
    ["guardianDiary/p1_s1_posted_classrooms~c1~topics~t1~assignments~h1"]: { cid: "c1", seenAt: ts(now), comment: "Done together" },
    ["guardianDiary/p1_s1_marked_classrooms~c1~topics~t1~assignments~h1"]: { cid: "c1", seenAt: ts(now) }
  }));
  const ref = (p) => ({ path: p, id: p.split("/").pop(), collection: (c) => col(p + "/" + c) });
  const col = (c, filters) => ({
    where: (f, op, v) => col(c, (filters || []).concat([[f, v]])),
    get: async () => ({ docs: [...store.keys()].filter((k) => k.startsWith(c + "/") && !k.slice(c.length + 1).includes("/") && (filters || []).every(([f, v]) => store.get(k)[f] === v))
      .map((k) => ({ id: k.split("/").pop(), ref: ref(k), data: () => store.get(k) })) })
  });
  const saved = { classroomOf: W.classroomOf, resolveStudents: W.resolveStudents, parentsOfStudent: W.parentsOfStudent };
  W.classroomOf = async () => ({ id: "c1", subjectId: "maths", keyStage: "KS3", year: 8 });
  W.resolveStudents = async () => [{ id: "s1", name: "Amani" }, { id: "s2", name: "Baraka" }];
  W.parentsOfStudent = async (sid) => (sid === "s1" ? [{ id: "p1", name: "Mrs A" }] : []);
  try {
    const r = await G.report({ collection: (c) => col(c) }, "c1", 30);
    assert.equal(r.items.length, 2, "the 200-day-old homework is outside the window");
    assert.equal(r.noParents, 1);
    const hw = r.items.find((x) => x.title === "HW 1");
    const amani = hw.rows.find((x) => x.name === "Amani");
    assert.equal(amani.marked, true);
    assert.ok(amani.parents[0].posted && amani.parents[0].marked);
    assert.equal(amani.parents[0].postedComment, "Done together");
    const mid = r.items.find((x) => x.title === "Mid");
    assert.equal(mid.kind, "exam");
    assert.equal(mid.rows.find((x) => x.name === "Amani").parents[0].posted, null);
  } finally { Object.assign(W, saved); }
});
