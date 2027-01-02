/* The door for public forms: robots out, families in, nothing saved twice, nothing lost without saying so. */
const test = require("node:test"), assert = require("node:assert"), fs = require("fs"), path = require("path");
const { fakeDb } = require("./helpers/fake-firestore");
const G = require("../form-guard")._internals;

let clock = Date.UTC(2027, 0, 5, 9);
function setup() {
  const db = fakeDb(); clock = Date.UTC(2027, 0, 5, 9);
  G._setEnv({ db, now: () => clock, domain: async (d) => d !== "no-such-place.co.ke" });
  const list = (c) => [...db.store].filter(([k]) => k.startsWith(c + "/")).map(([k, v]) => ({ id: k.split("/")[1], ...v }));
  return { db, list };
}
const msg = (o, x) => ({ kind: "message", ms: 20000, fields: { name: "Grace Wanjiru", email: "grace@example.org", subject: "Fees for Year 9", message: "Hello, how much is Year 9 per term?", ...o }, ...x });
const code = (c) => (e) => e.code === c;

test("the robots from the real inbox are refused", async () => {
  const s = setup();
  for (const [name, subject, message] of [["Haclvlc Scogkblbi", "MJevddikRgUryRuQFVoWWK", "4380106995"], ["Zusuj Uyasnhhf", "LLSrGWDHyvpVkQeTz", "7281940022"], ["Lwcmyf Ogzemrtb", "TmLLSOtObwSIBxq", "9920471133"]])
    await assert.rejects(G.send(msg({ name, subject, message, email: "qb0l.0.b.iem.mamcd@gmail.com" }), "1"), code("failed-precondition"));
  assert.equal(s.list("messages").length + s.list("formSpam").length, 0);
  assert.equal(s.db.store.get("formGuard/refused").n, 3);
});
test("real families get through, with names and words from everywhere", async () => {
  const s = setup(); let n = 0;
  for (const [name, subject, message] of [["Ng'ang'a Njoroge", "Nataka kujua ada", "Habari, naomba kujua ada ya Year 7."], ["Ndhlovu Mthembu", "IGCSE Maths", "Is there a place in Year 10?"], ["Anne-Marie Schwartz", "A-Level", "Please call me on 0700 000 000 after 4pm."],
    ["McDonald McKenzie", "iGCSE and A-Level", "PaisleyStudio looks good. My son has watched https://youtu.be/dQw4w9WgXcQ and liked it."], ["محمد علي", "الرسوم", "كم الرسوم؟"], ["O", "Hi", "Hi, do you teach KCSE?"], ["JANE WAMBUI", "FEES", "PLEASE SEND FEES STRUCTURE"]]) {
    const r = await G.send(msg({ name, subject, message, email: "p" + n++ + "@example.org" }), "1"); assert.deepEqual(r, { ok: true }, name);
  }
  assert.equal(s.list("messages").length, n); assert.equal(s.list("messages")[0].status, "New");
});
test("doubtful ones wait in spam with the reason, and can be put back whole", async () => {
  const s = setup(), r = await G.send(msg({ message: "0700 000 000" }), "1"); assert.equal(r.held, true);
  const [h] = s.list("formSpam"); assert.deepEqual(h.why, ["A message with no words"]); assert.equal(s.list("messages").length, 0);
  await G.desk({ action: "good", id: h.id });
  assert.equal(s.list("formSpam").length, 0); assert.equal(s.list("messages")[0].message, "0700 000 000");
});
test("the hidden box, typing too fast, selling and links", () => {
  const f = msg().fields, p = (o, seen) => G.score("message", { ...f, ...o }, seen).points;
  assert.equal(p({}), 0); assert.ok(p({}, { trap: true }) >= 2); assert.ok(p({}, { quick: true }) >= 2); assert.ok(p({}, { trap: true, quick: true }) >= 5);
  assert.ok(p({ message: "We do SEO and backlinks, see www.a.com www.b.com www.c.com" }) >= 5); assert.ok(p({ name: "Win https://a.ru/x" }) >= 3); assert.ok(p({ email: "a@mailinator.com" }) >= 2);
});
test("the same form sent three times is saved once", async () => {
  const s = setup(); const all = await Promise.all([1, 2, 3].map(() => G.send(msg(), "1")));
  assert.equal(all.every((r) => r.ok), true); assert.equal(s.list("messages").length, 1);
  await G.send(msg({ message: "Another question, about Year 10." }), "1"); assert.equal(s.list("messages").length, 2);
});
test("limits per sender, seen through Gmail dots, per connection, and for the whole hour", async () => {
  let s = setup();
  for (let i = 0; i < 5; i++) await G.send(msg({ email: ["a.nne", "an.ne", "ann.e+x", "anne", "Anne"][i] + "@gmail.com", message: "Question number " + "abcde"[i] }), "ip" + i);
  await assert.rejects(G.send(msg({ email: "a.n.ne@gmail.com", message: "One more" }), "9"), code("resource-exhausted"));
  s = setup(); for (let i = 0; i < 20; i++) await G.send(msg({ email: "p" + i + "@example.org" }), "same");
  await assert.rejects(G.send(msg({ email: "p21@example.org" }), "same"), code("resource-exhausted")); assert.equal(s.list("messages").length, 20);
  clock += 86400000; await G.send(msg({ email: "p21@example.org" }), "same");
  s = setup(); for (let i = 0; i < 62; i++) await G.send(msg({ email: "q" + i + "@example.org" }), "ip" + i);
  assert.equal(s.list("messages").length, 60); assert.equal(s.list("formSpam").length, 2);
});
test("bad details are refused in plain words, and only known boxes are saved", async () => {
  const s = setup();
  for (const email of ["nope", "a@b", "a b@example.org", "x@no-such-place.co.ke"]) await assert.rejects(G.send(msg({ email }), "1"), code("invalid-argument"));
  await assert.rejects(G.send(msg({ subject: " " }), "1"), code("invalid-argument"));
  for (const d of [null, {}, { kind: "constructor" }, { kind: "message" }, { kind: "message", fields: "x" }]) await assert.rejects(G.send(d, "1"), code("invalid-argument"));
  await G.send(msg({ status: "Confirmed", admin: true, message: "Hi\u0000 there, a real question" }), "1");
  const [m] = s.list("messages"); assert.deepEqual(Object.keys(m).sort(), ["createdAt", "email", "id", "message", "name", "status", "subject"]); assert.equal(m.status, "New"); assert.equal(m.message, "Hi there, a real question");
});
test("enrolments, tutors and newsletter keep their shape; one newsletter entry per person", async () => {
  const s = setup();
  await G.send({ kind: "enrolment", ms: 60000, fields: { studentName: "Ada Obi", dob: "2014-02-01", currentSchool: "N/A", previousQual: "N/A", parentName: "Ngozi Obi", relationship: "Mother", email: "n@example.org", phone: "+254 700 000000", keyStage: "Key Stage 3 (Years 7-9)", yearGroup: "Year 7", learningModel: "Instructor-Led", subjects: ["Maths", "Physics"], additionalInfo: "N/A" } }, "1");
  assert.deepEqual(s.list("enrolments")[0].subjects, ["Maths", "Physics"]);
  await G.send({ kind: "tutor", ms: 60000, fields: { fullName: "John Otieno", email: "j@example.org", phone: "0700000000", bio: "I teach physics", keyStages: ["KS4"], subjects: ["Physics"] } }, "1");
  assert.equal(s.list("tutors")[0].fullName, "John Otieno");
  await G.send({ kind: "newsletter", fields: { email: "r@example.org", source: "Homepage" } }, "1"); clock += 9 * 86400000; await G.send({ kind: "newsletter", fields: { email: "R@example.org", source: "learning" } }, "2");
  assert.equal(s.list("newsletter").length, 1); assert.equal(s.list("newsletter")[0].status, "Active");
});
test("the desk: clean old junk, block a sender, empty the list", async () => {
  const s = setup(), TS = { toMillis: () => 1 }, old = (id, o) => s.db.store.set("messages/" + id, { ...msg().fields, status: "New", createdAt: TS, ...o });
  for (const i of [1, 2, 3]) old("bot" + i, { name: "Haclvlc Scogkblbi", subject: "MJevddikRgUryRuQFVoWWK", message: "4380106995" });
  old("real"); old("copy"); old("answered", { status: "Confirmed", message: "MJevddikRgUryRuQFVoWWK" });
  assert.equal((await G.desk({ action: "find" })).n, 4); assert.equal(s.list("messages").length, 6, "looking changes nothing");
  await G.desk({ action: "sweep" }); assert.deepEqual(s.list("messages").map((m) => m.id).sort(), ["answered", "real"]);
  await G.desk({ action: "spam", place: "messages", id: "real", block: true });
  await assert.rejects(G.send(msg({ message: "It is me again" }), "1"), code("failed-precondition"));
  await G.desk({ action: "good", id: "real" }); assert.equal((await G.send(msg({ message: "It is me again" }), "1")).ok, true);
  await assert.rejects(G.desk({ action: "spam", place: "admins", id: "real" }), code("invalid-argument"));
  await G.desk({ action: "empty" }); assert.equal(s.list("formSpam").length, 0);
});
test("old entries are cleared, and the connection cannot be faked", async () => {
  const s = setup(); await G.send(msg({ message: "0700 000 000" }), "1"); clock += 31 * 86400000;
  await G.desk({ action: "count" }); assert.equal(s.list("formSpam").length, 0); assert.equal(s.list("formGuard").length, 0);
  assert.equal(G.ipOf({ headers: { "x-forwarded-for": "1.1.1.1, 9.9.9.9" }, ip: "1.1.1.1" }), "9.9.9.9");
});
test("the database takes none of these directly", () => {
  const r = fs.readFileSync(path.join(__dirname, "../../firestore.rules"), "utf8");
  for (const c of ["enrolments", "tutors", "messages", "newsletter"]) assert.match(r, new RegExp("match /" + c + "/\\{id\\} +\\{ allow create: if false;"));
  assert.match(r, /match \/formGuard\/\{id\} +\{ allow read, write: if false; \}/);
});
