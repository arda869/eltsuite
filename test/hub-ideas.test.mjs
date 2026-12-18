// Tracker 4.03 and 4.07: Ideas from the Resource Hub inside a communicative task, and the short summary of
// Find someone who, surveys and cue cards. The logic only; test/hub-fit-ui.mjs drives the screens.
import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';

const bundle = await build({
  stdin: { contents: "export * from './src/communicative/hubIdeasModel.ts'; export * from './src/communicative/summary.ts'; export { configFromNode, validateActivity } from './src/communicative/model.ts';", resolveDir: process.cwd(), loader: 'ts' },
  bundle: true, write: false, format: 'esm', platform: 'node', loader: { '.svg': 'text', '.png': 'dataurl', '.jpg': 'dataurl' },
});
const m = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));

const card = (id, title, extra = {}) => ({ type: 'pickCard', attrs: { activityItemId: id, title, ...extra }, content: [{ type: 'paragraph' }] });
const activity = (id, kind, items, settings = {}, instruction = '') => ({ type: 'communicativeActivity', attrs: { id, kind, instruction, settings: { mode: 'class', ...settings } }, content: items });
const edition = (id, title, level, ...nodes) => ({ id: `otg-${id}`, editionId: `ed-${id}`, title, level, minutes: 20, status: 'ready', editorSections: [
  { id: 's1', title: 'Task one', audience: 'learner', kind: 'task', instructions: '', content: { type: 'doc', content: nodes } },
  { id: 'n1', title: 'Notes', audience: 'teacher', kind: 'notes', instructions: '', content: { type: 'doc', content: [activity('teacher-only', 'findSomeone', [card('t', 'secret')])] } },
] });
const weekend = activity('hub-fsw', 'findSomeone', [card('a', 'went to the cinema', { question: 'Did you go to the cinema?' }), card('b', 'cooked something new'), card('c', 'met an old friend'), card('d', 'slept in a tent'), card('e', 'played a sport')], { useful: 'Did you…?', showFollowUp: true, turnOrderIds: ['someone-else'] }, 'Ask your classmates.');
const hub = [edition('061', 'Weekend stories', 'A2–B1', weekend), edition('062', 'Class habits survey', 'B1', activity('hub-survey', 'survey', [card('s', 'How do you get to class?', { options: ['Walk', 'Bus'] })])), edition('064', 'Should cities ban cars?', 'B2', activity('hub-city', 'findSomeone', [card('x', 'thinks buses should be free')])), { ...edition('065', 'Not ready yet', 'B1', activity('draft', 'findSomeone', [card('y', 'draft')])), status: 'outline' }];

test('ideas are the Hub’s ready activities of the same kind, from learner tasks only, with the built-in kit’s mingle', () => {
  const ideas = m.hubIdeasFor(hub, 'findSomeone');
  assert.deepEqual(ideas.map(idea => idea.title), ['Have You Ever…?', 'Weekend stories', 'Should cities ban cars?']);
  const [kit, first] = ideas;
  assert.deepEqual([kit.activityId, kit.nodeId, kit.editionId], ['otp-002', 'otp-002-find-someone', undefined]);
  assert.deepEqual([first.activityId, first.editionId, first.nodeId], ['otg-061', 'ed-061', 'hub-fsw']);
  // What Adapt for my class reads: the activity alone, as the server finds it.
  assert.equal(first.sections.length, 1);
  assert.equal(first.sections[0].content.content[0].attrs.id, 'hub-fsw');
  assert.deepEqual(m.hubIdeasFor(hub, 'survey').map(idea => idea.title), ['Class habits survey']);
  assert.deepEqual(m.hubIdeasFor(hub, 'cue'), []);
  // Teacher notes never become ideas, and an empty activity isn't offered.
  assert.ok(!ideas.some(idea => idea.nodeId === 'teacher-only'));
  assert.deepEqual(m.hubIdeasFor([edition('066', 'Empty', 'B1', activity('blank', 'findSomeone', [card('z', '')]))], 'findSomeone').map(idea => idea.title), ['Have You Ever…?']);
});

test('the class level filters ideas; activities without a level fit every class', () => {
  const ideas = m.hubIdeasFor(hub, 'findSomeone');
  assert.deepEqual(ideas.filter(idea => m.ideaFitsLevel(idea, 'B1')).map(idea => idea.title), ['Have You Ever…?', 'Weekend stories']);
  assert.deepEqual(ideas.filter(idea => m.ideaFitsLevel(idea, 'B2')).map(idea => idea.title), ['Should cities ban cars?']);
  assert.equal(ideas.filter(idea => m.ideaFitsLevel(idea, '')).length, 3);
  assert.equal(m.ideaFitsLevel({ ...ideas[1], level: '' }, 'C1'), true);
});

