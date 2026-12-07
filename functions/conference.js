/* =========================================================
   Conference: parents book a meeting with the Studio Desk
   (Admin > Conference, Parent Portal > Conference)
   -----------------------------------------------------------
   The desk opens slots on chosen days and time spans, each with a meeting link. Parents see
   the slots and book first come, first served: a free slot is theirs at once and the link
   shows (copy, open, add to calendar). A slot that is taken or closed puts them in its queue
   instead ("occupied, you are queued"). When the slot is open and free again (the desk opens
   it, frees it, or the parent who held it cancels), the first parent in the queue gets it
   automatically: bell + email with the link, and the link shows in their portal.

   conferenceSlots/{slotId}      admins + parent accounts read; functions write
     date 'YYYY-MM-DD', start / end 'HH:MM' (Africa/Nairobi), startAt / endAt, title, host,
     notes, status 'open' | 'closed', bookedBy (parent uid | null), queueCount,
     createdAt / createdBy, updatedAt. No names on it: every parent can read it.
   conferenceLinks/{slotId}      { url }: admins, and the parent holding the slot
   conferenceBookings/{slotId}   the booking: admins and the booking parent read
     slotId, parentUid, parentName, parentEmail, parentPhone, studentId, studentName, topic,
     via 'book' | 'queue', date, start, end, title, host, startAt, endAt, bookedAt, remindedAt
   conferenceQueue/{slotId}_{parentUid}   a parent waiting for a slot: admins and that parent
     slotId, parentUid, parentName, studentId, studentName, topic, at, position, date, start, end, title

   Every write goes through the `conference` callable. Promotion runs in a transaction, so
   two parents can never hold one slot. Bells and emails go through bellOnce / sendEmail,
   so developer mode's freeze holds them (area "messages"). conferenceReminderSweep emails
   each booking about an hour before it starts, once.
========================================================= */
const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { onSchedule } = require("firebase-functions/v2/scheduler");
const admin = require("firebase-admin");
const W = require("./work-shared");
const { templates } = require("./email-templates");

const SLOTS = "conferenceSlots";
const LINKS = "conferenceLinks";
const BOOKINGS = "conferenceBookings";
const QUEUE = "conferenceQueue";
const MAX_CREATE = 300;
const MAX_QUEUES = 5;            /* queues one parent may wait in at once */
const REMIND_MS = 60 * 60 * 1000;
const AREA = "messages";

let env = null;
function E() {
  return env || { db: admin.firestore(), now: () => Date.now(), bell: W.bellOnce, send: W.sendEmail };
}
function _setEnv(e) { env = e; }
function db() { return E().db; }
function FV() { return admin.firestore.FieldValue; }
function ts(ms) { return admin.firestore.Timestamp.fromMillis(ms); }
function str(v, n) { return String(v == null ? "" : v).trim().slice(0, n || 200); }
function msOf(v) { const d = W.toDate(v); return d ? d.getTime() : 0; }

/* ---------------------------------------------------------
   Times: slots are Nairobi wall-clock times (UTC+3, no daylight saving)
--------------------------------------------------------- */
function okDate(v) { return /^\d{4}-\d{2}-\d{2}$/.test(String(v || "")) && !isNaN(Date.parse(v + "T00:00:00Z")); }
function okTime(v) { return /^([01]\d|2[0-3]):[0-5]\d$/.test(String(v || "")); }
function minutes(t) { const [h, m] = t.split(":").map(Number); return h * 60 + m; }
function hhmm(min) { return String(Math.floor(min / 60)).padStart(2, "0") + ":" + String(min % 60).padStart(2, "0"); }
function atMs(date, time) { return Date.parse(date + "T" + time + ":00+03:00"); }
function slotIdOf(date, start) { return "cf_" + date.replace(/-/g, "") + "_" + start.replace(":", ""); }
function niceWhen(slot) {
  const d = new Date(atMs(slot.date, slot.start));
  const day = d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: W.TIME_ZONE });
  return `${day}, ${slot.start} to ${slot.end} (Nairobi time)`;
}

