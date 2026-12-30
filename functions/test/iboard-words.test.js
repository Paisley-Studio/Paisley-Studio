/* iBoard: questions written in words, and the formula sheets (js/iboard/iboard-words.js, iboard-sheet.js). */
const test = require("node:test");
const assert = require("node:assert/strict");
global.IBoardMaths = require("../../js/iboard/iboard-maths.js");
global.IBoardScience = require("../../js/iboard/iboard-science.js");
for (const f of ["chem", "physics", "bio"]) require("../../js/iboard/iboard-" + f + ".js");
const F = (global.IBoardFormulas = require("../../js/iboard/iboard-formulas.js"));
const Sheet = require("../../js/iboard/iboard-sheet.js");
const W = require("../../js/iboard/iboard-words.js");
const ans = (q) => W.read(q)[0].ans;
const last = (q) => { const a = ans(q); assert.ok(a, "no answer: " + q); return a.lines[a.lines.length - 1]; };

test("a curve and a line inside a sentence are found and solved", () => {
  const want = "They meet at (−3, −4) and (2, 6)";
  for (const q of ["Find the coordinates of the points of intersection between the curve y = x² + 3x - 4 and the line y = 2x + 2",
    "Find the coordinates of the points of intersection between the curve\ny = x² + 3x − 4 and the line y =\n2x + 2 (3)",
    "Where do the curve 𝑦 = 𝑥² + 3𝑥 − 4 and the line 𝑦 = 2𝑥 + 2 meet? [4 marks]"]) assert.equal(last(q), want, q);
  assert.equal(last("Find the points where the line y = x + 1 cuts the circle x^2 + y^2 = 25"), "They meet at (−4, −3) and (3, 4)");
});
test("calculus and lines, asked in words", () => {
  for (const [q, a] of [["Find the gradient of the curve y = x² + 3x - 4 at x = 2", "Gradient = 7"], ["Find the equation of the tangent to the curve y = x^2 - 4x + 1 at the point (3, -2).", "y = 2x − 8"], ["Find the equation of the normal to y = x^2 at x = 1", "y = 1.5 − 0.5x"],
    ["Differentiate y = 3x^4 - 2x + 7", "dy/dx = 12x³ − 2"], ["Integrate y = x^2 + 2x", "Integral = x³/3 + x² + c"], ["Find the area enclosed between the curve y = x^2 and the line y = x + 2", "Area = 4.5 square units"], ["Find the area under the curve y = x^2 + 1 between x = 1 and x = 3", "Area ≈ 10.667 square units"],
    ["Solve 3x + 5 = 20", "x = 5"], ["Solve the equation x² - 5x + 6 = 0", "x = 2  or  x = 3"], ["Find the value of y when x = 3 if y = 2x^2 - 1", "y = 17"], ["Find the equation of the line passing through (1, 2) and (3, 8)", "y = 3x − 1"], ["Find the distance between the points (1, 2) and (4, 6)", "= 5"]]) assert.equal(last(q), a, q);
});
test("the graph reaches the point the question is about", () => {
  const a = ans("Find the gradient of the curve y = x^2 + 3x at x = 2"); assert.deepEqual(a.see, [2]);
  const v = IBoardMaths.include("y = x^2 + 3x", [-4, 1, -3, 5], a.see); assert.ok(v[1] > 2 && v[3] > 10 && v[0] === -4, v.join());
});
test("shapes and everyday sums", () => {
  assert.equal(ans("Find the volume of a cylinder with radius 3 cm and height 8 cm.").figure, "cylinder 3 x 8 cm");
  for (const [q, a] of [["Find the volume of a cylinder with radius 3 cm and height 8 cm.", "Volume = π × 3² × 8 ≈ 226.195 cm³"], ["A cone has a diameter of 10 cm and a height of 12 cm. Calculate its volume.", "Volume = 1/3 × π × 5² × 12 ≈ 314.159 cm³"], ["A cylinder has a volume of 500 cm³ and a radius of 4 cm. Find its height.", "h ≈ 9.9472 cm"],
    ["A rectangular tank is 2 m long, 50 cm wide and 1.5 m high. Find its volume", "Volume = 2 × 0.5 × 1.5 = 1.5 m³"], ["Find the area of a triangle with base 6 cm and height 10 cm", "A = 30 cm²"], ["Find the simple interest on 5000 at 4% per year for 3 years", "I = 600"], ["Share 60 in the ratio 2:3", "3 × 12 = 36"], ["Find the range of the numbers 4, 9, 2, 11", "Range = 11 − 2 = 9"]]) assert.equal(last(q), a, q);
});
test("physics questions, with their units changed when needed", () => {
  for (const [q, a] of [["A car of mass 1200 kg accelerates at 3 m/s². Calculate the force.", "F = 3600 N"], ["A kettle draws a current of 10 A from a 230 V supply for 3 minutes. Calculate the energy transferred.", "E = 414000 J"], ["A crane lifts a 200 kg load through 15 m in 30 s. Calculate its power.", "P = 980 W"],
    ["A car travelling at 20 m/s brakes and comes to rest in 50 m. Calculate the deceleration.", "Acceleration = −4 m/s²"], ["A 1200 kg car accelerates from 10 m/s to 30 m/s in 8 s. Calculate the force.", "F = 3000 N"], ["Resistors of 4 Ω and 6 Ω are connected in series to a 20 V battery. Calculate the current.", "I = 2 A"],
    ["How much heat is needed to raise the temperature of 2 kg of water from 20 °C to 100 °C?", "Q = 672000 J"], ["Sound travels at 340 m/s. An echo is heard after 2 s. How far away is the wall?", "One way = 680 ÷ 2 = 340 m"], ["A motor uses 500 J of energy and gives out 350 J of useful energy. Calculate its efficiency.", "e = 70 %"], ["A car travels 150 km in 2 hours. Find its average speed.", "= 75 km/h"],
    ["A transformer has 200 turns on the primary and 50 turns on the secondary. The input voltage is 240 V. Find the output voltage.", "Vs = 60 V"]]) assert.equal(last(q), a, q);
  assert.equal(W.givens("5 mJ", "5 mJ")[0].v, 0.005); assert.equal(W.givens("5 mj", "5 MJ")[0].v, 5e6);
});
test("it says nothing when it cannot be sure", () => {
  for (const q of ["A lift of mass 500 kg accelerates upwards at 2 m/s². Find the tension in the cable.", "A stone is thrown horizontally at 5 m/s from a cliff 20 m high. How long does it take to land?", "A force of 20 N acts on a 4 kg box against friction of 8 N. Find the acceleration.", "Two cars travel at 20 m/s and 30 m/s. Find the distance.", "A 2 kg trolley moves at 3 m/s and another 1 kg trolley is still. Find the momentum.",
    "A cone fits on top of a cylinder of radius 3 cm and height 4 cm. Find the volume.", "James is 12 years old and his sister is 8. How old will he be in 5 years?", "What is photosynthesis?", "A box of mass 5 kg slides down a slope at an angle of 30°. Find the force.", "A cyclist travels at 5 m/s for 10 minutes and then at 8 m/s for 5 minutes. Find the total distance."]) assert.equal(ans(q), null, q);
  assert.match(W.read("The line y = 2x + c meets the curve y = x^2. Find c.")[0].err, /another unknown/);
  for (const short of ["cube 5", "ohms law V=12 R=6", "y = 2x + 1", "series 6V 2 4", "plant cell"]) assert.equal(W.wordy(short), false, short);
});
test("a formula can be turned round when a letter divides", () => {
  assert.equal(F.by("pv2").law, "P = V² ÷ R");
  const end = (id, v) => F.by(id).run(v).pop();
  assert.equal(end("pv2", { V: 12, R: 6 }), "P = 24 W"); assert.equal(end("pv2", { P: 24, R: 6 }), "V = 12 V"); assert.equal(end("pv2", { P: 24, V: 12 }), "R = 6 Ω");
  assert.equal(end("freq", { f: 50 }), "T = 0.02 s"); assert.equal(end("sector", { "θ": 90, r: 6 }), "A ≈ 28.274 cm²"); assert.throws(() => F.by("pv2").run({ V: 12, R: 0 }), /zero/);
});
test("the formula sheets are complete, and every calculator they name exists", () => {
  for (const t of ["Maths", "Physics"]) assert.ok(Sheet.LIST.filter((c) => c.tab === t).length > 95, t);
  for (const c of Sheet.LIST) { assert.ok(c.name && c.law && c.topic, JSON.stringify(c)); if (c.calc) assert.ok(F.by(c.calc), c.name + ": " + c.calc); assert.ok(c.law.length < 100 && (c.where || "").length < 160, c.name); }
  const ids = F.LIST.map((c) => c.id); assert.equal(new Set(ids).size, ids.length);
});
