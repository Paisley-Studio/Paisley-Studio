/* =========================================================
   Partner schools: the parts with no Firebase in them
   -----------------------------------------------------------
   Signing (the same scheme lives in each school's own system),
   file and HTML preparation, what a school still needs, what to
   send next, and what needs the Studio Desk's attention.
   Tested by functions/test/schools.test.js.
========================================================= */
const crypto = require("crypto");

const TO_SCHOOL = "paisley>school", TO_PAISLEY = "school>paisley";
const WINDOW_MS = 5 * 60 * 1000;
const MAX_FILE = 20 * 1024 * 1024;       /* what a school's portal can open */
const DAY = 86400000;
const CONTENT_KINDS = ["lesson", "homework", "exam", "resource"];
const TEACHER_ONLY = /mark(ing)?\s*scheme|worked\s*solution|answer|examiner/i;

const sha = (s) => crypto.createHash("sha256").update(s).digest("hex");
const idSafe = (s) => String(s || "").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 80);

/* ---------- signing ---------- */
function signature(secret, dir, schoolId, ts, nonce, rawBody) {
  return crypto.createHmac("sha256", String(secret)).update([dir, schoolId, ts, nonce, sha(rawBody)].join("\n")).digest("hex");
}
function signedHeaders(secret, dir, schoolId, rawBody, now) {
  const ts = String(now), nonce = crypto.randomBytes(12).toString("hex");
  return {
    "content-type": "application/json",
    "x-paisley-school": schoolId, "x-paisley-timestamp": ts, "x-paisley-nonce": nonce,
    "x-paisley-signature": signature(secret, dir, schoolId, ts, nonce, rawBody)
  };
}
function verifySigned(secret, dir, headers, rawBody, now) {
  const h = (k) => String((headers || {})[k] || "");
  const ts = h("x-paisley-timestamp"), nonce = h("x-paisley-nonce"), sig = h("x-paisley-signature");
  if (!secret || !/^\d{10,16}$/.test(ts) || !/^[a-f0-9]{16,64}$/.test(nonce) || !/^[a-f0-9]{64}$/.test(sig)) return false;
  if (Math.abs(now - Number(ts)) > WINDOW_MS) return false;
  const want = Buffer.from(signature(secret, dir, h("x-paisley-school"), ts, nonce, rawBody), "hex");
  return crypto.timingSafeEqual(want, Buffer.from(sig, "hex"));
}

/* The code a school's administrator pastes into their own system, once. */
function connectionCode(o) {
  return "PZ1." + Buffer.from(JSON.stringify({ s: o.schoolId, g: o.gateway, k: o.secret })).toString("base64url");
}

/* ---------- how long a token lasts ----------
   A term is {n, unit} added to a moment (calendar months and years, Nairobi days) or {untilMs}. */
const NAIROBI = 3 * 3600000, MAX_TERM = 25 * 366 * DAY;
function termEnd(fromMs, t, now) {
  t = t || {};
  let end = 0;
  if (t.untilMs) end = Number(t.untilMs);
  else {
    const n = Number(t.n);
    if (!Number.isInteger(n) || n < 1 || n > 1000) return 0;
    if (t.unit === "day" || t.unit === "week") end = fromMs + n * (t.unit === "week" ? 7 : 1) * DAY;
    else if (t.unit === "month" || t.unit === "year") {
      const d = new Date(fromMs + NAIROBI), day = d.getUTCDate();
      d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + n * (t.unit === "year" ? 12 : 1));
      d.setUTCDate(Math.min(day, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()));
      end = d.getTime() - NAIROBI;
    }
  }
  return Number.isFinite(end) && end > now && end <= now + MAX_TERM ? Math.floor(end) : 0;
}
const termLabel = (t) => (t.untilMs ? "Set date" : t.n + " " + t.unit + (Number(t.n) === 1 ? "" : "s"));
/* open: no end date (made before tokens had one); soon: ends within 30 days */
function tokenState(school, now) {
  const e = Number(school.tokenExpiresMs) || 0;
  return !e ? "open" : e <= now ? "expired" : e - now <= 30 * DAY ? "soon" : "active";
}
/* What the school is told: suspended by the desk, expired, or active. */
const access = (school, now) => (school.status === "suspended" ? "suspended" : tokenState(school, now) === "expired" ? "expired" : "active");
const dayText = (t) => new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Nairobi" });

