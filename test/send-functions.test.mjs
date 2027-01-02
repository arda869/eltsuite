import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { refused, sendAll } from '../scripts/send-functions.mjs';

const REFUSED = `\x1b[32m✔ \x1b[39m functions[startChat(us-central1)] Successful update operation.

Functions deploy had errors with the following functions:
\tretryAccountEmails(us-central1)

Error: There was an error deploying functions:
- \x1b[1mError\x1b[22m Failed to update function visitorDoor in region us-central1
- \x1b[1mError\x1b[22m Failed to set invoker function recoverAiCosts in region us-central1
- \x1b[1mError\x1b[22m Failed to upsert schedule function tidyMinigames in region us-central1
`;
const send = async (logs, goes) => {
  const sent = [], warned = [];
  const ok = await sendAll('functions', { goes, run: async (t) => { sent.push(t); return logs.shift(); }, wait: async () => {}, warn: (w) => warned.push(w) });
  return { ok, sent, warned };
};

test('the functions that were refused are read from the log, and no others', () => {
  assert.deepEqual(refused(REFUSED), ['recoverAiCosts', 'retryAccountEmails', 'tidyMinigames', 'visitorDoor']);
});
test('another go sends only what was refused', async () => {
  const { ok, sent } = await send([REFUSED, 'Deploy complete!']);
  assert.equal(ok, true);
  assert.deepEqual(sent, ['functions', 'functions:recoverAiCosts,functions:retryAccountEmails,functions:tidyMinigames,functions:visitorDoor']);
});
test('when the log names none, the same is sent again', async () => {
  assert.deepEqual((await send(['Error: no connection', 'Deploy complete!'])).sent, ['functions', 'functions']);
});
test('when the log stops before it names any, only what was never confirmed is sent again', async () => {
  const ok = (n) => `\x1b[32m✔ \x1b[39m functions[${n}(us-central1)] Successful update operation.\n`;
  const sent = [], logs = [ok('startChat') + ok('visitorDoor'), 'Deploy complete!'];
  assert.equal(await sendAll('functions:startChat,functions:convertVideo,functions:visitorDoor', { run: async (t) => { sent.push(t); return logs.shift(); }, wait: async () => {}, warn: () => {} }), true);
  assert.deepEqual(sent, ['functions:startChat,functions:convertVideo,functions:visitorDoor', 'functions:convertVideo']);
});
test('a long list goes a group at a time, and a group that went is not sent again', async () => {
  const sent = [], logs = ['Deploy complete!', 'Error: no connection', 'Deploy complete!', 'Deploy complete!'];
  const names = ['a', 'b', 'c', 'd', 'e'].map((n) => `functions:${n}`);
  assert.equal(await sendAll(names.join(','), { size: 2, run: async (t) => { sent.push(t); return logs.shift(); }, wait: async () => {}, warn: () => {} }), true);
  assert.deepEqual(sent, ['functions:a,functions:b', 'functions:c,functions:d', 'functions:e', 'functions:c,functions:d']);
});
test('it fails when Firebase never confirms', async () => {
  const { ok, sent, warned } = await send([REFUSED, REFUSED], 2);
  assert.equal(ok, false); assert.equal(sent.length, 2); assert.equal(warned.length, 2);
});

// Every function is sent after the site. One that a page calls must be there before the page is, so it goes in the
// first list of deploy.yml too. These were live long before this check.
const LIVE_BEFORE = 'adminPayments adminStockKeys blockPerson classFiles givePdfToClass learnerDiscussionTimeline openSharedDocumentLink recordResourceHubSearch recordingSongStems recordingVoiceOptions setSharedDocumentLink signInAs stockCopy stockSearch suiteScriptReference teacherPayments whyNotSent wordsNotAllowed'.split(' ');
test('a new function that a page calls is sent before the site', () => {
  const words = readdirSync('src', { recursive: true }).filter((f) => /\.tsx?$/.test(f)).map((f) => readFileSync(`src/${f}`, 'utf8')).join('\n');
  const index = readFileSync('functions/index.js', 'utf8'), names = new Set();
  for (const [, inside] of index.matchAll(/export\s*\{([^}]*)\}/g)) for (const one of inside.split(',')) names.add(one.replace(/\/\/.*/g, '').trim().split(' as ').pop().trim());
  const first = new Set([...readFileSync('.github/workflows/deploy.yml', 'utf8').matchAll(/functions:(\w+)/g)].map((m) => m[1]));
  const late = [...names].filter((n) => n && !first.has(n) && !LIVE_BEFORE.includes(n) && new RegExp(`['"]${n}['"]`).test(words));
  assert.deepEqual(late, [], 'add these to the first send-functions line of deploy.yml');
});
