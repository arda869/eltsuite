import test from 'node:test';
import assert from 'node:assert/strict';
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
test('it fails when Firebase never confirms', async () => {
  const { ok, sent, warned } = await send([REFUSED, REFUSED], 2);
  assert.equal(ok, false); assert.equal(sent.length, 2); assert.equal(warned.length, 2);
});
