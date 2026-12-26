/* iBoard science: balancing, circuits, lenses, atoms, and every diagram paints (js/iboard/iboard-science.js). */
const test = require("node:test");
const assert = require("node:assert/strict");
const M = (global.IBoardMaths = require("../../js/iboard/iboard-maths.js"));
const S = (global.IBoardScience = require("../../js/iboard/iboard-science.js"));
const pen = { c: "#263331", w: 5, x: 0, y: 0 };

test("reactions are balanced with the smallest whole numbers", () => {
  const all = { "H2 + O2 -> H2O": "2 1 2", "Fe + O2 = Fe2O3": "4 3 2", "C3H8 + O2 → CO2 + H2O": "1 5 3 4", "Al + HCl -> AlCl3 + H2": "2 6 2 3", "Ca(OH)2 + HCl -> CaCl2 + H2O": "1 2 1 2", "KMnO4 + HCl -> KCl + MnCl2 + H2O + Cl2": "2 16 2 2 8 5", "2H2 + O2 -> 2H2O": "2 1 2", "NaOH + HCl -> NaCl + H2O": "1 1 1 1" };
  for (const [r, k] of Object.entries(all)) assert.equal(S.balance(r).k.join(" "), k, r);
  assert.throws(() => S.balance("H2 -> O2"), /H and O are only on one side/);
  assert.equal(M.command("H2 + O2 -> H2O", pen).k, "text"); assert.equal(M.command("x + y = 7", pen).k, "graph");
});
test("circuits, lenses, atoms and masses", () => {
  const s = S.circuit("6 V, 2, 4", true), p = S.circuit("6 V, 2, 4", false);
  assert.equal(s.I, 1); assert.deepEqual(s.each.map((e) => e.v), [2, 4]); assert.ok(Math.abs(p.I - 4.5) < 1e-9); assert.deepEqual(p.each.map((e) => e.i), [3, 1.5]);
  assert.throws(() => S.circuit("6 V", true), /volts/); assert.throws(() => S.circuit("6 0", true));
  assert.ok(Math.abs(S.lens("10, 30").v - 15) < 1e-9); assert.ok(Math.abs(S.lens("20, 10").v + 20) < 1e-9); assert.equal(S.lens("10 10").v, Infinity);
  assert.deepEqual(S.shells(11), [2, 8, 1]); assert.deepEqual(S.shells(20), [2, 8, 8, 2]);
  assert.ok(S.facts(M.command("atom Cl", pen)).includes("Neutrons = 35 − 17 = 18"));
  assert.equal(M.command("Ca(OH)2", pen).t[2], "= 74"); assert.equal(S.formula("Hello"), null);
});
test("everything on the shelves can be typed by name, is valid, and paints without a page", () => {
  const seen = []; const grad = { addColorStop() {} };
  const x = new Proxy({}, { get: (_, k) => k === "createRadialGradient" ? (...a) => (assert.ok(a.every(Number.isFinite) && a[2] >= 0 && a[5] >= 0), grad) : k === "ellipse" ? (...a) => assert.ok(a.slice(0, 7).every(Number.isFinite) && a[2] >= 0 && a[3] >= 0) : (...a) => { seen.push(k); a.forEach((v) => typeof v === "number" && assert.ok(Number.isFinite(v), String(k))); }, set: () => true });
  const h = { font() {}, label() {} };
  for (const i of S.LIST) {
    const f = M.command(i.name, pen); assert.ok(f && f.k === "sci" && f.id === i.id, i.name); assert.ok(M.valid(JSON.parse(JSON.stringify(f))), i.name);
    for (const v of [f, { ...f, l: 0 }, { ...f, r: 1 }, { ...f, q: 1 }]) S.draw(x, v, h, 3.7);
    const b = M.bounds(f); assert.ok(b[2] > b[0] && b[3] > b[1]); M.facts(f);
  }
  for (const m of Object.keys(S.MOL)) S.draw(x, M.command("molecule " + m, pen), h, 1);
  for (const e of S.EL) S.draw(x, M.command("atom " + e.s, pen), h, 1);
  assert.ok(seen.length > 1000);
});
test("bad science from the database is dropped", () => {
  const f = M.command("series 6V 2 4", pen);
  for (const b of [{ id: "nothing" }, { o: "<b>" }, { o: "6 V" }, { o: undefined }, { z: 1e9 }, { x: null }]) assert.equal(M.valid({ ...f, ...b }), false, JSON.stringify(b));
  assert.equal(M.valid({ ...M.command("LDR", pen), o: "Other" }), false);
});
