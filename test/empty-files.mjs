// A new file left with nothing in it goes, and one with anything at all in it stays. Journeys of test/smoke.mjs.
import assert from 'node:assert/strict';
import * as Y from 'yjs';
import { phone, until } from './phone-files.mjs';

const idOf = (p) => new URL(p.url()).pathname.split('/')[2];
const read = (p, id) => p.evaluate((id) => JSON.parse(localStorage.mockfs)[`sharedDocs/${id}`], id);
const atHome = async (p) => { await p.locator('.hm-hello').waitFor(); await p.waitForTimeout(200); };
/** Makes one from Home and waits for its page. */
async function make(p, name) {
  await atHome(p); const was = p.url(), button = p.getByRole('button', { name: 'Make', exact: true });
  await button.click(); await p.getByRole('menuitem', { name, exact: true }).click();
  // A minigame's game is chosen on the Minigames page, by its picture.
  if (name === 'Minigame') { await p.waitForURL(/\/minigames$/); await p.getByRole('button', { name: 'New minigame' }).click(); await p.getByRole('menuitem', { name: 'Word bridge', exact: true }).click(); }
  await p.waitForURL((u) => u.href !== was && /\/doc\//.test(u.pathname)); await p.locator('.dp-main > *').last().waitFor(); await p.waitForTimeout(900);
  return idOf(p);
}
const goes = async (p, id, what) => { await until(p, `${what} stayed: ${JSON.stringify(await read(p, id))}`, async () => (await read(p, id)).tidied === true, 9000); };
const stays = async (p, id, what) => { await p.waitForTimeout(1900); const d = await read(p, id); assert.ok(d && !d.tidied && !d.deletedAt, `${what} went`); return d; };
/** Back on Home: a minigame is two steps from there. */
const leave = async (p) => { await p.goBack(); if (new URL(p.url()).pathname === '/minigames') { await p.getByRole('button', { name: 'New minigame' }).waitFor(); await p.goBack(); } await atHome(p); };
const KINDS = ['Online lesson', 'Face-to-face, with devices', 'Face-to-face, with printouts', 'Collab document', 'Survey', 'Flashcards', 'Minigame', 'Writing task', 'AI conversation', 'Pronunciation practice', 'Reading Journal'];
const names = (p, sel) => p.locator(sel).allInnerTexts();
/** Files the teacher had before. */
const before = (p) => p.evaluate(async () => {
  const m = await import('/src/lib/sharedDocs.ts'), me = { uid: 'teacher1', name: 'Arda' };
  return [await m.newSharedDoc(me, 'doc'), await m.newSharedDoc(me, 'flash'), await m.newSharedDoc(me, 'doc', 'Speaking club plan')];
});

async function everyKind(s, BASE) {
  const { p } = s, old = await before(p), was = await p.evaluate((ids) => ids.map((id) => JSON.parse(localStorage.mockfs)[`sharedDocs/${id}`]), old);
  await p.goto(`${BASE}/`); await atHome(p);
  for (const k of KINDS) { const id = await make(p, k); if (k === 'Collab document') await p.waitForTimeout(2500); await leave(p); await goes(p, id, k); }
  // Nothing is said about it, and it is in no list: not on Home, in My Files or in the recycle bin.
  assert.equal(await p.locator('.toast, .undo-toast').filter({ visible: true }).count(), 0, 'a message about it');
  assert.ok((await names(p, '.hm-sheet li b')).includes('Speaking club plan'));
  assert.ok(!(await names(p, '.hm-sheet li b')).some((t) => /^(Untitled|Reading Journal)/.test(t)), 'Home offers an empty file');
  await p.goto(`${BASE}/my-files?show=bin`); await p.getByRole('heading', { name: 'Recently deleted' }).first().waitFor(); await p.waitForTimeout(800);
  assert.equal(await p.getByText(/^Untitled/).count(), 0, 'it is in the recycle bin');
  // A game from its own start page opens with sample words, which aren't the teacher's. What is made from a template has words, and stays.
  await p.goto(`${BASE}/minigames`); await p.getByRole('button', { name: 'New minigame' }).click(); await p.getByRole('menuitem', { name: 'Word bridge', exact: true }).click(); await p.waitForURL(/\/doc\//); await p.waitForTimeout(1500);
  const game = idOf(p); assert.ok((await read(p, game)).mini.sample); await p.goBack(); await p.waitForURL(/\/minigames/); await goes(p, game, 'a game with only its samples');
  await p.goto(`${BASE}/surveys`); await p.locator('.mk-cards li').nth(1).getByRole('button').first().click(); await p.waitForURL(/\/doc\//); await p.waitForTimeout(1500);
  const ready = idOf(p); await p.goBack(); await p.waitForURL(/\/surveys/); await stays(p, ready, 'a survey made from a template');
  // What was there already is exactly as it was, and in My Files: opened and left, it stays too.
  await p.goto(`${BASE}/my-files?show=files`); await p.getByText('Untitled document', { exact: true }).first().waitFor();
  await p.goto(`${BASE}/`); await atHome(p); await p.evaluate((to) => { history.pushState({}, '', to); dispatchEvent(new PopStateEvent('popstate', { state: {} })); }, `/doc/${old[1]}`);
  await p.locator('.dp-main > *').last().waitFor(); await p.waitForTimeout(900); await leave(p);
  for (const id of old) await stays(p, id, 'an older file');
  const now = await p.evaluate((ids) => ids.map((id) => JSON.parse(localStorage.mockfs)[`sharedDocs/${id}`]), old);
  assert.deepEqual([now[0], now[2]], [was[0], was[2]], 'an older file changed');
}

async function somethingInIt(s, BASE) {
  const { p } = s; await p.goto(`${BASE}/`); await atHome(p);
  const kept = async (k, what, act, check = () => {}) => { const id = await make(p, k); await act(id); await leave(p); await check(await stays(p, id, `${k}: ${what}`), id); return id; };
  const store = (path) => p.evaluate((path) => Object.entries(JSON.parse(localStorage.mockfs)).filter(([k]) => k.startsWith(path)).map(([, v]) => v), path);
  // One letter, and away at once.
  const doc = await kept('Collab document', 'one letter', async () => { await p.locator('.cd-host .ProseMirror').click(); await p.keyboard.type('a'); });
  await p.goForward(); await p.locator('.cd-host .ProseMirror', { hasText: /^a$/ }).waitFor(); await leave(p); await stays(p, doc, 'a document opened again');
  await kept('Writing task', 'one letter', async () => { await p.getByPlaceholder('Write the task here.').click(); await p.keyboard.type('a'); }, (d) => assert.equal(d.tool?.write.prompt, 'a'));
  await kept('AI conversation', 'one letter', async () => { await p.getByLabel('The situation').click(); await p.keyboard.type('a'); }, (d) => assert.equal(d.tool?.talk.scenario, 'a'));
  await kept('Flashcards', 'one letter', async () => { await p.getByLabel('Type a word').click(); await p.keyboard.type('a'); }, async (_, id) => assert.match(JSON.stringify(await store(`sharedDocs/${id}/cards/`)), /a/));
  await kept('Survey', 'one letter', async () => { await p.locator('.svc textarea, .svc [contenteditable="true"]').last().click(); await p.keyboard.type('a'); });
  // A name, and nothing else. It is on Home too: it was given one.
  await kept('Collab document', 'a name', async () => { const t = p.getByRole('textbox', { name: 'Title' }); await t.click(); await t.fill('Warm-ups'); }, async (d) => { await until(p, 'the name', async () => (await names(p, '.hm-sheet li b')).includes('Warm-ups')); });
  // Put in by the program rather than typed: a task, a card, a comment, a setting, a picture; given to a class or a person.
  const put = (id, how) => p.evaluate(([id, how]) => { const fs = JSON.parse(localStorage.mockfs); new Function('fs', 'at', 'id', how)(fs, `sharedDocs/${id}`, id); localStorage.mockfs = JSON.stringify(fs); dispatchEvent(new StorageEvent('storage', { key: 'mockfs' })); }, [id, how]);
  for (const [k, what, how] of [
    ['Online lesson', 'a task', "fs[at + '/tasks/t'] = { title: 'Warm-up', order: 1, kind: 'task' };"], ['Online lesson', 'its look', "fs[at].lessonStyle = 'exam';"], ['Online lesson', 'a plan', "fs[at + '/private/plan'] = { aim: 'Talk' };"],
    ['Flashcards', 'a card', "fs[at + '/cards/c'] = { f: {}, order: 1 };"], ['Writing task', 'a comment', "fs[at + '/comments/c'] = { by: 'teacher1', text: 'Later' };"], ['Survey', 'a picture', "fs[at + '/media/m'] = { type: 'image/png' };"],
    ['Reading Journal', 'a source', "fs[at + '/sources/r'] = { type: 'book', authors: [], year: '', title: 'Mindset', order: 1 };"], ['Minigame', 'a class', "fs[at].used = { t: { classId: 'x' } };"], ['Collab document', 'a class', "fs[at].classes = { x: { role: 'edit', name: 'B1' } };"],
    ['Collab document', 'a colleague', "fs[at].members = { bea: { role: 'view', name: 'Bea', kind: 'teacher' } }; fs[at].memberIds = ['bea'];"], ['Collab document', 'a link', "fs[at].link = { mode: 'org', token: 'x' };"],
  ]) await kept(k, what, (id) => put(id, how));
  // A page setting of a document, and a comment beside the text.
  const setting = new Y.Doc(); setting.getMap('layout').set('pageColour', '#eee'); const sent = Buffer.from(Y.encodeStateAsUpdate(setting)).toString('base64');
  await kept('Collab document', 'a page setting', (id) => p.evaluate(async ([id, u]) => { const { collabRef } = await import('/src/collab/place.ts'), { push } = await import('/test/mock/database.ts'); push(collabRef(JSON.parse(localStorage.mockfs)[`sharedDocs/${id}`].docKey, 'u'), { u, by: 'teacher1', at: 1 }); }, [id, sent]));
  await kept('Collab document', 'a comment beside the text', (id) => p.evaluate(async (id) => { const { collabRef } = await import('/src/collab/place.ts'), { set } = await import('/test/mock/database.ts'); await set(collabRef(JSON.parse(localStorage.mockfs)[`sharedDocs/${id}`].docKey, 'c/x'), { text: 'Later', by: 'teacher1' }); }, id));
}

async function backAndForward(s, BASE) {
  const { p } = s; await p.goto(`${BASE}/`); await atHome(p);
  const id = await make(p, 'Collab document'); await leave(p); await goes(p, id, 'the document');
  // Forward opens it as it was, ready to write in; it is a file again, and what is written stays.
  await p.goForward(); const text = p.locator('.cd-host .ProseMirror'); await text.waitFor();
  assert.equal(await p.getByText(/in the bin|can’t open|deleted/).count(), 0, 'Forward says that it has gone');
  await until(p, 'it isn’t a file again', async () => { const d = await read(p, id); return !d.tidied && !d.deletedAt; });
  await leave(p); await goes(p, id, 'the document, empty again');
  await p.goForward(); await text.click(); await p.keyboard.type('b'); await leave(p); await stays(p, id, 'the document written in');
  // At once, before it has gone: to another app and back again.
  const two = await make(p, 'Flashcards'); await p.goBack(); await p.goForward(); await p.locator('.dp-main > *').last().waitFor(); await stays(p, two, 'a set that is open');
  // Reloaded: nothing of this visit is known any more, and it stays. Home doesn't offer it; My Files has it.
  await p.reload(); await p.locator('.dp-main > *').last().waitFor(); await p.waitForTimeout(600); await leave(p); await stays(p, two, 'a set after a reload');
  await until(p, 'the document isn’t on Home', async () => (await names(p, '.hm-sheet li b')).some((t) => /^Untitled document/.test(t)));
  assert.ok(!(await names(p, '.hm-sheet li b')).some((t) => /^Untitled flashcards/i.test(t)), 'Home offers the empty set');
  await p.goto(`${BASE}/my-files?show=files`); await p.getByText('Untitled flashcards', { exact: true }).first().waitFor();
  // Search is not writing: looked for something else from it, and gone.
  await p.goto(`${BASE}/`); const three = await make(p, 'Writing task'); await p.keyboard.press('Control+k'); await p.locator('.sp input').fill('b1'); await p.keyboard.press('Escape'); await p.locator('.sp').waitFor({ state: 'detached' });
  await leave(p); await goes(p, three, 'a task left after a search');
}

async function inDoubt(s, BASE) {
  const { p } = s; await p.goto(`${BASE}/`); await atHome(p);
  // Open in another tab as well: it stays, and what is written there is kept.
  const id = await make(p, 'Collab document'); const [other] = await Promise.all([s.ctx.waitForEvent('page'), p.evaluate((u) => void window.open(u), `${BASE}/doc/${id}`)]);
  await other.locator('.cd-host .ProseMirror').waitFor(); await p.bringToFront(); await leave(p); await stays(p, id, 'a document open in another tab');
  await other.bringToFront(); await other.locator('.cd-host .ProseMirror').click(); await other.keyboard.type('From the other tab'); await until(other, 'what was written in the other tab', async () => {
    const all = await other.evaluate((id) => { const d = JSON.parse(localStorage.mockfs)[`sharedDocs/${id}`]; return Object.values(JSON.parse(localStorage.mockrtdb).collab[d.docKey].u ?? {}).map((x) => x.u); }, id), text = new Y.Doc();
    for (const u of all) Y.applyUpdate(text, Buffer.from(u, 'base64')); return /From the other tab/.test(text.getXmlFragment('default').toString());
  }); await other.close();
  // No connection, a save that waits, a database that says no or doesn't answer.
  await p.bringToFront(); const off = await make(p, 'Collab document'); await s.ctx.setOffline(true); await p.goBack(); await p.waitForTimeout(2200); assert.ok(!(await read(p, off)).tidied, 'it went without a connection'); await s.ctx.setOffline(false); await atHome(p); await stays(p, off, 'a document left without a connection');
  for (const [what, fault] of [['the file can’t be read', { op: 'get', path: 'sharedDocs/', count: 9, code: 'unavailable' }], ['its words can’t be read', { op: 'query', path: 'sharedDocs/', count: 9, code: 'unavailable' }]]) {
    const at = await make(p, 'Online lesson'); await p.evaluate((f) => sessionStorage.setItem('mockfs-faults', JSON.stringify([f])), fault); await leave(p); await stays(p, at, what); await p.evaluate(() => sessionStorage.removeItem('mockfs-faults'));
  }
  const slow = await make(p, 'Collab document'); await p.evaluate(() => sessionStorage.setItem('mockrtdb-faults', JSON.stringify([{ path: 'collab/', count: 1, delay: 2500 }]))); await p.locator('.cd-host .ProseMirror').click(); await p.keyboard.type('c'); await leave(p); await stays(p, slow, 'a document whose save waits');
  // Written in on another device in the moment it is being looked at.
  const race = await make(p, 'Flashcards'); await p.evaluate((id) => sessionStorage.setItem('mockfs-faults', JSON.stringify([{ op: 'query', path: `sharedDocs/${id}/cards`, count: 1, hold: true }])), race); await p.goBack();
  await p.waitForFunction(() => sessionStorage.getItem('mockfs-held')); await p.goForward(); await p.locator('.dp-main > *').last().waitFor(); await p.evaluate(() => sessionStorage.removeItem('mockfs-held')); await stays(p, race, 'a set opened again while it was looked at');
}

async function onAPhone(s, BASE) {
  const p = await phone(s, 390, 844); await p.goto(`${BASE}/`); await atHome(p);
  // The phone's Back puts the writing bar away first, as Done does, and then leaves.
  const away = async () => { for (let n = 0; n < 2 && /\/doc\//.test(p.url()); n++) { await p.goBack(); await p.waitForTimeout(500); } await atHome(p); };
  const id = await make(p, 'Collab document'); await away(); await goes(p, id, 'a document on a phone');
  for (const k of ['Flashcards', 'Survey', 'Writing task']) { const at = await make(p, k); await away(); await goes(p, at, `${k} on a phone`); }
  await p.goForward(); await p.getByText('Write the task here.').or(p.getByPlaceholder('Write the task here.')).first().waitFor(); await away();
  // The back arrow in the bar, and a letter typed just before.
  const two = await make(p, 'Collab document'); await p.locator('.dp-bar').getByRole('button', { name: 'Done' }).tap(); await p.locator('.dp-bar a').first().tap(); await p.waitForURL((u) => !/\/doc\//.test(u.pathname)); await goes(p, two, 'a document left by the arrow');
  await p.goto(`${BASE}/`); const set = await make(p, 'Flashcards'); await p.getByLabel('Type a word').tap(); await p.keyboard.type('a'); await away(); await stays(p, set, 'a set with one letter on a phone');
  await p.goto(`${BASE}/`); await atHome(p); await p.waitForTimeout(1200); const list = await names(p, '.hm-sheet li b'); assert.ok(list.some((t) => /^Untitled flashcards/.test(t)) && list.filter((t) => /^Untitled/.test(t)).length === 1, `Home offers ${list}`);
  await p.context().close();
}

/** Recordings and videos are only kept when the teacher keeps them. */
async function soundAndVideo(s, BASE) {
  const { p } = s, kept = () => p.evaluate(() => Object.keys(JSON.parse(localStorage.mockfs)).filter((k) => /^(sharedDocs|users\/teacher1\/(archive|videoProjects)|users\/teacher1\/media)\//.test(k)).sort());
  const was = await kept();
  for (const at of ['/media/recording/new', '/media/video/new']) { await p.goto(`${BASE}/`); await atHome(p); await p.goto(BASE + at); await p.waitForTimeout(3500); await p.goBack(); await atHome(p); await p.waitForTimeout(700); assert.deepEqual(await kept(), was, at); }
}

async function emptyLesson(s, BASE) {
  const { p } = s, C = await p.evaluate(() => {
    const d = JSON.parse(localStorage.mockdemo), fs = JSON.parse(localStorage.mockfs), C = 'classes/' + d.classId;
    for (const k of Object.keys(fs)) if (k.startsWith('sessions/') || (k.startsWith('classes/') && k !== C && !k.startsWith(C + '/')) || k.startsWith(C + '/items/')) delete fs[k];
    Object.assign(fs[C], { name: 'B1 Evening', video: null, meeting: null }); fs[`${C}/items/new`] = { type: 'lesson', mode: 'online', title: 'Lesson 1', order: 1, topicId: null, hidden: true, locked: false, createdAt: { __ts: Date.now() } };
    localStorage.mockfs = JSON.stringify(fs); return C;
  });
  for (const [at, box] of [['/', '.hm-desk'], ['/classes', '.ch-next'], [`/class/${C.split('/')[1]}`, '.ch-next']]) {
    await p.goto(BASE + at); const el = p.locator(box).first(); await el.getByRole('link', { name: 'Write the lesson' }).waitFor(); assert.ok(!/Teach live|Print|newest/.test(await el.innerText()), `${at}: ${await el.innerText()}`);
  }
  await p.locator('.ch-next').getByRole('link', { name: 'Write the lesson' }).click(); await p.waitForURL(/\/lesson\/new/); await until(p, 'task 1', () => p.evaluate((k) => JSON.parse(localStorage.mockfs)[k].taskCount === 1, `${C}/items/new`), 40000); await p.goBack(); await p.waitForTimeout(1500);
  assert.ok(await p.evaluate((k) => JSON.parse(localStorage.mockfs)[k], `${C}/items/new`), 'an empty lesson in a class went');
  // Opened in the editor it has an empty task 1, and is still a lesson to write.
  for (const at of ['/', '/classes', `/class/${C.split('/')[1]}`]) { await p.goto(BASE + at); const el = p.locator('.hm-desk, .ch-next').first(); await el.getByRole('link', { name: 'Write the lesson' }).waitFor(); assert.ok(!/Teach live|Print|1 task/.test(await el.innerText()), at); }
  // With a task in it, hidden or not, it is a lesson to teach.
  await p.evaluate((C) => { const fs = JSON.parse(localStorage.mockfs); fs[`${C}/items/new/tasks/t`] = { title: 'Warm-up', order: 1, kind: 'task', hidden: true }; localStorage.mockfs = JSON.stringify(fs); }, C);
  for (const at of ['/', `/class/${C.split('/')[1]}`]) { await p.goto(BASE + at); await p.locator('.hm-desk, .ch-next').first().getByText('Teach live').waitFor(); await p.waitForTimeout(500); assert.equal(await p.getByText('Write the lesson').count(), 0); }
}

export const emptyFileJourneys = {
  'Empty files: every kind made and left with nothing in it goes, and the files that were there stay': everyKind,
  'Empty files: one letter, a name, a setting, a picture, a comment or a class, and it stays': somethingInIt,
  'Empty files: Back and Forward, a reload and Search': backAndForward,
  'Empty files: in another tab, without a connection or in any doubt it stays': inDoubt,
  'Empty files: on a phone': onAPhone,
  'Empty files: a recording and a video are kept only when they are saved': soundAndVideo,
  'Empty files: an empty lesson in a class is offered to write, not to teach': emptyLesson,
};
