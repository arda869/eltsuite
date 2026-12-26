// The live lesson service (functions/resource-hub/session.js): a lesson file taught live in a hidden class.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { CODE_MS, GRACE_MS, KEEP_MS, MAX_JOINS_PER_ADDRESS, MAX_SEATS, SESSION_MS, lessonSessionService, tidySessions } from '../functions/resource-hub/session.js';
import { onlyRunningLessons } from '../functions/resource-hub/live.js';

const T0 = 1_800_000_000_000;
const copy = value => value === undefined ? undefined : structuredClone(value);
const at = (value, path) => path.split('.').reduce((here, key) => here?.[key], value);
const isSentinel = value => value && typeof value === 'object' && /Transform|FieldValue/.test(value.constructor?.name ?? '');
const settle = value => isSentinel(value) ? { sentinel: value.constructor.name } : value instanceof Date ? value : Array.isArray(value) ? value.map(settle) : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([key, child]) => [key, settle(child)])) : value;
const check = value => { if (value === undefined) throw new Error('undefined is not a Firestore value'); if (value && typeof value === 'object' && !isSentinel(value) && !(value instanceof Date)) Object.values(value).forEach(check); };

class MemoryDB {
  rows = new Map();
  failDelete = '';
  snap(path) { const data = this.rows.get(path); return { exists: data !== undefined, id: path.split('/').pop(), ref: this.doc(path), data: () => copy(data), get: key => copy(at(data, key)) }; }
  doc(path) {
    assert.equal(path.split('/').length % 2, 0, `a document path: ${path}`);
    return {
      path, id: path.split('/').pop(), collection: name => this.collection(`${path}/${name}`),
      get: async () => this.snap(path),
      set: async (value, options) => this.write(path, value, options),
      update: async value => { if (!this.rows.has(path)) throw new Error(`No document ${path}`); this.patch(path, value); },
      delete: async () => { this.rows.delete(path); },
      listCollections: async () => [...new Set([...this.rows.keys()].filter(key => key.startsWith(path + '/')).map(key => key.slice(path.length + 1).split('/')[0]))].map(name => this.collection(`${path}/${name}`)),
    };
  }
  write(path, value, options) {
    check(value);
    const was = this.rows.get(path) ?? {}, added = Object.fromEntries(Object.entries(value).filter(([, v]) => v?.constructor?.name === 'NumericIncrementTransform').map(([k, v]) => [k, (was[k] ?? 0) + v.operand]));
    this.rows.set(path, options?.merge ? { ...was, ...settle(value), ...added } : settle(value));
  }
  patch(path, value) {
    check(value);
    const row = copy(this.rows.get(path));
    for (const [key, child] of Object.entries(value)) {
      const parts = key.split('.'), last = parts.pop();
      const home = parts.reduce((here, part) => (here[part] ??= {}), row);
      if (isSentinel(child) && /Delete/.test(child.constructor.name)) delete home[last]; else home[last] = settle(child);
    }
    this.rows.set(path, row);
  }
  collection(path, filters = []) {
    return {
      path, doc: id => this.doc(`${path}/${id}`),
      where: (field, op, value) => this.collection(path, [...filters, [field, op, value]]),
      get: async () => ({ docs: [...this.rows].filter(([key, data]) => key.startsWith(path + '/') && key.split('/').length === path.split('/').length + 1
        && filters.every(([field, op, value]) => { const has = at(data, field); return op === '==' ? has === value : has !== undefined && has !== null && has <= value; })).map(([key]) => this.snap(key)) }),
    };
  }
  collectionGroup(name) { return { select: () => ({ get: async () => ({ docs: [...this.rows.keys()].filter(key => key.split('/').at(-2) === name).map(key => this.snap(key)) }) }) }; }
  batch() { const work = []; return { set: (ref, v, o) => work.push(() => this.write(ref.path, v, o)), update: (ref, v) => work.push(() => ref.update(v)), delete: ref => work.push(() => ref.delete()), commit: async () => { for (const step of work) await step(); } }; }
  async runTransaction(run) { const work = []; const result = await run({ get: ref => ref.get(), set: (ref, v, o) => work.push(() => this.write(ref.path, v, o)), update: (ref, v) => work.push(() => ref.update(v)), delete: ref => work.push(() => ref.delete()) }); for (const step of work) await step(); return result; }
  async recursiveDelete(ref) { if (this.failDelete && ref.path.includes(this.failDelete)) { this.failDelete = ''; throw new Error('The connection dropped'); } for (const key of [...this.rows.keys()]) if (key === ref.path || key.startsWith(ref.path + '/')) this.rows.delete(key); }
  under(path) { return [...this.rows.keys()].filter(key => key === path || key.startsWith(path + '/')); }
}
class MemoryRealtime {
  rows = new Map();
  ref(path) {
    return {
      get: async () => ({ val: () => { if (this.rows.has(path)) return copy(this.rows.get(path)); for (const [key, value] of this.rows) if (path.startsWith(key + '/')) return copy(at(value, path.slice(key.length + 1).replaceAll('/', '.'))) ?? null; return null; } }),
      set: async value => { this.rows.set(path, copy(value)); },
      transaction: async change => { const next = change(copy(this.rows.get(path)) ?? null); if (next !== undefined) this.rows.set(path, copy(next)); return { committed: next !== undefined }; },
      remove: async () => { for (const key of [...this.rows.keys()]) if (key === path || key.startsWith(path + '/')) this.rows.delete(key); },
    };
  }
}
class MemoryIdentities {
  users = new Map();
  async createUser(user) { if (this.users.has(user.uid)) throw new Error('taken'); this.users.set(user.uid, user); return user; }
  async deleteUser(uid) { if (!this.users.delete(uid)) throw Object.assign(new Error('gone'), { code: 'auth/user-not-found' }); }
}

