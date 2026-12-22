// Pass and write and four-sided tiles through the real activity service, against the Firestore emulator.
// What each learner's device can read is their own view document (see communicative-rules.mjs: a learner can't
// read the room or a classmate's view). This checks what the server writes into those views.
import assert from 'node:assert/strict'; import { createRequire } from 'node:module'; import { build } from 'esbuild';
if (process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:8097') throw Error('Use the disposable communicative emulator on port 8097.');
const require = createRequire(new URL('../functions/package.json', import.meta.url)); const { initializeApp, deleteApp } = require('firebase-admin/app'), { getFirestore } = require('firebase-admin/firestore');
const { runCommunicativeActivity: run } = await import('../functions/communicative/service.js');
const bundle = await build({ entryPoints: ['test/communicative-fixtures.ts'], bundle: true, write: false, format: 'esm', platform: 'node' }); const { communicativeFixture } = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const app = initializeApp({ projectId: 'demo-communicative-writing' }), db = getFirestore(app), teacher = { uid: 'teacher', token: {} };
const learners = [['a', 'Amina'], ['b', 'Ben'], ['c', 'Chen']].map(([uid, name]) => ({ auth: { uid, token: {} }, uid, name }));
const root = db.doc('classes/writing'), base = { classId: 'writing', itemId: 'lesson', taskId: 'task' }; let checks = 0;
const check = label => { checks++; console.log('PASS', label); };
async function source(kind, edit = () => {}) { const node = communicativeFixture(kind); edit(node); await root.collection('items').doc('lesson').collection('tasks').doc('task').collection('private').doc('activities').set({ nodes: { [node.attrs.id]: node } }); return { ...base, activityId: node.attrs.id }; }
const room = d => root.collection('activities').doc(`${d.taskId}_${d.activityId}`).collection('rooms').doc('class');
const view = async (d, uid) => (await root.collection('activities').doc(`${d.taskId}_${d.activityId}`).collection('views').doc(uid).get()).data();
const command = async (d, actor, action) => run(db, actor, { ...d, op: 'command', roomId: 'class', expectedSeq: (await room(d).get()).get('state.seq'), command: action });
// Learners write at the same moment: each sends the envelope it saw, as LiveActivity does for its own lines.
const together = async (d, round) => { const state = (await room(d).get()).get('state'); await Promise.all(learners.map(l => run(db, l.auth, { ...d, op: 'command', roomId: 'class', expectedSeq: state.seq, expectedStartedAt: state.startedAt, expectedActorRevision: state.actorRevisions?.[l.uid] ?? 0, command: { type: 'passLine', text: `${l.name} wrote line ${round + 1}.`, round } }))); };

try {
  await root.set({ teacherId: 'teacher', coTeachers: {} }); await root.collection('items').doc('lesson').set({ type: 'lesson', hidden: false, locked: false }); await root.collection('items').doc('lesson').collection('tasks').doc('task').set({ hidden: false, locked: false });
  for (const l of learners) { await root.collection('members').doc(l.uid).set({ learnerId: 'l' + l.uid }); await root.collection('learners').doc('l' + l.uid).set({ authUid: l.uid, displayName: l.name }); }
  // These games are done in pairs or groups, one room a group: the task's grouping puts every learner in one group, whose room these checks read as 'class'.
  await root.collection('groupSets').doc('together').set({ name: 'Groups', groups: [{ id: 'class', name: 'Group 1', members: learners.map(l => 'l' + l.uid) }] }); await root.collection('items').doc('lesson').collection('tasks').doc('task').set({ grouping: 'together' }, { merge: true });

  const pass = await source('passWrite');
  await run(db, teacher, { ...pass, op: 'prepare' });
  for (const l of learners) { const v = await view(pass, l.uid); assert.deepEqual(v.config.items, []); assert.equal(v.state.stories.length, 1); assert.deepEqual(v.state.stories[0].lines, []); }
  check('Each learner’s view holds one story, and the opening lines stay with the server');
  await together(pass, 0);
  let state = (await room(pass).get()).get('state');
  assert.equal(state.round, 1); assert.deepEqual(state.stories.map(s => s.lines.map(l => l.by)), [['a'], ['b'], ['c']]);
  check('Lines written at the same moment are all saved, each with its writer, and the stories move on');
  await together(pass, 1);
  for (const l of learners) {
    const v = await view(pass, l.uid), text = JSON.stringify(v);
    assert.equal(v.state.stories.length, 1); assert.equal(v.state.stories[0].lines.length, 1); assert.equal(v.state.stories[0].lines[0].by, ''); assert.equal(v.state.stories[0].hidden, 2);
    const visible = v.state.stories[0].lines[0].text;
    const everyLine = state.stories.flatMap(s => s.lines.map(x => x.text)).concat((await room(pass).get()).get('state.stories').flatMap(s => s.lines.map(x => x.text)));
    for (const line of new Set(everyLine)) if (line !== visible) assert.ok(!text.includes(line), `${l.name}’s view must not hold “${line}”`);
    assert.ok(!text.includes('Journey'), 'no opening line once a story has lines');
  }
  check('A learner’s view holds only the last line of the story in front of them, without its writer');
  await together(pass, 2);
  for (const l of learners) assert.deepEqual((await view(pass, l.uid)).state.stories, []);
  check('Between the last line and the reveal, no story text reaches learners');
  await command(pass, teacher, { type: 'reveal' });
  const shown = await view(pass, 'b');
  assert.equal(shown.state.stories.length, 3); assert.ok(shown.state.stories.every(s => s.lines.length === 3 && s.starter.startsWith('Journey')));
  assert.deepEqual(shown.state.stories[0].lines.map(l => l.by), ['a', 'b', 'c']); assert.equal(shown.config.items.length, 3);
  check('When the teacher shows the stories, every learner gets every story with its writers');
  const seqNow = (await room(pass).get()).get('state.seq');
  await assert.rejects(() => run(db, learners[0].auth, { ...pass, op: 'command', roomId: 'class', expectedSeq: seqNow, command: { type: 'passOn' } }), /teacher/);
  check('Only the teacher can move the stories on');

  const tiles = await source('tiles');
  await run(db, teacher, { ...tiles, op: 'prepare' });
  const tileView = await view(tiles, 'a'), canonical = (await room(tiles).get()).get('state');
  assert.equal(tileView.state.tileMap, undefined); assert.ok(canonical.tileMap);
  assert.ok(tileView.config.items.every(i => i.tileEdges?.length === 4 && !('match' in i)));
  await command(tiles, learners[1].auth, { type: 'turnTile', tileId: canonical.tilePlaces[0] });
  await command(tiles, learners[0].auth, { type: 'moveTile', tileId: canonical.tilePlaces[0], to: 3 });
  await command(tiles, learners[2].auth, { type: 'check' });
  const after = await view(tiles, 'c');
  assert.equal(after.state.tilePlaces[3], canonical.tilePlaces[0]); assert.equal(after.state.tileTurns[canonical.tilePlaces[0]], 1); assert.equal(Object.keys(after.state.tileChecks).length, 4);
  check('Tiles: the shared board moves and turns for the group; views carry faces and checks, never the solved places');
} finally { await db.recursiveDelete(root); await deleteApp(app); }
console.log(`${checks} pass and write and tiles service checks passed.`);
