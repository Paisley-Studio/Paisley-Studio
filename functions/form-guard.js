/* =========================================================
   The door for every public form
   -----------------------------------------------------------
   sendPublicForm   public callable. Contact, enrolment, tutor application and
                    newsletter forms. Nothing else may create those records:
                    firestore.rules refuses a direct write.
   formSpamAdmin    admins only: find junk already saved, mark as spam and
                    block the sender, put a good one back, empty the list.

   Each form gets points for looking like a robot (score below):
     5 or more        refused, nothing saved but a count
     2 or more        held in formSpam for 30 days, where the desk can read it
                      and put it back (3 or more for enrolments and tutors)
     less             saved as normal
   A refused person is told so and given the email address, so a real family
   is never told "sent" when it was not.

     formSpam/{id}     held forms, admins read
     formGuard/{id}    counts per connection and sender, blocked senders,
                       how many were refused; server only
   Deploy: functions, then hosting, then rules.
========================================================= */
const { onCall, HttpsError } = require("firebase-functions/v2/https");
const admin = require("firebase-admin");
const crypto = require("crypto");
const dns = require("dns").promises;

const LOCATION = "us-central1", DAY = 86400000, KEEP = 30 * DAY;
const PER_CONNECTION = 20, PER_SENDER = 5, PER_HOUR = 60, REFUSE = 5;
const DESK = "info@paisleystudio.online";

let env = null;
const E = () => env || { db: admin.firestore(), now: () => Date.now(), domain: realDomain };
const TS = (ms) => admin.firestore.Timestamp.fromMillis(ms);
const sha = (s) => crypto.createHash("sha256").update(s).digest("hex").slice(0, 32);
const text = (v, n) => String(v == null ? "" : typeof v === "object" ? "" : v).replace(/\r/g, "").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "").trim().slice(0, n);
const line = (v, n) => text(v, n * 2).replace(/\s+/g, " ").slice(0, n);
const bad = (m, field) => new HttpsError("invalid-argument", m, field ? { field } : undefined);

/* What each form may contain. [longest, must be filled]; 0 means a list of short choices. */
const FORMS = {
  message: { to: "messages", hold: 2, names: ["name"], words: ["subject", "message"],
    fields: { name: [80, 1], email: [160, 1], subject: [160, 1], message: [4000, 1] } },
  enrolment: { to: "enrolments", hold: 3, names: ["studentName", "parentName"], words: ["currentSchool", "additionalInfo"],
    fields: { studentName: [100, 1], dob: [40, 1], currentSchool: [160], previousQual: [400], parentName: [100, 1], relationship: [60, 1], email: [160, 1], phone: [40, 1], keyStage: [80, 1], yearGroup: [60, 1], learningModel: [120, 1], subjects: [0], additionalInfo: [3000] } },
  tutor: { to: "tutors", hold: 3, names: ["fullName"], words: ["qualifications", "bio"],
    fields: { fullName: [100, 1], email: [160, 1], phone: [40, 1], location: [160], experience: [1000], qualifications: [2000], bio: [4000], onlineTeachingExperience: [200], britishCurriculumExperience: [200], classPresentation: [200], startDate: [60], availabilityKS4: [200], availabilityKS23: [200], acceptCompensation: [200], primarySubject: [120], keyStages: [0], subjects: [0] } },
  newsletter: { to: "newsletter", hold: 2, names: [], words: [], fields: { email: [160, 1], source: [80] } }
};
const LONG = ["message", "additionalInfo", "qualifications", "bio", "experience", "previousQual"];

