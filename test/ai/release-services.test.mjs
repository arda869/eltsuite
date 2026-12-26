// A server function that reads a provider's key has to be on the server before the release gives it that key. This
// checks the list in the workflow before anything goes out, so a new one can't stop a release half way.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { providerSecretConsumers } from '../../scripts/verify-ai-routing-release.mjs';

test('every service that uses a provider’s key is put on the server before the keys are given out', () => {
  const steps = readFileSync(new URL('../../.github/workflows/deploy.yml', import.meta.url), 'utf8').split('scripts/setup-ai-routing-lab.mjs')[0];
  const sent = new Set([...steps.matchAll(/functions:(\w+)/g)].map((m) => m[1]));
  // plannedRuntime() in the release script knows this one's account without it.
  sent.add('recordingVoiceOptions');
  const missing = [...new Set([...providerSecretConsumers().values()].flat())].filter((name) => !sent.has(name));
  assert.deepEqual(missing, []);
});