/* Schools run on Firebase: only a Cloud Functions address may ever receive content. */
function receiveUrlOk(raw) {
  let u;
  try { u = new URL(String(raw || "")); } catch (e) { return false; }
  return u.protocol === "https:" && !u.username && !u.password && !u.port && !u.search && !u.hash &&
    /^[a-z0-9-]+(\.[a-z0-9-]+)*\.(cloudfunctions\.net|a\.run\.app)$/.test(u.hostname) && /^\/[\w\-/]*$/.test(u.pathname);
}

/* ---------- keys: where a piece of content lives ---------- */
const PATHS = [
  ["lesson", /^classrooms\/[^/]+\/topics\/[^/]+\/lessons\/[^/]+$/],
  ["homework", /^classrooms\/[^/]+\/topics\/[^/]+\/assignments\/[^/]+$/],
  ["exam", /^classrooms\/[^/]+\/topics\/[^/]+\/exams\/[^/]+$/],
  ["exam", /^classrooms\/[^/]+\/exams\/[^/]+$/],
  ["resource", /^classroomResources\/[^/]+$/]
];
function parseKey(key) {
  const i = String(key || "").indexOf(":");
  const kind = String(key || "").slice(0, i), path = String(key || "").slice(i + 1);
  if (i < 1 || path.indexOf("..") !== -1 || path.length > 400) return null;
  if (!PATHS.some(([k, re]) => k === kind && re.test(path))) return null;
  const p = path.split("/");
  return { kind, path, cid: p[0] === "classrooms" ? p[1] : "", tid: p[2] === "topics" ? p[3] : "", id: p[p.length - 1] };
}
const pubId = (schoolId, key) => sha(schoolId + "|" + key).slice(0, 28);

/* ---------- a stored item, in one shape whatever its kind ---------- */
const ms = (t) => (!t ? 0 : typeof t.toMillis === "function" ? t.toMillis() : t instanceof Date ? t.getTime() : (new Date(t).getTime() || 0));

function pathOf(f) {
  if (f.storagePath || f.path) return f.storagePath || f.path;
  const m = /^https:\/\/firebasestorage\.googleapis\.com\/v0\/b\/[^/]+\/o\/([^?]+)/.exec(String(f.url || ""));
  try { return m ? decodeURIComponent(m[1]) : ""; } catch (e) { return ""; }
}
function filesOf(kind, d) {
  let raw = [];
  if (kind === "exam") raw = Array.isArray(d.papers) && d.papers.length ? d.papers : (d.examPdfUrl ? [{ url: d.examPdfUrl, name: d.examPdfName, path: d.examPdfPath }] : []);
  else if (kind === "resource") raw = d.files || [];
  else {
    raw = (d.attachments || []).filter((a) => a && a.kind !== "link");
    if (!raw.length && d.attachedPdfUrl) raw = [{ url: d.attachedPdfUrl, name: d.attachedPdfName, storagePath: d.attachedPdfPath }];
  }
  return raw.filter(Boolean).map((f) => ({ path: pathOf(f), name: String(f.name || "File").slice(0, 160), size: Number(f.size) || 0, type: String(f.type || "").slice(0, 100) })).filter((f) => f.path);
}
function linksOf(d) {
  const all = (d.links || []).concat((d.attachments || []).filter((a) => a && a.kind === "link").map((a) => ({ label: a.name, url: a.url })));
  return all.filter((l) => l && /^https?:\/\//i.test(l.url || "")).slice(0, 20).map((l) => ({ label: String(l.label || "").slice(0, 120), url: String(l.url).slice(0, 1000) }));
}

/* Pictures typed into a lesson live in Paisley's storage: they travel as files, and the text keeps a marker. */
function liftImages(html, files) {
  const out = files.slice();
  const text = String(html || "").replace(/<img\b[^>]*>/gi, (tag) => {
    const src = (/\bsrc\s*=\s*"([^"]*)"/i.exec(tag) || /\bsrc\s*=\s*'([^']*)'/i.exec(tag) || [])[1] || "";
    const path = pathOf({ url: src.replace(/&amp;/g, "&") });
    if (!path) return "";
    let i = out.findIndex((f) => f.path === path);
    if (i === -1) { out.push({ path, name: path.split("/").pop().slice(0, 160), size: 0, type: "", inline: true }); i = out.length - 1; }
    return "[[picture:" + i + "]]";
  });
  return { html: text, files: out };
}

