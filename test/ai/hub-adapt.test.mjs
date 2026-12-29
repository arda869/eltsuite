// Tracker 3.07 and 4.03: Adapt for my class works on every published Resource Hub activity, and on one
// communicative activity inside a task. The model may only change words; the teacher reviews each change.
import test from 'node:test';
import assert from 'node:assert/strict';
import { HUB_ADAPT_LIMIT, OTP002_FIND_SOMEONE, applyHubChanges, canAdaptSections, checkHubAdaptation, hubAdaptFields, hubAdaptInput, hubAdaptSections, otp002FindSomeoneNode } from '../../functions/ai/hub-adapt.js';
import { resourceAdapt } from '../../functions/ai/resource-adapt.js';
import { PILOT_MODEL } from '../../functions/ai/budget.js';

const p = text => ({ type: 'paragraph', content: [{ type: 'text', text }] });
const survey = { type: 'communicativeActivity', attrs: { id: 'node-survey', kind: 'survey', instruction: 'Ask three classmates.', settings: { mode: 'class', useful: 'How often do you…?' } }, content: [
  { type: 'pickCard', attrs: { activityItemId: 'i1', title: 'How do you get to class?', options: ['Walk', 'Bus', 'Car'] }, content: [{ type: 'paragraph' }] },
  { type: 'pickCard', attrs: { activityItemId: 'i2', title: 'What do you do on Sunday?', options: ['Sleep', 'Sport'] }, content: [{ type: 'paragraph' }] },
] };
const edition = {
  id: 'pub-plans', title: 'Weekend plans', level: 'A2', edition: 3,
  sections: [
    { id: 's1', title: 'Talk about plans', audience: 'learner', kind: 'task', instructions: 'Read and answer.', content: { type: 'doc', content: [p('I am going to visit my aunt.'), { type: 'paragraph', content: [{ type: 'text', text: 'She ' }, { type: 'gap', attrs: { id: 'g1', answers: ['is'] } }, { type: 'text', text: ' going to cook.' }] }] } },
    { id: 's2', title: 'Class survey', audience: 'learner', kind: 'task', instructions: '', content: { type: 'doc', content: [survey] } },
    { id: 'n1', title: 'Notes', audience: 'teacher', kind: 'notes', instructions: '', content: { type: 'doc', content: [p('Model one answer first.')] } },
  ],
};

test('only words are offered for change: text, item words, options and answers, never ids or kinds', () => {
  const paths = hubAdaptFields(edition.sections).map(field => field.path);
  assert.ok(paths.includes('0/title'));
  assert.ok(paths.includes('0/content/content/0/content/0/text'));
  assert.ok(paths.includes('0/content/content/1/content/1/attrs/answers/0'));
  assert.ok(paths.includes('1/content/content/0/attrs/instruction'));
  assert.ok(paths.includes('1/content/content/0/attrs/settings/useful'));
  assert.ok(paths.includes('1/content/content/0/content/0/attrs/title'));
  assert.ok(paths.includes('1/content/content/0/content/1/attrs/options/1'));
  assert.ok(!paths.some(path => /\/(id|activityItemId|kind|mode)$/.test(path)));
  // The review names each change so a teacher can find it in the activity.
  const labels = Object.fromEntries(hubAdaptFields(edition.sections).map(field => [field.path, field.label]));
  assert.equal(labels['1/content/content/0/content/0/attrs/title'], 'Question 1');
  assert.equal(labels['1/content/content/0/content/1/attrs/options/1'], 'Question 2 · option 2');
  assert.equal(labels['1/content/content/0/attrs/instruction'], 'Instructions');
  assert.equal(labels['0/content/content/1/content/1/attrs/answers/0'], 'Answer 1');
  assert.equal(hubAdaptFields(hubAdaptSections(null, { nodeId: OTP002_FIND_SOMEONE })).find(field => field.path.endsWith('/content/2/attrs/title')).label, 'Prompt 3');
  assert.equal(canAdaptSections(edition.sections), true);
  assert.equal(canAdaptSections([{ title: 'Only notes', audience: 'teacher', instructions: 'x', content: { type: 'doc', content: [] } }]), false);
  assert.throws(() => hubAdaptInput([{ title: 'Long', audience: 'learner', instructions: '', content: { type: 'doc', content: Array.from({ length: 400 }, () => p('x'.repeat(120))) } }]), /too long to adapt/);
  assert.ok(HUB_ADAPT_LIMIT >= 20_000);
});

