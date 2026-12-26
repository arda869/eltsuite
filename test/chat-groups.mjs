// Group chats against the real rules: people can still be added after someone has left, by the teacher who started it only.
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { arrayRemove, arrayUnion, doc, getDoc, increment, setDoc, updateDoc, writeBatch } from 'firebase/firestore';
import { groupWith, groupWithout, managesGroup } from '../src/lib/groupMembers.ts';
import { lastAfter, reopenedAt } from '../src/lib/chatLast.ts';

if (!process.env.FIRESTORE_EMULATOR_HOST) throw Error('A disposable Firestore emulator is required.');
// Until the date in the rules a page opened before adding went through the server (test/who-may-write.mjs) still adds by itself.
const rules = readFileSync('firestore.rules', 'utf8').replace('timestamp.date(2027, 1, 15)', 'timestamp.date(2100, 1, 1)');
const env = await initializeTestEnvironment({ projectId: 'demo-chat-groups', firestore: { rules } });
try {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    for (const t of ['ana', 'ben', 'cem', 'dee']) await setDoc(doc(db, 'users', t), { role: 'teacher' });
    await setDoc(doc(db, 'classes', 'c1'), { teacherId: 'ana' });
    await setDoc(doc(db, 'chats', 'team'), { kind: 'group', title: 'Team', createdBy: 'ana', classId: 'c1', members: ['ana', 'ben', 'cem'], names: { ana: 'Ana', ben: 'Ben', cem: 'Cem' }, roles: { ana: 'teacher', ben: 'teacher', cem: 'teacher' }, lastAt: 1 });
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
  await assertFails(updateDoc(as('ana'), { ...groupWith(g, [mia]), classId: 'c2' }));
  await assertSucceeds(updateDoc(as('ana'), groupWith(g, [mia])));
  g = await now();

  // Only the teacher who started it adds people or takes someone out.
  await assertFails(updateDoc(as('ben'), groupWith(g, [{ key: 'cem', name: 'Cem', role: 'teacher' }])));
  await assertFails(updateDoc(as('ben'), groupWithout(g, 'dee')));
  await assertSucceeds(updateDoc(as('ana'), groupWithout(g, 'dee')));
  await assertFails(getDoc(as('dee')));
  if (!managesGroup(g, 'ana') || managesGroup(g, 'ben')) throw Error('The wrong person is offered Add people.');
  // A message taken back: its words leave the chat's line in the same write, by whoever wrote it only.
  await env.withSecurityRulesDisabled(async (ctx) => {
    await updateDoc(doc(ctx.firestore(), 'chats', 'team'), { last: { id: 'm1', by: 'ana', name: 'Ana', text: 'The old words', mentions: ['ben'] } });
    await setDoc(doc(ctx.firestore(), 'chats/team/msgs/m1'), { by: 'ana', at: 1, text: 'The old words' });
  });
  const take = (who) => { const ref = as(who), b = writeBatch(ref.firestore), last = lastAfter(g2, { id: 'm1', by: 'ana', at: 1, deleted: true }); b.update(doc(ref.firestore, 'chats/team/msgs/m1'), { deleted: true, text: '' }); b.update(ref, { searchRev: increment(1), last }); return b.commit(); };
  const g2 = await now();
  await assertFails(take('ben'));
  await assertSucceeds(take('ana'));
  if ((await now()).last.text !== 'Message deleted') throw Error('The chat still shows the words of a deleted message.');
  // A chat deleted from one's own list opens again; nobody can do that for someone else.
  await assertSucceeds(updateDoc(as('ben'), { 'hidden.ben': reopenedAt(5) }));
  await assertFails(updateDoc(as('ben'), { 'hidden.ana': reopenedAt(5) }));
  console.log('PASS group chats: adding after someone leaves, a learner joining, and only the teacher who started it.');
} finally {
  await env.cleanup();
}