/* Link check: a real web address only (https, or http for a local room). */
function cleanLink(v, required) {
  const s = str(v, 600);
  if (!s) { if (required) throw new HttpsError("invalid-argument", "Paste the meeting link for this slot (Zoom, Google Meet, Teams...)."); return ""; }
  let u;
  try { u = new URL(s); } catch (e) { throw new HttpsError("invalid-argument", "That meeting link is not a web address. Copy the full link, starting with https://"); }
  if (u.protocol !== "https:" && u.protocol !== "http:") throw new HttpsError("invalid-argument", "The meeting link must start with https://");
  return u.toString();
}

/* The slots a "create" makes: every chosen date, from..to cut into length-minute meetings
   with gap minutes between. Ids are the date and start time, so creating twice never doubles. */
function planSlots(input) {
  const dates = Array.from(new Set((Array.isArray(input.dates) ? input.dates : []).map((d) => str(d, 10)).filter(okDate))).sort();
  if (!dates.length) throw new HttpsError("invalid-argument", "Choose at least one day.");
  const from = str(input.from, 5), to = str(input.to, 5);
  if (!okTime(from) || !okTime(to)) throw new HttpsError("invalid-argument", "Choose the start and end of the time span.");
  const length = Math.round(Number(input.length));
  const gap = Math.max(0, Math.round(Number(input.gap) || 0));
  if (!isFinite(length) || length < 5 || length > 240) throw new HttpsError("invalid-argument", "Each meeting must be between 5 and 240 minutes.");
  if (gap > 120) throw new HttpsError("invalid-argument", "The break between meetings can be at most 120 minutes.");
  const a = minutes(from), b = minutes(to);
  if (b - a < length) throw new HttpsError("invalid-argument", `The time span must be at least one meeting long (${length} minutes).`);
  const out = [];
  dates.forEach((date) => {
    for (let t = a; t + length <= b; t += length + gap) {
      const start = hhmm(t), end = hhmm(t + length);
      out.push({ id: slotIdOf(date, start), date, start, end, startAt: atMs(date, start), endAt: atMs(date, end) });
    }
  });
  if (out.length > MAX_CREATE) throw new HttpsError("invalid-argument", `That makes ${out.length} slots. Make at most ${MAX_CREATE} at a time.`);
  return out;
}

/* ---------------------------------------------------------
   Who is calling
--------------------------------------------------------- */
async function whoIs(request) {
  if (!request.auth) throw new HttpsError("unauthenticated", "Please sign in.");
  const uid = request.auth.uid;
  const [a, p] = await Promise.all([db().collection("admins").doc(uid).get(), db().collection("parentAccounts").doc(uid).get()]);
  if (a.exists) return { uid, role: "admin", name: (a.data() || {}).name || "Studio Desk" };
  if (p.exists) { const d = p.data() || {}; return { uid, role: "parent", name: d.name || "Parent", email: d.email || "", phone: d.phone || "" }; }
  throw new HttpsError("permission-denied", "Conferences are for parents and the Studio Desk.");
}
function needAdmin(who) { if (who.role !== "admin") throw new HttpsError("permission-denied", "Only the Studio Desk can do this."); }
function needParent(who) { if (who.role !== "parent") throw new HttpsError("permission-denied", "Only parents book conferences."); }

async function childOf(who, studentId) {
  const sid = str(studentId, 128);
  if (!sid) throw new HttpsError("invalid-argument", "Which child is this conference about?");
  const link = await db().collection("parentStudentLinks").doc(who.uid + "_" + sid).get();
  if (!link.exists) throw new HttpsError("permission-denied", "That child is not linked to your account.");
  const st = await db().collection("students").doc(sid).get();
  return { id: sid, name: (st.exists && (st.data() || {}).name) || (link.data() || {}).studentName || "your child" };
}

