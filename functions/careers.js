/* =========================================================
   Careers: job applications
   -----------------------------------------------------------
   applyForJob    public callable. careers page -> one application
                  per person per job, with a CV (and a certificate).
   careersAdmin   admins only: move an applicant through the stages,
                  write to them, notes, open their files, delete.

     careerApplications/{id}   admins read; written here only
     career-files/{id}/...     Storage; nobody reads it directly,
                               careersAdmin hands a file to the desk
     careerLimits/{id}         counts per address per day

   Taking someone on and the job's filled positions change in one
   transaction, so a job can never be overfilled.
   Deploy: functions, then rules, then hosting.
========================================================= */
const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { defineSecret } = require("firebase-functions/params");
const admin = require("firebase-admin");
const crypto = require("crypto");
const { render } = require("./email-templates");

if (!admin.apps.length) admin.initializeApp();
const LOCATION = "us-central1";
const SECRETS = ["SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS", "SMTP_FROM"].map((n) => defineSecret(n));
const DESK = "info@paisleystudio.online";
const STAGES = ["new", "reviewing", "shortlisted", "interview", "hired", "declined"];
const MAX_FILE = 3.5 * 1024 * 1024, PER_DAY = 20;

let env = null;
const E = () => env || {
  db: admin.firestore(), now: () => Date.now(), file: (p) => admin.storage().bucket().file(p),
  mail: (to, subject, html, headers) => require("./notifications").sendEmail(to, subject, html, null, headers, { area: "accounts" })
};
const FV = () => (env && env.FV) || admin.firestore.FieldValue, TS = (ms) => admin.firestore.Timestamp.fromMillis(ms);
const sha = (s) => crypto.createHash("sha256").update(s).digest("hex");
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const line = (v, n) => String(v == null ? "" : v).replace(/[\u0000-\u001f\u007f]+/g, " ").trim().slice(0, n);
const block = (v, n) => String(v == null ? "" : v).replace(/\r/g, "").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "").trim().slice(0, n);
const bad = (m, field) => new HttpsError("invalid-argument", m, field ? { field } : undefined);
const today = (ms) => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Nairobi" }).format(new Date(ms));

/* What a file really is, from its contents; the name and declared type prove nothing. */
function kindOf(b) {
  if (b.subarray(0, 1024).includes("%PDF-")) return ["pdf", "application/pdf"];
  if (b.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 3, 4])) && b.includes("word/")) return ["docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"];
  if (b.subarray(0, 8).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]))) return ["doc", "application/msword"];
  if (b.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return ["jpg", "image/jpeg"];
  if (b.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))) return ["png", "image/png"];
  return null;
}
function readFile(f, field, label, need) {
  if (!f || typeof f.data !== "string" || !f.data) { if (need) throw bad("Attach your " + label + ".", field); return null; }
  if (f.data.length > MAX_FILE * 1.4) throw bad("Your " + label + " is over 3.5 MB. Save a smaller copy and try again.", field);
  const buf = Buffer.from(f.data, "base64"), k = kindOf(buf);
  if (buf.length > MAX_FILE) throw bad("Your " + label + " is over 3.5 MB. Save a smaller copy and try again.", field);
  if (!k || (field === "cv" && /jpg|png/.test(k[0]))) throw bad("Your " + label + " must be a PDF or Word file" + (field === "cv" ? "." : ", or a photo (JPG or PNG)."), field);
  const base = line(f.name, 90).replace(/\.[A-Za-z0-9]{1,5}$/, "").replace(/[^\w .()-]+/g, "").trim() || label;
  return { buf, name: base + "." + k[0], type: k[1], size: buf.length, ext: k[0] };
}