test('one communicative activity can be adapted on its own, and the built-in kit offers its Find someone who', () => {
  const one = hubAdaptSections(edition, { nodeId: 'node-survey' });
  assert.equal(one.length, 1);
  assert.equal(one[0].content.content[0].attrs.id, 'node-survey');
  assert.equal(hubAdaptSections(edition, { nodeId: 'missing' }), null);
  const kit = hubAdaptSections(null, { nodeId: OTP002_FIND_SOMEONE });
  const node = kit[0].content.content[0];
  assert.equal(node.attrs.kind, 'findSomeone');
  assert.equal(node.content.length, 10);
  assert.equal(node.content[0].attrs.question, 'Have you ever been to another country?');
  assert.equal(otp002FindSomeoneNode().content[0].attrs.title, 'has been to another country');
});

test('the answer is checked against the activity, and changes apply to a copy only', () => {
  const answer = { title: 'Plans for the holidays', changeSummary: 'New situations about holidays.', changes: [
    { path: '0/content/content/0/content/0/text', before: 'I am going to visit my aunt.', after: 'I am going to visit the beach.' },
    { path: '1/content/content/0/content/1/attrs/options/1', before: 'Sport', after: 'Swim' },
    { path: '0/title', before: 'Talk about plans', after: 'Talk about plans' },
  ] };
  const checked = checkHubAdaptation(edition.sections, answer);
  assert.equal(checked.title, 'Plans for the holidays');
  assert.equal(checked.changes.length, 2, 'an unchanged field is not a change');
  assert.equal(checked.changes[0].label, 'Text');
  const copy = applyHubChanges(edition.sections, checked.changes.slice(1));
  assert.deepEqual(copy[1].content.content[0].content[1].attrs.options, ['Sleep', 'Swim']);
  assert.equal(copy[0].content.content[0].content[0].text, 'I am going to visit my aunt.', 'a change the teacher left out is not applied');
  assert.equal(edition.sections[1].content.content[0].content[1].attrs.options[1], 'Sport', 'the original is untouched');
  assert.throws(() => checkHubAdaptation(edition.sections, { changes: [{ path: '1/content/content/0/attrs/id', before: 'node-survey', after: 'x' }] }), /couldn’t make that change/);
  assert.throws(() => checkHubAdaptation(edition.sections, { changes: [{ path: '0/title', before: 'Something else', after: 'x' }] }), /doesn’t match/);
  assert.throws(() => checkHubAdaptation(edition.sections, { changes: [{ path: '0/title', before: 'Talk about plans', after: '  ' }] }), /missing words/);
  assert.throws(() => checkHubAdaptation(edition.sections, { changes: [answer.changes[0], answer.changes[0]] }), /couldn’t make that change/);
  assert.throws(() => checkHubAdaptation(edition.sections, { changes: [] }), /didn’t change anything/);
  assert.throws(() => checkHubAdaptation(edition.sections, null), /missing some parts/);
});

function fakeDb(docs = {}) {
  const store = { 'aiAgreements/t1': { answer: 'yes' }, ...docs };
  const read = path => store[path];
  const snap = path => ({ exists: path in store, get: field => field.split('.').reduce((o, k) => o?.[k], read(path)), data: () => read(path), ref: { path } });
  const ref = path => ({ path, get: async () => snap(path) });
  const merge = (path, value) => { store[path] = { ...(store[path] ?? {}), ...value }; };
  return {
    store, doc: ref,
    runTransaction: async fn => fn({
      get: async r => snap(r.path),
      set: (r, value) => merge(r.path, value),
      create: (r, value) => { if (r.path in store) throw new Error('exists'); store[r.path] = value; },
      update: (r, value) => merge(r.path, value),
    }),
  };
}
const cls = { get: key => ({ level: 'B1', learnerCount: 12, kind: 'language', learningProfile: { courseType: 'General English', ageGroup: 'Adults' } })[key] };
const auth = { uid: 't1', token: { email: 'teacher@example.org', email_verified: true } };
const request = data => ({ auth, data: { action: 'resourceAdapt', classId: 'c1', lessonId: '', resourceId: 'lesson-pub-plans', quickChanges: ['level'], instruction: '', requestId: 'request-0001', ...data } });

