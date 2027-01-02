// Every email ELT Suite sends, for Super Admin → Emails: what each is for, the chips and parts its sender fills in, what it
// can't work without, and today's words as its starting template. Whoever sends an email keeps its own words in code too,
// and those go when there is no template of a super admin's; test/email-templates.test.mjs holds the two to the same words.
// Add a new email here, and give its sender `fromTemplate`.
import { box, chatBox, callout, facts, SITE } from '../notifications/email-layout.js';
import { runsOf } from './render.js';

export const GROUPS = [
  { k: 'accounts', label: 'Accounts' },
  { k: 'invitations', label: 'Invitations' },
  { k: 'messages', label: 'Messages' },
  { k: 'sharing', label: 'Lessons and meetings' },
  { k: 'organisations', label: 'Organisations' },
  { k: 'supers', label: 'For super admins' },
];

// ------------------------------------------------------------------ writing a template

let n = 0;
const block = (type, more) => ({ id: 'o' + ++n, type, ...more });
const said = (type) => (text, when) => block(type, { ...(when ? { when } : {}), runs: runsOf(text) });
const heading = said('heading'), subheading = said('subheading'), label = said('label'), text = said('text'), small = said('small'), panel = said('panel'), codeBox = said('code'), footer = said('footer');
const button = (words, l, when) => block('button', { ...(when ? { when } : {}), runs: runsOf(words), l });
const list = (...items) => block('list', { items: items.map((x) => ({ runs: runsOf(x) })) });
const part = (k) => block('part', { k });
const line = () => block('line', {});
const picture = (src, alt) => block('picture', { src, alt });
const only = (k, op) => ({ rules: [{ k, op }] });
const template = (subject, preview, ...blocks) => ({ subject: runsOf(subject), preview: runsOf(preview), blocks });

export const PICTURES = [
  { src: `${SITE}/email/lesson.jpg`, label: 'One lesson in three ways', alt: 'One lesson as a game on a big screen, on a learner’s phone and as a printed worksheet' },
  { src: `${SITE}/email/hero.jpg`, label: 'A classroom', alt: 'A bright classroom' },
  { src: `${SITE}/email/class.jpg`, label: 'A class', alt: 'A class at work' },
];

const FIRST = { k: 'firstName', label: 'First name' };
const words = (s) => `<p style="margin:0 0 12px">${s}</p>`;

// ------------------------------------------------------------------ the emails

const intro = 'ELT Suite is made by English teachers, for English teachers. The board, the coursebook, the worksheets and your marking pen are all in one place, online:';
const JOB = 'Your whole job in one account';
const about = 'Your lessons, files and messages stay yours. {orgOwn} admins see your name, email, job title and your class lists, and they can choose some settings for you, such as which apps you have and how much space. The teachers at {orgName|your organisation} become your colleagues.';
const invited = (more) => [FIRST, { k: 'email', label: 'Email address' }, { k: 'orgName', label: 'Organisation' }, ...more, { k: 'byName', label: 'Who invited them' }];

