/* Who can open school work: lessons, homework, exam papers and hand-ins. The queries are the ones the screens make
   (js/classroom/work-helpers.js loadStudentWork, tutor/dashboard.html, js/results/exam-analytics.js).
   Run: firebase emulators:exec --only firestore "node --test tests/rules/school-work-privacy.rules.test.js" */
const test = require("node:test");
const fs = require("fs");
const { initializeTestEnvironment, assertSucceeds, assertFails } = require("@firebase/rules-unit-testing");

const KS = "Key Stage 3 (Years 7-9)", C = "classrooms/c1", T = C + "/topics/t1", SLOT = KS + "|maths";
let env;
const as = (uid) => env.authenticatedContext(uid).firestore();
const HAND = [`${T}/assignments/a_online/submissions`, `${T}/lessons/l_online/submissions`, `${C}/exams/x_online/submissions`, `${T}/exams/old/attempts`];

test.before(async () => {
  env = await initializeTestEnvironment({ projectId: "paisley-privacy-test", firestore: { rules: fs.readFileSync("firestore.rules", "utf8") } });
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore(), stu = { subjects: ["maths"], year: 8, keyStage: KS, status: "Active", name: "S" };
    await db.doc("admins/desk").set({ name: "Desk" });
    await db.doc("students/ann").set({ ...stu, tutorIds: ["maths"] });
    await db.doc("students/ben").set(stu);
    await db.doc("students/art").set({ ...stu, subjects: ["art"] });
    await db.doc("students/rem").set({ ...stu, studentType: "remote" });
    await db.doc("students/tui").set({ ...stu, studentType: "tuition" });
    await db.doc("tutorAccounts/maths").set({ subjects: ["maths"], keyStages: [KS] });
    await db.doc("tutorAccounts/english").set({ subjects: ["english"], keyStages: [KS] });
    await db.doc("tutorAccounts/granted").set({ subjects: ["english"], keyStages: [KS] });
    await db.doc("gradingGrants/homework_a_online_granted").set({ tutorId: "granted", taskType: "homework", revoked: false });
    const access = (o) => ({ slots: [], online: [], remote: [], tuition: [], selfled: [], ...o });
    await db.doc("parentStudentLinks/mum_ann").set({ parentUid: "mum", studentUid: "ann" });
    await db.doc("parentAccess/mum").set(access({ slots: [SLOT], online: [SLOT], children: ["zed", "ann"] }));
    await db.doc("parentStudentLinks/dad_art").set({ parentUid: "dad", studentUid: "art" });
    await db.doc("parentAccess/dad").set(access({ slots: [KS + "|art"], online: [KS + "|art"], children: ["art"] }));
    await db.doc(C).set({ subjectId: "maths", keyStage: KS, year: 8 });
    await db.doc(T).set({ title: "Algebra" });
    const aud = (k) => ({ online: false, remote: false, tuition: false, selfled: false, tutors: false, ...(k ? { [k]: true } : {}) });
    const put = async (id, k, more) => {
      await db.doc(`${T}/assignments/a_${id}`).set({ title: "HW", audience: "class", recipients: [], releasedTo: [], audiences: aud(k), ...more });
      await db.doc(`${T}/lessons/l_${id}`).set({ title: "L", status: "published", releasedTo: [], audiences: aud(k), ...more });
      await db.doc(`${C}/exams/x_${id}`).set({ title: "X", status: "Published", audience: "class", recipients: [], releasedTo: [], audiences: aud(k), ...more });
    };
    for (const k of ["online", "remote", "tuition"]) await put(k, k);
    await put("named", null, { releasedTo: ["ann"] });
    await db.doc(`${T}/lessons/l_draft`).set({ title: "L", status: "draft", releasedTo: [], audiences: aud("online") });
    for (const col of HAND) for (const u of ["ann", "ben"]) await db.doc(`${col}/${u}`).set({ studentId: u, status: "Graded", released: true, grade: 70 });
    await db.doc("submissions/legacy").set({ studentId: "ann", homeworkId: "h" });
  });
});
test.after(async () => env && env.cleanup());

