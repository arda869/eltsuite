// ELT Suite never speaks with the device's own voice: everything it says aloud is the AI voice (src/lib/aiVoice.ts) or a
// recording. This fails if the browser's speech comes back anywhere. Run with: node --test test/ai-voice-only.test.mjs
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';

const files = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.name === 'node_modules' ? [] : f.isDirectory() ? files(`${dir}/${f.name}`) : /\.(?:[cm]?[jt]sx?|html)$/.test(f.name) ? [`${dir}/${f.name}`] : []));
test('nothing speaks with the device’s voice', () => {
  const found = [...files('src'), ...files('functions'), 'index.html', 'scripts/build-offline.mjs'].filter((f) => /speechSynthesis|SpeechSynthesisUtterance/.test(readFileSync(f, 'utf8')));
  assert.deepEqual(found, [], 'Use say() or <SayButton> (src/lib/aiVoice.ts, src/components/SayButton.tsx) instead');
});
