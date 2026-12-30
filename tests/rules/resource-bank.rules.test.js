/* Firestore rules tests for the Learning Resources Bank: the questions carry their answers, so no student or parent reads them.
 *
 *   npm i --no-save @firebase/rules-unit-testing firebase
 *   firebase emulators:exec --only firestore "node --test tests/rules/resource-bank.rules.test.js"
 */
const test = require("node:test");
const fs = require("fs");
const { initializeTestEnvironment, assertSucceeds, assertFails } = require("@firebase/rules-unit-testing");

let env;
const as = (uid) => env.authenticatedContext(uid).firestore();
const topic = (over) => Object.assign({ kind: "topic", subjectId: "mathematics", board: "cambridge", year: 10, topic: "Number", data: "[]", tutors: false }, over || {});

test.before(async () => {
  env = await initializeTestEnvironment({ projectId: "paisley-resource-bank", firestore: { rules: fs.readFileSync("firestore.rules", "utf8") } });
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await db.doc("admins/admin1").set({ name: "Desk" });
    await db.doc("tutorAccounts/maths").set({ name: "M", status: "Active", subjects: ["mathematics"] });
    await db.doc("tutorAccounts/english").set({ name: "E", status: "Active", subjects: ["english"] });
    await db.doc("students/stu1").set({ name: "S", status: "Active", subjects: ["mathematics"], year: 10 });
    await db.doc("resourceBank/hidden").set(topic());
    await db.doc("resourceBank/open").set(topic({ tutors: true }));
    const cut = (over) => Object.assign({ importId: "i1", subjectId: "mathematics", year: 10, board: "cambridge", topic: "Number", text: "q", tutors: false }, over || {});
    await db.doc("bankQuestions/hidden").set(cut());
    await db.doc("bankQuestions/open").set(cut({ tutors: true }));
    await db.doc("resourceBankSets/s1").set({ title: "Set", subjectId: "mathematics" });
  });
});
test.after(async () => { await env.cleanup(); });

test("students and visitors never read the bank", async () => {
  for (const id of ["hidden", "open"]) await assertFails(as("stu1").doc("resourceBank/" + id).get());
  await assertFails(env.unauthenticatedContext().firestore().doc("resourceBank/open").get());
  await assertFails(as("stu1").collection("resourceBank").where("subjectId", "==", "mathematics").where("tutors", "==", true).get());
  await assertFails(as("stu1").doc("resourceBankSets/s1").get());
});
test("a tutor reads their own subject once it is switched on, and changes nothing", async () => {
  await assertSucceeds(as("maths").doc("resourceBank/open").get());
  await assertSucceeds(as("maths").collection("resourceBank").where("subjectId", "==", "mathematics").where("tutors", "==", true).get());
  await assertFails(as("maths").doc("resourceBank/hidden").get());
  await assertFails(as("english").doc("resourceBank/open").get());
  await assertFails(as("maths").doc("resourceBank/open").update({ tutors: false }));
  await assertFails(as("maths").doc("resourceBankSets/s1").get());
});
test("questions cut from a PDF have the same readers", async () => {
  for (const id of ["hidden", "open"]) await assertFails(as("stu1").doc("bankQuestions/" + id).get());
  await assertFails(as("stu1").collection("bankQuestions").where("subjectId", "==", "mathematics").where("tutors", "==", true).get());
  await assertSucceeds(as("maths").collection("bankQuestions").where("subjectId", "==", "mathematics").where("tutors", "==", true).get());
  await assertFails(as("maths").doc("bankQuestions/hidden").get());
  await assertFails(as("english").doc("bankQuestions/open").get());
  await assertFails(as("maths").doc("bankQuestions/open").update({ marks: 1 }));
  await assertSucceeds(as("admin1").doc("bankQuestions/n").set({ importId: "i1", subjectId: "mathematics", tutors: false }));
  await assertSucceeds(as("admin1").doc("resourceBank/i1").set(topic({ kind: "import", title: "Paper" })));
});
test("the Studio Desk runs the bank", async () => {
  await assertSucceeds(as("admin1").collection("resourceBank").get());
  await assertSucceeds(as("admin1").doc("resourceBank/new").set(topic()));
  await assertFails(as("admin1").doc("resourceBank/bad").set(topic({ kind: "other" })));
  await assertSucceeds(as("admin1").doc("resourceBank/new").delete());
  await assertSucceeds(as("admin1").doc("resourceBankSets/s2").set({ title: "Two", subjectId: "mathematics" }));
});
