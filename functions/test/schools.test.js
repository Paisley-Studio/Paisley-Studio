/* Partner schools: signing, what is suggested next, what needs attention, and what a school may report.
   The full conversation with a school's own system is tested in that school's project. */
const test = require("node:test");
const assert = require("node:assert");
const C = require("../schools-core");

const DAY = 86400000, NOW = Date.UTC(2027, 1, 1);
const item = (id, o) => Object.assign({ key: "lesson:" + id, kind: "lesson", title: id, status: "published", updatedMs: 1 }, o);
const topic = (tid, items) => ({ tid, title: tid, items });
const cat = (topics) => [{ cid: "c1", label: "Mathematics, Year 10", subjectId: "mathematics", year: 10, topics, loose: [] }];
const pub = (id, o) => Object.assign({ id: "p-" + id, key: "lesson:" + id, kind: "lesson", cid: "c1", state: "delivered", sourceUpdatedMs: 1, deliveredAt: new Date(NOW) }, o);
const byKey = (l) => Object.fromEntries(l.map((p) => [p.key, p]));

test("a signed message is refused when changed, old, reflected or signed with another secret", () => {
  const h = C.signedHeaders("k".repeat(40), C.TO_SCHOOL, "s1", "{}", NOW), ok = (s, d, b, t) => C.verifySigned(s, d, h, b, t);
  assert.equal(ok("k".repeat(40), C.TO_SCHOOL, "{}", NOW + 1000), true);
  assert.equal(ok("k".repeat(40), C.TO_SCHOOL, "{ }", NOW), false);
  assert.equal(ok("k".repeat(40), C.TO_PAISLEY, "{}", NOW), false);
  assert.equal(ok("j".repeat(40), C.TO_SCHOOL, "{}", NOW), false);
  assert.equal(ok("k".repeat(40), C.TO_SCHOOL, "{}", NOW + C.WINDOW_MS + 1), false);
  assert.equal(ok("", C.TO_SCHOOL, "{}", NOW), false);
});
test("content is only ever delivered to a Cloud Functions address", () => {
  assert.equal(C.receiveUrlOk("https://us-central1-a-school.cloudfunctions.net/paisley-receive"), true);
  ["http://x.cloudfunctions.net/a", "https://cloudfunctions.net.evil.com/a", "https://u:p@x.cloudfunctions.net/a", "https://x.cloudfunctions.net:8080/a", "https://169.254.169.254/a", "https://x.cloudfunctions.net/a?b=1", ""].forEach((u) => assert.equal(C.receiveUrlOk(u), false, u));
});
test("a key can only name teaching content", () => {
  assert.equal(C.parseKey("lesson:classrooms/a/topics/b/lessons/c").tid, "b");
  ["lesson:students/x", "exam:classrooms/a/topics/b/lessons/c", "lesson:classrooms/../topics/b/lessons/c", "x", ""].forEach((k) => assert.equal(C.parseKey(k), null, k));
});
test("storage paths stay at Paisley and typed pictures travel as files", () => {
  const src = "https://firebasestorage.googleapis.com/v0/b/b/o/pics%2Fa.png?alt=media&amp;token=1";
  const m = C.contentMessage({ id: "p", rev: 1, kind: "lesson", title: "T" }, { content: "<p>x</p><img src=\"" + src + "\"><img src='https://other.site/x.png'>", attachments: [{ name: "n.pdf", storagePath: "f/n.pdf" }] });
  assert.equal(m.message.item.html, "<p>x</p>[[picture:1]]");
  assert.deepEqual(m.files.map((f) => f.path), ["f/n.pdf", "pics/a.png"]);
  assert.equal(/f\/n\.pdf|pics\/a|token=/.test(JSON.stringify(m.message)), false);
});
test("answers and marking schemes are for teachers only", () => {
  const t = (kind, title) => C.describe(kind, "classroomResources/r", { title }).teacherOnly;
  assert.equal(t("resource", "Paper 2 marking scheme"), true); assert.equal(t("resource", "Worked solutions"), true); assert.equal(t("exam", "Mock"), true); assert.equal(t("resource", "Revision notes"), false);
});
test("the next topics keep a school the chosen number ahead, in Paisley's order", () => {
  const c = cat([topic("t1", [item("a")]), topic("t2", [item("b")]), topic("t3", [item("x", { status: "draft" })]), topic("t4", [item("c"), item("d")]), topic("t5", [item("e")])]);
  assert.deepEqual(C.suggestNext(c, {}, 2)[0].topics.map((t) => t.tid), ["t1", "t2"]);
  const sent = byKey([pub("a", { progress: { state: "taught" } }), pub("b")]);
  assert.deepEqual(C.suggestNext(c, sent, 2)[0].topics.map((t) => [t.tid, t.keys.length]), [["t4", 2]], "one topic is still live, and the draft topic is passed over");
  assert.deepEqual(C.suggestNext(c, sent, 1), [], "already one ahead");
  assert.deepEqual(C.suggestNext(cat([topic("t1", [item("a"), item("new")])]), byKey([pub("a")]), 1)[0].added, ["lesson:new"]);
  assert.deepEqual(C.suggestNext(cat([topic("t1", [item("a")])]), byKey([pub("a", { state: "withdrawn" })]), 1), [], "what the desk took back is not sent again");
});
test("the desk is told what matters, most pressing first", () => {
  const school = { status: "active", connected: true, years: [10], subjects: ["mathematics"] };
  const c = cat([topic("t1", [item("a", { updatedMs: 9000 }), item("gone", { status: "withdrawn" })]), topic("t2", [item("b")])]);
  const list = [pub("a", { progress: { state: "taught", lastTaughtOn: "2027-01-30" } }), pub("gone", { progress: { state: "taught" } })];
  const got = C.insights(school, c, list, NOW);
  assert.deepEqual(got.map((x) => x.level), got.map((x) => x.level).sort((a, b) => ["high", "mid", "low"].indexOf(a) - ["high", "mid", "low"].indexOf(b)));
  assert.deepEqual(got.find((x) => x.action === "withdraw").ids, ["p-gone"]);
  assert.ok(got.some((x) => x.action === "publish" && x.keys[0] === "lesson:b"), "all taught: send the next topic");
  assert.ok(got.some((x) => /changed at Paisley/.test(x.text)));
  assert.ok(C.insights(school, c, [pub("a", { deliveredAt: new Date(NOW - 6 * DAY) })], NOW).some((x) => /not been released/.test(x.text)));
  assert.equal(C.insights(Object.assign({}, school, { status: "suspended" }), c, [], NOW)[0].action, "resume");
});
test("a school reports counts and dates, and nothing else", () => {
  const p = C.cleanProgress({ state: "taught", taught: 3.7, lessons: -4, classes: 1e9, lastTaughtOn: "<b>", releasedMs: NOW * 2, student: "A name" }, NOW);
  assert.deepEqual([p.state, p.taught, p.lessons, p.classes, p.lastTaughtOn, p.releasedMs], ["taught", 3, 0, 9999, "", NOW]);
  assert.equal("student" in p, false);
  assert.equal(C.cleanProgress({ state: "x" }, NOW).state, "waiting");
});
test("a token's length is counted in calendar months and years, and always ends in the future", () => {
  const at = Date.UTC(2027, 0, 31, 9), iso = (t) => { const e = C.termEnd(at, t, at); return e && new Date(e).toISOString().slice(0, 16); };
  assert.equal(iso({ n: 1, unit: "month" }), "2027-02-28T09:00"); assert.equal(iso({ n: 6, unit: "month" }), "2027-07-31T09:00");
  assert.equal(iso({ n: 1, unit: "year" }), "2028-01-31T09:00"); assert.equal(iso({ n: 10, unit: "year" }), "2037-01-31T09:00"); assert.equal(iso({ n: 2, unit: "week" }), "2027-02-14T09:00");
  assert.equal(C.termEnd(Date.UTC(2028, 1, 29), { n: 1, unit: "year" }, at), Date.UTC(2029, 1, 28));
  [null, { n: 0, unit: "day" }, { n: "1; x", unit: "day" }, { n: 1 }, { n: 30, unit: "year" }, { untilMs: at }, { untilMs: "x" }].forEach((t) => assert.equal(C.termEnd(at, t, at), 0, JSON.stringify(t)));
  const st = (ms) => C.tokenState({ tokenExpiresMs: ms }, NOW);
  assert.deepEqual([st(0), st(NOW), st(NOW + DAY), st(NOW + 31 * DAY)], ["open", "expired", "soon", "active"]);
  assert.equal(C.access({ status: "suspended", tokenExpiresMs: NOW }, NOW), "suspended");
});
test("retries wait longer each time, up to twelve hours", () => {
  assert.equal(C.backoffMs(1), 5 * 60000); assert.equal(C.backoffMs(2), 10 * 60000); assert.equal(C.backoffMs(50), 12 * 3600000);
});
