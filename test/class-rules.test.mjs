// What a class allows in messages and discussions, from its own settings inside its organisation's.
import test from 'node:test';
import assert from 'node:assert/strict';
import { discussionRules, hoursIn, isOpen, kindsIn, kindsInPost, mayCall, mayJoin, messageRules, opensAt, startFor, whyNot } from '../functions/messaging/class-rules.js';

const at = (s) => Date.parse(s), dm = (...roles) => ({ kind: 'dm', createdBy: 'x', members: roles.map((_, i) => 'k' + i), roles: Object.fromEntries(roles.map((r, i) => ['k' + i, r])) });
const group = { ...dm('teacher', 'learner', 'learner'), kind: 'group' }, room = { ...group, createdBy: 'class' }, withTeacher = dm('teacher', 'learner'), mates = dm('learner', 'learner');

test('a class with nothing saved is as it was, with a class chat, and without files', () => {
  assert.deepEqual(messageRules({}, null), { on: true, chat: true, young: false, shown: true, write: 'all', lesson: 'all', who: 'free', calls: 'free', no: ['files'], hours: [] });
  assert.deepEqual(discussionRules({}, null), { on: true, starts: true, approval: false, replies: true, no: [], hours: [] });
  for (const c of [withTeacher, group, mates, room]) assert.equal(whyNot(messageRules({}), c, { now: 0 }), '');
});
test('the earlier settings mean what they did', () => {
  assert.equal(messageRules({ messaging: { mode: 'off' } }).on, false);
  assert.deepEqual(messageRules({ messaging: { mode: 'teacher', learnerElements: false } }).no, ['questions', 'files']);
  assert.deepEqual(messageRules({}, { voiceNotes: false }).no, ['voice', 'files']);
});
test('an organisation’s limit wins over what a class saved', () => {
  const org = { messages: { who: 'groups', calls: 'teachers', no: ['gifs'] } }, r = messageRules({ messaging: { mode: 'free', calls: 'free', no: [] } }, org);
  assert.deepEqual([r.who, r.calls, r.no], ['groups', 'teachers', ['gifs']]);
  assert.equal(messageRules({ messaging: { mode: 'teacher' } }, org).who, 'teacher', 'a class can always choose less');
  assert.equal(messageRules({}, { messages: { on: false } }).on, false);
  const off = messageRules({}, { messages: { chats: false } });
  assert.deepEqual([off.on, off.chat, off.shown], [true, false, false]);
  assert.equal(discussionRules({}, { discussions: { on: false } }).on, false);
});
test('who a learner can write to and call', () => {
  const only = messageRules({ messaging: { mode: 'teacher', calls: 'teachers' } }), groups = messageRules({ messaging: { mode: 'groups' } });
  assert.deepEqual([withTeacher, group, mates, room].map((c) => whyNot(only, c, { now: 0 })), ['', 'who', 'who', '']);
  assert.deepEqual([withTeacher, group, mates].map((c) => whyNot(groups, c, { now: 0 })), ['', '', 'who']);
  assert.deepEqual([withTeacher, group, mates, room].map((c) => mayCall(only, c)), [true, false, false, false]);
  assert.deepEqual([withTeacher, group, mates, room].map((c) => mayCall(messageRules({}), c)), [true, true, true, false]);
  assert.equal(whyNot(messageRules({ messaging: { mode: 'off' } }), dm('learner'), { now: 0 }), '', 'notes to themselves are theirs');
});
test('learners never call somebody they can’t write to, and a class of under 13s starts with its teachers', () => {
  const calls = (c, org) => { const r = messageRules(c, org); return [withTeacher, group, mates].map((x) => mayCall(r, x)); };
  assert.deepEqual(calls({ messaging: { chat: false, calls: 'free' } }), [true, false, false], 'no class chat');
  assert.deepEqual(calls({}, { messages: { chats: false } }), [true, false, false], 'class chats are off in the school');
  assert.deepEqual(calls({ messaging: { mode: 'teacher', calls: 'free' } }), [true, false, false], 'messages to teachers only');
  assert.deepEqual(calls({ messaging: { mode: 'groups', calls: 'free' } }), [true, true, false], 'groups, not classmates');
  for (const c of [{ ages: 'under13' }, { learningProfile: { ageGroup: 'Young learners' } }]) assert.deepEqual(calls(c), [true, false, false], 'nobody chose, and they are under 13');
  assert.deepEqual(calls({ ages: 'teens', learningProfile: { ageGroup: 'Young learners' } }), [true, true, true], 'the teacher’s answer wins');
  // The owner's decision: under 13s call their teachers only, whatever the teacher or the school chose.
  const more = { mode: 'free', calls: 'free' }, school = { messages: { who: 'free', calls: 'free' } };
  for (const c of [{ ages: 'under13' }, { learningProfile: { ageGroup: 'Young learners' } }]) assert.deepEqual(calls({ ...c, messaging: more }, school), [true, false, false], 'more was chosen before');
  assert.deepEqual(calls({ ages: 'teens', messaging: more }, school), [true, true, true], 'another age, and the saved choice is back');
  assert.equal(messageRules({ ages: 'under13', messaging: more }, school).who, 'free', 'messages stay as they were chosen');
  const on = (by, c) => mayJoin(messageRules({ ages: 'under13', messaging: more }), { ...c, roles: { ...c.roles, t: 'teacher', x: 'learner' }, call: { by } });
  assert.deepEqual([on('t', group), on('x', group), on('x', withTeacher)], [true, false, true], 'a call to join has a teacher');
  assert.equal(mayJoin(messageRules({ ages: 'teens' }), { ...mates, call: { by: 'x' } }), true);
  assert.deepEqual(calls({ ages: 'under13', messaging: { calls: 'off' } }), [false, false, false]);
});
test('the class chat: who writes, and what an online lesson changes', () => {
  const quiet = messageRules({ messaging: { write: 'teachers', hours: hoursIn(420, 421, 'UTC', at('2026-06-01T00:00Z')) } }), noon = at('2026-06-01T12:00Z');
  assert.equal(whyNot(quiet, room, { now: noon }), 'teachers');
  assert.equal(whyNot(quiet, room, { now: noon, live: 'all' }), '', 'the lesson decides, at any hour');
  assert.equal(whyNot(messageRules({}), room, { now: noon, live: 'teachers' }), 'teachers');
  assert.equal(whyNot(messageRules({}), room, { now: noon, live: 'off' }), 'lesson');
  assert.equal(whyNot(messageRules({ messaging: { chat: false } }), room, { now: noon, live: 'all' }), 'off');
});
test('times are in the place they were chosen, with its clock changes', () => {
  const h = [hoursIn(420, 1260, 'Europe/London', at('2026-01-05T00:00Z'))];
  assert.deepEqual(['2026-01-10T06:59Z', '2026-01-10T07:00Z', '2026-07-10T05:59Z', '2026-07-10T06:00Z', '2026-07-10T20:00Z'].map((x) => isOpen(h, at(x))), [false, true, false, true, false]);
  assert.equal(new Date(opensAt(h, at('2026-07-10T21:00Z'))).toISOString(), '2026-07-11T06:00:00.000Z');
  assert.equal(opensAt(h, at('2026-07-10T12:00Z')), null);
  const south = [hoursIn(480, 1080, 'Australia/Sydney', at('2026-01-05T00:00Z'))]; // summer there at both ends of the year
  assert.deepEqual(['2026-01-10T21:00Z', '2026-07-10T21:30Z', '2026-07-10T22:00Z', '2026-12-10T21:00Z'].map((x) => isOpen(south, at(x))), [true, false, true, true]);
  const both = [hoursIn(420, 1260, 'UTC', 0), hoursIn(540, 1080, 'UTC', 0)]; // the class's and the organisation's: only when both are open
  assert.deepEqual([480, 600, 1100].map((m) => isOpen(both, m * 60000)), [false, true, false]);
  assert.equal(opensAt([hoursIn(0, 60, 'UTC', 0), hoursIn(120, 180, 'UTC', 0)], 0), null, 'times with nothing in common never open');
});
test('what is in a message', () => {
  const doc = (...content) => ({ type: 'doc', content: [{ type: 'paragraph', content }] }), pic = (src) => ({ type: 'picture', attrs: { src } });
  assert.deepEqual(kindsIn({ text: 'Hello 👍', content: doc({ type: 'text', text: 'Hello 👍' }) }), []);
  assert.deepEqual(kindsIn({ text: 'see www.example.com' }), ['links']);
  assert.deepEqual(kindsIn({ text: 'here', content: doc({ type: 'text', text: 'here', marks: [{ type: 'link', attrs: { href: 'https://a.b' } }] }) }), ['links']);
  assert.deepEqual(kindsIn({ text: '', content: doc(pic('media:abc')) }), ['pictures']);
  assert.deepEqual(kindsIn({ text: 'GIF', content: doc(pic('https://media.giphy.com/x.gif')) }), ['gifs']);
  assert.deepEqual(kindsIn({ text: '', blocks: 1, voice: {}, att: {} }), ['voice', 'questions', 'files']);
  assert.deepEqual(kindsInPost('Look https://a.b/c.png'), ['pictures']);
  assert.deepEqual(kindsInPost('Look https://a.b/c.png and https://a.b'), ['pictures', 'links']);
});

