// File sharing checks against the Firestore emulator (no live data): who can read a shared file's
// comments and write them, and who can change its parts.
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, setDoc, updateDoc, addDoc, collection, deleteDoc, deleteField, getDoc, getDocs, orderBy, query } from 'firebase/firestore';

const env = await initializeTestEnvironment({ projectId: 'demo-ai-access', firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
const id = 'shared-pdf';
try {
  await env.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore();
    for (const uid of ['owner', 'editor', 'reviewer', 'viewer', 'stranger']) await setDoc(doc(db, 'users', uid), { role: 'teacher' });
    await setDoc(doc(db, 'sharedDocs', id), {
      kind: 'pdf', owner: 'owner', title: 'Market day',
      members: { editor: { role: 'edit' }, reviewer: { role: 'comment' }, viewer: { role: 'view' } },
      memberIds: ['editor', 'reviewer', 'viewer'],
    });
    await setDoc(doc(db, 'sharedDocs', id, 'pdf', 'logo'), { page: 'p1', t: 'image', x: 10, y: 10, w: 80, h: 40, locked: true, fixed: true });
    await setDoc(doc(db, 'sharedDocs', id, 'comments', 'by-editor'), { by: 'editor', name: 'Sam', text: 'Bigger, please', at: 1, anchor: { el: 'logo', page: 'p1', x: 0.5, y: 0.5 } });
  });
  const as = (uid) => env.authenticatedContext(uid, { email: `${uid}@example.com` }).firestore();
  const editor = as('editor'), reviewer = as('reviewer'), viewer = as('viewer'), stranger = as('stranger');
  const comment = (uid) => ({ by: uid, name: uid, text: 'Move the title up', at: 2, anchor: { el: 'logo', page: 'p1', x: 0.5, y: 0.5 } });

  // A reviewer comments on a thing, but cannot move it, or add pages.
  await assertSucceeds(addDoc(collection(reviewer, 'sharedDocs', id, 'comments'), comment('reviewer')));
  await assertFails(addDoc(collection(reviewer, 'sharedDocs', id, 'comments'), comment('editor')));
  await assertFails(updateDoc(doc(reviewer, 'sharedDocs', id, 'pdf', 'logo'), { x: 40 }));
  await assertFails(setDoc(doc(reviewer, 'sharedDocs', id, 'pdf', 'p2'), { order: 1, w: 794, h: 1123 }));
  await assertFails(updateDoc(doc(reviewer, 'sharedDocs', id, 'comments', 'by-editor'), { done: true }));
  await assertFails(deleteDoc(doc(reviewer, 'sharedDocs', id, 'comments', 'by-editor')));

  // Someone who can only look cannot comment; someone it isn't shared with can do nothing.
  await assertFails(addDoc(collection(viewer, 'sharedDocs', id, 'comments'), comment('viewer')));
  await assertFails(addDoc(collection(stranger, 'sharedDocs', id, 'comments'), comment('stranger')));
  await assertFails(updateDoc(doc(stranger, 'sharedDocs', id, 'pdf', 'logo'), { x: 40 }));

  // An editor changes things and pages, and marks comments done, but cannot change who has the file.
  await assertSucceeds(updateDoc(doc(editor, 'sharedDocs', id, 'pdf', 'logo'), { x: 40 }));
  await assertSucceeds(setDoc(doc(editor, 'sharedDocs', id, 'pdf', 'p2'), { order: 1, w: 794, h: 1123 }));
  await assertSucceeds(updateDoc(doc(editor, 'sharedDocs', id, 'comments', 'by-editor'), { done: true }));
  await assertFails(updateDoc(doc(editor, 'sharedDocs', id), { memberIds: ['editor'] }));

  // Comments are read by everyone who can write them, in every kind of file, and by nobody else. Somebody who can only
  // view still reads the file, and a teacher what is in it.
  const roles = { editor: 'edit', suggester: 'suggest', reviewer: 'comment', viewer: 'view', visitor: 'view' };
  await env.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore();
    for (const uid of ['suggester', 'visitor', 'pupil']) await setDoc(doc(db, 'users', uid), { role: uid === 'pupil' ? 'learner' : 'teacher' });
    for (const kind of ['pdf', 'lesson', 'flash', 'minigame', 'survey', 'map']) {
      await setDoc(doc(db, 'sharedDocs', 'a-' + kind), {
        kind, owner: 'owner', title: 'Market day', memberIds: [...Object.keys(roles), 'pupil', 'helper'],
        members: { ...Object.fromEntries(Object.entries(roles).map(([uid, role]) => [uid, { role, ...(uid === 'visitor' ? { linkOnly: true } : {}) }])), pupil: { role: 'view', kind: 'learner' }, helper: { role: 'comment', kind: 'learner' } },
      });
      await setDoc(doc(db, 'sharedDocs', 'a-' + kind, 'comments', 'one'), { by: 'editor', name: 'Sam', text: 'Bigger, please', at: 1 });
      await setDoc(doc(db, 'sharedDocs', 'a-' + kind, 'comments', 'seen'), { by: 'viewer', name: 'Vera', text: 'From when I could comment', at: 2 });
      await setDoc(doc(db, 'sharedDocs', 'a-' + kind, 'tasks', 'one'), { title: 'Task 1', order: 1 });
    }
  });
  for (const kind of ['pdf', 'lesson', 'flash', 'minigame', 'survey', 'map']) {
    const list = (uid) => query(collection(as(uid), 'sharedDocs', 'a-' + kind, 'comments'), orderBy('at', 'asc')), one = (uid, c = 'one') => doc(as(uid), 'sharedDocs', 'a-' + kind, 'comments', c);
    for (const uid of ['owner', 'editor', 'suggester', 'reviewer', 'helper']) { await assertSucceeds(getDocs(list(uid))); await assertSucceeds(getDoc(one(uid))); }
    for (const uid of ['viewer', 'visitor', 'pupil', 'stranger']) { await assertFails(getDocs(list(uid))); await assertFails(getDoc(one(uid))); }
    // Tasks hold their answers, so a learner opens the file and gets its tasks from our server (test/shared-lesson.mjs).
    for (const uid of ['viewer', 'visitor', 'pupil']) { await assertSucceeds(getDoc(doc(as(uid), 'sharedDocs', 'a-' + kind))); await (uid === 'pupil' ? assertFails : assertSucceeds)(getDocs(collection(as(uid), 'sharedDocs', 'a-' + kind, 'tasks'))); }
  }
  // Given more than viewing, they read them; back to viewing, they don't.
  const give = (role) => env.withSecurityRulesDisabled((c) => updateDoc(doc(c.firestore(), 'sharedDocs', 'a-lesson'), { 'members.viewer.role': role }));
  const now = () => getDocs(collection(viewer, 'sharedDocs', 'a-lesson', 'comments'));
  await give('comment'); await assertSucceeds(now());
  await give('view'); await assertFails(now());

  // Writers change their own words. Everyone who can comment has one reaction of their own, on anything.
  const theirs = doc(reviewer, 'sharedDocs', id, 'comments', 'by-reviewer');
  await assertSucceeds(setDoc(theirs, comment('reviewer')));
  await assertSucceeds(updateDoc(theirs, { text: 'Move the title down', edited: 3 }));
  await assertFails(updateDoc(theirs, { by: 'editor' }));
  await assertFails(updateDoc(theirs, { at: 1 }));
  await assertFails(updateDoc(theirs, { text: 'x'.repeat(2001), edited: 3 }));
  await assertFails(updateDoc(doc(editor, 'sharedDocs', id, 'comments', 'by-reviewer'), { text: 'Changed', edited: 4 }));
  await assertSucceeds(updateDoc(doc(reviewer, 'sharedDocs', id, 'comments', 'by-editor'), { 're.reviewer': 'heart' }));
  await assertSucceeds(updateDoc(doc(as('owner'), 'sharedDocs', id, 'comments', 'by-editor'), { 're.owner': 'heart' }));
  await assertSucceeds(updateDoc(doc(reviewer, 'sharedDocs', id, 'comments', 'by-editor'), { 're.reviewer': deleteField() }));
  await assertFails(updateDoc(doc(reviewer, 'sharedDocs', id, 'comments', 'by-editor'), { 're.owner': deleteField() }));
  await assertFails(updateDoc(doc(reviewer, 'sharedDocs', id, 'comments', 'by-editor'), { 're.editor': 'heart' }));
  await assertFails(updateDoc(doc(reviewer, 'sharedDocs', id, 'comments', 'by-editor'), { 're.reviewer': 'heart', done: false }));
  await assertFails(updateDoc(doc(viewer, 'sharedDocs', id, 'comments', 'by-editor'), { 're.viewer': 'heart' }));
  await assertFails(updateDoc(doc(stranger, 'sharedDocs', id, 'comments', 'by-editor'), { 're.stranger': 'heart' }));

  // Comments at moments of a training video: the same, for the class.
  await env.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore();
    await setDoc(doc(db, 'classes', 'course'), { teacherId: 'owner', name: 'Course', status: 'active' });
    for (const uid of ['ana', 'ben']) { await setDoc(doc(db, 'users', uid), { role: 'learner', classId: 'course', learnerId: 'l-' + uid }); await setDoc(doc(db, 'classes', 'course', 'members', uid), { learnerId: 'l-' + uid }); }
  });
  const moment = (uid, m = 'one') => doc(as(uid), 'classes', 'course', 'ttnotes', 'video', 'c', m);
  await assertSucceeds(setDoc(moment('ana'), { by: 'ana', name: 'Ana', t: 12, text: 'Good question here', at: 1 }));
  await assertSucceeds(setDoc(moment('ben', 'answer'), { by: 'ben', name: 'Ben', t: 12, text: 'I agree', at: 2, parent: 'one' }));
  await assertSucceeds(updateDoc(moment('ana'), { text: 'A good question here', edited: 3 }));
  await assertSucceeds(updateDoc(moment('ben'), { 're.ben': 'heart' }));
  await assertFails(updateDoc(moment('ben'), { text: 'Changed', edited: 3 }));
  await assertFails(updateDoc(moment('ben'), { 're.ana': 'heart' }));
  await assertFails(updateDoc(moment('ana'), { t: 40 }));
  await assertFails(updateDoc(moment('stranger'), { 're.stranger': 'heart' }));
  // They are the class's own talk about the video, so everybody in the class reads them, and the teachers who can see the class.
  await env.withSecurityRulesDisabled((c) => updateDoc(doc(c.firestore(), 'classes', 'course'), { teacherIds: ['owner', 'looks'], coTeachers: { looks: { role: 'viewer', name: 'Lou' } } }));
  await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), 'users', 'looks'), { role: 'teacher' }));
  for (const uid of ['owner', 'looks', 'ana', 'ben']) await assertSucceeds(getDoc(moment(uid)));
  await assertFails(getDoc(moment('stranger')));

  console.log('File comments: read by the people who can comment; reviewers comment only, viewers and strangers cannot read or write them, editors cannot change who has the file.');
} finally {
  await env.cleanup();
}