const session = (key, name, aboutIt, { subject, top, says, preview, over }) => {
  const online = only('online', 'yes');
  return {
    key, group: 'sharing', name, about: aboutIt, ends: 'The calendar file is always attached.',
    chips: [{ k: 'title', label: 'Title' }, { k: 'teacher', label: 'Teacher' }, { k: 'teacherFirst', label: 'Teacher’s first name' }, { k: 'email', label: 'Email address' }, { k: 'thing', label: 'Lesson or meeting' }, { k: 'aThing', label: 'An online lesson or a meeting' }, { k: 'when', label: 'When, in full' }, { k: 'day', label: 'When, in short' }, { k: 'repeats', label: 'How it repeats' }, ...(key === 'session-cancelled' ? [{ k: 'everyRepeat', label: 'Including every repeat' }] : []), { k: 'where', label: 'Where' }],
    facts: [{ k: 'online', yes: 'it’s online', no: 'it isn’t online' }, ...(over ? [] : [{ k: 'waits', yes: 'the teacher lets people in', no: 'people go straight in' }])],
    links: over ? [] : [{ k: 'join', label: 'Link to join' }],
    parts: [{ k: 'details', label: 'When and where', about: 'The day, the time, how it repeats, the place and the teacher.' }, ...(over ? [] : [{ k: 'notes', label: 'The teacher’s notes', about: 'What the teacher wrote for the people invited.' }])],
    must: [{ k: 'details' }, ...(over ? [] : [{ l: 'join' }, { k: 'notes' }])],
    original: template(subject, preview,
      label(top), heading('{title}'), text(says), part('details'),
      ...(over ? [] : [button('Join the {thing}', 'join', online), small('Or open this link: {@join}', online), small('Open the link a few minutes early to check your camera and microphone. Type your name, and you’ll join when {teacherFirst} lets you in.', only('waits', 'yes')), part('notes')]),
      small(over ? 'There’s nothing else you need to do.' : 'The calendar invitation is attached. If it doesn’t appear in your calendar, open the attachment to add it.'),
      footer('You get this because {teacher} added {email} to a {thing} in ELT Suite. If you don’t know {teacher}, you can ignore this email.')),
    examples: [
      { name: 'An online lesson', values: { title: 'B1 Evening', teacher: 'Maya Lee', teacherFirst: 'Maya', email: 'sam@example.com', thing: 'lesson', aThing: 'an online lesson', when: 'Monday 11 January, 18:00 to 19:00 (Greenwich Mean Time)', day: 'Mon 11 Jan, 18:00 GMT', repeats: 'Every week on Monday', everyRepeat: 'including every repeat', where: 'Online, in ELT Suite. You don’t need an account.' }, facts: { online: true, waits: !over }, links: over ? {} : { join: `${SITE}/call/abcd-efgh-jkmn-pqrs` } },
      { name: 'A meeting in person', values: { title: 'Planning the term', teacher: 'Maya Lee', teacherFirst: 'Maya', email: 'sam@example.com', thing: 'meeting', aThing: 'a meeting', when: 'Tuesday 12 January, 16:00 to 16:30 (Greenwich Mean Time)', day: 'Tue 12 Jan, 16:00 GMT', repeats: '', everyRepeat: '', where: 'Room 4' }, facts: {}, links: {} },
    ].map((x, i) => {
      const rows = [['When', x.values.when], ...(x.values.repeats ? [['Repeats', x.values.repeats]] : []), ['Where', x.values.where], ['With', x.values.teacher]], note = i || over ? '' : 'Please bring the article we read last time.';
      return { ...x, parts: { details: { html: callout(rows.map(([a, b]) => `<b>${a}:</b> ${b}`).join('<br>')), text: rows.map(([a, b]) => `${a}: ${b}`).join('\n') }, notes: { html: note && words(note), text: note } } };
    }),
  };
};

const account = (name, link) => ({ chips: [FIRST, { k: 'email', label: 'Email address' }, { k: 'requested', label: 'When they asked' }], links: [{ k: 'action', label: link }], must: [{ l: 'action' }],
  examples: [{ name, values: { firstName: 'Maya', email: 'maya@example.com', requested: '2027-01-11 09:30 UTC' } }, { name: 'Someone with no name yet', values: { email: 'maya@example.com', requested: '2027-01-11 09:30 UTC' } }].map((x) => ({ ...x, links: { action: `${SITE}/auth/link?example` } })) });
const joining = { chips: invited([{ k: 'orgOwn', label: 'Organisation’s' }, { k: 'byFirst', label: 'First name of who invited them' }]), facts: [{ k: 'admin', yes: 'they’ll be an admin', no: 'they won’t be an admin' }], links: [{ k: 'invitation', label: 'Link to the invitation' }], must: [{ l: 'invitation' }],
  examples: [{ name: 'A teacher', facts: {} }, { name: 'An admin', facts: { admin: true } }].map((x) => ({ ...x, values: { firstName: 'Maya', email: 'maya@example.com', orgName: 'Harbour English', orgOwn: 'Harbour English’s', byName: 'Tom Reed', byFirst: 'Tom' }, links: { invitation: `${SITE}/invite/example` } })) };

