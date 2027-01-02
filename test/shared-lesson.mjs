// A lesson file shared with a learner, by the server's own work against a disposable Firestore: what comes to a learner's
// browser has no answers, notes or hidden tasks in it, the answers come after theirs, the pictures and sounds are put
// beside the lesson for everyone it is shared with, and all of it is closed when the sharing stops.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

if (!process.env.FIRESTORE_EMULATOR_HOST) throw Error('A disposable Firestore emulator is required.');
const need = createRequire(new URL('../functions/index.js', import.meta.url));
const { initializeApp, deleteApp } = need('firebase-admin/app'), { getFirestore, FieldValue } = need('firebase-admin/firestore');
const { openSharedLessonFor: run } = await import('../functions/learning/shared-lesson.js'), { accessMediaScript } = await import('../functions/media/script-access.js');
const app = initializeApp({ projectId: 'demo-shared-lesson-open' }, 'shared-lesson-open'), db = getFirestore(app);
const put = (o) => Promise.all(Object.entries(o).map(([k, v]) => db.doc(k).set(v)));
const who = (uid) => ({ uid, token: { email: uid.startsWith('u-') ? `${uid}@learners.lesson-lit.firebaseapp.com` : `${uid}@example.com` } });
const no = (p, code = 'permission-denied') => assert.rejects(p, (e) => e.code === code), at = async (path) => (await db.doc(path).get()).data();
const doc = (...content) => ({ type: 'doc', content }), para = (...content) => ({ type: 'paragraph', content }), text = (t) => ({ type: 'text', text: t });
try {
  const sound = (id, scriptMode) => ({ type: 'media', attrs: { media: id, title: 'At the station', scriptMode } });
  await put({
    'users/ana': { role: 'teacher' }, 'users/ben': { role: 'teacher' }, 'users/cem': { role: 'teacher' }, 'users/u-mia': { role: 'learner', learnerId: 'mia' }, 'users/u-leo': { role: 'learner', learnerId: 'leo' },
    'sharedDocs/l1': { kind: 'lesson', title: 'Trains', owner: 'ana', members: { 'u-mia': { role: 'edit' }, ben: { role: 'view' } }, memberIds: ['u-mia', 'ben'] },
    'sharedDocs/l1/tasks/t2': { order: 2, kind: 'task', title: 'Listen', instructions: 'Listen.', content: doc(sound('s1', 'after'), sound('s2', 'karaoke'), sound('s3', 'none')) },
    'sharedDocs/l1/tasks/t1': {
      order: 1, kind: 'task', title: 'Platform', instructions: 'Fill the gap.', instrDoc: doc(para(text('Fill the gap.'))), identity: 'in the editor only', interactionNote: 'SECRET note',
      content: doc({ type: 'picture', attrs: { id: 'p', src: 'media:pic' } }, para(text('The train is on '), { type: 'gap', attrs: { id: 'g1', answers: ['SECRET platform'], feedback: 'SECRET why' } }),
        { type: 'mcq', attrs: { id: 'm1', options: ['one', 'two'], correct: 1, optFeedback: ['SECRET no', 'SECRET yes'] } },
        { type: 'pdfBox', attrs: { page: 0, key: true }, content: [para(text('SECRET box'))] },
        { type: 'communicativeActivity', attrs: { id: 'a1', kind: 'taboo', instruction: 'Explain it.', items: [{ id: 'c1', text: 'SECRET card', picture: { src: 'private-activity:user~ana:art' } }] } },
        { type: 'communicativeActivity', attrs: { id: 'a2', kind: 'speaking', seconds: 60 } }),
    },
    'sharedDocs/l1/tasks/t3': { order: 3, kind: 'task', title: 'SECRET hidden', hidden: true, content: doc(para({ type: 'gap', attrs: { id: 'g3', answers: ['SECRET'] } })) },
    'sharedDocs/l1/tasks/t4': { order: 4, kind: 'task', title: 'Learner B', family: 't1', variant: 'B', content: doc(para(text('SECRET other version'))) },
    'sharedDocs/l1/taskNotes/t1': { text: 'SECRET notes', doc: doc({ type: 'picture', attrs: { src: 'media:notespic' } }) },
    'sharedDocs/w1': { kind: 'doc', owner: 'ana', memberIds: ['u-mia'] },
    'users/ana/media/pic': { kind: 'image', data: 'data:image/png;base64,AA', type: 'image/png' }, 'users/ana/media/notespic': { kind: 'image', data: 'data:image/png;base64,BB' }, 'users/ana/media/other': { kind: 'image', data: 'not in the lesson' },
    'users/ana/media/s1': { kind: 'audio', title: 'Station', parts: 2, first: 3, v: 1, duration: 4, stems: { vocals: 'voc' }, script: [{ t: 0, text: 'Mind the gap.' }], project: 'SECRET tracks' }, 'users/ana/media/s1_p3': { data: 'a' }, 'users/ana/media/s1_p4': { data: 'b' },
    'users/ana/media/voc': { kind: 'audio', parts: 1 }, 'users/ana/media/voc_p0': { data: 'v' }, 'users/ana/media/s2': { kind: 'audio', parts: 1, duration: 2, script: [{ t: 0, text: 'All aboard.' }] }, 'users/ana/media/s2_p0': { data: 'c' },
    'users/ana/media/s3': { kind: 'audio', parts: 1, duration: 2, script: [{ t: 0, text: 'SECRET words.' }] }, 'users/ana/media/s3_p0': { data: 'd' },
    'users/ana/activityMedia/art': { type: 'image/png', chunks: 2 }, 'users/ana/activityMedia/art/chunks/0': { data: 'x' }, 'users/ana/activityMedia/art/chunks/1': { data: 'y' },
  });

  // ---- what a learner's browser is given
  const { rows } = await run(db, who('u-mia'), { docId: 'l1', op: 'tasks' });
  assert.deepEqual(rows.map((r) => r.id), ['t1', 't2'], 'in order, without the hidden task and the other version');
  assert.ok(!JSON.stringify(rows).includes('SECRET'), 'an answer, a note, a card or a teacher’s box came with it');
  const [t1] = rows, of = (type, n = 0) => t1.content.content.filter((x) => x.type === type)[n];
  assert.deepEqual(of('mcq').attrs.options, ['one', 'two']); assert.equal(of('communicativeActivity').attrs.sealed, true); assert.equal(of('communicativeActivity', 1).attrs.seconds, 60, 'a timer runs as it is');

  // ---- the answers, once the learner has given theirs, and of that task only
  const check = (responses, taskId = 't1', uid = 'u-mia') => run(db, who(uid), { docId: 'l1', op: 'check', taskId, responses });
  for (const none of [undefined, {}, { g1: '' }, { g1: [' '] }, 'all']) await no(check(none), 'failed-precondition');
  const { key } = await check({ m1: 0 }); assert.deepEqual(key.g1.answers, ['SECRET platform']); assert.equal(key.m1.correct, 1); assert.ok(!key.a1, 'no activity');
  for (const t of ['t3', 't4', 'none']) await no(check({ g3: 'x' }, t)); await no(check({ x: 1 }, '../t1'), 'invalid-argument');

  // ---- its pictures and sounds
  assert.ok((await run(db, who('u-mia'), { docId: 'l1', op: 'media' })).brought > 0);
  assert.equal((await at('sharedDocs/l1/media/pic')).data, 'data:image/png;base64,AA'); assert.ok(await at('sharedDocs/l1/media/notespic')); assert.equal(await at('sharedDocs/l1/media/other'), undefined, 'only what is in the lesson');
  const s1 = await at('sharedDocs/l1/media/s1'); assert.ok(!s1.script && !s1.project, 'a learner may read this one'); assert.equal((await at('sharedDocs/l1/mediaScripts/s1')).script[0].text, 'Mind the gap.');
  for (const p of ['s1_p3', 's1_p4', 'voc', 'voc_p0', 's2_p0']) assert.ok(await at('sharedDocs/l1/media/' + p), p);
  assert.ok(await at('sharedDocs/l1/activityMedia/art/chunks/1')); assert.equal((await run(db, who('ben'), { docId: 'l1', op: 'media' })).brought, 0, 'once is enough');
  // A sound recorded again comes again. What was put right beside the lesson stays.
  await db.doc('users/ana/media/s1').update({ v: 2, first: 5, parts: 1 }); await put({ 'users/ana/media/s1_p5': { data: 'new' } });
  await db.doc('sharedDocs/l1/mediaScripts/s1').set({ script: [{ t: 0, text: 'Mind the gap!' }], updatedAt: 1 });
  await run(db, who('ben'), { docId: 'l1', op: 'media' }); assert.equal((await at('sharedDocs/l1/media/s1')).v, 2); assert.equal((await at('sharedDocs/l1/media/s1_p5')).data, 'new'); assert.equal((await at('sharedDocs/l1/mediaScripts/s1')).script[0].text, 'Mind the gap!');
  // One a colleague added is in the owner's files too, where the owner's pages look. One the owner deleted isn't put back there.
  await put({ 'sharedDocs/l1/media/new': { kind: 'audio', parts: 1, title: 'Added' }, 'sharedDocs/l1/media/new_p0': { data: 'n' }, 'sharedDocs/l1/mediaScripts/new': { script: [{ t: 0, text: 'Hi.' }], updatedAt: 1 }, 'sharedDocs/l1/tasks/t5': { order: 5, kind: 'task', content: doc(sound('new', 'karaoke')) } });
  await db.doc('users/ana/media/pic').delete(); await run(db, who('ana'), { docId: 'l1', op: 'media' });
  assert.equal((await at('users/ana/media/new')).script[0].text, 'Hi.'); assert.equal((await at('users/ana/media/new_p0')).data, 'n'); assert.equal(await at('users/ana/media/pic'), undefined); assert.ok(await at('sharedDocs/l1/media/pic'));

  // A PDF: its pages come with it, in all their pieces, and a teacher's answer box on them only after the learner's own answer.
  const pdf = { type: 'pdfBlock', attrs: { src: 'media:sheet', pages: [{ w: 595, h: 842 }], inLesson: true }, content: [{ type: 'pdfBox', attrs: { page: 0 }, content: [para(text('Write here.'))] }, { type: 'pdfBox', attrs: { page: 0, key: true }, content: [para(text('SECRET platform four'))] }, { type: 'pdfMark', attrs: { page: 0 } }] };
  await put({ 'sharedDocs/l1/tasks/t6': { order: 6, kind: 'task', title: 'Worksheet', content: doc(pdf, para({ type: 'gap', attrs: { id: 'g6', answers: ['four'] } })) }, 'users/ana/media/sheet': { kind: 'pdf', title: 'Worksheet', parts: 3, bytes: 9, pages: [{ w: 595, h: 842 }] }, 'users/ana/media/sheet_p0': { part: 0, data: 'A' }, 'users/ana/media/sheet_p1': { part: 1, data: 'B' }, 'users/ana/media/sheet_p2': { part: 2, data: 'C' } });
  await run(db, who('u-mia'), { docId: 'l1', op: 'media' });
  assert.equal((await at('sharedDocs/l1/media/sheet')).parts, 3); assert.equal((await Promise.all([0, 1, 2].map((k) => at('sharedDocs/l1/media/sheet_p' + k)))).map((x) => x?.data).join(''), 'ABC');
  const sheet = (await run(db, who('u-mia'), { docId: 'l1', op: 'tasks' })).rows.find((r) => r.id === 't6'); assert.ok(!JSON.stringify(sheet).includes('SECRET'), 'the answer box came with the PDF'); assert.ok(JSON.stringify(sheet).includes('Write here.'));
  await db.doc('sharedDocs/l1/tasks/t6').delete();

  // ---- what is said in a sound, as each task says
  const words = (uid, mediaId, more = {}, now) => accessMediaScript(db, who(uid), { classId: 'lesson:l1', itemId: 'l1', taskId: 't2', mediaId, ...more }, now);
  assert.equal((await words('u-mia', 's2')).script[0].text, 'All aboard.'); assert.deepEqual((await words('u-mia', 's3')).script, []); assert.equal((await words('ben', 's3')).script.length, 1);
  assert.deepEqual((await words('u-mia', 's1')).script, [], 'after listening'); const { session } = await words('u-mia', 's1', { action: 'start' });
  assert.ok((await words('u-mia', 's1', { session })).waitMs > 0); assert.equal((await words('u-mia', 's1', { session }, Date.now() + 5000)).script.length, 1);
  await no(words('u-leo', 's2')); await no(words('u-mia', 's2', { taskId: 't3' })); await no(words('u-mia', 'pic')); await no(words('u-mia', 's2', { classId: 'lesson:w1' }));

  // ---- nobody else, and nobody once it has stopped
  const all = (uid) => ['tasks', 'media', 'check'].map((op) => no(run(db, uid ? who(uid) : null, { docId: 'l1', op, taskId: 't1', responses: { m1: 0 } })));
  await Promise.all([...all('u-leo'), ...all('cem'), ...all(''), ...all('gone')]); await no(run(db, who('u-mia'), { docId: 'w1', op: 'tasks' })); await no(run(db, who('u-mia'), { docId: '../l1', op: 'tasks' }), 'invalid-argument');
  await db.doc('sharedDocs/l1').update({ memberIds: ['ben'], 'members.u-mia': FieldValue.delete() }); await Promise.all(all('u-mia')); await no(words('u-mia', 's2'));
  await db.doc('sharedDocs/l1').update({ memberIds: ['ben', 'u-mia'], deletedAt: 1 }); await Promise.all(all('u-mia'));
  console.log('A shared lesson: learners get the tasks without the answers, with their pictures and sounds.');
} finally { await deleteApp(app); }