test('the preview shows the first items and how many more', () => {
  const [, weekendIdea] = m.hubIdeasFor(hub, 'findSomeone');
  assert.equal(m.ideaPreview(weekendIdea), '… went to the cinema. … cooked something new. … met an old friend. +2 more');
  assert.equal(m.ideaPreview(m.hubIdeasFor(hub, 'survey')[0]), 'How do you get to class?');
});

test('Use this puts the Hub’s items first with new ids and keeps the teacher’s own items after them', () => {
  let n = 0;
  const mine = activity('mine', 'findSomeone', [card('own-a', 'has a pet'), card('own-b', ''), card('own-c', 'can swim')], { mode: 'groups', layout: 'grid' });
  const merged = m.mergeHubIdea(mine, weekend, () => `new-${++n}`);
  assert.deepEqual([merged.added, merged.kept, merged.pictures], [5, 2, 0]);
  assert.deepEqual(merged.node.content.map(item => item.attrs.title), ['went to the cinema', 'cooked something new', 'met an old friend', 'slept in a tent', 'played a sport', 'has a pet', 'can swim']);
  assert.deepEqual(merged.node.content.slice(0, 5).map(item => item.attrs.activityItemId), ['new-1', 'new-2', 'new-3', 'new-4', 'new-5']);
  assert.equal(merged.node.content[0].attrs.question, 'Did you go to the cinema?');
  // The teacher had started: their settings stay, and only the empty useful language and instruction are filled.
  assert.deepEqual(merged.node.attrs.settings, { mode: 'groups', layout: 'grid', useful: 'Did you…?' });
  assert.equal(merged.node.attrs.instruction, 'Ask your classmates.');
  assert.equal(merged.node.attrs.id, 'mine');
  // The Hub's activity is untouched.
  assert.equal(weekend.content[0].attrs.activityItemId, 'a');
  // An empty activity takes the Hub's settings too, but never another class's learners.
  const fresh = m.mergeHubIdea(activity('mine', 'findSomeone', [card('e1', ''), card('e2', '')]), weekend, () => `id-${++n}`);
  assert.equal(fresh.kept, 0);
  assert.equal(fresh.node.attrs.settings.showFollowUp, true);
  assert.equal(fresh.node.attrs.settings.turnOrderIds, undefined);
  const valid = m.validateActivity(m.configFromNode(merged.node));
  assert.deepEqual(valid, [], 'the merged activity is ready to start');
});

test('pictures saved in someone else’s space stay behind; pictures in the copy travel', () => {
  const pictured = activity('p', 'cue', [card('a', 'Role A', { picture: { src: 'private-activity:other:abc', alt: 'A desk' } }), card('b', 'Role B', { picture: { src: 'data:image/png;base64,AAAA', alt: 'A key' } })]);
  const merged = m.mergeHubIdea(activity('mine', 'cue', [card('x', '')]), pictured, () => 'n');
  assert.equal(merged.pictures, 1);
  assert.equal(merged.node.content[0].attrs.picture, null);
  assert.equal(merged.node.content[1].attrs.picture.src, 'data:image/png;base64,AAAA');
});

test('references to the Hub’s item ids follow the new ids', () => {
  let n = 0;
  const maze = activity('maze', 'languageMaze', [card('m1', 'go'), card('m2', 'went')], { mazePath: ['m1', 'm2'], mazeStart: 'm1' });
  const merged = m.mergeHubIdea(activity('mine', 'languageMaze', []), maze, () => `n${++n}`);
  assert.deepEqual(merged.node.attrs.settings.mazePath, ['n1', 'n2']);
  assert.equal(merged.node.attrs.settings.mazeStart, 'n1');
});

test('a board, strips or a maze works as a set: the Hub’s takes the place of the teacher’s, and says how many', () => {
  let n = 0;
  assert.equal(m.ideaReplaces('board'), true);
  assert.equal(m.ideaReplaces('strips'), true);
  assert.equal(m.ideaReplaces('findSomeone'), false);
  const special = (id, title, kind) => card(id, title, { special: kind });
  const hubBoard = activity('hub-board', 'board', [special('s', 'Start', 'start'), card('b1', 'Talk about a film'), card('b2', 'Miss a turn'), special('f', 'Finish', 'finish')], { boardStyle: 'snake', mode: 'groups' });
  const mine = activity('mine', 'board', [special('ms', 'Start', 'start'), card('m1', 'My first square'), card('m2', ''), card('m3', 'My other square'), special('mf', 'Finish', 'finish')], { boardStyle: 'circle', mode: 'pairs', colours: 'bw' });
  // Start and Finish come with every board, and an empty square is nothing to lose.
  assert.deepEqual(m.ownItems(mine).map(item => item.attrs.title), ['My first square', 'My other square']);
  const merged = m.mergeHubIdea(mine, hubBoard, () => `sq-${++n}`);
  assert.deepEqual([merged.added, merged.kept, merged.replaced], [4, 0, 2]);
  assert.deepEqual(merged.node.content.map(item => item.attrs.title), ['Start', 'Talk about a film', 'Miss a turn', 'Finish']);
  assert.deepEqual(merged.node.content.map(item => item.attrs.special ?? ''), ['start', '', '', 'finish']);
  // The set's own settings come with it; who plays and the colours stay the teacher's.
  assert.equal(merged.node.attrs.settings.boardStyle, 'snake');
  assert.equal(merged.node.attrs.settings.mode, 'pairs');
  assert.equal(merged.node.attrs.settings.colours, 'bw');
  assert.equal(m.mergeHubIdea(activity('mine', 'board', [special('ms', 'Start', 'start'), special('mf', 'Finish', 'finish')]), hubBoard, () => `e-${++n}`).replaced, 0);
  // A list kind never replaces.
  assert.equal(m.mergeHubIdea(activity('mine', 'findSomeone', [card('o', 'has a pet')]), weekend, () => `k-${++n}`).replaced, 0);
});

