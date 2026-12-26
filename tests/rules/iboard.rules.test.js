/* Firestore rules tests for Paisley iBoard.
 *
 *   npm i --no-save @firebase/rules-unit-testing firebase
 *   firebase emulators:exec --only firestore "node --test tests/rules/iboard.rules.test.js"
 */
const test = require("node:test");
const fs = require("fs");
const { initializeTestEnvironment, assertSucceeds, assertFails } = require("@firebase/rules-unit-testing");

const KS = "Key Stage 4 (Years 10-11) — IGCSE";
const cls = { subjectId: "mathematics", keyStage: KS, year: 10, board: "cambridge" };
const board = (o) => ({ title: "Quadratics", topic: "", status: "active", shared: false, pageCount: 1, ...cls, ...o });
const ON = { tutorsOn: true, subjects: { mathematics: { on: true, tutors: true, years: [] } }, blocked: {} };
let env;
const as = (uid) => env.authenticatedContext(uid).firestore();
const settings = (d) => env.withSecurityRulesDisabled((c) => c.firestore().doc("iboardSettings/access").set(d));
const own = (db, uid) => Object.entries(cls).reduce((q, [k, v]) => q.where(k, "==", v), db.collection("iboards").where("ownerId", "==", uid));
const shared = (db) => Object.entries(cls).reduce((q, [k, v]) => q.where(k, "==", v), db.collection("iboards").where("shared", "==", true).where("status", "==", "active"));
const page = { order: 1, ink: "[]", notes: "x = 3", rev: 1 };

test.before(async () => {
  env = await initializeTestEnvironment({ projectId: "paisley-iboard-rules", firestore: { rules: fs.readFileSync("firestore.rules", "utf8") } });
});
test.after(async () => { await env.cleanup(); });
test.beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await db.doc("admins/desk").set({ name: "Desk" });
    await db.doc("tutorAccounts/t1").set({ subjects: ["mathematics"], keyStages: [KS], status: "Active" });
    await db.doc("tutorAccounts/t2").set({ subjects: ["mathematics"], keyStages: [KS], status: "Active" });
    await db.doc("tutorAccounts/bio").set({ subjects: ["biology"], keyStages: [KS], status: "Active" });
    await db.doc("tutorAccounts/edx").set({ subjects: ["mathematics"], keyStages: [KS], boardScope: [KS + "|mathematics|edexcel"], status: "Active" });
    await db.doc("tutorAccounts/out").set({ subjects: ["mathematics"], keyStages: [KS], status: "Suspended" });
    await db.doc("students/ann").set({ status: "Active", subjects: ["mathematics"], keyStage: KS, year: 10 });
    await db.doc("iboards/mine").set(board({ ownerId: "t1", ownerRole: "tutor" }));
    await db.doc("iboards/desk1").set(board({ ownerId: "desk", ownerRole: "admin" }));
    await db.doc("iboards/desk2").set(board({ ownerId: "desk", ownerRole: "admin", shared: true }));
    for (const b of ["mine", "desk1", "desk2"]) await db.doc("iboards/" + b + "/pages/p1").set(page);
  });
  await settings(ON);
});

test("only the desk changes the settings; students cannot read them", async () => {
  await assertSucceeds(as("desk").doc("iboardSettings/access").set({ tutorsOn: false }, { merge: true }));
  await assertSucceeds(as("t1").doc("iboardSettings/access").get());
  await assertFails(as("t1").doc("iboardSettings/access").set({ tutorsOn: true }, { merge: true }));
  await assertFails(as("ann").doc("iboardSettings/access").get());
});

test("a tutor with iBoard makes, lists, saves and deletes their own boards", async () => {
  const db = as("t1");
  await assertSucceeds(db.doc("iboards/new").set(board({ ownerId: "t1", ownerRole: "tutor" })));
  await assertSucceeds(own(db, "t1").get());
  await assertSucceeds(db.doc("iboards/mine/pages/p2").set(page));
  await assertSucceeds(db.doc("iboards/mine").update({ status: "bin", updatedAt: 1 }));
  const b = db.batch(); b.delete(db.doc("iboards/mine/pages/p1")); b.delete(db.doc("iboards/mine/pages/p2")); b.delete(db.doc("iboards/mine"));
  await assertSucceeds(b.commit());
});

test("every switch takes iBoard away: tutors off, subject off, Year off, one tutor off, no settings", async () => {
  const off = [
    { ...ON, tutorsOn: false },
    { ...ON, subjects: { mathematics: { on: true, tutors: false } } },
    { ...ON, subjects: { mathematics: { on: false, tutors: true } } },
    { ...ON, subjects: { mathematics: { on: true, tutors: true, years: [11] } } },
    { ...ON, blocked: { t1: true } },
    {},
  ];
  for (const s of off) {
    await settings(s);
    await assertFails(own(as("t1"), "t1").get());
    await assertFails(as("t1").doc("iboards/mine/pages/p1").set({ ...page, notes: "y" }));
    await assertFails(as("t1").doc("iboards/new").set(board({ ownerId: "t1", ownerRole: "tutor" })));
  }
  await settings({ ...ON, blocked: { t1: true } });
  await assertSucceeds(own(as("t2"), "t2").get());
  await env.withSecurityRulesDisabled((c) => c.firestore().doc("iboardSettings/access").delete());
  await assertFails(own(as("t1"), "t1").get());
});

test("wrong subject, wrong exam board, suspended tutors and students are refused", async () => {
  for (const uid of ["bio", "edx", "out", "ann"]) {
    await assertFails(as(uid).doc("iboards/new").set(board({ ownerId: uid, ownerRole: "tutor" })));
    await assertFails(as(uid).doc("iboards/desk2").get());
    await assertFails(as(uid).doc("iboards/desk2/pages/p1").get());
  }
});

test("desk boards: tutors see only those shown to them, and change none", async () => {
  const db = as("t1");
  await assertFails(db.doc("iboards/desk1").get());
  await assertSucceeds(shared(db).get());
  await assertSucceeds(db.collection("iboards/desk2/pages").get());
  await assertFails(db.collection("iboards/desk1/pages").get());
  await assertFails(db.doc("iboards/desk2").update({ title: "Mine now" }));
  await assertFails(db.doc("iboards/desk2/pages/p1").set({ ...page, notes: "z" }));
  await assertFails(db.doc("iboards/desk2").delete());
});

test("a tutor cannot reach another tutor's board, or hand theirs over, share it or move its class", async () => {
  await assertFails(as("t2").doc("iboards/mine").get());
  await assertFails(as("t2").doc("iboards/mine/pages/p1").set(page));
  const mine = as("t1").doc("iboards/mine");
  await assertFails(mine.update({ ownerId: "t2" }));
  await assertFails(mine.update({ shared: true }));
  await assertFails(mine.update({ subjectId: "physics" }));
  await assertFails(as("t1").doc("iboards/x").set(board({ ownerId: "t1", ownerRole: "admin" })));
});

test("the desk works on every board but cannot change who owns it; oversize pages are refused", async () => {
  const db = as("desk");
  await assertSucceeds(db.collection("iboards").get());
  await assertSucceeds(db.doc("iboards/desk1").update({ shared: true }));
  await assertSucceeds(db.doc("iboards/mine").update({ status: "bin" }));
  await assertFails(db.doc("iboards/mine").update({ ownerId: "desk" }));
  await assertFails(db.doc("iboards/desk1/pages/p1").set({ ...page, ink: "x".repeat(900001) }));
  await assertFails(db.doc("iboards/desk1").update({ title: "" }));
});
