// Run against a disposable Firestore emulator: a class and its times in the calendar are one write, both or neither, and a
// session still goes only to a class its maker teaches.
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { deleteDoc, doc, getDoc, runTransaction, setDoc, updateDoc, writeBatch } from 'firebase/firestore';

if (!process.env.FIRESTORE_EMULATOR_HOST) throw Error('Firestore emulator required');
const env = await initializeTestEnvironment({ projectId: 'demo-class-times', firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
const need = (ok, say) => { if (!ok) throw Error(say); };
try {
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    for (const u of ['ann', 'bob', 'cat', 'paused']) await setDoc(doc(db, 'users', u), { role: 'teacher' });
    await setDoc(doc(db, 'users/mia'), { role: 'learner', classId: 'bobs' });
    await setDoc(doc(db, 'accounts/cat'), { org: 'school' }); await setDoc(doc(db, 'accounts/paused'), { suspended: true });
    await setDoc(doc(db, 'orgs/school'), { name: 'School', teachers: { cat: { role: 'teacher' } }, adminEmails: ['bob@example.com'], limits: { classes: 1 }, usage: { classes: 0 } });
    await setDoc(doc(db, 'classes/bobs'), { teacherId: 'bob', name: 'Bob’s', classCode: 'BOB-1' });
  });
  const as = (uid) => env.authenticatedContext(uid, { email: `${uid}@example.com`, email_verified: true }).firestore();
  const time = (owner, classId) => ({ owner, ownerName: owner, kind: 'class', title: 'New', classId, itemId: null, start: 1, mins: 60, tz: 'UTC', repeat: { freq: 'week', every: 1, days: [1], end: 'never' }, weeks: 1, skip: [], online: true, video: null, attendees: [], names: {}, live: null, at: 1 });
  // As createClass does it (src/lib/classes.ts).
  const make = (uid, id, { times = 1, org, teacher = uid, owner = uid } = {}, db = as(uid)) => runTransaction(db, async (tx) => {
    const orgRef = org && doc(db, 'orgs', org), used = org && (await tx.get(orgRef)).data().usage.classes;
    if (org) tx.update(orgRef, { 'usage.classes': used + 1 });
    tx.set(doc(db, 'classes', id), { teacherId: teacher, name: 'New', classCode: id, status: 'active', learnerCount: 0, ages: 'adults', lessonStyle: 'adult', kind: 'language', ...(org ? { org } : {}) });
    tx.set(doc(db, 'classCodes', id), { classId: id, teacherId: teacher, className: 'New', roster: [], ...(org ? { org } : {}) });
    for (let i = 0; i < times; i++) tx.set(doc(db, 'sessions', `${id}-${i}`), time(owner, id));
  });
  const there = (path) => env.withSecurityRulesDisabled(async (c) => { const d = await getDoc(doc(c.firestore(), path)); there.was = d.exists(); }).then(() => there.was);
  await assertSucceeds(make('ann', 'one', { times: 0 })); await assertSucceeds(make('ann', 'two')); await assertSucceeds(make('ann', 'seven', { times: 7 })); // a time of its own for every day
  await assertSucceeds(make('cat', 'org1', { org: 'school', times: 7 }));
  // Past the organisation's limit there is no class, and no times without one.
  await assertFails(make('cat', 'org2', { org: 'school', times: 2 })); need(!(await there('classes/org2')) && !(await there('sessions/org2-0')), 'half of it was made');
  await assertFails(make('paused', 'p')); await assertFails(make('mia', 'm'));
  // For somebody else, or in their class: no.
  await assertFails(make('ann', 'x', { owner: 'bob' })); await assertFails(make('ann', 'y', { teacher: 'bob' }));
  for (const u of ['ann', 'mia']) await assertFails(setDoc(doc(as(u), 'sessions/s1'), time(u, 'bobs')));
  await assertFails(setDoc(doc(as('ann'), 'sessions/s2'), time('ann', 'nowhere'))); await assertSucceeds(setDoc(doc(as('bob'), 'sessions/s3'), time('bob', 'bobs')));
  await assertFails(updateDoc(doc(as('ann'), 'sessions/two-0'), { classId: 'bobs' }));
  // Taking a class over in the same write doesn't work either.
  const ann = as('ann'), b = writeBatch(ann); b.update(doc(ann, 'classes/bobs'), { teacherId: 'ann' }); b.set(doc(ann, 'sessions/s4'), time('ann', 'bobs')); await assertFails(b.commit());
  await assertSucceeds(updateDoc(doc(as('ann'), 'sessions/two-0'), { mins: 90 })); await assertSucceeds(deleteDoc(doc(as('ann'), 'sessions/two-0')));
  // A class that isn't there can't be looked for, so a window that tries again takes a refusal as “not made”.
  await assertFails(getDoc(doc(as('ann'), 'classes/nowhere'))); await assertSucceeds(getDoc(doc(as('ann'), 'classes/seven')));
  console.log('Class times rules passed');
} finally { await env.cleanup(); }
