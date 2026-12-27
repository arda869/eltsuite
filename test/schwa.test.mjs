// Schwa: which answer a question finds, and when it may speak first.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { ANSWERS } from '../functions/schwa/answers.js';

const vite = await createServer({ configFile: false, logLevel: 'error', server: { middlewareMode: true, hmr: false }, appType: 'custom', optimizeDeps: { noDiscovery: true } });
test.after(() => vite.close());
const { match } = await vite.ssrLoadModule('/src/schwa/match.ts');

test('every question written down finds its own answer', () => {
  for (const a of ANSWERS) assert.equal(match(a.q).answer?.id, a.id, a.q);
});

test('teachers’ own words find the right answer', () => {
  const asks = {
    'add students': 'learners-add', 'where can i find the groups': 'groups', 'my student forgot her pin': 'learner-pin', 'how to print worksheet': 'print', 'copy lesson to another class': 'lesson-copy',
    'dark mode': 'dark', 'i deleted a file by mistake how can I restore it': 'bin', 'make a class': 'class-make', 'easier version of a task': 'easier', 'add pictures': 'picture',
    'paste words into flashcards from excel': 'cards-import', 'repeat session weekly': 'repeat', 'invite a teacher': 'invite', 'take the register': 'attendance', 'phonetic symbols': 'ipa',
    'upload a pdf': 'pdf', 'zoom link': 'meeting-link', 'powerpoint': 'powerpoint', 'share document': 'doc-share', 'dictation': 'doc-dictate', 'word stress': 'stress', 'homework': 'self-practice',
  };
  const wrong = Object.entries(asks).filter(([q, id]) => match(q).answer?.id !== id).map(([q, id]) => `${q}: ${match(q).answer?.id ?? match(q).kind + ' ' + (match(q).near ?? []).map((n) => n.id)}, not ${id}`);
  assert.deepEqual(wrong, []);
});

test('what isn’t about ELT Suite is told so', () => {
  for (const q of ['What’s the capital of France?', 'Will it rain tomorrow?', 'who won the football', 'tell me a joke', 'recipe for soup', '???']) assert.equal(match(q).kind, 'off', q);
});

test('answers keep to the way ELT Suite writes', () => {
  const ids = new Set();
  for (const a of ANSWERS) {
    assert.ok(!ids.has(a.id) && ids.add(a.id), a.id);
    assert.ok(a.a.length <= 190, `${a.id} is long`);
    const text = a.q + ' ' + a.a;
    assert.doesNotMatch(text, /!|\bstudents?\b|\busers?\b|\bclick\b|\bjust\b|\bsimply\b/i, a.id);
    assert.doesNotMatch(a.a, /\b(to|with|for|in|on|at|of|from|about)\.(\s|$)/, a.id);
    assert.ok(Array.isArray(a.show) && a.show.length, a.id);
  }
});
