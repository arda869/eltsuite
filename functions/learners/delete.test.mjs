import test from 'node:test';
import assert from 'node:assert/strict';
import { deleteLearnerIdentityForClass } from './delete.js';

function fixture({ teacher = 'teacher', coTeachers = {}, profile = { role: 'learner', classId: 'class', learnerId: 'learner' }, learner = { authUid: 'learner-uid' }, kept = [] } = {}) {
  const docs = new Map([
    ['classes/class', { teacherId: teacher, coTeachers }],
    ...(learner ? [['classes/class/learners/learner', learner]] : []),
    ...(profile ? [['users/learner-uid', profile]] : []),
  ]);
  const db = { doc: path => ({ get: async () => {
    const data = docs.get(path);
    return { exists: !!data, data: () => data, get: field => data?.[field] };
  }, delete: async () => { counts.push(path); } }), collection: path => { const find = (...is) => ({ where: (field, _is, value) => find(...is, [field, value]), doc: id => ({ collection: name => db.collection(`${path}/${id}/${name}`) }), get: async () => ({ docs: kept.filter(d => d.in === path && is.every(([f, v]) => d[f] === v)).map(d => ({ ref: { delete: async () => { gone.push(d.id); } } })) }) }); return { ...find(), select: () => find() }; } };
  db.collectionGroup = () => ({ where: () => ({ get: async () => ({ docs: [] }) }) }); // no survey answers
  const deleted = [], gone = [], counts = [];
  const identities = { deleteUser: async uid => { deleted.push(uid); } };
  return { db, identities, deleted, gone, counts, request: { uid: 'teacher', token: {} }, data: { classId: 'class', learnerId: 'learner' } };
}

test('class teacher can delete the matching learner identity', async () => {
  const f = fixture();
  assert.deepEqual(await deleteLearnerIdentityForClass(f.db, f.identities, f.request, f.data), { deleted: true });
  assert.deepEqual(f.deleted, ['learner-uid']);
  assert.deepEqual(f.counts, ['classes/class/support/learner', 'chatPins/learner', 'writingStops/learner', 'reportUse/learner', 'spokenWordUse/learner-uid', 'aiAgreements/learner-uid'], 'what helps them, how many sounds they asked for today, their answer about AI and the like go too');
});

test('their voice recordings, what they marked in recordings and what was suggested about them go too, and nobody else’s', async () => {
  const f = fixture({ kept: [
    { in: 'classes/class/files', id: 'voice', owner: 'learner-uid', use: 'say' }, { in: 'classes/class/files', id: 'essay', owner: 'learner-uid' }, { in: 'classes/class/files', id: 'other', owner: 'someone', use: 'say' },
    { in: 'classes/class/sayChecks', id: 'check', learnerUid: 'learner-uid' }, { in: 'classes/class/sayChecks', id: 'theirs', learnerUid: 'someone' }, { in: 'classes/class/feedbackChecks', id: 'talk', uid: 'learner-uid' }, { in: 'classes/class/feedbackChecks', id: 'their talk', uid: 'someone' },
    { in: 'classes/class/caught', id: 'marked', uid: 'learner-uid' }, { in: 'classes/class/caught', id: 'their marks', uid: 'someone' }, { in: 'classes/class/plays', id: 'played', uid: 'learner-uid' }] });
  await deleteLearnerIdentityForClass(f.db, f.identities, f.request, f.data);
  assert.deepEqual(f.gone.sort(), ['check', 'marked', 'played', 'talk', 'voice']);
});

test('a co-teacher can remove a learner in their class', async () => {
  const f = fixture({ teacher: 'other', coTeachers: { teacher: { role: 'co' } } });
  assert.deepEqual(await deleteLearnerIdentityForClass(f.db, f.identities, f.request, f.data), { deleted: true });
  assert.deepEqual(f.deleted, ['learner-uid']);
});

test('a missing learner is safe to retry', async () => {
  const f = fixture({ learner: null });
  assert.deepEqual(await deleteLearnerIdentityForClass(f.db, f.identities, f.request, f.data), { deleted: true });
  assert.deepEqual(f.deleted, []);
});

test('missing identity is safe to retry after a partial removal', async () => {
  const f = fixture();
  f.identities.deleteUser = async () => { throw Object.assign(Error('missing'), { code: 'auth/user-not-found' }); };
  assert.deepEqual(await deleteLearnerIdentityForClass(f.db, f.identities, f.request, f.data), { deleted: true });
});

test('viewer and unrelated teacher cannot remove a learner', async () => {
  const f = fixture({ teacher: 'other', coTeachers: { teacher: { role: 'viewer' } } });
  await assert.rejects(() => deleteLearnerIdentityForClass(f.db, f.identities, f.request, f.data), { code: 'permission-denied' });
  assert.equal(f.deleted.length, 0);
});

test('a mismatched account profile cannot be deleted', async () => {
  const f = fixture({ profile: { role: 'teacher', classId: 'class', learnerId: 'learner' } });
  await assert.rejects(() => deleteLearnerIdentityForClass(f.db, f.identities, f.request, f.data), { code: 'failed-precondition' });
  assert.equal(f.deleted.length, 0);
});

test('a real authentication deletion failure stops the database cleanup', async () => {
  const f = fixture({ kept: [{ in: 'classes/class/feedbackChecks', id: 'talk', uid: 'learner-uid' }] });
  f.identities.deleteUser = async () => { throw Error('service unavailable'); };
  await assert.rejects(() => deleteLearnerIdentityForClass(f.db, f.identities, f.request, f.data), /service unavailable/);
  assert.deepEqual(f.gone, []);
});
