/* Firestore rules tests for lesson plans.
 *
 *   npm i --no-save @firebase/rules-unit-testing firebase
 *   firebase emulators:exec --only firestore "node --test tests/rules/lesson-plans.rules.test.js"
 */
const test = require("node:test");
const fs = require("fs");
const { initializeTestEnvironment, assertSucceeds, assertFails } = require("@firebase/rules-unit-testing");

const KS = "Key Stage 4 (Years 10-11) — IGCSE";
const plan = (o) => ({ title: "Quadratics", topic: "Quadratics", subjectId: "mathematics", keyStage: KS, year: 10, board: "cambridge", ownerId: "t1", ownerName: "T", date: "2027-01-04", time: "16:00", mins: 40, link: "", status: "planned", steps: "[]", boardId: "", createdAt: 1, updatedAt: 1, ...o });
const ON = { tutorsOn: true, subjects: { mathematics: { on: true, tutors: true, years: [] } }, blocked: {}, lessonPlans: { on: true } };
let env;
const as = (uid) => env.authenticatedContext(uid).firestore();
const settings = (d) => env.withSecurityRulesDisabled((c) => c.firestore().doc("iboardSettings/access").set(d));
const mine = (uid) => as(uid).collection("lessonPlans").where("ownerId", "==", uid).limit(500);

test.before(async () => { env = await initializeTestEnvironment({ projectId: "paisley-plan-rules", firestore: { rules: fs.readFileSync("firestore.rules", "utf8") } }); });
test.after(async () => { await env.cleanup(); });
test.beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await db.doc("admins/desk").set({ name: "Desk" });
    for (const t of ["t1", "t2"]) await db.doc("tutorAccounts/" + t).set({ subjects: ["mathematics"], keyStages: [KS], status: "Active" });
    await db.doc("students/ann").set({ status: "Active", subjects: ["mathematics"], keyStage: KS, year: 10 });
    await db.doc("lessonPlans/a").set(plan());
  });
  await settings(ON);
});

test("a tutor makes, lists, changes and deletes their own plans", async () => {
  const db = as("t1");
  await assertSucceeds(db.doc("lessonPlans/b").set(plan({ link: "https://meet.google.com/abc" })));
  await assertSucceeds(mine("t1").get());
  await assertSucceeds(db.doc("lessonPlans/a").update({ steps: '[{"id":"s1"}]', status: "taught", boardId: "x1" }));
  await assertSucceeds(db.doc("lessonPlans/a").delete());
});
test("nobody else's: not another tutor, a student, or a visitor", async () => {
  for (const uid of ["t2", "ann"]) {
    await assertFails(as(uid).doc("lessonPlans/a").get());
    await assertFails(as(uid).doc("lessonPlans/a").update({ title: "x" }));
    await assertFails(as(uid).doc("lessonPlans/a").delete());
    await assertFails(as(uid).doc("lessonPlans/z").set(plan()));
  }
  await assertFails(as("t2").collection("lessonPlans").get());
  await assertFails(as("ann").doc("lessonPlans/z").set(plan({ ownerId: "ann" })));
  await assertFails(env.unauthenticatedContext().firestore().doc("lessonPlans/a").get());
  await assertFails(as("t1").doc("lessonPlans/a").update({ ownerId: "t2" }));
});
test("every switch closes it", async () => {
  for (const s of [{ ...ON, lessonPlans: {} }, { ...ON, lessonPlans: { on: false } }, { ...ON, lessonPlans: { on: true, off: { t1: true } } }, { ...ON, tutorsOn: false }, { ...ON, blocked: { t1: true } }, {}]) {
    await settings(s); await assertFails(mine("t1").get()); await assertFails(as("t1").doc("lessonPlans/a").update({ title: "x" })); await assertFails(as("t1").doc("lessonPlans/b").set(plan()));
  }
  await settings({ ...ON, lessonPlans: { on: true, off: { t1: true } } }); await assertSucceeds(mine("t2").get());
  await settings({ ...ON, subjects: { mathematics: { on: true, tutors: false } } }); await assertSucceeds(mine("t1").get()); await assertFails(as("t1").doc("lessonPlans/a").update({ title: "x" }));
});
test("a class they do not teach, and malformed plans, are refused", async () => {
  for (const o of [{ subjectId: "physics" }, { title: "" }, { date: "tomorrow" }, { mins: 500 }, { link: "javascript:alert(1)" }, { link: "http://x.y" }, { steps: "x".repeat(300001) }, { status: "bin" }, { extra: 1 }]) await assertFails(as("t1").doc("lessonPlans/b").set(plan(o)));
});
test("the desk reads every plan, may delete, and does not write them", async () => {
  await assertSucceeds(as("desk").collection("lessonPlans").orderBy("date", "desc").limit(300).get());
  await assertFails(as("desk").doc("lessonPlans/a").update({ title: "x" }));
  await assertSucceeds(as("desk").doc("lessonPlans/a").delete());
});
