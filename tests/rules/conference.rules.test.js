/* Firestore rules tests for Conference (functions/conference.js).
 *
 *   npm i --no-save @firebase/rules-unit-testing firebase
 *   firebase emulators:exec --only firestore "node --test tests/rules/conference.rules.test.js"
 */
const test = require("node:test");
const fs = require("fs");
const { initializeTestEnvironment, assertSucceeds, assertFails } = require("@firebase/rules-unit-testing");

let env;
const as = (uid) => env.authenticatedContext(uid).firestore();
const anon = () => env.unauthenticatedContext().firestore();
const SLOT = "cf_20261214_1400";

test.before(async () => {
  env = await initializeTestEnvironment({ projectId: "paisley-conference-rules", firestore: { rules: fs.readFileSync("firestore.rules", "utf8") } });
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await db.doc("admins/desk").set({ name: "Desk" });
    await db.doc("parentAccounts/pa").set({ name: "Parent A" });
    await db.doc("parentAccounts/pb").set({ name: "Parent B" });
    await db.doc("students/kid").set({ name: "Kid", status: "Active" });
    await db.doc("conferenceSlots/" + SLOT).set({ date: "2026-12-14", start: "14:00", end: "14:30", status: "open", bookedBy: "pa", queueCount: 1 });
    await db.doc("conferenceLinks/" + SLOT).set({ url: "https://meet.google.com/x" });
    await db.doc("conferenceBookings/" + SLOT).set({ slotId: SLOT, parentUid: "pa", parentName: "Parent A" });
    await db.doc("conferenceQueue/" + SLOT + "_pb").set({ slotId: SLOT, parentUid: "pb", parentName: "Parent B", position: 1 });
  });
});
test.after(async () => { await env.cleanup(); });

test("slots: every parent and the desk read them; students and strangers do not; nobody writes", async () => {
  await assertSucceeds(as("pa").doc("conferenceSlots/" + SLOT).get());
  await assertSucceeds(as("pb").collection("conferenceSlots").get());
  await assertSucceeds(as("desk").doc("conferenceSlots/" + SLOT).get());
  await assertFails(as("kid").doc("conferenceSlots/" + SLOT).get());
  await assertFails(anon().doc("conferenceSlots/" + SLOT).get());
  await assertFails(as("pa").doc("conferenceSlots/" + SLOT).update({ bookedBy: "pa" }));
  await assertFails(as("desk").doc("conferenceSlots/new").set({ status: "open" }));
});

test("the meeting link: only the parent holding the slot and the desk", async () => {
  await assertSucceeds(as("pa").doc("conferenceLinks/" + SLOT).get());
  await assertSucceeds(as("desk").doc("conferenceLinks/" + SLOT).get());
  await assertFails(as("pb").doc("conferenceLinks/" + SLOT).get());
  await assertFails(as("pa").doc("conferenceLinks/" + SLOT).set({ url: "https://evil.example" }));
});

test("bookings and queue entries: each parent reads only their own (queries need parentUid)", async () => {
  await assertSucceeds(as("pa").collection("conferenceBookings").where("parentUid", "==", "pa").get());
  await assertFails(as("pb").doc("conferenceBookings/" + SLOT).get());
  await assertFails(as("pb").collection("conferenceBookings").get());
  await assertSucceeds(as("pb").collection("conferenceQueue").where("parentUid", "==", "pb").get());
  await assertFails(as("pa").doc("conferenceQueue/" + SLOT + "_pb").get());
  await assertSucceeds(as("desk").collection("conferenceQueue").get());
  await assertFails(as("pb").doc("conferenceQueue/" + SLOT + "_pb").delete());
});
