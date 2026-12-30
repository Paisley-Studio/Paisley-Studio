/* Who gets iBoard, and the ink helpers (js/iboard/iboard-core.js with the real lms-helpers.js). */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.join(__dirname, "..", "..");
const box = vm.createContext({ console, db: null, window: {}, document: { addEventListener() {} }, firebase: { firestore: () => ({}) } });
for (const f of ["lms-helpers.js", "js/iboard/iboard-maths.js", "js/iboard/iboard-science.js", "js/iboard/iboard-chem.js", "js/iboard/iboard-physics.js", "js/iboard/iboard-bio.js", "js/iboard/iboard-formulas.js", "js/iboard/iboard-sheet.js", "js/iboard/iboard-words.js", "js/iboard/iboard-core.js"]) vm.runInContext(fs.readFileSync(path.join(root, f), "utf8"), box, { filename: f });
const C = box.IBoardCore;
const plain = (v) => JSON.parse(JSON.stringify(v));
const KS3 = box.KEY_STAGES[1], KS4 = box.KEY_STAGES[2];
const tutor = { id: "t1", name: "Tess", status: "Active", teaching: [{ keyStage: KS4, subjectId: "mathematics", years: [10], boards: ["edexcel"] }, { keyStage: KS3, subjectId: "english", years: [] }] };
const on = { tutorsOn: true, subjects: { mathematics: { on: true, tutors: true, years: [] } } };

test("before any setting: maths and sciences for the desk, nothing for tutors", () => {
  const subs = new Set(C.deskClasses({}).map((c) => c.subjectId));
  assert.deepEqual([...subs].sort(), ["biology", "chemistry", "further-mathematics", "mathematics", "physics", "science"]);
  assert.equal(C.tutorAccess({}, tutor).ok, false);
});
test("a tutor gets only the Years and exam boards they teach", () => {
  assert.deepEqual(plain(C.tutorAccess(on, tutor).classes), [{ subjectId: "mathematics", keyStage: KS4, year: 10, boards: ["edexcel"] }]);
  assert.equal(C.classesText(C.tutorAccess(on, tutor).classes), "Mathematics Year 10");
  assert.equal(C.yearsText([3, 4, 5, 9].map((year) => ({ keyStage: KS3, year }))), "Years 3\u20135, 9");
});
test("each switch closes it, and says why", () => {
  const why = (s, t) => { const a = C.tutorAccess(s, t || tutor); assert.equal(a.ok, false); return a.why; };
  assert.match(why({ ...on, tutorsOn: false }), /off for all/);
  assert.match(why({ ...on, blocked: { t1: true } }), /this tutor/);
  assert.match(why(on, { ...tutor, status: "Suspended" }), /suspended/i);
  assert.match(why(on, { id: "x" , teaching: [] }), /No subjects/);
  for (const m of [{ on: false, tutors: true }, { on: true, tutors: false }, { on: true, tutors: true, years: [11] }]) why({ ...on, subjects: { mathematics: m } });
});
test("ink: tidy keeps both ends, the eraser hits the line between points, bad ink is dropped", () => {
  const t = plain(C.tidy([0, 0, 0.5, 0.5, 100, 0, 100.9, 0]));
  assert.deepEqual(t, [0, 0, 100, 0, 101, 0]);
  const s = { c: "#263331", w: 4, p: [0, 0, 100, 0] };
  assert.equal(C.hits(s, 50, 10, 12), true);
  assert.equal(C.hits(s, 50, 40, 12), false);
  assert.equal(C.hits({ ...s, p: [5, 5] }, 8, 5, 12), true);
  assert.equal(C.readInk(JSON.stringify([s, { c: "red", w: 4, p: [1, 2] }, { c: "#263331", w: 4, p: [1, "x"] }, null])).length, 1);
  assert.equal(C.readInk("not json").length, 0);
  const cube = { c: "#263331", w: 4, k: "box", x: 800, y: 450, z: 50, d: [3, 6, 4], a: 0.6, e: 0.38, n: 1, u: "cm" };
  assert.equal(C.readInk(JSON.stringify([s, cube, { ...cube, d: [3] }, { ...cube, k: "other" }])).length, 2);
  assert.equal(C.hits({ c: "#263331", w: 4, k: "line", p: [0, 0, 100, 0] }, 50, 5, 12), true);
});
