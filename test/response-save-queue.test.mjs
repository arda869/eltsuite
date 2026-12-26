import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import ts from 'typescript';

const source = readFileSync(new URL('../src/lib/responseSaveQueue.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const { ResponseSaveQueue } = await import('data:text/javascript;base64,' + Buffer.from(compiled).toString('base64'));
globalThis.window = globalThis;
const connection = { onLine: true };
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: connection });
const storage = () => {
  const data = new Map();
  return { data, getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key) };
};
const base = taskId => ({ learnerUid: 'u', learnerId: 'l', itemId: 'lesson', taskId });

test('rapid task switching keeps independent saves and the latest same-task revision', async () => {
  const pending = [];
  const store = storage();
  const queue = new ResponseSaveQueue('class:lesson:u', (b, responses) => new Promise(resolve => pending.push({ id: b.taskId, responses, resolve })), () => {}, store);
  queue.update(base('a'), { q: 'first' });
  queue.update(base('b'), { q: 'second' });
  const a = queue.flush('a'), b = queue.flush('b');
  assert.equal(pending.length, 2);
  queue.update(base('a'), { q: 'final' });
  pending.find(p => p.id === 'b').resolve();
  pending.find(p => p.id === 'a').resolve();
  assert.equal(await b, true);
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(pending.length, 3);
  assert.deepEqual(pending[2].responses, { q: 'final' });
  pending[2].resolve();
  assert.equal(await a, true);
  assert.equal(queue.status('a'), 'saved');
  assert.equal(store.data.size, 0);
  queue.dispose();
});

test('an answer changed again at the same moment as a save still goes', async () => {
  const sent = [], going = [], store = storage();
  const queue = new ResponseSaveQueue('class:lesson:u', (b, responses) => new Promise(resolve => { sent.push(responses); going.push(resolve); }), () => {}, store, () => 1000);
  queue.update(base('a'), { q: 'first', r: 'kept' });
  const done = queue.flush('a');
  queue.update(base('a'), { q: 'final', r: 'kept' });
  going[0]();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepEqual(sent, [{ q: 'first', r: 'kept' }, { q: 'final' }]);
  going[1]();
  assert.equal(await done, true);
  queue.dispose();
});

test('failed and offline saves keep a local draft until retry succeeds', async () => {
  const store = storage();
  let fail = true;
  const saved = [];
  const queue = new ResponseSaveQueue('class:lesson:u', async (b, responses) => { if (fail) throw Error('disconnected'); saved.push([b.taskId, responses]); }, () => {}, store);
  queue.update(base('a'), { q: 'answer' });
  assert.equal(await queue.flush('a'), false);
  assert.equal(queue.status('a'), 'error');
  assert.equal(store.data.size, 1);
  connection.onLine = false;
  assert.equal(await queue.flush('a'), false);
  assert.equal(queue.status('a'), 'waiting');
  fail = false;
  connection.onLine = true;
  queue.reconnect();
  assert.equal(await queue.flush('a'), true);
  assert.deepEqual(saved, [['a', { q: 'answer' }]]);
  assert.equal(store.data.size, 0);
  queue.dispose();
});

test('reload restores an unsaved activity without losing another task', async () => {
  const store = storage();
  const first = new ResponseSaveQueue('class:lesson:u', async () => {}, () => {}, store);
  first.update(base('a'), { q: 'draft A' });
  first.update(base('b'), { q: 'draft B' });
  first.dispose();
  connection.onLine = false;
  const second = new ResponseSaveQueue('class:lesson:u', async () => {}, () => {}, store);
  assert.deepEqual(second.draft('a', base('a')), { q: 'draft A' });
  assert.deepEqual(second.draft('b', base('b')), { q: 'draft B' });
  assert.equal(second.status('a'), 'unsaved');
  second.dispose();
  connection.onLine = true;
});

