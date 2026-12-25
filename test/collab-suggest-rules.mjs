// Suggestions in a Collab document, with the real database rules, the real function and a real (empty) database.
// npx firebase-tools emulators:exec --only database --project demo-phase2-security "node test/collab-suggest-rules.mjs"
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { get, ref, set, update } from 'firebase/database';
import * as Y from 'yjs';

if (!process.env.FIREBASE_DATABASE_EMULATOR_HOST) throw Error('A disposable Realtime Database emulator is required.');
process.env.GCLOUD_PROJECT ??= 'demo-phase2-security';
const { initializeApp, deleteApp } = await import('../functions/node_modules/firebase-admin/lib/esm/app/index.js');

const admin = initializeApp({ projectId: 'lesson-lit', databaseURL: 'https://lesson-lit-default-rtdb.asia-southeast1.firebasedatabase.app' });
const { saveSuggestions } = await import('../functions/collab/suggest.js');
const [host, port] = process.env.FIREBASE_DATABASE_EMULATOR_HOST.split(':');
// The function's own address for the database, so it and the pages see the same one.
const env = await initializeTestEnvironment({ projectId: 'lesson-lit-default-rtdb', database: { host, port: Number(port), rules: await readFile('database.rules.json', 'utf8') } });
await env.clearDatabase();
const as = (uid) => env.authenticatedContext(uid).database(), b64 = (u) => Buffer.from(u).toString('base64');
const ask = async (uid, data) => (await saveSuggestions.run({ auth: uid ? { uid, token: {} } : undefined, data })).status;

