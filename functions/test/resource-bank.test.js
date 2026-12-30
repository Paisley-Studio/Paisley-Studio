/* The Learning Resources Bank: the original question packs (functions/bank-packs). */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const dir = path.join(__dirname, "..", "bank-packs");
const PACKS = (fs.existsSync(dir) ? fs.readdirSync(dir) : []).filter((f) => f.endsWith(".js")).map((f) => require(path.join(dir, f)));

for (const pack of PACKS) {
  const all = pack.topics.flatMap((t) => t.questions);
  test(pack.name + ": every answer is worked out again and agrees", () => {
    let n = 0;
    for (const q of all) q.parts.forEach((p, i) => p.c.forEach(([said, worked]) => {
      n++; const where = `${q.id} part ${i + 1}: ${said} is not ${worked}`;
      if (typeof said === "string") assert.equal(said, worked, where); else assert.ok(Math.abs(said - worked) < 1e-9 * Math.max(1, Math.abs(said)), where);
    }));
    assert.ok(n > 100, n + " checks");
  });
  test(pack.name + ": the marking scheme adds up to the marks", () => {
    for (const q of all) for (const p of q.parts) {
      const sum = p.s.reduce((a, l) => { const m = l.match(/^[MAB](\d) \S/); assert.ok(m, q.id + ": " + l); return a + Number(m[1]); }, 0);
      assert.equal(sum, p.m, q.id + ": " + p.t);
      assert.ok(p.a && p.t, q.id);
    }
  });
  test(pack.name + ": ids are unique, papers use real questions, a no-calculator paper has none that need one", () => {
    const by = Object.fromEntries(all.map((q) => [q.id, q])); assert.equal(Object.keys(by).length, all.length);
    for (const p of pack.papers) for (const id of p.questions) { assert.ok(by[id], p.title + " " + id); if (/^No/.test(p.note)) assert.equal(by[id].calc, false, id); }
  });
}
