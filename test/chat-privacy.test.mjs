// What people in chats can see: one class in a group, and a taken-back message out of the list.
import * as folderAccess from '../src/lib/folderAccess.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { leavingMeans, mixesClasses } from '../src/lib/groupMembers.ts';
import { groupName, usualGroupName } from '../functions/messaging/group-name.js';
import { isHidden, lastAfter, lastIsHidden, previewOf, reopenedAt } from '../src/lib/chatLast.ts';

const L = (key, classId) => ({ key, name: key, role: 'learner', classId });
const T = (key) => ({ key, name: key, role: 'teacher' });
const where = { a1: 'a', b1: 'b' };
const classOf = (k) => where[k];
const group = (members, classId) => ({ members, classId, roles: Object.fromEntries(members.map((k) => [k, k.startsWith('t') ? 'teacher' : 'learner'])) });

test('learners of one class only, in a new group and when people are added', () => {
  assert.equal(mixesClasses([L('a1', 'a'), L('b1', 'b')]), true);
  assert.equal(mixesClasses([L('a1', 'a'), L('a2', 'a'), T('t2')]), false);
  assert.equal(mixesClasses([L('b1', 'b')], group(['t1', 'a1'], 'a'), classOf), true);
  assert.equal(mixesClasses([L('a2', 'a')], group(['t1', 'a1'], 'a'), classOf), false);
  // A group that began with teachers has no class of its own: the learners in it say which.
  assert.equal(mixesClasses([L('a1', 'a')], group(['t1', 't2'], null), classOf), false);
  assert.equal(mixesClasses([L('b1', 'b')], group(['t1', 't2', 'a1'], null), classOf), true);
  assert.equal(mixesClasses([T('t3')], group(['t1', 'a1', 'b1'], 'a'), classOf), false, 'a teacher can always be added');
});

test('a group nobody named is called after who is in it now; a name somebody typed stays', () => {
  const names = { ana: 'Ana Diaz', tom: 'Tom Lee', lena: 'Lena Park' }, all = ['ana', 'tom', 'lena'], usual = usualGroupName(all, names);
  assert.equal(usual, 'Ana, Tom, Lena');
  assert.equal(groupName({ title: usual, usual, members: ['tom', 'lena'], names }), 'Tom, Lena');
  assert.equal(groupName({ title: usual, usual, members: [...all, 'kofi'], names: { ...names, kofi: 'Kofi Mensah' } }), 'Ana, Tom, Lena, Kofi');
  assert.equal(groupName({ title: 'Ana, Tom and co', usual, members: ['tom'], names }), 'Ana, Tom and co', 'renamed');
  // Made before the usual name was kept.
  assert.equal(groupName({ title: usual, members: ['tom', 'lena'], names }), 'Tom, Lena');
  for (const title of ['B2 teachers', 'Ana', 'Ana, Tom']) assert.equal(groupName({ title, members: ['tom', 'lena'], names }), title);
});

test('leaving a group says who can add you again', () => {
  const g = { createdBy: 'ana', members: ['ana', 'tom', 'lena'], names: { ana: 'Ana Diaz', tom: 'Tom Lee', lena: 'Lena Park' }, roles: { ana: 'teacher', tom: 'teacher', lena: 'teacher' } };
  assert.match(leavingMeans(g, 'ana'), /^If you leave, nobody can add you or anyone else/);
  assert.match(leavingMeans({ ...g, members: ['ana'] }, 'ana'), /^You’re the last person/);
  assert.equal(leavingMeans(g, 'tom'), 'Only Ana can add you again.');
  assert.match(leavingMeans({ ...g, members: ['tom', 'lena'] }, 'tom'), /has left, so nobody can add you again/);
});

const last = { id: 'm1', text: 'The old words', name: 'Ana', by: 'ana', mentions: ['ben'] };
test('the list shows what the last message says now', () => {
  const m = { id: 'm1', by: 'ana', at: 5, text: 'The new words' };
  assert.equal(lastAfter({ last, lastAt: 5 }, m).text, 'The new words');
  const gone = lastAfter({ last, lastAt: 5 }, { ...m, text: '', deleted: true });
  assert.deepEqual([gone.text, gone.deleted, gone.mentions], ['Message deleted', true, []]);
  const back = lastAfter({ last: gone, lastAt: 5 }, { ...m, text: 'The old words', deleted: false });
  assert.equal(back.text, 'The old words');
  assert.equal('deleted' in back, false);
  assert.equal(lastAfter({ last, lastAt: 5 }, { ...m, id: 'm0' }), null, 'an earlier message leaves the line alone');
  assert.equal(lastAfter({ last: { ...last, id: undefined }, lastAt: 5 }, m).text, 'The new words', 'older chats have no message id');
  assert.equal(previewOf({ share: { title: 'Unit 1' } }), 'Shared “Unit 1”');
});

test('a chat deleted from my list can be opened again, without its old messages', () => {
  const c = { lastAt: 100, hidden: { ana: 150 } };
  assert.equal(isHidden(c, 'ana'), true);
  assert.equal(isHidden(c, 'ben'), false);
  const again = { ...c, hidden: { ana: reopenedAt(150) } };
  assert.equal(isHidden(again, 'ana'), false);
  assert.equal(lastIsHidden(again, 'ana'), true, 'the list does not show the words deleted before');
  assert.equal(lastIsHidden({ ...again, lastAt: 200 }, 'ana'), false, 'a new message shows');
  assert.equal(isHidden({ ...again, hidden: { ana: 300 }, lastAt: 200 }, 'ana'), true, 'deleted again');
});

