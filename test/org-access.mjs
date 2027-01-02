// Organisations, invitation codes, class invitations and paused accounts, under the production
// Firestore rules. Emulator only.
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { arrayRemove, arrayUnion, collection, deleteDoc, deleteField, doc, getDoc, getDocs, increment, query, setDoc, updateDoc, where, writeBatch } from 'firebase/firestore';
if (!process.env.FIRESTORE_EMULATOR_HOST) throw Error('Disposable Firestore emulator required.');
const env = await initializeTestEnvironment({ projectId: process.env.ORG_TEST_PROJECT || 'demo-org-access', firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
const mail = (uid) => `${uid}@example.com`;
const as = (uid) => env.authenticatedContext(uid, { email: mail(uid), email_verified: true }).firestore();
const wrong = [];
const check = async (what, run) => { try { await run(); console.log('ok   ' + what); } catch (e) { wrong.push(what); console.log('FAIL ' + what + ': ' + String(e.message).split('\n')[0].slice(0, 160)); } };
const no = (what, p) => check(what, () => assertFails(p()));
const yes = (what, p) => check(what, () => assertSucceeds(p()));
const seed = (rows) => env.withSecurityRulesDisabled(async (c) => { for (const [path, data] of Object.entries(rows)) await setDoc(doc(c.firestore(), path), data); });
const batch = (db, ...steps) => { const b = writeBatch(db); for (const [op, path, data] of steps) b[op](doc(db, path), ...(data ? [data] : [])); return b.commit(); };
const teacher = (uid) => ({ [`users/${uid}`]: { role: 'teacher', displayName: uid, email: mail(uid) } });

try {
  await env.clearFirestore();
  // ---- A class invitation: the teacher asked adds themselves, and nobody else changes.
  const cls = {
    teacherId: 'ann', name: 'B1 Evening', classCode: 'AAA-111', status: 'active', learnerCount: 0,
    coTeachers: { bob: { role: 'co', email: mail('bob'), name: 'Bob' } }, teacherIds: ['bob'],
    invites: { 'cem@example,com': { role: 'viewer', by: 'Ann', at: 1 }, 'dee@example,com': { role: 'co', by: 'Ann', at: 1 } }, inviteEmails: [mail('cem'), mail('dee')],
  };
  await seed({ ...teacher('ann'), ...teacher('bob'), ...teacher('cem'), ...teacher('dee'), 'classes/c1': cls });
  const cem = as('cem');
  const joinClass = async (more = {}) => (await seed({ 'classes/c1': cls }), updateDoc(doc(cem, 'classes/c1'), {
    'coTeachers.cem': { role: 'viewer', email: mail('cem'), name: 'Cem' }, teacherIds: arrayUnion('cem'), 'invites.cem@example,com': deleteField(), inviteEmails: arrayRemove(mail('cem')), ...more,
  }));
  await no('class invitation: another teacher keeps their role', () => joinClass({ 'coTeachers.bob.role': 'viewer' }));
  await no('class invitation: another teacher stays in the class', () => joinClass({ 'coTeachers.bob': deleteField() }));
  await no('class invitation: nobody else is added', () => joinClass({ 'coTeachers.eve': { role: 'co', email: mail('eve'), name: 'Eve' } }));
  await no('class invitation: the list of teachers gains only them', () => joinClass({ teacherIds: ['cem'] }));
  await no('class invitation: other invitations stay', () => joinClass({ 'invites.dee@example,com': deleteField() }));
  await no('class invitation: other invited emails stay', () => joinClass({ inviteEmails: [] }));
  await no('class invitation: their role is the one offered', () => joinClass({ 'coTeachers.cem': { role: 'co', email: mail('cem'), name: 'Cem' } }));
  await no('class invitation: their entry carries their own email', () => joinClass({ 'coTeachers.cem': { role: 'viewer', email: mail('bob'), name: 'Cem' } }));
  await yes('class invitation: accepting works', () => joinClass());
  await yes('class invitation: saying no works', () => updateDoc(doc(as('dee'), 'classes/c1'), { 'invites.dee@example,com': deleteField(), inviteEmails: arrayRemove(mail('dee')) }));
  await yes('class invitation: the owner still changes roles', () => updateDoc(doc(as('ann'), 'classes/c1'), { 'coTeachers.cem.role': 'co' }));

  // ---- Adding a learner, as addLearners (src/lib/learners.ts) writes it: one write, counted where the
  // organisation has a limit of learners.
  const taught = (id, org) => ({
    [`classes/${id}`]: { teacherId: 'ann', name: id, classCode: `CODE-${id}`, status: 'active', learnerCount: 0, ...(org ? { org } : {}), coTeachers: { bob: { role: 'co', email: mail('bob'), name: 'Bob' }, cem: { role: 'viewer', email: mail('cem'), name: 'Cem' } }, teacherIds: ['bob', 'cem'] },
    [`classCodes/CODE-${id}`]: { classId: id, teacherId: 'ann', roster: [] },
  });
  const team = Object.fromEntries(['ann', 'bob', 'cem'].map((uid) => [uid, { name: uid, email: mail(uid) }]));
  await seed({
    ...taught('own', null), ...taught('free', 'open'), ...taught('kept', 'small'), ...taught('apart', 'elsewhere'), ...taught('full', 'packed'),
    'orgs/open': { name: 'Open', adminEmails: [], teachers: team },
    'orgs/small': { name: 'Small', adminEmails: [], teachers: team, limits: { learners: 5 }, usage: { learners: 1 } },
    'orgs/packed': { name: 'Packed', adminEmails: [], teachers: team, limits: { learners: 2 }, usage: { learners: 2 } },
    // Bob teaches a class here and belongs to another organisation.
    'orgs/elsewhere': { name: 'Elsewhere', adminEmails: [], teachers: { ann: team.ann }, limits: { learners: 5 }, usage: { learners: 1 } },
  });
  const addTo = (uid, id, org, n) => batch(as(uid),
    ['set', `classes/${id}/learners/${uid}-l`, { displayName: 'Hana', authUid: `${uid}-${id}-a` }], ['set', `classes/${id}/secrets/${uid}-l`, { pin: '1234' }], ['set', `classes/${id}/members/${uid}-${id}-a`, { learnerId: `${uid}-l`, displayName: 'Hana' }],
    ['set', `users/${uid}-${id}-a`, { role: 'learner', classId: id, learnerId: `${uid}-l`, displayName: 'Hana' }], ['update', `classCodes/CODE-${id}`, { roster: arrayUnion({ id: `${uid}-l`, name: 'Hana' }) }], ['update', `classes/${id}`, { learnerCount: increment(1) }],
    ...(org ? [['update', `orgs/${org}`, { 'usage.learners': n }]] : []));
  await yes('adding a learner: a co-teacher, in a class with no organisation', () => addTo('bob', 'own'));
  await yes('adding a learner: a co-teacher, in an organisation with no limit', () => addTo('bob', 'free'));
  await yes('adding a learner: a co-teacher of the organisation, counted', () => addTo('bob', 'kept', 'small', 2));
  await yes('adding a learner: its own teacher', () => addTo('ann', 'kept', 'small', 3));
  // The organisation's admin, who teaches nothing here: also in an older class, with no count of its learners yet, and in
  // an organisation that has never been counted, or is gone.
  await seed({
    ...teacher('boss'), ...taught('adm', 'run'), ...taught('new', 'fresh'), ...taught('left', 'gone'),
    'orgs/run': { name: 'Run', adminEmails: [mail('boss')], teachers: team }, 'orgs/fresh': { name: 'Fresh', adminEmails: [mail('boss')], teachers: team, limits: { learners: 5 } },
  });
  await env.withSecurityRulesDisabled((c) => updateDoc(doc(c.firestore(), 'classes/adm'), { learnerCount: deleteField() }));
  await yes('adding a learner: an admin of the organisation, in a class with no count yet', () => addTo('boss', 'adm'));
  await yes('adding a learner: an admin, the first one counted', () => addTo('boss', 'new', 'fresh', 1));
  await yes('adding a learner: a co-teacher, the next one', () => addTo('bob', 'new', 'fresh', 2));
  await yes('adding a learner: a co-teacher, when the organisation is gone', () => addTo('bob', 'left'));
  await no('adding a learner: someone who only looks at the class', () => addTo('cem', 'kept', 'small', 4));
  await no('adding a learner: not counted where there is a limit', () => addTo('bob', 'kept'));
  await no('adding a learner: past the organisation’s limit', () => addTo('bob', 'full', 'packed', 3));
  // The app can't count for them either, so it says why (LearnersTab) instead of blaming the connection.
  await no('adding a learner: a co-teacher from another organisation, where there is a limit', () => addTo('bob', 'apart'));
  await no('adding a learner: nor do they change the count', () => addTo('bob', 'apart', 'elsewhere', 2));

  // ---- An organisation's code: joining takes one use of it, in the same write.
  const code = (org, uses, maxUses, by = 'head') => ({ org, orgName: 'School', uses, maxUses, usedBy: {}, expires: 0, by });
  await seed({
    ...teacher('head'), ...teacher('fay'), ...teacher('gus'), ...teacher('hal'),
    'orgs/school': { name: 'School', adminEmails: [mail('head')], teachers: { head: { name: 'Head', email: mail('head') } }, limits: { teachers: 6 } },
    'orgs/college': { name: 'College', adminEmails: [mail('ivy')], teachers: {} },
    'inviteCodes/GOOD-AAAA': code('school', 0, 2), 'inviteCodes/FULL-AAAA': code('school', 2, 2), 'inviteCodes/OTHR-AAAA': code('college', 0, 9),
  });
  const useCode = (uid, c) => ['update', `inviteCodes/${c}`, { uses: increment(1), [`usedBy.${uid}`]: { at: 1 } }];
  const named = (uid, c, more) => ['set', `inviteCodeUses/${c}_${uid}`, { code: c, org: 'school', uid, name: uid, email: mail(uid), at: 1, ...more }];
  const entry = (uid, more) => ['update', 'orgs/school', { [`teachers.${uid}`]: { name: uid, email: mail(uid), ...more } }];
  const account = (uid, more) => ['set', `accounts/${uid}`, { org: 'school', ...more }];
  const fay = as('fay');
  await no('code: joining without taking a use', () => batch(fay, entry('fay', { code: 'GOOD-AAAA' }), account('fay', { code: 'GOOD-AAAA' })));
  await no('code: the place in the organisation alone', () => batch(fay, entry('fay', { code: 'GOOD-AAAA' })));
  await no('code: the account alone', () => batch(fay, account('fay', { code: 'GOOD-AAAA' })));
  await no('code: a use taken without joining', () => batch(fay, useCode('fay', 'GOOD-AAAA')));
  await no('code: one with no uses left', () => batch(fay, useCode('fay', 'FULL-AAAA'), entry('fay', { code: 'FULL-AAAA' }), account('fay', { code: 'FULL-AAAA' })));
  await no('code: another organisation’s', () => batch(fay, useCode('fay', 'OTHR-AAAA'), entry('fay', { code: 'OTHR-AAAA' }), account('fay', { code: 'OTHR-AAAA' })));
  await no('code: their entry says who they are and nothing more', () => batch(fay, useCode('fay', 'GOOD-AAAA'), entry('fay', { code: 'GOOD-AAAA', trainer: true }), account('fay', { code: 'GOOD-AAAA' })));
  const joinAs = (...more) => batch(fay, useCode('fay', 'GOOD-AAAA'), entry('fay', { code: 'GOOD-AAAA' }), account('fay', { code: 'GOOD-AAAA' }), ...more);
  await no('code: a name kept without using the code', () => batch(fay, named('fay', 'GOOD-AAAA')));
  await no('code: somebody else’s name kept with it', () => joinAs(['set', 'inviteCodeUses/GOOD-AAAA_gus', { code: 'GOOD-AAAA', org: 'school', uid: 'gus', name: 'Gus', email: mail('gus'), at: 1 }]));
  await no('code: another email than their own', () => joinAs(named('fay', 'GOOD-AAAA', { email: mail('gus') })));
  await no('code: kept for another organisation', () => joinAs(named('fay', 'GOOD-AAAA', { org: 'college' })));
  await yes('code: a teacher with an account joins, and the name is kept for the admins', () => joinAs(named('fay', 'GOOD-AAAA')));
  await yes('code: its admins see who used it', () => getDocs(query(collection(as('head'), 'inviteCodeUses'), where('org', '==', 'school'))));
  await no('code: another organisation’s admins don’t', () => getDocs(query(collection(as('ivy'), 'inviteCodeUses'), where('org', '==', 'school'))));
  await no('code: somebody who only has the code doesn’t', () => getDoc(doc(as('gus'), 'inviteCodeUses/GOOD-AAAA_fay')));
  await no('code: nor the person who used it, about anyone', () => getDocs(collection(fay, 'inviteCodeUses')));
  await no('code: a name kept is not changed later', () => updateDoc(doc(fay, 'inviteCodeUses/GOOD-AAAA_fay'), { name: 'Someone' }));
  await no('code: the same teacher takes a second use', () => batch(fay, useCode('fay', 'GOOD-AAAA')));
  await seed({ 'accounts/gus': { plan: 'free', name: 'Gus' } });
  await yes('code: a teacher whose account has a plan joins', () => batch(as('gus'), useCode('gus', 'GOOD-AAAA'), entry('gus', { code: 'GOOD-AAAA' }), ['update', 'accounts/gus', { org: 'school', code: 'GOOD-AAAA' }]));
  await no('code: used up now', () => batch(as('hal'), useCode('hal', 'GOOD-AAAA'), entry('hal', { code: 'GOOD-AAAA' }), account('hal', { code: 'GOOD-AAAA' })));

  // ---- A new admin takes a teacher's place: with none left the invitation can be made, and joining waits for the limit.
  const school1 = (teachers) => ({ name: 'One', adminEmails: [], teachers: { ann: { name: 'Ann', email: mail('ann') } }, limits: { teachers } });
  await seed({ ...teacher('kit'), 'orgs/one': school1(1), 'superAdmins/boss2@example.com': { name: 'Boss' }, ...teacher('boss2') });
  await yes('admin: a super admin invites one past the limit', () => setDoc(doc(as('boss2'), 'orgInvites/i-kit'), { org: 'one', orgName: 'One', email: mail('kit'), name: 'Kit', admin: true, status: 'pending', by: 'boss2', byName: 'Boss', at: 1 }));
  const kitJoins = () => batch(as('kit'), ['update', 'orgs/one', { 'teachers.kit': { name: 'Kit', email: mail('kit'), invite: 'i-kit' }, adminEmails: arrayUnion(mail('kit')) }], ['set', 'accounts/kit', { org: 'one', invite: 'i-kit' }], ['update', 'orgInvites/i-kit', { status: 'accepted', uid: 'kit', answeredAt: 1 }]);
  await no('admin: joining past the limit', kitJoins);
  await seed({ 'orgs/one': school1(2) });
  await yes('admin: joining once the limit is raised', kitJoins);

  // ---- Out of an organisation: only the server takes a teacher out, with their classes (test/org-leaver.mjs).
  const invite = (uid, more = {}) => ({ org: 'college', orgName: 'College', email: mail(uid), name: uid, status: 'pending', by: 'ivy', ...more });
  await seed({ 'orgInvites/i-fay': invite('fay'), ...teacher('jo'), 'orgInvites/i-jo': invite('jo'), 'accounts/fay': { org: 'school' } });
  const accept = (uid) => [['update', 'orgs/college', { [`teachers.${uid}`]: { name: uid, email: mail(uid), title: 'Teacher', invite: `i-${uid}` } }], ['update', `accounts/${uid}`, { org: 'college', invite: `i-${uid}` }], ['update', `orgInvites/i-${uid}`, { status: 'accepted', uid, answeredAt: 1 }]];
  const leave = (uid, more = {}) => ['update', 'orgs/school', { [`teachers.${uid}`]: deleteField(), ...more }];
  await no('invitation: the account changes without a place in the organisation', () => batch(fay, accept('fay')[1]));
  await no('leaving: a teacher takes themselves out', () => batch(fay, leave('fay')));
  await no('leaving: also with another invitation', () => batch(fay, ...accept('fay'), leave('fay')));
  await no('leaving: into another organisation without leaving the first', () => batch(fay, ...accept('fay')));
  await no('leaving: an admin takes a teacher out', () => batch(as('head'), leave('fay')));
  await yes('an admin still changes a job title', () => batch(as('head'), ['update', 'orgs/school', { 'teachers.fay.title': 'Lead teacher' }]));
  await seed({ 'superAdmins/sue@x.com': { by: 'owner' } });
  const sue = env.authenticatedContext('sue', { email: 'sue@x.com', email_verified: true }).firestore();
  await no('leaving: a super admin takes a teacher out', () => batch(sue, leave('fay')));
  await yes('a super admin still puts one in', () => batch(sue, ['update', 'orgs/school', { 'teachers.zoe': { name: 'Zoe', email: mail('zoe') } }]));
  const made = (org, more = {}) => ({ name: 'New class', level: 'B1', teacherId: 'jo', classCode: 'NEW-111', status: 'active', learnerCount: 0, ...(org ? { org } : {}), ...more });
  await no('a class of an organisation, by a teacher who isn’t in it', () => setDoc(doc(as('jo'), 'classes/n1'), made('school')));
  await yes('a class of their own', () => setDoc(doc(as('jo'), 'classes/n2'), made(null)));
  await seed({ 'orgLeavers/school_fay': { org: 'school', uid: 'fay' } });
  await no('what is still to do for somebody who left', () => getDoc(doc(as('head'), 'orgLeavers/school_fay')));
  await seed({ 'accounts/jo': { plan: 'free' } });
  await yes('invitation: a teacher with no organisation accepts', () => batch(as('jo'), ...accept('jo')));

  // ---- A paused account still reads what is theirs, and changes nothing.
  const p = 'pia', db = as(p);
  await seed({
    ...teacher(p), [`accounts/${p}`]: { org: 'school', suspended: true },
    'orgs/school': { name: 'School', adminEmails: [mail(p)], teachers: { [p]: { name: 'Pia', email: mail(p) }, lou: { name: 'Lou', email: mail('lou') } } },
    'classes/p1': { teacherId: p, name: 'A2', classCode: 'PPP-111', status: 'active', learnerCount: 0, org: 'school' },
    'classes/o1': { teacherId: 'ann', lessonEditorIds: [p], name: 'C1', classCode: 'OOO-111', status: 'active', learnerCount: 0 },
    'classes/o1/items/l1': { title: 'Lesson', editors: { [p]: { name: 'Pia' } } },
    'classes/o1/items/l1/tasks/t1': { title: 'Task', hidden: false },
    'classCodes/PPP-111': { teacherId: p, classId: 'p1' },
    'sharedDocs/f1': { owner: p, memberIds: [], members: {}, title: 'File', kind: 'lesson' }, 'sharedDocs/f1/tasks/t1': { title: 'Task' }, 'sharedDocs/f1/comments/k1': { by: p, text: 'Hello', done: false },
    'sharedDocs/f2': { owner: 'ann', memberIds: [p], members: { [p]: { role: 'edit' } }, title: 'Shared file', kind: 'lesson' },
    'sharedFolders/d1': { owner: p, memberIds: [], members: {}, name: 'Folder' }, 'shares/s1': { owner: p, mode: 'link', title: 'Share' },
    [`users/${p}/archive/a1`]: { name: 'Sound' }, [`users/${p}/archiveFolders/af1`]: { name: 'Folder' },
    'inviteCodes/PAUS-AAAA': code('school', 0, 5), 'orgInvites/i-p': { org: 'school', email: mail('new'), status: 'pending', by: p },
    'chats/ch1': { kind: 'dm', members: [p, 'ann'], roles: { [p]: 'teacher', ann: 'teacher' }, createdBy: p },
    'sessions/se1': { owner: p, title: 'Meeting', attendees: [] }, 'studios/st1': { host: p, members: [p, 'ann'] },
  });
  const writes = {
    'a class’s name': () => updateDoc(doc(db, 'classes/p1'), { name: 'B2' }),
    'deleting a class': () => deleteDoc(doc(db, 'classes/p1')),
    'a class code': () => updateDoc(doc(db, 'classCodes/PPP-111'), { note: 'x' }),
    'a lesson shared with them': () => updateDoc(doc(db, 'classes/o1/items/l1'), { title: 'New' }),
    'a task in it': () => updateDoc(doc(db, 'classes/o1/items/l1/tasks/t1'), { title: 'New' }),
    'their file': () => updateDoc(doc(db, 'sharedDocs/f1'), { title: 'New' }),
    'deleting their file': () => deleteDoc(doc(db, 'sharedDocs/f1')),
    'a task in their file': () => updateDoc(doc(db, 'sharedDocs/f1/tasks/t1'), { title: 'New' }),
    'a comment': () => setDoc(doc(db, 'sharedDocs/f1/comments/k2'), { by: p, text: 'Hi' }),
    'a file shared with them': () => updateDoc(doc(db, 'sharedDocs/f2'), { title: 'New' }),
    'a folder': () => updateDoc(doc(db, 'sharedFolders/d1'), { name: 'New' }),
    'something they share': () => updateDoc(doc(db, 'shares/s1'), { title: 'New' }),
    'their media': () => updateDoc(doc(db, `users/${p}/archive/a1`), { name: 'New' }),
    'deleting their media': () => deleteDoc(doc(db, `users/${p}/archive/a1`)),
    'a media folder': () => updateDoc(doc(db, `users/${p}/archiveFolders/af1`), { name: 'New' }),
    'the organisation’s rules': () => updateDoc(doc(db, 'orgs/school'), { outside: false }),
    'an invitation': () => setDoc(doc(db, 'orgInvites/i-p2'), { org: 'school', email: mail('two'), status: 'pending', by: p }),
    'taking an invitation back': () => deleteDoc(doc(db, 'orgInvites/i-p')),
    'an invitation code': () => setDoc(doc(db, 'inviteCodes/PAUS-BBBB'), code('school', 0, 5, p)),
    'turning a code off': () => updateDoc(doc(db, 'inviteCodes/PAUS-AAAA'), { off: true }),
    'a message': () => setDoc(doc(db, 'chats/ch1/msgs/m1'), { by: p, text: 'Hi' }),
    'a meeting': () => updateDoc(doc(db, 'sessions/se1'), { title: 'New' }),
    'recording together': () => updateDoc(doc(db, 'studios/st1'), { state: 'recording' }),
  };
  const reads = ['classes/p1', 'classes/o1', 'classes/o1/items/l1/tasks/t1', 'sharedDocs/f1', 'sharedDocs/f1/tasks/t1', 'sharedDocs/f2', 'sharedFolders/d1', `users/${p}/archive/a1`, `users/${p}/archiveFolders/af1`, 'orgs/school', 'chats/ch1', 'sessions/se1', 'studios/st1'];
  for (const [what, run] of Object.entries(writes)) await no('paused: ' + what, run);
  for (const path of reads) await yes('paused: reads ' + path, () => getDoc(doc(db, path)));
  // A lesson file's tasks, sounds and what is said in them, one and all: their own and one shared with them, never a stranger's. Learners none of it.
  const parts = ['tasks', 'mediaScripts', 'activityMedia', 'media'], file = (owner, members) => ({ owner, memberIds: Object.keys(members), members, title: 'Lesson', kind: 'lesson' });
  const rows = (id) => Object.fromEntries(parts.map((part) => [`sharedDocs/${id}/${part}/x`, { title: 'X' }]));
  await seed({ 'sharedDocs/mine': file(p, { lu: { role: 'view' } }), 'sharedDocs/given': file('ann', { [p]: { role: 'edit' }, lu: { role: 'view' } }), 'sharedDocs/other': file('ann', {}), ...rows('mine'), ...rows('given'), ...rows('other') });
  const pupil = env.authenticatedContext('lu', { email: 'lu1@learners.lesson-lit.firebaseapp.com' }).firestore();
  for (const part of parts) {
    for (const id of ['mine', 'given']) {
      await yes(`paused: reads ${part} in the lesson file “${id}”`, async () => { await getDoc(doc(db, `sharedDocs/${id}/${part}/x`)); await getDocs(collection(db, `sharedDocs/${id}/${part}`)); });
      await no(`paused: changes ${part} in the lesson file “${id}”`, () => updateDoc(doc(db, `sharedDocs/${id}/${part}/x`), { title: 'New' }));
      await no(`a learner lists ${part} in the lesson file “${id}”`, () => getDocs(collection(pupil, `sharedDocs/${id}/${part}`)));
      if (part !== 'media') await no(`a learner opens ${part} in the lesson file “${id}”`, () => getDoc(doc(pupil, `sharedDocs/${id}/${part}/x`)));
    }
    await no(`paused: reads ${part} in a file that isn’t theirs`, () => getDoc(doc(db, `sharedDocs/other/${part}/x`)));
  }
  // The same writes work once the account is turned back on (deleting last).
  await seed({ [`accounts/${p}`]: { org: 'school', suspended: false } });
  for (const [what, run] of Object.entries(writes).sort(([a], [b]) => Number(a.startsWith('deleting')) - Number(b.startsWith('deleting')))) await yes('turned back on: ' + what, run);

  // A super admin is never paused: the screen lets them in, so the rules do too.
  await seed({ 'superAdmins/sup@example.com': { name: 'Sup' }, 'users/sup': { role: 'teacher', displayName: 'Sup' }, 'accounts/sup': { suspended: true } });
  const sup = env.authenticatedContext('sup', { email: 'sup@example.com', email_verified: true }).firestore();
  await yes('a super admin marked as paused saves a file of their own', () => setDoc(doc(sup, 'users/sup/archive/a1'), { kind: 'doc', name: 'Mine' }));
  // Learners write as before: they have no account record of this kind.
  const learner = env.authenticatedContext('lu', { email: 'lu1@learners.lesson-lit.firebaseapp.com' }).firestore();
  await seed({ 'users/lu': { role: 'learner', classId: 'o1', learnerId: 'lid', displayName: 'Lu' }, 'classes/o1/members/lu': { learnerId: 'lid' }, 'chats/ch2': { kind: 'dm', members: ['lid', 'ann'], roles: { lid: 'learner', ann: 'teacher' }, createdBy: 'ann' } });
  await yes('a learner sends a message', () => setDoc(doc(learner, 'chats/ch2/msgs/m1'), { by: 'lid', text: 'Hi' }));
  await yes('a learner marks a chat as read', () => updateDoc(doc(learner, 'chats/ch2'), { 'read.lid': 1 }));
} finally { await env.cleanup(); }
if (wrong.length) { console.error(`${wrong.length} wrong:\n- ${wrong.join('\n- ')}`); process.exit(1); }
console.log('PASS organisations, codes, class invitations and paused accounts');