function liveStatus(kind, d) {
  if (d.withdrawn === true || d.archived === true) return "withdrawn";
  const s = String(d.status || (kind === "resource" ? "published" : "")).toLowerCase();
  if (s === "archived" || s === "withdrawn") return "withdrawn";
  return s === "published" || s === "closed" ? "published" : "draft";
}
function describe(kind, path, d) {
  const files = filesOf(kind, d);
  return {
    key: kind + ":" + path, kind, path, id: path.split("/").pop(), title: String(d.title || "Untitled").slice(0, 160),
    status: liveStatus(kind, d), order: Number(d.order) || 0, updatedMs: ms(d.updatedAt) || ms(d.createdAt),
    files: files.length, tooBig: files.filter((f) => f.size > MAX_FILE).map((f) => f.name), links: linksOf(d).length,
    category: kind === "resource" ? String(d.category || "") : kind === "exam" ? String(d.examType || "") : "",
    teacherOnly: kind === "exam" || (kind === "resource" && TEACHER_ONLY.test((d.category || "") + " " + (d.title || ""))),
    topicId: d.topicId || "", dueMs: ms(d.dueAt), examMs: ms(d.examDate)
  };
}

/* The message a school receives. File paths stay here: the school asks for file number i. */
function contentMessage(pub, d) {
  const lifted = liftImages(pub.kind === "lesson" ? d.content : "", filesOf(pub.kind, d));
  const plain = pub.kind === "homework" ? d.description : pub.kind === "exam" ? d.requirements : pub.kind === "resource" ? d.note : "";
  return {
    files: lifted.files,
    message: {
      v: 1, type: "publish",
      item: {
        id: pub.id, rev: pub.rev, kind: pub.kind, title: pub.title, category: pub.category || "", teacherOnly: pub.teacherOnly === true,
        subjectId: pub.subjectId, subjectName: pub.subjectName, keyStage: pub.keyStage || "", year: pub.year, board: pub.board,
        topicId: pub.topicId || "", topicTitle: pub.topicTitle || "", topicOrder: pub.topicOrder || 0, order: pub.order || 0,
        html: lifted.html, text: String(plain || "").slice(0, 20000), links: linksOf(d),
        examMs: ms(d.examDate), sentMs: pub.sentMs || 0,
        files: lifted.files.map((f, i) => ({ i, name: f.name, size: f.size, type: f.type, inline: f.inline === true, tooBig: f.size > MAX_FILE }))
      }
    }
  };
}

/* ---------- packages: the class structure and the report form ---------- */
function structurePackage(school, subjects, scale) {
  return {
    years: (school.years || []).slice().sort((a, b) => a - b).map((y) => ({ year: y, name: "Year " + y, stage: y >= 12 ? "A-Level" : y >= 10 ? "IGCSE" : "Lower Secondary" })),
    subjects: (school.subjects || []).map((id) => ({ id, name: subjects[id] || id })),
    grading: {
      scale: school.scale === "numbers" ? "numbers" : "letters",
      name: school.scale === "numbers" ? "IGCSE (9 to 1)" : "IGCSE (A* to U)",
      bands: scale.map(([grade, min], i) => ({ grade, min, points: scale.length - 1 - i }))
    }
  };
}
const REPORT_SECTIONS = ["performance", "gradingKey", "attendance", "classTeacher", "principal", "stamp"];
function reportFormPackage(o) {
  o = o || {};
  const sections = {};
  REPORT_SECTIONS.forEach((k) => { sections[k] = !(o.sections && o.sections[k] === false); });
  return {
    layout: "paisley-model-1", title: String(o.title || "Student report card").slice(0, 60),
    subjectHeading: String(o.subjectHeading || "Subject results and teacher comments").slice(0, 80),
    note: String(o.note || "").slice(0, 240), sections
  };
}

/* ---------- what is known about one school ---------- */
const active = (p) => p.state !== "withdrawn" && p.state !== "withdrawing";
const progressState = (p) => (p.progress && p.progress.state) || "waiting";
function topicState(topic, pubs) {
  const sent = topic.items.map((i) => pubs[i.key]).filter((p) => p && active(p));
  if (!sent.length) return "unsent";
  const lessons = sent.filter((p) => p.kind === "lesson");
  if (lessons.length) return lessons.every((p) => progressState(p) === "taught") ? "taught" : "live";
  return sent.every((p) => ["released", "teaching", "taught"].indexOf(progressState(p)) !== -1) ? "taught" : "live";
}

