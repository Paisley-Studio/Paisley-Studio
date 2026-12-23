/* Job applications: what is accepted, one per person, the stages, positions, files and emails. */
const test = require("node:test");
const assert = require("node:assert");
const { fakeDb, fakeBucket, FieldValue } = require("./helpers/fake-firestore");
const careers = require("../careers"), C = careers._internals;

const pdf = Buffer.from("%PDF-1.4 a cv").toString("base64"), who = { uid: "a", name: "Desk" };
const form = (o) => Object.assign({ jobId: "j1", fullName: "Sample Person", email: "Sample@Example.org", phone: "+254 700 000 000", location: "Nakuru, Kenya", qualification: "Bachelor's degree", institution: "BEd Physics", experience: "3 to 5 years", subjects: "Physics", curricula: ["IGCSE"], letter: "I have taught IGCSE Physics for four years and enjoy it.", availableFrom: "January 2027", consent: true, answers: ["Yes, for two years"], cv: { name: "my cv.pdf", data: pdf } }, o);
function setup(job) {
  const db = fakeDb(), bucket = fakeBucket(), mails = [];
  db.store.set("careerJobs/j1", Object.assign({ title: "Physics Tutor", status: "open", positions: 1, filled: 0, questions: ["Have you taught online?"] }, job));
  C._setEnv({ db, FV: FieldValue, now: () => Date.UTC(2027, 0, 5, 9), file: (p) => bucket.file(p), mail: async (to, subject, html) => { mails.push({ to, subject, html }); return { sent: true }; } });
  const apps = () => [...db.store].filter(([k]) => k.startsWith("careerApplications/")).map(([k, v]) => ({ id: k.split("/")[1], ...v }));
  return { db, bucket, mails, apps };
}
const code = (c, field) => (e) => e.code === c && (!field || (e.details || {}).field === field);

