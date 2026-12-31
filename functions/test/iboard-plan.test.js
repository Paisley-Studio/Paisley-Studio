/* Lesson plans: who has them, days, steps, tools that suit a topic, and setting a page out (js/iboard/iboard-plan-core.js). */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.join(__dirname, "..", "..");
const box = vm.createContext({ console, db: null, window: {}, document: { addEventListener() {} }, firebase: { firestore: () => ({}) } });
for (const f of ["lms-helpers.js", ...["maths", "science", "chem", "physics", "bio", "formulas", "sheet", "words", "core", "draw", "check", "page", "plan-core"].map((n) => `js/iboard/iboard-${n}.js`)]) vm.runInContext(fs.readFileSync(path.join(root, f), "utf8"), box, { filename: f });
const L = box.IBoardPlanCore, C = box.IBoardCore, M = box.IBoardMaths;
const things = ["Maths", "Physics", "Chemistry", "Biology"].flatMap((t) => [...box.IBoardPage.things(t)]);
const laws = box.IBoardSheet.LIST, calcs = box.IBoardFormulas.LIST;
const pick = (topic, sub) => L.suggest(topic, sub, things, laws, calcs);
const KS4 = box.KEY_STAGES[2], tutor = { id: "t1", status: "Active", teaching: [{ keyStage: KS4, subjectId: "chemistry", years: [10], boards: ["cambridge"] }] };
const on = { tutorsOn: true, subjects: { chemistry: { on: true, tutors: true } }, lessonPlans: { on: true } };