/* Per class: the next topics that keep the school `ahead` topics in front of its teachers. Follows Paisley's
   own topic order from the last topic sent; topics with nothing published are passed over. */
function suggestNext(catalog, pubs, ahead) {
  const want = Math.max(1, Math.min(10, Number(ahead) || 2));
  return catalog.map((c) => {
    const topics = c.topics.map((t) => ({ t, ready: t.items.filter((i) => i.status === "published"), state: topicState(t, pubs) }));
    const live = topics.filter((x) => x.state === "live").length;
    let last = -1;
    topics.forEach((x, i) => { if (x.state !== "unsent") last = i; });
    /* anything sent before, even if withdrawn since, is the desk's own decision and is not suggested again */
    topics.forEach((x) => { x.fresh = x.ready.filter((i) => !pubs[i.key]); });
    const rest = topics.slice(last + 1).filter((x) => x.fresh.length);
    const next = rest.slice(0, Math.max(0, want - live));
    const added = [];
    topics.forEach((x) => { if (x.state !== "unsent") x.fresh.forEach((i) => added.push(i.key)); });
    return {
      cid: c.cid, label: c.label, live, left: rest.length,
      topics: next.map((x) => ({ tid: x.t.tid, title: x.t.title, keys: x.fresh.map((i) => i.key) })), added
    };
  }).filter((s) => s.topics.length || s.added.length);
}

/* Lessons taught in the last four weeks give the pace; the pace gives how long the sent lessons will last. */
function pace(classPubs, now) {
  const lessons = classPubs.filter((p) => p.kind === "lesson" && active(p));
  const taught = lessons.filter((p) => progressState(p) === "taught");
  const recent = taught.filter((p) => { const t = Date.parse(((p.progress || {}).lastTaughtOn || "") + "T00:00:00Z"); return t && now - t <= 28 * DAY; });
  const left = lessons.length - taught.length, perWeek = Math.round((recent.length / 4) * 10) / 10;
  return { sent: lessons.length, taught: taught.length, left, perWeek, weeksLeft: perWeek > 0 ? Math.round((left / perWeek) * 10) / 10 : null };
}

function changedKeys(catalog, pubs) {
  const out = [];
  catalog.forEach((c) => c.topics.concat([{ items: c.loose || [] }]).forEach((t) => t.items.forEach((i) => {
    const p = pubs[i.key];
    if (p && active(p) && i.status !== "withdrawn" && i.updatedMs > (p.sourceUpdatedMs || 0) + 1000) out.push(i.key);
  })));
  return out;
}