test("a hand-in opens for its student, their parent, the subject's tutors and the desk only", async () => {
  await Promise.all(HAND.map(async (col) => {
    for (const u of ["ann", "mum", "maths", "desk"]) await assertSucceeds(as(u).doc(`${col}/ann`).get());
    for (const u of ["ben", "art", "rem", "dad", "english", "stranger"]) await assertFails(as(u).doc(`${col}/ann`).get());
  }));
  await assertSucceeds(as("ann").doc("submissions/legacy").get());
  await assertFails(as("ben").doc("submissions/legacy").get());
  await assertFails(env.unauthenticatedContext().firestore().doc(`${HAND[0]}/ann`).get());
});
test("whole lists of hand-ins: tutors of the subject, and the tutor given that homework to mark", async () => {
  for (const col of HAND) {
    await assertSucceeds(as("maths").collection(col).get());
    for (const u of ["ben", "mum", "english"]) await assertFails(as(u).collection(col).get());
  }
  await assertSucceeds(as("granted").collection(HAND[0]).get());
  await assertSucceeds(as("granted").doc(`${T}/assignments/a_online`).get());
  await assertFails(as("granted").doc(`${T}/assignments/a_remote`).get());
});
test("exam results search: one student at a time, by that student, their parent, their tutor or the desk", async () => {
  const find = (u, sid) => as(u).collectionGroup("submissions").where("studentId", "==", sid).get();
  for (const u of ["ann", "mum", "maths", "desk"]) await assertSucceeds(find(u, "ann"));
  for (const u of ["ben", "dad", "english", "stranger"]) await assertFails(find(u, "ann"));
  await assertFails(find("maths", "ben"));
  for (const u of ["ann", "mum", "maths"]) await assertFails(as(u).collectionGroup("submissions").get());
  for (const g of ["assignments", "lessons", "attempts"]) for (const u of ["ann", "mum", "maths"]) await assertFails(as(u).collectionGroup(g).limit(5).get());
  await assertSucceeds(as("desk").collectionGroup("lessons").limit(600).get());
});
test("a hand-in that does not exist yet reads as empty for its student and parent", async () => {
  for (const u of ["ann", "mum"]) await assertSucceeds(as(u).doc(`${T}/assignments/a_named/submissions/ann`).get());
  await assertFails(as("ben").doc(`${T}/assignments/a_named/submissions/ann`).get());
});
test("lessons and homework open only for the class and programme they were sent to", async () => {
  const mine = { ann: "online", rem: "remote", tui: "tuition" };
  for (const [u, k] of Object.entries(mine)) for (const o of Object.values(mine)) {
    for (const p of [`${T}/assignments/a_${o}`, `${T}/lessons/l_${o}`]) await (o === k ? assertSucceeds : assertFails)(as(u).doc(p).get());
  }
  for (const u of ["art", "dad", "english", "stranger"]) for (const p of ["assignments/a_online", "lessons/l_online"]) await assertFails(as(u).doc(`${T}/${p}`).get());
  for (const u of ["ann", "mum"]) await assertFails(as(u).doc(`${T}/lessons/l_draft`).get());
});
test("every query the student and parent screens make is answered", async () => {
  const live = (u) => as(u).collection(`${T}/lessons`).where("status", "==", "published");
  const hw = (u) => as(u).collection(`${T}/assignments`);
  for (const [u, k] of [["ann", "online"], ["rem", "remote"], ["tui", "tuition"], ["mum", "online"]]) {
    const A = "audiences." + k, kid = u === "mum" ? "ann" : u;
    await assertSucceeds(live(u).where(A, "==", true).get());
    await assertSucceeds(live(u).where("releasedTo", "array-contains", kid).get());
    await assertSucceeds(hw(u).where(A, "==", true).where("audience", "==", "class").get());
    await assertSucceeds(hw(u).where(A, "==", true).where("recipients", "array-contains", kid).get());
    await assertSucceeds(hw(u).where("releasedTo", "array-contains", kid).get());
  }
  await assertSucceeds(live("mum").where("releasedParents", "array-contains", "mum").get());
  await assertSucceeds(hw("mum").where("releasedParents", "array-contains", "mum").get());
  for (const u of ["ann", "mum", "rem"]) { await assertFails(live(u).get()); await assertFails(hw(u).get()); }
});
test("work given to one child by name: that child and their parent, even if linked later", async () => {
  for (const p of [`${T}/assignments/a_named`, `${T}/lessons/l_named`, `${C}/exams/x_named`]) {
    for (const u of ["ann", "mum"]) await assertSucceeds(as(u).doc(p).get());
    for (const u of ["ben", "dad"]) await assertFails(as(u).doc(p).get());
  }
  await assertFails(as("dad").collection(`${T}/assignments`).where("releasedTo", "array-contains", "ann").get());
});
test("a class's tutor lists all its homework and lessons; another subject's tutor none", async () => {
  for (const k of ["assignments", "lessons"]) {
    await assertSucceeds(as("maths").collection(`${T}/${k}`).get());
    await assertSucceeds(as("maths").collection(`${T}/${k}`).where("audiences.tutors", "==", true).get());
    await assertFails(as("english").collection(`${T}/${k}`).get());
  }
});