test('a development effect cleanup and restart still autosaves edits', async () => {
  const saved=[];
  const queue=new ResponseSaveQueue('class:lesson:u',async (_base,responses)=>{saved.push(responses);},()=>{},storage());
  queue.activate();
  queue.dispose();
  queue.activate();
  queue.update(base('a'),{q:'after restart'});
  await new Promise(resolve=>setTimeout(resolve,700));
  assert.deepEqual(saved,[{q:'after restart'}]);
  assert.equal(queue.status('a'),'saved');
  queue.dispose();
});

test('a save that is turned down says so, and letting go keeps nothing for later', async () => {
  let deny = true;
  const disk = storage(), saved = [];
  const queue = new ResponseSaveQueue('class:exam:u', async (_base, responses) => { if (deny) throw Object.assign(new Error('no'), { code: 'permission-denied' }); saved.push(responses); }, () => {}, disk);
  queue.update(base('a'), { q: 'too late' });
  assert.equal(await queue.flushAll(), false);
  assert.equal(queue.refused(), true);
  queue.letGo();
  assert.equal(queue.refused(), false);
  assert.equal(queue.hasUnsaved('a'), false);
  assert.equal(queue.draft('a', base('a')), null, 'the late words don’t come back when the exam is opened again');
  assert.equal(await queue.flushAll(), true);
  deny = false;
  queue.update(base('a'), { q: 'next' });
  assert.equal(await queue.flush('a'), true);
  assert.deepEqual(saved, [{ q: 'next' }]);
  queue.dispose();
});

test('a save that is only held up isn’t taken for one that was turned down', async () => {
  const queue = new ResponseSaveQueue('class:exam:u', async () => { throw Object.assign(new Error('later'), { code: 'unavailable' }); }, () => {}, storage());
  queue.update(base('a'), { q: 'x' });
  assert.equal(await queue.flush('a'), false);
  assert.equal(queue.refused(), false);
  queue.dispose();
});

// Two devices: what the database holds, and one queue for each device, as saveChanged in src/lib/tasks.ts uses them.
const { newerOnly } = await import('data:text/javascript;base64,' + Buffer.from(compiled).toString('base64'));
function devices(first) {
  const there = { responses: { ...first }, at: 0 };
  let clock = 0;
  const device = (disk = storage()) => {
    const d = { away: false, gaveWay: [], disk };
    d.queue = new ResponseSaveQueue('class:exam:u', async (_base, responses, change) => {
      if (d.away) throw Object.assign(new Error('away'), { code: 'unavailable' });
      const { save, left } = newerOnly(responses, change, there.responses, there.at);
      if (Object.keys(save).length) { there.responses = { ...there.responses, ...save }; there.at = ++clock; }
      return Object.fromEntries(left.map(id => [id, there.responses[id]]));
    }, () => {}, disk, () => ++clock, (_task, mine) => d.gaveWay.push(mine));
    d.queue.seen('a', { ...there.responses });
    d.type = (id, v) => d.queue.update(base('a'), { ...(d.queue.latest('a') ?? there.responses), [id]: v }, [id]);
    return d;
  };
  return { there, device };
}

test('answers kept on a device that was away never go over newer ones from another device', async () => {
  const { there, device } = devices({ a: 'went', b: 'sees' });
  const laptop = device(), phone = device();
  laptop.away = true;
  laptop.type('c', 'eated');
  assert.equal(await laptop.queue.flush('a'), false);
  phone.type('b', 'saw'); await phone.queue.flush('a');
  phone.type('c', 'ate'); await phone.queue.flush('a');
  laptop.away = false;
  assert.equal(await laptop.queue.flush('a'), true);
  assert.deepEqual(there.responses, { a: 'went', b: 'saw', c: 'ate' });
  assert.deepEqual(laptop.gaveWay, [{ c: 'eated' }], 'and the learner is told, with their words');
  assert.equal(laptop.queue.latest('a').c, 'ate');
  laptop.queue.dispose(); phone.queue.dispose();
});

