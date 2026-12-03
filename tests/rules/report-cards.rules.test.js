/* Firestore rules tests for exam report cards: tutors read the cards that list them, students
 * and linked parents only once released, nobody writes from the browser (callables only).
 *
 *   npm i --no-save @firebase/rules-unit-testing firebase
 *   firebase emulators:exec --only firestore "node --test tests/rules/report-cards.rules.test.js"
 */
const test = require("node:test");
const fs = require("fs");
const { initializeTestEnvironment, assertSucceeds, assertFails } = require("@firebase/rules-unit-testing");

let env;
const as = (uid) => env.authenticatedContext(uid).firestore();
const CARD = (released) => ({ cycleId: "rc1", studentId: "stu1", studentName: "Mesh", tutorIds: ["tut1"], released, status: released ? "released" : "tutors", subjects: {} });

test.before(async () => {
  env = await initializeTestEnvironment({ projectId: "paisley-report-cards", firestore: { rules: fs.readFileSync("firestore.rules", "utf8") } });
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await db.doc("admins/admin1").set({ name: "Desk" });
    await db.doc("tutorAccounts/tut1").set({ name: "Ms W", status: "Active" });
    await db.doc("tutorAccounts/tut2").set({ name: "Mr O", status: "Active" });
    await db.doc("students/stu1").set({ name: "Mesh" });
    await db.doc("parentStudentLinks/par1_stu1").set({ parentUid: "par1", studentUid: "stu1" });
    await db.doc("reportCycles/rc1").set({ title: "End of Term 1", status: "open" });
    await db.doc("reportCards/rc1__stu1").set(CARD(false));
    await db.doc("reportCards/rc1__stu1/ink/mathematics").set({ signature: "data:image/png;base64,AAAA" });
    await db.doc("reportCards/rcOld__stu1").set(Object.assign(CARD(true), { cycleId: "rcOld" }));
    await db.doc("reportCards/rcOld__stu1/ink/principal").set({ signature: "data:image/png;base64,AAAA" });
    await db.doc("reportSignatures/tut1").set({ signature: "data:image/png;base64,AAAA" });
    await db.doc("reportCardDeliveries/d1").set({ cardId: "rcOld__stu1", status: "sent" });
  });
});
test.after(async () => { await env.cleanup(); });

test("a tutor reads the cards that list them (and their portal query), never another tutor's", async () => {
  await assertSucceeds(as("tut1").doc("reportCards/rc1__stu1").get());
  await assertSucceeds(as("tut1").collection("reportCards").where("tutorIds", "array-contains", "tut1").where("cycleId", "==", "rc1").get());
  await assertSucceeds(as("tut1").collection("reportCards/rc1__stu1/ink").get());
  await assertFails(as("tut2").doc("reportCards/rc1__stu1").get());
  await assertFails(as("tut2").collection("reportCards/rc1__stu1/ink").get());
  await assertFails(as("tut1").collection("reportCards").where("cycleId", "==", "rc1").get());
});

test("tutors and admins read report periods; students do not", async () => {
  await assertSucceeds(as("tut1").doc("reportCycles/rc1").get());
  await assertSucceeds(as("admin1").collection("reportCycles").get());
  await assertFails(as("stu1").doc("reportCycles/rc1").get());
});

test("students and parents see a card only once it is released", async () => {
  await assertFails(as("stu1").doc("reportCards/rc1__stu1").get());
  await assertFails(as("par1").doc("reportCards/rc1__stu1").get());
  await assertFails(as("stu1").collection("reportCards/rc1__stu1/ink").get());
  await assertSucceeds(as("stu1").doc("reportCards/rcOld__stu1").get());
  await assertSucceeds(as("par1").doc("reportCards/rcOld__stu1").get());
  await assertSucceeds(as("stu1").collection("reportCards").where("studentId", "==", "stu1").where("released", "==", true).get());
  await assertSucceeds(as("par1").collection("reportCards").where("studentId", "==", "stu1").where("released", "==", true).get());
  await assertSucceeds(as("par1").collection("reportCards/rcOld__stu1/ink").get());
  await assertFails(as("par2").doc("reportCards/rcOld__stu1").get());
  await assertFails(as("stu1").collection("reportCards").where("studentId", "==", "stu1").get());
});

test("nobody writes from the browser: not tutors, not students, not even admins", async () => {
  await assertFails(as("tut1").doc("reportCards/rc1__stu1").update({ status: "ready" }));
  await assertFails(as("tut1").doc("reportCards/rc1__stu1/ink/mathematics").set({ signature: "x" }));
  await assertFails(as("stu1").doc("reportCards/rc1__stu1").update({ released: true }));
  await assertFails(as("admin1").doc("reportCards/rc1__stu1").update({ released: true }));
  await assertFails(as("admin1").doc("reportCycles/rc1").update({ status: "closed" }));
  await assertFails(as("tut1").doc("reportSignatures/tut1").set({ signature: "x" }));
});

test("a saved signature is private; the delivery ledger is functions only", async () => {
  await assertSucceeds(as("tut1").doc("reportSignatures/tut1").get());
  await assertFails(as("tut2").doc("reportSignatures/tut1").get());
  await assertFails(as("admin1").doc("reportCardDeliveries/d1").get());
});