export const EMAILS = [
  // ---------------------------------------------- accounts
  {
    key: 'sign-in', group: 'accounts', name: 'Sign-in link', about: 'To anyone who asks for a link to sign in without a password.', ...account('Maya', 'Sign-in link'),
    original: template('Sign in to ELT Suite · {requested}', 'We received a request to sign in to ELT Suite. Use the link below to finish signing in.',
      heading('Sign in to ELT Suite'), text('We received a request to sign in to ELT Suite. Use the link below to finish signing in.'), small('Requested at {requested}.'), button('Sign in', 'action'),
      small('If you didn’t request this, you can ignore this email.'), small('If the button doesn’t work, open this link:\n{@action}'), footer('This link is for your ELT Suite account.')),
  },
  {
    key: 'reset', group: 'accounts', name: 'New password', about: 'To anyone who has forgotten their password.', ...account('Maya', 'Link to choose a new password'),
    original: template('Reset your ELT Suite password', 'We received a request to reset your ELT Suite password. Choose a new password using the link below.',
      heading('Reset your ELT Suite password'), text('We received a request to reset your ELT Suite password. Choose a new password using the link below.'), button('Reset password', 'action'),
      small('If you didn’t request this, you can ignore this email.'), small('If the button doesn’t work, open this link:\n{@action}'), footer('This link is for your ELT Suite account.')),
  },
  // ---------------------------------------------- invitations
  {
    key: 'invite-code', group: 'invitations', name: 'Invitation with a code', about: 'To a teacher you or an organisation’s admin invites by email, with a code only that person can use.',
    chips: invited([{ k: 'code', label: 'Invitation code' }, { k: 'until', label: 'When the code ends' }]), links: [{ k: 'invitation', label: 'Link to make an account' }], must: [{ l: 'invitation' }, { c: 'code' }],
    original: template(`${JOB}: your invitation to ELT Suite {at >orgName}`, 'Plan, teach live and follow every learner, in one place. Your code is inside.',
      heading(JOB), text('Hello {firstName},'), text('{byName|The ELT Suite team} has invited you to ELT Suite {at >orgName}.'), text(intro), picture(PICTURES[0].src, PICTURES[0].alt),
      list('Plan in minutes. Write a lesson like a document, with questions that mark themselves, sound and pronunciation inside.', 'Teach it live. Every learner’s screen follows yours, in class or online.', 'Print it beautifully. Any lesson becomes a professionally designed worksheet.', 'See who needs help. Answers, marking and attendance in one place.'),
      button('Create my account', 'invitation'), codeBox('{code}'), small('ELT Suite is by invitation for now. Your code is {code}. The button fills it in for you. Use {email}, with a password or Google.'), small('The code works until {until}.', only('until', 'filled')),
      footer('You get this because {byName|The ELT Suite team} invited {email}. Not expecting it? Ignore this email.')),
    examples: [
      { name: 'At an organisation', values: { firstName: 'Maya', email: 'maya@example.com', orgName: 'Harbour English', byName: 'Tom Reed', code: 'K7Q-4M2', until: '31 January 2027, 18:00 (Hong Kong time)' }, links: { invitation: `${SITE}/?code=K7Q-4M2` } },
      { name: 'From the ELT Suite team', values: { email: 'maya@example.com', code: 'K7Q-4M2' }, links: { invitation: `${SITE}/?code=K7Q-4M2` } },
    ],
  },
  {
    key: 'invite-new', group: 'invitations', name: 'A place at an organisation', about: 'To a teacher an organisation’s admin adds, who has no ELT Suite account yet.', ...joining,
    original: template(`${JOB}: your place at {orgName|your organisation} is ready`, 'Plan, teach live and follow every learner, in one place. {byFirst|An admin} has set it up for you.',
      heading(JOB), text('Hello {firstName},'), text('{byName|An admin} has made you a place at {orgName|your organisation} in ELT Suite.', only('admin', 'no')), text('{byName|An admin} has made you a place at {orgName|your organisation} in ELT Suite, as one of its admins.', only('admin', 'yes')), text(intro), picture(PICTURES[0].src, PICTURES[0].alt),
      list('Plan in minutes. Write a lesson like a document, with questions that mark themselves, sound and pronunciation inside.', 'Teach it live. Every learner’s screen follows yours, in class or online, and you see their answers as they come in.', 'Print it beautifully. Any lesson becomes a professionally designed worksheet.', 'See who needs help. Answers, marking and attendance in one place, with a recap for learners afterwards.'),
      button('Create my account', 'invitation'), small('It takes a minute: choose a password, or use Google with {email}.'), line(), subheading('About {orgName|your organisation}'), small(about),
      footer('You get this because an admin of {orgName|your organisation} added {email}. Not expecting it? Ignore this email.')),
  },
  {
    key: 'invite-join', group: 'invitations', name: 'Join an organisation', about: 'To a teacher an organisation’s admin adds, who already has an ELT Suite account.', ...joining,
    original: template('{orgName|your organisation} would like you to join them in ELT Suite', 'Share lessons and folders with your colleagues there. Your own work stays yours.',
      heading('Join your colleagues at {orgName|your organisation}'), text('Hello {firstName},'), text('{byName|An admin} would like you to join {orgName|your organisation} in ELT Suite.', only('admin', 'no')), text('{byName|An admin} would like you to join {orgName|your organisation} in ELT Suite, as one of its admins.', only('admin', 'yes')),
      list('The teachers at {orgName|your organisation} become your colleagues, so sharing lessons and folders with them takes one step.', 'You get {orgOwn} shared folders and its look on your worksheets.'),
      button('See the invitation', 'invitation'), small('You can say yes or no there.'), line(), subheading('About {orgName|your organisation}'), small(about),
      footer('You get this because an admin of {orgName|your organisation} added {email}. Not expecting it? Ignore this email.')),
  },
  // ---------------------------------------------- messages
  {
    key: 'unread', group: 'messages', name: 'Unread messages', about: 'To teachers and learners who asked for an email when messages wait for them.',
    chips: [FIRST, { k: 'unread', label: 'How many messages' }], facts: [{ k: 'learner', yes: 'it goes to a learner', no: 'it goes to a teacher' }], links: [{ k: 'settings', label: 'Settings' }, { k: 'site', label: 'ELT Suite' }],
    parts: [{ k: 'chats', label: 'The chats', about: 'Each chat with messages waiting, its last messages and a link to open it.' }], must: [{ k: 'chats' }, { l: 'settings' }],
    original: template('{unread} on ELT Suite', '', heading('Messages waiting for you'), text('You have unread messages.'), part('chats'), footer('Change or turn off these emails in [Settings](settings).')),
    examples: [
      { name: 'A teacher', values: { firstName: 'Maya', unread: '3 unread messages' }, facts: {} },
      { name: 'A learner', values: { firstName: 'Leo', unread: '1 unread message' }, facts: { learner: true } },
    ].map((x) => ({ ...x, links: { settings: `${SITE}/settings`, site: SITE }, parts: { chats: { html: chatBox({ title: 'B1 Evening', said: [['Mia', 'Is there homework for Monday?'], ['Leo', 'I can’t open the recording.']].slice(0, x.facts.learner ? 1 : 2), href: `${SITE}/messages` }) + (x.facts.learner ? '' : chatBox({ title: 'Tom Reed', said: [['Tom', 'Can you take my class on Friday?']], href: `${SITE}/messages` })), text: `B1 Evening\nMia: Is there homework for Monday?\n${SITE}/messages` } } })),
  },
  {
    key: 'announcement', group: 'messages', name: 'Announcement to a class', about: 'To the learners of a class, when their teacher also sends an announcement by email.', ends: 'We add a short code to the end of the subject, so a reply finds its way back to the teacher.',
    chips: [FIRST, { k: 'subject', label: 'The teacher’s subject' }, { k: 'teacher', label: 'Teacher' }, { k: 'className', label: 'Class' }], facts: [{ k: 'replies', yes: 'learners can answer by email', no: 'learners can’t answer by email' }], links: [{ k: 'site', label: 'ELT Suite' }],
    parts: [{ k: 'words', label: 'The announcement', about: 'What the teacher wrote.' }], must: [{ k: 'words' }, { s: 'subject' }],
    original: template('{subject}', '', heading('{subject}'), part('words'), footer('From {teacher} · {className|your class}.'), footer('Reply to this email and your teacher gets it in ELT Suite.', only('replies', 'yes')), footer('Open [ELT Suite](site) to reply.', only('replies', 'no'))),
    examples: [{ name: 'Learners can answer by email', facts: { replies: true } }, { name: 'Learners can’t answer by email', facts: {} }].map((x) => ({ ...x, values: { firstName: 'Leo', subject: 'No lesson on Friday', teacher: 'Maya Lee', className: 'B1 Evening' }, links: { site: 'https://learn.eltsuite.com' }, parts: { words: { html: words('There is no lesson this Friday. We meet again on Monday at 18:00.'), text: 'There is no lesson this Friday. We meet again on Monday at 18:00.' } } })),
  },
  {
    key: 'answer', group: 'messages', name: 'A teacher’s answer', about: 'To a learner, when their teacher answers something they wrote by email.', ends: 'We add a short code to the end of the subject, so a reply finds its way back to the teacher.',
    chips: [FIRST, { k: 'teacherFirst', label: 'Teacher’s first name' }], facts: [{ k: 'replies', yes: 'learners can answer by email', no: 'learners can’t answer by email' }], links: [{ k: 'chat', label: 'The chat' }],
    parts: [{ k: 'words', label: 'The teacher’s answer', about: 'What the teacher wrote.' }], must: [{ k: 'words' }],
    original: template('{teacherFirst} replied to you', '', heading('{teacherFirst} replied to you'), part('words'), footer('Reply to this email to answer, or open [the chat in ELT Suite](chat).', only('replies', 'yes')), footer('Open [the chat in ELT Suite](chat).', only('replies', 'no'))),
    examples: [{ name: 'Learners can answer by email', facts: { replies: true } }, { name: 'Learners can’t answer by email', facts: {} }].map((x) => ({ ...x, values: { firstName: 'Leo', teacherFirst: 'Maya' }, links: { chat: 'https://learn.eltsuite.com/messages' }, parts: { words: { html: words('Yes, page 12, questions 1 to 6. See you on Monday.'), text: 'Yes, page 12, questions 1 to 6. See you on Monday.' } } })),
  },
  // ---------------------------------------------- lessons and meetings
  {
    key: 'material', group: 'sharing', name: 'Something a teacher sends', about: 'To the people a teacher chooses in “Send an email”, with a link or a copy.',
    chips: [FIRST, { k: 'teacher', label: 'Teacher' }, { k: 'teacherEmail', label: 'Teacher’s email' }, { k: 'subject', label: 'The teacher’s subject' }, { k: 'message', label: 'The teacher’s message' }, { k: 'title', label: 'Name of the file' }, { k: 'thing', label: 'Document, lesson…' }, { k: 'aThing', label: 'A document, a lesson…' }, { k: 'start', label: 'Start of the message' }],
    facts: [{ k: 'linked', yes: 'it has a link', no: 'it has a copy attached' }, { k: 'known', yes: 'the person is on ELT Suite', no: 'the person isn’t on ELT Suite' }, { k: 'several', yes: 'several files are attached', no: 'no more than one file is attached' }], links: [{ k: 'open', label: 'Link to the file' }], must: [{ l: 'open' }, { s: 'subject' }, { c: 'message' }, { c: 'teacher' }],
    original: template('{subject}', '{start}', heading('{teacher} sent you {aThing}'), panel('{message}', only('message', 'filled')), text('**{title}**'), button('Open the {thing}', 'open', only('linked', 'yes')),
      small('Sign in to ELT Suite to open the link.', { rules: [{ k: 'linked', op: 'yes' }, { k: 'known', op: 'yes' }] }), small('You need to sign in to ELT Suite to open the link.', { rules: [{ k: 'linked', op: 'yes' }, { k: 'known', op: 'no' }] }),
      small('The file is attached to this email.', { rules: [{ k: 'linked', op: 'no' }, { k: 'several', op: 'no' }] }), small('The files are attached to this email.', { rules: [{ k: 'linked', op: 'no' }, { k: 'several', op: 'yes' }] }),
      footer('{teacher} ({teacherEmail}) sent you this email from ELT Suite. If you reply, your email goes to {teacher}. If you don’t know {teacher}, you can ignore this email.')),
    examples: [
      { name: 'A link, with a message', values: { firstName: 'Sam', teacher: 'Maya Lee', teacherEmail: 'maya@example.com', subject: 'Notes for Monday', message: 'Hi Sam,\nhere are the notes we talked about.', title: 'Present perfect: notes', thing: 'document', aThing: 'a document', start: 'Hi Sam, here are the notes we talked about.' }, facts: { linked: true, known: true }, links: { open: `${SITE}/doc/example` } },
      { name: 'A copy, with no message', values: { teacher: 'Maya Lee', teacherEmail: 'maya@example.com', subject: 'Worksheet', title: 'Present perfect: worksheet', thing: 'PDF', aThing: 'a PDF', start: 'Present perfect: worksheet' }, facts: {}, links: {} },
    ],
  },
  session('session-new', 'Invitation to a lesson or meeting', 'To the people a teacher invites to a lesson or meeting in the Calendar.', { subject: 'Invitation: {title}, {day}', preview: '{teacher} · {when}', top: 'You’re invited', says: '{teacher} has invited you to {aThing}.' }),
  session('session-changed', 'A lesson or meeting has changed', 'To the people invited, when the time, the place or anything else they were told changes.', { subject: 'Changed: {title}, {day}', preview: '{teacher} · {when}', top: 'Changed', says: '{teacher} has changed this {thing}. The new details are below. Open the attachment to update your calendar.' }),
  session('session-cancelled', 'A lesson or meeting is cancelled', 'To the people invited, when the teacher cancels the session.', { over: true, subject: 'Cancelled: {title}, {day}', preview: '{teacher} has cancelled this {thing}{, >everyRepeat}. Open the attachment to remove it from your calendar.', top: 'Cancelled', says: '{teacher} has cancelled this {thing}{, >everyRepeat}. Open the attachment to remove it from your calendar.' }),
  session('session-removed', 'An invitation is taken back', 'To a person the teacher takes off the list of people invited.', { over: true, subject: 'Invitation taken back: {title}, {day}', preview: '{teacher} has taken back your invitation to this {thing}, so you can’t join it now. Open the attachment to remove it from your calendar.', top: 'Invitation taken back', says: '{teacher} has taken back your invitation to this {thing}, so you can’t join it now. Open the attachment to remove it from your calendar.' }),
  // ---------------------------------------------- organisations
  {
    key: 'no-teacher', group: 'organisations', name: 'Classes with no teacher', about: 'To an organisation’s admins, when a teacher leaves and nobody else teaches some of the classes.',
    chips: [{ k: 'teacher', label: 'Teacher who left' }, { k: 'orgName', label: 'Organisation' }, { k: 'have', label: 'How many classes have' }, { k: 'need', label: 'How many classes need' }], links: [{ k: 'choose', label: 'Page to choose a teacher' }],
    parts: [{ k: 'classes', label: 'The classes', about: 'The name of each class with no teacher.' }], must: [{ k: 'classes' }, { l: 'choose' }],
    original: template('{teacher} has left {orgName}: {need} a teacher', '', heading('{teacher} has left {orgName}'), text('{have} no teacher now. Choose who takes over. The lessons and learners’ work are all still there.'), part('classes'), text('[Choose a teacher](choose)'), footer('You get this because you’re an admin of {orgName}.')),
    examples: [
      { name: 'Two classes', values: { teacher: 'Maya Lee', orgName: 'Harbour English', have: '2 classes have', need: '2 classes need' }, names: ['B1 Evening', 'A2 Saturday'] },
      { name: 'One class', values: { teacher: 'Maya Lee', orgName: 'Harbour English', have: 'One class has', need: 'a class needs' }, names: ['B1 Evening'] },
    ].map(({ names, ...x }) => ({ ...x, links: { choose: `${SITE}/org-admin?tab=classes` }, parts: { classes: { html: `<ul style="margin:0 0 16px;padding-left:20px">${names.map((c) => `<li>${c}</li>`).join('')}</ul>`, text: names.join('\n') } } })),
  },
  {
    key: 'report-new', group: 'organisations', name: 'Someone sent a report', about: 'To the class’s teachers, the organisation’s admins or the super admins, when someone reports a message, a person, a post or a call. The email never says who sent the report.',
    chips: [{ k: 'thing', label: 'What was reported' }, { k: 'className', label: 'Class' }, { k: 'orgName', label: 'Organisation' }], links: [{ k: 'report', label: 'Link to the report' }], must: [{ l: 'report' }],
    original: template('Someone sent a report', 'Someone has reported {thing} {in >className}.', heading('Someone sent a report'), text('Someone has reported {thing} {in >className}.'), text('Open the report to read it and choose what to do. The person who was reported isn’t told who sent it.'), button('Open the report', 'report')),
    examples: [{ name: 'A message in a class', values: { thing: 'a message', className: 'B1 Evening', orgName: 'Harbour English' }, links: { report: `${SITE}/org-admin?tab=reports` } }, { name: 'A person', values: { thing: 'a person' }, links: { report: `${SITE}/admin?tab=reports` } }],
  },
  // ---------------------------------------------- super admins
  {
    key: 'report-late', group: 'supers', name: 'A report has waited for a day', about: 'To super admins, when nobody at an organisation answers a report in 24 hours.',
    chips: [{ k: 'orgName', label: 'Organisation' }, { k: 'thing', label: 'What was reported' }, { k: 'className', label: 'Class' }], links: [{ k: 'report', label: 'Link to the report' }], must: [{ l: 'report' }],
    original: template('A report has waited for a day', 'Nobody at {orgName|the school} has answered this report in 24 hours, so it has come to you.', heading('A report has waited for a day'), text('Nobody at {orgName|the school} has answered this report in 24 hours, so it has come to you.'), text('Open the report to read it and choose what to do. The person who was reported isn’t told who sent it.'), button('Open the report', 'report')),
    examples: [{ name: 'Harbour English', values: { orgName: 'Harbour English', thing: 'a message', className: 'B1 Evening' }, links: { report: `${SITE}/admin?tab=reports` } }],
  },
  {
    key: 'errors', group: 'supers', name: 'Something broke', about: 'To super admins, when there are new errors. Once an hour at most.',
    chips: [{ k: 'what', label: 'What happened' }, { k: 'which', label: 'The error, when there is only one' }, { k: 'names', label: 'The errors, in one line' }, { k: 'more', label: 'How many more there are' }], links: [{ k: 'errors', label: 'Errors in Super Admin' }],
    parts: [{ k: 'errors', label: 'The errors', about: 'Everything we know about each error.' }], must: [{ k: 'errors' }, { l: 'errors' }],
    original: template('{what}{: >which}', '{names}', heading('{what}'), part('errors'), small('{more}', only('more', 'filled')), button('Open Errors', 'errors'), footer('You get this because you’re a super admin of ELT Suite.')),
    examples: [{ name: 'One error', values: { what: 'Something broke on ELT Suite', which: 'Something stopped working: Classes', names: 'Something stopped working: Classes' }, links: { errors: `${SITE}/admin?tab=errors` }, parts: { errors: { html: box('Something stopped working: Classes', facts([['Error', 'TypeError: x is not a function'], ['People', '1 teacher, 2 times'], ['Browser', 'Chrome 142 on Windows']])), text: 'Something stopped working: Classes\nError: TypeError: x is not a function' } } }],
  },
  {
    key: 'requests', group: 'supers', name: 'Teachers asked for an invitation', about: 'To the ELT Suite team, when teachers ask for an invitation on the public site.',
    chips: [{ k: 'what', label: 'How many teachers asked' }], links: [{ k: 'codes', label: 'Invitation codes in Super Admin' }],
    parts: [{ k: 'teachers', label: 'The teachers', about: 'Each teacher’s name, email and what they told us.' }], must: [{ k: 'teachers' }, { l: 'codes' }],
    original: template('{what}', '', heading('{what}'), part('teachers'), text('Answer them in [Super Admin → Invitation codes](codes).'), footer('You get this because you look after ELT Suite invitations.')),
    examples: [{ name: 'One teacher', values: { what: 'A teacher asked for an invitation' }, links: { codes: `${SITE}/admin?tab=codes` }, parts: { teachers: { html: words('<b>Maya Lee</b> · maya@example.com · Lisbon · Adults<br>“I teach six classes a week.”'), text: 'Maya Lee <maya@example.com>' } } }],
  },
];
export const EMAIL = Object.fromEntries(EMAILS.map((e) => [e.key, e]));
