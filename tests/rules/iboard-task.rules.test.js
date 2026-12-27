/* Firestore rules tests for iBoard work in homework: the board on a hand-in, the draft a student is part way
 * through (boardDrafts) and the right answers only staff may read (boardKeys).
 *
 *   npm i --no-save @firebase/rules-unit-testing firebase
 *   firebase emulators:exec --only firestore "node --test tests/rules/iboard-task.rules.test.js"
 */
const test = require("node:test");
const fs = require("fs");
const { initializeTestEnvironment, assertSucceeds, assertFails } = require("@firebase/rules-unit-testing");
const { serverTimestamp } = require("firebase/firestore");

let env;
const as = (uid) => env.authenticatedContext(uid).firestore();
const A = "classrooms/physics_y10/topics/t1/assignments/a1/submissions/";
const board = JSON.stringify({ v: 1, pages: [{ ink: [], paper: "plain" }], say: { a: "Lamp" } });
const hand = (over) => Object.assign({ studentId: "stu1", studentName: "One", studentEmail: "", textAnswer: "", status: "Submitted", released: false, board, boardAt: serverTimestamp(), createdAt: serverTimestamp(), submittedAt: serverTimestamp(), updatedAt: serverTimestamp() }, over || {});
const draft = (over) => Object.assign({ studentId: "stu1", itemId: "a1", cid: "physics_y10", kind: "assignment", board, at: serverTimestamp() }, over || {});
const key = (over) => Object.assign({ key: { a: "Lamp" }, createdBy: "admin1", createdAt: serverTimestamp() }, over || {});

test.before(async () => {
  env = await initializeTestEnvironment({ projectId: "paisley-iboard-task", firestore: { rules: fs.readFileSync("firestore.rules", "utf8") } });
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await db.doc("admins/admin1").set({ name: "Desk" });
    await db.doc("tutorAccounts/tutor1").set({ name: "Tutor", status: "Active", subjects: ["physics"] });
    for (const s of ["stu1", "stu2"]) await db.doc("students/" + s).set({ name: s, status: "Active", tutorIds: ["tutor1"], subjects: ["physics"], keyStage: "KS4", year: 10 });
    await db.doc("classrooms/physics_y10").set({ subjectId: "physics", keyStage: "KS4", year: 10 });
    await db.doc("classrooms/physics_y10/topics/t1").set({ title: "Circuits" });
    await db.doc("classrooms/physics_y10/topics/t1/assignments/a1").set({ title: "Circuit", audience: "class", recipients: [], audiences: { online: true }, status: "published", tools: { board: { enabled: true, v: 1, kid: "k1", pages: [] } } });
    await db.doc("boardKeys/k1").set({ key: { a: "Lamp" }, createdBy: "admin1" });
  });
});
test.after(async () => { await env.cleanup(); });

test("a student hands in a board, but not one that is too big or not text", async () => {
  await assertFails(as("stu1").doc(A + "stu1").set(hand({ board: "x".repeat(600001) })));
  await assertFails(as("stu1").doc(A + "stu1").set(hand({ board: { pages: [] } })));
  await assertFails(as("stu1").doc(A + "stu1").set(hand({ boardScore: 10 })));                 // no score of their own
  await assertFails(as("stu2").doc(A + "stu1").set(hand()));                                   // not theirs
  await assertSucceeds(as("stu1").doc(A + "stu1").set(hand()));
  await assertSucceeds(as("stu1").doc(A + "stu1").update({ board: board + " ", boardAt: serverTimestamp(), updatedAt: serverTimestamp() }));
  await assertFails(as("stu1").doc(A + "stu1").update({ board: "x".repeat(600001), updatedAt: serverTimestamp() }));
});

test("only the student reads or writes a draft", async () => {
  await assertSucceeds(as("stu1").doc("boardDrafts/stu1_a1").get());                           // before there is one
  await assertSucceeds(as("stu1").doc("boardDrafts/stu1_a1").set(draft()));
  await assertSucceeds(as("stu1").doc("boardDrafts/stu1_a1").set(draft({ board: board + " " })));
  await assertFails(as("stu1").doc("boardDrafts/stu1_other").set(draft()));                    // the id must match
  await assertFails(as("stu1").doc("boardDrafts/stu2_a1").set(draft({ studentId: "stu2" })));
  await assertFails(as("stu1").doc("boardDrafts/stu1_a1").set(draft({ board: "x".repeat(600001) })));
  await assertFails(as("stu1").doc("boardDrafts/stu1_a1").set(draft({ extra: 1 })));
  await assertFails(as("stu2").doc("boardDrafts/stu1_a1").get());
  await assertFails(as("stu2").doc("boardDrafts/stu1_a1").delete());
  await assertSucceeds(as("stu1").doc("boardDrafts/stu1_a1").delete());
});

test("students never read the right answers", async () => {
  await assertFails(as("stu1").doc("boardKeys/k1").get());
  await assertFails(as("stu1").collection("boardKeys").get());
  await assertFails(as("stu1").doc("boardKeys/k9").set(key({ createdBy: "stu1" })));
  await assertFails(env.unauthenticatedContext().firestore().doc("boardKeys/k1").get());
  await assertSucceeds(as("tutor1").doc("boardKeys/k1").get());
  await assertFails(as("tutor1").doc("boardKeys/k2").set(key({ createdBy: "tutor1" })));
  await assertSucceeds(as("admin1").doc("boardKeys/k2").set(key()));
  await assertFails(as("admin1").doc("boardKeys/k2").update({ key: { a: "Cell" } }));          // set work never changes under anyone
  await assertFails(as("admin1").doc("boardKeys/k3").set(key({ createdBy: "someone" })));
});
