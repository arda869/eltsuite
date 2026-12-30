// What Publish copies from a lesson, and what visitors see of a hidden collection. The app's own code, with the
// database stand-in the browser tests use.
import test from 'node:test';
import assert from 'node:assert/strict';
import { appCode } from './app-code.mjs';

const app = await appCode(`export * from './src/resourceHub/hubLessonLink'; export * from './src/resourceHub/hubEditorData'; export * from './src/resourceHub/hubPublicShelf'; export { tasksFor } from './src/resourceHub/resourceTasks';`);
const { fs, put, get, faults } = app;
const text = (t) => ({ type: 'paragraph', content: [{ type: 'text', text: t }] });

const lesson = async () => {
  faults();
  await put('sharedDocs/l1', { owner: 'arda', title: 'Travel' });
  await put('sharedDocs/l1/tasks/t1', { kind: 'task', title: 'Talk about a trip', order: 0, content: { type: 'doc', content: [text('Tell your partner.'), { type: 'picture', attrs: { src: 'media:p1' } }] } });
  await put('sharedDocs/l1/taskNotes/t1', { text: 'Give them two minutes.' });
  await put('users/arda/media/p1', { data: 'data:image/png;base64,AAAA' });
};

test('a lesson is copied with its notes and its pictures', async () => {
  await lesson();
  const { sections } = await app.sectionsFromLesson('l1');
  assert.deepEqual(sections.map((s) => s.audience), ['learner', 'teacher']);
  assert.match(JSON.stringify(sections), /two minutes/); assert.match(JSON.stringify(sections), /base64,AAAA/);
});
test('an AI conversation keeps its partner and its speech bubbles in the Hub, and in a class made from it', async () => {
  await lesson();
  const attrs = { id: 'talk1', title: 'At the café', scenario: 'Order something.', learnerRole: 'A customer', partnerRole: 'The waiter', level: 'A2', seconds: 120, bubbles: true, partner: 'beard' };
  await put('sharedDocs/l1/tasks/t1', { kind: 'task', title: 'At the café', order: 0, content: { type: 'doc', content: [{ type: 'speakingPractice', attrs }] } });
  const { sections } = await app.sectionsFromLesson('l1'), at = (x) => JSON.stringify(x).match(/"bubbles":true,"partner":"beard"/);
  assert.ok(at(sections)); assert.ok(at(app.tasksFor({ id: 'otg', title: 'Off the grid', editorSections: sections }, new Set(sections.map((s) => s.id)))));
});
test('nothing is copied when a part of the lesson can’t be read', async () => {
  for (const path of ['sharedDocs/l1/taskNotes', 'users/arda/media']) {
    await lesson(); faults({ op: 'get', path, count: 1, code: 'unavailable' });
    await assert.rejects(app.sectionsFromLesson('l1'), /couldn’t read all of this lesson/, path);
  }
});
test('nothing is copied when a picture is gone, and it says where', async () => {
  await lesson(); await fs.deleteDoc(fs.doc({}, 'users/arda/media/p1'));
  await assert.rejects(app.sectionsFromLesson('l1'), /picture in “Talk about a trip”/);
});
test('a task with no notes is still copied', async () => {
  await lesson(); await fs.deleteDoc(fs.doc({}, 'sharedDocs/l1/taskNotes/t1'));
  assert.equal((await app.sectionsFromLesson('l1')).sections.length, 1);
});

const look = (visible, revision) => ({ id: 'otg', title: 'Off the grid', promise: 'Talk.', cover: '/a.webp', headerImage: '', accent: '#336699', paperAccent: '#336699', visible, state: 'draft', revision, publishedRevision: null, publishedAt: null, updatedAt: 0, authorUid: 'arda' });
const draftOf = (id, number) => ({ ...app.blankResourceDraft('arda', 'otg', 'activity'), id, number, revision: 1, title: 'Trip talk', summary: 'Pairs talk about a trip.', focus: 'Speaking', minutes: 35, openToVisitors: true, sourceFile: 'l1',
  sections: [{ id: 's1', title: 'Talk', audience: 'learner', kind: 'task', instructions: 'Talk.', content: { type: 'doc', content: [text('Tell your partner.')] } }] });
const shelf = async () => (await fs.getDocs(fs.collection({}, 'resourceHubPublic'))).docs.map((d) => d.id).sort();

test('a new draft has no time until someone gives it one, and can’t be published without it', () => {
  const { minutes, ...rest } = draftOf('n1', '009'), time = 'Set a time from 1 to 240 minutes.';
  assert.ok(app.validateResource({ ...rest, minutes: app.blankResourceDraft('arda', 'otg', 'activity').minutes }).includes(time));
  assert.ok(!app.validateResource({ ...rest, minutes }).includes(time));
});
test('a hidden collection’s activities leave the public site, and come back when it is shown', async () => {
  faults();
  for (const [id, number] of [['a1', '001'], ['a2', '002']]) await put(`resourceHubDrafts/${id}`, draftOf(id, number));
  await app.publishResource('a1', 1, 'arda');
  assert.deepEqual(await shelf(), ['a1']);
  const now = await app.publishCollection(look(false, 0), 'arda');
  assert.deepEqual(await shelf(), []);
  assert.equal(await app.getPublicCard('a1'), null, 'its page doesn’t open either');
  await app.publishResource('a2', 1, 'arda');
  await app.syncVisitorFlags('a1', { openToVisitors: true });
  assert.deepEqual(await shelf(), [], 'publishing or opening one doesn’t bring it back');
  await app.publishCollection({ ...now, visible: true }, 'arda');
  assert.deepEqual(await shelf(), ['a1', 'a2']);
  assert.equal((await get('resourceHubPublic/a1')).open, true, 'with the choice made for visitors');
});
test('cards left from before go when Publishing opens', async () => {
  await put('resourceHubCollectionsPublished/otg', { visible: false });
  await app.clearHiddenShelf();
  assert.deepEqual(await shelf(), []);
});