function clean(kind, d) {
  const F = FORMS[kind].fields, out = {};
  for (const k of Object.keys(F)) {
    const [max, need] = F[k];
    out[k] = max === 0 ? (Array.isArray(d[k]) ? d[k] : []).slice(0, 40).map((x) => line(x, 80)).filter(Boolean) : LONG.includes(k) ? text(d[k], max) : line(d[k], max);
    if (need && !out[k]) throw bad("Please fill in every required field.", k);
  }
  if (!/^[^\s@<>,;:"'()]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/i.test(out.email)) throw bad("Please check your email address. It does not look right.", "email");
  if ("phone" in F && out.phone.replace(/\D/g, "").length < 8) throw bad("Please check your phone number.", "phone");
  return out;
}

/* One person, however they dress the address: Gmail ignores dots and anything after a plus. */
function sender(email) {
  let [a, b] = String(email || "").toLowerCase().split("@");
  a = a.split("+")[0];
  if (b === "googlemail.com") b = "gmail.com";
  if (b === "gmail.com") a = a.replace(/\./g, "");
  return a + "@" + b;
}

/* ---------- what a robot's typing looks like ---------- */
const LINK = /(?:https?:\/\/|www\.)\S+|\b[\w-]+\.(?:ru|xyz|top|click|shop|site|online|icu|biz)\b(?!\S*@)/gi;
const plain = (s) => String(s || "").replace(/\S+@\S+/g, " ").replace(LINK, " ");
const tokens = (s) => plain(s).split(/[^\p{L}'’]+/u).filter(Boolean);
/* MJevddikRgUryRuQFVoWWK: capitals scattered inside a word. PaisleyStudioOnline and McDonald are not. */
const scrambled = (w) => w.length >= 8 && (w.match(/[a-z][A-Z]/g) || []).length >= 3 && (/[A-Z][a-z][A-Z]/.test(w) || /[a-z][A-Z]{2,}/.test(w));
/* Five consonants in a row. Real words have them too (Knightsbridge), so this is only ever a hint. */
const clotted = (w) => /[bcdfghjklmnpqrstvwxz]{5,}/i.test(w) && w !== w.toUpperCase();
const SELLING = /\b(seo|backlinks?|guest post|casino|betting tips|crypto|bitcoin|forex|viagra|cialis|loan offer|rank(ing)? (on|in) google|first page of google|web ?site traffic|buy followers|onlyfans|escorts?)\b/gi;
const THROWAWAY = /^(mailinator|guerrillamail|10minutemail|temp-?mail|tempmail|yopmail|trashmail|sharklasers|getnada|dispostable|maildrop|throwawaymail|fakeinbox|moakt|mintemail|mohmal)\./i;

function score(kind, f, seen) {
  const K = FORMS[kind], why = []; let points = 0;
  const add = (n, w) => { if (!n) return; points += n; if (!why.includes(w)) why.push(w); };
  seen = seen || {};
  if (seen.trap) add(3, "Filled in a box people cannot see");
  if (seen.quick) add(2, "Filled in faster than a person can type");
  if (seen.blocked) add(REFUSE, "You blocked this sender");
  if (seen.flood) add(3, "Too many forms arrived in one hour");

  const names = K.names.map((k) => f[k] || ""), words = K.words.map((k) => f[k] || "");
  for (const s of names.concat(words)) if (tokens(s).some(scrambled)) add(3, "Random letters");
  const odd = names.concat(words[0] || "").join(" "); add(Math.min(2, tokens(odd).filter(clotted).length), "A name or subject that cannot be read");
  if (names.some((s) => s && !/\p{L}/u.test(s))) add(3, "A name without letters");
  if (names.some((s) => s.search(LINK) >= 0) || (kind === "message" && (f.subject || "").search(LINK) >= 0)) add(3, "A link where a name or subject belongs");
  if (kind === "message") {
    if (!/\p{L}/u.test(f.message)) add(2, "A message with no words");
    else if (!/\s/.test(f.message) && f.message.length > 14) add(1, "A message of one long word");
    if (f.subject === f.message || f.name === f.message) add(1, "The same words in every box");
  }
  const all = words.join(" "), links = (all.match(LINK) || []).length;
  if (/\[url|<a\s|<\/?script/i.test(all)) add(3, "Hidden links or code");
  if (links) add(links > 2 ? 3 : 1, "Links");
  const sells = new Set((all.match(SELLING) || []).map((x) => x.toLowerCase())).size; if (sells) add(Math.min(3, sells + 1), "Selling something");
  const [local, domain] = String(f.email || "").split("@");
  if (/^(gmail|googlemail)\.com$/i.test(domain || "") && (local.match(/\./g) || []).length >= 3) add(1, "An email address padded with dots");
  if (THROWAWAY.test(domain || "")) add(2, "A throwaway email address");
  return { points, why };
}

/* Can this address receive mail at all? Only a clear "no such domain" counts; a slow answer does not. */
const known = new Map();
async function realDomain(domain) {
  domain = domain.toLowerCase();
  if (known.has(domain)) return known.get(domain);
  const none = (e) => ["ENOTFOUND", "ENODATA"].includes(e.code);
  const look = (async () => {
    try { const mx = await dns.resolveMx(domain); return mx.some((m) => m.exchange); }
    catch (e) { if (!none(e)) return true; }
    try { return (await dns.resolve4(domain)).length > 0; } catch (e) { return !none(e); }
  })();
  let timer; const ok = await Promise.race([look, new Promise((r) => { timer = setTimeout(() => r(null), 2500); })]); clearTimeout(timer);
  if (ok !== null) { if (known.size > 500) known.clear(); known.set(domain, ok); }
  return ok !== false;
}

/* The connection's own address: Google adds it last, anything before it was typed by the caller. */
function ipOf(req) {
  const list = String((req && req.headers && req.headers["x-forwarded-for"]) || "").split(",").map((s) => s.trim()).filter(Boolean);
  return list.pop() || (req && req.ip) || "unknown";
}

const guardDoc = (key) => E().db.collection("formGuard").doc(key);
async function refused() {
  const ref = guardDoc("refused");
  await E().db.runTransaction(async (t) => { const s = await t.get(ref); t.set(ref, { n: (s.exists ? s.data().n : 0) + 1, at: TS(E().now()) }); }).catch((e) => console.warn("form guard count", e.message));
}
const sorry = () => new HttpsError("failed-precondition", "We could not accept this. If you are a real person, please email " + DESK + " and we will help you.");

async function send(d, ip) {
  d = d || {};
  const kind = String(d.kind || "");
  if (!Object.prototype.hasOwnProperty.call(FORMS, kind)) throw bad("Unknown form.");
  const K = FORMS[kind], f = clean(kind, d.fields && typeof d.fields === "object" ? d.fields : {}), { db, now } = { db: E().db, now: E().now() };
  const who = sender(f.email), today = Math.floor(now / DAY), ms = Number(d.ms);
  const seen = { trap: !!d.website, quick: kind !== "newsletter" && !(ms >= 3000), blocked: (await guardDoc("block-" + sha(who)).get()).exists };
  if (score(kind, f, seen).points >= REFUSE) { await refused(); throw sorry(); }
  if (!await E().domain(f.email.split("@")[1])) throw bad("That email address does not exist. Please check the spelling.", "email");

  /* The same form again on the same day is the same form: say yes, save nothing. */
  const id = sha([kind, kind === "newsletter" ? "" : today, who, kind === "newsletter" ? "" : JSON.stringify({ ...f, email: "" })].join("|"));
  const good = db.collection(K.to).doc(id), held = db.collection("formSpam").doc(id);
  const limits = [["ip|" + kind + "|" + today + "|" + ip, PER_CONNECTION], ["who|" + kind + "|" + today + "|" + who, PER_SENDER]].map(([k, max]) => ({ ref: guardDoc("n-" + sha(k)), max }));
  const hour = guardDoc("n-" + sha("hour|" + kind + "|" + Math.floor(now / 3600000)));
  return db.runTransaction(async (t) => {
    const a = await t.get(good), b = await t.get(held), h = await t.get(hour), l = [];
    for (const x of limits) l.push(await t.get(x.ref));
    if (a.exists || b.exists) return { ok: true, again: true };
    const n = l.map((s) => (s.exists ? s.data().n : 0)), perHour = h.exists ? h.data().n : 0;
    if (n.some((v, i) => v >= limits[i].max)) throw new HttpsError("resource-exhausted", "Too many forms came from here today. Please email " + DESK + ".");
    const s = score(kind, f, { ...seen, flood: perHour >= PER_HOUR }), until = TS(now + 2 * DAY);
    limits.forEach((x, i) => t.set(x.ref, { n: n[i] + 1, until }));
    t.set(hour, { n: perHour + 1, until });
    const row = { ...f, status: kind === "newsletter" ? "Active" : "New", createdAt: TS(now) };
    if (s.points >= K.hold) { t.set(held, { kind, data: row, why: s.why, points: s.points, createdAt: TS(now), until: TS(now + KEEP) }); return { ok: true, held: true }; }
    t.set(good, row);
    return { ok: true };
  });
}

/* ---------- the desk ---------- */
const PLACE = Object.fromEntries(Object.entries(FORMS).map(([k, v]) => [v.to, k]));
async function tidy() {
  const db = E().db, old = TS(E().now());
  for (const c of ["formSpam", "formGuard"]) {
    const q = await db.collection(c).where("until", "<=", old).limit(300).get();
    for (const x of q.docs) await x.ref.delete();
  }
}
async function toSpam(ref, kind, why) {
  const db = E().db, now = E().now();
  await db.runTransaction(async (t) => {
    const s = await t.get(ref); if (!s.exists) return;
    const d = s.data();
    t.set(db.collection("formSpam").doc(ref.id), { kind, data: d, why, points: 0, createdAt: d.createdAt || TS(now), until: TS(now + KEEP) });
    t.delete(ref);
  });
}
/* Junk saved before this door existed. Only clear cases, and copies after the first. */
async function findJunk() {
  const db = E().db, out = [];
  for (const [kind, K] of Object.entries(FORMS)) {
    if (kind === "newsletter") continue;
    const first = new Set(), ms = (x) => (x.createdAt && x.createdAt.toMillis ? x.createdAt.toMillis() : 0);
    const docs = (await db.collection(K.to).limit(2000).get()).docs.map((x) => ({ ref: x.ref, d: x.data() })).sort((a, b) => ms(a.d) - ms(b.d));
    for (const { ref, d } of docs) {
      const f = {}; for (const k of Object.keys(K.fields)) f[k] = Array.isArray(d[k]) ? d[k] : text(d[k] === undefined ? d[k[0].toUpperCase() + k.slice(1)] : d[k], 4000);
      const key = sha(sender(f.email) + JSON.stringify({ ...f, email: "" })), copy = first.has(key); first.add(key);
      if ((d.status || "New") !== "New") continue;
      const s = score(kind, f);
      if (s.points >= 3) out.push({ ref, kind, why: s.why });
      else if (copy && f.email) out.push({ ref, kind, why: ["Sent more than once"] });
    }
  }
  return out;
}
async function desk(d) {
  d = d || {};
  const db = E().db, id = String(d.id || "");
  const need = () => { if (!/^[\w-]{1,128}$/.test(id)) throw bad("Choose one first."); };
  switch (d.action) {
    case "find": return { n: (await findJunk()).length };
    case "sweep": { const L = (await findJunk()).slice(0, 400); for (let i = 0; i < L.length; i += 20) await Promise.all(L.slice(i, i + 20).map((x) => toSpam(x.ref, x.kind, x.why))); return { n: L.length }; }
    case "spam": {
      need(); const kind = PLACE[d.place]; if (!kind) throw bad("Unknown list.");
      const ref = db.collection(d.place).doc(id), s = await ref.get(); if (!s.exists) throw new HttpsError("not-found", "That is no longer here.");
      const mail = s.data().email || s.data().Email;
      await toSpam(ref, kind, ["You marked this as spam"]);
      if (d.block === true && mail) await guardDoc("block-" + sha(sender(mail))).set({ email: sender(mail), at: TS(E().now()) });
      return { ok: true };
    }
    case "good": {
      need(); const ref = db.collection("formSpam").doc(id), s = await ref.get(); if (!s.exists) throw new HttpsError("not-found", "That is no longer here.");
      const x = s.data(), to = FORMS[x.kind].to, mail = x.data.email || x.data.Email;
      await db.runTransaction(async (t) => { const cur = await t.get(ref); if (!cur.exists) return; t.set(db.collection(to).doc(id), x.data); t.delete(ref); });
      if (mail) await guardDoc("block-" + sha(sender(mail))).delete();
      return { place: to };
    }
    case "empty": {
      const q = await db.collection("formSpam").limit(400).get();
      for (let i = 0; i < q.docs.length; i += 20) await Promise.all(q.docs.slice(i, i + 20).map((x) => x.ref.delete()));
      return { n: q.docs.length };
    }
    case "count": { await tidy(); const s = await guardDoc("refused").get(); return { refused: s.exists ? s.data().n : 0 }; }
    default: throw bad("Unknown action.");
  }
}

const safe = (name, fn) => async (r) => {
  try { return await fn(r); } catch (e) { if (e instanceof HttpsError) throw e; console.error(name, e); throw new HttpsError("internal", "That did not work. Please try again."); }
};
exports.sendPublicForm = onCall({ cors: true, region: LOCATION, timeoutSeconds: 30, memory: "256MiB", maxInstances: 5, concurrency: 20 }, safe("sendPublicForm", (r) => send(r.data, ipOf(r.rawRequest))));
exports.formSpamAdmin = onCall({ cors: true, region: LOCATION, timeoutSeconds: 120, memory: "256MiB" }, safe("formSpamAdmin", async (r) => {
  if (!r.auth) throw new HttpsError("unauthenticated", "You must be signed in.");
  if (!(await E().db.collection("admins").doc(r.auth.uid).get()).exists) throw new HttpsError("permission-denied", "Admins only.");
  return desk(r.data);
}));
exports._internals = { _setEnv: (e) => { env = e; }, send, desk, score, sender, ipOf, realDomain };