function slotView(id, s) { return { slotId: id, date: s.date, start: s.start, end: s.end, title: s.title || "", host: s.host || "", startAt: s.startAt, endAt: s.endAt }; }

/* ---------------------------------------------------------
   Queue positions: 1, 2, 3... by the time each parent joined
--------------------------------------------------------- */
async function renumber(slotId) {
  const snap = await db().collection(QUEUE).where("slotId", "==", slotId).get();
  const rows = snap.docs.slice().sort((a, b) => msOf(a.data().at) - msOf(b.data().at) || a.id.localeCompare(b.id));
  const b = db().batch();
  rows.forEach((d, i) => { if (d.data().position !== i + 1) b.update(d.ref, { position: i + 1 }); });
  b.set(db().collection(SLOTS).doc(slotId), { queueCount: rows.length }, { merge: true });
  await b.commit();
  return rows.length;
}

/* ---------------------------------------------------------
   Promotion: an open, free, future slot goes to the first parent in its queue.
   Returns the booking made (or null). The transaction re-reads the slot, so a parent
   booking at the same moment and a promotion can never both win.
--------------------------------------------------------- */
async function promote(slotId) {
  const ref = db().collection(SLOTS).doc(slotId);
  const made = await db().runTransaction(async (tx) => {
    const s = await tx.get(ref);
    if (!s.exists) return null;
    const slot = s.data();
    if (slot.status !== "open" || slot.bookedBy || msOf(slot.startAt) <= E().now()) return null;
    const q = await tx.get(db().collection(QUEUE).where("slotId", "==", slotId));
    const first = q.docs.slice().sort((a, b) => msOf(a.data().at) - msOf(b.data().at) || a.id.localeCompare(b.id))[0];
    if (!first) return null;
    const w = first.data();
    const booking = {
      ...slotView(slotId, slot), parentUid: w.parentUid, parentName: w.parentName || "Parent", parentEmail: w.parentEmail || "", parentPhone: w.parentPhone || "",
      studentId: w.studentId || "", studentName: w.studentName || "", topic: w.topic || "", via: "queue", queuedAt: w.at || null
    };
    tx.update(ref, { bookedBy: w.parentUid, updatedAt: FV().serverTimestamp() });
    tx.set(db().collection(BOOKINGS).doc(slotId), { ...booking, bookedAt: FV().serverTimestamp(), remindedAt: null });
    tx.delete(first.ref);
    return { booking, slot };
  });
  await renumber(slotId);
  if (made) await tellBooked(made.booking, "queue");
  return made ? made.booking : null;
}

