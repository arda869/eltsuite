import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
const load = async (entry) => { const b = await build({ entryPoints: [entry], bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'silent' }); return import('data:text/javascript;base64,' + Buffer.from(b.outputFiles[0].text).toString('base64')); };
const [{ draftStore, whenKept }, { transcriptTimeline, nextSpeaker }] = await Promise.all(['src/media/draftStore.ts', 'src/lib/transcriptTimeline.ts'].map(load));

const box = () => { const m = new Map(); let puts = 0; return { m, puts: () => puts, get: async (k) => m.get(k), put: async (k, v) => { puts++; m.set(k, structuredClone(v)); }, del: async (ks) => ks.forEach((k) => m.delete(k)), keys: async () => [...m.keys()] }; };
const track = (id, name, kind = 'voice', clips = []) => ({ id, name, kind, clips, gain: 1, mute: false, solo: false, noise: 0, echo: 0 });
const clip = (id, src, b = 1) => ({ id, src, a: 0, b, at: 0, gain: 1, fx: '', fadeIn: 0, fadeOut: 0 });
const work = (srcs = ['main']) => ({ title: 'At the café', project: { gain: 1, loud: false, lines: [], tracks: [track('t', 'Speaker 1', 'voice', srcs.map((s) => clip('c' + s, s)))] }, refs: [], rate: 48000, sources: Object.fromEntries(srcs.map((s, i) => [s, Float32Array.from([0, 0.5, -0.25, (i + 1) / 10])])), names: Object.fromEntries(srcs.map((s) => [s, 'Take ' + s])) });
const who = { uid: 'anna', rec: 'new', id: 'd1' };

test('a draft comes back with its sounds, and each sound is written once', async () => {
  const b = box(), s = draftStore(b);
  await s.save(who, work());
  await s.save(who, { ...work(['main', 'rec2']), title: 'Later' });
  assert.equal(b.puts(), 4, 'two sounds and two drafts');
  const [d, ...rest] = await s.list('anna', 'new');
  assert.equal(rest.length, 0); assert.equal(d.title, 'Later');
  const open = await draftStore(b).open(d);
  assert.deepEqual(Object.keys(open.sources), ['main', 'rec2']);
  assert.ok(Math.abs(open.sources.main[1] - 0.5) < 1e-4); assert.equal(open.names.rec2, 'Take rec2');
});
test('drafts belong to one teacher and one recording', async () => {
  const s = draftStore(box());
  await s.save(who, work()); await s.save({ uid: 'anna', rec: 'm1', id: 'd2' }, work());
  assert.equal((await s.list('ben', 'new')).length, 0);
  assert.equal((await s.list('ann', 'new')).length, 0);
  assert.deepEqual((await s.list('anna', 'm1')).map((d) => d.id), ['d2']);
});
test('removing one draft leaves nothing of it and nothing else touched', async () => {
  const b = box(), s = draftStore(b);
  await s.save(who, work()); await s.save({ ...who, id: 'd10' }, work());
  await s.remove(who);
  assert.deepEqual((await s.list('anna', 'new')).map((d) => d.id), ['d10']);
  assert.equal(b.m.size, 2);
});
test('drafts go after 30 days, and one with a missing sound is not opened', async () => {
  const b = box(), s = draftStore(b), now = Date.now();
  await s.save(who, work(), now - 31 * 864e5); await s.save({ ...who, id: 'd2' }, work(), now - 29 * 864e5);
  assert.equal(await s.sweep(now), 1);
  const [d] = await s.list('anna', 'new'); assert.equal(d.id, 'd2');
  b.m.delete([...b.m.keys()].find((k) => k.startsWith('sound|')));
  assert.equal(await s.open(d), null);
});
test('a refused write is reported, and the sound is tried again next time', async () => {
  const b = box(); const put = b.put; b.put = async () => { throw new Error('QuotaExceededError'); };
  const s = draftStore(b);
  await assert.rejects(s.save(who, work()));
  assert.equal(b.m.size, 0); b.put = put;
  await s.save(who, work()); assert.equal(b.m.size, 2);
});
test('when it was kept, in words', () => {
  const now = new Date(2026, 11, 22, 9, 0).getTime();
  assert.equal(whenKept(new Date(2026, 11, 22, 8, 5).getTime(), now), 'today at 08:05');
  assert.equal(whenKept(new Date(2026, 11, 21, 18, 42).getTime(), now), 'yesterday at 18:42');
  assert.equal(whenKept(new Date(2026, 11, 4, 18, 42).getTime(), now), 'on 4 December at 18:42');
});
test('speakers carry on counting: two takes of two people are Speakers 1 to 4', () => {
  let n = 0; const id = () => 'x' + n++;
  let p = { gain: 1, loud: false, lines: [], tracks: [track('home', 'Speaker 1', 'voice', [clip('c1', 'a', 4)])] };
  const turns = [{ speaker: 'A', text: 'Hello.', start: 0, end: 2 }, { speaker: 'B', text: 'Hi.', start: 2, end: 4 }];
  const names = () => p.tracks.filter((t) => t.kind === 'voice').map((t) => t.name);
  const take = (home) => { p = transcriptTimeline(p, p.tracks.find((t) => t.id === home).clips[0].id, turns, id); };
  take('home'); assert.deepEqual(names(), ['Speaker 1', 'Speaker 2']);
  assert.equal(nextSpeaker(p.tracks), 3);
  p = { ...p, tracks: [...p.tracks, track('home2', 'Speaker 3', 'voice', [clip('c2', 'b', 4)])] };
  take('home2'); assert.deepEqual(names(), ['Speaker 1', 'Speaker 2', 'Speaker 3', 'Speaker 4']);
});
test('a voice that isn’t sent yet waits for its own session, for 30 days', async () => {
  const b = box(), s = draftStore(b), now = Date.now(), t = (id, where, at) => ({ id, uid: 'anna', where, at, name: 'My voice', blob: new Blob(['voice']), round: 2 });
  await s.keepTake(t('a', 'together:s1', now)); await s.keepTake(t('b', 'together:s2', now)); await s.keepTake(t('c', 'together:s1', now - 31 * 864e5));
  assert.deepEqual((await s.takes('anna', 'together:s1')).map((x) => x.id), ['c', 'a']);
  assert.equal(await (await s.takes('anna', 'together:s1'))[1].blob.text(), 'voice');
  assert.equal((await s.takes('ben', 'together:s1')).length, 0);
  assert.equal(await s.sweep(now), 2, 'still something to look after');
  assert.deepEqual((await s.takes('anna', 'together:s1')).map((x) => x.id), ['a']);
  await s.dropTake(t('a', 'together:s1', now)); assert.equal((await s.takes('anna', 'together:s1')).length, 0);
});
test('a recording on its way up keeps where it goes, with every sound', async () => {
  const b = box(), s = draftStore(b), going = { classId: 'c1', folder: '', archiveId: 'a1', way: 'natural', make: { kind: 'listening', id: 'k1' } }, d = { uid: 'anna', rec: 'going', id: 'm1' };
  await s.save(d, { ...work(), going }); await s.save(who, work());
  const [one, ...rest] = await s.list('anna', 'going');
  assert.equal(rest.length, 0); assert.deepEqual(one.going, going); assert.deepEqual(Object.keys((await s.open(one)).sources), ['main']);
  await s.remove(d); assert.equal((await s.list('anna', 'going')).length, 0); assert.equal((await s.list('anna', 'new')).length, 1);
});
