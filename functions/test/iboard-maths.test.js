/* iBoard maths: equations, working, sizes, and rough drawings to perfect figures (js/iboard/iboard-maths.js). */
const test = require("node:test");
const assert = require("node:assert/strict");
const M = require("../../js/iboard/iboard-maths.js");

const pen = { c: "#263331", w: 5, x: 800, y: 450 };
const close = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, a + " is not " + b);
/* A shaky hand: points every few units along the corners, each off by up to `shake`. Repeatable. */
const hand = (seed) => { let s = seed; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647) * 2 - 1;
  return (pts, shake = 5) => { const out = []; for (let i = 1; i < pts.length; i++) { const [a, b] = [pts[i - 1], pts[i]], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 9); for (let k = i === 1 ? 0 : 1; k <= n; k++) out.push(a[0] + (b[0] - a[0]) * k / n + rnd() * shake, a[1] + (b[1] - a[1]) * k / n + rnd() * shake); } return out; }; };
const ring = (cx, cy, rx, ry) => Array.from({ length: 41 }, (_, i) => [cx + rx * Math.cos(i / 40 * 6.2), cy + ry * Math.sin(i / 40 * 6.2)]);
const sides = (f) => { const n = f.p.length / 2; return Array.from({ length: n }, (_, i) => { const j = (i + 1) % n; return Math.hypot(f.p[2 * j] - f.p[2 * i], f.p[2 * j + 1] - f.p[2 * i + 1]); }); };

