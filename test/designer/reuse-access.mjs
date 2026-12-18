// Designer sharing checks against the Firestore emulator (no live data): who can comment on a design,
// who can change its things, pages and saved versions, and who can share it as a team template.
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, setDoc, updateDoc, addDoc, collection, deleteDoc } from 'firebase/firestore';

const env = await initializeTestEnvironment({ projectId: 'demo-ai-access', firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
const id = 'reuse-design';
try {
  await env.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore();
    for (const uid of ['owner', 'editor', 'reviewer', 'viewer', 'stranger']) await setDoc(doc(db, 'users', uid), { role: 'teacher' });
    await setDoc(doc(db, 'sharedDocs', id), {
      kind: 'design', owner: 'owner', title: 'Market day',
      members: { editor: { role: 'edit' }, reviewer: { role: 'comment' }, viewer: { role: 'view' } },
      memberIds: ['editor', 'reviewer', 'viewer'],
    });
    await setDoc(doc(db, 'sharedDocs', id, 'dels', 'logo'), { page: 'p1', t: 'image', x: 10, y: 10, w: 80, h: 40, locked: true, fixed: true });
    await setDoc(doc(db, 'sharedDocs', id, 'comments', 'by-editor'), { by: 'editor', name: 'Sam', text: 'Bigger, please', at: 1, anchor: { el: 'logo', page: 'p1', x: 0.5, y: 0.5 } });
  });
  const as = (uid) => env.authenticatedContext(uid, { email: `${uid}@example.com` }).firestore();
  const owner = as('owner'), editor = as('editor'), reviewer = as('reviewer'), viewer = as('viewer'), stranger = as('stranger');
  const comment = (uid) => ({ by: uid, name: uid, text: 'Move the title up', at: 2, anchor: { el: 'logo', page: 'p1', x: 0.5, y: 0.5 } });

  // A reviewer comments on a thing, but cannot move it, add pages or save versions.
  await assertSucceeds(addDoc(collection(reviewer, 'sharedDocs', id, 'comments'), comment('reviewer')));
  await assertFails(addDoc(collection(reviewer, 'sharedDocs', id, 'comments'), comment('editor')));
  await assertFails(updateDoc(doc(reviewer, 'sharedDocs', id, 'dels', 'logo'), { x: 40 }));
  await assertFails(setDoc(doc(reviewer, 'sharedDocs', id, 'dpages', 'p2'), { order: 1, w: 794, h: 1123 }));
  await assertFails(setDoc(doc(reviewer, 'sharedDocs', id, 'dversions', 'v1'), { name: 'Before the review', at: 1 }));
  await assertFails(updateDoc(doc(reviewer, 'sharedDocs', id, 'comments', 'by-editor'), { done: true }));
  await assertFails(deleteDoc(doc(reviewer, 'sharedDocs', id, 'comments', 'by-editor')));

  // Someone who can only look cannot comment; someone it isn't shared with can do nothing.
  await assertFails(addDoc(collection(viewer, 'sharedDocs', id, 'comments'), comment('viewer')));
  await assertFails(addDoc(collection(stranger, 'sharedDocs', id, 'comments'), comment('stranger')));
  await assertFails(updateDoc(doc(stranger, 'sharedDocs', id, 'dels', 'logo'), { x: 40 }));

  // An editor changes things, pages and versions, and marks comments done, but cannot share the
  // design as a team template or change its kit.
  await assertSucceeds(updateDoc(doc(editor, 'sharedDocs', id, 'dels', 'logo'), { x: 40 }));
  await assertSucceeds(setDoc(doc(editor, 'sharedDocs', id, 'dpages', 'p2'), { order: 1, w: 794, h: 1123 }));
  await assertSucceeds(setDoc(doc(editor, 'sharedDocs', id, 'dversions', 'v1'), { name: 'Before the review', at: 1 }));
  await assertSucceeds(updateDoc(doc(editor, 'sharedDocs', id, 'comments', 'by-editor'), { done: true }));
  await assertFails(updateDoc(doc(editor, 'sharedDocs', id), { teamTemplate: true }));

  // The owner shares it as a team template and stops sharing it.
  await assertSucceeds(updateDoc(doc(owner, 'sharedDocs', id), { teamTemplate: true }));
  await assertSucceeds(updateDoc(doc(owner, 'sharedDocs', id), { teamTemplate: false }));
  console.log('Designer reuse: reviewers comment only, viewers and strangers cannot comment, editors cannot share a team template.');
} finally {
  await env.cleanup();
}
