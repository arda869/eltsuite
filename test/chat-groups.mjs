// Group chats against the real rules: people can still be added after someone has left, by the teacher who started it only.
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { arrayRemove, arrayUnion, doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import { groupWith, groupWithout, managesGroup } from '../src/lib/groupMembers.ts';

if (!process.env.FIRESTORE_EMULATOR_HOST) throw Error('A disposable Firestore emulator is required.');
const env = await initializeTestEnvironment({ projectId: 'demo-chat-groups', firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
try {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    for (const t of ['ana', 'ben', 'cem', 'dee']) await setDoc(doc(db, 'users', t), { role: 'teacher' });
    await setDoc(doc(db, 'chats', 'team'), { kind: 'group', title: 'Team', createdBy: 'ana', classId: null, members: ['ana', 'ben', 'cem'], names: { ana: 'Ana', ben: 'Ben', cem: 'Cem' }, roles: { ana: 'teacher', ben: 'teacher', cem: 'teacher' }, lastAt: 1 });
  });
  const as = (who) => doc(env.authenticatedContext(who, { email: `${who}@example.com`, email_verified: true }).firestore(), 'chats', 'team');
  const now = async () => (await getDoc(as('ana'))).data();
  const dee = { key: 'dee', name: 'Dee', role: 'teacher' }, mia = { key: 'mia', name: 'Mia', role: 'learner', classId: 'c1' };

  await assertSucceeds(updateDoc(as('cem'), { members: arrayRemove('cem') }));
  // How it was written before: the person who left was still among the names, so nobody could be added.
  await assertFails(updateDoc(as('ana'), { members: arrayUnion('dee'), 'names.dee': 'Dee', 'roles.dee': 'teacher' }));
  await assertSucceeds(updateDoc(as('ana'), groupWith(await now(), [dee])));
  let g = await now();
  if (g.members.join() !== 'ana,ben,dee' || g.names.dee !== 'Dee' || 'cem' in g.names) throw Error('The group does not hold exactly the people in it.');

  // A learner can join a group that began with teachers only.
  await assertFails(updateDoc(as('ana'), { ...groupWith(g, [mia]), classId: 'c1' }));
  await assertSucceeds(updateDoc(as('ana'), groupWith(g, [mia])));
  g = await now();

  // Only the teacher who started it adds people or takes someone out.
  await assertFails(updateDoc(as('ben'), groupWith(g, [{ key: 'cem', name: 'Cem', role: 'teacher' }])));
  await assertFails(updateDoc(as('ben'), groupWithout(g, 'dee')));
  await assertSucceeds(updateDoc(as('ana'), groupWithout(g, 'dee')));
  await assertFails(getDoc(as('dee')));
  if (!managesGroup(g, 'ana') || managesGroup(g, 'ben')) throw Error('The wrong person is offered Add people.');
  console.log('PASS group chats: adding after someone leaves, a learner joining, and only the teacher who started it.');
} finally {
  await env.cleanup();
}
