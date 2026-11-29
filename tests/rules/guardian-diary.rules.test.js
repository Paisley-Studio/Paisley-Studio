/* Guardian Diary rules: a linked parent marks their own child's work as seen and comments; nobody
 * else writes, the id is fixed by the contents, seenAt is the server's time, only the comment changes later.
 *   firebase emulators:exec --only firestore "node --test tests/rules/guardian-diary.rules.test.js"
 */
const test = require("node:test");
const fs = require("fs");
const { initializeTestEnvironment, assertSucceeds, assertFails } = require("@firebase/rules-unit-testing");
const { serverTimestamp, Timestamp } = require("firebase/firestore");

const PATH = "classrooms/maths_y8/topics/t1/assignments/hw1";
const idFor = (p, s, stage, path) => `${p}_${s}_${stage}_${path.replace(/\//g, "~")}`;
let env;

test.before(async () => {
  env = await initializeTestEnvironment({ projectId: "paisley-diary-test", firestore: { rules: fs.readFileSync("firestore.rules", "utf8") } });
  await env.clearFirestore();   /* a reused emulator keeps the last run's records */
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await db.doc("admins/admin1").set({ name: "Desk" });
    await db.doc("tutorAccounts/tutor1").set({ subjects: ["maths"], status: "Active" });
    await db.doc("parentAccounts/p1").set({ name: "Mrs A" });
    await db.doc("parentAccounts/p2").set({ name: "Mr B" });
    await db.doc("parentStudentLinks/p1_s1").set({ parentUid: "p1", studentUid: "s1" });
    await db.doc(`guardianDiary/${idFor("p2", "s2", "posted", PATH)}`).set({ parentUid: "p2", studentId: "s2", comment: "" });
  });
});
test.after(async () => { await env.cleanup(); });

const rec = (over) => Object.assign({
  parentUid: "p1", studentId: "s1", stage: "posted", itemPath: PATH, itemKind: "homework", itemTitle: "Homework 1",
  cid: "maths_y8", subjectId: "maths", subjectName: "Mathematics", seenAt: serverTimestamp(), comment: ""
}, over || {});
const as = (uid) => env.authenticatedContext(uid).firestore();

test("a linked parent marks their child's work as seen, then comments", async () => {
  const ref = as("p1").doc(`guardianDiary/${idFor("p1", "s1", "posted", PATH)}`);
  await assertSucceeds(ref.set(rec()));
  await assertSucceeds(ref.update({ comment: "We went through it together.", commentAt: serverTimestamp() }));
  await assertSucceeds(ref.get());
});

test("only the comment may change afterwards; nothing is deleted", async () => {
  const ref = as("p1").doc(`guardianDiary/${idFor("p1", "s1", "posted", PATH)}`);
  await assertFails(ref.update({ seenAt: Timestamp.fromMillis(0) }));
  await assertFails(ref.update({ comment: "x", commentAt: Timestamp.fromMillis(0) }));
  await assertFails(ref.delete());
});

test("a parent cannot write for a child they are not linked to, or under someone else's id", async () => {
  await assertFails(as("p1").doc(`guardianDiary/${idFor("p1", "s2", "posted", PATH)}`).set(rec({ studentId: "s2" })));
  await assertFails(as("p2").doc(`guardianDiary/${idFor("p2", "s1", "posted", PATH)}`).set(rec({ parentUid: "p2" })));
  await assertFails(as("p1").doc(`guardianDiary/${idFor("p1", "s1", "marked", PATH)}`).set(rec()), "stage must match the id");
});

test("seenAt must be the server's time; bad paths and stages are refused", async () => {
  const id = idFor("p1", "s1", "marked", PATH);
  await assertFails(as("p1").doc(`guardianDiary/${id}`).set(rec({ stage: "marked", seenAt: Timestamp.fromMillis(0) })));
  await assertFails(as("p1").doc(`guardianDiary/${idFor("p1", "s1", "posted", "students/s1")}`).set(rec({ itemPath: "students/s1" })));
  await assertFails(as("p1").doc(`guardianDiary/${idFor("p1", "s1", "late", PATH)}`).set(rec({ stage: "late" })));
  await assertFails(as("p1").doc(`guardianDiary/${idFor("p1", "s1", "posted", PATH)}x`).set(rec()));
});

test("parents read only their own records; admins read all; tutors go through the callable", async () => {
  const other = idFor("p2", "s2", "posted", PATH);
  await assertFails(as("p1").doc(`guardianDiary/${other}`).get());
  await assertSucceeds(as("p1").collection("guardianDiary").where("parentUid", "==", "p1").where("studentId", "==", "s1").get());
  await assertSucceeds(as("admin1").doc(`guardianDiary/${other}`).get());
  await assertFails(as("tutor1").doc(`guardianDiary/${other}`).get());
  await assertFails(env.unauthenticatedContext().firestore().doc(`guardianDiary/${other}`).get());
});

test("how it was seen: button, download or all; nothing else", async () => {
  const p2 = "classrooms/maths_y8/exams/x1";
  await assertSucceeds(as("p1").doc(`guardianDiary/${idFor("p1", "s1", "posted", p2)}`).set(rec({ itemPath: p2, itemKind: "exam", via: "download" })));
  const p3 = "classrooms/maths_y8/exams/x2";
  await assertFails(as("p1").doc(`guardianDiary/${idFor("p1", "s1", "posted", p3)}`).set(rec({ itemPath: p3, itemKind: "exam", via: "magic" })));
});