/* ---------------------------------------------------------
   Telling people (bell + email). Idempotent ids: a retry never rings twice.
--------------------------------------------------------- */
async function linkOf(slotId) {
  const l = await db().collection(LINKS).doc(slotId).get();
  return l.exists ? (l.data() || {}).url || "" : "";
}
async function parentEmail(uid, fallback) {
  if (fallback) return fallback;
  const p = await db().collection("parentAccounts").doc(uid).get();
  return p.exists ? (p.data() || {}).email || "" : "";
}
async function tellBooked(b, via) {
  const url = await linkOf(b.slotId);
  const stamp = W.stableId(b.slotId, b.parentUid, String(via), String(Math.floor(E().now() / 60000)));
  const email = await parentEmail(b.parentUid, b.parentEmail);
  try {
    await E().bell("conf_" + stamp, b.parentUid, "parent", {
      type: via === "queue" ? "conference_promoted" : "conference_booked",
      title: via === "queue" ? "Your conference slot is ready" : "Conference booked",
      message: `${niceWhen(b)}${b.studentName ? " about " + b.studentName : ""}. Open Conference to join with the meeting link.`,
      relatedEntity: "conference", relatedEntityId: b.slotId, emailSent: !!email, extra: { studentId: b.studentId || "" }
    });
  } catch (e) { console.warn("conference: bell failed", e.message || e); }
  if (email) {
    try {
      const m = templates.conferenceBooked({ name: b.parentName, booking: b, when: niceWhen(b), link: url, via });
      await E().send(email, m.subject, m.html, [{ filename: "Paisley conference.ics", content: icsOf(b, url), contentType: "text/calendar; charset=utf-8; method=PUBLISH" }], undefined, { area: AREA });
    } catch (e) { console.warn("conference: email failed", e.message || e); }
  }
  /* The desk sees every booking ring its bell. */
  try {
    const admins = await db().collection("admins").get();
    for (const a of admins.docs) {
      await E().bell("confa_" + W.stableId(stamp, a.id), a.id, "admin", {
        type: "conference_booking", title: via === "queue" ? "Conference slot passed to the queue" : "New conference booking",
        message: `${b.parentName || "A parent"}${b.studentName ? " (" + b.studentName + ")" : ""}: ${niceWhen(b)}.`,
        relatedEntity: "conference", relatedEntityId: b.slotId
      });
    }
  } catch (e) { console.warn("conference: desk bell failed", e.message || e); }
}
async function tellCancelled(b, reason) {
  const email = await parentEmail(b.parentUid, b.parentEmail);
  const stamp = W.stableId(b.slotId, b.parentUid, "cancel", String(Math.floor(E().now() / 60000)));
  try {
    await E().bell("confc_" + stamp, b.parentUid, "parent", {
      type: "conference_cancelled", title: "Conference cancelled by the Studio Desk",
      message: `${niceWhen(b)}.${reason ? " " + reason : ""} You can book another slot in Conference.`,
      relatedEntity: "conference", relatedEntityId: b.slotId, emailSent: !!email
    });
  } catch (e) { console.warn("conference: bell failed", e.message || e); }
  if (email) {
    const m = templates.conferenceCancelled({ name: b.parentName, booking: b, when: niceWhen(b), reason });
    try { await E().send(email, m.subject, m.html, undefined, undefined, { area: AREA }); } catch (e) { console.warn("conference: email failed", e.message || e); }
  }
}

/* A calendar invitation (.ics) for the booking. */
function icsOf(b, url) {
  const z = (ms) => new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const esc = (s) => String(s || "").replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
  const start = atMs(b.date, b.start), end = atMs(b.date, b.end);
  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Paisley Studio//Conference//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    "UID:" + b.slotId + "-" + b.parentUid + "@paisleystudio.online",
    "DTSTAMP:" + z(E().now()), "DTSTART:" + z(start), "DTEND:" + z(end),
    "SUMMARY:" + esc((b.title || "Parent conference") + " - Paisley Studio"),
    "DESCRIPTION:" + esc([b.studentName ? "About " + b.studentName : "", b.topic ? "Topic: " + b.topic : "", url ? "Join: " + url : ""].filter(Boolean).join("\n")),
    ...(url ? ["URL:" + url, "LOCATION:" + esc(url)] : []),
    "BEGIN:VALARM", "TRIGGER:-PT15M", "ACTION:DISPLAY", "DESCRIPTION:Paisley conference in 15 minutes", "END:VALARM",
    "END:VEVENT", "END:VCALENDAR"
  ];
  return lines.join("\r\n") + "\r\n";
}

/* ---------------------------------------------------------
   Parent actions
--------------------------------------------------------- */
async function upcomingBookings(uid) {
  const snap = await db().collection(BOOKINGS).where("parentUid", "==", uid).get();
  return snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((b) => msOf(b.endAt) > E().now());
}

