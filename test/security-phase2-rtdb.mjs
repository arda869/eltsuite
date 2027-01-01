import { readFile } from 'node:fs/promises';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { get, ref, set, update } from 'firebase/database';

if (!process.env.FIREBASE_DATABASE_EMULATOR_HOST) throw Error('A disposable Realtime Database emulator is required.');
const [host, port] = process.env.FIREBASE_DATABASE_EMULATOR_HOST.split(':');
const projectId = 'demo-phase2-security';
const env = await initializeTestEnvironment({
  projectId,
  database: { host, port: Number(port), rules: await readFile('database.rules.json', 'utf8') },
});
try {
  const owner = env.authenticatedContext('teacher').database();
  const co = env.authenticatedContext('co').database();
  const attacker = env.authenticatedContext('attacker').database();
  await assertFails(set(ref(attacker, 'classOwners/c1'), 'attacker'));
  await assertFails(set(ref(attacker, 'classTeachers/c1/attacker'), true));
  await env.withSecurityRulesDisabled(async ctx => {
    await set(ref(ctx.database(), 'classOwners/c1'), 'teacher');
    await set(ref(ctx.database(), 'classTeachers/c1/co'), true);
  });
  await assertFails(get(ref(attacker, 'classOwners/c1')));
  await assertFails(get(ref(attacker, 'classTeachers/c1')));
  await assertFails(set(ref(owner, 'classTeachers/c1/attacker'), true));
  await assertFails(set(ref(attacker, 'sessions/c1/pointer'), { taskId: 't1', x: 0, y: 0 }));
  await assertSucceeds(set(ref(owner, 'sessions/c1/pointer'), { taskId: 't1', x: 0, y: 0 }));
  await assertSucceeds(set(ref(co, 'sessions/c1/pointer'), { taskId: 't1', x: 1, y: 1 }));
  const viewer = env.authenticatedContext('viewer').database();
  const commenter = env.authenticatedContext('commenter').database();
  const peer = env.authenticatedContext('peer').database();
  await assertFails(get(ref(attacker, 'collab/orphan')));
  await assertFails(set(ref(attacker, 'collab/orphan/u/a'), { by: 'attacker', u: 'data' }));
  await env.withSecurityRulesDisabled(async ctx => {
    await set(ref(ctx.database(), 'collabAccess/file1'), {
      read: { teacher: true, viewer: true, commenter: true },
      edit: { teacher: true }, comment: { teacher: true, commenter: true },
      peer: { peer: true }, flags: { teacher: true },
    });
  });
  await assertFails(get(ref(attacker, 'collab/file1')));
  await assertFails(set(ref(attacker, 'collab/file1/u/a'), { by: 'attacker', u: 'data' }));
  // A viewer reads the text and who is there, not the comments, so never the whole of it at once.
  for (const part of ['u', 'snap', 'init', 'aw', 'who', 'versions']) await assertSucceeds(get(ref(viewer, `collab/file1/${part}`)));
  await assertFails(get(ref(viewer, 'collab/file1'))); await assertFails(get(ref(viewer, 'collab/file1/c')));
  await assertSucceeds(get(ref(commenter, 'collab/file1')));
  await assertFails(set(ref(viewer, 'collab/file1/u/a'), { by: 'viewer', u: 'data' }));
  await assertFails(set(ref(commenter, 'collab/file1/u/a'), { by: 'commenter', u: 'data' }));
  await assertSucceeds(set(ref(commenter, 'collab/file1/c/a'), { by: 'commenter', text: 'A comment' }));
  await assertSucceeds(set(ref(owner, 'collab/file1/u/a'), { by: 'teacher', u: 'data' }));
  await assertFails(get(ref(peer, 'collab/file1')));
  await assertSucceeds(get(ref(peer, 'collab/file1/flags/shared')));
  await assertFails(get(ref(attacker, 'collab/file1/flags/shared')));
  await assertSucceeds(set(ref(owner, 'collab/file1/flags/shared'), true));
  await assertSucceeds(get(ref(peer, 'collab/file1')));
  await assertFails(set(ref(peer, 'collab/file1/u/a'), { by: 'peer', u: 'data' }));
  await assertSucceeds(set(ref(peer, 'collab/file1/c/b'), { by: 'peer', text: 'Peer comment' }));
  await assertFails(get(ref(attacker, 'collabAccess/file1')));
  await env.withSecurityRulesDisabled(async ctx => { await set(ref(ctx.database(), 'collabAccess/file1/read/viewer'), null); });
  await assertFails(get(ref(viewer, 'collab/file1/u')));
  await assertFails(get(ref(viewer, 'collab/file1')));
  // Copies of a task taught live: the teacher says who is in which; a learner reaches only theirs.
  const mia = env.authenticatedContext('mia').database(), leo = env.authenticatedContext('leo').database();
  const said = (b, v = '"went"') => ({ v, b, t: 1 });
  const at = 'copies/c1/t1';
  await assertFails(set(ref(mia, `${at}/who/mia`), 'g-1'));
  await assertFails(set(ref(attacker, `${at}/who/attacker`), 'class'));
  await assertSucceeds(set(ref(co, `${at}/who`), { mia: 'g-1', leo: 'g-2' }));
  await assertSucceeds(get(ref(mia, `${at}/who/mia`)));
  await assertFails(get(ref(mia, `${at}/who/leo`)));
  await assertSucceeds(set(ref(mia, `${at}/c/g-1/r/t1/q1`), said('mia')));
  await assertFails(set(ref(mia, `${at}/c/g-1/r/t1/q1`), said('leo')));
  await assertFails(set(ref(mia, `${at}/c/g-1/r/t1/q1`), said('mia', 'x'.repeat(100001))));
  await assertFails(set(ref(leo, `${at}/c/g-1/r/t1/q1`), said('leo')));
  await assertFails(get(ref(leo, `${at}/c/g-1`)));
  await assertFails(get(ref(mia, `${at}/c`)));
  await assertSucceeds(get(ref(mia, `${at}/c/g-1`)));
  await assertSucceeds(get(ref(owner, `${at}/c`)));
  await assertSucceeds(set(ref(owner, `${at}/c/g-1/r/t1/q1`), said('teacher')));
  await assertSucceeds(set(ref(mia, `${at}/c/g-1/p/mia`), { n: 'Mia' }));
  await assertFails(set(ref(mia, `${at}/c/g-1/p/leo`), { n: 'Leo' }));
  await assertFails(set(ref(mia, `${at}/c/g-2/p/mia`), { n: 'Mia' }));
  // What someone points at: short, with a place from 0 to 1 and nothing else, only for themselves and only in their copy.
  const points = (h) => ({ n: 'Mia', v: 't1', h });
  await assertSucceeds(set(ref(mia, `${at}/c/g-1/p/mia`), points({ k: '|qq1~0|button#1x~0|', n: 5, c: 5 })));
  await assertSucceeds(update(ref(mia, `${at}/c/g-1/p/mia`), { v: 't1', h: { k: '|b0~0||', n: 6, x: 0.5, y: 1 } }));
  await assertFails(update(ref(mia, `${at}/c/g-1/p/mia`), { h: { k: 'x'.repeat(201), n: 7 } }));
  await assertFails(update(ref(mia, `${at}/c/g-1/p/mia`), { h: { k: '', n: 7 } }));
  await assertFails(update(ref(mia, `${at}/c/g-1/p/mia`), { h: { k: 1, n: 7 } }));
  await assertFails(update(ref(mia, `${at}/c/g-1/p/mia`), { h: { k: 'a' } }));
  await assertFails(update(ref(mia, `${at}/c/g-1/p/mia`), { h: { k: 'a', n: 7, x: 1.2, y: 0 } }));
  await assertFails(update(ref(mia, `${at}/c/g-1/p/mia`), { h: { k: 'a', n: 7, x: 0, y: -1 } }));
  await assertFails(update(ref(mia, `${at}/c/g-1/p/mia`), { h: { k: 'a', n: 7, words: 'the answer' } }));
  await assertFails(update(ref(mia, `${at}/c/g-1/p/mia`), { h: 'a' }));
  await assertFails(set(ref(leo, `${at}/c/g-1/p/leo/h`), { k: 'a', n: 1 }));
  await assertFails(set(ref(leo, `${at}/c/g-1/p/mia/h`), { k: 'a', n: 1 }));
  await assertSucceeds(update(ref(owner, `${at}/c/g-1/p/teacher`), { n: 'Teacher', teacher: true, h: { k: 'a', n: 1 } }));
  await assertSucceeds(update(ref(mia, `${at}/c/g-1/p/mia`), { h: null }));
  // Selected words: the names of the first and last, never the words.
  const words = { k: '|b0~0||1.abcd', to: '|b0~0||4.efgh', a: 0, b: 3, n: 1 };
  await assertSucceeds(update(ref(mia, `${at}/c/g-1/p/mia`), { v: 't1', t: words }));
  await assertFails(update(ref(mia, `${at}/c/g-1/p/mia`), { t: { ...words, said: 'the answer' } }));
  await assertFails(update(ref(mia, `${at}/c/g-1/p/mia`), { t: { ...words, to: 'x'.repeat(201) } }));
  await assertFails(update(ref(mia, `${at}/c/g-1/p/mia`), { t: { k: 'a', n: 1 } }));
  await assertSucceeds(update(ref(mia, `${at}/c/g-1/p/mia`), { t: null }));
  // A person who has gone is not brought back by a last movement.
  await assertSucceeds(set(ref(mia, `${at}/c/g-1/p/mia`), null));
  await assertFails(update(ref(mia, `${at}/c/g-1/p/mia`), { h: { k: 'a', n: 8 } }));
  // On their own: only that learner and the teacher.
  await assertSucceeds(set(ref(leo, `${at}/c/l-leo/r/t1/q1`), said('leo')));
  await assertFails(get(ref(mia, `${at}/c/l-leo`)));
  await assertSucceeds(set(ref(owner, `${at}/c/l-leo/r/t1/q1`), said('teacher')));
  // The final scores of a minigame: the class's teachers put them in each copy, a learner reads them in their own and writes them nowhere.
  const scores = { up: 1, t: 1, r: 1, l: [{ n: 'Leo', s: 40, me: 1 }, { n: 'Mia', s: 20 }] };
  for (const teacher of [owner, co]) await assertSucceeds(update(ref(teacher, `${at}/c`), { 'l-leo/final/m1': scores, 'g-1/final/m1': scores }));
  await assertSucceeds(get(ref(leo, `${at}/c/l-leo`)));
  await assertFails(get(ref(leo, `${at}/c/g-1/final`)));
  await assertFails(set(ref(leo, `${at}/c/l-leo/final/m1`), scores));
  await assertFails(set(ref(leo, `${at}/c/l-leo/final/m1/l/0/s`), 900));
  await assertFails(set(ref(attacker, `${at}/c/l-leo/final/m1`), scores));
  // The lesson closed: no copy of the task takes a learner's answer until it opens again. What is there can still be read.
  const shut = (v) => env.withSecurityRulesDisabled(async ctx => { await set(ref(ctx.database(), `${at}/shut`), v); });
  await assertFails(set(ref(mia, `${at}/shut`), null));
  await shut(true);
  await assertFails(set(ref(mia, `${at}/c/g-1/r/t1/q1`), said('mia')));
  await assertFails(set(ref(leo, `${at}/c/l-leo/r/t1/q1`), said('leo')));
  await assertSucceeds(get(ref(mia, `${at}/c/g-1`)));
  await assertSucceeds(set(ref(mia, 'copies/c1/t2/c/l-mia/r/t2/q1'), said('mia')));
  await shut(null);
  await assertSucceeds(set(ref(mia, `${at}/c/g-1/r/t1/q1`), said('mia')));
  // Checked: the group can read it and nobody in it can change it, or say it is checked themselves.
  await assertFails(set(ref(mia, `${at}/c/g-1/done/t1`), { by: 'mia', at: 1 }));
  await env.withSecurityRulesDisabled(async ctx => { await set(ref(ctx.database(), `${at}/c/g-1/done/t1`), { by: 'mia', at: 1 }); });
  await assertFails(set(ref(mia, `${at}/c/g-1/r/t1/q1`), said('mia')));
  await assertFails(get(ref(attacker, 'copies/c1')));
  // Flashcards race: only the class's teachers run it; a learner writes only their own answer, once,
  // while a question is open.
  const learner = env.authenticatedContext('learner').database();
  const race = { id: 'r1', deckKey: 'n_d1', phase: 'lobby', i: 0, qs: [{ card: 'c1', prompt: 'a plan of a journey', options: ['itinerary', 'customs'] }] };
  await assertFails(set(ref(learner, 'sessions/c1/race'), race));
  await assertFails(set(ref(attacker, 'sessions/c1/race/phase'), 'question'));
  await assertSucceeds(set(ref(owner, 'sessions/c1/race'), race));
  await assertSucceeds(get(ref(learner, 'sessions/c1/race')));
  await assertFails(set(ref(learner, 'sessions/c1/race/answers/learner/q0'), { v: 'itinerary', t: 1, l: 'L1' }));
  await assertSucceeds(set(ref(co, 'sessions/c1/race/phase'), 'question'));
  await assertFails(set(ref(learner, 'sessions/c1/race/answers/someone/q0'), { v: 'itinerary', t: 1, l: 'L2' }));
  await assertFails(set(ref(learner, 'sessions/c1/race/right'), 'itinerary'));
  await assertFails(set(ref(learner, 'sessions/c1/race/scores/t0'), 999));
  await assertSucceeds(set(ref(learner, 'sessions/c1/race/answers/learner/q0'), { v: 'itinerary', t: 1, l: 'L1' }));
  await assertFails(set(ref(learner, 'sessions/c1/race/answers/learner/q0'), { v: 'customs', t: 2, l: 'L1' }));
  await assertSucceeds(set(ref(owner, 'sessions/c1/race/phase'), 'reveal'));
  await assertFails(set(ref(learner, 'sessions/c1/race/answers/learner/q1'), { v: 'customs', t: 3, l: 'L1' }));
  await assertSucceeds(set(ref(owner, 'sessions/c1/race'), null));
  console.log('Live class ownership and co-teacher permission checks passed.');
  console.log('Flashcards race: teachers run it, and each learner answers once, for themselves, while a question is open.');
} finally {
  await env.cleanup();
}