/* What needs the Studio Desk, most pressing first. Each has the action the panel offers. */
function insights(school, catalog, pubList, now) {
  const pubs = {}; pubList.forEach((p) => { pubs[p.key] = p; });
  const out = [];
  const add = (level, text, action, extra) => out.push(Object.assign({ level, text, action: action || "" }, extra || {}));
  const n = (k, one, many) => k + " " + (k === 1 ? one : many || one + "s");
  if (school.status === "suspended") add("high", "Suspended: nothing is delivered and the school cannot open files.", "resume");
  if (!school.connected) add("high", "Not connected yet. Give the school its connection token.", "code");
  const token = tokenState(school, now), days = Math.ceil(((school.tokenExpiresMs || 0) - now) / DAY);
  if (token === "expired") add("high", "The token ended on " + dayText(school.tokenExpiresMs) + ". The school keeps what it already released, and gets nothing new until you renew it.", "renew");
  else if (token === "soon") add(days <= 7 ? "high" : "mid", "The token ends in " + n(days, "day") + ", on " + dayText(school.tokenExpiresMs) + ".", "renew");
  else if (token === "open" && school.connected) add("mid", "This school's token has no end date. Set one.", "renew");
  const failed = pubList.filter((p) => active(p) && p.state === "failed");
  if (failed.length) add("high", n(failed.length, "item") + " could not be delivered: " + (failed[0].lastError || "the school did not answer") + ".", "retry");
  const gone = [];
  catalog.forEach((c) => c.topics.concat([{ items: c.loose || [] }]).forEach((t) => t.items.forEach((i) => { const p = pubs[i.key]; if (p && active(p) && i.status === "withdrawn") gone.push(p.id); })));
  if (gone.length) add("high", n(gone.length, "item") + " withdrawn at Paisley " + (gone.length === 1 ? "is" : "are") + " still at the school.", "withdraw", { ids: gone });
  if (!pubs["structure:package"]) add("mid", "The class structure (Years, subjects, grading) has not been sent.", "structure");
  if (!pubs["reportForm:package"]) add("mid", "The model report form has not been sent.", "reportForm");
  const changed = changedKeys(catalog, pubs);
  if (changed.length) add("mid", n(changed.length, "item") + " changed at Paisley since the school received " + (changed.length === 1 ? "it" : "them") + ".", "publish", { keys: changed });
  const waiting = pubList.filter((p) => active(p) && CONTENT_KINDS.indexOf(p.kind) !== -1 && p.state === "delivered" && progressState(p) === "waiting" && now - ms(p.deliveredAt) > 5 * DAY);
  if (waiting.length) add("mid", n(waiting.length, "item") + " delivered over 5 days ago " + (waiting.length === 1 ? "has" : "have") + " not been released to teachers.", "");
  const stalled = pubList.filter((p) => active(p) && p.kind === "lesson" && progressState(p) === "released" && now - ((p.progress || {}).releasedMs || now) > 21 * DAY);
  if (stalled.length) add("low", n(stalled.length, "lesson") + " released over 3 weeks ago " + (stalled.length === 1 ? "has" : "have") + " not been taught.", "");
  catalog.forEach((c) => {
    const mine = pubList.filter((p) => p.cid === c.cid), pc = pace(mine, now);
    const s = suggestNext([c], pubs, 1)[0], more = s && s.topics.length;
    if (pc.sent && pc.left === 0 && more) add("high", c.label + ": every lesson sent has been taught. Send the next topic.", "publish", { keys: s.topics[0].keys });
    else if (pc.weeksLeft != null && pc.weeksLeft < 1.5 && pc.left > 0) add("mid", c.label + ": about " + pc.weeksLeft + " weeks of lessons left at the present pace (" + pc.perWeek + " a week).", "suggest");
    else if (pc.sent && pc.left === 0) add("low", c.label + ": everything published at Paisley has been taught.", "");
  });
  const gaps = [];
  (school.years || []).forEach((y) => (school.subjects || []).forEach((sid) => {
    const c = catalog.filter((x) => x.year === y && x.subjectId === sid)[0];
    if (!c || !c.topics.some((t) => t.items.some((i) => i.status === "published"))) gaps.push({ year: y, subjectId: sid });
  }));
  if (gaps.length) add("low", n(gaps.length, "class", "classes") + " this school takes " + (gaps.length === 1 ? "has" : "have") + " nothing published at Paisley yet.", "gaps", { gaps });
  const rank = { high: 0, mid: 1, low: 2 };
  return out.sort((a, b) => rank[a.level] - rank[b.level]);
}

/* What a school may report about one item: counts and dates only. */
function cleanProgress(x, now) {
  x = x || {};
  const num = (v) => Math.max(0, Math.min(9999, Math.floor(Number(v) || 0)));
  const date = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || "")) ? String(v) : "");
  const state = ["waiting", "released", "teaching", "taught"].indexOf(x.state) !== -1 ? x.state : "waiting";
  return {
    state, classes: num(x.classes), lessons: num(x.lessons), taught: num(x.taught), skipped: num(x.skipped),
    work: num(x.work), workPublished: num(x.workPublished), lastTaughtOn: date(x.lastTaughtOn), nextOn: date(x.nextOn),
    releasedMs: Math.min(now, Math.max(0, Number(x.releasedMs) || 0))
  };
}

const backoffMs = (attempts) => Math.min(12 * 3600000, 5 * 60000 * Math.pow(2, Math.max(0, attempts - 1)));

module.exports = {
  TO_SCHOOL, TO_PAISLEY, WINDOW_MS, MAX_FILE, CONTENT_KINDS, REPORT_SECTIONS, sha, idSafe, ms,
  signature, signedHeaders, verifySigned, connectionCode, termEnd, termLabel, tokenState, access, dayText, receiveUrlOk, parseKey, pubId, filesOf, linksOf, liftImages, describe, contentMessage,
  structurePackage, reportFormPackage, active, topicState, suggestNext, pace, changedKeys, insights, cleanProgress, backoffMs
};