/* Book a slot; if it is taken or closed, join its queue instead. */
async function book(who, input) {
  needParent(who);
  const slotId = str(input.slotId, 80);
  const child = await childOf(who, input.studentId);
  const topic = str(input.topic, 300);
  const ref = db().collection(SLOTS).doc(slotId);
  const pre = await ref.get();
  if (!pre.exists) throw new HttpsError("not-found", "That slot is no longer offered. Pick another time.");
  if (msOf(pre.data().startAt) <= E().now()) throw new HttpsError("failed-precondition", "That time has already started. Pick a later slot.");
  if (pre.data().bookedBy === who.uid) return { booked: true, already: true, slotId };
  const mine = await upcomingBookings(who.uid);
  if (mine.some((b) => b.studentId === child.id)) {
    throw new HttpsError("failed-precondition", `You already have a conference booked about ${child.name}. Cancel it first if you want a different time.`);
  }
  const person = { parentUid: who.uid, parentName: who.name, parentEmail: who.email || "", parentPhone: who.phone || "", studentId: child.id, studentName: child.name, topic };
  const res = await db().runTransaction(async (tx) => {
    const s = await tx.get(ref);
    if (!s.exists) throw new HttpsError("not-found", "That slot is no longer offered.");
    const slot = s.data();
    if (slot.status === "open" && !slot.bookedBy) {
      tx.update(ref, { bookedBy: who.uid, updatedAt: FV().serverTimestamp() });
      tx.set(db().collection(BOOKINGS).doc(slotId), { ...slotView(slotId, slot), ...person, via: "book", bookedAt: FV().serverTimestamp(), remindedAt: null });
      tx.delete(db().collection(QUEUE).doc(slotId + "_" + who.uid));
      return { booked: true, slot };
    }
    return { booked: false, slot, reason: slot.bookedBy ? "occupied" : "closed" };
  });
  if (res.booked) {
    await renumber(slotId);
    const b = { ...slotView(slotId, res.slot), ...person };
    await tellBooked(b, "book");
    return { booked: true, slotId, link: await linkOf(slotId) };
  }
  /* Taken or not open yet: wait in its queue. */
  const qRef = db().collection(QUEUE).doc(slotId + "_" + who.uid);
  const had = await qRef.get();
  if (!had.exists) {
    const waiting = await db().collection(QUEUE).where("parentUid", "==", who.uid).get();
    if (waiting.size >= MAX_QUEUES) throw new HttpsError("resource-exhausted", `You are already waiting for ${waiting.size} slots. Leave one of those queues first.`);
    await qRef.set({ slotId, ...person, ...slotView(slotId, res.slot), at: FV().serverTimestamp(), position: 0 });
  }
  const n = await renumber(slotId);
  const pos = (await qRef.get()).data().position || n;
  /* The slot may have opened in between: promotion settles it. */
  const got = await promote(slotId);
  if (got && got.parentUid === who.uid) return { booked: true, slotId, viaQueue: true, link: await linkOf(slotId) };
  return { booked: false, queued: true, reason: res.reason, position: pos, slotId };
}

async function cancelBooking(who, input) {
  needParent(who);
  const slotId = str(input.slotId, 80);
  const bRef = db().collection(BOOKINGS).doc(slotId);
  await db().runTransaction(async (tx) => {
    const b = await tx.get(bRef);
    if (!b.exists || b.data().parentUid !== who.uid) throw new HttpsError("not-found", "You have no booking in that slot.");
    tx.delete(bRef);
    tx.update(db().collection(SLOTS).doc(slotId), { bookedBy: null, updatedAt: FV().serverTimestamp() });
  });
  const next = await promote(slotId);
  return { ok: true, passedOn: !!next };
}

async function leaveQueue(who, input) {
  needParent(who);
  const slotId = str(input.slotId, 80);
  await db().collection(QUEUE).doc(slotId + "_" + who.uid).delete();
  await renumber(slotId);
  return { ok: true };
}

