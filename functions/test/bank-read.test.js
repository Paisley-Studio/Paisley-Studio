/* Reading a PDF of questions: where each one starts and ends, its marks, its answer, and searching (js/classroom/bank-read.js). */
const test = require("node:test");
const assert = require("node:assert/strict");
const R = require("../../js/classroom/bank-read.js");
/* rows: [x, y, text] or [x, y, text, x, text ...], each piece 6 points a letter */
const page = (rows) => ({ w: 595, h: 842, items: rows.flatMap((r) => { const o = [{ s: r[2], x: r[0], y: r[1], w: r[2].length * 6, h: 13 }]; for (let i = 3; i < r.length; i += 2) o.push({ s: r[i + 1], x: r[i], y: r[1], w: r[i + 1].length * 6, h: 13 }); return o; }) });
const foot = (n) => [50, 805, "Worksheet", 500, "Page " + n];

test("questions are found by the count in the margin, not by numbers in tables or sums", () => {
  const r = R.find([page([[50, 60, "1.", 75, "The heart pumps blood."], [75, 80, "(a) Name one part. [1]"], [75, 100, "(b) Say what it does. [2]"], [50, 140, "2.", 75, "Look at the table."], [120, 160, "1", 200, "72"], [120, 175, "2", 200, "95"], [120, 190, "3", 200, "121"], [75, 210, "Work out the change. [3]"], foot(1)]),
    page([[50, 60, "3.", 75, "Describe a food chain. (4 marks)"], [50, 120, "4.", 75, "Name a gas. [1]"], foot(2)])]);
  assert.deepEqual(r.qs.map((q) => q.n), [1, 2, 3, 4]); assert.deepEqual(r.qs.map((q) => q.marks), [3, 3, 4, 1]);
  assert.match(r.qs[1].text, /95/); assert.doesNotMatch(r.qs[3].text, /Worksheet|Page/); assert.equal(r.qs[0].hide.length, 1);
});
test("a question may run onto the next page", () => {
  const r = R.find([page([[50, 600, "1", 80, "Begin here."], [80, 700, "(a) First. [1]"]]), page([[80, 60, "(b) Second. [2]"], [50, 200, "2", 80, "Another. [1]"]])]);
  assert.deepEqual(r.qs[0].parts.map((p) => p.page), [0, 1]); assert.equal(r.qs[0].marks, 3); assert.equal(r.qs[0].parts[1].y1, 195);
});
test("Question 1 and Q1 are numbers too, and a paper with none gives none", () => {
  assert.deepEqual(R.find([page([[50, 60, "Question 1"], [50, 80, "Say why."], [50, 160, "Question 2"], [50, 180, "Say how."]])]).qs.map((q) => q.text), ["Say why.", "Say how."]);
  assert.equal(R.find([page([[50, 60, "Read this page."], [50, 80, "It has no numbers."]])]).qs.length, 0);
});
test("a marking scheme in the same file is split off, and its rows go together", () => {
  const P = [page([[50, 60, "1.", 75, "Name it. [1]"], [50, 120, "2.", 75, "Draw it. [2]"]]), page([[50, 40, "Marking scheme"], [50, 80, "1 (a) heart"], [50, 100, "1 (b) lung"], [50, 120, "2 kidney"]])], r = R.find(P);
  assert.equal(r.qs.length, 2); assert.equal(r.turn.page, 1);
  const a = R.find([{ ...P[0], items: [] }, { ...P[1], items: P[1].items.filter((i) => i.y > r.turn.y + 6) }], true);
  assert.deepEqual(a.qs.map((q) => q.n), [1, 2]); assert.match(a.qs[0].text, /heart[\s\S]*lung/); assert.equal(a.qs[0].hide.length, 2);
});
test("a wide idea finds questions that never use its words, and an exact phrase comes first", () => {
  assert.ok(R.match("Alveoli are found in the lungs", "human body") > 0); assert.ok(R.match("Name the tube from the kidney", "human body") > 0);
  assert.equal(R.match("Work out the speed of the car", "human body"), 0); assert.ok(R.match("The human body has organs", "human body") > R.match("The heart", "human body"));
  assert.ok(R.match("Draw a genetic diagram", "genetic diagram") >= 100); assert.equal(R.match("a volcano", "kidney"), 0); assert.equal(R.match("anything", ""), 1);
});
test("each question gets a topic from its own words", () => {
  assert.equal(R.topic("biology", "Explain why the left ventricle of the heart has a thick wall"), "Circulation and blood");
  assert.equal(R.topic("physics", "Calculate the resistance of the lamp when the current is 0.5 A"), "Electricity"); assert.equal(R.topic("english", "Write a letter"), "");
});
