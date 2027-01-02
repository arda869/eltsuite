// What learners can write, call and post, against the real rules: each choice in Class settings, each limit of an
// organisation, and that the rules say exactly what functions/messaging/class-rules.js says to the app and our server.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { Timestamp, addDoc, collection, deleteDoc, deleteField, doc, getDoc, getDocs, query, where, setDoc, updateDoc, writeBatch, arrayRemove, increment } from 'firebase/firestore';
import { changeKept } from './kept-copy.mjs';
import { discussionRules, hoursIn, kindsIn, mayCall, messageRules, startFor, whyNot } from '../functions/messaging/class-rules.js';

if (!process.env.FIRESTORE_EMULATOR_HOST) throw Error('A disposable Firestore emulator is required.');
const env = await initializeTestEnvironment({ projectId: 'demo-class-rules', firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
await env.clearFirestore();
const as = (uid) => env.authenticatedContext(uid, uid.startsWith('u-') ? { email: `${uid}@learners.lesson-lit.firebaseapp.com`, email_verified: true } : { email: `${uid}@example.com`, email_verified: true }).firestore();
const server = (f) => env.withSecurityRulesDisabled((ctx) => f(ctx.firestore()));
const names = { ana: 'Ana', ben: 'Ben', mia: 'Mia', leo: 'Leo', zoe: 'Zoe' }, role = (k) => (['ana', 'ben'].includes(k) ? 'teacher' : 'learner');
const chat = (createdBy, kind, ...members) => ({ kind, title: kind === 'group' ? 'A group' : '', createdBy, classId: 'c1', members, names: Object.fromEntries(members.map((k) => [k, names[k]])), roles: Object.fromEntries(members.map((k) => [k, role(k)])), lastAt: 1 });
const CHATS = { room: chat('class', 'group', 'ana', 'ben', 'mia', 'leo'), teacher: chat('ana', 'dm', 'ana', 'mia'), group: chat('ana', 'group', 'ana', 'mia', 'leo'), mate: chat('leo', 'dm', 'leo', 'mia'), self: chat('mia', 'dm', 'mia') };
let n = 0;
const word = (text) => ({ text, content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] } });
const BODY = {
  words: word('Hello'), pictures: { text: '', content: { type: 'doc', content: [{ type: 'picture', attrs: { src: 'media:x' } }] } },
  gifs: { text: 'GIF', content: { type: 'doc', content: [{ type: 'picture', attrs: { src: 'https://media.giphy.com/a.gif' } }] } },
  voice: { text: 'Voice note · 0:12', content: null, voice: { media: 's1', parts: 1, secs: 12, levels: [1, 2] } },
  questions: { ...word('Choose'), blocks: 1 }, files: { text: 'work.pdf', content: null, att: { media: 'f1', name: 'work.pdf', size: 2000, parts: 1 } }, links: word('See https://example.com'),
};
// The page's own write: the message and the chat's line together.
const send = (uid, by, id, body = BODY.words, more = {}) => {
  const f = as(uid), b = writeBatch(f), at = Date.now(), mid = 'm' + ++n;
  b.set(doc(f, `chats/${id}/msgs/${mid}`), { blocks: 0, mentions: [], ...body, ...(role(by) === 'learner' ? { has: kindsIn({ blocks: 0, ...body }) } : {}), by, name: names[by], role: role(by), at, ...more });
  b.update(doc(f, 'chats/' + id), { lastAt: at, last: { id: mid, text: body.text, name: names[by], by, mentions: [] }, [`seen.${by}`]: at });
  return b.commit().then(() => mid);
};
const ring = (id) => updateDoc(doc(as('u-mia'), 'chats/' + id), { call: { by: 'mia', name: 'Mia', kind: 'audio', at: Date.now(), room: 'r-' + id, url: 'https://rooms/' + id } });
const is = async (allowed, act, what) => { try { await (allowed ? assertSucceeds : assertFails)(act()); } catch (e) { throw new Error(`${what}: should be ${allowed ? 'allowed' : 'refused'}. ${e.message.slice(0, 300)}`); } };
const utc = new Date(), min = utc.getUTCHours() * 60 + utc.getUTCMinutes();
if (min > 1430) { console.log('Too close to midnight UTC: wait a few minutes.'); await new Promise((r) => setTimeout(r, 11 * 60_000)); }
const m0 = new Date().getUTCHours() * 60 + new Date().getUTCMinutes(), OPEN = hoursIn(0, 1440, 'UTC'), SHUT = m0 > 30 ? hoursIn(0, m0 - 10, 'UTC') : hoursIn(m0 + 60, 1440, 'UTC');

