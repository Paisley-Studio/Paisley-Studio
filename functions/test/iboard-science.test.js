/* iBoard science: balancing, circuits, lenses, atoms, and every diagram paints (js/iboard/iboard-science.js). */
const test = require("node:test");
const assert = require("node:assert/strict");
const M = (global.IBoardMaths = require("../../js/iboard/iboard-maths.js"));
const S = (global.IBoardScience = require("../../js/iboard/iboard-science.js"));
for (const n of ["chem", "physics", "bio"]) require(`../../js/iboard/iboard-${n}.js`);
const F = (global.IBoardFormulas = require("../../js/iboard/iboard-formulas.js"));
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
  assert.ok(S.facts(M.command("atom Cl", pen)).includes("= 35 − 17 = 18"));
  assert.equal(M.command("Al2(SO4)3", pen).t[2], "= 342"); assert.equal(M.command("Ca(OH)2", pen).id, "chemical"); assert.equal(S.formula("Hello"), null);
});
test("everything on the shelves can be typed by name, is valid, and paints without a page", () => {
  const seen = []; const grad = { addColorStop() {} };
  const ok = (...a) => assert.ok(a.filter((v) => typeof v === "number").every(Number.isFinite), "a number is not finite"), kit = {
    createRadialGradient: (...a) => { ok(...a); assert.ok(a[2] >= 0 && a[5] >= 0); return grad; }, createLinearGradient: (...a) => { ok(...a); return grad; },
    ellipse: (...a) => { ok(...a); assert.ok(a[2] >= 0 && a[3] >= 0, "negative radius"); }, arc: (...a) => { ok(...a); assert.ok(a[2] >= 0, "negative radius"); }, setLineDash() {}, measureText: () => ({ width: 10 }), fillText: (s, ...a) => { ok(...a); assert.ok(!/NaN|undefined|Infinity/.test(String(s)), s); seen.push(s); } };
  const x = new Proxy({}, { get: (_, k) => kit[k] || ((...a) => { ok(...a); seen.push(k); }), set: () => true });
  const h = { font() {}, label(_, s, ...a) { ok(...a); assert.ok(!/NaN|undefined|Infinity/.test(String(s)), s); } };
  for (const i of S.LIST) {
    const f = M.command(i.name, pen); assert.ok(f && f.k === "sci" && f.id === i.id, i.name); assert.ok(M.valid(JSON.parse(JSON.stringify(f))), i.name);
    for (const v of [f, { ...f, l: 0 }, { ...f, r: 1 }, { ...f, q: 1 }, { ...f, r: 1, v: 1 }, { ...f, r: 1, n: 1 }]) for (const at of [0, 0.6, 1.9, 3.7, 5.2, 9.9, 26.4]) try { S.draw(x, v, h, at); } catch (e) { e.message = `${i.id} at ${at}: ${e.message}`; throw e; }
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
test("typed options make the right picture, and wrong ones are explained", () => {
  const want = { "atom Fe": "atom Fe", "energy levels Cr": "levels Cr", "ionic bonding MgCl2": "ionic MgCl2", "FeCl3": "chemical iron(III) chloride", "copper sulphate": "chemical copper sulfate", "flame test copper": "flametest Cu", "diamond": "giant Diamond", "ethanoic acid": "organic ethanoic acid", "skin cold": "skin Cold", "punnett square Tt x tt": "punnett Tt x tt", "pinhole camera 40, 20, 5": "pinhole 40, 20, 5", "digestion": "digestive ", "electric motor": "motor ", "human body skeleton": "body Skeleton" };
  for (const [t, w] of Object.entries(want)) { const f = M.command(t, pen); assert.equal(`${f.id} ${f.o || ""}`, w, t); assert.ok(M.valid(JSON.parse(JSON.stringify(f)))); }
  assert.throws(() => M.command("pinhole camera 40", pen), /such as 30, 15, 10/); assert.throws(() => S.set(M.command("punnett square", pen), "Bb x Cc"), /one letter/);
  assert.ok(S.facts(M.command("pinhole camera 40, 20, 5", pen)).includes("Image height = 5 × 20 ÷ 40 = 2.5 cm"));
  assert.equal(S.config(24), "1s² 2s² 2p⁶ 3s² 3p⁶ 4s¹ 3d⁵"); assert.equal(S.config(26), "1s² 2s² 2p⁶ 3s² 3p⁶ 4s² 3d⁶"); assert.equal(S.ALL.length, 118);
  for (const c of Object.keys(S.CHEM)) S.facts(M.command(c, pen));
});
test("calculators show the steps and the right answer", () => {
  const last = (t) => M.command(t, pen).t.slice(-1)[0], run = (id, v) => F.by(id).run(v);
  assert.equal(last("ohms law V=12 R=6"), "I = 2 A"); assert.equal(last("15% of 80"), "A = 12"); assert.equal(last("kinetic energy E=9 m=2"), "v = 3 m/s");
  assert.ok(M.command("how many moles in 36 g of H2O", pen).t.includes("= 36 ÷ 18 = 2 mol"));
  assert.equal(run("ram", { l: "35 75, 37 25" }).pop(), "= 35.5"); assert.throws(() => run("ram", { l: "35 75, 37 20" }), /add up to 95/);
  assert.equal(run("empirical", { l: "Fe 70, O 30" }).pop(), "Empirical formula: Fe₂O₃"); assert.equal(run("empirical", { l: "C 40, H 6.7, O 53.3" }).pop(), "Empirical formula: CH₂O");
  assert.equal(run("reacting", { r: "Mg + O2 -> MgO", a: "Mg", m: "12", b: "MgO" }).pop(), "Mass of MgO = 0.5 × 40 = 20 g"); assert.match(run("reacting", { r: "Al + O2 -> Al2O3", a: "Al", m: "54", b: "Al2O3" }).pop(), /= 102 g$/);
  assert.ok(run("limiting", { r: "H2 + O2 -> H2O", m: "4, 16" }).some((l) => /O₂ runs out first/.test(l)));
  assert.match(run("titre", { c: "0.1", v: "25", k: "1:2", w: "20" }).pop(), /= 0.25 mol/); assert.equal(run("dilute", { a: "2", b: "50", c: "", d: "250" }).pop(), "C₂ = 0.4 mol/dm³");
  assert.ok(run("suvat", { s: "20", u: "0", v: "", a: "10", t: "" }).includes("v = √(0² + 2 × 10 × 20) = 20 m/s")); assert.throws(() => run("suvat", { u: "1", t: "2" }), /three boxes/);
  assert.ok(run("nth", { l: "2, 5, 10, 17" }).some((l) => l === "nth term = n² + 1")); assert.ok(run("hcf", { l: "24, 36" }).pop().endsWith("72"));
  for (const c of F.LIST) if (c.blank) { const v = {}; c.fields.forEach((f, i) => { v[f[0]] = i ? "3" : ""; }); const a = c.run(v); for (const f of c.fields.slice(1)) { const w = { ...v, [c.fields[0][0]]: "50", [f[0]]: "" }; assert.ok(c.run(w).length >= 4, c.id); } assert.ok(a.length >= 4); assert.throws(() => c.run({}), /but one/); }
});
test("the x and y table shows how each point was worked out", () => {
  const f = M.command("y = x^2 - 4x + 3", { ...pen, x: 800, y: 450 }), [t] = M.sheets(f.q, f.v), row = t.find((r) => r[0] === "−1");
  assert.deepEqual(row, ["−1", "(−1)² − 4 × (−1) + 3 = 1 + 4 + 3", "8", "(−1, 8)"]);
  const g = M.grid(t, 20, "#263331"); assert.ok(M.valid({ ...g, x: 10, y: 10 })); assert.equal(M.sheets("x^2+y^2=25; x+y=7", [-10, 10, -10, 10]).length, 2);
});