const gap = (id, answer) => ({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Mia ' }, { type: 'gap', attrs: { id, answers: [answer] } }] }] });
const auth = (uid, token = {}) => ({ uid, token: { email: `${uid}@school.test`, ...token } });
const anna = auth('anna'), ben = auth('ben');

function world() {
  const db = new MemoryDB(), realtime = new MemoryRealtime(), identities = new MemoryIdentities();
  for (const uid of ['anna', 'ben', 'cara']) db.rows.set(`users/${uid}`, { role: 'teacher', displayName: uid, org: uid === 'anna' ? 'org-1' : null });
  db.rows.set('users/pupil', { role: 'learner', classId: 'class-1' });
  db.rows.set('sharedDocs/file-1', { kind: 'lesson', standaloneLesson: true, owner: 'anna', title: 'Holiday plans', mode: 'online', lessonStyle: 'young', density: 'dense', members: { ben: { role: 'edit' }, cara: { role: 'view' } } });
  const task = (id, order, more) => db.rows.set(`sharedDocs/file-1/tasks/${id}`, { kind: 'task', order, title: `Task ${id}`, instructions: 'Complete the sentences.', content: gap(`q-${id}`, `secret-${id}`), ...more });
  db.rows.set('sharedDocs/file-1/tasks/s1', { kind: 'section', order: 0, title: 'Warm-up' });
  task('t1', 1, { interaction: { mode: 'whole' }, layout: 'two' });
  task('t2', 2, { family: 't2', variant: 'Learner A' });
  task('t3', 3, { family: 't2', variant: 'Learner B' });
  task('t4', 4, { hidden: true, content: { type: 'doc', content: [
    { type: 'media', attrs: { id: 'm', media: 'sound-1', space: 'user:anna', kind: 'audio' } },
    { type: 'pdfBlock', attrs: { src: 'file:pdf-9' } },
    { type: 'collab', attrs: { id: 'c', docKey: 'story', kind: 'doc', scope: 'group', modes: ['edit'] } },
    { type: 'communicativeActivity', attrs: { id: 'act', kind: 'cards' }, content: [{ type: 'activityItem', attrs: { title: 'secret-card', picture: { src: 'private-activity:user~anna:face-1' } } }] },
  ] } });
  db.rows.set('sharedDocs/file-1/taskNotes/t1', { text: 'Elicit the answers first.' });
  db.rows.set('users/anna/media/sound-1', { kind: 'audio', parts: 2, size: 10, title: 'Interview', script: [{ t: 0, text: 'secret-script' }], stems: { vocals: 'voc-1', instrumental: 'ins-1' } });
  for (const part of ['sound-1_p0', 'sound-1_p1', 'voc-1_p0', 'ins-1_p0']) db.rows.set(`users/anna/media/${part}`, { data: part });
  for (const stem of ['voc-1', 'ins-1']) db.rows.set(`users/anna/media/${stem}`, { kind: 'audio', parts: 1, size: 5, script: [{ t: 0, text: 'secret-words' }] });
  db.rows.set('sharedDocs/pdf-9', { kind: 'pdf', owner: 'anna', title: 'Map.pdf', members: { ben: { role: 'view' } } });
  db.rows.set('sharedDocs/pdf-9/pdf/info', { parts: 1, bytes: 4, pages: [{ w: 100, h: 200 }] });
  db.rows.set('sharedDocs/pdf-9/pdf/p0', { part: 0, data: 'JVBE' });
  db.rows.set('users/anna/activityMedia/face-1', { type: 'image/png', size: 3, chunks: 1 });
  db.rows.set('users/anna/activityMedia/face-1/chunks/0', { data: 'data:image/png;base64,AA', bytes: 24 });
  realtime.rows.set('collab/story~t', { snap: 'starting text', aw: { someone: 1 } });
  realtime.rows.set('collabAccess/story~t', { read: { anna: true } });
  const context = { realtime, identities };
  const call = (who, action, params = {}, now = T0, more = {}) => lessonSessionService(db, who, { action, ...params }, now, { ...context, ...more });
  return { db, realtime, identities, context, call };
}
const refuses = (promise, code, words) => assert.rejects(promise, error => { assert.equal(error.code, code); if (words) assert.match(error.message, words); return true; });

test('starting makes a hidden class with the whole lesson, and nothing learners may not see', async () => {
  const { db, realtime, call } = world();
  const { classId, itemId, code } = await call(anna, 'start', { fileId: 'file-1' });
  const c = db.rows.get(`classes/${classId}`), lesson = `classes/${classId}/items/${itemId}`;
  assert.match(code, /^\d{6}$/);
  assert.equal(c.status, 'session'); assert.equal(c.teacherId, 'anna'); assert.equal(c.messaging.mode, 'off'); assert.equal(c.lessonStyle, 'young');
  assert.ok(!('org' in c), 'an organisation’s limits never count it'); assert.equal(c.session.org, 'org-1');
  assert.match(c.classCode, /^session-[a-z0-9]{40}$/, 'no one can guess it as a class code');
  assert.deepEqual({ ...db.rows.get(lesson), createdAt: 0 }, { topicId: null, type: 'lesson', title: 'Holiday plans', order: 0, hidden: false, locked: false, taskCount: 2, mode: 'online', density: 'dense', createdAt: 0 });
  assert.equal(db.rows.get(`${lesson}/tasks/s1`).kind, 'section');
  const t1 = db.rows.get(`${lesson}/tasks/t1`);
  assert.deepEqual([t1.anchor, t1.layout, t1.interaction, t1.order], ['t1', 'two', { mode: 'whole' }, 1]);
  assert.equal(db.rows.get(`${lesson}/tasks/t1/private/key`)['q-t1'].answers[0], 'secret-t1');
  assert.equal(db.rows.get(`${lesson}/tasks/t1/private/notes`).text, 'Elicit the answers first.');
  assert.deepEqual([db.rows.get(`${lesson}/tasks/t2`).variants, db.rows.get(`${lesson}/tasks/t2`).dist], [['t3'], { mode: 'same', sameId: 't2' }]);
  const other = db.rows.get(`${lesson}/tasks/t3`);
  assert.deepEqual([other.content, other.restricted, other.allowed, other.family], [null, true, [], 't2']);
  assert.ok(db.rows.get(`${lesson}/tasks/t3/private/body`).content);
  // What a learner can read: the class, the lesson, its tasks and its media.
  const open = JSON.stringify([...db.rows].filter(([path]) => path.startsWith(`classes/${classId}`) && !/\/(private|mediaScripts|activityMedia|sessionPrivate)\//.test(path)));
  assert.ok(!open.includes('secret'), 'no answer, script or card is where learners can read it');
  assert.equal(realtime.rows.get(`classOwners/${classId}`), 'anna');
  assert.deepEqual(realtime.rows.get(`collab/story-${classId}~t`), { snap: 'starting text' }, 'a shared document starts from its starting text, fresh in every lesson');
  assert.ok(db.rows.get(`classes/${classId}/collabs/story-${classId}`));
});

test('the starting text of a shared document comes along only for a teacher who may read it', async () => {
  const { db, realtime, call } = world();
  db.rows.get('sharedDocs/file-1').members.ben = { role: 'edit' };
  const { classId } = await call(ben, 'start', { fileId: 'file-1' });
  assert.ok(db.rows.get(`classes/${classId}/collabs/story-${classId}`));
  assert.equal(realtime.rows.has(`collab/story-${classId}~t`), false);
});

test('a shared editor teaches it too: the owner’s sounds, PDFs and pictures come along on the server', async () => {
  const { db, call } = world();
  const { classId, itemId } = await call(ben, 'start', { fileId: 'file-1' });
  const media = `classes/${classId}/media/`;
  assert.equal(db.rows.get(media + 'sound-1').title, 'Interview');
  assert.ok(!('script' in db.rows.get(media + 'sound-1')));
  assert.equal(db.rows.get(`classes/${classId}/mediaScripts/sound-1`).script[0].text, 'secret-script');
  for (const id of ['sound-1_p0', 'sound-1_p1', 'voc-1', 'voc-1_p0', 'ins-1_p0', 'pdf-pdf-9', 'pdf-pdf-9_p0']) assert.ok(db.rows.has(media + id), id);
  const task = db.rows.get(`classes/${classId}/items/${itemId}/tasks/t4`);
  assert.equal(task.content.content[1].attrs.src, 'media:pdf-pdf-9');
  assert.equal(db.rows.get(`classes/${classId}/items/${itemId}/tasks/t4/private/activities`).nodes.act.content[0].attrs.picture.src, `private-activity:${classId}:face-1`);
  assert.ok(db.rows.has(`classes/${classId}/activityMedia/face-1/chunks/0`));
  assert.equal(db.rows.get(`classes/${classId}`).teacherId, 'ben');
});

test('a lesson can’t be used to read someone else’s sounds or files', async () => {
  const { db, call } = world();
  db.rows.set('users/dan/media/private-sound', { kind: 'audio', parts: 1, size: 1 });
  db.rows.set('sharedDocs/private-pdf', { kind: 'pdf', owner: 'dan' });
  db.rows.set('sharedDocs/private-pdf/pdf/info', { parts: 1, pages: [] });
  db.rows.set('sharedDocs/private-pdf/pdf/p0', { data: 'x' });
  db.rows.set('users/dan/activityMedia/dans-face', { type: 'image/png', size: 3, chunks: 1 });
  db.rows.set('sharedDocs/file-1/tasks/t5', { kind: 'task', order: 9, title: 'Copied', content: { type: 'doc', content: [{ type: 'media', attrs: { media: 'private-sound', space: 'user:dan' } }, { type: 'pdfBlock', attrs: { src: 'file:private-pdf' } }, { type: 'picture', attrs: { src: 'private-activity:user~dan:dans-face' } }] } });
  const { classId } = await call(anna, 'start', { fileId: 'file-1' });
  assert.deepEqual(db.under(`classes/${classId}`).filter(path => /private-sound|private-pdf|dans-face/.test(path)), []);
});

test('only a teacher who can edit the file can start it', async () => {
  const { db, call } = world();
  await refuses(call(null, 'start', { fileId: 'file-1' }), 'unauthenticated');
  await refuses(call(auth('anna', { proxyBy: 'admin' }), 'start', { fileId: 'file-1' }), 'unauthenticated');
  await refuses(call(auth('pupil', { email: 'l_1@learners.lesson-lit.firebaseapp.com' }), 'start', { fileId: 'file-1' }), 'unauthenticated');
  await refuses(call(auth('cara'), 'start', { fileId: 'file-1' }), 'permission-denied');
  for (const patch of [{ deletedAt: 5 }, { sourceClassId: 'class-1' }, { standaloneLesson: false }, { kind: 'doc' }]) {
    const was = db.rows.get('sharedDocs/file-1'); db.rows.set('sharedDocs/file-1', { ...was, ...patch });
    await refuses(call(anna, 'start', { fileId: 'file-1' }), 'not-found'); db.rows.set('sharedDocs/file-1', was);
  }
  db.rows.get('sharedDocs/file-1').mode = 'printouts';
  await refuses(call(anna, 'start', { fileId: 'file-1' }), 'failed-precondition');
  db.rows.get('sharedDocs/file-1').mode = 'online';
  db.rows.set('accounts/anna', { suspended: true });
  await refuses(call(anna, 'start', { fileId: 'file-1' }), 'permission-denied');
});

test('starting again goes back to the same lesson, unless it changed and no one has joined', async () => {
  const { db, call } = world();
  const first = await call(anna, 'start', { fileId: 'file-1' });
  assert.deepEqual(await call(anna, 'start', { fileId: 'file-1' }, T0 + 1000), { ...first, resumed: true });
  db.rows.get('sharedDocs/file-1/tasks/t1').title = 'New title';
  const second = await call(anna, 'start', { fileId: 'file-1' }, T0 + 2000);
  assert.notEqual(second.classId, first.classId);
  assert.ok(db.rows.get(`classes/${first.classId}`).session.endedAt);
  assert.ok(!db.rows.has(`resourceLessonCodes/${first.code}`));
  await call(null, 'join', { code: second.code, name: 'Mia' }, T0 + 3000);
  db.rows.get('sharedDocs/file-1/tasks/t1').title = 'Newer title';
  assert.equal((await call(anna, 'start', { fileId: 'file-1' }, T0 + 4000)).classId, second.classId, 'learners are in it: it goes on');
  const later = await call(anna, 'start', { fileId: 'file-1' }, T0 + 2000 + CODE_MS);
  assert.equal(later.classId, second.classId); assert.notEqual(later.code, second.code);
  await call(null, 'join', { code: later.code, name: 'Leo' }, T0 + 2001 + CODE_MS);
});

test('learners join with a code and a name, and get an account of their own', async () => {
  const { db, identities, call } = world();
  const { classId, itemId, code } = await call(anna, 'start', { fileId: 'file-1' });
  const mia = await call(null, 'join', { code: `${code.slice(0, 3)} ${code.slice(3)}`, name: ' Mia ' });
  const second = await call(null, 'join', { code, name: 'mia' });
  assert.deepEqual([mia.name, second.name, mia.classId, mia.itemId], ['Mia', 'mia 2', classId, itemId]);
  assert.match(mia.email, /^l_[a-z0-9]{12}@learners\.lesson-lit\.firebaseapp\.com$/); assert.ok(mia.password.length >= 40);
  const [uid] = identities.users.keys(), learnerId = mia.email.slice(2, 14);
  assert.deepEqual(db.rows.get(`users/${uid}`), { role: 'learner', classId, learnerId, displayName: 'Mia' });
  assert.deepEqual(db.rows.get(`classes/${classId}/members/${uid}`), { learnerId, displayName: 'Mia' });
  assert.equal(db.rows.get(`classes/${classId}/learners/${learnerId}`).authUid, uid);
  assert.deepEqual(db.rows.get(`classCodes/${db.rows.get(`classes/${classId}`).classCode}`).roster.map(one => one.name), ['Mia', 'mia 2']);
  assert.equal(db.rows.get(`classes/${classId}`).learnerCount, 2);
  await refuses(call(null, 'join', { code: '12', name: 'Leo' }), 'invalid-argument', /six numbers/);
  await refuses(call(null, 'join', { code, name: ' ' }), 'invalid-argument', /your name/);
  await refuses(call(null, 'join', { code, name: 'Leo' }, T0 + CODE_MS), 'not-found');
  assert.equal(identities.users.size, 2);
  db.rows.set('resourceLessonCodes/111111', { runId: 'old-run', expiresAt: T0 + 5000 });
  assert.deepEqual(await call(null, 'join', { code: '111111', name: 'Leo' }), { legacy: true }, 'a lesson started before this version finishes on its own screen');
});

test('one address can’t try codes for ever, and a full lesson says so', async () => {
  const { db, identities, call } = world();
  const { classId, code } = await call(anna, 'start', { fileId: 'file-1' });
  const guess = code === '100000' ? '100001' : '100000';
  for (let i = 0; i < MAX_JOINS_PER_ADDRESS; i++) await refuses(call(null, 'join', { code: guess, name: 'Leo' }, T0, { ip: '192.0.2.1' }), 'not-found');
  await refuses(call(null, 'join', { code, name: 'Leo' }, T0, { ip: '192.0.2.1' }), 'resource-exhausted');
  await call(null, 'join', { code, name: 'Leo' }, T0, { ip: '192.0.2.2' });
  await call(null, 'join', { code, name: 'Leo' }, T0 + 11 * 60_000, { ip: '192.0.2.1' });
  assert.ok(!JSON.stringify([...db.rows]).includes('192.0.2'), 'the address itself is never kept');
  db.rows.get(`classes/${classId}`).learnerCount = MAX_SEATS;
  await refuses(call(null, 'join', { code, name: 'Zoe' }), 'resource-exhausted', /full/);
  // Filled while an account was being made: the account goes again.
  db.rows.get(`classes/${classId}`).learnerCount = MAX_SEATS - 1;
  const had = identities.users.size, make = identities.createUser.bind(identities);
  identities.createUser = async user => { await make(user); db.rows.get(`classes/${classId}`).learnerCount = MAX_SEATS; };
  await refuses(call(null, 'join', { code, name: 'Zoe' }), 'resource-exhausted');
  assert.equal(identities.users.size, had);
});

test('a full lesson joins in the same second: everyone gets a seat, one name each, in a few writes', async () => {
  const { db, identities, call } = world();
  const { classId, code } = await call(anna, 'start', { fileId: 'file-1' });
  let writes = 0;
  const run = db.runTransaction.bind(db);
  // As the database does it: one at a time for the same records, each taking a while.
  let turn = Promise.resolve();
  db.runTransaction = work => (turn = turn.then(async () => { writes++; await new Promise(r => setTimeout(r, 5)); return run(work); }));
  const seats = await Promise.allSettled(Array.from({ length: MAX_SEATS + 3 }, (_, i) => call(null, 'join', { code, name: `Mia ${i % 40}` }, T0, { ip: '192.0.2.7' })));
  assert.equal(seats.filter(seat => seat.status === 'fulfilled').length, MAX_SEATS);
  assert.deepEqual(seats.filter(seat => seat.reason).map(seat => seat.reason.message), Array(3).fill('This lesson is full. Tell your teacher.'));
  const cls = db.rows.get(`classes/${classId}`), roster = db.rows.get(`classCodes/${cls.classCode}`).roster;
  assert.equal(cls.learnerCount, MAX_SEATS);
  assert.equal(new Set(roster.map(one => one.name)).size, MAX_SEATS, 'nobody lost, and no two the same');
  assert.equal(db.under(`classes/${classId}/members`).length, MAX_SEATS);
  assert.equal(identities.users.size, MAX_SEATS, 'the accounts of those who found it full have gone again');
  assert.ok(writes <= 5, `${writes} writes to the class`);
});

test('ending closes the code; changes made while teaching can go back into the lesson', async () => {
  const { db, call } = world();
  const { classId, itemId, code } = await call(ben, 'start', { fileId: 'file-1' });
  await call(null, 'join', { code, name: 'Mia' });
  db.rows.set(`classes/${classId}/live/state`, { teaching: true, itemId });
  await refuses(call(anna, 'end', { classId }), 'not-found');
  const untouched = JSON.stringify([...db.rows].filter(([path]) => path.startsWith('sharedDocs/file-1')));
  const tasks = `classes/${classId}/items/${itemId}/tasks`;
  // Sharing versions out, hiding and locking belong to the class, not to the lesson.
  Object.assign(db.rows.get(`${tasks}/t2`), { dist: { mode: 'each' }, locked: true });
  const quiet = await call(ben, 'end', { classId }, T0 + 5000);
  assert.deepEqual([quiet.fileId, quiet.learners, quiet.changed, quiet.deleteAt], ['file-1', 1, 0, T0 + 5000 + KEEP_MS]);
  assert.ok(!db.rows.has(`resourceLessonCodes/${code}`));
  assert.equal(db.rows.get(`classes/${classId}/live/state`).teaching, false);
  await refuses(call(null, 'join', { code, name: 'Leo' }, T0 + 6000), 'not-found');
  assert.deepEqual(await call(ben, 'keep', { classId }), { kept: 0 });
  assert.equal(JSON.stringify([...db.rows].filter(([path]) => path.startsWith('sharedDocs/file-1'))), untouched);

  // Now a changed task, a changed note, and a new task with a new sound.
  db.rows.get(`${tasks}/t1`).title = 'Better title';
  db.rows.get(`${tasks}/t1/private/key`)['q-t1'].answers = ['new answer'];
  db.rows.set(`${tasks}/t2/private/notes`, { text: 'Two minutes only.' });
  db.rows.set(`${tasks}/n1`, { kind: 'task', title: 'New one', instructions: '', order: 9, content: { type: 'doc', content: [{ type: 'media', attrs: { media: 'new-sound', space: '' } }] } });
  db.rows.set(`classes/${classId}/media/new-sound`, { kind: 'audio', parts: 1, size: 1 });
  db.rows.set(`classes/${classId}/media/new-sound_p0`, { data: 'z' });
  assert.equal((await call(ben, 'end', { classId }, T0 + 7000)).changed, 3);
  assert.deepEqual(await call(ben, 'keep', { classId }), { kept: 3 });
  const t1 = db.rows.get('sharedDocs/file-1/tasks/t1');
  assert.equal(t1.title, 'Better title'); assert.deepEqual(t1.content.content[0].content[1].attrs.answers, ['new answer']); assert.deepEqual(t1.interaction, { mode: 'whole' });
  const versions = db.under('sharedDocs/file-1/tasks/t1/versions');
  assert.equal(versions.length, 1); assert.equal(db.rows.get(versions[0]).content.content[0].content[1].attrs.answers[0], 'secret-t1');
  assert.equal(db.rows.get('sharedDocs/file-1/taskNotes/t2').text, 'Two minutes only.');
  assert.equal(db.rows.get('sharedDocs/file-1/tasks/n1').content.content[0].attrs.space, 'user:ben');
  assert.ok(db.rows.has('users/ben/media/new-sound_p0'));
  assert.deepEqual(db.rows.get('sharedDocs/file-1/tasks/t4').content.content[1].attrs.src, 'file:pdf-9', 'tasks nobody changed stay as they were');
  assert.deepEqual(await call(ben, 'keep', { classId }), { kept: 0 }, 'asked twice, kept once');
  // A changed task gets its own addresses back, not the live lesson’s.
  db.rows.get(`${tasks}/t4`).title = 'Map';
  assert.equal((await call(ben, 'keep', { classId })).kept, 1);
  assert.ok(!JSON.stringify([...db.rows].filter(([path]) => path.startsWith('sharedDocs/file-1'))).includes(classId));
  // Editing access that is gone means nowhere to keep them.
  db.rows.get('sharedDocs/file-1').members = {};
  await refuses(call(ben, 'keep', { classId }), 'permission-denied');
});

test('history lists a teacher’s own lessons that someone joined', async () => {
  const { call } = world();
  const { classId, code } = await call(anna, 'start', { fileId: 'file-1' });
  await call(null, 'join', { code, name: 'Mia' });
  await call(anna, 'end', { classId }, T0 + 9000);
  await call(anna, 'end', { classId: (await call(anna, 'start', { fileId: 'file-1' }, T0 + 10_000)).classId }, T0 + 11_000);
  const { sessions } = await call(anna, 'history', { fileId: 'file-1' }, T0 + 12_000);
  assert.deepEqual(sessions.map(one => [one.classId, one.learners, one.endedAt, one.open]), [[classId, 1, T0 + 9000, false]]);
  assert.deepEqual((await call(ben, 'history', { fileId: 'file-1' })).sessions, []);
});

test('clean-up ends what was left open, removes accounts after the grace, and deletes everything on its day, twice over', async () => {
  const { db, realtime, identities, context, call } = world();
  const { classId, itemId, code } = await call(anna, 'start', { fileId: 'file-1' });
  await call(null, 'join', { code, name: 'Mia' });
  const uid = [...identities.users.keys()][0];
  identities.users.set('pupil', {}); db.rows.set(`classes/${classId}/members/pupil`, { learnerId: 'odd' });
  db.rows.set(`classes/${classId}/answers/a1`, { itemId, value: 'Paris' });
  db.rows.set('quizRuns/run-1', { classId, code: '222222' }); db.rows.set('quizRuns/run-1/players/p', { name: 'Mia' }); db.rows.set('quizCodes/222222', { runId: 'run-1' });
  db.rows.set('classes/class-1', { teacherId: 'anna', status: 'active', name: 'A real class' });
  for (const node of ['sessions', 'copies']) realtime.rows.set(`${node}/${classId}`, { x: 1 });
  realtime.rows.set(`collab/story-${classId}~g1`, { snap: 'words' }); realtime.rows.set(`collabAccessIndex/story-${classId}`, { keys: { [`story-${classId}~g1`]: true } });

  // A document of another class, listed in the lesson too, stays with that class.
  db.rows.set(`classes/${classId}/collabs/class-words`, { scope: 'class' }); realtime.rows.set('collab/class-words', { snap: 'words' }); realtime.rows.set('collabAccessIndex/class-words', { owner: { record: 'classes/class-1', by: 'anna' }, keys: { 'class-words': true } });

  assert.deepEqual(await tidySessions(db, T0 + 1000, context), { ended: 0, guests: 0, deleted: 0, failed: 0 });
  const over = T0 + SESSION_MS;
  assert.equal((await tidySessions(db, over, context)).ended, 1);
  assert.equal((await tidySessions(db, over, context)).ended, 0);
  assert.ok(identities.users.has(uid), 'learners’ screens still have time to keep their shared answers');
  assert.equal((await tidySessions(db, over + GRACE_MS, context)).guests, 1);
  assert.ok(!identities.users.has(uid)); assert.ok(!db.rows.has(`users/${uid}`)); assert.ok(!db.rows.has(`classes/${classId}/members/${uid}`));
  assert.ok(identities.users.has('pupil') && db.rows.has('users/pupil'), 'an account from another class is never touched');
  assert.equal(db.under(`classes/${classId}/learners`).length, 1); assert.ok(db.rows.has(`classes/${classId}/answers/a1`)); assert.ok(realtime.rows.has(`copies/${classId}`));

  const day = over + KEEP_MS;
  db.failDelete = '/items';
  const quiet = console.error; console.error = () => {};
  assert.equal((await tidySessions(db, day, context)).failed, 1); console.error = quiet;
  assert.ok(db.rows.has(`classes/${classId}`), 'a run that stops half-way is found again');
  assert.equal((await tidySessions(db, day, context)).deleted, 1);
  assert.deepEqual(await tidySessions(db, day, context), { ended: 0, guests: 0, deleted: 0, failed: 0 });
  assert.deepEqual([...db.rows.keys()].filter(path => path.includes(classId)), []);
  assert.deepEqual([...realtime.rows.keys()].filter(path => path.includes(classId)), []);
  assert.deepEqual([...db.rows.keys()].filter(path => /^quiz|^classCodes|^resourceLessonCodes/.test(path)), []);
  assert.ok(db.rows.has('classes/class-1')); assert.ok(db.rows.has('sharedDocs/file-1/tasks/t1')); assert.ok(realtime.rows.has('collab/story~t')); assert.ok(realtime.rows.has('collab/class-words'));
});

test('the earlier service starts nothing new, and both are deployed with the clean-up', () => {
  assert.throws(() => onlyRunningLessons({ action: 'start' }), { code: 'failed-precondition' });
  assert.deepEqual(onlyRunningLessons({ action: 'teacherState' }), { action: 'teacherState' });
  const deploy = readFileSync(new URL('../.github/workflows/deploy.yml', import.meta.url), 'utf8');
  for (const name of ['lessonSession', 'tidyLessonSessions', 'resourceLessonLive']) assert.match(deploy, new RegExp(`functions:${name}\\b`));
});