test('the server adapts a published edition: one credit, the class level in the request, a checked answer', async () => {
  const db = fakeDb({ 'resourceHubPublished/pub-plans': edition });
  let sent;
  const out = await resourceAdapt(request({ editionId: 'pub-plans' }), { db, uid: 't1', cls, model: PILOT_MODEL, generateImpl: async args => {
    sent = args;
    return { value: { title: 'Weekend plans · B1', changeSummary: 'Longer sentences for B1.', changes: [{ path: '0/content/content/0/content/0/text', before: 'I am going to visit my aunt.', after: 'I am going to visit my aunt, who lives by the sea.' }] }, usage: { inputTokens: 100, outputTokens: 50 } };
  } });
  assert.equal(sent.name, 'resource_adapt');
  assert.match(sent.input.selectedChanges[0], /B1 level/);
  assert.equal(sent.input.activity.fields.some(field => field.path === '0/title'), true);
  assert.equal(out.status, 'completed');
  assert.equal(out.adaptation.kind, 'edition');
  assert.equal(out.adaptation.changes.length, 1);
  const job = db.store['aiPrivate/t1/jobs/resource_request-0001'];
  assert.equal(job.status, 'completed');
  assert.equal(job.editionId, 'pub-plans');
  assert.equal(db.store['aiFeatureUsage/t1/days/' + new Date().toISOString().slice(0, 10)].counts.lessonActivities, 1, 'one use is counted');
  // The same request again returns the saved answer without calling the model or charging again.
  const again = await resourceAdapt(request({ editionId: 'pub-plans' }), { db, uid: 't1', cls, model: PILOT_MODEL, generateImpl: async () => { throw new Error('should not run'); } });
  assert.deepEqual(again.adaptation, out.adaptation);
});

test('the server adapts one communicative activity, refuses a bad answer and keeps the original safe', async () => {
  const db = fakeDb({ 'resourceHubPublished/pub-plans': edition });
  let sent;
  const out = await resourceAdapt(request({ editionId: 'pub-plans', nodeId: 'node-survey', requestId: 'request-0002', quickChanges: ['context'] }), { db, uid: 't1', cls, model: PILOT_MODEL, generateImpl: async args => {
    sent = args;
    return { value: { title: 'Class survey', changeSummary: 'Questions about work.', changes: [{ path: '0/content/content/0/content/0/attrs/title', before: 'How do you get to class?', after: 'How do you get to work?' }] }, usage: { inputTokens: 80, outputTokens: 40 } };
  } });
  assert.equal(sent.input.activity.sections.length, 1);
  assert.deepEqual(sent.input.activity.sections[0].activity, ['survey']);
  assert.equal(out.adaptation.changes[0].after, 'How do you get to work?');
  await assert.rejects(resourceAdapt(request({ editionId: 'pub-plans', requestId: 'request-0003' }), { db, uid: 't1', cls, model: PILOT_MODEL, generateImpl: async () => ({ value: { title: 'x', changeSummary: 'x', changes: [{ path: '0/content/content/0/attrs/id', before: 'a', after: 'b' }] }, usage: { inputTokens: 1, outputTokens: 1 } }) }), /hasn’t changed/);
  assert.equal(db.store['aiPrivate/t1/jobs/resource_request-0003'].status, 'failed');
  assert.equal(db.store['resourceHubPublished/pub-plans'], edition);
  await assert.rejects(resourceAdapt(request({ editionId: 'gone', requestId: 'request-0004' }), { db, uid: 't1', cls, model: PILOT_MODEL }), /isn’t in the Resource Hub/);
  await assert.rejects(resourceAdapt(request({ editionId: 'pub-plans', nodeId: 'missing', requestId: 'request-0005' }), { db, uid: 't1', cls, model: PILOT_MODEL }), /couldn’t find/);
  await assert.rejects(resourceAdapt(request({ editionId: 'pub-plans', quickChanges: ['nonsense'], requestId: 'request-0006' }), { db, uid: 't1', cls, model: PILOT_MODEL }), /supported changes/);
  // The built-in kit's Find someone who needs no published edition.
  const kit = await resourceAdapt(request({ resourceId: 'otp-002', nodeId: OTP002_FIND_SOMEONE, requestId: 'request-0007', quickChanges: ['easier'] }), { db, uid: 't1', cls, model: PILOT_MODEL, generateImpl: async () => ({ value: { title: 'Have you ever…?', changeSummary: 'Easier.', changes: [{ path: '0/content/content/0/content/0/attrs/title', before: 'has been to another country', after: 'has been to the sea' }] }, usage: { inputTokens: 1, outputTokens: 1 } }) });
  assert.equal(kit.adaptation.changes[0].after, 'has been to the sea');
});

test('the built-in kit without a node keeps its own five-stage adaptation', async () => {
  await assert.rejects(resourceAdapt(request({ resourceId: 'pub-other' }), { db: fakeDb(), uid: 't1', cls, model: PILOT_MODEL }), /can’t adapt this activity yet/);
});
