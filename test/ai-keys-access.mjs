// What the server notes about AI keys (whether one is saved, its region, its last check, who changed it) is only for the
// server: no browser reads or writes it, not even a super admin's. The suggestions switch stays a super admin's.
// Run: npx firebase-tools@14 emulators:exec --only firestore --project demo-ai-keys "node test/ai-keys-access.mjs"
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { deleteDoc, doc, getDoc, setDoc } from 'firebase/firestore';
if (!process.env.FIRESTORE_EMULATOR_HOST) throw Error('Firestore emulator required.');
const env = await initializeTestEnvironment({ projectId: 'demo-ai-keys', firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
const notes = ['aiRoutingLabCredentials/azureSpeech', 'aiRoutingLabCredentials/anthropic', 'aiRoutingLabAudit/a', 'aiRoutingModelChecks/claude-sonnet-5-5', 'aiRouting/settings'];
try {
  await env.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore();
    for (const id of ['teacher', 'learner']) await setDoc(doc(db, 'users', id), { role: id });
    await setDoc(doc(db, 'superAdmins', 'second@example.com'), { name: 'Second' });
    for (const path of notes) await setDoc(doc(db, path), { stored: true, status: 'verified', region: 'uksouth' });
    await setDoc(doc(db, 'admin/pronunciation'), { on: false });
  });
  const as = (uid, email) => env.authenticatedContext(uid, { email, email_verified: true }).firestore();
  const [owner, second, teacher, learner] = [as('owner', 'ardanurioglu@gmail.com'), as('second', 'second@example.com'), as('teacher', 'teacher@example.com'), as('learner', 'learner@example.com')];
  for (const db of [owner, second, teacher, learner, env.unauthenticatedContext().firestore()]) for (const path of notes) {
    await assertFails(getDoc(doc(db, path)));
    await assertFails(setDoc(doc(db, path), { status: 'verified' }, { merge: true }));
    await assertFails(deleteDoc(doc(db, path)));
  }
  for (const db of [teacher, learner]) await assertFails(setDoc(doc(db, 'admin/pronunciation'), { on: true }));
  await assertSucceeds(setDoc(doc(second, 'admin/pronunciation'), { on: true }));
  console.log('AI keys: the server’s notes stay on the server, and only super admins have the switch.');
} finally { await env.cleanup(); }
