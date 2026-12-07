// Run: cd functions && npm test        (node:test; no Firebase needed)
// Conference: slots made from days and a time span, first come first served booking, the
// queue (occupied or closed -> queued; open and free again -> the first in line gets it,
// with an email and the link), cancelling, the desk freeing a slot, reminders.
process.env.GCLOUD_PROJECT = process.env.GCLOUD_PROJECT || "paisley-test";
const test = require("node:test");
const assert = require("node:assert/strict");
const admin = require("firebase-admin");
const X = require("../conference")._internals;
const { templates } = require("../email-templates");

const FV = admin.firestore.FieldValue;
const TS = admin.firestore.Timestamp;
const SERVER = FV.serverTimestamp();
const DEL = FV.delete();

/* A small in-memory Firestore: docs, where (==, >, <=), batches and transactions. */
function fakeDb(clock) {
  const store = new Map();
  const val = (v) => (v && typeof v.toMillis === "function" ? v.toMillis() : v);
  const resolve = (o) => {
    const out = {};
    Object.keys(o).forEach((k) => {
      const v = o[k];
      if (v && v.isEqual && v.isEqual(SERVER)) out[k] = TS.fromMillis(clock.now + (clock.tick = (clock.tick || 0) + 1));
      else if (v && v.isEqual && v.isEqual(DEL)) out[k] = undefined;
      else out[k] = v;
    });
    return out;
  };
  const snap = (path) => ({ id: path.split("/").pop(), ref: ref(path), exists: store.has(path), data: () => (store.has(path) ? { ...store.get(path) } : undefined) });
  function ref(path) {
    return {
      id: path.split("/").pop(), path,
      get: async () => snap(path),
      set: async (d, o) => { store.set(path, resolve(o && o.merge ? { ...(store.get(path) || {}), ...d } : d)); },
      update: async (d) => { if (!store.has(path)) throw new Error("NOT_FOUND " + path); store.set(path, resolve({ ...store.get(path), ...d })); },
      delete: async () => { store.delete(path); },
      create: async (d) => { if (store.has(path)) throw Object.assign(new Error("ALREADY_EXISTS"), { code: 6 }); store.set(path, resolve(d)); },
      collection: (c) => col(path + "/" + c)
    };
  }
  function col(name, filters) {
    filters = filters || [];
    const q = {
      doc: (id) => ref(name + "/" + id),
      where: (f, op, v) => col(name, filters.concat([[f, op, v]])),
      get: async () => {
        const docs = [];
        for (const [p, d] of store) {
          if (!p.startsWith(name + "/") || p.slice(name.length + 1).includes("/")) continue;
          const ok = filters.every(([f, op, v]) => {
            const a = val(d[f]), b = val(v);
            return op === "==" ? a === b : op === ">" ? a > b : op === "<=" ? a <= b : op === "array-contains" ? (a || []).includes(b) : false;
          });
          if (ok) docs.push(snap(p));
        }
        return { docs, size: docs.length, empty: !docs.length };
      }
    };
    return q;
  }
  const db = {
    store,
    collection: (c) => col(c),
    batch: () => {
      const ops = [];
      return { set: (r, d, o) => ops.push(() => r.set(d, o)), update: (r, d) => ops.push(() => r.update(d)), delete: (r) => ops.push(() => r.delete()), commit: async () => { for (const op of ops) await op(); } };
    },
    runTransaction: async (fn) => {
      const ops = [];
      const tx = {
        get: (r) => r.get(),
        set: (r, d, o) => ops.push(() => r.set(d, o)), update: (r, d) => ops.push(() => r.update(d)), delete: (r) => ops.push(() => r.delete())
      };
      const out = await fn(tx);
      for (const op of ops) await op();
      return out;
    }
  };
  return db;
}

