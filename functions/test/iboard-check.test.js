/* iBoard tasks: circuits are worked out, shapes and typed answers are checked (js/iboard/iboard-check.js). */
const test = require("node:test");
const assert = require("node:assert/strict");
const M = (global.IBoardMaths = require("../../js/iboard/iboard-maths.js"));
global.IBoardScience = require("../../js/iboard/iboard-science.js");
const K = require("../../js/iboard/iboard-check.js");
const pen = { c: "#263331", w: 5, x: 800, y: 450 };
const line = (...p) => ({ c: "#263331", w: 5, p });
const P = (o, x, y, q = 0, z = 1) => K.part(o, x, y, z, q);
const bad = (l) => l.filter((r) => !r.ok).map((r) => r.text);
/* a loop with a cell at the top, and whatever is put on it; the wires run straight through the parts */
const loop = [line(300, 200, 1200, 200, 1200, 700, 300, 700, 300, 204)];

test("a symbol's middle is where it was put, however it is turned", () => {
  for (const q of [0, 1, 2, 3]) for (const z of [0.8, 1, 1.7]) { const p = K.place(P("Lamp", 500, 400, q, z)); assert.ok(Math.hypot(p.c[0] - 500, p.c[1] - 400) < 1e-9); }
});
test("a series circuit is right however it is drawn", () => {
  const need = { parts: { Cell: 1, Lamp: 2, Switch: 1 }, layout: "series" };
  const parts = [P("Cell", 700, 200), P("Lamp", 500, 700), P("Lamp", 900, 700), P("Switch (closed)", 1200, 450, 1)];
  assert.deepEqual(bad(K.circuit(loop.concat(parts), need)), []);
  assert.equal(K.lit(loop.concat(parts)).length, 2);
  /* one big rectangle made by the smart pen, and four separate lines drawn by hand */
  assert.deepEqual(bad(K.circuit([{ k: "poly", g: "rect", c: "#263331", w: 5, p: [300, 200, 1200, 200, 1200, 700, 300, 700] }].concat(parts), need)), []);
  assert.deepEqual(bad(K.circuit([line(310, 195, 1190, 205), line(1205, 212, 1196, 690), line(1190, 708, 305, 695), line(296, 690, 304, 210)].concat(parts), need)), []);
  /* wires that only just reach the legs of each part */
  const legs = [line(605, 205, 300, 200, 300, 700, 415, 697), line(588, 700, 812, 702), line(985, 700, 1200, 700, 1200, 535), line(1200, 362, 1200, 200, 792, 200)];
  assert.deepEqual(bad(K.circuit(legs.concat(parts), need)), []);
  /* an open switch: the loop is right, the lamps are off */
  const open = parts.slice(0, 3).concat(P("Switch (open)", 1200, 450, 1)), r = K.circuit(loop.concat(open), need);
  assert.deepEqual(bad(r), []); assert.ok(r.some((l) => /close the switch/.test(l.text))); assert.equal(K.lit(loop.concat(open)).length, 0);
});
test("what is wrong with a circuit is said in words", () => {
  const need = { parts: { Cell: 1, Lamp: 2 }, layout: "series" }, cell = P("Cell", 700, 200), l1 = P("Lamp", 500, 700), l2 = P("Lamp", 900, 700);
  assert.match(bad(K.circuit(loop.concat(cell, l1), need))[0], /needs 2 lamps\. There is 1/);
  assert.match(bad(K.circuit([line(300, 200, 1200, 200, 1200, 700), line(300, 200, 300, 500), cell, l1, l2], need)).join(), /not joined/);
  assert.match(bad(K.circuit(loop.concat(l1, l2), need)).join(), /needs a cell or a battery/);
  assert.match(bad(K.circuit(loop.concat(cell, l1, l2, line(450, 200, 450, 460, 1000, 460, 1000, 200)), need)).join(), /Short circuit/);
  assert.match(bad(K.circuit(loop.concat(cell, l1, l2, P("Cell", 1000, 200, 2)), need)).join(), /push against each other/);
  assert.match(bad(K.circuit([], need)).join(), /Join the parts/);
  assert.equal(K.lit(loop.concat(cell, l1, l2)).length, 2);
});
const rungs = [line(300, 200, 1200, 200), line(300, 200, 300, 700, 1200, 700), line(1200, 200, 1200, 700), line(800, 200, 800, 700)];
test("parallel is told from series", () => {
  const ink = rungs.concat(P("Cell", 300, 450, 1), P("Lamp", 800, 450, 1), P("Lamp", 1200, 450, 1));
  assert.deepEqual(bad(K.circuit(ink, { parts: { Cell: 1, Lamp: 2 }, layout: "parallel" })), []);
  assert.match(bad(K.circuit(ink, { parts: { Cell: 1, Lamp: 2 }, layout: "series" })).join(), /Not in series/);
  assert.match(bad(K.circuit(loop.concat(P("Cell", 700, 200), P("Lamp", 500, 700), P("Lamp", 900, 700)), { parts: { Lamp: 2 }, layout: "parallel" })).join(), /Not in parallel/);
});
test("ammeters go in the loop and voltmeters across a part", () => {
  const need = { parts: { Cell: 1, Lamp: 1, Ammeter: 1, Voltmeter: 1 } }, cell = P("Cell", 700, 200), lamp = P("Lamp", 750, 700);
  const across = [line(560, 700, 560, 850, 660, 850), line(840, 850, 940, 850, 940, 700)];
  assert.deepEqual(bad(K.circuit(loop.concat(cell, lamp, P("Ammeter", 1200, 450, 1), P("Voltmeter", 750, 850), across), need)), []);
  assert.match(bad(K.circuit(loop.concat(cell, lamp, P("Voltmeter", 1200, 450, 1), P("Ammeter", 300, 450, 1)), need)).join(), /voltmeter blocks/);
  assert.match(bad(K.circuit(loop.concat(cell, lamp, P("Ammeter", 750, 850), across), { parts: { Ammeter: 1 } })).join(), /ammeter lets the current skip/);
});
test("a diode the wrong way round stops the current", () => {
  const right = K.circuit(loop.concat(P("Cell", 700, 200, 2), P("Lamp", 750, 700), P("Diode", 1200, 450, 1)), { parts: {} }), wrong = K.circuit(loop.concat(P("Cell", 700, 200), P("Lamp", 750, 700), P("Diode", 1200, 450, 1)), { parts: {} });
  assert.deepEqual(bad(right), []); assert.match(bad(wrong).join(), /diode faces the wrong way/);
});
test("shapes and their sizes", () => {
  const cone = M.command("cone 3 x 4 cm", pen), need = { kind: "Cone", size: "3 x 4 cm" };
  assert.deepEqual(bad(K.shape([cone], need)), []);
  assert.deepEqual(bad(K.shape([M.command("cone 4 x 3 cm", pen)], need)), ["Its sizes are not right yet"]);
  assert.match(bad(K.shape([M.command("cone 3 x 4", pen)], need))[0], /units/);
  assert.match(bad(K.shape([M.command("cylinder 3 x 4 cm", pen)], need))[0], /looks like a cylinder/);
  assert.deepEqual(bad(K.shape([M.command("3 x 6 x 4 cm", pen)], { kind: "Cuboid", size: "6 x 4 x 3 cm" })), []);
  assert.deepEqual(bad(K.shape([M.command("cube 4", pen)], { kind: "Cube" })), []);
  const ring = []; for (let i = 0; i <= 40; i++) ring.push(500 + 120 * Math.cos(i * Math.PI / 20), 400 + 120 * Math.sin(i * Math.PI / 20));
  assert.deepEqual(bad(K.shape([line(...ring)], { kind: "Circle" })), []);
});
test("typed answers: spelling, plurals, units and rounding", () => {
  const all = [["Ammeter", "ammeter", "right"], ["the zinc case", "Zinc case (−)", "right"], ["mitochondria", "Mitochondrion or mitochondria", "right"], ["ameter", "ammeter", "near"], ["voltmeter", "ammeter", "wrong"], ["", "lamp", "empty"], ["lamps", "Lamp", "right"], ["mitosis", "meiosis", "wrong"], ["37.7", "37.70 cm³", "near"], ["37.7 cm³", "37.70 cm3", "right"], ["= 37.9cm^3", "37.70 cm3", "right"], ["40 cm3", "37.7 cm3", "wrong"], ["5", "6", "wrong"], ["1/2", "0.5", "right"], ["1,200 J", "1200 J", "right"], ["x = 4", "4", "right"], ["V", "V", "right"], ["-3", "−3", "right"], ["ohm", "Ohms", "right"]];
  for (const [g, r, want] of all) assert.equal(K.words(g, r), want, `${g} for ${r}`);
});
test("a whole task is scored, and nothing is given away without the key", () => {
  const task = { pages: [{ ink: [], asks: [{ id: "a", t: "label", marks: 1 }, { id: "b", t: "answer", marks: 2 }, { id: "c", t: "work", marks: 3 }, { id: "d", t: "shape", kind: "Cone", marks: 1 }] }] };
  const pages = [{ ink: [M.command("cone 3 x 4 cm", pen)] }], say = { a: "lamp", b: "12" }, key = { a: "Lamp", b: "13" };
  const r = K.mark(task, pages, say, key); assert.deepEqual([r.got, r.of, r.auto, r.yours], [2, 7, 4, 3]); assert.deepEqual(r.asks.map((q) => q.state), ["right", "wrong", "yours", "right"]);
  assert.deepEqual(K.mark(task, pages, say, null).asks.map((q) => q.state), ["hidden", "hidden", "yours", "right"]);
});
test("hand-drawn symbols are read", () => {
  const ring = [400, 300, 500, 400];
  assert.equal(K.symbol(ring, [[418, 318, 482, 382], [482, 318, 418, 382]]).sure, "Lamp");
  assert.equal(K.symbol(ring, [[430, 325, 450, 375, 470, 325]]).sure, "Voltmeter");
  assert.equal(K.symbol(ring, [[430, 375, 450, 325, 470, 375], [438, 356, 462, 356]]).sure, "Ammeter");
  assert.equal(K.symbol(ring, [[428, 375, 432, 325, 450, 352, 468, 325, 472, 375]]).list[0], "Motor");
  assert.equal(K.symbol(ring, []).list.length, 4);
  assert.equal(K.cell([500, 300, 501, 370], [522, 318, 521, 352]).q, 0); assert.equal(K.cell([522, 318, 521, 352], [540, 300, 541, 370]).q, 2);
  assert.equal(K.cell([300, 500, 370, 500], [318, 522, 352, 521]).q, 1); assert.equal(K.cell([500, 300, 501, 370], [522, 300, 521, 372]), null);
});

test("two names for one thing are both right", () => {
  for (const [g, r] of [["bulb", "Lamp"], ["Light bulb", "lamp"], ["cell", "Dry cell"], ["mitochondria", "Mitochondrion"], ["connecting wires", "Wire"]]) assert.equal(K.words(g, r), "right", `${g} for ${r}`);
  assert.equal(K.words("battery", "Wire"), "wrong");
  assert.equal(K.words("bulbs", "Switch"), "wrong");
});
