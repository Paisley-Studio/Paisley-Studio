/* Paisley Exam Maker: what leaves the bank, and another school's name and colours on a PDF. */
const test = require("node:test");
const assert = require("node:assert/strict");
const E = require("../exam-maker")._internals;
const BankPaper = require("../../js/classroom/bank-paper.js");
const topic = (id, o) => ({ id, kind: "topic", subjectId: "mathematics", subjectName: "Mathematics", year: 10, board: "cambridge", topic: "Number", data: JSON.stringify([{ id: id + "1", sub: "Sums", level: 1, stem: "", parts: [{ t: "Work out 1 + 1", m: 1, a: "2", s: ["B1 for 2"] }] }]), ...o });
const cut = (id, importId, o) => ({ id, importId, subjectId: "physics", year: 10, board: "cambridge", topic: "Forces", marks: 2, pics: [{ url: "u" + id, w: 10, h: 10, path: "secret" }], apics: [{ url: "a" + id, w: 1, h: 1 }], ...o });

test("only open questions that we wrote are served", () => {
  const L = E.shelfOf([topic("a", { open: true }), topic("b"), topic("c", { open: true, own: false }), { id: "i1", kind: "import", open: true, own: true, subjectName: "Physics" }, { id: "i2", kind: "import", open: true, own: false }, { id: "i3", kind: "import", own: true }],
    [cut("q1", "i1"), cut("q2", "i2"), cut("q3", "i3"), cut("q4", "i1", { source: "Cambridge" }), cut("q5", "i1", { own: false })]);
  assert.deepEqual(L.map((k) => k.id), ["a1", "q1"]);
});
test("a question shared with other years and boards stands in each of them, and counts once", () => {
  const L = E.shelfOf([{ id: "i1", kind: "import", open: true }], [cut("q1", "i1", { year: 10, board: "cambridge", also: [8, 11], alsoBoards: ["edexcel"], subjectId: "physics" })]), c = E.counts(L);
  assert.equal(L.length, 1); assert.equal(c.questions, 1); assert.equal(c.subjects[0].questions, 1); assert.deepEqual(c.subjects[0].sets.map((g) => g.year + g.board), ["8cambridge", "8edexcel", "10cambridge", "10edexcel", "11cambridge", "11edexcel"]);
});
test("a question goes out without its answer or its file path", () => {
  const L = E.shelfOf([topic("a", { open: true }), { id: "i1", kind: "import", open: true }], [cut("q1", "i1")]), s = JSON.stringify(L.map((k) => k.q));
  assert.ok(!/B1 for 2|"a":|"s":|secret|aq1/.test(s), s); assert.equal(L[0].ans.parts[0].a, "2"); assert.equal(L[1].ans.apics[0].url, "aq1");
});
test("a ready-made paper needs every question open", () => { const has = new Set(["x", "y"]); assert.deepEqual(E.papersOf([{ id: "1", questions: ["x", "y"] }, { id: "2", questions: ["x", "z"] }, { id: "3" }], has).map((p) => p.id), ["1"]); });
test("a brand is cleaned", () => {
  const b = E.cleanBrand({ name: " <b>Hill</b> School ", main: "red", accent: "#abcdef", logo: "" }); assert.equal(b.name, "b Hill /b School"); assert.equal(b.main, "#245F5A"); assert.equal(b.accent, "#ABCDEF");
  assert.throws(() => E.cleanBrand({ logo: "data:image/svg+xml;base64,AAAA" })); assert.throws(() => E.cleanBrand({ logo: "data:image/png;base64," + "A".repeat(300000) }));
  assert.equal(E.emailOf("a@b.co"), "a@b.co"); assert.equal(E.emailOf("a@b"), ""); assert.equal(E.emailOf('"x"@b.co'), "");
});
test("white words stay readable on any main colour", () => { for (const c of ["#FFFF00", "#FFFFFF", "#7CC4F5", "#000000", "#E53935"]) { const d = BankPaper.palette({ main: c, accent: "#F5C842" }).deep, f = d.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }), l = 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2]; assert.ok(1.05 / (l + 0.05) > 4.5, c + " " + d); } });