let messaging = {}, policy = null, live = null, ages = {}, tries = 0;
async function set(next) {
  ({ messaging = {}, policy = null, live = null, ages = {} } = next);
  await server(async (db) => {
    await setDoc(doc(db, 'classes/c1'), { name: 'B1', teacherId: 'ana', ...ages, coTeachers: { ben: { role: 'co', name: 'Ben' } }, ...(policy ? { org: 'school' } : {}), ...(Object.keys(messaging).length ? { messaging } : {}) });
    await setDoc(doc(db, 'orgs/school'), { name: 'School', adminEmails: ['ana@example.com'], teachers: { ana: { role: 'admin' } }, policy: policy ?? {} });
    if (live) await setDoc(doc(db, 'classes/c1/live/state'), { teaching: true, itemId: 'i', updatedAt: Timestamp.now(), ...live }); else await deleteDoc(doc(db, 'classes/c1/live/state'));
    for (const [id, c] of Object.entries(CHATS)) await setDoc(doc(db, 'chats/' + id), c);
  });
}
/** Everywhere a learner could write and call, with these settings: the rules and the shared module agree. */
async function agrees(what, next, kinds = false) {
  await set(next);
  const r = messageRules({ ...ages, messaging }, policy), said = live?.chat && (live.updatedAt?.toMillis() ?? Date.now()) > Date.now() - 600_000 && live.teaching !== false ? live.chat : undefined, out = {};
  for (const [id, c] of Object.entries(CHATS)) {
    const can = !whyNot(r, c, { now: Date.now(), live: said }); out[id] = can;
    await is(can, () => send('u-mia', 'mia', id), `${what}: words in ${id}`); tries++;
    if (id === 'self') continue;
    await is(mayCall(r, c), () => ring(id), `${what}: a call in ${id}`); tries++;
  }
  if (kinds) for (const [k, body] of Object.entries(BODY)) { await is(k === 'words' || !r.no.includes(k), () => send('u-mia', 'mia', 'teacher', body), `${what}: ${k}`); tries++; }
  return out;
}
try {
  await server(async (db) => {
    for (const t of ['ana', 'ben', 'eve']) { await setDoc(doc(db, 'users', t), { role: 'teacher' }); await setDoc(doc(db, 'accounts', t), {}); }
    for (const l of ['mia', 'leo', 'zoe']) { await setDoc(doc(db, 'users/u-' + l), { role: 'learner', learnerId: l, classId: l === 'zoe' ? 'c2' : 'c1' }); await setDoc(doc(db, `classes/${l === 'zoe' ? 'c2' : 'c1'}/learners/${l}`), { displayName: names[l], authUid: 'u-' + l }); await setDoc(doc(db, `classes/${l === 'zoe' ? 'c2' : 'c1'}/members/u-${l}`), { learnerId: l }); }
    await setDoc(doc(db, 'classes/c2'), { name: 'Other', teacherId: 'eve' });
    // The rooms our server gave Mia, one for each chat.
    for (const id of Object.keys(CHATS)) await setDoc(doc(db, 'callRooms/r-' + id), { state: 'used', by: 'u-mia', for: 'chat:' + id, url: 'https://rooms/' + id });
  });

  // ---- a class with nothing saved, and the settings classes had before
  assert.deepEqual(await agrees('nothing saved', {}, true), { room: true, teacher: true, group: true, mate: true, self: true });
  assert.deepEqual(await agrees('only teachers', { messaging: { mode: 'teacher' } }), { room: true, teacher: true, group: false, mate: false, self: true });
  assert.deepEqual(await agrees('teachers and groups', { messaging: { mode: 'groups', learnerElements: false } }, true), { room: true, teacher: true, group: true, mate: false, self: true });
  assert.deepEqual(await agrees('messages off', { messaging: { mode: 'off' } }), { room: false, teacher: false, group: false, mate: false, self: true });
  // ---- each new choice
  await agrees('class chat off', { messaging: { chat: false } });
  // Our server has taken the learners out of it (functions/messaging/class-chat.js): they can't find, open or read it.
  await server((db) => updateDoc(doc(db, 'chats/room'), { off: true, members: ['ana', 'ben'] }));
  await is(false, () => getDoc(doc(as('u-mia'), 'chats/room')), 'the class chat, turned off'); await is(false, () => getDocs(collection(as('u-mia'), 'chats/room/msgs')), 'its messages'); await is(true, () => getDocs(collection(as('ana'), 'chats/room/msgs')), 'its messages, for the teacher');
  assert.deepEqual((await getDocs(query(collection(as('u-mia'), 'chats'), where('members', 'array-contains', 'mia')))).docs.map((x) => x.id).sort(), ['group', 'mate', 'self', 'teacher'], 'the learner’s list of chats');
  // ---- what a class for under 13s starts with
  const young = startFor('under13'); await agrees('under 13', { messaging: young.messaging }, true);
  await agrees('only teachers write in the class chat', { messaging: { write: 'teachers' } });
  for (const a of [{ ages: 'under13' }, { ages: 'teens' }, { learningProfile: { ageGroup: 'Young learners' } }]) { await agrees(`calls where nobody chose, ${JSON.stringify(a)}`, { ages: a }); await agrees('and where the teacher did', { ages: a, messaging: { calls: 'free' } }); await agrees('and where the school did too', { ages: a, messaging: { mode: 'free', calls: 'free' }, policy: { messages: { who: 'free', calls: 'free' } } }); }
  for (const messaging of [{ chat: false, calls: 'free' }, { mode: 'teacher', calls: 'free' }, { mode: 'groups', calls: 'free' }]) await agrees(`calls to people they can write to, ${JSON.stringify(messaging)}`, { messaging });
  await agrees('class chats off in the school', { messaging: { calls: 'free' }, policy: { messages: { chats: false } } });
  await agrees('nobody calls', { messaging: { calls: 'off' } }); await agrees('calls to teachers', { messaging: { calls: 'teachers' } });
  for (const k of ['pictures', 'gifs', 'voice', 'questions', 'files', 'links']) await agrees('without ' + k, { messaging: { no: [k], learnerElements: true } }, true);
  await agrees('everything', { messaging: { no: [], learnerElements: true } }, true);
  assert.equal((await agrees('inside the times', { messaging: { hours: OPEN } })).teacher, true);
  assert.deepEqual(await agrees('outside the times', { messaging: { hours: SHUT } }), { room: false, teacher: false, group: false, mate: false, self: true });
  await agrees('times with no clock for this year', { messaging: { hours: { ...SHUT, y: {} } } });
  // ---- an online lesson
  assert.equal((await agrees('lesson, everybody', { messaging: { write: 'teachers', hours: SHUT }, live: { chat: 'all' } })).room, true);
  await agrees('lesson, only teachers', { live: { chat: 'teachers' } }); await agrees('lesson, off', { live: { chat: 'off' } });
  await agrees('a lesson that ended', { live: { chat: 'teachers', teaching: false } });
  await agrees('a lesson left open yesterday', { messaging: { write: 'teachers' }, live: { chat: 'all', updatedAt: Timestamp.fromMillis(Date.now() - 86400_000) } });
  await agrees('a lesson in the classroom', { messaging: { write: 'teachers' }, live: {} });
  // ---- an organisation's limits
  await agrees('school, no limits', { policy: {} }, true);
  await agrees('school, messages off', { policy: { messages: { on: false } } }); await agrees('school, no class chats', { policy: { messages: { chats: false } } });
  for (const who of ['teacher', 'groups', 'free']) for (const mode of ['teacher', 'groups', 'free']) await agrees(`school ${who}, class ${mode}`, { messaging: { mode }, policy: { messages: { who } } });
  for (const calls of ['off', 'teachers', 'free']) await agrees(`school calls ${calls}`, { messaging: { calls: 'free' }, policy: { messages: { calls } } });
  await agrees('school, no links or files', { messaging: { no: [] }, policy: { messages: { no: ['links', 'files'] } } }, true);
  await agrees('school, no voice notes', { messaging: { no: [] }, policy: { voiceNotes: false } }, true);
  await agrees('school, outside the times', { messaging: { hours: OPEN }, policy: { messages: { hours: SHUT } } });
  // Everything at once, the most the rules ever have to work out for one message.
  await agrees('everything saved', { messaging: { mode: 'free', was: 'free', chat: true, write: 'all', lesson: 'all', calls: 'free', no: ['gifs'], learnerElements: true, hours: OPEN }, policy: { voiceNotes: true, messages: { on: true, chats: true, who: 'free', calls: 'free', no: ['gifs'], hours: OPEN } }, live: { chat: 'all' } }, true);
  // Changing a message too, with the copy of what it said, a list of words we don't allow and a stop that has ended.
  await server(async (db) => { await setDoc(doc(db, 'filters/words'), { pattern: '(?s).*\\b(zorblat)\\b.*' }); await setDoc(doc(db, 'writingStops/mia'), { until: 1 }); });
  for (const [id, how] of [['room', BODY.words], ['teacher', BODY.questions], ['after', 0], ['room', BODY.questions], ['group', BODY.questions]]) {
    if (!how) { await server((db) => deleteDoc(doc(db, 'classes/c1/live/state'))); continue; } // the lesson ends, and the times count again
    const f = as('u-mia'), mid = await send('u-mia', 'mia', id, how); await is(true, () => changeKept(doc(f, `chats/${id}/msgs/${mid}`), { ...how, key: {}, share: null, has: kindsIn({ blocks: 0, ...how }), edited: 1 }, (b) => b.update(doc(f, 'chats/' + id), { searchRev: increment(1) })), 'changing a message, everything saved'); }
  await server(async (db) => { await deleteDoc(doc(db, 'filters/words')); await deleteDoc(doc(db, 'writingStops/mia')); });

  // ---- teachers always write, and never lose a chat to these settings
  await set({ messaging: { mode: 'off', chat: false, write: 'teachers', no: Object.keys(BODY), hours: SHUT }, policy: { messages: { on: false } } });
  await is(true, () => send('ana', 'ana', 'room', BODY.links), 'the teacher in the class chat'); await is(true, () => send('ben', 'ben', 'room'), 'a co-teacher in the class chat');

  // ---- what a page can't say
  await set({ messaging: { no: ['pictures', 'links', 'files'] } });
  await is(false, () => send('u-mia', 'mia', 'teacher', word('WWW.example.com'), { has: [] }), 'a link that isn’t mentioned');
  await is(false, () => send('u-mia', 'mia', 'teacher', BODY.files, { has: [] }), 'a file that isn’t mentioned');
  await is(false, () => send('u-mia', 'mia', 'teacher', BODY.words, { role: 'teacher' }), 'a learner as a teacher');
  await is(false, () => send('u-leo', 'leo', 'teacher'), 'somebody else’s chat'); await is(false, () => send('u-zoe', 'zoe', 'room'), 'another class’s chat');
  const mid = await send('u-mia', 'mia', 'teacher'), mine = doc(as('u-mia'), 'chats/teacher/msgs/' + mid);
  await is(false, () => changeKept(mine, { ...word('https://example.com'), has: ['links'], edited: 1 }), 'a link in an edited message'); await is(true, () => changeKept(mine, { ...word('Hello again'), has: [], edited: 1 }), 'new words');
  await set({ messaging: { mode: 'off' } });
  await is(false, () => changeKept(mine, { ...word('Later'), has: [] }), 'editing with messages off'); await is(true, () => changeKept(mine, { deleted: true, content: null, text: '' }), 'taking a message back');
  // ---- files: documents, small, whole
  await set({ messaging: { no: [] } });
  for (const bad of [{ name: 'run.exe' }, { name: 'page.html' }, { name: 'work.pdf.js' }, { size: 6 * 1024 * 1024 }, { parts: 20 }, { url: 'x' }]) await is(false, () => send('u-mia', 'mia', 'teacher', { ...BODY.files, att: { ...BODY.files.att, ...bad } }), 'a file with ' + JSON.stringify(bad));

  // ---- the class chat follows the class: nobody makes, leaves, joins or removes it from a page
  const room = (u) => doc(as(u), 'chats/room');
  await is(false, () => updateDoc(room('u-mia'), { members: arrayRemove('mia') }), 'a learner leaving'); await is(false, () => updateDoc(room('ben'), { members: arrayRemove('ben') }), 'a teacher leaving');
  await is(false, () => updateDoc(room('ana'), { members: arrayRemove('mia') }), 'taking a learner out'); await is(false, () => deleteDoc(room('ana')), 'deleting'); await is(false, () => updateDoc(room('ana'), { createdBy: 'ana' }), 'taking the chat over');
  for (const u of ['ana', 'u-mia']) await is(false, () => setDoc(doc(as(u), 'chats/new-' + u), { ...CHATS.room, at: 1 }), 'making a class chat from a page');
  await is(false, () => updateDoc(room('ana'), { title: 'The B1 crowd' }), 'a teacher’s own name for it'); await is(false, () => updateDoc(room('u-mia'), { title: 'x' }), 'a learner’s name for it');
  await is(false, () => getDoc(room('u-zoe')), 'reading another class’s chat');
  // ---- starting a chat
  const start = (id, other) => setDoc(doc(as('u-mia'), 'chats/' + id), { ...chat('mia', 'dm', 'mia', other), at: 1 });
  for (const [what, next, teacher, mate] of [['nothing saved', {}, true, true], ['only teachers', { messaging: { mode: 'teacher' } }, true, false], ['the school’s limit', { policy: { messages: { who: 'teacher' } } }, true, false], ['the school off', { policy: { messages: { on: false } } }, false, false]]) {
    await set(next); await is(teacher, () => start('t' + ++n, 'ana'), `${what}: a chat with a teacher`); await is(mate, () => start('l' + ++n, 'leo'), `${what}: a chat with a classmate`);
  }

  // ---- a past class: everybody still reads its chats, nobody writes, calls, reacts or starts one; restored, all as before
  for (const why of ['archived', 'deleted']) {
    await set({}); const mid = await send('ana', 'ana', 'teacher', BODY.questions), own = await send('u-mia', 'mia', 'teacher'); await server(async (db) => { await updateDoc(doc(db, 'classes/c1'), { status: why }); });
    await is(false, () => start('s' + ++n, 'ana'), `${why}: a learner starting a chat`); await is(false, () => setDoc(doc(as('ana'), 'chats/s' + ++n), { ...chat('ana', 'dm', 'ana', 'mia'), at: 1 }), `${why}: a teacher starting a chat with a learner`);
    await is(false, () => send('u-mia', 'mia', 'teacher'), `${why}: a learner writing before our server closed the chat`);
    await server(async (db) => { for (const id of ['room', 'teacher', 'group', 'mate']) await updateDoc(doc(db, 'chats/' + id), { shut: { why, name: 'B1' } }); });
    for (const id of ['room', 'teacher', 'group']) {
      const at = (u) => doc(as(u), 'chats/' + id);
      await is(false, () => send('ana', 'ana', id), `${why}: the teacher in ${id}`); await is(false, () => send('u-mia', 'mia', id), `${why}: a learner in ${id}`); await is(false, () => updateDoc(at('ana'), { call: { by: 'ana', name: 'Ana', kind: 'audio', at: Date.now(), room: 'r' } }), `${why}: a call in ${id}`);
      await is(true, () => getDoc(at('u-mia')), `${why}: reading ${id}`); await is(false, () => updateDoc(at('ana'), { shut: null }), `${why}: opening ${id} from a page`); await is(false, () => deleteDoc(at('ana')), `${why}: deleting ${id} from a page`); await is(false, () => updateDoc(at('ana'), { 'seen.ana': Date.now() }), `${why}: marking ${id}`);
      await is(true, () => updateDoc(at('u-mia'), { 'hidden.mia': Date.now() }), `${why}: a learner taking ${id} out of their own list`); await is(false, () => updateDoc(at('u-mia'), { 'hidden.ana': Date.now() }), `${why}: out of the teacher’s list`);
    }
    const msg = (u, m) => doc(as(u), 'chats/teacher/msgs/' + m);
    await is(true, () => getDoc(msg('u-mia', mid)), `${why}: reading a message`); await is(false, () => updateDoc(msg('u-mia', mid), { reactions: { ok: ['mia'] } }), `${why}: a reaction`); await is(false, () => updateDoc(msg('ana', mid), { ...word('New'), edited: 1 }), `${why}: an edit`); await is(false, () => deleteDoc(msg('u-mia', own)), `${why}: deleting a message`);
    await is(false, () => setDoc(doc(as('u-mia'), `chats/teacher/msgs/${mid}/answers/mia`), { by: 'mia' }), `${why}: an answer`); await is(false, () => setDoc(doc(as('ana'), 'chats/teacher/media/z'), { kind: 'audio' }), `${why}: a voice note’s sound`);
    await is(true, () => send('u-mia', 'mia', 'self'), `${why}: notes to self`);
  }
  await set({}); await is(true, () => send('ana', 'ana', 'teacher'), 'restored: the teacher'); await is(true, () => send('u-mia', 'mia', 'room'), 'restored: a learner'); await is(false, () => updateDoc(doc(as('ana'), 'chats/teacher'), { shut: { why: 'archived', name: '' } }), 'closing a chat from a page');
  // ---- the class chat is off: its teachers read it, and nobody adds to it.
  await set({}); await server(async (db) => updateDoc(doc(db, 'chats/room'), { off: true })); await is(false, () => send('ana', 'ana', 'room'), 'off: a teacher'); await is(true, () => getDoc(doc(as('ana'), 'chats/room')), 'off: reading'); await is(false, () => updateDoc(doc(as('ana'), 'chats/room'), { off: null }), 'off: turning it on from a page');
  await server(async (db) => updateDoc(doc(db, 'chats/room'), { off: deleteField() })); await is(true, () => send('ana', 'ana', 'room'), 'on again');
  // ---- a teacher who no longer teaches the class isn't in its chats: nothing in them is theirs to read or to delete
  await set({}); const said = await send('ana', 'ana', 'teacher'); await server(async (db) => { await updateDoc(doc(db, 'chats/teacher'), { members: ['mia'], was: ['ana'], shut: { why: 'left', name: 'B1', who: 'Ana' } }); await setDoc(doc(db, 'chats/teacher/media/v1'), {}); await setDoc(doc(db, 'chats/teacher/voice/' + said), { w: ['hi'] }); });
  for (const at of ['', '/msgs/' + said, '/media/v1', '/voice/' + said]) { await is(false, () => getDoc(doc(as('ana'), 'chats/teacher' + at)), 'a teacher who left reading ' + (at || 'the chat')); await is(true, () => getDoc(doc(as('u-mia'), 'chats/teacher' + at)), 'the learner still reading ' + (at || 'the chat')); }
  await is(false, () => deleteDoc(doc(as('ana'), 'chats/teacher')), 'a teacher who left deleting'); await is(false, () => deleteDoc(doc(as('ana'), 'chats/teacher/msgs/' + said)), 'a teacher who left deleting a message'); await is(false, () => updateDoc(doc(as('ana'), 'chats/teacher'), { members: ['mia', 'ana'] }), 'a teacher who left coming back from a page');

  // ---- discussion
  const topic = (uid, by, more = {}) => ({ title: 'Films', body: 'My favourite film', tag: '', by: uid, name: names[by], learnerId: role(by) === 'learner' ? by : null, teacher: role(by) === 'teacher', at: Timestamp.now(), lastAt: Timestamp.now(), replyCount: 0, approved: true, hidden: false, pinned: false, locked: false, ...more });
  const post = (uid, by, more = {}) => { const { title: _t, tag: _g, pinned: _p, locked: _l, replyCount: _r, lastAt: _a, ...p } = topic(uid, by, more); return p; };
  // ---- a large class: sending, reading and answering in a chat of 200 stay inside what one rule may work through
  const many = Array.from({ length: 200 }, (_, i) => 'l' + i), big = { ...CHATS.room, members: [...CHATS.room.members, ...many], names: { ...CHATS.room.names, ...Object.fromEntries(many.map((k) => [k, 'Learner'])) }, roles: { ...CHATS.room.roles, ...Object.fromEntries(many.map((k) => [k, 'learner'])) }, seen: Object.fromEntries(many.map((k) => [k, 1])) };
  await server(async (db) => { await setDoc(doc(db, 'classes/c1'), { name: 'B1', teacherId: 'ana' }); await setDoc(doc(db, 'chats/room'), big); });
  for (const [uid, by] of [['u-mia', 'mia'], ['ana', 'ana']]) { await is(true, () => send(uid, by, 'room'), `${by} writing to a class of 200`); await is(true, () => updateDoc(room(uid), { [`seen.${by}`]: Date.now() }), `${by} reading in a class of 200`); }

  // ---- how old the learners are: the class's teachers say so, and only as one of the three
  await server(async (db) => { await setDoc(doc(db, 'classes/c9'), { name: 'B1', teacherId: 'ana', classCode: 'AAA-222', status: 'active' }); await setDoc(doc(db, 'classes/c9/members/u-mia'), { learnerId: 'mia' }); });
  const ages = (u, v, id = 'classes/c9') => updateDoc(doc(as(u), id), { ages: v });
  await is(true, () => ages('ana', 'under13'), 'the teacher saying the ages'); await is(false, () => ages('ana', '9'), 'another answer'); await is(false, () => ages('u-mia', 'adults'), 'a learner changing the ages');
  await is(true, () => updateDoc(doc(as('ana'), 'classes/c9'), { name: 'B2' }), 'a class with ages changing its name');
  const threads = (u) => collection(as(u), 'classes/c1/threads');
  async function talk(what, discussion, org = null) {
    await server(async (db) => {
      await setDoc(doc(db, 'classes/c1'), { name: 'B1', teacherId: 'ana', ...(org ? { org: 'school' } : {}), ...(discussion ? { discussion } : {}) }); await setDoc(doc(db, 'orgs/school'), { name: 'School', policy: org ?? {} });
      await setDoc(doc(db, 'classes/c1/threads/by-ana'), topic('ana', 'ana')); await setDoc(doc(db, 'classes/c1/threads/by-leo'), topic('u-leo', 'leo')); await setDoc(doc(db, 'classes/c1/threads/by-mia'), topic('u-mia', 'mia'));
    });
    const r = discussionRules({ discussion }, org), now = r.hours.every((h) => h !== SHUT), ok = { approved: !r.approval };
    await is(r.on, () => getDoc(doc(threads('u-mia'), 'by-ana')), what + ': reading');
    await is(r.on && now && r.starts, () => addDoc(threads('u-mia'), topic('u-mia', 'mia', ok)), what + ': starting');
    for (const [t, can] of [['by-ana', true], ['by-mia', true], ['by-leo', r.replies]]) await is(r.on && now && can, () => addDoc(collection(threads('u-mia'), t, 'posts'), post('u-mia', 'mia', ok)), `${what}: a reply ${t}`);
    for (const [k, body] of [['links', 'Look: https://example.com'], ['pictures', 'https://example.com/a.PNG?x=1']]) await is(r.on && now && !r.no.includes(k), () => addDoc(collection(threads('u-mia'), 'by-ana', 'posts'), post('u-mia', 'mia', { body, ...ok })), `${what}: ${k} in a reply`);
    await is(true, () => addDoc(threads('ana'), topic('ana', 'ana', { body: 'https://example.com' })), what + ': the teacher');
  }
  await talk('discussion, nothing saved'); await talk('discussion off', { on: false }); await talk('the school’s discussions off', { on: true }, { discussions: { on: false } }); await talk('a school without limits', undefined, {});
  await talk('learners only reply', { learnersStart: false }); await talk('posts wait', { approval: true }); await talk('no replies to each other', { replies: false });
  await talk('no links', { no: ['links'] }); await talk('no pictures', { no: ['pictures'] }); await talk('neither', { no: ['links', 'pictures'] });
  await talk('discussion, inside the times', { hours: OPEN }); await talk('discussion, outside the times', { hours: SHUT });

  // ---- a class that has ended: the board is there to read, and nobody in it writes any more
  await server(async (db) => { await updateDoc(doc(db, 'classes/c1'), { status: 'archived' }); });
  await is(true, () => getDoc(doc(threads('u-mia'), 'by-ana')), 'an ended class: reading'); await is(false, () => addDoc(threads('u-mia'), topic('u-mia', 'mia')), 'an ended class: starting'); await is(false, () => addDoc(collection(threads('u-mia'), 'by-ana', 'posts'), post('u-mia', 'mia')), 'an ended class: a reply');
  await server(async (db) => { await updateDoc(doc(db, 'classes/c1'), { status: 'active' }); });

  // ---- a learner's languages: their own to change, and nothing else about them
  await server(async (db) => { for (const k of ['mia', 'leo']) await setDoc(doc(db, 'classes/c1/learners', k), { displayName: names[k], authUid: 'u-' + k, langs: ['Turkish'] }); });
  const langs = (u, k, v) => updateDoc(doc(as(u), 'classes/c1/learners', k), v);
  await is(true, () => langs('u-mia', 'mia', { langs: ['Turkish', 'Cantonese'] }), 'my languages'); await is(true, () => langs('ana', 'mia', { langs: [] }), 'the teacher changing them');
  await is(false, () => langs('u-mia', 'leo', { langs: [] }), 'a classmate’s languages'); await is(false, () => langs('u-mia', 'mia', { langs: ['Turkish'], displayName: 'Other' }), 'a name with them'); await is(false, () => langs('u-mia', 'mia', { langs: Array(13).fill('x') }), 'too many');

  // ---- the line learners read about the organisation: its admins write it, and nothing private is in it
  await set({ policy: {} });
  const shown = (u) => doc(as(u), 'orgs/school/shown/messages');
  await is(true, () => setDoc(shown('ana'), { name: 'School', voiceNotes: true, messages: { who: 'teacher' }, discussions: { on: true } }), 'an admin'); await is(true, () => getDoc(shown('u-mia')), 'a learner reading');
  await is(false, () => setDoc(shown('u-mia'), { voiceNotes: true }), 'a learner writing'); await is(false, () => setDoc(shown('ana'), { voiceNotes: true, limits: {} }), 'something else in it');
  console.log(`class rules: the rules and the app agree in ${tries} tries, and discussions, files, starting a chat and the class chat’s people are as chosen`);
} finally { await env.cleanup(); }
