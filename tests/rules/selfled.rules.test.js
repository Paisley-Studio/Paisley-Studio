/* Self-Led Students: they read only what the desk sent to self-led, nobody else does, and a tutor comes only from a request.
   Run: firebase emulators:exec --only firestore "node --test tests/rules/selfled.rules.test.js" */
const test = require("node:test");
const fs = require("fs");
const { initializeTestEnvironment, assertSucceeds, assertFails } = require("@firebase/rules-unit-testing");

const KS = "Key Stage 3 (Years 7-9)", C = "classrooms/c1", A = C + "/topics/t1";
let env;
const as = (uid) => env.authenticatedContext(uid).firestore();
const req = (over) => ({ studentId: "s1", studentName: "S", keyStage: KS, year: 8, subjects: ["maths"], subjectNames: ["Maths"], note: "", askedBy: "student", askedById: "s1", askedByName: "S", status: "Pending", createdAt: new Date(), ...over });

test.before(async () => {
  env = await initializeTestEnvironment({ projectId: "paisley-selfled-test", firestore: { rules: fs.readFileSync("firestore.rules", "utf8") } });
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore(), stu = { subjects: ["maths"], year: 8, keyStage: KS, status: "Active", name: "S" };
    await db.doc("admins/desk").set({ name: "Desk" });
    await db.doc("students/s1").set({ ...stu, studentType: "selfled" });
    await db.doc("students/s2").set({ ...stu, studentType: "selfled", status: "Suspended" });
    await db.doc("students/o1").set(stu);
    await db.doc("students/r1").set({ ...stu, studentType: "remote" });
    await db.doc("students/n1").set({ ...stu, studentType: "tuition" });
    await db.doc("parentAccounts/p1").set({ name: "P" });
    await db.doc("parentStudentLinks/p1_s1").set({ parentUid: "p1", studentUid: "s1" });
    await db.doc("parentStudentLinks/p1_o1").set({ parentUid: "p1", studentUid: "o1" });
    await db.doc("parentAccess/p1").set({ slots: [], online: [], remote: [], tuition: [], selfled: [KS + "|maths"] });
    await db.doc(C).set({ subjectId: "maths", keyStage: KS, year: 8 });
    await db.doc(A).set({ title: "Algebra" });
    const aud = (k) => ({ online: false, remote: false, tuition: false, selfled: false, tutors: false, [k]: true });
    for (const k of ["selfled", "online"]) {
      await db.doc(`${A}/assignments/a_${k}`).set({ title: "HW", audience: "class", recipients: [], releasedTo: [], audiences: aud(k) });
      await db.doc(`${A}/lessons/l_${k}`).set({ title: "L", status: "published", audiences: aud(k) });
      await db.doc(`${C}/exams/x_${k}`).set({ title: "X", status: "Published", audience: "class", recipients: [], releasedTo: [], audiences: aud(k) });
    }
    await db.doc(`${A}/assignments/a_named`).set({ title: "HW", audience: "class", recipients: [], releasedTo: ["s1"], audiences: aud("online") });
    await db.doc(`${A}/assignments/a_old`).set({ title: "HW", audience: "class", recipients: [], releasedTo: [], audiences: { online: true, remote: true, tutors: true } });
    for (const c of ["timetableEntries/e1", "liveClasses/lc1", "homework/h1", "notifications/n1"]) await db.doc(c).set({ title: "x", keyStage: KS, subjectId: "maths" });
    await db.doc("selfledRequests/q1").set(req());
    for (const u of ["s1", "o1"]) await db.doc(`${A}/assignments/a_selfled/submissions/${u}`).set({ studentId: u, status: "Submitted" });
  });
});
test.after(async () => env && env.cleanup());

