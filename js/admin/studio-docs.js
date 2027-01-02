/* =========================================================
   Paisley Studio — Admin > Settings > How Paisley Studio works
   -----------------------------------------------------------
   The handbook for the Studio Desk: the parts of the system, who is who,
   and how data flows for every job (accounts, classes, homework, exams,
   attendance, notifications, Tech Studio, the IDEs, parents, live classes,
   security, developer mode, deploying). Plain Paisley look: white cards,
   teal lines, Quicksand; diagrams are drawn in SVG and animate in when they
   scroll into view (still with reduced motion).

   StudioDocs.mount(host) -> { destroy() }
   Keep it true: when a flow changes, change its section here too.
========================================================= */
(function (g) {
  'use strict';
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  /* ---------- Diagrams ----------
     nodes: [id, x, y, w, h, title, sub, kind]   kind: '' | 'hub' | 'warm' | 'dark'
     edges: [from, to, label, opts]               opts: { side: 'h'|'v', dash: true } */
  var DID = 0;
  function diagram(spec) {
    var id = 'sd' + (++DID), W = spec.w, H = spec.h, N = {};
    spec.nodes.forEach(function (n) { N[n[0]] = { x: n[1], y: n[2], w: n[3], h: n[4], t: n[5], s: n[6] || '', k: n[7] || '' }; });
    function port(a, b, side) {
      var ax = a.x + a.w / 2, ay = a.y + a.h / 2, bx = b.x + b.w / 2, by = b.y + b.h / 2;
      var horiz = side ? side === 'h' : Math.abs(bx - ax) * (H / W) > Math.abs(by - ay) * 0.9;
      if (horiz) {
        var x1 = bx > ax ? a.x + a.w : a.x, x2 = bx > ax ? b.x : b.x + b.w, mx = (x1 + x2) / 2;
        return { d: 'M' + x1 + ' ' + ay + ' C' + mx + ' ' + ay + ' ' + mx + ' ' + by + ' ' + x2 + ' ' + by, lx: mx, ly: (ay + by) / 2 };
      }
      var y1 = by > ay ? a.y + a.h : a.y, y2 = by > ay ? b.y : b.y + b.h, my = (y1 + y2) / 2;
      return { d: 'M' + ax + ' ' + y1 + ' C' + ax + ' ' + my + ' ' + bx + ' ' + my + ' ' + bx + ' ' + y2, lx: (ax + bx) / 2, ly: my };
    }
    var edges = spec.edges.map(function (e, i) {
      var o = e[3] || {}, p = port(N[e[0]], N[e[1]], o.side);
      var lab = e[2] ? '<g class="sd-elab" style="--d:' + (0.35 + i * 0.12).toFixed(2) + 's"><rect x="' + (p.lx - e[2].length * 3.2 - 7) + '" y="' + (p.ly - 10) + '" width="' + (e[2].length * 6.4 + 14) + '" height="20" rx="10"/><text x="' + p.lx + '" y="' + (p.ly + 4) + '">' + esc(e[2]) + '</text></g>' : '';
      return '<path id="' + id + 'e' + i + '" class="sd-edge' + (o.dash ? ' dash' : '') + (o.warm ? ' warm' : '') + '" d="' + p.d + '" marker-end="url(#' + id + 'arr' + (o.warm ? 'w' : '') + ')" style="--d:' + (0.2 + i * 0.12).toFixed(2) + 's"/>' +
        (o.dash ? '' : '<circle class="sd-dot' + (o.warm ? ' warm' : '') + '" r="3.6"><animateMotion dur="' + (2.4 + (i % 3) * 0.5) + 's" repeatCount="indefinite" begin="' + (i * 0.35).toFixed(2) + 's"><mpath href="#' + id + 'e' + i + '"/></animateMotion></circle>') + lab;
    }).join('');
    var nodes = spec.nodes.map(function (n, i) {
      var v = N[n[0]], cx = v.x + v.w / 2;
      return '<g class="sd-node ' + v.k + '" style="--d:' + (i * 0.09).toFixed(2) + 's;transform-origin:' + cx + 'px ' + (v.y + v.h / 2) + 'px"><rect x="' + v.x + '" y="' + v.y + '" width="' + v.w + '" height="' + v.h + '" rx="12"/>' +
        '<text class="t" x="' + cx + '" y="' + (v.y + (v.s ? v.h / 2 - 3 : v.h / 2 + 5)) + '">' + esc(v.t) + '</text>' +
        (v.s ? '<text class="s" x="' + cx + '" y="' + (v.y + v.h / 2 + 13) + '">' + esc(v.s) + '</text>' : '') + '</g>';
    }).join('');
    return '<figure class="sd-fig"><svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(spec.label) + '"><defs>' +
      '<marker id="' + id + 'arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#55BFB3"/></marker>' +
      '<marker id="' + id + 'arrw" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#F39C12"/></marker></defs>' +
      edges + nodes + '</svg>' + (spec.caption ? '<figcaption>' + esc(spec.caption) + '</figcaption>' : '') + '</figure>';
  }
  function table(head, rows) {
    return '<div class="sd-tw"><table class="sd-tb"><thead><tr>' + head.map(function (h) { return '<th>' + esc(h) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      rows.map(function (r) { return '<tr>' + r.map(function (c, i) { return '<td' + (i === 0 ? ' class="k"' : '') + '>' + c + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>';
  }
  function steps(list) {
    return '<ol class="sd-steps">' + list.map(function (s, i) { return '<li style="--d:' + (i * 0.07).toFixed(2) + 's"><span class="n">' + (i + 1) + '</span><div><b>' + s[0] + '</b>' + (s[1] ? '<p>' + s[1] + '</p>' : '') + '</div></li>'; }).join('') + '</ol>';
  }
  function facts(list) { return '<ul class="sd-facts">' + list.map(function (f) { return '<li><i class="fas fa-check"></i><span>' + f + '</span></li>'; }).join('') + '</ul>'; }
  function note(txt, icon) { return '<div class="sd-note"><i class="fas ' + (icon || 'fa-lightbulb') + '"></i><div>' + txt + '</div></div>'; }
  function code(s) { return '<code>' + esc(s) + '</code>'; }

  /* ---------- The handbook ---------- */
  var SECTIONS = [
    { id: 'overview', icon: 'fa-compass', title: 'The big picture', lead: 'Paisley Studio is a tutoring school website and learning system on Google Firebase. Three parts work together.',
      body: function () {
        return diagram({ label: 'System map', w: 900, h: 340, caption: 'Every page talks straight to the database. The database decides who may read or write; functions do the work no browser may do.',
          nodes: [
            ['web', 20, 135, 170, 64, 'Web pages', 'Hosting · no build step', 'hub'],
            ['auth', 260, 20, 170, 56, 'Sign-in', 'Firebase Auth'],
            ['fs', 260, 135, 170, 64, 'Firestore', 'data + security rules', 'hub'],
            ['st', 260, 260, 170, 56, 'Storage', 'files, pictures, PDFs'],
            ['fn', 500, 135, 170, 64, 'Cloud Functions', 'Node 22 · triggers + calls', 'hub'],
            ['mail', 730, 40, 150, 56, 'Email', 'SMTP, branded'],
            ['bell', 730, 135, 150, 64, 'Bells', 'in-app notifications'],
            ['live', 730, 260, 150, 56, 'Live classes', 'Cloudflare Worker', 'dark']
          ],
          edges: [['web', 'auth', 'signs in'], ['web', 'fs', 'reads / writes'], ['web', 'st', 'uploads'], ['fs', 'fn', 'triggers'], ['fn', 'mail', ''], ['fn', 'bell', ''], ['web', 'live', 'joins', { dash: true }]]
        }) +
        table(['Part', 'What it is', 'Where'], [
          ['Website and portals', 'Plain HTML pages with their own scripts. Firebase is loaded from Google (the compat SDK). Nothing is compiled: a changed file is live once hosting is deployed.', code('/') + ' (repo root), ' + code('js/')],
          ['Cloud Functions', 'Server code. Runs when data changes (triggers), on a timer (sweeps, reminders) or when a page calls it (callables). Sends every email.', code('functions/')],
          ['Realtime worker', 'Creates the video rooms for live classes (Cloudflare RealtimeKit).', code('paisley-realtime-worker/')]
        ]) +
        note('Roles are never a field someone can change. A person is an admin, tutor, student or parent because their account id sits in that collection: ' + code('admins') + ', ' + code('tutorAccounts') + ', ' + code('students') + ', parent links. The security rules check exactly that.', 'fa-key');
      } },
    { id: 'portals', icon: 'fa-door-open', title: 'Portals and people', lead: 'Each kind of person has their own portal: a login page and a dashboard.',
      body: function () {
        return table(['Portal', 'Who', 'Address'], [
          ['Studio Desk', 'Admins. Everything: students, classes, homework, exams, attendance, Tech Studio, settings.', code('/admin')],
          ['Tutor', 'Tutors. Teach the subjects and years in their teaching list, mark work, take registers.', code('/tutor')],
          ['Student (online)', 'Online students. Classes, homework, exams, attendance, results.', code('/student')],
          ['Remote', 'Remote learners: the same curriculum, their own portal.', code('/remote')],
          ['Self-led', 'Learners with no live classes or timetable: they see only what the Studio Desk sends them, and get a tutor only when they ask.', code('/selfled')],
          ['Tuition (CBC)', 'CBC tuition students.', code('/tuition')],
          ['Parent', 'Parents of school students: progress, results, messages, newsletter.', code('/parent')],
          ['Tech Studio', 'Builders (coding, AI, music...). Classes by level, practice, projects.', code('/tech/login')],
          ['Tech coach', 'Coaches of builders.', code('/tech/coach')],
          ['Tech guardian', 'Families of builders.', code('/tech/parent')]
        ]) +
        facts([
          'A student’s ' + code('studentType') + ' picks their portal: none = online, ' + code('remote') + ', ' + code('selfled') + ', ' + code('tuition') + ', ' + code('tech') + '. Only admins set it.',
          'One login can hold several accounts (for example a student who is also a builder). The page asks which one to open.',
          'Tech Studio is a separate system with its own people: builders, coaches and guardians, not students and tutors.'
        ]);
      } },
    { id: 'accounts', icon: 'fa-user-plus', title: 'Accounts: from sign-up to active', lead: 'Nobody gets in on their own say-so.',
      body: function () {
        return steps([
          ['Someone applies or signs up', 'Enrolment form, tutor application or a portal sign-up. The account starts as <b>Pending</b>, which grants nothing.'],
          ['The Studio Desk checks it', 'In Enrolments, Tutor Applications or Student Management.'],
          ['An admin activates it', 'Status becomes <b>Active</b>. Functions react to that change: welcome emails, parent access, a fresh start (class work posted before ' + code('activatedAt') + ' is not shown or reminded about).'],
          ['Parents are linked', code('parentStudentLinks') + ' joins a parent to a child; parent access is rebuilt automatically from it.']
        ]) +
        note('Only admins or the server may set ' + code('status') + ' or ' + code('studentType') + '. The rules refuse it from anyone else.', 'fa-shield-halved');
      } },
    { id: 'classes', icon: 'fa-chalkboard', title: 'Classes, lessons and who sees them', lead: 'Content is made once and reaches each audience only when it is published to it.',
      body: function () {
        return diagram({ label: 'Publishing flow', w: 900, h: 300, caption: 'Content waits as a draft until it is published to an audience. Students only ever query what is posted to them.',
          nodes: [
            ['make', 20, 40, 170, 60, 'Admin creates', 'lesson, homework, exam'],
            ['pub', 255, 40, 205, 60, 'publishClassroomContent', 'the only way out', 'hub'],
            ['aud', 520, 40, 170, 60, 'audiences', 'online · remote · tutors'],
            ['stu', 740, 20, 140, 50, 'Students', 'see it'],
            ['par', 740, 90, 140, 50, 'Parents', 'see it'],
            ['tut', 260, 190, 190, 60, 'Tutor releases', 'tutorReleaseWork'],
            ['rel', 520, 190, 170, 60, 'releasedTo', 'named students'],
            ['note', 740, 190, 140, 60, 'Bell + email', 'once per person', 'warm']
          ],
          edges: [['make', 'pub', ''], ['pub', 'aud', 'sets'], ['aud', 'stu', ''], ['aud', 'par', ''], ['tut', 'rel', 'adds'], ['rel', 'stu', ''], ['pub', 'note', 'notifies', { warm: true }]]
        }) +
        facts([
          'Curriculum lives under ' + code('classrooms/{class}/topics/{topic}/') + ': lessons, assignments (with submissions) and exams (with attempts).',
          'Each item carries ' + code('audiences') + ' { online, remote, selfled, tutors }, ' + code('publication') + ' and ' + code('releasedTo') + '. Tutors cannot create curriculum; they release posted work to their own students.',
          '<b>Rules are not filters.</b> Every list a portal loads asks for its own audience (for example ' + code('audiences.online == true') + '), or the whole query is refused.',
          'Exam boards: a class has a board (none = Cambridge). Students follow their subject’s board; tutors teach the boards in their teaching list.',
          'Work is always listed in the same order: the number in the title, then the title, then the oldest first.'
        ]);
      } },
    { id: 'selfled', icon: 'fa-compass', title: 'Self-Led Students', lead: 'A programme of its own: the same school work, sent by the Studio Desk.',
      body: function () {
        return steps([
          ['Find a student', 'Students are grouped by Year; press a Year to fold it. Press Active, Not signed in yet or Suspended to see only those. <b>More</b> on a student has Resend invitation and Suspend.'],
          ['Admit', 'Self-Led Students > Students > Admit. The student (and a parent, if you add one) gets an invitation and chooses a password.'],
          ['Send work', 'Classroom & Homework > Send work lists the school’s lessons, homework and exams. Tick what they should get. “Post to All” elsewhere never reaches them.'],
          ['What they see', '<b>My Plan</b>: what to do next, deadlines, a card for each subject with progress and average mark, work handed in, and the latest marks.'],
          ['Their timetable', 'In <b>My Timetable</b> the student lets Paisley plan the week by priority, or plans it alone. It is private to the student and uses the due dates you set, so give homework and exams a date.'],
          ['Mark', 'Homework & marking and Exams & marking show their hand-ins. Posted content has <b>Take back</b>, which removes an item from self-led students only.'],
          ['Report cards', 'Generated here, apart from the school’s. The desk completes subjects that have no tutor.'],
          ['Tutor requests', 'A student or parent asks; you assign a tutor for that subject or decline with a note. They are told either way.']
        ]) +
        note('They have no live classes, class links, timetable or attendance. The database rules hold them to what was sent, not only the page.', 'fa-shield-halved');
      } },
    { id: 'desk-app', icon: 'fa-mobile-screen-button', title: 'Studio Desk on your phone', lead: 'The installed app, its menu and its updates.',
      body: function () {
        return table(['Part', 'What it does'], [
          ['Menu', 'Press the three lines to open it. Close it with the cross, a press beside it or a swipe to the left. Press a section name to fold it. Search at the top finds pages, students, applicants and messages (Ctrl K). A yellow dot on a folded section means something in it is waiting.'],
          ['Updates', 'The app checks when you open it and every five minutes. When there is an update, press Update at the top of the page, or open Settings, General. If you come back after ten minutes and nothing was typed or left open, it updates by itself.'],
          ['Spam', 'Robots are refused at the public forms. Doubtful ones wait 30 days in Messages, Spam, with the reason. Not spam puts one back; Spam, block sender stops a person for good.'],
          ['Light and dark', 'Press the moon or sun at the top, or choose in Settings, General. It can also follow the device. Each device keeps its own choice. Boards and papers stay white.'],
          ['What is new', 'In Settings, General. A yellow dot beside Settings means there is something you have not read.'],
          ['Notifications', 'Switch them on in Settings, General, once on each phone or laptop. You then hear about an update within about half an hour, even when the app is closed. On iPhone, add the app to the Home Screen first.']
        ]);
      } },
    { id: 'resource-bank', icon: 'fa-layer-group', title: 'Learning Resources', lead: 'Exam questions, past papers and marking schemes. Resources has two cards: Learning Resources, and Resource Labs with the subject folders and conversations.',
      body: function () {
        return table(['Part', 'What it does'], [
          ['Filters', 'Choose the curriculum (British or CBC), key stage, year or grade and exam board, or search for a subject or topic. Subjects with nothing in them are folded away at the bottom.'],
          ['Exam Maker', 'Other schools, tutors and parents make exams at paisleystudio.online/exam-maker with their own logo. They can use only what you open here. Open only questions that Paisley Studio wrote, never past papers from an exam board. Who is using it lists every workspace, and Block closes one.'],
          ['Starter packs', 'Original Paisley Studio questions, ready to add. They arrive hidden from tutors and marked Not checked yet. Look each one over, then press Mark checked.'],
          ['Upload PDF', 'Open a subject and press Upload PDF. Add your question papers and marking schemes together, as many as you like. The system cuts out each question with its diagrams, finds its answer and gives it a topic. Look over every cut: Cut divides one, Join puts two together, and Keep leaves one out. Scans work too, but take longer. Pages that are upside down, sideways or a little crooked are turned the right way by themselves.'],
          ['To assign and Assigned', 'New questions wait in To assign. Press Put in a topic, or tick many and press Keep the topics shown, and they move to Assigned, listed by topic. Move back to assign undoes it. A topic you type while uploading counts as assigned.'],
          ['Also show in', 'One question and its answer can appear in other years, key stages and exam boards. Tick them when you assign it, or press Also show in later. It stays one question, so an edit shows everywhere.'],
          ['What is read', 'Questions are found by their number, 1, 2, 3, then split into (a), (b) and (c), and diagrams stay with them. The cover, instructions, page numbers, margins, blank pages and copyright notes are left out. A marking scheme is read only from its table: Question, Answer, Marks and Partial Marks. The numbers and letters lead, so 3(b) in the scheme goes to 3(b) in the paper.'],
          ['Do they match', 'After reading, the screen says if every number, letter and mark agrees. A question that does not agree with its answer has a yellow label saying why. Check those before you save.'],
          ['Preview', 'Before saving an upload, in Draw from Resource Bank, and on the homework form. It shows the finished homework or its marking scheme. Nothing is saved or sent by looking.'],
          ['Managing questions', 'In Questions, tick questions or Select all, then delete them, change their topic, change their year or board, or preview them. In Uploads, rename or delete whole papers. Homework and exams already made never change.'],
          ['Who wrote them', 'Say if the questions are ours or someone else\u2019s. For someone else\u2019s, their licence must allow us to store them and give them to students, and their name is printed under each question.'],
          ['Searching', 'Search with a word or an idea. Human body also finds questions about the heart, lungs and kidneys.'],
          ['Exam questions', 'By subject, year, exam board and topic. Make a branded PDF of the questions or the marking scheme. Add, edit or delete questions.'],
          ['Past papers', 'Paisley Studio practice papers, and past papers from the exam boards. Board papers keep their own name and look. Link to them, or upload a file only if we are allowed to share it.'],
          ['Links', 'Each topic can link to pages on other sites, such as Save My Exams. People open them with their own login. Do not copy their questions into the bank or put our name on them.'],
          ['Who sees it', 'Only the Studio Desk sees the question bank. Tutors see their folders, the marking schemes you release and their conversations. Students see none of it.'],
          ['Draw from Resource Bank', 'In a homework or exam form. Papers are on the left with how many questions you took from each, and you can take from as many papers as you like. Press a question to add it. Filter by topic, marks, answers, year or board, or search. Full screen gives you the whole display. The paper and its marking scheme build themselves on the right.'],
          ['Releasing the marking scheme', 'After Save and choose who gets it, tick the marking scheme to put it in the tutors\u2019 Resources. For an exam it starts unticked, so answers stay back until you release them. You can also release it later in the subject, under Marking schemes.'],
          ['Save draft', 'Keeps a homework or exam without sending it to anyone. Save and choose who gets it saves it, then asks which students and tutors. Nobody is told before you press Send.']
        ]);
      } },
    { id: 'iboard', icon: 'fa-chalkboard-user', title: 'Paisley iBoard', lead: 'Teaching boards by subject and class, saved page by page.',
      body: function () {
        return table(['Part', 'What it does'], [
          ['Boards', 'Choose a subject and a class, then open a board. It has pages, a pen, a highlighter, an eraser and typed notes, and everything saves by itself.'],
          ['Settings', 'Which subjects and Years are in iBoard, which are open to tutors, and a switch for each tutor. A change reaches tutors at once.'],
          ['Tutors', 'See iBoard only when it is on for a class they teach. They keep their own boards, and can view and copy desk boards marked Show to tutors.'],
          ['Lesson plans', 'In Settings, switch on Lesson plans for tutors. Each tutor also has their own switch. Tutors with iBoard then see Lesson Plan in their menu. They choose a day, make the steps, and pick diagrams, shapes, formulas, calculators and questions for each step. Teach opens a board with every page set out and those tools at the side, ready to share in Google Meet. The Lesson plans tab here shows every tutor\u2019s plans, with their notes.'],
          ['Where things are', 'The pens, eraser, colour and undo are always on show. Add opens diagrams, formulas, calculators and circuit parts. The three dots at the top right hold paper, zoom, clear and delete. The dots beside a selected figure hold the rest of what it can do.'],
          ['Maths figures', 'Draw a rough shape, cube, cylinder, cone, frustum or sphere with the smart pen and it becomes perfect. If the pen is not sure, a small box offers the closest shapes to choose from. Then type its sizes and press Working for the volume. Or type 3 x 6 x 4 cm, frustum 6 x 3 x 8 cm, circle 5, or y = x^2 - 2x - 3. Select a figure to move it, change its sizes, or show its working.'],
          ['Two equations', 'Type them with a semicolon between, or paste a whole worksheet. Each question gets a page with its graph and working.'],
          ['Questions in words', 'Paste the whole question, such as Find where the curve y = x^2 + 3x - 4 meets the line y = 2x + 2, or A 1200 kg car accelerates at 3 m/s², find the force. The board shows the graph or figure and every step. Give every number its unit. If it is not sure, it says so and does not guess.'],
          ['Formulas', 'Press Add, then Formulas, for the maths and physics sheets, by topic. Board puts one on the page. Work it out opens its calculator.'],
          ['Diagrams', 'Press Add, then Diagrams. Dry cells, circuits, atoms, molecules, apparatus, cells and more. Press Switch on or Move to bring one to life, or Labels to hide the names.'],
          ['Formulas and particles', 'Formula cards with every symbol explained, moles and relative formula mass worked out, labelled energy levels, body systems, rays and lenses. In circuits, turn the cell around and the current turns too.'],
          ['Circuit', 'Press Add, then Circuit parts. Drag cells, lamps, switches and meters onto the board and join them with Wire. Close the switch and the lamps light if the circuit works. With this open, the smart pen reads hand-drawn symbols too.'],
          ['Work for students', 'In a homework or lesson form, tick Paisley iBoard and press Open the iBoard. Add labels, circuits, shapes, answers or working, then press Use this board. Try it as a student shows what they will see.'],
          ['Checking', 'Labels, circuits, shapes and typed answers are checked automatically. Switch off Students can check their own work for a test. Working is for the tutor to mark.'],
          ['Marking', 'Press iBoard beside a hand-in to see it checked, then Mark it. The score offered is a suggestion.'],
          ['Exams and quizzes', 'Make one on the iBoard turns board pages into an exam paper. Draw it on the iBoard makes the picture for a quiz question.'],
          ['Bigger', 'Full screen gives the whole display to the board.'],
          ['Bin', 'A deleted board waits in the Bin until it is put back or deleted for good. Switching iBoard off never deletes anything.']
        ]) +
        note('Students never open the teaching boards. They only have the board inside work you set. The database rules check every switch as well as the page.', 'fa-circle-info');
      } },
    { id: 'homework', icon: 'fa-book-open', title: 'Homework, classwork and marking', lead: 'From posted to marked, with reminders on the way.',
      body: function () {
        return diagram({ label: 'Homework lifecycle', w: 900, h: 250, caption: 'Renew sends marked work back for corrections and keeps the earlier round in its history.',
          nodes: [
            ['post', 20, 90, 140, 60, 'Posted', 'bell + email'],
            ['due', 200, 20, 150, 56, 'Reminders', 'due soon, overdue', 'warm'],
            ['sub', 200, 150, 150, 60, 'Handed in', 'online or on paper'],
            ['mark', 400, 150, 150, 60, 'Marked', 'Ink grader, PDF'],
            ['ren', 600, 40, 150, 60, 'Renew', 'Corrections + renewedAt'],
            ['done', 740, 150, 140, 60, 'Graded', 'results to family', 'hub']
          ],
          edges: [['post', 'due', '', { dash: true }], ['post', 'sub', ''], ['sub', 'mark', ''], ['mark', 'done', ''], ['mark', 'ren', 'not yet'], ['ren', 'sub', 'again', { side: 'v' }]]
        }) +
        facts([
          'Students hand in online (files) or on paper, per subject (' + code('handInBySubject') + '). Paper subjects get no upload reminders; staff record the paper hand-in.',
          'Each student is IGCSE or GCSE (' + code('qualification') + ', set in Manage Student; missing means IGCSE). GCSE students follow the same classes and work but sit no school exams: class-wide exams, exam reminders, exam timetables and report cards leave them out. An exam given to a GCSE student by name (Send to students, Only students I pick) still reaches them.',
          'Marking writes on the work itself (Ink grader) and saves a PDF.',
          'Renew reopens marked work as <b>Corrections</b> with ' + code('renewedAt') + '; the earlier round goes into ' + code('history') + '.',
          'Timed jobs send due-soon, overdue and grace notices, a digest of overdue work, and exam reminders to parents.',
          'The admin’s work screens are a separate copy (' + code('publish-helpers.js') + ' overrides ' + code('work-helpers.js') + '), so staff-screen changes go in both.'
        ]);
      } },
    { id: 'exams', icon: 'fa-file-pen', title: 'Exams', lead: 'Set, sat under watch, marked.',
      body: function () {
        return steps([
          ['Made', 'By hand or imported from a PDF (the importer reads it with AI and builds questions).'],
          ['Published', 'Through the same publishing as homework, to the right audiences and board.'],
          ['Delivered', 'An exam can have several papers. Students get a bell and an email (no paper), each parent gets every paper attached, tutors are told to get ready to mark. Every person has a row in ' + code('examDeliveries') + ' that is marked sent only when the email really went out; anything that failed is retried every 5 minutes (' + code('examDeliverySweep') + ') and the retry says it is a resend.'],
          ['Sat', 'In ' + code('student/exam.html') + '. Leaving the page or switching tabs is recorded as an integrity event (' + code('recordViolation') + ').'],
          ['Marked and returned', 'Results reach the student and the family; reminders go to parents before the exam.']
        ]) + note('<b>Guardian Diary.</b> Parents see every piece of work by subject and press Mark as seen, once when it is set and again when it is marked, and may comment. Tutors and the Studio Desk see who checked what in Guardian Diary; comments ring their bells. Records: ' + code('guardianDiary') + '.') + note('AI exams keep a mirrored ' + code('exams/{id}') + ' document so the exam page and violation recording keep working.') + note('<b>Report cards.</b> Exam Management > Report cards. The desk presses Generate report cards for an exam series (type and dates); every active student gets a card with a row per subject, marks filled in from the graded exams. Each subject’s tutor (from the student’s subject tutors) checks the grade, types or handwrites a comment and signs once: the signature goes on all their subjects for that student. Save moves on to their next subject; Submit sends all their finished subjects at once. A paper not yet graded must be graded first; a subject with no exam can take a score the tutor types in, graded automatically. The desk can change any detail of a period, including its exam dates, with Edit details. A student who did not do the exams at all is taken off the period with Did not do exams on their row: the card goes completely and Update students and marks never brings it back (the period lists removed students, with Restore). The Principal adds remarks, signs and stamps (one by one, or Sign and stamp all ready), then Release report cards sends every finished card at once: students and parents get a bell and an email with the PDF, and the card stays in their Exams tab. Failed emails are retried (' + code('reportCardDeliveries') + '). Close a period when it is over; the next exams get a new one.');
      } },
    { id: 'attendance', icon: 'fa-clipboard-user', title: 'Attendance', lead: 'Registers are built from the timetable; every change goes through functions.',
      body: function () {
        return diagram({ label: 'Attendance flow', w: 900, h: 230, caption: 'No browser writes attendance. A sweep every 5 minutes opens, locks and finalises registers.',
          nodes: [
            ['tt', 20, 85, 150, 60, 'Timetable', 'Nairobi time'],
            ['reg', 210, 85, 150, 60, 'Register', 'per lesson', 'hub'],
            ['in', 400, 20, 150, 56, 'Check-in', 'student'],
            ['conf', 400, 150, 150, 60, 'Tutor confirms', 'in class / not'],
            ['sub', 590, 85, 140, 60, 'Submitted', 'after the lesson'],
            ['out', 760, 85, 120, 60, 'Strikes', 'late, absent', 'warm']
          ],
          edges: [['tt', 'reg', 'builds'], ['reg', 'in', ''], ['reg', 'conf', ''], ['in', 'sub', ''], ['conf', 'sub', ''], ['sub', 'out', 'notices', { warm: true }]]
        }) +
        facts([
          'Later than 15 minutes after the start is late. One strike per lesson, counted per period (default: the academic year from September).',
          'Students who are not registered are "unaccounted", never absent, until a tutor or the desk decides.',
          'A register still open after its lesson locks marking in that subject until it is submitted or auto-submitted.',
          'Tutors may edit rows until 15 minutes after the end; then the register is final and absences are notified.',
          'Roll call can be switched off in Attendance > Settings (' + code('attendanceSettings/rollcall') + '). While it is off, tutors and students see no registers, pop-ups or Rollcall button, no strikes are given, and registers still open when it was switched off are cancelled. Past attendance stays. Switching it on starts again from the next lesson.',
          'Facial recognition is optional and off by default. It runs on the device and on Firebase only, never stores a picture, and compares only with the signed-in person.'
        ]);
      } },
    { id: 'notify', icon: 'fa-bell', title: 'Notifications and email', lead: 'Every bell and every email comes from one place, and nobody is told twice.',
      body: function () {
        return table(['Where', 'What', 'Who sees it'], [
          [code('personalNotifications'), 'Bells in the school portals (students, parents, tutors, admins).', 'The person it is for'],
          [code('techNotifications'), 'Bells in Tech Studio; tab bubbles count them.', 'Builders, coaches, guardians, desk'],
          [code('attendanceNotifications'), 'Attendance notices with their email delivery state (pending, sent, failed, held).', 'The person, their family, admins'],
          ['Email', 'Sent by functions through SMTP; each email is branded for its programme (online, remote, tuition, tech, staff).', 'Inboxes']
        ]) +
        facts([
          'Notification ids are worked out from the event, so a retried trigger writes the same document and never sends twice.',
          'SMTP details are secrets in Cloud Functions, never in the code.',
          'Icons, never emoji, everywhere: pages, bells, emails. Emails use small Font Awesome pictures from ' + code('img/email-icons/') + '.'
        ]);
      } },
    { id: 'tech', icon: 'fa-wand-magic-sparkles', title: 'Paisley Tech Studio', lead: 'A studio inside the school with its own people, levels and projects.',
      body: function () {
        return diagram({ label: 'Tech Studio classes', w: 900, h: 220, caption: 'Classes are levels behind padlocks; lessons open one after another.',
          nodes: [
            ['lvl', 20, 80, 150, 60, 'Skill level', 'three levels'],
            ['cls', 210, 80, 140, 60, 'Classes', 'Level 1 open', 'hub'],
            ['les', 390, 80, 140, 60, 'Lessons', 'videos, quiz, practice'],
            ['work', 570, 20, 150, 56, 'Class work', 'IDE or writing pad'],
            ['quiz', 570, 145, 150, 56, 'Quiz', 'marked on the server'],
            ['pass', 760, 80, 120, 60, 'Passed', 'Unlock next', 'warm']
          ],
          edges: [['lvl', 'cls', ''], ['cls', 'les', ''], ['les', 'work', ''], ['les', 'quiz', ''], ['work', 'pass', 'coach allows'], ['quiz', 'pass', '']]
        }) +
        facts([
          'People: builders ' + code('techStudents') + ', coaches ' + code('techCoaches') + ', guardians linked through ' + code('techGuardianLinks') + '. School students can be admitted on the same login.',
          'A class’s next level opens when the builder presses Unlock on the passed class before it; the server alone records passing.',
          'Quiz answers live only in a private key document; ' + code('submitTechQuiz') + ' marks on the server.',
          'Class work is handed in as ' + code('techLessonWork') + ', with a picture of the work for the family. The coach marks it, then presses Allow next lesson.',
          'Coaches and admins prepare lessons as drafts and send them with Publish the class: one bell and one email per builder for the lot.'
        ]);
      } },
    { id: 'ide', icon: 'fa-code', title: 'The IDEs and publishing on review', lead: 'Paisley VS Code for everyone, the Advanced IDE for those who graduated to it.',
      body: function () {
        return diagram({ label: 'Publishing on review', w: 900, h: 210, caption: 'A builder never publishes alone: a coach or the desk looks first.',
          nodes: [
            ['b', 20, 75, 150, 60, 'Builder', 'presses Share'],
            ['req', 210, 75, 160, 60, 'Publish request', 'publishState'],
            ['rev', 410, 75, 160, 60, 'Coach or desk', 'run it, decide', 'hub'],
            ['fn', 610, 20, 150, 56, 'Function', 'makes the copy'],
            ['no', 610, 140, 150, 56, 'Not yet', 'note to builder', 'warm'],
            ['link', 790, 20, 100, 56, 'Link', '/tech/p/…']
          ],
          edges: [['b', 'req', ''], ['req', 'rev', ''], ['rev', 'fn', 'approve'], ['rev', 'no', 'decline', { warm: true }], ['fn', 'link', '']]
        }) +
        facts([
          '<b>Paisley VS Code</b> (' + code('js/tech/code-lab.js') + ') builds web pages and runs Python, Java, C, C++ and PHP. Programs run in a sealed sandbox, never on the Paisley site itself; Java goes to a separate runner service.',
          'Unsaved work is kept in the browser until the save lands, and offered back if it never did.',
          'Uploads are checked by their real contents: a script named like a picture is refused in the browser and deleted on the server.',
          'Class work can be shared once a coach or admin switches publishing on for the lesson or its class. Practice projects can be shared once the desk switches it on in Tech Studio > Controls.',
          'The bootcamp on the public Tech page is written in Tech Studio > Bootcamp: name, dates, price and key dates. It leaves the page by itself the day after it ends.',
          'The <b>Advanced IDE</b> is behind the switch in Tech Studio > Controls. Intermediate and expert builders can get it by level; beginners never do: when one graduates, their coach gives it in the Coach portal (Builders, then the builder) or the desk picks them by name. The Practice lab shows only Paisley VS Code; builders who have the Advanced IDE open it from Home or from its button inside Paisley VS Code.',
          'The public page (' + code('/tech/p/…') + ') shows what was made, never the code: a website appears live in a browser frame whose address is the share link, and a program gets one Run button and its output. The Paisley banner with the maker’s first name and the “Learn this at Paisley” line stay on every page.',
          'Published work stays live: saves refresh the public copy. Take it down and the link stops.'
        ]);
      } },
    { id: 'parents', icon: 'fa-people-roof', title: 'Parents and families', lead: 'Families see their own children only.',
      body: function () {
        return facts([
          'School parents use ' + code('/parent') + ': results, homework, attendance, messages with the desk, and the newsletter.',
          'Tech guardians use ' + code('/tech/parent') + ', designed like the parent portal.',
          'Ads (on the parent Overview) and newsletters are admin-only, in Ads & Newsletter. Newsletters send once per parent and respect opt-outs.'
        ]) + note('A parent can read a child’s record only through a link the desk made. The rules check the link on every read.', 'fa-shield-halved');
      } },
    { id: 'live', icon: 'fa-video', title: 'Live classes', lead: 'Video rooms made on demand.',
      body: function () {
        return steps([
          ['Scheduled', 'On the timetable or in Live Classes; students and families are told.'],
          ['Room made', 'The page asks the Cloudflare worker, which creates a RealtimeKit meeting with a secret token kept on Cloudflare.'],
          ['Joined', 'Students join from their portal; attendance check-in runs beside it.']
        ]);
      } },
    { id: 'security', icon: 'fa-shield-halved', title: 'Security', lead: 'The database rules are the lock on every door.',
      body: function () {
        return facts([
          code('firestore.rules') + ' is the source of truth for who may read and write what; ' + code('FIRESTORE_RULES.md') + ' describes it.',
          'A hand-in opens only for the student, their linked parent, tutors of that subject and the Studio Desk. Homework and lessons open only for the class they were sent to.',
          'Storage rules guard files the same way. Uploads into the IDEs are checked again by ' + code('checkTechUpload') + '.',
          'Student code never runs on the Paisley origin: it runs in an opaque sandbox with no access to cookies or the database.',
          'Secrets (SMTP, service keys, runner keys) live in Cloud Functions secrets or server-only documents no client can read.',
          'Marks and answers never travel to the browser before they should: quiz keys are private, marking happens on the server.'
        ]);
      } },
    { id: 'schools', icon: 'fa-school', title: 'Partner schools and careers', lead: 'Other schools teach Paisley\'s content from their own systems.',
      body: function () {
        return table(['Step', 'What happens'], [
          ['Sign the school', 'Schools > Add a school: its Years, subjects, board and grading. Choose how long its token lasts: 3 or 6 months, 1, 2, 5 or 10 years, any other length, or an exact date. The token is shown once. The school\'s administrator pastes it into their own system.'],
          ['Send', 'Send the class structure and report form first, then lessons, homework, exams and resources. Suggested next follows Paisley\'s topic order; Autopilot sends it by itself when switched on.'],
          ['The school releases', 'Its administrator releases what arrived to the teachers of each class.'],
          ['Follow', 'Progress by class shows lessons taught and how long the rest will last. Only counts and dates come back.'],
          ['Tokens', 'Schools > Tokens lists every school\'s token: when it was made, when it ends and its status. Change the end date at any time, and the school does nothing. On the end date the school is disconnected by itself: it keeps what it already released to teachers and gets nothing new until you renew. End now stops a token for good.'],
          ['Suspend', 'Stops delivery and closes the files until you resume.'],
          ['Careers', 'Post tutor jobs under Careers, with your own questions if you like. People apply on the careers page. The Applicants tab has every answer and the CV: move someone to a new stage, email them, add notes. Marking someone Hired takes a position, and the last one marks the job filled.']
        ]) +
        note('The connection secret is in ' + code('schoolSecrets') + ', which no browser can read. A new token disconnects the old one.', 'fa-circle-info');
      } },
    { id: 'devmode', icon: 'fa-screwdriver-wrench', title: 'Developer mode', lead: 'Two switches for working on the live system safely.',
      body: function () {
        return diagram({ label: 'How the freeze decides', w: 900, h: 240, caption: 'Admins and your test accounts always receive. Held items are listed, never sent later.',
          nodes: [
            ['ev', 20, 90, 140, 60, 'Something happens', 'class posted, mark...'],
            ['fn', 200, 90, 150, 60, 'Function', 'about to tell people'],
            ['chk', 390, 90, 150, 60, 'Freeze check', 'area · person', 'hub'],
            ['send', 590, 20, 150, 56, 'Sent', 'bell + email'],
            ['hold', 590, 160, 150, 56, 'Held', 'listed in Settings', 'warm'],
            ['ok', 770, 20, 110, 56, 'Test accounts', 'and admins']
          ],
          edges: [['ev', 'fn', ''], ['fn', 'chk', ''], ['chk', 'send', 'not frozen'], ['chk', 'hold', 'frozen', { warm: true }], ['ok', 'send', '', { dash: true }]]
        }) +
        table(['Tool', 'What it does'], [
          ['Freeze and posting', 'While a freeze holds an area for students, anything posted there is released only to the test students of that class (and their parents), never to the whole class; tutors get it only if a tutor test account is picked. The Publish review says so before you confirm.'],
          ['Maintenance banner', 'A small floating pill on every page that opens into the full card when pressed: planned maintenance with a countdown, then under maintenance with time left. People can drag it anywhere, shrink it back or close it. It never blocks anyone. Stored in ' + code('siteStatus/maintenance') + '.'],
          ['Freeze', 'Holds bells and emails for the areas you tick (Tech Studio, classes, homework, exams, live classes, attendance, tuition, messages, accounts, newsletter) and the people you freeze (students, parents, tutors, coaches), except your test accounts. Ends by itself if you set an end. Stored in ' + code('devMode/freeze') + '; held items in ' + code('devHeld') + '.']
        ]) +
        note('The freeze stops messages, not content: a class you post is still visible in portals to everyone it is posted to. To test content privately, post it to a test account or keep it as a draft.', 'fa-circle-info');
      } },
    { id: 'deploy', icon: 'fa-rocket', title: 'Changing and deploying', lead: 'How a change reaches people.',
      body: function () {
        return steps([
          ['Change the files', 'Pages load scripts with ' + code('?v=') + ' numbers. A changed shared script needs its number raised on every page that loads it, or browsers keep the old one.'],
          ['Test', code('cd functions && npm test') + ' for functions, ' + code('node scripts/verify-project.js') + ' for the site, the rules tests on the emulator.'],
          ['Deploy functions and indexes first', code('firebase deploy --only functions,firestore:indexes') + ', then wait until new indexes are Enabled.'],
          ['Then rules, storage and hosting', code('firebase deploy --only firestore:rules,storage,hosting') + '. Rules before data migrations would hide content.'],
          ['Offline copy', 'The service worker (' + code('sw.js') + ') caches the site shell; raise its cache name when cached behaviour must change.']
        ]);
      } },
    { id: 'glossary', icon: 'fa-database', title: 'Where data lives', lead: 'The main collections at a glance.',
      body: function () {
        return table(['Collection', 'Holds'], [
          [code('admins') + ' · ' + code('tutorAccounts') + ' · ' + code('students'), 'Who is who (the id is the login)'],
          [code('parentAccounts') + ' · ' + code('parentStudentLinks'), 'Parents and which child they may see'],
          [code('classrooms/…/topics/…'), 'Lessons, assignments (+ submissions), exams (+ attempts)'],
          [code('iboards/…/pages') + ' · ' + code('iboardSettings'), 'iBoard boards and pages; who has iBoard'],
          [code('lessonPlans'), 'Tutors\u2019 lesson plans; each opens a board in ' + code('iboards')],
          [code('boardKeys') + ' · ' + code('boardDrafts'), 'Right answers for iBoard work (staff only); boards students are part way through'],
          [code('timetableEntries'), 'The school timetable; registers are built from it'],
          [code('attendanceRecords') + ' · ' + code('attendanceStrikes'), 'Registers, check-ins and strikes'],
          [code('personalNotifications'), 'School bells'],
          [code('reportCycles') + ' · ' + code('reportCards'), 'Report periods and each student’s report card (written only by functions)'],
          [code('techStudents') + ' · ' + code('techCoaches') + ' · ' + code('techGuardianLinks'), 'Tech Studio people'],
          [code('techCourses') + ' · ' + code('techTopics') + ' · ' + code('techLessons'), 'Tech classes, topics, lessons'],
          [code('techLessonWork') + ' · ' + code('techPractice') + ' · ' + code('techBuilds'), 'Class work, practice projects, projects'],
          [code('techShowcase'), 'Published Tech Studio work (public links)'],
          [code('techNotifications') + ' · ' + code('techActivity'), 'Tech bells and each builder’s timeline'],
          [code('parentAds') + ' · ' + code('parentNewsletters'), 'Parent ads and newsletters'],
          [code('siteStatus') + ' · ' + code('devMode') + ' · ' + code('devHeld'), 'Developer mode: banner, freeze, held items']
        ]);
      } }
  ];

  var styled = false;
  function style() {
    if (styled) return; styled = true;
    var s = document.createElement('style'); s.id = 'sd-style';
    s.textContent = [
      '.sd{max-width:1180px}',
      '.sd-hero{background:var(--surface,#fff);border:1px solid var(--line-soft,rgba(38,51,49,.06));border-radius:18px;padding:1.6rem 1.7rem;margin-bottom:1.1rem;display:grid;grid-template-columns:1fr auto;gap:1rem;align-items:center;position:relative;overflow:hidden;animation:sdUp .55s ease both}',
      '',
      '.sd-eyebrow{font-size:.7rem;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:var(--brand-deep,#245F5A)}',
      '.sd-hero h2{font-size:1.55rem;font-weight:800;letter-spacing:-.02em;margin:.25rem 0 .35rem;color:var(--ink,#263331)}',
      '.sd-hero p{color:var(--muted,#5A6E6A);font-weight:600;font-size:.9rem;line-height:1.55;max-width:640px;margin:0}',
      '.sd-stats{display:flex;gap:.55rem;flex-wrap:wrap;margin-top:.9rem}',
      '.sd-stat{background:var(--sage,#E5F2EF);border-radius:12px;padding:.45rem .8rem;font-size:.75rem;font-weight:700;color:var(--brand-deep,#245F5A)}',
      '.sd-stat b{font-size:1rem;margin-right:.25rem}',
      '.sd-orbit{width:118px;height:118px;position:relative}',
      '.sd-orbit .c{position:absolute;inset:0;border:2px dashed var(--brand-soft,#7BCBC2);border-radius:50%;animation:sdSpin 22s linear infinite}',
      '.sd-orbit .c2{inset:20px;border-style:solid;border-color:var(--sage,#E5F2EF);animation-duration:14s;animation-direction:reverse}',
      '.sd-orbit .m{position:absolute;inset:36px;border-radius:50%;background:var(--brand,#55BFB3);color:#fff;display:grid;place-items:center;font-size:1.2rem;box-shadow:0 8px 20px rgba(85,191,179,.35)}',
      '.sd-orbit .p{position:absolute;width:12px;height:12px;border-radius:50%;background:var(--brand-deep,#245F5A);top:-6px;left:calc(50% - 6px)}',
      '.sd-body{display:grid;grid-template-columns:230px 1fr;gap:1.1rem;align-items:start}',
      '.sd-toc{position:sticky;top:90px;background:var(--surface,#fff);border:1px solid var(--line-soft,rgba(38,51,49,.06));border-radius:16px;padding:.8rem;max-height:calc(100vh - 110px);overflow:auto}',
      '.sd-find{width:100%;font:inherit;font-weight:600;font-size:.82rem;border:1.5px solid var(--line,rgba(38,51,49,.1));border-radius:10px;padding:.5rem .7rem;margin-bottom:.5rem}',
      '.sd-find:focus{outline:none;border-color:var(--brand,#55BFB3);box-shadow:0 0 0 4px rgba(85,191,179,.15)}',
      '.sd-toc a{display:flex;align-items:center;gap:.55rem;padding:.48rem .6rem;border-radius:9px;color:var(--ink,#263331);text-decoration:none;font-size:.82rem;font-weight:700;position:relative;transition:background .2s,color .2s}',
      '.sd-toc a i{width:16px;text-align:center;color:var(--brand,#55BFB3);font-size:.8rem}',
      '.sd-toc a:hover{background:var(--paper,#F1F9F7)}',
      '.sd-toc a.on{background:var(--sage,#E5F2EF);color:var(--brand-deep,#245F5A)}',
      '.sd-toc a.on::before{content:"";position:absolute;left:-.8rem;top:22%;bottom:22%;width:3px;border-radius:0 3px 3px 0;background:var(--brand,#55BFB3)}',
      '.sd-toc a[hidden]{display:none}',
      '.sd-arts{display:grid;gap:1rem;min-width:0}',
      '.sd-art{background:var(--surface,#fff);border:1px solid var(--line-soft,rgba(38,51,49,.06));border-radius:18px;padding:1.5rem 1.6rem;scroll-margin-top:90px;opacity:0;transform:translateY(22px);transition:opacity .6s ease,transform .6s cubic-bezier(.2,.8,.2,1)}',
      '.sd-art.in{opacity:1;transform:none}',
      '.sd-art[hidden]{display:none}',
      '.sd-ah{display:flex;gap:.85rem;align-items:flex-start;margin-bottom:1rem}',
      '.sd-ai{flex:0 0 auto;width:46px;height:46px;border-radius:14px;background:var(--sage,#E5F2EF);color:var(--brand-deep,#245F5A);display:grid;place-items:center;font-size:1.1rem;transform:scale(.6) rotate(-12deg);opacity:0;transition:transform .55s cubic-bezier(.3,1.5,.5,1) .1s,opacity .4s .1s}',
      '.sd-art.in .sd-ai{transform:none;opacity:1}',
      '.sd-num{font-size:.68rem;font-weight:800;letter-spacing:.1em;color:var(--brand,#55BFB3)}',
      '.sd-ah h3{font-size:1.18rem;font-weight:800;margin:.1rem 0 .2rem;letter-spacing:-.01em}',
      '.sd-ah p{margin:0;color:var(--muted,#5A6E6A);font-weight:600;font-size:.88rem;line-height:1.5}',
      '.sd-art code{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:.78em;background:var(--paper,#F1F9F7);border:1px solid var(--line-soft,rgba(38,51,49,.06));color:var(--brand-deep,#245F5A);padding:.05rem .35rem;border-radius:6px;white-space:nowrap}',
      '.sd-fig{margin:.4rem 0 1.1rem;background:var(--paper,#F1F9F7);border:1px solid var(--line-soft,rgba(38,51,49,.06));border-radius:14px;padding:.9rem}',
      '.sd-fig svg{display:block;width:100%;height:auto;overflow:visible;font-family:"Quicksand",sans-serif}',
      '.sd-fig figcaption{font-size:.76rem;font-weight:600;color:var(--muted,#5A6E6A);margin-top:.55rem;text-align:center}',
      '.sd-node rect{fill:#fff;stroke:#55BFB3;stroke-width:1.6}',
      '.sd-node.hub rect{fill:#E5F2EF;stroke:#245F5A;stroke-width:2}',
      '.sd-node.warm rect{fill:#FFF8EC;stroke:#F39C12}',
      '.sd-node.dark rect{fill:#0F1A14;stroke:#0F1A14}.sd-node.dark .t{fill:#fff}.sd-node.dark .s{fill:#8FA8A2}',
      '.sd-node .t{font-size:13.5px;font-weight:800;fill:#263331;text-anchor:middle}',
      '.sd-node .s{font-size:10.5px;font-weight:600;fill:#5A6E6A;text-anchor:middle}',
      '.sd-edge{fill:none;stroke:#55BFB3;stroke-width:1.8;stroke-dasharray:600;stroke-dashoffset:600}',
      '.sd-edge.dash{stroke-dasharray:5 6;stroke-dashoffset:0;opacity:0}',
      '.sd-edge.warm{stroke:#F39C12}',
      '.sd-dot{fill:#245F5A;opacity:0}.sd-dot.warm{fill:#F39C12}',
      '.sd-elab rect{fill:#fff;stroke:rgba(38,51,49,.12)}.sd-elab text{font-size:10.5px;font-weight:700;fill:#245F5A;text-anchor:middle}.sd-elab{opacity:0}',
      '.sd-node{opacity:0}',
      '.sd-art.in .sd-node{animation:sdNode .5s cubic-bezier(.3,1.4,.5,1) both;animation-delay:var(--d)}',
      '.sd-art.in .sd-edge{animation:sdDraw 1s ease forwards;animation-delay:calc(var(--d) + .3s)}',
      '.sd-art.in .sd-edge.dash{animation:sdFade .6s ease forwards,sdMarch 1.2s linear infinite;animation-delay:calc(var(--d) + .3s),0s}',
      '.sd-art.in .sd-dot{animation:sdFade .4s ease 1.4s forwards}',
      '.sd-art.in .sd-elab{animation:sdFade .5s ease forwards;animation-delay:calc(var(--d) + .7s)}',
      '.sd-tw{overflow:auto;margin:.3rem 0 1rem;border:1px solid var(--line-soft,rgba(38,51,49,.06));border-radius:12px}',
      '.sd-tb{width:100%;border-collapse:collapse;font-size:.83rem}',
      '.sd-tb th{text-align:left;font-size:.68rem;font-weight:800;letter-spacing:.07em;text-transform:uppercase;color:var(--muted,#5A6E6A);background:var(--paper,#F1F9F7);padding:.6rem .8rem}',
      '.sd-tb td{padding:.65rem .8rem;border-top:1px solid var(--line-soft,rgba(38,51,49,.06));vertical-align:top;line-height:1.5;font-weight:600;color:var(--ink,#263331)}',
      '.sd-tb td.k{font-weight:800;color:var(--brand-deep,#245F5A);white-space:nowrap}',
      '.sd-tb tr{transition:background .2s}.sd-tb tbody tr:hover{background:var(--paper,#F1F9F7)}',
      '.sd-facts{list-style:none;margin:.3rem 0 1rem;padding:0;display:grid;gap:.5rem}',
      '.sd-facts li{display:flex;gap:.6rem;font-size:.86rem;font-weight:600;line-height:1.55;color:var(--ink,#263331)}',
      '.sd-facts li i{flex:0 0 auto;width:20px;height:20px;border-radius:50%;background:var(--sage,#E5F2EF);color:var(--brand-deep,#245F5A);display:grid;place-items:center;font-size:.6rem;margin-top:.15rem}',
      '.sd-steps{list-style:none;margin:.3rem 0 1rem;padding:0;display:grid;gap:.15rem;position:relative}',
      '.sd-steps li{display:flex;gap:.85rem;position:relative;padding-bottom:.8rem;opacity:0;transform:translateX(-10px)}',
      '.sd-art.in .sd-steps li{animation:sdIn .5s ease forwards;animation-delay:calc(var(--d) + .2s)}',
      '.sd-steps li:not(:last-child)::after{content:"";position:absolute;left:15px;top:34px;bottom:0;width:2px;background:var(--sage,#E5F2EF)}',
      '.sd-steps .n{flex:0 0 auto;width:32px;height:32px;border-radius:50%;background:var(--brand,#55BFB3);color:#fff;display:grid;place-items:center;font-weight:800;font-size:.85rem}',
      '.sd-steps b{display:block;font-size:.9rem;margin-top:.3rem}',
      '.sd-steps p{margin:.15rem 0 0;font-size:.84rem;font-weight:600;color:var(--muted,#5A6E6A);line-height:1.55}',
      '.sd-note{display:flex;gap:.7rem;align-items:flex-start;background:var(--paper,#F1F9F7);border:1px solid var(--line-soft,rgba(38,51,49,.06));border-radius:12px;padding:.8rem .9rem;font-size:.84rem;font-weight:600;line-height:1.55;color:var(--ink,#263331)}',
      '.sd-note i{color:var(--brand-deep,#245F5A);margin-top:.2rem}',
      '.sd-none{padding:2rem;text-align:center;color:var(--muted,#5A6E6A);font-weight:700}',
      '.sd-top{position:fixed;right:22px;bottom:22px;width:42px;height:42px;border-radius:12px;border:1px solid var(--line,rgba(38,51,49,.1));background:#fff;color:var(--brand-deep,#245F5A);cursor:pointer;box-shadow:0 8px 22px rgba(15,26,20,.12);opacity:0;pointer-events:none;transform:translateY(10px);transition:all .3s;z-index:150}',
      '.sd-top.on{opacity:1;pointer-events:auto;transform:none}',
      '.sd-top:hover{background:var(--brand,#55BFB3);color:#fff}',
      '@keyframes sdUp{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}',
      '@keyframes sdIn{to{opacity:1;transform:none}}',
      '@keyframes sdNode{from{opacity:0;transform:scale(.8)}to{opacity:1;transform:none}}',
      '@keyframes sdDraw{to{stroke-dashoffset:0}}',
      '@keyframes sdFade{to{opacity:1}}',
      '@keyframes sdMarch{to{stroke-dashoffset:-22}}',
      '@keyframes sdSpin{to{transform:rotate(360deg)}}',
      '@media (max-width:900px){.sd-body{grid-template-columns:1fr}.sd-toc{position:static;max-height:none;display:flex;flex-wrap:wrap;gap:.25rem}.sd-toc .sd-find{flex:1 1 100%}.sd-toc a.on::before{display:none}.sd-hero{grid-template-columns:1fr}.sd-orbit{display:none}}',
      '@media (prefers-reduced-motion:reduce){.sd *,.sd{animation:none!important;transition:none!important}.sd-art,.sd-node,.sd-elab,.sd-steps li,.sd-ai{opacity:1!important;transform:none!important}.sd-edge{stroke-dashoffset:0!important}.sd-edge.dash{opacity:1}.sd-dot{display:none}}'
    ].join('');
    document.head.appendChild(s);
  }

  function mount(host) {
    style();
    var built = SECTIONS.map(function (s, i) {
      var body = s.body();
      return { s: s, html: '<article class="sd-art" id="sd-' + s.id + '" data-sd="' + s.id + '"><div class="sd-ah"><span class="sd-ai"><i class="fas ' + s.icon + '"></i></span><div><div class="sd-num">' + (i < 9 ? '0' : '') + (i + 1) + '</div><h3>' + esc(s.title) + '</h3><p>' + esc(s.lead) + '</p></div></div>' + body + '</article>',
        text: (s.title + ' ' + s.lead + ' ' + body.replace(/<[^>]+>/g, ' ')).toLowerCase() };
    });
    host.innerHTML = '<div class="sd">' +
      '<div class="sd-hero"><div><div class="sd-eyebrow">Studio handbook</div><h2>How Paisley Studio works</h2>' +
        '<p>The parts of the system, who is who, and how information moves for every job: accounts, classes, homework, exams, attendance, Tech Studio, families and the tools you run it with.</p>' +
        '<div class="sd-stats"><span class="sd-stat"><b>9</b>portals</span><span class="sd-stat"><b>3</b>moving parts</span><span class="sd-stat"><b>' + SECTIONS.length + '</b>chapters</span><span class="sd-stat"><b>1</b>set of rules guarding it all</span></div></div>' +
        '<div class="sd-orbit" aria-hidden="true"><span class="c"><span class="p"></span></span><span class="c c2"></span><span class="m"><i class="fas fa-diagram-project"></i></span></div></div>' +
      '<div class="sd-body"><nav class="sd-toc" aria-label="Chapters"><input type="search" class="sd-find" placeholder="Search the handbook" aria-label="Search the handbook">' +
        SECTIONS.map(function (s) { return '<a href="#sd-' + s.id + '" data-to="' + s.id + '"><i class="fas ' + s.icon + '"></i>' + esc(s.title) + '</a>'; }).join('') + '</nav>' +
        '<div class="sd-arts">' + built.map(function (b) { return b.html; }).join('') + '<div class="sd-none" hidden>Nothing in the handbook matches that.</div></div></div>' +
      '<button type="button" class="sd-top" aria-label="Back to the top"><i class="fas fa-arrow-up"></i></button>' +
    '</div>';

    var arts = [].slice.call(host.querySelectorAll('.sd-art')), links = [].slice.call(host.querySelectorAll('.sd-toc a')), topBtn = host.querySelector('.sd-top');
    var io = null, spy = null;
    if ('IntersectionObserver' in g) {
      io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }); }, { threshold: 0.12 });
      arts.forEach(function (a) { io.observe(a); });
      spy = new IntersectionObserver(function (es) {
        es.forEach(function (e) { if (e.isIntersecting) links.forEach(function (l) { l.classList.toggle('on', l.dataset.to === e.target.dataset.sd); }); });
      }, { rootMargin: '-30% 0px -60% 0px' });
      arts.forEach(function (a) { spy.observe(a); });
    } else arts.forEach(function (a) { a.classList.add('in'); });

    host.querySelector('.sd-toc').addEventListener('click', function (e) {
      var a = e.target.closest('a[data-to]'); if (!a) return;
      e.preventDefault();
      var t = host.querySelector('#sd-' + a.dataset.to); if (!t) return;
      t.classList.add('in');
      t.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    });
    host.querySelector('.sd-find').addEventListener('input', function (e) {
      var q = e.target.value.trim().toLowerCase(), any = false;
      built.forEach(function (b, i) {
        var hit = !q || b.text.indexOf(q) > -1;
        arts[i].hidden = !hit; links[i].hidden = !hit;
        if (hit) { any = true; arts[i].classList.add('in'); }
      });
      host.querySelector('.sd-none').hidden = any;
    });
    function onScroll() { topBtn.classList.toggle('on', (g.scrollY || document.documentElement.scrollTop) > 700 && host.offsetParent !== null); }
    g.addEventListener('scroll', onScroll, { passive: true });
    topBtn.addEventListener('click', function () { g.scrollTo({ top: 0, behavior: 'smooth' }); });

    return { destroy: function () { if (io) io.disconnect(); if (spy) spy.disconnect(); g.removeEventListener('scroll', onScroll); } };
  }

  g.StudioDocs = { mount: mount, SECTIONS: SECTIONS };
})(window);