test('an answer written later on the device that was away is the one kept, and one nobody else changed always goes in', async () => {
  const { there, device } = devices({ a: 'went' });
  const laptop = device(), phone = device();
  laptop.away = true;
  phone.type('b', 'see'); await phone.queue.flush('a');
  laptop.type('b', 'saw'); laptop.type('c', 'ate');
  await laptop.queue.flush('a');
  phone.type('a', 'gone'); await phone.queue.flush('a');
  // The page is closed and opened again: the draft still knows what was changed, and when.
  laptop.queue.dispose();
  const back = device(laptop.disk);
  assert.equal(back.queue.draft('a', base('a')).c, 'ate');
  back.queue.seen('a', { ...there.responses });
  assert.equal(await back.queue.flush('a'), true);
  assert.equal(there.responses.a, 'gone', 'the phone’s later answer stays');
  assert.equal(there.responses.c, 'ate');
  assert.deepEqual(back.gaveWay, [{ b: 'saw' }], 'the phone saved after it, so the learner is told about this one');
  back.queue.dispose(); phone.queue.dispose();
});

test('while one device is typing, an answer from the other is shown and not put back', async () => {
  const { there, device } = devices({ a: 'x', b: 'saw' });
  const laptop = device(), phone = device();
  laptop.type('a', 'xx');
  phone.type('b', 'seen'); await phone.queue.flush('a');
  assert.deepEqual(laptop.queue.seen('a', { ...there.responses }), { a: 'xx', b: 'seen' });
  laptop.type('a', 'xxx');
  await laptop.queue.flush('a');
  assert.deepEqual(there.responses, { a: 'xxx', b: 'seen' });
  assert.deepEqual(laptop.gaveWay, []);
  laptop.queue.dispose(); phone.queue.dispose();
});

test('a draft from before answers had their own time still comes back, and the order of an answer’s parts is no change', async () => {
  const disk = storage(), saved = [];
  disk.setItem('ll.answerDraft:class:exam:u:a', JSON.stringify({ responses: { q: 'old draft' }, updatedAt: 5 }));
  const queue = new ResponseSaveQueue('class:exam:u', async (_b, responses, change) => { saved.push([responses, change.edits, change.held]); }, () => {}, disk);
  assert.deepEqual(queue.draft('a', base('a')), { q: 'old draft' });
  await queue.flush('a');
  assert.deepEqual(saved, [[{ q: 'old draft' }, { q: 5 }, true]]);
  assert.deepEqual(newerOnly({ q: { h: 1, b: 2 } }, { edits: { q: 1 }, known: { q: { h: 0, b: 1 } }, held: true }, { q: { b: 1, h: 0 } }, 9).left, []);
  queue.dispose();
});

test('answers a closed lesson didn’t take are known to be waiting, also after the page is opened again, until they are in', async () => {
  const disk = storage(); Object.defineProperty(disk, 'length', { get: () => disk.data.size }); disk.key = i => [...disk.data.keys()][i] ?? null;
  let open = false; const saved = [];
  const save = async (b, responses) => { if (!open) throw Object.assign(Error('closed'), { code: 'permission-denied' }); saved.push([b.taskId, responses]); };
  const queue = new ResponseSaveQueue('class:lesson:u', save, () => {}, disk);
  assert.deepEqual(queue.waiting(), []);
  queue.update(base('a'), { q: 'last words' }); assert.equal(await queue.flush('a'), false);
  assert.deepEqual(queue.waiting(), ['a']); queue.dispose();
  disk.setItem('ll.answerDraft:class:other:u:z', JSON.stringify({ responses: { q: 'x' }, updatedAt: 1 }));
  const again = new ResponseSaveQueue('class:lesson:u', save, () => {}, disk);
  assert.deepEqual(again.waiting(), ['a'], 'only this lesson’s');
  open = true; assert.deepEqual(again.draft('a', base('a')), { q: 'last words' }); assert.equal(await again.flush('a'), true);
  assert.deepEqual(saved, [['a', { q: 'last words' }]]); assert.deepEqual(again.waiting(), []);
  again.dispose();
});