test("a self-led student reads work sent to self-led or to them by name, and nothing else", async () => {
  const db = as("s1");
  for (const p of ["a_selfled", "a_named"]) await assertSucceeds(db.doc(`${A}/assignments/${p}`).get());
  await assertSucceeds(db.doc(`${A}/lessons/l_selfled`).get());
  await assertSucceeds(db.doc(`${C}/exams/x_selfled`).get());
  for (const p of ["assignments/a_online", "assignments/a_old", "lessons/l_online"]) await assertFails(db.doc(`${A}/${p}`).get());
  await assertFails(db.doc(`${C}/exams/x_online`).get());
  await assertSucceeds(db.collection(`${A}/assignments`).where("audiences.selfled", "==", true).where("audience", "==", "class").get());
  const live = () => db.collection(`${A}/lessons`).where("status", "==", "published");
  await assertSucceeds(live().where("audiences.selfled", "==", true).get());
  await assertSucceeds(live().where("releasedTo", "array-contains", "s1").get());
  await assertFails(live().get());
  await assertFails(as("o1").collection(`${A}/lessons`).where("status", "==", "published").get());
  await assertSucceeds(as("o1").collection(`${A}/lessons`).where("status", "==", "published").where("audiences.online", "==", true).get());
  await assertFails(as("s2").doc(`${A}/assignments/a_selfled`).get());
});
test("no other student opens self-led work", async () => {
  for (const u of ["o1", "r1", "n1"]) {
    for (const p of [`${C}/exams/x_selfled`, `${A}/assignments/a_selfled`, `${A}/lessons/l_selfled`]) await assertFails(as(u).doc(p).get());
  }
  await assertSucceeds(as("o1").doc(`${A}/assignments/a_online`).get());
});
test("no live classes, timetable or legacy online lists", async () => {
  for (const p of ["timetableEntries/e1", "liveClasses/lc1", "homework/h1", "notifications/n1"]) await assertFails(as("s1").doc(p).get());
  await assertSucceeds(as("o1").doc("liveClasses/lc1").get());
});
test("their parent reads the same self-led work", async () => {
  await assertSucceeds(as("p1").doc(`${A}/lessons/l_selfled`).get());
  await assertSucceeds(as("p1").doc(`${C}/exams/x_selfled`).get());
  await assertFails(as("p1").doc(`${C}/exams/x_online`).get());
});
test("they read their own hand-ins, never another student's", async () => {
  const db = as("s1");
  await assertSucceeds(db.doc(`${A}/assignments/a_selfled/submissions/s1`).get());
  await assertSucceeds(db.collectionGroup("submissions").where("studentId", "==", "s1").get());
  await assertFails(db.doc(`${A}/assignments/a_selfled/submissions/o1`).get());
  await assertFails(db.collectionGroup("submissions").get());
});
test("they change only their phone; never their own type, subjects or tutors", async () => {
  await assertSucceeds(as("s1").doc("students/s1").update({ phone: "123" }));
  for (const x of [{ studentType: "" }, { subjects: ["maths", "physics"] }, { tutorIds: ["t"] }, { keyStage: "x" }]) await assertFails(as("s1").doc("students/s1").update(x));
  await assertFails(as("o1").doc("students/o1").update({ studentType: "selfled" }));
});
test("tutor requests: the student or their parent asks, only the desk answers", async () => {
  await assertSucceeds(as("s1").collection("selfledRequests").add(req()));
  await assertSucceeds(as("p1").collection("selfledRequests").add(req({ askedBy: "parent", askedById: "p1" })));
  await assertSucceeds(as("desk").collection("selfledRequests").add(req({ askedBy: "desk", askedById: "desk" })));
  await assertFails(as("s1").collection("selfledRequests").add(req({ status: "Approved" })));
  await assertFails(as("s2").collection("selfledRequests").add(req({ studentId: "s2", askedById: "s2" })));
  await assertFails(as("o1").collection("selfledRequests").add(req({ studentId: "o1", askedById: "o1" })));
  await assertFails(as("p1").collection("selfledRequests").add(req({ studentId: "o1", askedBy: "parent", askedById: "p1" })));
  await assertFails(as("s1").doc("selfledRequests/q1").update({ status: "Approved" }));
  await assertSucceeds(as("s1").collection("selfledRequests").where("studentId", "==", "s1").get());
  await assertSucceeds(as("p1").collection("selfledRequests").where("studentId", "==", "s1").get());
  await assertFails(as("o1").doc("selfledRequests/q1").get());
  await assertSucceeds(as("desk").doc("selfledRequests/q1").update({ status: "Approved" }));
});
test("support ticket goes to the desk", async () => {
  const t = { studentId: "s1", studentName: "S", studentEmail: "s@x.com", studentType: "selfled", keyStage: KS, targetAdmin: true, subject: "Help", reference: "", message: "hi", status: "Open", reply: "", createdAt: new Date() };
  await assertSucceeds(as("s1").collection("tickets").add(t));
  await assertFails(as("s1").collection("tickets").add({ ...t, targetAdmin: false }));
});