function setup() {
  const clock = { now: Date.parse("2026-12-07T09:00:00+03:00") };
  const db = fakeDb(clock);
  const bells = [], mails = [];
  X._setEnv({
    db, now: () => clock.now,
    bell: async (id, to, role, f) => { bells.push({ id, to, role, ...f }); return "created"; },
    send: async (to, subject, html, att) => { mails.push({ to, subject, html, att }); return { sent: true }; }
  });
  const put = (p, d) => db.store.set(p, d);
  put("admins/desk", { name: "Studio Desk" });
  ["p1", "p2", "p3"].forEach((p, i) => {
    put("parentAccounts/" + p, { name: ["Mary Wanjiku", "John Otieno", "Grace Achieng"][i], email: p + "@example.com" });
    put(`parentStudentLinks/${p}_s${i + 1}`, { parentUid: p, studentUid: "s" + (i + 1) });
    put("students/s" + (i + 1), { name: ["Amani Wanjiku", "Baraka Otieno", "Zawadi Achieng"][i] });
  });
  const who = (uid) => (uid === "desk" ? { uid, role: "admin", name: "Studio Desk" } : { uid, role: "parent", name: db.store.get("parentAccounts/" + uid).name, email: uid + "@example.com" });
  return { clock, db, bells, mails, who };
}

test("planning slots: days x time span cut into meetings with breaks; bad input is refused", () => {
  const p = X.planSlots({ dates: ["2026-12-14", "2026-12-15", "2026-12-14"], from: "13:00", to: "15:00", length: 30, gap: 10 });
  assert.deepEqual(p.filter((x) => x.date === "2026-12-14").map((x) => x.start + "-" + x.end), ["13:00-13:30", "13:40-14:10", "14:20-14:50"]);
  assert.equal(p.length, 6);
  assert.equal(p[0].id, "cf_20261214_1300");
  assert.equal(p[0].startAt, Date.parse("2026-12-14T10:00:00Z"), "Nairobi time is UTC+3");
  assert.throws(() => X.planSlots({ dates: [], from: "13:00", to: "15:00", length: 30 }), /at least one day/);
  assert.throws(() => X.planSlots({ dates: ["2026-12-14"], from: "14:00", to: "14:10", length: 30 }), /at least one meeting long/);
  assert.throws(() => X.cleanLink("javascript:alert(1)", true), /https/);
  assert.throws(() => X.cleanLink("", true), /Paste the meeting link/);
  assert.equal(X.cleanLink("https://meet.google.com/abc-defg-hij", true), "https://meet.google.com/abc-defg-hij");
});

test("first come first served: the first parent books and gets the link; the next is told occupied and queued", async () => {
  const { db, bells, mails, who } = setup();
  const made = await X.createSlots(who("desk"), { dates: ["2026-12-14"], from: "14:00", to: "15:00", length: 30, link: "https://meet.google.com/abc-defg-hij", title: "Term 1 conferences" });
  assert.equal(made.made, 2);
  const again = await X.createSlots(who("desk"), { dates: ["2026-12-14"], from: "14:00", to: "15:00", length: 30, link: "https://meet.google.com/abc-defg-hij" });
  assert.equal(again.made, 0, "creating twice never doubles a slot");

  const slot = "cf_20261214_1400";
  const a = await X.book(who("p1"), { slotId: slot, studentId: "s1", topic: "Maths progress" });
  assert.equal(a.booked, true);
  assert.equal(a.link, "https://meet.google.com/abc-defg-hij");
  assert.equal(db.store.get("conferenceSlots/" + slot).bookedBy, "p1");
  assert.equal(db.store.get("conferenceBookings/" + slot).studentName, "Amani Wanjiku");
  const mail = mails.find((m) => m.to === "p1@example.com");
  assert.match(mail.subject, /Your conference is booked/);
  assert.match(mail.html, /meet\.google\.com\/abc-defg-hij/);
  assert.match(mail.att[0].content, /BEGIN:VEVENT[\s\S]*DTSTART:20261214T110000Z/);
  assert.ok(bells.some((b) => b.to === "desk" && b.type === "conference_booking"), "the desk is told");
  assert.equal(JSON.stringify(db.store.get("conferenceSlots/" + slot)).includes("Mary"), false, "no names on the slot every parent reads");

  const b = await X.book(who("p2"), { slotId: slot, studentId: "s2" });
  assert.deepEqual([b.booked, b.queued, b.reason, b.position], [false, true, "occupied", 1]);
  const c = await X.book(who("p3"), { slotId: slot, studentId: "s3" });
  assert.equal(c.position, 2);
  assert.equal(db.store.get("conferenceSlots/" + slot).queueCount, 2);
  await assert.rejects(X.book(who("p1"), { slotId: "cf_20261214_1430", studentId: "s1" }), /already have a conference booked about Amani/);
  await assert.rejects(X.book(who("p1"), { slotId: slot, studentId: "s2" }), /not linked/);
});

