// Writing at the start of a shared text while somebody else writes at its end: the cursor stays where it was put, also
// when their words or their cursor come before the browser has said that it moved (src/collab/caretKept.ts).
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const port = Number(process.env.CARET_PORT || 5291), server = await createServer({ configFile: 'test/vite.config.ts', server: { port, strictPort: true, hmr: false }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch();
try {
  const p = await browser.newPage(); p.setDefaultTimeout(60000);
  await p.goto(`http://localhost:${port}/test/mock/store.ts`); await p.setContent('<!doctype html><body></body>');
  const run = (kept, what) => p.evaluate(async ([kept, what]) => (await import('/test/caret-page.ts')).run(kept, what), [kept, what]);
  for (const [what, want] of [['words', 'Grammar: Used to is for things that were true before and are not now.'], ['cursor', 'Grammar: Used to is for things that were true before'], ['typing', null]]) {
    const got = await run(true, what);
    if (want) assert.deepEqual(got, { said: want, shared: want }, what);
    else { assert.equal(got.said, got.shared); assert.match(got.said, /XGrammar: /, 'the cursor stays after a letter just typed'); assert.match(got.said, /and are not now\.$/); }
    console.log(`PASS ${what === 'words' ? 'their words' : what === 'cursor' ? 'their cursor' : 'their words, as I type a letter'}: mine go where I put the cursor`);
  }
  for (const start of ['We need to plan.', '']) {
    const { said, one, two } = await p.evaluate(async ([kept, start]) => (await import('/test/caret-page.ts')).together(kept, start), [!process.env.CARET_WITHOUT, start]);
    assert.equal(said[0], said[1]); assert.ok([start + one + two, start + two + one].includes(said[0]), 'two whole sentences, not ' + said[0]);
    console.log(`PASS two people write at the same spot${start ? '' : ', in an empty line'}: two whole sentences`);
  }
  if (process.env.CARET_WITHOUT) for (const what of ['words', 'cursor', 'typing']) console.log('without it', what, JSON.stringify(await run(false, what)));
} finally { await browser.close(); await server.close(); }
