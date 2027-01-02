// Nobody reads a computer's own words, and what a teacher has is called by its name (src/lib/saidOr.ts, src/lib/lessonEnd.ts).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createServer } from 'vite';

const load = async (path) => { const v = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true }, appType: 'custom', logLevel: 'error' }); try { return await v.ssrLoadModule(path); } finally { await v.close(); } };

test('An error’s own text is shown only when it was written for a person', async () => {
  const { saidOr } = await load('/src/lib/saidOr.ts'), ours = 'Try again in a minute.';
  const coded = (message, code, name = 'FirebaseError') => Object.assign(new Error(message), { code, name });
  for (const e of [
    new DOMException('Failed to execute \'setRemoteDescription\' on \'RTCPeerConnection\': Failed to parse SessionDescription.', 'OperationError'), new TypeError('Failed to fetch'), new Error('Failed to fetch'),
    coded('Missing or insufficient permissions.', 'permission-denied'), coded('internal', 'functions/internal'), coded('Firebase: Error (auth/network-request-failed).', 'auth/network-request-failed'), null, undefined, new Error(''), { message: 5 },
  ]) assert.equal(saidOr(e, ours), ours, String(e?.message));
  assert.equal(saidOr(coded('Your organisation has no space left.', 'functions/resource-exhausted'), ours), 'Your organisation has no space left.');
  assert.equal(saidOr(new Error('Write what learners record first.'), ours), 'Write what learners record first.');
  assert.match(saidOr(new TypeError('x is not a function')), /^We couldn’t/);
});

test('What a teacher has is a recording, a file, writing or work', async () => {
  const { workWord } = await load('/src/lib/lessonEnd.ts'), up = { id: 'u', type: 'upload' }, sent = (...files) => ({ u: { files: files.map(([name, type]) => ({ name, type })) } });
  assert.equal(workWord([up], sent(['dialogue.wav', 'audio/wav'])), 'recording');
  assert.equal(workWord([up], sent(['a.mp3', 'audio/mpeg'], ['b.mp3', 'audio/mpeg'])), 'recordings');
  assert.equal(workWord([up], sent(['essay.pdf', 'application/pdf'])), 'file');
  assert.equal(workWord([up], sent(['essay.pdf', 'application/pdf'], ['b.mp3', 'audio/mpeg'])), 'files');
  assert.equal(workWord([{ id: 's', type: 'pronunciation' }], {}), 'recording');
  assert.equal(workWord([{ id: 'w', type: 'writing' }], {}), 'writing');
  assert.equal(workWord([{ id: 'w', type: 'writing' }, up], sent(['a.pdf', 'application/pdf'])), 'work');
});
