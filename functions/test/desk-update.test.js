const test = require("node:test"), assert = require("node:assert"), fs = require("fs"), path = require("path");
const { _newest } = require("../push");
const L = JSON.parse(fs.readFileSync(path.join(__dirname, "../../admin/updates.json"), "utf8"));
test("the newest entry of updates.json can be announced", () => { assert.equal(_newest(L).id, L[0].id); assert.ok(L.every((n) => n.title && n.items.length)); assert.equal(new Set(L.map((n) => n.id)).size, L.length); });
test("anything else is ignored", () => { for (const x of [null, {}, [], [{}], [{ id: "x y", title: "a" }], [{ id: "2026-01-01" }]]) assert.equal(_newest(x), null); });