test("equations are read the way people type them", () => {
  for (const q of ["y = x^2 - 2x - 3", "x²−2x−3", "f(x)=x^2-2*x-3", "(x-3)(x+1)", "x^2 = 2x + 3", "y=x**2-2x-3"]) assert.deepEqual(M.parse(q).p, [-3, -2, 1], q);
  assert.deepEqual(M.parse("-x^2").p, [0, 0, -1]);
  assert.deepEqual(M.parse("3(x+2)^2/2").p, [6, 6, 1.5]);
  assert.equal(M.parse("y=-0.5x^2+x").text, "y = −0.5x² + x");
  close(M.parse("sin(x)").f(30), 0.5); close(M.parse("2^x").f(5), 32); close(M.parse("1/x").f(4), 0.25);
  for (const bad of ["", "y = ", "x^2 +", "(x+1", "x+1)", "alert(1)", "y = 2z", "x = 1 = 2", "1/0"]) assert.throws(() => M.parse(bad), Error, bad);
});
test("quadratics: roots, turning point and working are right", () => {
  assert.deepEqual(M.key([-3, -2, 1]), { D: 16, roots: [-1, 3], top: [1, -4], cut: -3 });
  assert.deepEqual(M.working("x^2-2x-3"), ["y = x² − 2x − 3", "a = 1,  b = −2,  c = −3", "b² − 4ac = (−2)² − 4 × 1 × (−3) = 16", "x = (−b ± √(b² − 4ac)) ÷ 2a", "x = (2 ± √16) ÷ 2", "x = −1  or  x = 3", "Turning point: (1, −4), a minimum", "Crosses the y axis at (0, −3)"]);
  assert.ok(M.working("x^2+1").some((l) => /no real roots/.test(l)));
  assert.ok(M.working("x^2-4x+4").some((l) => /x = 2 {2}\(one repeated root\)/.test(l)));
  assert.ok(M.working("x^2-2").includes("x ≈ −1.414  or  x ≈ 1.414  (3 d.p.)"));
  assert.ok(M.working("-x^2+4").some((l) => /maximum/.test(l)));
  for (let i = 0; i < 400; i++) { const [a, b, c] = [(i % 9) - 4 || 5, (i % 13) - 6, (i % 17) - 8], k = M.key([c, b, a]); for (const r of k.roots) close(a * r * r + b * r + c, 0, 1e-6); assert.equal(k.roots.length, b * b - 4 * a * c > 0 ? 2 : b * b - 4 * a * c === 0 ? 1 : 0); }
});
test("the window always shows the roots, the turning point and a real range", () => {
  for (const q of ["x^2-2x-3", "x^2+1", "-3x^2+40", "0.01x^2-5", "x^2-200x+9999", "2x+1", "x/100", "5", "sin(x)", "tan(x)", "1/x", "ln(x)", "x^3-4x", "sqrt(x)", "0"]) {
    const e = M.parse(q), v = M.view(e), k = M.key(e.p);
    assert.ok(v.every(Number.isFinite) && v[1] > v[0] && v[3] > v[2], q + " " + v);
    if (k && k.top) { for (const r of k.roots) assert.ok(r >= v[0] && r <= v[1], q); assert.ok(k.top[0] > v[0] && k.top[0] < v[1] && k.top[1] >= v[2] && k.top[1] <= v[3], q); }
    assert.equal(M.valid(M.command(q === "5" || q === "0" ? "y=" + q : q, pen)), true, q);
  }
});
test("the x and y table, and the curve through points a class worked out", () => {
  const [xs, ys] = M.values("x^2-2x-3", [-3, 5, -5, 13]);
  assert.deepEqual(xs, ["−3", "−2", "−1", "0", "1", "2", "3", "4", "5"]); assert.deepEqual(ys, ["12", "5", "0", "−3", "−4", "−3", "0", "5", "12"]);
  assert.deepEqual(M.through("(-1,0) (0,-3) (3,0)"), [-3, -2, 1]);
  assert.deepEqual(M.through("(0,1), (1,3), (2,5)"), [1, 2]);
  assert.deepEqual(M.through("(-2,5)(-1,0)(0,-3)(1,-4)(2,-3)"), [-3, -2, 1]);
  assert.throws(() => M.through("(0,0) (1,1) (2,4) (3,8)"), /No straight line or quadratic/);
  assert.throws(() => M.through("(1,2) (1,3)"), /same x/);
  const p = [1 / 3, -2 / 7, 1.5]; M.parse(M.write(p)).p.forEach((v, i) => close(v, p[i], 1e-8));
});
test("typing makes the right figure", () => {
  const k = (t) => { const f = M.command(t, pen); assert.ok(M.valid(f), t); return f; };
  for (const t of ["3 x 6 x 4", "3x6x4", "3 by 6 by 4 cm", "box 3 6 4", "3×6×4"]) { const f = k(t); assert.equal(f.k, "box"); assert.deepEqual(f.d, [3, 6, 4]); }
  assert.deepEqual(k("cube 5cm").d, [5, 5, 5]); assert.equal(k("cube 5cm").u, "cm");
  assert.equal(k("3 by 6").g, "rect"); assert.equal(k("4 x 4").g, "square"); assert.equal(k("circle 5").k, "ellipse");
  assert.equal(k("3x").k, "graph"); assert.equal(k("2x+1").k, "graph"); assert.equal(k("3x^2").k, "graph"); assert.equal(k("(0,1) (1,3)").k, "graph");
  assert.deepEqual(k("3 6 4").d, [3, 6, 4]); assert.throws(() => k("3 6 4 9"), /two sizes/);
  assert.throws(() => k("cube 3 by 6"), /three sizes/); assert.throws(() => k("triangle 1 2 9"), /No triangle/);
});
test("sizes are exact in proportion, and the answers are right", () => {
  const box = M.command("3 x 6 x 4 cm", pen), P = M.boxParts(box), len = (e) => Math.hypot(...e.a.map((v, i) => v - e.b[i]));
  assert.equal(P.E.length, 12); assert.equal(P.E.filter((e) => e.hidden).length, 3);
  [3, 4, 6].forEach((want, ax) => P.E.filter((e) => e.ax === ax).forEach((e) => close(len(e), want)));
  assert.deepEqual(M.facts(box), ["Volume = 3 × 6 × 4 = 72 cm³", "Surface area = 2 × (3 × 6 + 3 × 4 + 6 × 4) = 108 cm²"]);
  const t = M.command("triangle 5 3 4", pen), s = sides(t); close(s[0] / s[2], 4 / 3); close(s[1] / s[2], 5 / 3); assert.match(M.facts(t)[1], /½ × 4 × 3 = 6$/);
  assert.match(M.facts(M.command("circle 5", pen))[0], /≈ 78\.54$/);
  assert.deepEqual(M.resize(box, "2").d, [2, 2, 2]); assert.throws(() => M.resize(box, "3 by 6"), /three sizes/);
});
test("rough drawings become the perfect figure", () => {
  for (let seed = 1; seed <= 60; seed++) {
    const h = hand(seed * 7919), read = (...s) => M.read(s, pen), at = "seed " + seed;
    assert.equal(M.name(read(h([[100, 100], [500, 118]]))), "Line", at);
    assert.equal(M.name(read(h(ring(400, 400, 150, 158)))), "Circle", at);
    assert.equal(M.name(read(h(ring(400, 400, 220, 120)))), "Oval", at);
    const sq = read(h([[100, 100], [306, 96], [300, 300], [98, 304], [103, 104]])); assert.equal(M.name(sq), "Square", at); sides(sq).forEach((l, _, a) => close(l, a[0]));
    assert.equal(M.name(read(h([[100, 100], [506, 104], [500, 300], [98, 296], [100, 104]]))), "Rectangle", at);
    const tr = read(h([[100, 400], [402, 396], [250, 140], [104, 402]])); assert.equal(M.name(tr), "Triangle", at);
    const rt = read(h([[100, 100], [96, 400], [500, 404], [102, 104]])), S = sides(rt).sort((a, b) => a - b); close(S[0] ** 2 + S[1] ** 2, S[2] ** 2, 1e-3);
    assert.equal(M.name(read(h([[100, 100], [306, 96]]), h([[304, 100], [300, 300]]), h([[298, 304], [98, 300]]), h([[100, 298], [103, 104]]))), "Square", at + " side by side");
  }
});
test("a cube drawn by hand is seen as a cube, in the ways people draw one", () => {
  const A = [[300, 300], [500, 300], [500, 500], [300, 500]], B = A.map(([x, y]) => [x + 90, y - 85]), loop = (q) => [...q, q[0]];
  for (let seed = 1; seed <= 60; seed++) {
    const h = hand(seed * 104729), at = "seed " + seed;
    const two = [h(loop(A)), h(loop(B)), ...A.map((p, i) => h([p, B[i]]))];
    const seen = [h(loop(A)), h([A[0], B[0], B[1], B[2], A[2]]), h([A[1], B[1]])];
    const lines = [...A.map((p, i) => h([p, A[(i + 1) % 4]])), ...B.map((p, i) => h([p, B[(i + 1) % 4]])), ...A.map((p, i) => h([p, B[i]]))];
    for (const [n, s] of Object.entries({ two, seen, lines })) { const f = M.read(s, pen); assert.ok(f && f.k === "box", at + " " + n); assert.equal(M.name(f), "Cube", at + " " + n); assert.ok(M.valid(f)); }
    assert.equal(M.whole(lines), true); assert.equal(M.whole(seen), false);
    assert.equal(M.read([...two, h([[300, 500], [590, 215]])], pen), null, at + " a diagonal is not swallowed");
    assert.equal(M.read([...seen, h([[380, 540], [390, 552]], 1)], pen), null, at + " a label is not swallowed");
    const C = A.map(([x, y]) => [x < 400 ? 200 : 620, y]), D = C.map(([x, y]) => [x + 90, y - 85]);
    assert.equal(M.name(M.read([h(loop(C)), h(loop(D)), ...C.map((p, i) => h([p, D[i]]))], pen)), "Box", at + " long");
  }
});
test("writing and scribbles are left alone", () => {
  for (let seed = 1; seed <= 60; seed++) {
    const h = hand(seed * 31337), no = (s, n) => assert.equal(M.read(s, pen), null, n + " seed " + seed);
    no([h([[100, 100], [140, 200], [180, 100], [220, 200], [260, 100]])], "zigzag");
    no([h(Array.from({ length: 30 }, (_, i) => [100 + i * 10, 200 + 60 * Math.sin(i / 3)]))], "wave");
    no([h([[100, 100], [200, 200]]), h([[200, 100], [100, 200]])], "cross");
    no([h([[100, 100], [100, 300]]), h([[200, 100], [200, 300]]), h([[60, 160], [260, 160]]), h([[60, 240], [260, 240]])], "hash");
    no([h(Array.from({ length: 30 }, (_, i) => [100 + i * 10, 400 - 300 + ((i - 15) ** 2)]))], "U curve");
  }
});
test("figures: move, grow and bad data", () => {
  for (const t of ["3x6x4", "circle 5", "triangle 3 4 5", "x^2"]) { const f = M.command(t, pen), b = M.bounds(f), g = M.bounds(M.move(f, 10, 20)); close(g[0] - b[0], 10); close(g[1] - b[1], 20); const s = M.bounds(M.scale(f, 1.2, 1.2)); close(s[0], b[0], 1e-6); close((s[2] - s[0]) / (b[2] - b[0]), 1.2); }
  for (const f of [{ k: "box", x: 1, y: 1, z: 1, d: [1, 1], a: 0, e: 0 }, { k: "graph", x: 0, y: 0, gw: 600, gh: 500, q: "alert(1)", v: [0, 1, 0, 1] }, { k: "text", x: 0, y: 0, z: 20, t: [5] }, { k: "line", p: [1, 2, 3, null] }, { k: "script" }, { k: "ellipse", x: 0, y: 0, rx: 5, ry: 5, u: "<b>" }]) assert.equal(M.valid(f), false, JSON.stringify(f));
});