test('a class starts as its learners’ ages say, never past what the organisation allows', () => {
  const start = (ages, org) => { const c = startFor(ages, org); return { m: messageRules(c, org), d: discussionRules(c, org), c }; };
  const young = start('under13'), teens = start('teens'), adults = start('adults');
  assert.deepEqual([young.m.on, young.m.chat, young.m.who, young.m.write, young.m.lesson, young.m.no], [true, true, 'teacher', 'teachers', 'teachers', ['pictures', 'gifs', 'voice', 'questions', 'files', 'links']]);
  assert.deepEqual([young.d.on, young.d.starts, young.d.replies, young.d.no], [true, false, false, ['pictures', 'links']], 'as the window says: no replies between learners, and no links');
  assert.deepEqual([teens.m.who, teens.m.write, teens.m.no, teens.d.starts], ['groups', 'all', ['files'], true]);
  assert.deepEqual([adults.m, adults.d], [messageRules({}, null), discussionRules({}, null)], 'adults start as an older class is');
  // Learners of 13 to 17 with no groups yet: their teachers, and nobody else.
  assert.equal(whyNot(teens.m, withTeacher, { now: 0 }), ''); assert.equal(whyNot(teens.m, mates, { now: 0 }), 'who');
  const school = { messages: { who: 'teacher', calls: 'off', no: ['gifs'] }, voiceNotes: false }, limited = start('adults', school);
  assert.deepEqual([limited.c.messaging.mode, limited.c.messaging.calls, limited.c.messaging.no, limited.m.who], ['teacher', 'off', ['gifs', 'voice', 'files'], 'teacher']);
  assert.equal(start('under13', { messages: { who: 'free' } }).m.who, 'teacher', 'a limit never adds anything'); assert.equal(start('adults', { messages: { chats: false } }).m.chat, false);
});
