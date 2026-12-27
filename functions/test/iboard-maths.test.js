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
test("two equations: the pasted worksheet is split up and solved", () => {
  const Q = M.questions("PART 1: SIMULTANEOUS QUADRATIC EQUATIONS (FINDING X AND Y)\n\n1. Solve the following system of equations for x and y:\ny = x^2 - 4x + 3\ny = x - 1\n\n2. Find the coordinates (x, y) where the line intersects the circle:\nx^2 + y^2 = 25\nx + y = 7\n\n3. Solve for x and y:\ny = x^2 + 2x - 8\ny = -x^2 + 4x + 4");
  assert.deepEqual(Q.map((q) => [q.n, q.eqs.length]), [[1, 2], [2, 2], [3, 2]]);
  const pts = (q) => M.solve(M.curves(q)).pts;
  assert.deepEqual(Q.map((q) => pts(q.eqs.join("; "))), [[[1, 0], [4, 3]], [[3, 4], [4, 3]], [[-2, -8], [3, 7]]]);
  assert.ok(M.working(Q[1].eqs.join(";")).includes("x² + (7 − x)² = 25"));
  assert.deepEqual(pts("x+y=5; x-y=1"), [[3, 2]]); assert.deepEqual(pts("xy=6; x+y=5"), [[2, 3], [3, 2]]); assert.deepEqual(pts("x=3; x^2+y^2=25"), [[3, -4], [3, 4]]);
  assert.deepEqual(pts("x^2+y^2=25; (x-3)^2+y^2=16"), [[3, -4], [3, 4]]); assert.deepEqual(pts("y=x^2; x^2+y^2=2"), [[-1, 1], [1, 1]]); assert.deepEqual(pts("y=x+9; x^2+y^2=1"), []);
  assert.deepEqual(M.questions("1. Solve: x2 + y2 = 25 and x + y = 7")[0].eqs.length, 2, "powers lost in copying");
  assert.equal(M.questions("H2 + O2 = H2O").length, 0);
  /* every answer must satisfy both equations */
  for (let i = 0; i < 300; i++) { const [a, b, c, m, k] = [(i % 5) - 2 || 1, (i % 7) - 3, (i % 11) - 5, (i % 3) - 1, (i % 13) - 6], q = `y = ${a}x^2 + ${b}x + ${c}; y = ${m}x + ${k}`; for (const [x, y] of pts(q)) { close(a * x * x + b * x + c, y, 1e-5); close(m * x + k, y, 1e-5); } assert.ok(M.valid(M.command(q, pen)), q); }
});
test("solids", () => {
  assert.match(M.facts(M.command("cylinder 3 x 8 cm", pen))[0], /≈ 226\.195 cm³$/); assert.match(M.facts(M.command("cone 3 x 4", pen))[1], /= 5$/); assert.match(M.facts(M.command("sphere 5", pen))[0], /≈ 523\.599$/);
  assert.throws(() => M.command("cone 3", pen), /radius and the height/);
});
test("a frustum: sizes, working and turning over", () => {
  const f = M.command("frustum 6 x 3 x 8 cm", pen), t = M.facts(f); assert.equal(M.name(f), "Frustum"); assert.ok(M.valid(f)); assert.equal(M.sizeText(f), "6 x 3 x 8 cm");
  assert.match(t[0], /= 16 cm$/); assert.match(t[1], /= 8 cm$/); assert.match(t[4], /≈ 527\.788 cm³$/); assert.match(t[6], /≈ 8\.544 cm$/); assert.match(t[7], /≈ 382\.9\d+ cm²$/);
  assert.match(M.facts(M.command("frustum 3 x 6 x 8", pen))[4], /≈ 527\.788$/, "a bucket"); assert.deepEqual(M.resize(f, "5 x 2 x 4").s, [5, 2, 4]);
  assert.throws(() => M.command("frustum 6 x 3", pen), /bottom radius/); assert.throws(() => M.command("frustum 3 x 3 x 8", pen), /cylinder 3 x 8/); assert.equal(M.valid({ ...f, s: [6, 3] }), false);
});
test("cylinders, cones, frustums and spheres drawn by hand", () => {
  const E = (y, r, a = 0, b = 6.4) => Array.from({ length: 41 }, (_, i) => [600 + r * Math.cos(a + (b - a) * i / 40), y + 0.3 * r * Math.sin(a + (b - a) * i / 40)]);
  for (let seed = 1; seed <= 12; seed++) {
    const h = hand(seed * 7717), at = " seed " + seed, L = (t, b) => [[600 - t, 200], [600 - b, 480]], R = (t, b) => [[600 + t, 200], [600 + b, 480]];
    const is = (name, ...s) => { const f = M.read(s.map((q) => h(q, 4)), pen); assert.equal(f && M.name(f), name, name + at); assert.ok(M.valid(f)); assert.equal(M.sizeText(f), ""); assert.match(M.facts(f)[0], /^Volume = /); return f; };
    const front = (r) => E(480, r, Math.PI, 0);
    is("Cylinder", E(200, 120), L(120, 120), R(120, 120), E(480, 120)); const c = is("Cylinder", E(200, 120), L(120, 120), R(120, 120), front(120)); assert.match(M.facts(M.resize(c, "7 x 10 cm"))[0], /≈ 1539\.38 cm³$/);
    is("Cylinder", E(200, 120), [...L(120, 120), ...front(120), ...R(120, 120).reverse()]);
    assert.ok(!is("Cone", E(480, 130), L(0, 130), R(0, 130)).v); is("Cone", [...L(0, 130).reverse(), [730, 480]], front(130));
    const up = is("Cone", E(200, 130), [...L(130, 0), [730, 200]]); assert.equal(up.v, 1); assert.equal(M.resize(up, "3 x 4").v, 1);
    const f = is("Frustum", E(200, 70), L(70, 140), R(70, 140), front(140)); assert.ok(f.s[0] > f.s[1]); const b = is("Frustum", E(200, 140), L(140, 80), R(140, 80), E(480, 80)); assert.ok(b.s[0] < b.s[1]);
    is("Sphere", Array.from({ length: 41 }, (_, i) => [600 + 130 * Math.cos(i / 6.4), 340 + 130 * Math.sin(i / 6.4)]), E(340, 130, 0, Math.PI));
    assert.equal(M.read([E(200, 120), L(120, 120), R(120, 120)].map((q) => h(q, 4)), pen), null, "not finished" + at);
  }
});
test("a drawing the pen cannot read gets suggestions, and writing does not", () => {
  const E = (x, y, rx, ry, a = 0, b = 6.3) => Array.from({ length: 31 }, (_, i) => [x + rx * Math.cos(a + (b - a) * i / 30), y + ry * Math.sin(a + (b - a) * i / 30)]);
  for (let seed = 1; seed <= 10; seed++) {
    const h = hand(seed * 6151), ask = (...s) => M.suggest(s.map((q) => h(q, 9)), pen), names = (g) => g.map((x) => x.name), has = (n, ...s) => { const g = ask(...s); assert.ok(names(g).includes(n), n + " not in " + names(g) + " seed " + seed); assert.ok(g.length <= 4 && new Set(names(g)).size === g.length); for (const x of g) assert.ok(M.valid(x.f), x.name); return g; };
    has("Cylinder", E(600, 200, 120, 36), [[480, 200], [480, 480]], [[720, 200], [720, 480]]); /* no bottom yet */
    const c = has("Cylinder", E(400, 350, 36, 120), [[400, 230], [700, 230]], [[400, 470], [700, 470]], E(700, 350, 36, 120, -1.57, 1.57)).find((x) => x.name === "Cylinder").f, b = M.bounds(c); /* on its side */
    assert.ok(b[3] - b[1] > b[2] - b[0] && b[0] >= 0 && b[1] >= 0 && b[3] <= 900, "stands up, on the page");
    has("Trapezium", [[500, 200], [700, 200], [800, 450], [400, 450], [500, 200]]); has("Kite", [[600, 150], [720, 280], [600, 560], [480, 280], [600, 150]]); has("Rhombus", [[600, 150], [750, 350], [600, 550], [450, 350], [600, 150]]);
    assert.deepEqual(ask([[400, 200], [600, 400]], [[600, 200], [400, 400]]), [], "cross"); assert.deepEqual(ask([[300, 300], [350, 400], [400, 300], [450, 400], [500, 300], [550, 400]]), [], "zigzag"); assert.deepEqual(ask([[400, 200], [460, 260]]), [], "small");
    assert.deepEqual(ask([[400, 200], [400, 300]], [[400, 250], [440, 250]], [[440, 200], [440, 300]], [[470, 250], [500, 240], [470, 300], [510, 300]], [[530, 200], [530, 300]], [[550, 200], [550, 300]]), [], "a word");
  }
});
/* A hurried hand: soft corners, slow wobble, a tilt, ends that miss or overrun. */
const hurry = (seed) => { let s = seed; const R = () => (s = (s * 16807) % 2147483647) / 2147483647, u = (a, b) => a + (b - a) * R();
  const go = (pts, closed) => { let P = pts.map((p) => p.slice()); const S = Math.hypot(Math.max(...P.map((p) => p[0])) - Math.min(...P.map((p) => p[0])), Math.max(...P.map((p) => p[1])) - Math.min(...P.map((p) => p[1])));
    if (closed) { const k = Math.floor(u(0, P.length)); P = P.slice(k).concat(P.slice(0, k)); if (R() < 0.5) P.reverse(); P.push(P[0].slice()); if (P.length < 9) { const e = u(-0.1, 0.12) * S, a = P[P.length - 2], b = P[P.length - 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]); b[0] += (b[0] - a[0]) / l * e; b[1] += (b[1] - a[1]) / l * e; } }
    let q = []; const gap = u(6, 24); for (let i = 1; i < P.length; i++) { const [a, b] = [P[i - 1], P[i]], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / gap)); for (let k = i === 1 ? 0 : 1; k <= n; k++) q.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); }
    if (R() < 0.6) q = q.map((p, i) => i && i < q.length - 1 ? [(q[i - 1][0] + 2 * p[0] + q[i + 1][0]) / 4, (q[i - 1][1] + 2 * p[1] + q[i + 1][1]) / 4] : p);
    const A = u(0.004, 0.02) * S, f = u(1, 4), g = u(1, 4), t = u(0, 6); return q.flatMap((p, i) => [p[0] + A * Math.sin(f * i / q.length * 6.28 + t) + u(-1.2, 1.2), p[1] + A * Math.sin(g * i / q.length * 6.28 - t) + u(-1.2, 1.2)]); };
  return { go, u }; };