test("an application is saved whole, with its CV, and both sides are told", async () => {
  const s = setup(), r = await C.apply(form({ fullName: "Sample <b>Person" }), "1.1.1.1"), [a] = s.apps();
  assert.match(r.ref, /^PS-[A-Z2-9]{6}$/);
  assert.deepEqual([a.jobTitle, a.stage, a.email, a.answers[0].answer, a.files[0].name], ["Physics Tutor", "new", "sample@example.org", "Yes, for two years", "my cv.pdf"]);
  assert.equal(s.bucket.files.get(a.files[0].path).buf.toString(), "%PDF-1.4 a cv");
  assert.deepEqual(s.mails.map((m) => m.to).sort(), ["info@paisleystudio.online", "sample@example.org"]);
  assert.equal(s.mails.some((m) => m.html.includes("<b>Person")), false, "nothing typed becomes HTML");
});
test("one application per person per job", async () => {
  const s = setup(); await C.apply(form(), "1");
  await assert.rejects(C.apply(form({ email: "SAMPLE@example.org" }), "1"), code("already-exists"));
  assert.equal(s.apps().length, 1); assert.equal(s.bucket.files.size, 1);
  await C.apply(form({ jobId: "general" }), "1"); assert.equal(s.apps().length, 2);
});
test("missing or wrong answers name the field", async () => {
  setup();
  for (const [o, f] of [[{ fullName: "" }, "fullName"], [{ email: "x" }, "email"], [{ phone: "12" }, "phone"], [{ letter: "short" }, "letter"], [{ answers: [] }, "q0"], [{ consent: "yes" }, "consent"], [{ link: "javascript:alert(1)" }, "link"], [{ cv: null }, "cv"],
    [{ cv: { name: "cv.pdf", data: Buffer.from("<script>").toString("base64") } }, "cv"], [{ cv: { name: "cv.pdf", data: "A".repeat(6e6) } }, "cv"]]) await assert.rejects(C.apply(form(o), "1"), code("invalid-argument", f), f);
});
test("closed, filled, draft and out-of-date jobs take no applications", async () => {
  for (const job of [{ status: "closed" }, { status: "filled" }, { status: "draft" }, { closesOn: "2027-01-04" }]) { setup(job); await assert.rejects(C.apply(form(), "1"), code("failed-precondition")); }
  setup({ closesOn: "2027-01-05" }); await C.apply(form(), "1");
});
test("robots and floods are stopped", async () => {
  const s = setup(); await C.apply(form({ website: "spam" }), "1"); assert.equal(s.apps().length, 0);
  for (let i = 0; i < 20; i++) await C.apply(form({ email: "p" + i + "@example.org" }), "9");
  await assert.rejects(C.apply(form({ email: "last@example.org" }), "9"), code("resource-exhausted"));
  await C.apply(form({ email: "last@example.org" }), "8");
});
test("hiring takes a position, never more than there are, and can be undone", async () => {
  const s = setup(); await C.apply(form(), "1"); await C.apply(form({ email: "two@example.org" }), "1");
  const [a, b] = s.apps(), go = (x, stage, o) => C.adminAction(who, { action: "stage", id: x.id, stage, ...o }), job = () => s.db.store.get("careerJobs/j1");
  await go(a, "hired"); assert.deepEqual([job().filled, job().status], [1, "filled"]);
  await go(a, "hired"); assert.equal(job().filled, 1, "pressing twice counts once");
  await assert.rejects(go(b, "hired"), code("failed-precondition"));
  await assert.rejects(C.adminAction(who, { action: "delete", id: a.id }), code("failed-precondition"));
  await go(a, "declined"); assert.deepEqual([job().filled, job().status], [0, "open"]);
});
test("a stage email is sent only when asked, and kept in the history", async () => {
  const s = setup(); await C.apply(form(), "1"); const [a] = s.apps(); s.mails.length = 0;
  assert.equal((await C.adminAction(who, { action: "stage", id: a.id, stage: "reviewing" })).sent, null); assert.equal(s.mails.length, 0);
  assert.equal((await C.adminAction(who, { action: "stage", id: a.id, stage: "interview", tell: true, subject: "Interview", message: "Monday at 10 <i>" })).sent, true);
  assert.ok(s.mails[0].html.includes("Monday at 10 &lt;i&gt;"));
  await assert.rejects(C.adminAction(who, { action: "stage", id: a.id, stage: "declined", tell: true }), code("invalid-argument"));
  await C.adminAction(who, { action: "note", id: a.id, text: "Strong on practicals" });
  const now = s.apps()[0];
  assert.deepEqual([now.stage, now.history.length, now.history[3].mail, now.notes[0].text, now.notes[0].by], ["interview", 4, "Interview", "Strong on practicals", "Desk"]);
});
test("the desk opens a CV, adds notes, and deleting removes the files", async () => {
  const s = setup(); await C.apply(form({ certificate: { name: "c.png", data: Buffer.from([0x89, 0x50, 0x4e, 0x47, 1]).toString("base64") } }), "1"); const [a] = s.apps();
  assert.equal((await C.adminAction(who, { action: "file", id: a.id, index: 0 })).data, pdf);
  await assert.rejects(C.adminAction(who, { action: "file", id: a.id, index: 5 }), code("not-found"));
  await C.adminAction(who, { action: "delete", id: a.id }); assert.equal(s.apps().length, 0); assert.equal(s.bucket.files.size, 0);
});
test("only admins reach the applicants", async () => {
  const s = setup(); s.db.store.set("admins/boss", { name: "Boss" });
  await assert.rejects(careers.careersAdmin.run({ data: {} }), code("unauthenticated"));
  await assert.rejects(careers.careersAdmin.run({ auth: { uid: "x" }, data: {} }), code("permission-denied"));
  await assert.rejects(careers.careersAdmin.run({ auth: { uid: "boss" }, data: {} }), code("invalid-argument"));
});
