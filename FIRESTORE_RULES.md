# Firestore Security Rules — Paisley Studio LMS

This file documents `firestore.rules`, which is the file Firebase actually
deploys (`firebase.json` → `"firestore": { "rules": "firestore.rules" }`).
**Treat `firestore.rules` as the source of truth — this file explains it,
it doesn't replace it.** If they ever disagree, `firestore.rules` wins;
update this file to match.

> **2026 fix note:** `firestore.rules` previously contained a stray copy of
> `functions/index.js` (a packaging mistake), so nothing here was actually
> being enforced by that file. It has been restored to real rules and
> extended to cover every collection the app uses — several (`tutorAccounts`,
> `notes`, `notifications`, `timetables`, `liveClasses`, `gradingGrants`,
> `tickets`) had no rules at all before this fix, meaning tutor/admin
> features built after the original rules were written were running on
> whatever fallback rules were live in the Firebase console, not on anything
> version-controlled here. Please re-check the console's published rules
> against this file after your next `firebase deploy --only firestore:rules`.

## Roles

The app has **four** kinds of signed-in users, told apart by which
collection their UID appears in — not by a `role` field a client could fake:

1. **Admin** — UID exists in `admins/{uid}`. Full access to everything.
2. **Tutor** — UID exists in `tutorAccounts/{uid}`. Broad read access
   (dashboards and the integrity view intentionally show cross-student
   context so grading-grant workflows work), but write access is scoped to
   content they authored (`tutorId`/`hostId`/`postedById` == their UID) or
   an active grading grant (`gradingGrants/{taskType}_{taskId}_{tutorUid}`,
   `revoked != true`).
3. **Student** — has a `students/{uid}` doc. Can only touch their own
   profile, submissions, attempts, and tickets.
4. **Parent** — has a `parentStudentLinks/{parentUid}_{studentUid}` doc
   (created only by admin/Cloud Functions, never by the parent). Read-only,
   and only for the linked child's data.

## One-time setup: mark your admin account(s) as staff

