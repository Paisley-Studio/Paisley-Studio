// Run: cd functions && npm test
// Self-Led Students: their own audience, never part of "Post to All", with their own report card periods.
process.env.GCLOUD_PROJECT = process.env.GCLOUD_PROJECT || "paisley-test";
const test = require("node:test");
const assert = require("node:assert/strict");
const P = require("../publishing")._internals;
const R = require("../report-cards")._internals;
const W = require("../work-shared");
const { templates, PORTALS } = require("../email-templates");

test("Post to All leaves self-led out; their own choice reaches only them", () => {
  assert.deepEqual(P.audiencesFor("all", "flatExam").sort(), ["online", "remote", "tutors"]);
  assert.deepEqual(P.audiencesFor("selfled", "flatExam"), ["selfled"]);
  assert.deepEqual(P.audiencesFor("selfled", "lesson"), ["selfled"]);
});
test("a self-led student is in the self-led audience and sees only that", () => {
  const s = { studentType: "selfled" };
  assert.equal(W.studentAudience(s), "selfled");
  const lesson = (aud) => ({ status: "published", audiences: aud });
  assert.equal(W.isVisibleTo(lesson({ online: true, remote: true, tutors: true }), "selfled", "published"), false);
  assert.equal(W.isVisibleTo(lesson({ selfled: true }), "selfled", "published"), true);
  assert.equal(W.isVisibleTo(lesson({ selfled: true }), "online", "published"), false);
});
test("report card periods belong to the school or to self-led", () => {
  const base = { title: "Term 1", from: "2026-09-01", to: "2026-12-01" };
  assert.equal(R.cleanCycle(base).programme, "school");
  assert.equal(R.cleanCycle({ ...base, programme: "selfled" }).programme, "selfled");
  assert.equal(R.cleanCycle({ ...base, programme: "anything" }).programme, "school");
});
test("the invitation opens the Self-Led portal", () => {
  const t = templates.selfLedInvite({ student: { name: "Ada Obi", keyStage: "Key Stage 3" }, resetLink: "https://x.test/?mode=resetPassword&oobCode=abc" });
  assert.match(PORTALS.selfled, /\/selfled\/index\.html$/);
  assert.match(t.html, /selfled/);
  assert.match(t.html, /oobCode=abc/);
  assert.doesNotMatch(t.html, /remote/i);
});
test("report cards name a tutor only for the subject one was assigned to", () => {
  const tutors = new Map([["t1", { name: "Omar", subjects: ["mathematics", "english"] }]]);
  const s = { studentType: "selfled", tutorIds: ["t1"], tutorId: "t1", subjectTutors: { mathematics: { tutorId: "t1", tutorName: "Omar" } } };
  assert.equal(R.tutorFor(s, "mathematics", tutors).tutorName, "Omar");
  assert.equal(R.tutorFor(s, "english", tutors).tutorId, "");
  assert.equal(R.tutorFor({ ...s, studentType: "" }, "english", tutors).tutorId, "t1");
});