test("lesson plans need iBoard, the switch, and this tutor not switched off", () => {
  assert.equal(L.access(on, tutor).ok, true);
  for (const s of [{ ...on, lessonPlans: undefined }, { ...on, lessonPlans: { on: false } }, { ...on, lessonPlans: { on: true, off: { t1: true } } }, { ...on, tutorsOn: false }, { ...on, blocked: { t1: true } }, null]) assert.equal(L.access(s, tutor).ok, false);
});
test("days: weeks start on Monday, across months and years", () => {
  assert.equal([...L.week("2027-01-03")].join(" "), "2026-12-28 2026-12-29 2026-12-30 2026-12-31 2027-01-01 2027-01-02 2027-01-03");
  assert.equal(L.add("2028-02-28", 2), "2028-03-01"); assert.equal(L.isDay("2027-02-30"), false); assert.equal(L.isDay("2027-02-28"), true);
  assert.equal(L.span("16:00", "16:45"), 45); assert.equal(L.span("16:00", ""), 0);
  assert.equal(L.link("meet.google.com/abc-defg-hij"), "https://meet.google.com/abc-defg-hij"); assert.equal(L.link("javascript:alert(1)"), ""); assert.equal(L.link("Room 4"), ""); assert.equal(L.link('https://x.y/"onx'), "");
});
test("every tool named for a topic is really on the shelf", () => {
  const draw = new Set(things.flatMap((t) => [t.name, t.of])), topic = new Set(laws.map((l) => l.topic)), sum = new Set(calcs.map((c) => c.name)), lost = [];
  for (const [, names] of L.KNOWN) for (const n of names) { const has = n[0] === "#" ? topic.has(n.slice(1)) : n[0] === "=" ? sum.has(n.slice(1)) : n === "*kit" || draw.has(n); if (!has) lost.push(n); }
  assert.deepEqual([...new Set(lost)], []);
});
test("a topic brings its own tools first, only from its subject", () => {
  const first = (t, s) => pick(t, s).draw[0]?.name;
  assert.equal(first("Electrolysis", "chemistry"), "Electrolysis"); assert.equal(pick("Ionic bonding", "chemistry").draw[0].of, "Ionic bonding"); assert.equal(first("The heart", "biology"), "The heart");
  assert.equal(first("Solving quadratic equations", "mathematics"), "y = x^2 - 2x - 3"); assert.equal(first("Series and parallel circuits", "physics"), "Series circuit"); assert.equal(first("Pythagoras' theorem", "mathematics"), "Pythagoras");
  assert.equal(pick("Circuits", "physics").kit, true); assert.ok(pick("Moles", "chemistry").calcs.some((c) => c.name === "Moles and mass")); assert.ok(pick("Photosynthesis", "science").draw.length);
  assert.ok(pick("Energy", "chemistry").draw.every((t) => t.tab === "Chemistry"));
  for (const [t, s] of [["Macbeth", "english"], ["", "physics"], ["zzzz", "physics"]]) { const p = pick(t, s); assert.equal(p.draw.length + p.laws.length + p.calcs.length, 0); }
});
test("a ready plan fills the time exactly and survives saving", () => {
  for (const len of [5, 20, 40, 55, 180]) for (const [t, s] of [["Electrolysis", "chemistry"], ["Quadratics", "mathematics"], ["Macbeth", "english"]]) {
    const d = L.draft(t, len, pick(t, s)); assert.equal(L.total(d), len); assert.equal(d.length, 5); assert.ok(d.every((x) => x.mins >= 1));
    const back = L.read(JSON.stringify(d)); assert.equal(JSON.stringify(back), JSON.stringify(d));
  }
  const d = L.draft("Quadratics", 40, pick("Quadratics", "mathematics")), copy = L.again(d); assert.ok(copy.every((x, i) => x.id !== d[i].id));
});
test("broken steps and tools are dropped, not shown", () => {
  assert.equal(L.read("nope").length, 0); assert.equal(L.read('{"a":1}').length, 0);
  const [s] = L.read(JSON.stringify([{ id: "../x", kind: "constructor", mins: 9999, items: [{ t: "fig", f: { k: "sci", id: "nothing", c: "#263331" } }, { t: "calc", c: "zz" }, { t: "ask", q: " " }, { t: "ask", q: "Hi" }, null, { t: "script" }] }]));
  assert.match(s.id, /^s[a-z0-9]+$/); assert.equal(s.kind, "teach"); assert.equal(s.mins, 180); assert.equal(s.items.length, 1);
});
test("every tool fits on the page it is set out on, alone and together, and can be saved", () => {
  const ask = (q) => ({ t: "ask", q }), fig = (t) => ({ t: "fig", n: t.name, f: t.make() }), law = (l) => ({ t: "fig", n: l.name, f: L.lawFig(l) });
  const check = (items, what) => {
    const ink = L.layout(items); assert.equal(C.readInk(JSON.stringify(ink)).length, ink.length, what + ": a figure is not valid");
    const B = ink.map((f) => M.bounds(f)); for (const b of B) assert.ok(b[0] >= -1 && b[1] >= -1 && b[2] <= 1601 && b[3] <= 901, `${what} leaves the page: ${b.map(Math.round)}`);
    for (let i = 0; i < B.length; i++) for (let j = 0; j < i; j++) assert.ok(B[i][0] >= B[j][2] - 1 || B[j][0] >= B[i][2] - 1 || B[i][1] >= B[j][3] - 1 || B[j][1] >= B[i][3] - 1, `${what}: ${i} and ${j} overlap`);
  };
  for (const t of things) { check([fig(t)], t.name); check([ask("What is this?"), fig(t)], t.name + " with a question"); }
  for (const l of laws) check([law(l)], l.name);
  for (let i = 0; i < things.length; i += 7) for (const n of [2, 3, 4, 6, 9, 12]) check(Array.from({ length: n }, (_, k) => fig(things[(i + k * 5) % things.length])), n + " tools from " + i);
  check([ask("A long question. ".repeat(60)), ask("Another one?"), fig(things[0]), fig(things[30])], "long questions"); check([ask("word ".repeat(380))], "a full page of words"); check([ask("x".repeat(900))], "one endless word");
});
test("it says a question can be worked out only when it can", () => {
  assert.equal(L.solvable("Find where the curve y = x^2 + 3x - 4 meets the line y = 2x + 2"), true); assert.equal(L.solvable("What do you already know about acids?"), false); assert.equal(L.solvable(""), false);
});