1. Open the [Firebase console](https://console.firebase.google.com) → your
   `paisley-89c77` project → **Firestore Database**.
2. Create a collection called `admins`. Add one doc per staff member, with
   the **Document ID set to their Auth UID** (Authentication → Users →
   "User UID"). Fields don't matter — one is enough, e.g. `name: "Registrar Desk"`.
3. Tutor accounts are created automatically in `tutorAccounts/{uid}` by
   `admin/tutors.html` (`createTutorAccount()`), so no manual step is needed
   for tutors.

Without step 2, an admin account will be treated as a regular signed-in
user and denied access.

## Collection-by-collection summary

| Collection | Create | Read | Update/Delete |
|---|---|---|---|
| `enrolments`, `tutors`, `messages`, `newsletter` | anyone | admin | admin |
| `parentAds` | admin | admin; parents when `status == 'live'` | admin |
| `conferenceSlots` | functions (`conference` callable) | admin; any parent account (no names on it) | functions |
| `conferenceLinks` | functions | admin; the parent whose uid is the slot's `bookedBy` | functions |
| `conferenceBookings` | functions | admin; the booking parent (`parentUid`) | functions |
| `conferenceQueue` | functions | admin; the waiting parent (`parentUid`) | functions |
| `parentNewsletters` | admin | admin; parents when `published == true` | admin (sending is the `sendParentNewsletter` callable) |
| `parentNewsletters/{id}/deliveries` | never (Admin SDK) | admin | never |
| `parentNewsletterPrefs` | the parent (own uid) | owner, admin | the parent: `emailOptOut`, `lastReadAt`, `updatedAt` only |
| `admins` | — | admin | never |
| `tutorAccounts` | admin | anyone (public tutor login page) | admin |
| `students` | the student (own uid) | owner, admin, any tutor, linked parent | owner (not `status`), admin |
| `examResults` | admin/tutor | owner student, admin, tutor, linked parent | admin/tutor |
| `homework` | admin, or authoring tutor | any signed-in user | admin, or authoring/granted tutor |
| `submissions` | owner student | owner, admin, tutor, linked parent | admin, or authoring/granted tutor |
| classroom `.../submissions/{sid}` (assignments, lessons, exam attempts) | owner student; may include `codeFiles`, `codeFolders`, `codeActive`, `codeAt` (at most 60 files each) | as before | owner student may also change those code fields until the work is Graded |
| `exams` | admin, or authoring tutor | admin, tutor, or any signed-in user if `status == 'Published'` | admin, or authoring/granted tutor |
| `examAttempts` | owner student | owner, admin, tutor, linked parent | owner student (autosave/submit), admin, or granted tutor |
| `notes`, `notifications`, `timetables` | admin/tutor | any signed-in user | admin, or the posting tutor |
| `reportCycles` | admin (through the `examReportCards` callable only) | admin, tutors | nobody (functions only) |
| `reportCards` (+ `ink/{key}`) | admin (callable only) | admin; a tutor whose uid is in `tutorIds` (query with array-contains + `cycleId`); the student and linked parents only when `released == true` (query with `studentId` + `released`) | nobody (functions only) |
| `reportSignatures/{uid}` | the owner, through the callable | the owner | nobody (functions only) |
| `reportCardDeliveries` | functions | nobody | functions |
| `examTimetables` | admin | admin, or a uid in `studentIds` / `parentIds` / `tutorIds` (filled by `publishExamTimetable`; query with array-contains) | admin |
| `timetableEntries` (new) | admin, or assigned tutor | any signed-in user | admin, or assigned tutor |
| `liveClasses` | admin, or hosting tutor | any signed-in user | admin, or hosting tutor |
| `liveClassSessions`, `liveClassIntegrityEvents` (new) | owning student | owner, admin, hosting tutor | append-only — no client update/delete on events |
| `gradingGrants` | admin only | admin, the granted tutor | admin only |
| `tickets` | owner student | owner, admin, the student's tutor, linked parent | admin, the student's tutor |
| `activities`, `activityAttempts`, `activityAssignments` (new) | admin/tutor (activities), owner student (attempts) | admin, tutor, published-only for others; owner/linked-parent for attempts | admin, or owning tutor/student |
| `parentAccounts`, `parentStudentLinks` (new) | admin only | the parent (own), admin | admin only |
| `personalNotifications` (new) | admin/Cloud Functions only | the recipient, admin | recipient may only flip `read` |
| `attendanceSessions` | Cloud Functions only | admin, the tutors on it (`tutorIds`), the students on it (`studentIds`) | Cloud Functions only |
| `attendanceRecords` | Cloud Functions only | admin, the student, their linked parent, the register's tutors (query with `tutorIds array-contains`) | Cloud Functions only |
| `attendanceSubmissions`, `attendanceAmendments` | Cloud Functions only | admin, the register's tutors | nobody (snapshots and amendments are permanent) |
| `attendanceStrikes` | Cloud Functions only | admin, the student, their parent, their tutors | Cloud Functions only (a reversal is a status change, never a delete) |
| `attendanceStudents` | Cloud Functions only | admin, the student, their parent, tutors | Cloud Functions only |
| `attendanceReferrals` | Cloud Functions only | admin, the student's parent | Cloud Functions only |
| `attendanceRequests` | Cloud Functions only (`attendanceRequest`) | admin, whoever asked | Cloud Functions only |
| `attendanceNotifications` | Cloud Functions only | admin, the recipient, the student's parent (`audience == 'family'`) | Cloud Functions only |
| `attendanceLocks` | Cloud Functions only | admin, the locked tutor | Cloud Functions only. While `{tutorId}_{subjectId}` exists, that tutor cannot mark or record work in that subject (`attendanceLocked`) |
| `attendanceAudit` | Cloud Functions only | admin | nobody |
| `attendanceSettings` | Cloud Functions only (`attendanceAdmin` setPolicy/resetStrikes/setRollcall, `faceAdmin`); admins may write `examMode` | `policy` and `rollcall` (roll call on/off): anyone signed in; every other doc (e.g. `recognition`): admin | Cloud Functions only |
| `faceProfiles` | Cloud Functions only (`faceAdmin`, `faceConsent`) | admin | Cloud Functions only. Consent and enrollment state only; no image or descriptor |
| `faceAttempts` | Cloud Functions only | admin | Cloud Functions only (pruned after `retentionDays` by `faceRetention`) |
| `faceTemplates` | Cloud Functions only (`faceAdmin` enroll) | nobody (not even admins: enrolled face descriptors) | Cloud Functions only |
| `serverConfig` | set in the Firebase console only (`codeRunner`: the execution-service URL and key) | nobody (Cloud Functions only) | nobody |
| `codeRunUsage` | Cloud Functions only (`runCode` rate limits) | nobody | Cloud Functions only |
| `examDeliveries` | Cloud Functions only (`onFlatExamPosted`, `examDeliverySweep`, `examDeliveryCatchup`: one row per student, parent and tutor an exam goes to, retried until sent) | nobody | Cloud Functions only |
| `guardianDiary` | the linked parent, their own record only (id fixed by contents, `seenAt` = server time); later only `comment` / `commentAt` | the parent who wrote it; admins (tutors through the `guardianDiary` callable) | nobody |
| `lmsSettings` | Cloud Functions only (`renameSubject`) | get: anyone (subject names); list: signed in | Cloud Functions only |
| `siteStatus` | admin, `maintenance` only, keys `on` (bool), `title` (<= 80), `message` (<= 400), `startsAt`, `endsAt`, `tone`, `updatedAt`, `updatedBy` | get: anyone, signed out too (the maintenance banner, `js/ui/site-status.js`); list: admin | admin |
| `techIdeGrants` | admin, or the builder's own coach (`isTechCoachOf`): keys `studentId`, `grantedBy` (= caller), `grantedByName`, `grantedByRole`, `at` (= request.time); never updated | get: admin, the builder, their coach; list: admin | admin, the builder's coach |
| `devMode` | admin, `freeze` only (developer mode's freeze) | admin | admin |
| `devHeld` | Cloud Functions only (what the freeze held) | admin | admin may delete; nobody updates |
| `subjectRenames` | Cloud Functions only | admin | nobody |
| `tutorChats/{studentId}_{tutorId}` | the student or the tutor, only when `students.tutorIds`/`tutorId` links them (student account must be OK); admin | the two members, admin | student: `studentReadAt` + `last*` only; tutor: `tutorReadAt` + `last*` only; admin. Delete: admin |
| `tutorChats/{id}/messages` | a member writing as themselves (`senderRole` student/tutor, or admin), still linked, text 1–3000, `createdAt == request.time` | the two members, admin | admin only |
| `codeDrafts/{uid}_{itemId}` | the student (own uid, id must match `itemId`, at most 60 files) | the student | the student |

## Why this matters

Without correct rules, any signed-in user — including a student who just
created an account — could read or write *any* document, including other
students' results, other tutors' classes, or the admin queue. Publishing
`firestore.rules` is what actually makes "student", "tutor", "admin", and
"parent" behave like separate roles.

After publishing (`firebase deploy --only firestore:rules`), test:
- Sign up as a brand-new student → dashboard shows the "pending" screen
  (proves a student can't self-activate).
- Sign in to `/admin/` with a UID in `admins` → Student Management loads.
- Sign in as a tutor → their dashboard loads assigned students, and grading
  a task they don't own and have no grant for is rejected.
- (Once the parent portal ships) sign in as a parent → only the linked
  child's data loads, and switching the URL/id to another student is denied.

## Subjects, Year, parents & private messages (upgrade)

- **students** — a student can no longer edit their own `status`, `keyStage`,
  `year`, `subjects` or `subjectNames`. Client-side delete is disabled
  (`allow delete: if false`); deletion goes through the `deleteStudentAccount`
  Cloud Function (Admin SDK: archives to `archivedStudents`, removes the Auth
  user and parent links). `archivedStudents` is admin read-only.
- **timetableEntries** — reads are subject-scoped. Admin: all. Tutor: only
  sessions whose `subjectId` is in their `tutorAccounts.subjects` (none
  assigned = nothing). Student: own `keyStage` + own `subjects` (no subjects
  recorded yet = own Key Stage, the pre-upgrade behaviour). Parent: pairs in
  `parentAccess/{uid}.slots` ("KeyStage|subjectId", or "KeyStage|*"). Because
  rules cannot filter a collection, clients query one `subjectId` at a time.
- **parentAccess/{uid}** — maintained only by Cloud Functions
  (`syncParentAccessOnLink`, `syncParentAccessOnStudent`, `refreshParentAccess`);
  clients can read their own, never write.
- **parentConversations/{parentUid_studentUid}/messages** — readable/writable
  only by admins and the linked parent. There is no rule matching students or
  tutors, so the database refuses them.
- **Multiple roles** — roles are separate docs (`admins`, `tutorAccounts`,
  `parentAccounts`) keyed by the same Auth UID, so one login can hold several.

Deploy order: `firebase deploy --only functions`, then `firestore:rules`,
then hosting. Open the Admin console once after deploying: it backfills
`subjectId` on existing timetable sessions and normalises existing tutors'
subjects to ids.

## Classroom (subject → topic → ordered lessons)

- **classrooms/{subjectId}_y{year}** — one per subject + Year (subject ids are the
  same ones used by students, tutors and the timetable). Admin: full. Tutor:
  classrooms of subjects in `tutorAccounts.subjects` (create/edit also respects
  the tutor's Key Stages when set). Student: only a subject in `students.subjects`
  in their own `year` (or own `keyStage` for profiles with no Year yet).
- **classrooms/{id}/topics/{topicId}** — same access as the classroom; only
  admin/assigned tutors can write.
- **classrooms/{id}/lessons/{lessonId}** — admin/assigned tutors read every status;
  a student reads **only `status == 'published'`**. Draft, scheduled-not-yet-released
  and archived lessons are refused by the database. Writes by tutors must carry a
  title and a valid status; `scheduled` needs a `publishAt` timestamp.
- **Scheduled release** — the `publishScheduledLessons` Cloud Function runs every
  minute and flips `scheduled` → `published` once `publishAt` has passed.
  Needs the collection-group index added in `firestore.indexes.json`.
- **Storage** — `classroom-files/{subjectId}/{classroomId}/{lessonId}/{file}`.
  Admin or a tutor assigned that subject may write/delete (100 MB, PDF / Office /
  CSV-TXT / images / audio / video). Listing is denied. `onClassroomLessonDeleted`
  removes a deleted lesson's files server-side.
- `lessons/{id}/assignments` is intentionally unmatched (default deny) — reserved
  for the future assignments feature.

Deploy: `firebase deploy --only functions,firestore:rules,firestore:indexes,storage`
then hosting. The index takes a few minutes to build; scheduled release starts
working once it is ready.


## Self-Led Students

`studentType == 'selfled'`. They read only lessons, homework, classwork and exams with `audiences.selfled == true`, or released to them by name; their linked parents are checked through `parentSlotSelfLed`. `selfledRequests/{id}`: the student or their linked parent creates a `pending` request for that student only; admins read and answer all; nobody else reads them. Tests: `tests/rules/selfled.rules.test.js`.

## Who can open school work

- **Hand-ins** (`.../submissions/{sid}`, `.../attempts/{sid}`): the student, a linked parent, tutors of the classroom's subject, a tutor with an active grading grant for that task, admins.
- **Lessons and homework**: the class's tutors (`classTutorMay`: subject, Key Stage, board) read and list all of them; students only what was sent to their class and programme or to them by name; parents the same for their children, plus `releasedTo` holding one of `parentAccess.children` (first 6). Lessons must be `published`.
- **Collection-group reads**: only `submissions` filtered on one `studentId` (that student, their parent, a tutor in the student's `tutorIds`, admins), and `lessons` for admins. Never add a wide `{path=**}` read: it overrides every rule in the classroom tree.
- Tests: `tests/rules/school-work-privacy.rules.test.js`.

## Audience model (Remote Students upgrade)

Lessons, assignments and exams are readable per audience via `audiences.{online,remote,selfled,tutors}`; queries must filter on the same flag. `students.studentType` is writable only by admins/Cloud Functions. Tutors cannot create or modify curriculum, assignments, exams or notes. See `REMOTE_UPGRADE.md` for the data model, deployment order and the emulator tests in `tests/rules/`.

## Paisley Tech Studio (its own architecture)

`techSettings/{id}` holds studio-wide settings such as `portal.navVideo` (the navigation video's Storage path) and `advancedIde` (who may use the Advanced Paisley IDE: `enabled`, `levels`, `students`). Active builders and admins read it; only admins write it. `advancedIdeAllowed()` uses `advancedIde`: a builder may create or save a `type: 'advanced'` practice doc only while it is enabled and their level (no level = intermediate) is ticked or they are picked by name.

TECH does not use `students`, `tutorAccounts` or `personalNotifications`. A TECH role is recognised by which collection holds the UID:

| Collection | Create | Read | Update/Delete |
|---|---|---|---|
| `techStudents/{uid}` | the account itself, `status: 'Pending'`, no coach (any signed-in account, so IGCSE / CBC / remote students can join) | owner, admin, their coach (`coachId`), linked guardians | owner: `phone`, `techProfile`, `lastLoginAt` only; admin everything |
| `techCoaches/{uid}` | admin (via `createTechCoach`); an invited login; or the login itself with status `Pending` (not an under-18 builder), which grants nothing until an admin approves | owner, admin | owner: `phone`, `bio`; admin everything. `status != 'Active'` removes all coach access |
| `techCoachInvites/{email}` | admin (Tutors page) | admin, the invited email | admin; the invitee may only set `uid`/`claimedAt`. While it exists, the invitee may create their own `techCoaches/{uid}` (Active, same email and slug; pinned to `uid` when the desk created the login) |
| `techCoachSlugs/{slug}` (coach link `/tech/coach/{slug}`) | admin | anyone | admin |
| `techGuardianLinks/{parentUid}_{studentUid}` | admin / Cloud Functions | the guardian, admin | admin |
| `techGuardianChats/{parentUid}_{studentUid}` (+ `messages`) | the linked guardian (coachId must be the builder's current coach), or that coach | guardian, the chat's coach, admin | participants: last-message fields only. Message `senderRole` must match the sender |
| `techChats/{id}/presence/{uid}`, `techGuardianChats/{id}/presence/{uid}` | that person only (their own uid, role matching their place in the chat; fields `uid, role, name, online, seenAt, typingAt`) | the chat's participants, admin | own doc only. Drives "typing…" and online / last seen in `TechUI.mountChat` |
| `techCourses`, `techTopics` | admin, active coach (own `createdBy`) | admin, active coach, active builder, parent account | admin, or the coach who made it; any active coach may change only `order` on a class or topic |
| `techLessons` | admin, active coach (own `createdBy`) | admin, active coach; active builder or parent account when `status == 'published'` | admin, or the coach who made it; any active coach may change only `order` |
| `techLessons/{id}/private/key` (the answers) | admin, the lesson's coach | admin, active coach. Never builders or parents | admin, the lesson's coach |
| `techLessonProgress/{uid}_{lessonId}` | active builder, own, no score fields | builder, their coach, linked guardian, admin | builder: only opened / watched fields (`watchedVideos` too). Scores come from `submitTechQuiz`; `passedAt` (lesson finished) only from `onTechLessonProgressWritten` |
| `techCourseProgress/{uid}_{courseId}` | functions only (class passed) | the builder, their coach, linked guardian, admin | nobody |
| `techUnlocks/{uid}_{courseId}` | the active builder, own, only once `techCourseProgress` with the same id exists, `at` = request time | the builder, their coach, linked guardian, admin | nobody (admin may delete) |
| `techAccess/{uid}` | admin | the builder, their coach, linked guardian, admin | admin only (`open.{courseId}` = `all`) |
| `techAttempts` | `submitTechQuiz` only | builder, their coach, linked guardian, admin | nobody |
| `techLessonWork/{uid}_{lessonId}` | active builder, own, routed to their coach, status Draft or Submitted, no mark fields | builder (also before it exists), their coach, linked guardian, admin | builder: work fields only (code, writing, `taskAnswers`, `snapshot*`), and on handed-in work only `publishState` = requested (not once approved, and only where `techPublishOpen()`: the lesson's or its class's `allowPublish` is true) or unpublished; while Draft or Corrections, may hand in, and `handedIn` (the frozen copy the coach marks) is written only with that hand-in. After hand-in (Submitted or Graded, with a `handedIn` copy) the builder may keep changing the work itself (`techWorkContentKeys()`: code, writing, `updatedAt`), never the copy, the status, the answers or `nextAllowed`. On their own approved (published) work, only the published version: `live*` fields and `updatedAt`. Coach of the builder: mark fields only (`techMarkKeys()`, which include the publish decision fields, `nextAllowed*` (Allow next lesson) and `renewed*` / `renewNote` (a fresh hand-in)). Admin: anything |
| `techGroups/{gid}` | admin, active coach (own `createdBy`), up to 30 members | admin, active coach, members | admin, or the coach who made it |
| `techGroups/{gid}/tasks/{tid}` | admin, active coach, status Draft | admin, active coach, members | admin and active coaches (marking); members: shared work fields only (`techGroupWorkKeys()`), while Draft or Corrections, may hand in |
| `techGroups/{gid}/tasks/{tid}/presence/{uid}` | the member themselves | admin, active coach, members | the member themselves |
| `techGroups/{gid}/chat/{mid}` | the sender: active member (role `student`), active coach or admin; `createdAt == request.time`; `emailTo` staff only | admin, active coach, members | own reaction only (`reactions.<uid>`); the sender or an admin may delete for everyone (`deleted`); `mailed` is functions only |
| `techGroups/{gid}/chatPresence/{uid}` | the person themselves (member, coach, admin) | admin, active coach, members | the person themselves |
| `pushTokens/{id}` | functions only (`registerPushToken`) | nobody | functions only |
| `techNotifications` | Cloud Functions only | recipient, admin | recipient may only flip `read` |
| `techBuilds` (+ `feedback`) | active builder; `coachId` must equal their current coach | builder, their coach, linked guardians, admin | builder (cannot change coach / approve themselves / write grade or review fields, `techReviewKeys()`), coach (review, grading and publication fields only), admin |
| `techBuilds/{id}/submissions` | the active builder, `status: 'submitted'`, no review fields | builder, their coach, linked guardians, admin | coach: review fields and `status` only; admin. Never the submitted work |
| `techPractice` | active builder, own, no staff fields (`techPracticeStaffKeys()`), `publishState` empty | builder, their coach, admin; a linked guardian once `publishState` is approved | builder (never the staff fields: coach note, publish decision, `shareUrl`/`shareId`/`publishedAt`); `publishState` only to requested (while `techSettings/portal.practicePublish` is on, not once approved) or unpublished (`techPracticePublishOk()`); coach: note, `helpRequested` and the publish decision (approved, declined, unpublished) only; admin. Advanced Paisley IDE projects are `type: 'advanced'` docs here; the builder also needs `advancedIdeAllowed()` to create or save them (parents have no access) |
| `techActivity` | active builder, own events only, `at == request.time`, listed `type`s (Cloud Functions add review / mastery / publication events) | builder, their coach, linked guardians, admin | nobody (admin may delete) |
| `techLiveClasses` | admin (any audience); coach with `coachId` = self, `audience: 'selected'`, no `parentUids` | admin, any active coach, active builders when `audience == 'all'` or listed in `studentIds`, guardians listed in `parentUids` (set by `onTechLiveClassWritten`) | admin; the class's coach (still `selected`, cannot touch `parentUids` / `notifyKey`) |
| `techTimetable` | admin only (day, level in all/beginner/intermediate/expert, link ≤ 500 chars) | admin, active coaches, active builders, parent accounts | admin only |
| `techHomework` | admin, or an active coach with `createdBy` = self; `track` a level, `status` draft/published | admin, active coaches; active builders and parent accounts when `status == 'published'` | admin; the coach who set it |
| `techHomeworkWork/{uid}_{homeworkId}` | the active builder, `status: 'Draft'`, their own `coachId`, the homework must exist | the builder (also by id before it exists), admin, the coach in `coachId`, linked guardians | builder: work fields while Draft/Corrections, may move to Submitted; coach in `coachId` / admin: marks only (`grade`, `feedback`, `marked*`, status Submitted/Graded/Corrections) |
| `parentConversations` (TECH) | guardians linked by `techGuardianLinks` may use the Studio Desk thread too (`isDeskParent`) | | |
| `techShowcase/{buildId}` (public Tech Wall) | admin, or the build's coach | anyone | admin or the build's coach; the builder may delete (take it down) |
| `shareTokens/{buildId}` (family links) | admin, the builder, or the build's coach | same | same |
| `techChats`, `techProgress`, `techContent` | as before, but "coach" now means an active `techCoaches` doc, never a tutor | | |

Storage `techBuilds/{studentId}/{buildId}/…`: uploads by admins or an **Active** builder into one of their own builds. Reads by the builder, their **Active** coach, linked guardians and admins.

Storage `techContent/{contentId}/…` (mission study materials): uploads by admins or the **Active** coach who created that mission (the mission doc must exist first); videos up to 500 MB, documents, images and audio up to 50 MB, never HTML or JavaScript. Reads by admins and Active builders and coaches.

Guardians sign in with their `parentAccounts` identity, so a parent who already uses the Parent Portal keeps one login. Rules tests: `tests/rules/tech.rules.test.js`. Deployment order: `TECH_UPGRADE.md`.

## Exam boards and paper hand-ins

- `classTutorMay` requires the classroom's board in `tutorAccounts.boardScope` (no `boardScope` = Cambridge only). `classStudentMay` requires it to match the student's board for that subject. CBC classrooms skip the tutor check.
- Lesson, assignment and exam **reads** follow the same board and audience checks (see "Who can open school work").
- `submissions/{sid}`: admins and the classroom's tutors may create or delete a record with `handIn == 'physical'`. Students cannot.
- `students/{uid}`: a tutor who teaches the student may change only `physicalStudent`, `handInBySubject` (per subject: `physical` or `online`), `physicalSetBy` and `physicalSetAt`. Students cannot change `board`, `subjectBoards`, `activatedAt`, `physicalStudent` or `handInBySubject`, and cannot set the last two at sign-up.
- `techStudents/{uid}` create requires a non-empty `email`; the owner may update it.
- `overdueWorkState/{uid}` is written by Cloud Functions only (no client access).

## Partner schools and careers

- `schools`, `schoolPublications`, `schoolTokens`: admins read; written only by functions (`functions/schools.js`).
- `schoolSecrets`: no browser access at all. It holds the secret that signs messages to and from a school.
- `careerJobs`: the public reads jobs that are open or filled; admins read and write all of them.
- `careerApplications`: admins read; only `functions/careers.js` writes. `careerLimits` is closed to everyone. CVs (`career-files/` in Storage) have no rule, so nobody reads them directly; `careersAdmin` hands a file to an admin.
- `iboardSettings/access`: admins and tutors read, admins write. `iboards` and their `pages`: admins everything (the owner never changes); a tutor their own boards, and reading desk boards with `shared`, only while `ibTutorOk` allows that class. Students and parents: nothing.
- `lessonPlans`: a tutor their own, only while `lpOn` (iBoard on, lesson plans on, not switched off for them), and writing only for a class `ibTutorOk` allows. Admins read and delete, never write. Students and parents: nothing.
- iBoard work: `board` and `boardAt` on a hand-in (text, at most 600 KB; a student never writes a score). `boardDrafts/{uid}_{itemId}`: that student only. `boardKeys/{kid}`: the right answers; admins create, admins and tutors read, nobody edits, students never.