/* ---------------------------------------------------------
   Desk actions
--------------------------------------------------------- */
async function createSlots(who, input) {
  needAdmin(who);
  const plan = planSlots(input);
  const link = cleanLink(input.link, true);
  const title = str(input.title, 120) || "Parent conference";
  const host = str(input.host, 120);
  const notes = str(input.notes, 600);
  const status = input.status === "closed" ? "closed" : "open";
  const now = E().now();
  const fresh = plan.filter((p) => p.startAt > now);
  if (!fresh.length) throw new HttpsError("invalid-argument", "Those times are all in the past. Choose later days.");
  let made = 0, skipped = 0;
  for (let i = 0; i < fresh.length; i += 200) {
    const part = fresh.slice(i, i + 200);
    const have = await Promise.all(part.map((p) => db().collection(SLOTS).doc(p.id).get()));
    const b = db().batch();
    part.forEach((p, j) => {
      if (have[j].exists) { skipped++; return; }
      made++;
      b.set(db().collection(SLOTS).doc(p.id), {
        date: p.date, start: p.start, end: p.end, startAt: ts(p.startAt), endAt: ts(p.endAt), title, host, notes, status,
        bookedBy: null, queueCount: 0, createdAt: FV().serverTimestamp(), createdBy: who.uid, updatedAt: FV().serverTimestamp()
      });
      b.set(db().collection(LINKS).doc(p.id), { url: link });
    });
    await b.commit();
  }
  return { made, skipped, past: plan.length - fresh.length };
}

async function updateSlot(who, input) {
  needAdmin(who);
  const slotId = str(input.slotId, 80);
  const ref = db().collection(SLOTS).doc(slotId);
  const s = await ref.get();
  if (!s.exists) throw new HttpsError("not-found", "That slot no longer exists.");
  const patch = { updatedAt: FV().serverTimestamp() };
  ["title", "host", "notes"].forEach((k) => { if (input[k] !== undefined) patch[k] = str(input[k], k === "notes" ? 600 : 120); });
  await ref.update(patch);
  let linkChanged = false;
  if (input.link !== undefined) {
    const url = cleanLink(input.link, true);
    linkChanged = url !== (await linkOf(slotId));
    await db().collection(LINKS).doc(slotId).set({ url });
  }
  if (linkChanged && s.data().bookedBy) {
    const b = await db().collection(BOOKINGS).doc(slotId).get();
    if (b.exists) await tellBooked({ ...b.data(), slotId }, "link");
  }
  return { ok: true, linkChanged };
}

/* Open (allow entry) or close slots. Opening hands a free slot to its queue. */
async function setStatus(who, input) {
  needAdmin(who);
  const ids = (Array.isArray(input.slotIds) ? input.slotIds : [input.slotId]).map((x) => str(x, 80)).filter(Boolean).slice(0, MAX_CREATE);
  const status = input.status === "closed" ? "closed" : "open";
  let promoted = 0;
  for (const id of ids) {
    const ref = db().collection(SLOTS).doc(id);
    const s = await ref.get();
    if (!s.exists) continue;
    if (s.data().status !== status) await ref.update({ status, updatedAt: FV().serverTimestamp() });
    if (status === "open" && await promote(id)) promoted++;
  }
  return { ok: true, slots: ids.length, promoted };
}

/* Free a booked slot (the parent cannot come, or it was a mistake): the parent is told,
   then the slot passes to the queue if it is open. */
async function release(who, input) {
  needAdmin(who);
  const slotId = str(input.slotId, 80);
  const reason = str(input.reason, 300);
  const bRef = db().collection(BOOKINGS).doc(slotId);
  const was = await db().runTransaction(async (tx) => {
    const b = await tx.get(bRef);
    if (!b.exists) return null;
    tx.delete(bRef);
    tx.update(db().collection(SLOTS).doc(slotId), { bookedBy: null, updatedAt: FV().serverTimestamp() });
    return b.data();
  });
  if (was && input.notify !== false) await tellCancelled({ ...was, slotId }, reason);
  const next = await promote(slotId);
  return { ok: true, freed: !!was, passedTo: next ? next.parentName : null };
}

