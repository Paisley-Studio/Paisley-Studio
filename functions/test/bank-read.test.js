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

/* ---------- papers laid out like real exams ---------- */
const cover = page([[50, 60, "SAMPLE PAPER"], [50, 90, "1 hour 30 minutes"], [50, 120, "INSTRUCTIONS"], [50, 140, "1", 75, "Answer all questions."], [50, 160, "2", 75, "Use a black pen."], [50, 180, "3", 75, "Write your name in the boxes."], [50, 210, "INFORMATION"], [50, 230, "The total mark for this paper is 20."]]);
const exam = [cover,
  page([[290, 30, "2"], [50, 70, "1", 75, "Write 0.45 as a fraction."], [330, 140, ".........", 520, "[2]"], [50, 200, "2", 75, "The diagram shows a triangle."], [150, 260, "5 cm"], [75, 320, "(a)", 97, "Find the longest side."], [330, 380, ".........", 520, "[2]"], [50, 805, "9999/21/M/J/26", 480, "[Turn over"]]),
  page([[290, 30, "3"], [75, 70, "(b)", 97, "Find the angle."], [330, 130, ".........", 520, "[3]"], [50, 200, "3", 75, "(a)", 97, "(i)", 117, "Draw the line."], [120, 260, "5"], [120, 280, "4"], [120, 300, "3"], [520, 340, "[1]"], [97, 370, "(ii)", 117, "Give the gradient."], [520, 400, "[1]"], [75, 440, "(b)", 97, "Explain."], [520, 480, "[4]"], [50, 805, "9999/21/M/J/26", 480, "[Turn over"]]),
  page([[250, 420, "BLANK PAGE"], [50, 805, "9999/21/M/J/26"]]),
  page([[50, 700, "Permission to reproduce items has been sought."], [50, 715, "4", 75, "Every publisher was asked."], [50, 805, "9999/21/M/J/26"]])];
test("only the numbered questions are read: no cover, instructions, page numbers, blank page or notes at the end", () => {
  const r = R.find(exam); assert.deepEqual(r.qs.map((q) => [q.n, q.marks]), [[1, 2], [2, 5], [3, 6]]);
  assert.doesNotMatch(r.qs.map((q) => q.text).join(" "), /pen|INSTRUCTIONS|Turn over|9999|BLANK|Permission|publisher/); assert.deepEqual(r.qs[2].parts.map((p) => p.page), [2]);
});
test("a question is split into (a) and (b), and its diagram stays with the words before (a)", () => {
  const r = R.find(exam), two = R.split(exam, r.qs[1]), three = R.split(exam, r.qs[2]);
  assert.deepEqual(two.map((b) => [b.l, b.m, b.parts.map((p) => p.page).join()]), [["", 0, "1"], ["(a)", 2, "1"], ["(b)", 3, "2"]]); assert.match(two[0].text, /5 cm/);
  assert.deepEqual(three.map((b) => [b.l, b.m]), [["(a)", 2], ["(b)", 4]]); assert.deepEqual(R.split(exam, r.qs[0]).map((b) => b.l), [""]);
});
test("a marking scheme is read from its Question, Answer, Marks, Partial Marks table and nowhere else", () => {
  const head = [55, 65, "Question", 220, "Answer", 375, "Marks", 520, "Partial Marks"], v = [50, 125, 360, 420, 790];
  const scheme = [page([[50, 60, "Generic Marking Principles"], [50, 90, "1", 75, "Marks are whole marks."], [50, 110, "2", 75, "Marks are given positively."]]),
    { ...page([head, [80, 95, "1", 130, "9/20", 388, "2", 425, "B1 for 45/100"], [72, 125, "2(a)", 130, "13", 388, "2", 425, "M1 for 25 + 144"], [72, 165, "2(b)", 130, "22.6", 388, "3"], [50, 500, "1", 75, "A note under the table"]]), w: 842, rules: { h: [60, 86, 116, 156, 196], v } },
    { ...page([[66, 70, "3(a)(i)", 130, "Ruled line", 388, "1"], [66, 100, "3(a)(ii)", 130, "2", 388, "1"], [72, 130, "3(b)", 130, "It is steeper", 388, "4", 425, "B2 for a reason"], [425, 146, "or B1 for a try"]]), w: 842, rules: { h: [60, 90, 120, 170], v } }];
  const t = R.table(scheme); assert.deepEqual(t.map((q) => [q.n, q.marks, q.rows.map((r) => r.l + ":" + r.m).join(" ")]), [[1, 2, ":2"], [2, 5, "(a):2 (b):3"], [3, 6, "(a)(i):1 (a)(ii):1 (b):4"]]);
  assert.match(t[0].rows[0].t, /9\/20[\s\S]*B1 for 45\/100/); assert.match(t[2].rows[2].t, /B2 for a reason[\s\S]*or B1/); assert.doesNotMatch(t.map((q) => q.text).join(" "), /Principles|positively|note under/);
  assert.equal(R.header(scheme[0]), null); assert.deepEqual([t[1].rows[1].a.length, t[1].rows[1].p.length], [1, 0]);
});
