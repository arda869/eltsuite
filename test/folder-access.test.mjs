// Who a shared folder lets into its files: given when a file goes in, taken back when it comes out, and never more than that.
import test from 'node:test';
import assert from 'node:assert/strict';
import { folderPeople, folderRole, keepMaker, madeByOther, whoWillSee, giveByFolder, giveByName, leftFolder, movedMembers, movedWords, takeFromFolder } from '../src/lib/folderAccess.ts';

const lena = { role: 'edit', name: 'Lena', kind: 'teacher' }, mia = { role: 'view', name: 'Mia', kind: 'learner' };
const F = { id: 'F', name: 'Year 9', members: { lena, mia } }, G = { id: 'G', name: 'Tests', members: { tom: { role: 'view', name: 'Tom', kind: 'teacher' } } };
const file = (kind, members = {}, more = {}) => ({ kind, owner: 'me', title: 'Test 1', members, ...more });
const moved = (d, to) => ({ ...d, members: movedMembers(d, to), folder: to?.id, folderNoted: to?.id });

test('learners in a folder get its Collab documents only, however a file gets there', () => {
  assert.deepEqual(Object.keys(movedMembers(file('doc'), F)), ['lena', 'mia']);
  for (const kind of ['pdf', 'file', 'lesson', 'flash', 'minigame', 'game', 'pd']) assert.deepEqual(Object.keys(movedMembers(file(kind), F)), ['lena'], kind);
  assert.match(movedWords(file('pdf'), null, F), /Learners in a shared folder get its Collab documents only/);
});
test('moving out takes what the folder gave, and leaves what was given by name', () => {
  const named = file('doc', { mia: { ...mia, role: 'comment' }, ken: { role: 'view', name: 'Ken', kind: 'learner' } });
  const inside = moved(named, F);
  assert.equal(inside.members.lena.role, 'edit');
  assert.equal(inside.members.mia.role, 'comment', 'the folder never lowers what someone had by name');
  assert.deepEqual(movedMembers(inside, null), named.members);
  assert.deepEqual(Object.keys(movedMembers(inside, G)), ['mia', 'ken', 'tom']);
  assert.match(movedWords(inside, F, null), /^Moved “Test 1” out of “Year 9”\. Lena can’t open it any more\. 2 people can still open it/);
});
test('someone who came by the link does not stay because of the folder', () => {
  const inside = moved(file('doc', { lena: { ...lena, role: 'view', linkOnly: true } }), F);
  assert.equal(inside.members.lena.linkOnly, undefined);
  assert.deepEqual(movedMembers(inside, null), {});
});
test('a new role in the folder reaches its files, and a file shared by name keeps the stronger one', () => {
  const plain = moved(file('doc'), F), both = moved(file('doc', { lena: { ...lena, role: 'suggest' } }), F);
  assert.equal(folderRole(plain, 'F', 'lena', 'view').lena.role, 'view');
  assert.equal(folderRole(both, 'F', 'lena', 'view').lena.role, 'suggest');
  assert.equal(movedMembers({ ...both, members: folderRole(both, 'F', 'lena', 'view') }, null).lena.role, 'suggest');
});
test('files put in a folder before this are never guessed about', () => {
  const old = file('pdf', { lena, mia }, { folder: 'F' });
  assert.deepEqual(movedMembers(old, null), old.members);
  assert.equal(folderRole(old, 'F', 'lena', 'view'), null);
  assert.match(movedWords(old, F, null), /2 people can still open it/);
  assert.deepEqual(Object.keys(leftFolder(old, 'F', 'mia')), ['lena'], 'taken out of the folder: they lose its files, as before');
});
test('shared by name while in the folder, then taken out of the folder: the file stays theirs', () => {
  const inside = moved(file('doc'), F);
  inside.members.mia = giveByName(inside.members.mia, { ...mia, role: 'comment' });
  assert.equal(leftFolder(inside, 'F', 'mia').mia.role, 'comment');
  assert.equal(leftFolder(inside, 'F', 'lena').lena, undefined);
  assert.deepEqual(takeFromFolder(inside.members, 'G'), inside.members);
  assert.equal(giveByFolder(file('doc'), { me: lena }, 'F').me, undefined, 'never the owner');
});

const ARDA = { ...F, owner: 'arda', ownerName: 'Arda' };
test('a file made in a colleague’s folder is its maker’s, and the folder’s owner can open and change it there', () => {
  const inside = moved({ kind: 'pdf', owner: 'lena', title: 'Plan', members: {} }, ARDA);
  assert.deepEqual(Object.keys(inside.members), ['arda'], 'the maker is not listed on their own file, and the learner gets documents only');
  assert.equal(inside.members.arda.role, 'edit');
  assert.deepEqual(movedMembers(inside, null), {}, 'out of the folder, only its maker has it');
  assert.equal(folderPeople({ ...ARDA, org: 'o1' }).arda, undefined, 'an organisation’s folder names its people itself');
});
test('a file made there before that: it says who made it, and leaving the folder its maker keeps it', () => {
  const old = { kind: 'doc', owner: 'arda', createdBy: 'lena', title: 'Plan', folder: 'F', folderNoted: 'F', members: giveByFolder({ kind: 'doc', owner: 'arda' }, F.members, 'F') };
  assert.deepEqual(madeByOther(old), { uid: 'lena', name: 'Lena' });
  assert.deepEqual(keepMaker(old, movedMembers(old, null)), { lena });
  assert.equal(madeByOther({ owner: 'arda', createdBy: 'arda' }), null);
});
test('before files go in, it says who will be able to open them', () => {
  assert.equal(whoWillSee(ARDA, ['doc'], 'me'), 'Lena and Arda will be able to open and change it. Mia will be able to open it.');
  assert.equal(whoWillSee(ARDA, ['pdf', 'lesson'], 'arda'), 'Lena will be able to open and change them. Learners in a shared folder get its Collab documents only.');
  assert.match(whoWillSee({ id: 'E', owner: 'me' }, ['doc'], 'me'), /^Nobody else is in this folder yet/);
});
