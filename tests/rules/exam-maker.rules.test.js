/* Exam Maker workspaces hold people's emails and key hashes: only the Studio Desk reads them, only the server writes. */
const test = require("node:test");
const fs = require("fs");
const path = require("path");
const { initializeTestEnvironment, assertFails, assertSucceeds } = require("@firebase/rules-unit-testing");
let env;
test.before(async () => {
  env = await initializeTestEnvironment({ projectId: "demo-exam-maker-rules", firestore: { rules: fs.readFileSync(path.join(__dirname, "../../firestore.rules"), "utf8") } });
  await env.withSecurityRulesDisabled(async (c) => { const d = c.firestore(); await d.doc("admins/desk").set({ email: "d" }); await d.doc("tutorAccounts/tess").set({ status: "active" }); await d.doc("examMakers/m1").set({ email: "a@b.co", keys: ["x"], org: "A" }); await d.doc("examMakers/m1/papers/p1").set({ title: "T" }); });
});
test.after(() => env.cleanup());
test("nobody but the Studio Desk reads a workspace", async () => {
  for (const d of [env.unauthenticatedContext(), env.authenticatedContext("tess"), env.authenticatedContext("m1")]) { const f = d.firestore(); await assertFails(f.doc("examMakers/m1").get()); await assertFails(f.collection("examMakers").get()); await assertFails(f.doc("examMakers/m1/papers/p1").get()); await assertFails(f.doc("examMakers/m1").update({ blocked: false })); await assertFails(f.doc("examMakers/m2").set({ email: "x" })); await assertFails(f.collection("examMakerLimits").get()); }
});
test("the Studio Desk reads and blocks, and cannot change a key", async () => { const f = env.authenticatedContext("desk").firestore(); await assertSucceeds(f.collection("examMakers").orderBy("org").get()); await assertSucceeds(f.doc("examMakers/m1").update({ blocked: true })); await assertFails(f.doc("examMakers/m1").update({ keys: ["mine"] })); });