try {
  const start = new Y.Doc(); start.clientID = 1;
  start.transact(() => { const p = new Y.XmlElement('paragraph'), t = new Y.XmlText(); t.insert(0, 'The cat sat.'); p.insert(0, [t]); start.getXmlFragment('default').insert(0, [p]); start.getMap('layout').set('pt', 11); });
  await env.withSecurityRulesDisabled(async (c) => {
    await set(ref(c.database(), 'collabAccess/doc'), { read: { owner: true, bob: true, carol: true, reader: true }, edit: { owner: true }, suggest: { bob: true, carol: true }, comment: { owner: true, bob: true, carol: true }, peer: { mate: true, friend: true }, peerSuggest: { mate: true } });
    await set(ref(c.database(), 'collab/doc/snap'), { s: b64(Y.encodeStateAsUpdate(start)), by: 'owner' });
  });
  const now = async () => { const d = new Y.Doc(), v = (await get(ref(as('owner'), 'collab/doc'))).val(); Y.applyUpdate(d, Buffer.from(v.snap.s, 'base64')); for (const r of Object.values(v.u ?? {})) Y.applyUpdate(d, Buffer.from(r.u, 'base64')); return d; };
  const text = async () => (await now()).getXmlFragment('default').get(0).get(0).toDelta();
  // Somebody's page: their own copy, and what they change in it.
  const page = async (id) => { const d = await now(); d.clientID = id; return (change) => { const out = []; const f = (u) => out.push(u); d.on('update', f); d.transact(() => change(d, d.getXmlFragment('default').get(0).get(0))); d.off('update', f); return { key: 'doc', client: id, update: b64(Y.mergeUpdates(out)) }; }; };
  const mark = (uid) => ({ 'suggestIns--AAAAAAAA': { by: uid, name: uid, color: '#a33b20' } });

  // Only editors write the shared text themselves.
  const row = (uid) => ({ u: 'AAA=', by: uid, c: 5 });
  await assertSucceeds(set(ref(as('owner'), 'collab/doc/u/a1'), { u: b64(Y.encodeStateAsUpdate(new Y.Doc())), by: 'owner', c: 1 }));
  await assertFails(set(ref(as('bob'), 'collab/doc/u/a2'), row('bob')));
  await assertFails(set(ref(as('bob'), 'collab/doc/u/a1'), null));
  await assertFails(set(ref(as('bob'), 'collab/doc/snap'), { s: 'x', by: 'bob' }));
  await assertFails(update(ref(as('bob'), 'collab/doc'), { 'u/a1': null }));
  await assertFails(set(ref(as('bob'), 'collab/doc/init'), { at: 1 }));
  await assertFails(set(ref(as('bob'), 'collab/doc/versions/v1'), { name: 'x', by: 'bob', author: 'Bob', at: 1, content: '{}', layout: '{}' }));
  await assertFails(set(ref(as('bob'), 'collab/doc/ids/9'), 'bob'));
  await assertFails(set(ref(as('owner'), 'collab/doc/ids/9'), 'owner'));
  // Reading, being here and comments are as they were.
  await assertSucceeds(get(ref(as('bob'), 'collab/doc')));
  await assertSucceeds(set(ref(as('bob'), 'collab/doc/aw/200'), { a: 'x', at: 1 }));
  await assertSucceeds(set(ref(as('bob'), 'collab/doc/who/bob'), { name: 'Bob', color: '#a33b20' }));
  await assertSucceeds(set(ref(as('bob'), 'collab/doc/c/one'), { by: 'bob', name: 'Bob', text: 'Why?', at: 1 }));

  // A suggestion is checked and saved, in the row an editor's page would write.
  const bob = await page(200), first = bob((d, t) => t.insert(3, ' black', mark('bob')));
  assert.equal(await ask('bob', first), 'ok');
  assert.deepEqual((await text()).map((x) => x.insert), ['The', ' black', ' cat sat.']);
  const rows = Object.values((await get(ref(as('owner'), 'collab/doc/u'))).val()), saved = rows.find((r) => r.c === 200);
  assert.equal(saved.by, 'bob'); assert.ok(saved.at > 1e12); assert.ok(rows.length === 2);
  assert.equal((await get(ref(as('owner'), 'collab/doc/ids/200'))).val(), 'bob');
  assert.equal(await ask('bob', first), 'ok', 'sent twice');
  assert.equal(Object.keys((await get(ref(as('owner'), 'collab/doc/u'))).val()).length, 2, 'and saved once');
  assert.equal(await ask('bob', bob((d, t) => t.format(10, 3, { 'suggestDel--AAAAAAAA': { by: 'bob', name: 'bob', color: '#a33b20' } }))), 'ok', 'the next one, from the text kept in memory');

  // Anything else isn't.
  const before = b64(Y.encodeStateAsUpdate(await now())), no = async (uid, data, why) => { assert.equal(await ask(uid, data), 'refused', why); assert.equal(b64(Y.encodeStateAsUpdate(await now())), before, why); };
  for (const [why, change] of Object.entries({ 'plain words': (d, t) => t.insert(0, 'x'), 'words gone': (d, t) => t.delete(0, 3), 'the page': (d) => d.getMap('layout').set('pt', 30), 'a tab': (d) => d.getArray('tabList').push([{ id: 'x', title: 'X' }]), 'a header': (d) => d.getXmlFragment('hf-header').insert(0, [new Y.XmlElement('paragraph')]), 'somebody else’s name': (d, t) => t.insert(0, 'x', mark('owner')) })) await no('carol', (await page(300 + why.length))(change), why);
  await no('carol', { ...(await page(200))((d, t) => t.insert(0, 'x', mark('carol'))) }, 'somebody else’s number');
  await no('carol', { ...(await page(400))((d, t) => t.insert(0, 'x', mark('carol'))), client: 200 }, 'a row under somebody else’s number');
  for (const bad of [null, {}, { key: '../x', update: 'AAA=', client: 1 }, { key: 'doc', update: '%%', client: 1 }, { key: 'doc', update: 'A'.repeat(2_000_000), client: 1 }]) await no('carol', bad, 'not a change');

  // Who may.
  const from = async (id, uid) => (await page(id))((d, t) => t.insert(0, 'x', mark(uid)));
  await no('reader', await from(501, 'reader'), 'only reads'); await no('stranger', await from(502, 'stranger'), 'isn’t here');
  await no('mate', await from(503, 'mate'), 'not shared with the group');
  await assert.rejects(ask(null, first), /Sign in first/);
  await env.withSecurityRulesDisabled((c) => set(ref(c.database(), 'collab/doc/flags/shared'), true));
  assert.equal(await ask('mate', await from(504, 'mate')), 'ok', 'a group mate, once it is shared');
  assert.equal(await ask('friend', await from(505, 'friend')), 'refused', 'a group mate who can’t suggest');
  assert.equal(await ask('owner', await from(506, 'owner')), 'ok', 'an editor’s suggestion sent this way');
  assert.equal(await ask('carol', await from(507, 'carol')), 'ok');
  await env.withSecurityRulesDisabled((c) => set(ref(c.database(), 'collabAccess/doc/suggest/carol'), null));
  assert.equal(await ask('carol', await from(508, 'carol')), 'refused', 'no longer shared with them');

  // Two at once, and an editor in between: each is checked on what is there.
  const [x, y] = [await from(600, 'bob'), await from(601, 'mate')];
  await assertSucceeds(set(ref(as('owner'), 'collab/doc/u/zz'), { u: (await page(1))((d, t) => t.insert(t.length, ' Yes.')).update, by: 'owner', c: 1 }));
  assert.deepEqual(await Promise.all([ask('bob', x), ask('mate', y)]), ['ok', 'ok']);
  assert.ok((await now()).getXmlFragment('default').toString().includes(' Yes.'));

  // A long list of changes is folded into one, with everything in it.
  const long = await page(700);
  for (let i = 0; i < 160; i++) assert.equal(await ask('bob', long((d, t) => t.insert(0, 'a', mark('bob')))), 'ok', String(i));
  await env.withSecurityRulesDisabled(async (c) => { const more = {}; for (let i = 0; i < 300; i++) more[`y${i}`] = { u: b64(Y.encodeStateAsUpdate(new Y.Doc())), by: 'owner', c: 1 }; await update(ref(c.database(), 'collab/doc/u'), more); });
  const all = b64(Y.encodeStateVector(await now()));
  assert.equal(await ask('mate', await from(701, 'mate')), 'ok');
  assert.ok(Object.keys((await get(ref(as('owner'), 'collab/doc/u'))).val() ?? {}).length < 100, 'folded');
  assert.ok(Y.decodeStateVector(Y.encodeStateVector(await now())).get(700) === Y.decodeStateVector(Buffer.from(all, 'base64')).get(700));
  assert.equal(await ask('bob', long((d, t) => t.insert(0, 'z', mark('bob')))), 'ok', 'and goes on from there');
  console.log('PASS Suggestions: only editors write the shared text, and only suggestions are saved for the rest');
} finally { await env.cleanup(); await deleteApp(admin); }
process.exit(0);