function clean(d, job) {
  const a = {
    fullName: line(d.fullName, 100), email: line(d.email, 160).toLowerCase(), phone: line(d.phone, 40), location: line(d.location, 120),
    qualification: line(d.qualification, 60), institution: line(d.institution, 160), experience: line(d.experience, 40), currentRole: line(d.currentRole, 160),
    subjects: line(d.subjects, 200), curricula: (Array.isArray(d.curricula) ? d.curricula : []).slice(0, 10).map((x) => line(x, 40)).filter(Boolean),
    tsc: line(d.tsc, 40), availableFrom: line(d.availableFrom, 60), expectedPay: line(d.expectedPay, 80), link: line(d.link, 300), referees: block(d.referees, 600), letter: block(d.letter, 4000)
  };
  if (a.fullName.length < 3) throw bad("Enter your full name.", "fullName");
  if (!/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]{2,}$/.test(a.email)) throw bad("Enter a valid email address.", "email");
  if (a.phone.replace(/\D/g, "").length < 9) throw bad("Enter your phone number, with the country code.", "phone");
  if (!a.location) throw bad("Tell us where you live.", "location");
  if (!a.qualification) throw bad("Choose your highest qualification.", "qualification");
  if (!a.institution) throw bad("Tell us what you studied and where.", "institution");
  if (!a.experience) throw bad("Choose your teaching experience.", "experience");
  if (!a.subjects) throw bad("Tell us the subjects you teach.", "subjects");
  if (a.letter.length < 40) throw bad("Tell us a little more about why you want this job.", "letter");
  if (!a.availableFrom) throw bad("Tell us when you can start.", "availableFrom");
  if (a.link && !/^https?:\/\/[^\s"'<>]+$/i.test(a.link)) throw bad("The link must start with https://", "link");
  if (d.consent !== true) throw bad("Tick the box to let us use your details for this application.", "consent");
  a.answers = ((job && job.questions) || []).slice(0, 6).map((q, i) => {
    const answer = block((Array.isArray(d.answers) ? d.answers : [])[i], 1500);
    if (!answer) throw bad("Answer: " + q, "q" + i);
    return { question: String(q).slice(0, 200), answer };
  });
  return a;
}

const paras = (t) => esc(t).split(/\n{2,}/).map((p) => '<p style="margin:0 0 14px;">' + p.replace(/\n/g, "<br>") + "</p>").join("");
function letter(heading, intro, body, cta) { return render({ programme: "staff", preheader: heading, heading, intro, body, cta }); }
async function tryMail(...a) { try { return await E().mail(...a); } catch (e) { console.error("careers mail", e.message); return { sent: false }; } }

async function apply(d, ip) {
  d = d || {};
  if (d.website) return { ok: true, ref: "PS-000000" };       /* the hidden field only a robot fills in */
  const db = E().db, now = E().now(), jobId = line(d.jobId, 60);
  if (!/^[\w-]{1,60}$/.test(jobId)) throw bad("Choose a job first.");
  let job = null;
  if (jobId !== "general") {
    const s = await db.collection("careerJobs").doc(jobId).get();
    job = s.exists ? s.data() : null;
    if (!job || job.status !== "open" || (job.closesOn && job.closesOn < today(now))) throw new HttpsError("failed-precondition", "This job is no longer taking applications.");
  }
  const a = clean(d, job), cv = readFile(d.cv, "cv", "CV", true), cert = readFile(d.certificate, "certificate", "certificate", false);

  const lim = db.collection("careerLimits").doc(sha(today(now) + "|" + ip).slice(0, 32));
  await db.runTransaction(async (t) => {
    const s = await t.get(lim), n = s.exists ? s.data().n : 0;
    if (n >= PER_DAY) throw new HttpsError("resource-exhausted", "Too many applications came from this connection today. Please try again tomorrow.");
    t.set(lim, { n: n + 1, day: today(now) });
  });

  const id = sha(jobId + "|" + a.email).slice(0, 24), ref = db.collection("careerApplications").doc(id);
  const again = new HttpsError("already-exists", "You have already applied for this job with this email address. We have your application.");
  if ((await ref.get()).exists) throw again;
  const code = "PS-" + Array.from(crypto.randomBytes(6), (b) => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[b % 32]).join("");
  const batchId = crypto.randomBytes(5).toString("hex"), files = [];
  for (const [kind, f] of [["cv", cv], ["certificate", cert]]) {
    if (!f) continue;
    const path = "career-files/" + id + "/" + batchId + "-" + kind + "." + f.ext;
    await E().file(path).save(f.buf, { contentType: f.type, resumable: false });
    files.push({ kind, name: f.name, type: f.type, size: f.size, path });
  }
  try {
    await ref.create({ ...a, jobId, jobTitle: job ? job.title : "General application", ref: code, stage: "new", files, notes: [], history: [{ to: "new", atMs: now, by: "" }], createdAt: TS(now), updatedAt: TS(now) });
  } catch (e) {
    await Promise.all(files.map((f) => E().file(f.path).delete().catch(() => {})));
    if (e.code === 6 || /ALREADY_EXISTS/i.test(e.message)) throw again;
    throw e;
  }
  const what = job ? job.title : "a teaching post at Paisley Studio";
  await Promise.all([
    tryMail(a.email, "We have your application: " + (job ? job.title : "Paisley Studio"), letter("We have your application", "Hello " + esc(a.fullName.split(" ")[0]) + ",",
      paras("Thank you for applying for " + what + ". Your reference is " + code + ".\n\nWe read every application. If yours is taken forward, we will write to you at this address to arrange the next step."))),
    tryMail(DESK, "New applicant: " + a.fullName + " for " + (job ? job.title : "a general application"), letter("New job application", esc(a.fullName) + " has applied for " + esc(what) + ".",
      paras([a.qualification + ", " + a.institution, "Experience: " + a.experience, "Subjects: " + a.subjects, "Lives in: " + a.location].join("\n")), { label: "Open Careers", url: "https://paisleystudio.online/admin/" }), { "Reply-To": a.email })
  ]);
  return { ok: true, ref: code };
}

async function adminAction(who, d) {
  d = d || {};
  const db = E().db, now = E().now(), id = line(d.id, 60);
  if (!/^[\w-]{8,60}$/.test(id)) throw bad("Choose an applicant first.");
  const ref = db.collection("careerApplications").doc(id), snap = await ref.get();
  if (!snap.exists) throw new HttpsError("not-found", "That application is no longer here.");
  const app = snap.data();
  switch (d.action) {
    case "stage": {
      const to = d.stage; if (STAGES.indexOf(to) === -1) throw bad("Unknown stage.");
      const message = block(d.message, 4000), subject = line(d.subject, 150);
      if (d.tell === true && (!message || !subject)) throw bad("Write the email first, or choose not to send one.");
      await db.runTransaction(async (t) => {
        const cur = (await t.get(ref)).data(), jref = db.collection("careerJobs").doc(cur.jobId);
        const seat = (to === "hired" ? 1 : 0) - (cur.stage === "hired" ? 1 : 0);
        const js = seat && cur.jobId !== "general" ? await t.get(jref) : null;
        if (js && js.exists) {
          const j = js.data(), n = Math.max(0, (j.filled || 0) + seat);
          if (n > j.positions) throw new HttpsError("failed-precondition", "Every position for this job is already taken.");
          t.update(jref, { filled: n, status: n >= j.positions && j.status === "open" ? "filled" : j.status === "filled" && n < j.positions ? "open" : j.status, updatedAt: TS(now) });
        }
        if (cur.stage !== to) t.update(ref, { stage: to, updatedAt: TS(now), history: (cur.history || []).concat([{ to, atMs: now, by: who.name }]).slice(-60) });
      });
      let sent = null;
      if (d.tell === true) {
        sent = (await tryMail(app.email, subject, letter(subject, "Hello " + esc(app.fullName.split(" ")[0]) + ",", paras(message) + paras("Reference: " + app.ref)), { "Reply-To": DESK })).sent === true;
        if (sent) await ref.update({ history: FV().arrayUnion({ mail: subject, text: message, atMs: now + 1, by: who.name }) });
      }
      return { stage: to, sent };
    }
    case "note": {
      const text = block(d.text, 2000); if (!text) throw bad("Write the note first.");
      await ref.update({ notes: FV().arrayUnion({ text, atMs: now, by: who.name }), updatedAt: TS(now) });
      return { ok: true };
    }
    case "file": {
      const f = (app.files || [])[Number(d.index)]; if (!f) throw new HttpsError("not-found", "That file is no longer here.");
      const [buf] = await E().file(f.path).download();
      return { name: f.name, type: f.type, data: buf.toString("base64") };
    }
    case "delete": {
      if (app.stage === "hired") throw new HttpsError("failed-precondition", "This person is marked as hired. Move them to another stage first.");
      await Promise.all((app.files || []).map((f) => E().file(f.path).delete().catch((e) => { if (e.code !== 404) throw e; })));
      await ref.delete();
      return { ok: true };
    }
    default: throw bad("Unknown action.");
  }
}

const guard = (name, fn) => async (request) => {
  try { return await fn(request); } catch (e) { if (e instanceof HttpsError) throw e; console.error(name, e); throw new HttpsError("internal", "That did not work. Please try again."); }
};
exports.applyForJob = onCall({ cors: true, region: LOCATION, timeoutSeconds: 60, memory: "512MiB", maxInstances: 10, concurrency: 10, secrets: SECRETS },
  guard("applyForJob", (r) => apply(r.data, require("./form-guard")._internals.ipOf(r.rawRequest))));
exports.careersAdmin = onCall({ cors: true, region: LOCATION, timeoutSeconds: 60, memory: "512MiB", secrets: SECRETS }, guard("careersAdmin", async (r) => {
  if (!r.auth) throw new HttpsError("unauthenticated", "You must be signed in.");
  const s = await E().db.collection("admins").doc(r.auth.uid).get();
  if (!s.exists) throw new HttpsError("permission-denied", "Admins only.");
  return adminAction({ uid: r.auth.uid, name: (s.data() || {}).name || "Studio Desk" }, r.data);
}));
exports._internals = { _setEnv: (e) => { env = e; }, apply, adminAction, kindOf };