const drawn = { Circle: (h, x, y, s) => [h.go(ring(x, y, s, s).slice(0, 36), true)], Square: (h, x, y, s) => [h.go([[x - s, y - s], [x + s, y - s], [x + s, y + s], [x - s, y + s]], true)], Rectangle: (h, x, y, s) => [h.go([[x - s, y - s / 2], [x + s, y - s / 2], [x + s, y + s / 2], [x - s, y + s / 2]], true)],
  Triangle: (h, x, y, s) => [h.go([[x - s, y + s], [x + s, y + s], [x + h.u(-1, 1) * s, y - s]], true)], Line: (h, x, y, s) => [h.go([[x - s, y - s / 3], [x + s, y + s / 3]])],
  Cube: (h, x, y, s) => { const k = s * 0.65, A = [[x - k, y - k], [x + k, y - k], [x + k, y + k], [x - k, y + k]], B = A.map(([a, b]) => [a + s * 0.55, b - s * 0.5]); return [h.go([...A, A[0]]), h.go([...B, B[0]]), ...A.map((p, i) => h.go([p, B[i]]))]; } };
test("a page full of hurried drawings: every shape is read, however many came before", () => {
  let all = 0, right = 0; const names = Object.keys(drawn);
  for (let seed = 1; seed <= 40; seed++) {
    const h = hurry(seed * 48271), strokes = [], own = [];
    for (let i = 0; i < 8; i++) { const k = names[(seed + i * 5) % names.length]; drawn[k](h, 210 + (i % 4) * 390, 230 + (i >> 2) * 440, h.u(60, 125)).forEach((s) => { strokes.push(s); own.push([i, k]); }); }
    all += 8; const got = M.sort(strokes, () => true, pen); for (const g of got) { const [i, k] = own[g.used[0]], n = M.name(g.f); if ((n === k || (k === "Cube" && n === "Box")) && g.used.length === own.filter((o) => o[0] === i).length) right++; }
  }
  assert.ok(right / all > 0.95, right + " of " + all);
});
test("one drawing that cannot be read never blocks the next", () => {
  const h = hand(77), W = h([[100, 100], [140, 200], [180, 100], [220, 200], [260, 100]]), C = h(ring(700, 300, 120, 120));
  for (const l of [[W, C], [C, W], [W, W.map((v) => v + 5), C]]) assert.deepEqual(M.sort(l, () => true, pen).map((g) => M.name(g.f)), ["Circle"]);
  assert.equal(M.sort([W, C], () => false, pen).length, 0);
});
