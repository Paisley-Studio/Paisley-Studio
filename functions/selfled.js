/* =========================================================
   Paisley Studio: Self-Led Students
   -----------------------------------------------------------
   A self-led student is a students/{uid} record whose studentType is
   "selfled", set only here. They study the same curriculum as online
   students, but have no live classes, class links or timetable, and see
   only what the Studio Desk sends them: items with audiences.selfled ==
   true (or released to them by name) and report cards from a period whose
   programme is "selfled". A tutor is assigned only after a request
   (selfledRequests), and never releases work to them (functions/publishing.js).

     admitSelfLedStudent / resendSelfLedInvite / setSelfLedStudentStatus
                                admin actions, shared with functions/remote.js
     onSelfLedRequestCreated    a student or parent asked for a tutor: tells every admin
     onSelfLedRequestUpdated    the desk answered: tells the student and their parents
     onSelfLedTicketCreated     support ticket: tells every admin

   selfledRequests/{id}: studentId, studentName, keyStage, year, subjects [key],
     subjectNames, note, askedBy "student" | "parent" | "desk", askedById, askedByName,
     status "Pending" | "Approved" | "Declined", adminNote, createdAt, resolvedAt, resolvedBy
========================================================= */
const { onRequest } = require("firebase-functions/v2/https");
const { onDocumentCreated, onDocumentUpdated } = require("firebase-functions/v2/firestore");
const W = require("./work-shared");
const { admitHandler, resendHandler, statusHandler } = require("./remote")._internals;
const { bell, alertAdmins } = require("./tuition")._shared;

const LOCATION = "us-central1";
const SMTP_SECRETS = W.SMTP_SECRETS;
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const DESK = { programme: "selfled", ctaLabel: "Open Self-Led Students", ctaHash: "#selfled" };

exports.admitSelfLedStudent = onRequest({ region: LOCATION, secrets: SMTP_SECRETS, timeoutSeconds: 120 }, admitHandler("selfled"));
exports.resendSelfLedInvite = onRequest({ region: LOCATION, secrets: SMTP_SECRETS }, resendHandler("selfled"));
exports.setSelfLedStudentStatus = onRequest({ region: LOCATION }, statusHandler("selfled"));

exports.onSelfLedRequestCreated = onDocumentCreated(
  { document: "selfledRequests/{reqId}", region: LOCATION, secrets: SMTP_SECRETS },
  async (event) => {
    const r = event.data.data() || {};
    if (r.askedBy === "desk") return;   /* the desk wrote it down itself */
    const subjects = (r.subjectNames || []).join(", ") || "all subjects";
    const who = r.askedBy === "parent" ? `A parent of ${r.studentName || "a self-led student"}` : (r.studentName || "A self-led student");
    await alertAdmins({ ...DESK,
      type: "selfled_request", title: "Tutor requested",
      message: `${who} asked for a tutor (${subjects}).`,
      entity: "selfledRequests", entityId: event.params.reqId,
      emailSubject: `Tutor request: ${r.studentName || "self-led student"}`,
      emailBody: `<p style="margin:0 0 8px;">Subjects: <strong>${esc(subjects)}</strong></p><p style="margin:0;white-space:pre-wrap;">${esc(String(r.note || "").slice(0, 600))}</p>`
    });
  }
);

exports.onSelfLedRequestUpdated = onDocumentUpdated(
  { document: "selfledRequests/{reqId}", region: LOCATION },
  async (event) => {
    const before = event.data.before.data() || {}, r = event.data.after.data() || {};
    if (before.status === r.status || !r.studentId || ["Approved", "Declined"].indexOf(r.status) === -1) return;
    const ok = r.status === "Approved";
    const title = ok ? "Tutor assigned" : "Tutor request update";
    const note = String(r.adminNote || "").slice(0, 200);
    const line = (name) => ok ? `${name} now has a tutor.${note ? " " + note : ""}` : `We could not assign a tutor yet.${note ? " " + note : " Please message the Studio Desk."}`;
    await bell(r.studentId, "student", ok ? "selfled_tutor_assigned" : "selfled_tutor_declined", title,
      ok ? `Your tutor is ready. Open Messages to say hello.${note ? " " + note : ""}` : line("You"), "selfledRequests", event.params.reqId);
    for (const p of await W.parentsOfStudent(r.studentId)) {
      await bell(p.id, "parent", ok ? "selfled_tutor_assigned" : "selfled_tutor_declined", title, line(r.studentName || "Your child"), "selfledRequests", event.params.reqId);
    }
  }
);

exports.onSelfLedTicketCreated = onDocumentCreated(
  { document: "tickets/{ticketId}", region: LOCATION, secrets: SMTP_SECRETS },
  async (event) => {
    const t = event.data.data() || {};
    if (t.studentType !== "selfled") return;
    await alertAdmins({ ...DESK,
      type: "selfled_ticket", title: "New self-led ticket",
      message: `${t.studentName || "A self-led student"}: ${t.subject || ""}`,
      entity: "tickets", entityId: event.params.ticketId,
      emailSubject: `Self-led ticket: ${t.subject || "Support"}`,
      emailBody: `<p style="margin:0 0 8px;"><strong>${esc(t.subject || "Support")}</strong></p><p style="margin:0;white-space:pre-wrap;">${esc(String(t.message || "").slice(0, 600))}</p>`
    });
  }
);