/* Delete slots: their booked parents and queues are told. */
async function removeSlots(who, input) {
  needAdmin(who);
  const ids = (Array.isArray(input.slotIds) ? input.slotIds : [input.slotId]).map((x) => str(x, 80)).filter(Boolean).slice(0, MAX_CREATE);
  const reason = str(input.reason, 300);
  let n = 0;
  for (const id of ids) {
    const [b, q] = await Promise.all([db().collection(BOOKINGS).doc(id).get(), db().collection(QUEUE).where("slotId", "==", id).get()]);
    const future = b.exists && msOf(b.data().startAt) > E().now();
    if (future) await tellCancelled({ ...b.data(), slotId: id }, reason);
    const batch = db().batch();
    if (b.exists) batch.delete(b.ref);
    q.docs.forEach((d) => batch.delete(d.ref));
    batch.delete(db().collection(LINKS).doc(id));
    batch.delete(db().collection(SLOTS).doc(id));
    await batch.commit();
    n++;
  }
  return { ok: true, removed: n };
}

/* ---------------------------------------------------------
   Reminder about an hour before
--------------------------------------------------------- */
async function remindDue() {
  const now = E().now();
  const snap = await db().collection(BOOKINGS).where("startAt", ">", ts(now)).where("startAt", "<=", ts(now + REMIND_MS)).get();
  let n = 0;
  for (const d of snap.docs) {
    const b = { ...d.data(), slotId: d.id };
    if (b.remindedAt) continue;
    const claimed = await db().runTransaction(async (tx) => {
      const cur = await tx.get(d.ref);
      if (!cur.exists || cur.data().remindedAt) return false;
      tx.update(d.ref, { remindedAt: FV().serverTimestamp() });
      return true;
    });
    if (!claimed) continue;
    const url = await linkOf(d.id);
    const email = await parentEmail(b.parentUid, b.parentEmail);
    try {
      await E().bell("confr_" + W.stableId(d.id, b.parentUid, String(msOf(b.startAt))), b.parentUid, "parent", {
        type: "conference_reminder", title: `Your conference starts at ${b.start}`,
        message: `${niceWhen(b)}. Open Conference to join with one tap.`, relatedEntity: "conference", relatedEntityId: d.id, emailSent: !!email
      });
      if (email) {
        const m = templates.conferenceBooked({ name: b.parentName, booking: b, when: niceWhen(b), link: url, via: "reminder" });
        await E().send(email, m.subject, m.html, undefined, undefined, { area: AREA });
      }
      n++;
    } catch (e) { console.warn("conference: reminder failed", d.id, e.message || e); }
  }
  return n;
}

/* ---------------------------------------------------------
   Exported functions
--------------------------------------------------------- */
exports.conference = onCall(
  { cors: true, region: W.LOCATION, secrets: W.SMTP_SECRETS, timeoutSeconds: 300 },
  async (request) => {
    const who = await whoIs(request);
    const d = request.data || {};
    switch (d.action) {
      case "book": return book(who, d);
      case "cancel": return cancelBooking(who, d);
      case "leaveQueue": return leaveQueue(who, d);
      case "create": return createSlots(who, d);
      case "update": return updateSlot(who, d);
      case "setStatus": return setStatus(who, d);
      case "release": return release(who, d);
      case "remove": return removeSlots(who, d);
      case "preview": needAdmin(who); return { slots: planSlots(d).filter((p) => p.startAt > E().now()).length };
      default: throw new HttpsError("invalid-argument", "Unknown conference action.");
    }
  }
);

exports.conferenceReminderSweep = onSchedule(
  { schedule: "every 10 minutes", timeZone: W.TIME_ZONE, region: W.LOCATION, secrets: W.SMTP_SECRETS, timeoutSeconds: 300 },
  async () => { const n = await remindDue(); if (n) console.log("conference reminders", n); }
);

exports._internals = { planSlots, cleanLink, slotIdOf, atMs, niceWhen, icsOf, book, cancelBooking, leaveQueue, createSlots, updateSlot, setStatus, release, removeSlots, promote, remindDue, renumber, _setEnv };