test("the slot comes free: the first in the queue gets it with an email and the link; the rest move up", async () => {
  const { db, mails, who } = setup();
  await X.createSlots(who("desk"), { dates: ["2026-12-14"], from: "14:00", to: "14:30", length: 30, link: "https://zoom.us/j/123" });
  const slot = "cf_20261214_1400";
  await X.book(who("p1"), { slotId: slot, studentId: "s1" });
  await X.book(who("p2"), { slotId: slot, studentId: "s2" });
  await X.book(who("p3"), { slotId: slot, studentId: "s3" });
  mails.length = 0;
  const r = await X.cancelBooking(who("p1"), { slotId: slot });
  assert.equal(r.passedOn, true);
  assert.equal(db.store.get("conferenceSlots/" + slot).bookedBy, "p2");
  assert.equal(db.store.get("conferenceBookings/" + slot).via, "queue");
  const m = mails.find((x) => x.to === "p2@example.com");
  assert.match(m.html, /next in the queue/);
  assert.match(m.html, /zoom\.us\/j\/123/);
  assert.equal(db.store.get("conferenceQueue/" + slot + "_p3").position, 1, "the next parent moves up");
  assert.equal(db.store.has("conferenceQueue/" + slot + "_p2"), false);
});

test("closed slots queue parents; when the desk opens it again the first in line gets it and is emailed", async () => {
  const { db, mails, who } = setup();
  await X.createSlots(who("desk"), { dates: ["2026-12-15"], from: "12:00", to: "12:20", length: 20, link: "https://teams.microsoft.com/l/x", status: "closed" });
  const slot = "cf_20261215_1200";
  const q = await X.book(who("p2"), { slotId: slot, studentId: "s2" });
  assert.deepEqual([q.queued, q.reason], [true, "closed"]);
  assert.equal(db.store.get("conferenceSlots/" + slot).bookedBy, null);
  const r = await X.setStatus(who("desk"), { slotIds: [slot], status: "open" });
  assert.equal(r.promoted, 1);
  assert.equal(db.store.get("conferenceSlots/" + slot).bookedBy, "p2");
  assert.ok(mails.some((x) => x.to === "p2@example.com" && /teams\.microsoft\.com/.test(x.html)));

  /* The desk frees it: the parent is told, and with nobody waiting the slot stays open and free. */
  mails.length = 0;
  const f = await X.release(who("desk"), { slotId: slot, reason: "The tutor is unwell." });
  assert.equal(f.freed, true);
  assert.ok(mails.some((x) => x.to === "p2@example.com" && /cancelled/.test(x.subject) && /unwell/.test(x.html)));
  assert.equal(db.store.get("conferenceSlots/" + slot).bookedBy, null);
  await assert.rejects(X.setStatus(who("p1"), { slotIds: [slot], status: "open" }), /Only the Studio Desk/);
});

test("a changed link reaches the booked parent; reminders go once, about an hour before", async () => {
  const { clock, mails, who } = setup();
  await X.createSlots(who("desk"), { dates: ["2026-12-07"], from: "11:00", to: "11:30", length: 30, link: "https://meet.google.com/old" });
  const slot = "cf_20261207_1100";
  await X.book(who("p1"), { slotId: slot, studentId: "s1" });
  mails.length = 0;
  const u = await X.updateSlot(who("desk"), { slotId: slot, link: "https://meet.google.com/new" });
  assert.equal(u.linkChanged, true);
  assert.ok(mails.some((m) => /New meeting link/.test(m.html) && /meet\.google\.com\/new/.test(m.html)));
  mails.length = 0;
  clock.now = Date.parse("2026-12-07T10:10:00+03:00");
  assert.equal(await X.remindDue(), 1);
  assert.match(mails[0].subject, /^Reminder/);
  assert.equal(await X.remindDue(), 0, "never twice");
});

test("conference emails never point at localhost and use icons, not emoji", () => {
  const m = templates.conferenceBooked({ name: "Mary Wanjiku", booking: { date: "2026-12-14", start: "14:00", end: "14:30", studentName: "Amani" }, when: "Monday", link: "https://meet.google.com/x", via: "book" });
  const c = templates.conferenceCancelled({ name: "Mary", booking: { date: "2026-12-14", start: "14:00" }, when: "Monday" });
  assert.doesNotMatch(m.html + c.html, /localhost|\p{Extended_Pictographic}/u);
});