test('a file sent in a chat never changes what someone could already do with it', async () => {
  const src = ts.transpileModule(readFileSync(new URL('../src/lib/sharedDocs.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const stored = { owner: 'ana', title: 'Plan', memberIds: ['ben', 'uid-mia', 'eva', 'fay'], members: { ben: { role: 'edit' }, 'uid-mia': { role: 'comment' }, eva: { role: 'suggest', linkOnly: true }, fay: { role: 'edit', viaFolder: 'f' } } };
  let wrote;
  const gone = Symbol('gone');
  const fs = { collection: () => ({}), doc: () => ({}), serverTimestamp: () => 0, deleteField: () => gone, getDoc: async () => ({ data: () => stored }), updateDoc: async (_r, p) => { wrote = p; } };
  const mod = { exports: {} };
  const need = (n) => (n === 'firebase/firestore' ? fs : n === 'firebase/functions' ? { getFunctions: () => ({}), httpsCallable: () => () => {} } : n === './shareIdentity' ? { permissionUid: async (_db, p) => { if (p.new) throw new Error('not yet', { cause: 'not-joined' }); return p.authUid ?? p.key; } }  : n === './folderAccess' ? folderAccess : {});
  new Function('exports', 'require', src)(mod.exports, need);
  // The list on the screen is older: it does not know Ben can edit.
  await mod.exports.shareToRead({ id: 'd', owner: 'ana', members: {}, memberIds: [] }, [T('ana'), T('ben'), T('cem'), T('eva'), T('fay'), { ...L('mia', 'a'), authUid: 'uid-mia' }]);
  assert.equal(wrote['members.ben'].role, 'edit');
  assert.equal(wrote['members.uid-mia'].role, 'comment');
  assert.equal(wrote['members.eva'].role, 'suggest');
  assert.equal('linkOnly' in wrote['members.eva'], false, 'sharing with a person outlasts the link');
  assert.equal(wrote['members.cem'].role, 'view');
  // Fay edits it because of the folder: that stays, and if it leaves the folder Fay can still view it.
  assert.deepEqual({ ...wrote['members.fay'], name: 0, kind: 0 }, { role: 'edit', viaFolder: 'f', byName: 'view', name: 0, kind: 0 });
  assert.equal('members.ana' in wrote, false);
  assert.deepEqual([...wrote.memberIds].sort(), ['ben', 'cem', 'eva', 'fay', 'uid-mia']);
  // A class chat has learners who have never joined: the others still get the file, and the teacher hears how many don't.
  assert.equal(await mod.exports.shareToRead({ id: 'd', owner: 'ana', members: {}, memberIds: [] }, [{ ...L('leo', 'a'), new: true }, { ...L('mia', 'a'), authUid: 'uid-mia' }]), 1);
  assert.equal('members.uid-mia' in wrote && !('members.leo' in wrote), true);
  await assert.rejects(mod.exports.shareToRead({ id: 'd', owner: 'ana', members: {}, memberIds: [] }, [{ ...L('leo', 'a'), new: true }]), /not yet/, 'on their own, they can’t be sent it');
});

test('what a deleted message said is kept only where a teacher and a learner are in the chat, with everything it had', async () => {
  const { teacherAndLearner } = await import('../functions/messaging/class-rules.js');
  const { keepBefore, mediaOf, picturesIn } = await import('../functions/messaging/kept.js');
  const roles = (...l) => ({ roles: Object.fromEntries(l.map((r, i) => [i, r])) });
  assert.deepEqual([roles('teacher', 'learner'), roles('teacher', 'learner', 'learner'), roles('teacher', 'teacher'), roles('learner', 'learner'), {}].map((c) => teacherAndLearner(c)), [true, true, false, false, false]);
  const pic = (src) => ({ type: 'picture', attrs: { src } }), content = { type: 'doc', content: [pic('media:a'), { type: 'p', content: [pic('media:a'), pic('media:b'), pic('https://media.giphy.com/x.gif'), pic('media:../x')] }] };
  assert.deepEqual(picturesIn(content), ['a', 'b']); assert.deepEqual(picturesIn(content, [], true), ['https://media.giphy.com/x.gif']);
  assert.deepEqual(mediaOf({ voice: { media: 'v', parts: 2 }, att: { media: 'f', parts: 1 }, content }), ['v', 'v_p0', 'v_p1', 'f', 'f_p0', 'a', 'b']); assert.deepEqual(mediaOf({ text: 'Hi' }), []);
  // Our server's own change: once for each time, and never for one already deleted.
  const sets = [], tx = { set: (ref, d) => sets.push([ref, d]) }, snap = (d, more) => ({ exists: true, id: 'm', data: () => d, get: (k) => d[k], ...more }), chat = (r) => snap(r, { ref: { collection: () => ({ doc: (id) => id }) } });
  assert.deepEqual(keepBefore(tx, chat(roles('teacher', 'learner')), snap({ by: 'leo', text: 'x', kept: 2 }), {}, 5), { kept: 3 }); assert.equal(sets[0][0], 'm_3'); assert.equal(sets[0][1].text, 'x'); assert.equal(sets[0][1].copy.taken, true);
  assert.deepEqual(keepBefore(tx, chat(roles('teacher', 'learner')), snap({ deleted: true })), {}); assert.deepEqual(keepBefore(tx, chat(roles('teacher', 'teacher')), snap({ text: 'x' })), {}); assert.equal(sets.length, 1);
});