test('spot the difference is only offered when its pictures can travel; pictures inside a card’s text stay behind too', () => {
  const spot = (id, src) => activity(id, 'spot', [card(`${id}-a`, 'Picture A', { picture: { src, alt: 'A street' } })], { versions: [{ picture: { src, alt: 'A street' } }, { picture: { src, alt: 'A street, changed' } }] });
  const ideas = m.hubIdeasFor([edition('070', 'Street scene', 'B1', spot('private', 'private-activity:other:abc')), edition('071', 'Kitchen scene', 'B1', spot('open', 'data:image/png;base64,AAAA'))], 'spot');
  assert.deepEqual(ideas.map(idea => idea.title), ['Kitchen scene']);
  const texted = activity('t', 'cue', [{ type: 'pickCard', attrs: { activityItemId: 'a', title: 'Guest' }, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'You booked a quiet room.' }] }, { type: 'picture', attrs: { src: 'private-activity:other:zzz' } }, { type: 'picture', attrs: { src: 'data:image/png;base64,BBBB' } }] }]);
  const merged = m.mergeHubIdea(activity('mine', 'cue', [card('x', '')]), texted, () => 'n');
  assert.equal(merged.pictures, 1);
  assert.deepEqual(merged.node.content[0].content.map(node => node.type), ['paragraph', 'picture']);
  assert.equal(merged.node.content[0].content[1].attrs.src, 'data:image/png;base64,BBBB');
  assert.equal(texted.content[0].content.length, 3, 'the Hub’s activity is untouched');
});

test('the summary kinds, their header chips and the ready line', () => {
  assert.deepEqual([...m.SUMMARY_KINDS], ['findSomeone', 'survey', 'cue']);
  assert.equal(m.isSummaryKind('board'), false);
  const fs = m.configFromNode(activity('f', 'findSomeone', Array.from({ length: 6 }, (_, i) => card(`c${i}`, `prompt ${i + 1}`)), { showFollowUp: true, nameOnce: true }));
  assert.deepEqual(m.summaryChips(fs), ['6 prompts', 'Whole class', 'List', 'Extra detail', 'Each name once']);
  assert.deepEqual(m.readyLine(fs, m.validateActivity(fs)), { ready: true, text: 'Learners need 6 to 16 prompts. You have 6.' });
  const short = m.configFromNode(activity('f', 'findSomeone', [card('a', 'went out'), card('b', '')]));
  assert.equal(m.hasItemWords(short), true);
  assert.equal(m.hasItemWords(m.configFromNode(activity('f', 'findSomeone', [card('a', '')]))), false);
  // A card with only a picture in its own text counts: the summary lists it and the activity opens at rest.
  const pictured = m.configFromNode(activity('c', 'cue', [{ type: 'pickCard', attrs: { activityItemId: 'p', title: '' }, content: [{ type: 'paragraph', content: [{ type: 'picture', attrs: { src: 'data:image/png;base64,AAAA' } }] }] }, card('q', '')]));
  assert.deepEqual(pictured.items.map(m.itemHasContent), [true, false]);
  assert.equal(m.hasItemWords(pictured), true);
  const line = m.readyLine(short, m.validateActivity(short));
  assert.equal(line.ready, false);
  assert.match(line.text, /^Add text or a picture to item 2\. And 1 more thing to finish\.$/);
  const cue = m.configFromNode(activity('c', 'cue', [card('a', 'Guest')], { mode: 'groups' }));
  assert.deepEqual(m.summaryChips(cue), ['1 card', 'Pairs or groups']);
  assert.equal(m.readyLine(cue, []).text, '1 card to share out. Each learner sees only their own.');
  const survey = m.configFromNode(activity('s', 'survey', [card('a', 'How?', { options: ['A', 'B'] }), card('b', 'Why?', { options: ['C', 'D'] })]));
  assert.equal(m.readyLine(survey, []).text, 'All 2 questions have at least two answers to choose from.');
  assert.equal(m.itemNoun('survey', 1), '1 question');
  assert.equal(m.itemWord('findSomeone'), 'prompts');
  assert.equal(m.itemWord('cue', 1), 'card');
});
